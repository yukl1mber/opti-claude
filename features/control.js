// "opticlaude on|off|status|setup|remove|bench", typed as a plain message. Answers without calling the model.
const fs = require('fs');
const { file, isOff } = require('../lib/paths'), setup = require('../lib/setup'), bench = require('../lib/bench'), models = require('../lib/models');
const list = a => a.length ? a.join(', ') : 'none';
const COMMANDS = {
  setup() { fs.rmSync(file('off'), { force: true }); const r = setup.apply(); return `Set up. Overlapping plugins disabled (not deleted): ${list(r.disabled)}. New sessions use the new settings. Undo with "opticlaude off".`; },
  on() { return COMMANDS.setup(); },
  off() { const { kept } = setup.revert(); fs.writeFileSync(file('off'), ''); return `Off. Your previous settings and plugins are restored.${kept.length ? ` Left alone because you changed them since: ${kept.join(', ')}.` : ''} "opticlaude on" turns it back on.`; },
  remove() { const r = COMMANDS.off(); setup.setEnabled(false); return `${r}\nPlugin disabled too. To delete it: claude plugin uninstall opticlaude@opticlaude`; },
  bench() { const b = bench(8000); return `Replayed your past tool output: ${b.percent}% smaller (about ${Math.round((b.before - b.after) / 4).toLocaleString('en')} tokens). ${Object.entries(b.per).filter(([, [x, y]]) => x > y).map(([n, [x, y]]) => `${n} ${Math.round(100 * (1 - y / x))}%`).join(', ')}`; },
  models() {
    let project;
    return models.recent().map(t => {
      const name = (t.cwd ?? '?').split(/[\\/]/).pop(), head = name === project ? '' : `\n${project = name}\n`;
      return `${head}  ${new Date(t.time).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })}  "${t.prompt.slice(0, 70)}"\n      ${models.describe(t)}`;
    }).join('\n').trim() || 'No tasks recorded yet.';
  },
  status() { const l = bench.live(); return `opticlaude is ${isOff() ? 'off' : 'on'}, settings ${setup.isApplied() ? 'applied' : 'not applied'}. ${l ? `Shortened ${l.outputs} outputs by ${l.percent}%, about ${l.tokens.toLocaleString('en')} tokens.` : 'Nothing shortened yet.'}`; },
};
module.exports = ({ prompt }) => ({ decision: 'block', reason: COMMANDS[prompt.trim().split(/\s+/)[1].toLowerCase()]() });
module.exports.COMMANDS = COMMANDS;
