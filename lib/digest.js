// Builds a session handoff from the transcript. Costs no model tokens.
const { blocks, isPrompt } = require('./transcript');
const SECRET = /\b(?:sk|pk|ghp|gho|xox[abp]|AKIA|AIza)[\w-]{12,}|\beyJ[\w-]+\.[\w-]+\.[\w-]+|((?:password|passwd|secret|token|api[_-]?key)\s*[:=]\s*)\S+/gi;
const clean = (s, n) => s.replace(SECRET, '$1[redacted]').replace(/\s+/g, ' ').trim().slice(0, n);

module.exports = transcript => {
  const prompts = [], files = new Set();
  let last = '';
  for (const b of blocks(transcript)) {
    if (b.type === 'text' && b.role === 'user' && isPrompt(b.text)) prompts.push(b.text);
    if (b.type === 'text' && b.role === 'assistant') last = b.text;
    if (b.type === 'tool_use' && /^(Edit|Write|NotebookEdit)$/.test(b.name)) files.add(b.input.file_path ?? b.input.notebook_path);
  }
  if (!prompts.length) return null;
  const later = [...new Set(prompts)].slice(1);
  return { goal: clean(prompts[0], 500), recent: later.slice(-3).map(p => clean(p, 250)), files: [...files].slice(-15), last: clean(last, 900) };
};
module.exports.render = d => [`Goal: ${d.goal}`, d.recent.length && `Later requests: ${d.recent.join(' | ')}`,
  d.files.length && `Files changed: ${d.files.join(', ')}`, d.last && `Last status: ${d.last}`].filter(Boolean).join('\n');
