// Command-specific filters. The engine and third_party/rtk/filters.json come from RTK (Apache 2.0), see THIRD_PARTY.md.
const RTK = require('../third_party/rtk/filters.json');

const OWN = {
  'git-status': { match_command: '^git status\\b', strip_lines_matching: ['^\\s*$', '^\\s*\\(use "git'] },
  'git-log': { match_command: '^git log\\b', strip_lines_matching: ['^\\s*$', '^\\s*(Co-authored-by|Signed-off-by):'], replace: [{ pattern: '^commit ([0-9a-f]{9})[0-9a-f]{31}', replacement: 'commit $1' }, { pattern: '^    ', replacement: ' ' }] },
  ls: { match_command: '^(ls|ll)\\b', strip_lines_matching: ['^total \\d+$', '^d.*\\s\\.\\.?$'], replace: [
    { pattern: '^d[rwxstST-]{9}\\S*\\s+\\d+\\s+\\S+\\s+\\S+\\s+\\d+\\s+\\S+\\s+\\S+\\s+\\S+\\s+(.+)$', replacement: '$1/' },
    { pattern: '^[-l][rwxstST-]{9}\\S*\\s+\\d+\\s+\\S+\\s+\\S+\\s+(\\d+)\\s+\\S+\\s+\\S+\\s+\\S+\\s+(.+)$', replacement: '$2  $1B' }] },
  npm: { match_command: '^(npm|pnpm|yarn) (i|install|ci|add|update)\\b', strip_lines_matching: ['^\\s*$', '(?i)^npm (warn|notice)', '(?i)packages are looking for funding', '^\\s*run `npm (fund|audit)'], on_empty: 'install: ok' },
};
// Rust regex to JavaScript: only the (?i) flag differs in these filters.
const re = (p, flags = '') => new RegExp(p.replace(/\(\?i\)/g, ''), flags + (p.includes('(?i)') ? 'i' : ''));
const truncate = (l, n) => { const c = [...l]; return c.length <= n ? l : n < 3 ? '...' : c.slice(0, n - 3).join('') + '...'; };

function apply(f, output) {
  let lines = output.replace(/\r?\n$/, '').split(/\r?\n/);
  if (f.strip_ansi) lines = lines.map(l => l.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, ''));
  for (const r of f.replace ?? []) { const p = re(r.pattern, 'g'); lines = lines.map(l => l.replace(p, r.replacement)); }
  const blob = lines.join('\n');
  for (const r of f.match_output ?? []) if (re(r.pattern).test(blob) && !(r.unless && re(r.unless).test(blob))) return r.message;
  const strip = f.strip_lines_matching?.map(p => re(p)), keep = f.keep_lines_matching?.map(p => re(p));
  if (strip) lines = lines.filter(l => !strip.some(p => p.test(l)));
  else if (keep) lines = lines.filter(l => keep.some(p => p.test(l)));
  if (f.truncate_lines_at) lines = lines.map(l => truncate(l, f.truncate_lines_at));
  const { head_lines: head, tail_lines: tail, max_lines: max } = f, total = lines.length;
  if (head && tail) { if (total > head + tail) lines = [...lines.slice(0, head), `... (${total - head - tail} lines omitted)`, ...lines.slice(-tail)]; }
  else if (head) { if (total > head) lines = [...lines.slice(0, head), `... (${total - head} lines omitted)`]; }
  else if (tail) { if (total > tail) lines = [`... (${total - tail} lines omitted)`, ...lines.slice(-tail)]; }
  if (max && lines.length > max) lines = [...lines.slice(0, max), `... (${lines.length - max} lines truncated)`];
  const result = lines.join('\n');
  return !result.trim() && f.on_empty ? f.on_empty : result;
}

// path:line:text search hits, with each path written once.
const groupHits = text => {
  let last, hits = 0;
  const lines = text.split('\n'), out = [];
  for (const l of lines) {
    const m = /^((?:[A-Za-z]:)?[^:\n]+):(\d+):(.*)$/.exec(l);
    if (!m) { out.push(l); last = undefined; continue; }
    hits++;
    if (m[1] !== last) out.push(`${last = m[1]}:`);
    out.push(`  ${m[2]}:${m[3]}`);
  }
  return hits > lines.length / 2 ? out.join('\n') : text;
};

// Filters assume they see one command's output, so anything combined or redirected is left alone.
const single = command => {
  const c = command.trim().replace(/^(cd\s+("[^"]*"|'[^']*'|[^\s;&|]+)\s*(&&|;)\s*)+/, '').replace(/^(\w+=\S*\s+)+/, '').replace(/^rtk\s+/, '').replace(/\s*2>(&1|\/dev\/null)\s*$/, '');
  return /[|;&\n<>]|\$\(|`/.test(c.replace(/"[^"]*"|'[^']*'/g, '')) ? '' : c;
};
module.exports = (output, command) => {
  if (/(^|[;&|]\s*)(rtk )?(grep|rg|git grep)\b/.test(command)) return groupHits(output);
  const c = single(command);
  if (!c) return output;
  const f = Object.values({ ...OWN, ...RTK }).find(f => re(f.match_command).test(c) && !(f.exclude_command && re(f.exclude_command).test(c)));
  if (!f) return output;
  const result = apply(f, output);
  return result.length < output.length ? result : output;
};
Object.assign(module.exports, { apply, RTK, OWN });
