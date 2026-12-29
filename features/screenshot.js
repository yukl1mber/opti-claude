// Screenshots at 60% scale cost about a third of the tokens. Click coordinates stay full-size, and an explicit scale wins.
const SCALE = 0.6;
const isShot = i => i?.action === 'screenshot' && i.scale === undefined;
module.exports = ({ tool_input: t }) => {
  if (isShot(t)) return { toolInput: { ...t, scale: SCALE } };
  if (!Array.isArray(t.actions) || !t.actions.some(a => isShot(a.input))) return {};
  return { toolInput: { ...t, actions: t.actions.map(a => isShot(a.input) ? { ...a, input: { ...a.input, scale: SCALE } } : a) } };
};
