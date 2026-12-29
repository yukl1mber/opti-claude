// Continues automatically when the last session here was cut off by a usage limit.
const fs = require('fs');
const { render } = require('../lib/digest'), { projectFile } = require('../lib/paths');
module.exports = ({ cwd, session_id }) => {
  const last = JSON.parse(fs.readFileSync(projectFile('memory', cwd), 'utf8').trim().split('\n').pop());
  if (!last.unfinished || last.id === session_id || Date.now() - last.t > 2 * 864e5) return {};
  return { context: `Handoff: the last session here was cut off by a usage limit. Continue from this if the user wants to.\n${render(last)}`, message: 'opticlaude: loaded the handoff from your interrupted session' };
};
