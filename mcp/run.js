// Runs JavaScript in a locked-down Node process: no writes, network, child processes or inherited secrets.
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const { claudeDir, file, readJson } = require('../lib/paths');
const LIMIT = 6000, PRELUDE = path.join(__dirname, 'prelude.mjs');

// The sandbox can't apply per-file Read rules, so it steps aside when there are any.
const hasReadDeny = root => [path.join(claudeDir(), 'settings.json'), ...['settings.json', 'settings.local.json'].map(f => path.join(root, '.claude', f))]
  .some(f => (readJson(f, {}).permissions?.deny ?? []).some(r => /^Read\b/.test(r)));

module.exports = (code, root, timeout = 30000) => new Promise(resolve => {
  if (hasReadDeny(root)) return resolve({ error: true, text: 'run_code is off here because your settings deny reading some files. Use Read and Grep.' });
  if (!process.allowedNodeEnvironmentFlags.has('--allow-net')) return resolve({ error: true, text: 'run_code needs Node 25 or newer; older versions cannot block network access. Use Read and Grep.' });
  const outputs = file('outputs');
  fs.mkdirSync(outputs, { recursive: true });
  const real = p => fs.realpathSync.native(p);
  const child = spawn(process.execPath, ['--permission', ...[real(root), real(outputs), PRELUDE].map(p => `--allow-fs-read=${p}`), '--max-old-space-size=512', '--no-warnings', '--input-type=module', '-'],
    { cwd: real(root), windowsHide: true, env: { OC: JSON.stringify({ root: real(root), outputs: real(outputs) }), SystemRoot: process.env.SystemRoot ?? '' } });
  let out = '', late = false;
  const add = d => { if (out.length < 5e6) out += d; };
  child.stdout.on('data', add); child.stderr.on('data', add);
  child.stdin.on('error', () => {});
  const timer = setTimeout(() => { late = true; child.kill(); }, timeout);
  child.on('error', e => { clearTimeout(timer); resolve({ error: true, text: e.message }); });
  child.on('close', status => {
    clearTimeout(timer);
    const text = out.length > LIMIT ? `${out.slice(0, LIMIT)}\n… ${out.length - LIMIT} more chars. Print less: filter or summarize in the code.` : out;
    resolve({ error: late || status !== 0, text: `${text}${late ? `\nStopped after ${timeout / 1000}s.` : ''}` || '(no output; use console.log)' });
  });
  child.stdin.end(`import ${JSON.stringify(pathToFileURL(PRELUDE).href)};\n${code}\n`);
});
