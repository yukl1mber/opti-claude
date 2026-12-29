const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { spawn, spawnSync } = require('child_process');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oc-'));
process.env.CLAUDE_CONFIG_DIR = path.join(dir, 'claude'); fs.mkdirSync(process.env.CLAUDE_CONFIG_DIR);
const { dispatch } = require('../hooks/oc'), { file } = require('../lib/paths'), run = require('../mcp/run');
const root = path.join(__dirname, '..');
const pre = (tool_name, tool_input, session_id = 'p') => dispatch({ hook_event_name: 'PreToolUse', tool_name, tool_input, session_id });

const hasSandbox = process.allowedNodeEnvironmentFlags.has('--allow-net');
test('run_code reads, but cannot write, run, connect or leave the project', { skip: !hasSandbox }, async () => {
  const home = path.join(process.env.CLAUDE_CONFIG_DIR, 'secret.txt'); fs.writeFileSync(home, 'secret');
  assert.equal((await run(`console.log(grep(/"version"/, '.claude-plugin/plugin.json').length)`, root)).text.trim(), '1');
  for (const bad of [`(await import('fs')).writeFileSync('x', '')`, `(await import('child_process')).execSync('echo hi')`, `read(${JSON.stringify(home)})`, `(await import('net')).connect(80, '127.0.0.1')`]) {
    const r = await run(bad, root); assert.equal(r.error, true, bad); assert.match(r.text, /ERR_ACCESS_DENIED/, bad);
  }
  assert.match((await run('while (1);', root, 500)).text, /Stopped/);
  assert.ok((await run(`console.log('a'.repeat(1e5))`, root)).text.length < 6200);
});
test('run_code steps aside for Read deny rules', async () => {
  const s = path.join(process.env.CLAUDE_CONFIG_DIR, 'settings.json');
  fs.writeFileSync(s, JSON.stringify({ permissions: { deny: ['Read(./.env)'] } }));
  assert.match((await run('1', root)).text, /off here/); fs.unlinkSync(s);
});
test('MCP server speaks the protocol', async () => {
  const p = spawn(process.execPath, [path.join(root, 'mcp/server.js')], { env: { ...process.env, OC_PROJECT: root } });
  const send = (id, method, params) => p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  send(1, 'initialize', { protocolVersion: '2025-06-18' }); send(undefined, 'notifications/initialized'); send(2, 'tools/list'); send(3, 'nope'); p.stdin.end();
  let out = ''; for await (const d of p.stdout) out += d;
  const r = Object.fromEntries(out.trim().split('\n').map(l => JSON.parse(l)).map(m => [m.id, m]));
  assert.equal(r[1].result.protocolVersion, '2025-06-18'); assert.equal(r[2].result.tools[0].name, 'run_code'); assert.equal(r[3].error.code, -32601);
});
test('screenshots shrink unless a scale is given', () => {
  const batch = pre('mcp__Claude_Browser__browser_batch', { actions: [{ name: 'computer', input: { action: 'screenshot' } }, { name: 'navigate', input: { url: 'x' } }] });
  assert.deepEqual(batch.hookSpecificOutput.updatedInput.actions, [{ name: 'computer', input: { action: 'screenshot', scale: 0.6 } }, { name: 'navigate', input: { url: 'x' } }]);
  assert.deepEqual(pre('mcp__Claude_Browser__computer', { action: 'screenshot', scale: 1 }), {});
});
test('repeated Read shows only the change, with right line numbers', () => {
  const lines = Array.from({ length: 100 }, (_, i) => `line ${i + 1}`);
  const read = l => dispatch({ hook_event_name: 'PostToolUse', session_id: 'r', tool_name: 'Read', tool_input: {}, tool_response: { type: 'text', file: { filePath: 'a', content: l.join('\n'), startLine: 1, numLines: 100, totalLines: 100 } } }).hookSpecificOutput?.updatedToolOutput.file;
  assert.equal(read(lines), undefined);
  const again = read(lines.with(49, 'changed'));
  assert.equal(again.startLine, 47); assert.equal(again.content.split('\n')[3], 'changed'); assert.equal(again.numLines, 7);
});
test('main model advice: only after setup, when the task needs another model, while the chat is small', () => {
  const t = path.join(dir, 'm.jsonl');
  // Exactly the fields the app sends: there is no model among them.
  const ask = (session_id, prompt) => dispatch({ hook_event_name: 'UserPromptSubmit', cwd: dir, transcript_path: t, session_id, prompt }).hookSpecificOutput?.additionalContext;
  const on = (model, tokens = 40000) => fs.writeFileSync(t, JSON.stringify({ type: 'assistant', message: { model, role: 'assistant', content: [], usage: { input_tokens: 5, cache_read_input_tokens: tokens } } }));
  const easy = 'Write a settings page with three toggles. '.repeat(4), hard = 'Debug why the login page crashes';
  assert.equal(ask('m0', easy), undefined, 'asleep before setup');
  fs.writeFileSync(file('backup.json'), '[]');
  assert.match(ask('m1', easy), /newest Sonnet.*If you are an Opus/s); assert.match(ask('m2', hard), /newest Opus.*If you are not already/s);
  on('claude-opus-5-6'); assert.match(ask('m3', easy), /newest Sonnet/); assert.equal(ask('m3', easy), undefined, 'asked once');
  assert.equal(ask('m4', hard), undefined, 'already strong'); assert.equal(ask('m4', 'Remove it'), undefined);
  on('claude-sonnet-5-6'); assert.match(ask('m3', hard), /newest Opus/); assert.equal(ask('m5', easy), undefined);
  on('claude-opus-5-6', 150000); assert.equal(ask('m6', easy), undefined, 'too big to switch');
});

const hook = input => spawnSync(process.execPath, [path.join(root, 'hooks/oc.js')], { input: JSON.stringify(input), encoding: 'utf8', env: process.env });

test('rtk is used once: here, or in the user\'s own hook', { skip: spawnSync('rtk', ['--version']).error && 'rtk not installed' }, () => {
  const input = { hook_event_name: 'PreToolUse', tool_name: 'Bash', session_id: 'k', cwd: dir, tool_input: { command: 'git status' } };
  assert.equal(JSON.parse(hook(input).stdout).hookSpecificOutput.updatedInput.command, 'rtk git status');
  const s = path.join(process.env.CLAUDE_CONFIG_DIR, 'settings.json');
  fs.writeFileSync(s, JSON.stringify({ hooks: { PreToolUse: [{ hooks: [{ command: 'rtk hook claude' }] }] } }));
  assert.equal(hook(input).stdout, ''); fs.unlinkSync(s);
});
test('shows which model did each task, subagents included', () => {
  const p = path.join(process.env.CLAUDE_CONFIG_DIR, 'projects', 'x'), sub = path.join(p, 's', 'subagents'); fs.mkdirSync(sub, { recursive: true });
  const user = (text, m) => ({ type: 'user', cwd: '/code/shop', timestamp: `2026-01-01T00:0${m}:00Z`, message: { role: 'user', content: text } });
  const reply = (model, id, m) => ({ type: 'assistant', timestamp: `2026-01-01T00:0${m}:00Z`, message: { id, model, role: 'assistant', usage: { output_tokens: 500 }, content: [] } });
  const put = (f, rows) => fs.writeFileSync(f, rows.map(r => JSON.stringify(r)).join('\n'));
  put(path.join(p, 's.jsonl'), [user('Fix the cart', 1), reply('claude-opus-5-6', 'a', 1), reply('claude-opus-5-6', 'a', 1), user('Add a logo', 4), reply('claude-sonnet-5-6', 'b', 4)]);
  put(path.join(sub, 'agent-1.jsonl'), [reply('claude-haiku-5-5', 'c', 2)]);
  const out = dispatch({ hook_event_name: 'UserPromptSubmit', prompt: 'opticlaude models', cwd: dir, session_id: 'v' }).reason;
  assert.match(out, /^shop/); assert.match(out, /"Fix the cart"\n\s+Opus 5\.6 \(1 request, 0\.5K tokens written\); subagents: Haiku 5\.5/); assert.match(out, /"Add a logo"\n\s+Sonnet 5\.6/);
  assert.match(dispatch({ hook_event_name: 'Stop', transcript_path: path.join(p, 's.jsonl'), last_assistant_message: 'Done.' }).systemMessage, /^Model: Sonnet 5\.6/);
});
test('no feature crashed', () => { const f = file('errors.log'); assert.equal(fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '', ''); });
