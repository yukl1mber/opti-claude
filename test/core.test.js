const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oc-'));
process.env.CLAUDE_CONFIG_DIR = path.join(dir, 'claude'); // never touch the real config
fs.mkdirSync(process.env.CLAUDE_CONFIG_DIR);
const { dispatch } = require('../hooks/oc'), { TEST_CLAIM } = require('../hooks/claims'), squeeze = require('../lib/squeeze');
const proj = path.join(dir, 'proj'); fs.mkdirSync(proj);
const settings = path.join(process.env.CLAUDE_CONFIG_DIR, 'settings.json');
const loaded = n => Object.keys(require.cache).some(k => k.endsWith(`${path.sep}features${path.sep}${n}.js`));
const use = (name, input, id = 'x') => ({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id, name, input }] } });
const result = (id, is_error) => ({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: 'x', is_error }] } });
const say = (role, text) => ({ type: role, message: { role, content: [{ type: 'text', text }] } });
const T = path.join(dir, 't.jsonl'), write = lines => fs.writeFileSync(T, lines.map(l => JSON.stringify(l)).join('\n'));
const stop = (msg, lines, extra) => { write(lines); return dispatch({ hook_event_name: 'Stop', transcript_path: T, last_assistant_message: msg, ...extra }); };
const post = (tool_name, tool_response, tool_input = {}) => dispatch({ hook_event_name: 'PostToolUse', tool_name, tool_response, tool_input });
const prompt = (p, session_id = 's2') => dispatch({ hook_event_name: 'UserPromptSubmit', prompt: p, cwd: proj, session_id });
const RUN = use('Bash', { command: 'npm test' }, 'r'), EDIT = use('Edit', { file_path: 'a.js' });

test('features stay asleep when not needed', () => {
  assert.deepEqual(stop('Renamed the variable.', []), {});
  assert.deepEqual(post('Bash', { stdout: 'short' }), {});
  assert.deepEqual(prompt('please fix the login page for me'), {});
  for (const n of ['testguard', 'squeeze', 'map', 'recall', 'control', 'model', 'handoff', 'claudemd', 'coderules']) assert.equal(loaded(n), false, n);
});
test('claim wording', () => {
  for (const s of ['All tests pass.', 'I ran the tests', 'All 12 tests passed', 'The test suite is green']) assert.match(s, TEST_CLAIM);
  for (const s of ['You should run the tests.', 'I added a test file.', 'Fixed the bug.']) assert.doesNotMatch(s, TEST_CLAIM);
});
test('false test claims are blocked', () => {
  assert.equal(stop('All tests pass.', []).decision, 'block');
  assert.match(stop('All tests pass.', []).systemMessage, /DID NOT/);
  assert.equal(stop('All tests pass.', [EDIT, RUN, result('r')]).decision, undefined);
  assert.equal(stop('All tests pass.', [RUN, EDIT]).decision, 'block');
  assert.match(stop('All tests pass.', [RUN, result('r', true)]).systemMessage, /LAST RUN FAILED/);
  assert.equal(stop('I ran the tests; 2 broke.', [RUN, result('r', true)]).decision, undefined);
  assert.equal(stop('All tests pass.', [], { stop_hook_active: true }).decision, undefined);
  assert.deepEqual(stop('No tests exist here, so none ran. My earlier "All tests pass." was wrong.', []), {});
  assert.deepEqual(stop('I have not run the tests, so I cannot say they pass.', []), {});
});
test('squeeze keeps errors, saves the original, keeps shape', () => {
  const big = Array.from({ length: 2000 }, (_, i) => `${'abcdefghij'[i % 10].repeat(1 + i % 7)} line ${i}`);
  big[1000] = 'ERROR: disk on fire';
  const out = post('Bash', { stdout: big.join('\n'), stderr: '', interrupted: false, isImage: false }).hookSpecificOutput.updatedToolOutput;
  assert.match(out.stdout, /disk on fire/); assert.ok(out.stdout.length < 7000); assert.equal(out.interrupted, false);
  assert.equal(fs.readFileSync(out.stdout.match(/in run_code, or (.+)\]$/)[1], 'utf8'), big.join('\n'));
  const mcp = post('mcp__x__y', [{ type: 'text', text: JSON.stringify(big.map(b => ({ b, n: null })), null, 4) }, { type: 'image', data: 'z' }]).hookSpecificOutput.updatedToolOutput;
  assert.ok(mcp[0].text.length < 7000); assert.deepEqual(mcp[1], { type: 'image', data: 'z' });
  assert.ok(squeeze(big.join('\n'), 'rtk read big.log').length > 8000, 'file dumps get the larger limit');
  assert.equal(squeeze('const a = 1;\nconst b = 2;', 'cat a.js'), 'const a = 1;\nconst b = 2;');
});
test('record lists become tables without losing rows', () => {
  const out = squeeze(JSON.stringify({ total: 300, items: Array.from({ length: 300 }, (_, i) => ({ id: i, name: 'item ' + i, note: null })) }, null, 2));
  assert.match(out, /^total: 300\nitems: table of 300 rows, columns \["id","name"\]:\n0,"item 0"\n/); assert.match(out, /\n150,"item 150"\n/); assert.match(out, /299,"item 299"$/);
  assert.match(squeeze('[{"a":1},{"b":2},{"c":3},{"d":4},{"e":5}]'), /^\[\{"a":1\}/, 'dissimilar records stay JSON');
});
test('repeated output becomes a delta until compaction', () => {
  const lines = Array.from({ length: 60 }, (_, i) => `const ${'abcdefgh'[i % 8]}${i} = compute(${i}) + something;`);
  const send = l => dispatch({ hook_event_name: 'PostToolUse', session_id: 'd', tool_name: 'Bash', tool_input: { command: 'cat a.js' }, tool_response: { stdout: l.join('\n') } }).hookSpecificOutput?.updatedToolOutput.stdout;
  assert.equal(send(lines), undefined, 'first view is untouched');
  const changed = lines.with(30, 'const changed = true;');
  const second = send(changed);
  assert.match(second, /const changed = true;/); assert.match(second, /unchanged since shown earlier/); assert.ok(second.length < 700);
  write([]); dispatch({ hook_event_name: 'PreCompact', session_id: 'd', transcript_path: T, cwd: proj });
  assert.equal(send(changed), undefined, 'shown in full again after compaction');
});
test('subagent routing', () => {
  const route = (p, extra) => dispatch({ hook_event_name: 'PreToolUse', tool_name: 'Agent', model: 'claude-opus-5-6', tool_input: { description: 'd', prompt: p, ...extra } }).hookSpecificOutput?.updatedInput;
  assert.deepEqual(route('Find every file that uses foo'), { description: 'd', prompt: 'Find every file that uses foo', model: 'haiku' });
  assert.equal(route('Implement the settings page').model, 'sonnet');
  assert.equal(route('Debug the race condition'), undefined);
  assert.equal(route('Find it', { model: 'opus' }), undefined);
  assert.equal(route('Find it', { subagent_type: 'my-agent' }), undefined);
});
test('code rules once per session, CLAUDE.md length', () => {
  const edit = { hook_event_name: 'PreToolUse', tool_name: 'Edit', session_id: 'a', tool_input: { file_path: 'x' } };
  assert.match(dispatch(edit).hookSpecificOutput.additionalContext, /lazy senior/); assert.deepEqual(dispatch(edit), {});
  const md = path.join(proj, 'CLAUDE.md'); fs.writeFileSync(md, 'x\n'.repeat(150));
  assert.match(post('Write', '', { file_path: md }).hookSpecificOutput.additionalContext, /151 lines/); fs.unlinkSync(md);
});
test('handoff, recall and resume', () => {
  write([say('user', 'Build the billing webhook for invoices, password=hunter2hunter2'), use('Edit', { file_path: 'billing.js' }), say('assistant', 'Webhook done; retries left.')]);
  dispatch({ hook_event_name: 'StopFailure', transcript_path: T, cwd: proj, session_id: 's1', last_assistant_message: 'Usage limit reached' });
  const r = prompt('continue the billing webhook retries').hookSpecificOutput.additionalContext;
  assert.match(r, /billing\.js/); assert.doesNotMatch(r, /hunter2/);
  assert.deepEqual(prompt('continue the billing webhook retries'), {}, 'only once');
  assert.deepEqual(prompt('what is the weather like in Paris tomorrow'), {});
  const start = dispatch({ hook_event_name: 'SessionStart', source: 'startup', cwd: proj, session_id: 's3' });
  assert.match(start.hookSpecificOutput.additionalContext, /cut off by a usage limit/);
});
test('map is capped', () => {
  fs.writeFileSync(path.join(proj, 'package.json'), '{}');
  for (let i = 0; i < 200; i++) { fs.mkdirSync(path.join(proj, 'd' + i)); fs.writeFileSync(path.join(proj, 'd' + i, 'file.js'), ''); }
  const c = dispatch({ hook_event_name: 'SessionStart', source: 'startup', cwd: proj, session_id: 's4' }).hookSpecificOutput.additionalContext;
  assert.match(c, /package\.json/); assert.ok(c.length < 3500, String(c.length));
});
test('setup then off restores settings exactly, and off means off', () => {
  const original = { theme: 'auto', enabledPlugins: { 'ponytail@ponytail': true, 'unity@unity': true, 'opticlaude@opticlaude': true } };
  fs.writeFileSync(settings, JSON.stringify(original));
  const read = () => JSON.parse(fs.readFileSync(settings, 'utf8'));
  assert.equal(prompt('opticlaude setup').decision, 'block'); prompt('opticlaude setup'); // twice is safe
  assert.equal(read().enabledPlugins['ponytail@ponytail'], false); assert.equal(read().enabledPlugins['unity@unity'], true);
  fs.writeFileSync(settings, JSON.stringify({ ...read(), added: 1, skillListingMaxDescChars: 500 }));
  assert.match(prompt('opticlaude off').reason, /skillListingMaxDescChars/);
  assert.deepEqual(read(), { ...original, added: 1, skillListingMaxDescChars: 500 });
  assert.deepEqual(stop('All tests pass.', []), {});
  prompt('opticlaude on'); assert.equal(stop('All tests pass.', []).decision, 'block');
  prompt('opticlaude remove'); assert.equal(read().enabledPlugins['opticlaude@opticlaude'], false);
  prompt('opticlaude on');
});
test('runs as a real process', () => {
  write([say('user', 'Build the billing webhook')]);
  const p = spawnSync(process.execPath, [path.join(__dirname, '../hooks/oc.js')], { input: JSON.stringify({ hook_event_name: 'PreCompact', transcript_path: T, cwd: proj, session_id: 's5' }), encoding: 'utf8' });
  assert.equal(p.status, 0, p.stderr); assert.match(p.stdout, /^Keep the summary short/);
});
test('no feature crashed', () => { const f = path.join(process.env.CLAUDE_CONFIG_DIR, 'opticlaude', 'errors.log'); assert.equal(fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '', ''); });
