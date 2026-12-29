// Trims lines already shown from the start and end of a repeated Read. Line numbers stay correct.
const { file, loadSeen, saveSeen } = require('../lib/paths'), fs = require('fs');
const MIN = 20;

const trim = (lines, known) => {
  let start = 0, end = lines.length;
  while (start < end && known(lines[start])) start++;
  while (end > start && known(lines[end - 1])) end--;
  if (start === lines.length) return { start: 0, end: 1 };          // nothing new: keep one line
  return { start: Math.max(0, start - 3), end: Math.min(lines.length, end + 3) }; // some context around the change
};
module.exports = input => {
  const r = input.tool_response, f = r?.file;
  if (typeof f?.content !== 'string' || !Number.isInteger(f.startLine)) return {};
  const seen = loadSeen(input), key = l => `${f.filePath}\0${l}`, lines = f.content.split('\n');
  const { start, end } = trim(lines, l => seen.has(key(l)));
  for (const l of lines) seen.add(key(l));
  saveSeen(input, seen);
  if (lines.length - (end - start) < MIN) return {};
  const content = lines.slice(start, end).join('\n');
  fs.appendFileSync(file('ledger.jsonl'), JSON.stringify({ t: Date.now(), before: f.content.length, after: content.length }) + '\n');
  return {
    toolOutput: { ...r, file: { ...f, content, startLine: f.startLine + start, numLines: end - start } },
    context: `opticlaude: lines ${f.startLine}-${f.startLine + lines.length - 1} were read; only ${f.startLine + start}-${f.startLine + end - 1} are shown because the rest is unchanged since you saw it earlier.`,
  };
};
module.exports.trim = trim;
