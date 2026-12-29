const fs = require('fs');
const digest = require('../lib/digest'), { projectFile, clearSeen } = require('../lib/paths');

module.exports = i => {
  if (i.hook_event_name !== 'StopFailure') clearSeen(i); // compaction and exit both drop earlier output from context
  const d = digest(i.transcript_path);
  if (!d) return {};
  const f = projectFile('memory', i.cwd);
  const others = fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(l => l && JSON.parse(l).id !== i.session_id) : [];
  const entry = { id: i.session_id, t: Date.now(), unfinished: i.hook_event_name === 'StopFailure', ...d };
  fs.writeFileSync(f, [...others.slice(-199), JSON.stringify(entry)].join('\n') + '\n');
  if (i.hook_event_name !== 'PreCompact') return {};
  return { raw: 'Keep the summary short: goal, decisions and why, files changed, what is verified, what is left, exact next step. Drop raw tool output.' };
};
