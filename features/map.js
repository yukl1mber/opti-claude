// Compact folder map: directories with file counts, capped so it stays cheap.
const fs = require('fs'), path = require('path');
const SKIP = new Set(['node_modules', 'dist', 'build', 'target', 'Library', 'Temp', 'Logs', 'obj', 'bin', 'vendor', 'venv', '__pycache__', 'coverage']);
const MAX_CHARS = 1600;

module.exports = ({ cwd }) => {
  const lines = [], queue = [['', 0]];
  let size = 0;
  while (queue.length && size < MAX_CHARS) {
    const [rel, depth] = queue.shift();
    let entries;
    try { entries = fs.readdirSync(path.join(cwd, rel), { withFileTypes: true }); } catch { continue; }
    const files = entries.filter(e => e.isFile()).map(e => e.name);
    const shown = files.slice(0, depth ? 6 : 15).join(' ');
    const line = `${rel || '.'}/ ${shown}${files.length > (depth ? 6 : 15) ? ` +${files.length - (depth ? 6 : 15)}` : ''}`;
    if (files.length) { lines.push(line); size += line.length; }
    if (depth < 4) for (const e of entries)
      if (e.isDirectory() && !e.name.startsWith('.') && !SKIP.has(e.name)) queue.push([rel ? `${rel}/${e.name}` : e.name, depth + 1]);
  }
  const more = queue.length ? `\n(+${queue.length} folders not shown; use Glob)` : '';
  return { context: `Project map (go straight to the right file):\n${lines.join('\n').slice(0, MAX_CHARS)}${more}` };
};
