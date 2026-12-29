// Picks a model for a subagent. Aliases always resolve to the newest version.
const HARD = /\b(debug|root cause|architect|design|security|race condition|refactor|review|prove|migrat|optimi[sz]e|why)\b/i;
const EASY = /\b(list|find|locate|search|look up|fetch|count|rename|format|extract|summari[sz]e|grep|where)\b/i;
const ROUTABLE = new Set(['general-purpose', 'claude', 'Explore']);

module.exports = Object.assign(({ tool_input: t, model }) => {
  if (t.subagent_type && !ROUTABLE.has(t.subagent_type)) return {};
  const task = `${t.description ?? ''} ${t.prompt ?? ''}`;
  if (HARD.test(task) || /haiku/i.test(model ?? '')) return {}; // keep the session's model
  const pick = EASY.test(task) && task.length < 1500 ? 'haiku' : 'sonnet';
  if (pick === 'sonnet' && /sonnet/i.test(model ?? '')) return {};
  return { toolInput: { ...t, model: pick }, message: `opticlaude: subagent routed to ${pick}` };
}, { HARD });
