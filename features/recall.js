// Finds past sessions in this project that share distinctive words with the prompt.
const fs = require('fs');
const { render } = require('../lib/digest'), { projectFile, firstTime } = require('../lib/paths');
const COMMON = new Set('about after again also because been before being could does done dont from have here into just like make more need only please should some than that their them then there these they this want what when where which will with work would your'.split(' '));
const words = s => new Set((s.toLowerCase().match(/[\p{L}\d_]{4,}/gu) ?? []).filter(w => !COMMON.has(w)));

module.exports = ({ prompt, cwd, session_id }) => {
  const past = fs.readFileSync(projectFile('memory', cwd), 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(e => e.id !== session_id);
  const docs = past.map(e => words(render(e))), asked = words(prompt);
  const score = d => [...asked].filter(w => d.has(w)).reduce((s, w) => s + 1 / docs.filter(x => x.has(w)).length, 0);
  const hits = past.map((e, n) => ({ e, shared: [...asked].filter(w => docs[n].has(w)).length, score: score(docs[n]) }))
    .filter(h => h.shared >= 3 || (h.shared >= 2 && asked.size <= 5)).sort((a, b) => b.score - a.score).slice(0, 2)
    .filter(h => firstTime(session_id, `recall-${h.e.id}`));
  if (!hits.length) return {};
  return { context: 'Possibly related past sessions (check against current files):\n' + hits.map(h => `[${new Date(h.e.t).toISOString().slice(0, 10)}] ${render(h.e).slice(0, 700)}`).join('\n---\n') };
};
