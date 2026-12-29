const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const claudeDir = () => process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
// Outside the plugin's own data folder, so an uninstall can't delete the revert backup.
const dataDir = () => {
  const dir = path.join(claudeDir(), 'opticlaude');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};
const file = name => path.join(dataDir(), name);
const projectFile = (kind, cwd) => {
  fs.mkdirSync(file(kind), { recursive: true });
  return path.join(file(kind), crypto.createHash('sha1').update(path.resolve(cwd).toLowerCase()).digest('hex').slice(0, 16) + '.jsonl');
};
const readJson = (f, fallback) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { if (e.code === 'ENOENT') return fallback; throw e; } };
const isOff = () => fs.existsSync(file('off'));
// True the first time a key is seen in a session.
const firstTime = (session, key) => {
  fs.mkdirSync(file('seen'), { recursive: true });
  try { fs.writeFileSync(path.join(file('seen'), `${session}-${key}`.replace(/[^\w-]/g, '_')), '', { flag: 'wx' }); return true; }
  catch { return false; }
};
// Lines already shown, per conversation (a subagent has its own context).
const seenFile = i => { fs.mkdirSync(file('shown'), { recursive: true }); return path.join(file('shown'), `${i.session_id}-${i.agent_id ?? 'main'}`.replace(/[^\w-]/g, '_')); };
const loadSeen = i => { try { return new Set(fs.readFileSync(seenFile(i), 'utf8').split('\n')); } catch { return new Set(); } };
const saveSeen = (i, seen) => fs.writeFileSync(seenFile(i), [...seen].slice(-20000).join('\n'));
const clearSeen = i => fs.rmSync(seenFile(i), { force: true });
module.exports = { loadSeen, saveSeen, clearSeen, claudeDir, dataDir, file, projectFile, readJson, isOff, firstTime };
