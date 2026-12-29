// Shrinks tool output. Anything dropped is marked, and the caller saves the original.
const byCommand = require('./commands');
const LIMIT = 6000, DUMP_LIMIT = 12000, MIN_REPEAT = 6;
const DUMP = /(^|[;&]\s*)(?:rtk )?(cat|read|sed -n|head|tail|type|Get-Content|bat|git (diff|show))\b/;
const IMPORTANT = /\b(error|fail(ed|ure)?|exception|fatal|panic|warning|traceback|assert)/i;

const prune = v => {
  if (typeof v === 'string') return v.length > 400 && /^[A-Za-z0-9+/=_-]+$/.test(v) ? `<${v.length} chars of encoded data>` : v;
  if (Array.isArray(v)) return v.map(prune);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null && x !== '').map(([k, x]) => [k, prune(x)]));
  return v;
};
// A list of similar records becomes a table, so field names are written once.
const table = v => {
  if (Array.isArray(v)) {
    const keys = [...new Set(v.flatMap(r => r && typeof r === 'object' && !Array.isArray(r) ? Object.keys(r) : [null]))];
    const filled = v.reduce((n, r) => n + Object.keys(r ?? {}).length, 0);
    if (v.length >= 5 && !keys.includes(null) && filled >= v.length * keys.length * 0.6)
      return `table of ${v.length} rows, columns ${JSON.stringify(keys)}:\n${v.map(r => JSON.stringify(keys.map(k => r[k])).slice(1, -1)).join('\n')}`;
    return JSON.stringify(v);
  }
  // One level down covers the usual { items: [...] } wrapper.
  if (v && typeof v === 'object') return Object.entries(v).map(([k, x]) => `${k}: ${table(x)}`).join('\n');
  return JSON.stringify(v);
};
const asJson = t => { if (!/^\s*[[{]/.test(t)) return null; try { return table(prune(JSON.parse(t))); } catch { return null; } };

const collapse = text => {
  const out = [], shape = l => l.replace(/\d+/g, '#').trim();
  const lines = text.split('\n');
  for (let i = 0; i < lines.length;) {
    let j = i + 1;
    while (j < lines.length && shape(lines[j]) === shape(lines[i])) j++;
    if (j - i > 4 && !IMPORTANT.test(lines[i])) out.push(lines[i], `  … ${j - i - 2} similar lines …`, lines[j - 1]);
    else out.push(...lines.slice(i, j));
    i = j;
  }
  return out.join('\n');
};

const cut = (text, limit) => {
  if (text.length <= limit) return text;
  const head = text.slice(0, limit * 0.5).replace(/\n[^\n]*$/, ''), tail = text.slice(-limit * 0.3).replace(/^[^\n]*\n/, ''); // whole lines only
  const middle = text.slice(head.length, -tail.length).split('\n').filter(l => IMPORTANT.test(l)).map(l => l.slice(0, 300)).join('\n').slice(0, limit * 0.2);
  return `${head}\n… ${text.length - head.length - tail.length} chars cut${middle ? '; errors and warnings from that part:' : ''} …\n${middle ? middle + '\n… end of cut part …\n' : ''}${tail}`;
};

// Drops runs of lines this conversation has already been shown.
const delta = (text, seen) => {
  const lines = text.split('\n'), old = l => l.trim().length < 3 || seen.has(l), out = [];
  for (let i = 0; i < lines.length;) {
    let j = i;
    while (j < lines.length && old(lines[j])) j++;
    if (j - i >= MIN_REPEAT) out.push(lines[i], `  … ${j - i - 2} lines unchanged since shown earlier …`, lines[j - 1]);
    else { if (j === i) j++; out.push(...lines.slice(i, j)); }
    i = j;
  }
  return out.join('\n');
};

// `seen` is a Set of lines already in context; shown lines are added to it.
module.exports = (raw, command = '', seen = new Set()) => {
  const result = shrink(raw, command, seen);
  for (const l of result.split('\n')) seen.add(l);
  return result;
};
const shrink = (output, command, seen) => {
  const raw = byCommand(output, command);
  const dump = DUMP.test(command);
  const text = raw.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/[^\n]*\r(?!\n)/g, '').replace(/[ \t]+$/gm, '');
  if (dump) return cut(delta(text, seen), DUMP_LIMIT);
  return cut(asJson(text) ?? collapse(delta(text.replace(/\n{3,}/g, '\n\n'), seen)), LIMIT);
};
