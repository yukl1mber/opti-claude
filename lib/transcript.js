const fs = require('fs');
function* records(file) {
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) { try { yield JSON.parse(line); } catch {} }
}
const content = d => { const c = d.message?.content; return typeof c === 'string' ? [{ type: 'text', text: c }] : Array.isArray(c) ? c : []; };
function* blocks(file) {
  for (const d of records(file)) {
    if (d.subtype === 'compact_boundary' || d.isCompactSummary) yield { compacted: true };
    if (d.isMeta || d.isSidechain) continue;
    for (const b of content(d)) yield { role: d.message.role, ...b };
  }
}
const textOf = c => typeof c === 'string' ? c : (c ?? []).filter(b => b.type === 'text').map(b => b.text).join('\n');
// Something the user typed, not a notification, command output or hook feedback.
const isPrompt = text => !/^\s*(<|\[SYSTEM|\[Request|Stop hook feedback|Another Claude session)/.test(text);
module.exports = { records, content, blocks, textOf, isPrompt };
