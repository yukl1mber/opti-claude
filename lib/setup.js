// Applies recommended settings and records each previous value, so revert() restores exactly those keys.
const fs = require('fs'), path = require('path');
const { claudeDir, file, readJson } = require('./paths');

const settingsFile = () => path.join(claudeDir(), 'settings.json');
const backupFile = () => file('backup.json');
const OVERLAP = /ponytail|token-saver|caveman|context-mode|headroom|claude-mem|model-router|handoff/i;
const RECOMMENDED = [
  [['env', 'ENABLE_TOOL_SEARCH'], 'true'],                      // MCP tool schemas sleep until searched for
  [['skillListingMaxDescChars'], 200],                          // skill descriptions stay short until loaded
  [['autoCompactWindow'], 200000],                              // every request resends the whole context
  [['fallbackModel'], ['opus', 'sonnet', 'haiku']],             // next model when one is down
];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const parent = (o, keys, create) => keys.slice(0, -1).reduce((x, k) => x?.[k] ?? (create ? (x[k] = {}) : undefined), o);
const save = (f, data) => { fs.writeFileSync(f + '.tmp', JSON.stringify(data, null, 2) + '\n'); fs.renameSync(f + '.tmp', f); };

const overlaps = () => {
  const on = readJson(settingsFile(), {}).enabledPlugins ?? {};
  const synced = path.join(claudeDir(), 'plugins', 'synced'), ids = Object.keys(on).filter(k => on[k]);
  if (fs.existsSync(synced)) for (const account of fs.readdirSync(synced, { withFileTypes: true }).filter(d => d.isDirectory()))
    for (const plugin of fs.readdirSync(path.join(synced, account.name))) {
      const name = readJson(path.join(synced, account.name, plugin, '.claude-plugin', 'plugin.json'), {}).name;
      if (name && on[`${name}@synced`] !== false) ids.push(`${name}@synced`);
    }
  return [...new Set(ids)].filter(id => OVERLAP.test(id) && !id.startsWith('opticlaude'));
};

function apply() {
  const settings = readJson(settingsFile(), {}), backup = readJson(backupFile(), []);
  const set = (keys, value) => {
    const p = parent(settings, keys, true), k = keys.at(-1);
    if (same(p[k], value)) return;
    backup.push({ keys, had: k in p, old: p[k], value });
    p[k] = value;
  };
  const disabled = overlaps();
  for (const [keys, value] of RECOMMENDED) if (parent(settings, keys)?.[keys.at(-1)] === undefined) set(keys, value);
  for (const id of disabled) set(['enabledPlugins', id], false);
  save(backupFile(), backup); // before settings, so a crash in between is still revertible
  save(settingsFile(), settings);
  return { disabled, changed: backup.length };
}

function revert() {
  const settings = readJson(settingsFile(), {}), kept = [];
  for (const { keys, had, old, value } of readJson(backupFile(), []).reverse()) {
    const p = parent(settings, keys), k = keys.at(-1);
    if (!p || !same(p[k], value)) { kept.push(keys.join('.')); continue; } // changed by the user since
    if (had) p[k] = old; else delete p[k];
    if (keys.length > 1 && !Object.keys(p).length) delete settings[keys[0]];
  }
  save(settingsFile(), settings);
  fs.rmSync(backupFile(), { force: true });
  return { kept };
}
const setEnabled = on => {
  const settings = readJson(settingsFile(), {});
  for (const id of Object.keys(settings.enabledPlugins ?? {})) if (id.startsWith('opticlaude@')) settings.enabledPlugins[id] = on;
  save(settingsFile(), settings);
};
module.exports = { apply, revert, overlaps, setEnabled, isApplied: () => fs.existsSync(backupFile()) };
