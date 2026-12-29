// Which model did each task: one entry per user prompt, subagents included.
const fs = require('fs'), path = require('path');
const { claudeDir } = require('./paths'), { records, content, isPrompt } = require('./transcript');
const label = id => { const m = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?!\d)/.exec(id); return m ? `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] ? '.' + m[3] : ''}` : id; };

const count = (into, d, seen) => {
  const { model, id, usage } = d.message ?? {};
  if (d.type !== 'assistant' || !model || model === '<synthetic>') return;
  const e = into[label(model)] ??= { requests: 0, tokens: 0 };
  if (!seen.has(id)) { seen.add(id); e.requests++; e.tokens += usage?.output_tokens ?? 0; }
};
function tasks(transcript) {
  const found = [], seen = new Set();
  let task;
  for (const d of records(transcript)) {
    if (d.isSidechain) continue;
    const text = d.type === 'user' && !d.isMeta && !d.isCompactSummary && content(d).find(b => b.type === 'text' && isPrompt(b.text))?.text;
    if (text) found.push(task = { prompt: text.replace(/\s+/g, ' ').trim(), time: d.timestamp, cwd: d.cwd, main: {}, agents: {} });
    if (task) count(task.main, d, seen);
  }
  const dir = path.join(transcript.replace(/\.jsonl$/, ''), 'subagents');
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.jsonl'))) {
    const rows = [...records(path.join(dir, f))], start = rows.find(r => r.timestamp)?.timestamp;
    const owner = found.findLast(t => t.time <= start);
    if (owner) for (const r of rows) count(owner.agents, r, seen);
  }
  return found.filter(t => Object.keys(t.main).length);
}
const show = used => Object.entries(used).sort((a, b) => b[1].tokens - a[1].tokens).map(([m, u]) => `${m} (${u.requests} request${u.requests > 1 ? 's' : ''}, ${(u.tokens / 1000).toFixed(1)}K tokens written)`).join(' + ');
const describe = t => show(t.main) + (Object.keys(t.agents).length ? `; subagents: ${show(t.agents)}` : '');

const recent = (max = 25) => {
  const root = path.join(claudeDir(), 'projects');
  if (!fs.existsSync(root)) return [];
  const files = fs.readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory()).flatMap(d => fs.readdirSync(path.join(root, d.name)).filter(f => f.endsWith('.jsonl')).map(f => path.join(root, d.name, f)));
  return files.flatMap(tasks).sort((a, b) => a.time < b.time ? 1 : -1).slice(0, max);
};
module.exports = { tasks, recent, describe };
