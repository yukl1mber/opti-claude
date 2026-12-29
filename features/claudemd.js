const fs = require('fs');
module.exports = ({ tool_input }) => {
  const lines = fs.readFileSync(tool_input.file_path, 'utf8').split('\n').length;
  return lines > 100 ? { context: `opticlaude: this CLAUDE.md has ${lines} lines. Trim it to 50-100: keep commands, conventions and gotchas; cut what the code already shows.` } : {};
};
