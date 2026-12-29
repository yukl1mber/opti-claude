// Replays this machine's own past tool output through squeeze. Only results the plugin can shrink are shrunk; all count in the total.
const fs = require('fs'), path = require('path');
const { claudeDir, file } = require('./paths'), { blocks, textOf } = require('./transcript'), squeeze = require('./squeeze'), { trim } = require('../features/reread');
const SHRINKS = /^(Bash|PowerShell|WebFetch|WebSearch|Grep|mcp__.*)$/;

module.exports = (budgetMs = 60000) => {
  const root = path.join(claudeDir(), 'projects'), end = Date.now() + budgetMs, per = {};
  let before = 0, after = 0;
  const files = !fs.existsSync(root) ? [] : fs.readdirSync(root).flatMap(d => {
    try { return fs.readdirSync(path.join(root, d)).filter(f => f.endsWith('.jsonl')).map(f => path.join(root, d, f)); } catch { return []; }
  }).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  for (const f of files) {
    const calls = {};
    let seen = new Set();
    for (const b of blocks(f)) {
      if (Date.now() > end) break;
      if (b.compacted) seen = new Set();
      if (b.type === 'tool_use') calls[b.id] = b;
      if (b.type !== 'tool_result') continue;
      const call = calls[b.tool_use_id] ?? { name: '?' }, text = textOf(b.content);
      let size = text.length;
      if (SHRINKS.test(call.name) && !b.is_error && size > 600) {
        const small = squeeze(text, call.input?.command, seen).length;
        if (small + 150 <= size * 0.85) size = small + 150; // the pointer line
        else for (const l of text.split('\n')) seen.add(l);
      }
      if (call.name === 'Read' && !b.is_error) {
        const lines = text.split('\n').map(l => l.replace(/^\s*\d+[\t→]/, '')), key = l => `${call.input.file_path}\0${l}`;
        const { start, end } = trim(lines, l => seen.has(key(l)));
        for (const l of lines) seen.add(key(l));
        if (lines.length - (end - start) >= 20) size = lines.slice(start, end).join('\n').length + 200;
      }
      before += text.length; after += size;
      const p = per[call.name.startsWith('mcp__') ? 'MCP' : call.name] ??= [0, 0];
      p[0] += text.length; p[1] += size;
    }
  }
  return { before, after, percent: before ? Math.round(1000 * (1 - after / before)) / 10 : 0, per };
};
module.exports.live = () => {
  if (!fs.existsSync(file('ledger.jsonl'))) return null;
  const rows = fs.readFileSync(file('ledger.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
  const sum = k => rows.reduce((s, r) => s + r[k], 0);
  return { outputs: rows.length, tokens: Math.round((sum('before') - sum('after')) / 4), percent: Math.round(100 * (1 - sum('after') / sum('before'))) };
};
