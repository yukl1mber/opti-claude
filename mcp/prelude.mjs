// Helpers available inside run_code. The process can only read the project and saved outputs.
import fs from 'node:fs';
import path from 'node:path';
const SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'target', 'Library', 'Temp', 'obj', 'vendor', 'venv', '.venv', '__pycache__']);
const { root, outputs } = JSON.parse(process.env.OC);
const at = p => path.isAbsolute(p) ? p : path.join(root, p);
const toRegex = g => new RegExp('^' + g.replace(/[.+^$()|[\]\\]/g, '\\$&').replace(/\{([^}]*)\}/g, (_, s) => `(${s.replace(/,/g, '|')})`)
  .replace(/\*\*\/|\*\*|\*|\?/g, m => ({ '**/': '(?:.*/)?', '**': '.*', '*': '[^/]*', '?': '[^/]' })[m]) + '$');

globalThis.read = p => fs.readFileSync(at(p), 'utf8');
globalThis.lines = (p, from = 1, to = Infinity) => read(p).split('\n').slice(from - 1, to).join('\n');
globalThis.glob = (pattern = '**/*') => {
  const re = toRegex(pattern), found = [];
  (function walk(rel) {
    for (const e of fs.readdirSync(at(rel || '.'), { withFileTypes: true })) {
      const p = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) { if (!SKIP.has(e.name)) walk(p); } else if (e.isFile() && re.test(p)) found.push(p);
    }
  })('');
  return found;
};
globalThis.grep = (pattern, files = '**/*') => {
  const re = pattern instanceof RegExp ? new RegExp(pattern.source, pattern.flags.replace('g', '')) : new RegExp(pattern), hits = [];
  for (const file of Array.isArray(files) ? files : glob(files)) {
    if (fs.statSync(at(file)).size > 2e6) continue;
    const text = read(file);
    if (text.includes('\0')) continue;
    text.split('\n').forEach((l, i) => { if (re.test(l)) hits.push({ file, line: i + 1, text: l.trim().slice(0, 300) }); });
  }
  return hits;
};
globalThis.saved = name => fs.readFileSync(path.join(outputs, path.basename(name)), 'utf8');
