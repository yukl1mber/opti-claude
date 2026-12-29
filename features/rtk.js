// Lets RTK condense shell commands. Asleep if the user already has RTK's own hook.
const { spawnSync } = require('child_process');
const { firstTime } = require('../lib/paths');
module.exports = input => {
  const r = spawnSync('rtk', ['hook', 'claude'], { input: JSON.stringify(input), encoding: 'utf8', timeout: 5000, windowsHide: true });
  if (r.error?.code === 'ENOENT' || !r.stdout?.trim()) return {}; // not installed, or nothing to rewrite
  const toolInput = JSON.parse(r.stdout).hookSpecificOutput?.updatedInput;
  if (!toolInput) return {};
  return { toolInput, context: firstTime(input.session_id, 'rtk') ? 'opticlaude: RTK condenses shell output. If a result is unusable, rerun it as `rtk bypass <command>`.' : undefined };
};
