const fs = require('fs'), path = require('path'), crypto = require('crypto');
const squeeze = require('../lib/squeeze'), { file, loadSeen, saveSeen } = require('../lib/paths');
const WEEK = 7 * 864e5;

module.exports = (input) => {
  const { tool_response: r, tool_input } = input;
  const seen = loadSeen(input);
  let before = 0, after = 0;
  const shrink = text => {
    const small = squeeze(text, tool_input?.command, seen);
    if (small.length + 150 > text.length * 0.85) { for (const l of text.split('\n')) seen.add(l); return text; }
    const dir = file('outputs'); // where run_code can read it
    fs.mkdirSync(dir, { recursive: true });
    const saved = path.join(dir, `oc-${crypto.createHash('sha1').update(text).digest('hex').slice(0, 10)}.txt`);
    fs.writeFileSync(saved, text);
    const result = `${small}\n[opticlaude: shortened from ${text.length} chars. Full text: saved("${path.basename(saved)}") in run_code, or ${saved}]`;
    before += text.length; after += result.length;
    return result;
  };
  const block = b => b?.type === 'text' ? { ...b, text: shrink(b.text) } : b;

  let out;
  if (typeof r === 'string') out = shrink(r);
  else if (Array.isArray(r)) out = r.map(block);
  else if (typeof r?.stdout === 'string' && !r.isImage) out = { ...r, stdout: shrink(r.stdout) };
  else if (Array.isArray(r?.content)) out = { ...r, content: r.content.map(block) };
  saveSeen(input, seen);
  if (!before) return {};

  fs.appendFileSync(file('ledger.jsonl'), JSON.stringify({ t: Date.now(), before, after }) + '\n');
  const outputs = file('outputs');
  if (fs.existsSync(outputs)) for (const f of fs.readdirSync(outputs)) {
    const p = path.join(outputs, f);
    if (Date.now() - fs.statSync(p).mtimeMs > WEEK) fs.unlinkSync(p);
  }
  return { toolOutput: out };
};
