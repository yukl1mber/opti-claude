#!/usr/bin/env node
// Dispatcher: a feature's code loads only when its wake check passes.
const fs = require('fs'), path = require('path');
const { claudeDir, dataDir, isOff, projectFile, readJson } = require('../lib/paths');
const { TEST_CLAIM } = require('./claims');

const PROJECT_FILES = ['.git', 'package.json', 'pyproject.toml', 'Cargo.toml', 'go.mod', 'ProjectSettings', 'project.godot', 'CLAUDE.md'];
const isProject = dir => PROJECT_FILES.some(f => fs.existsSync(path.join(dir, f)));
const size = r => (typeof r === 'string' ? r : JSON.stringify(r ?? '')).length;
const isEdit = i => /^(Edit|Write)$/.test(i.tool_name);
const isClaudeMd = i => /(^|[\\/])CLAUDE\.md$/i.test(i.tool_input?.file_path ?? '');

const userSettings = () => readJson(path.join(claudeDir(), 'settings.json'), {});
const hasRtkHook = () => /\brtk(\.exe)?"? hook\b/.test(JSON.stringify(userSettings().hooks ?? {}));
const isSetUp = () => fs.existsSync(path.join(dataDir(), 'backup.json'));

const FEATURES = {
  SessionStart: {
    welcome: i => i.source !== 'compact',
    rules: () => true,
    map: i => i.source !== 'resume' && isProject(i.cwd),
    resume: i => i.source !== 'resume' && fs.existsSync(projectFile('memory', i.cwd)),
  },
  UserPromptSubmit: {
    control: i => /^\s*opticlaude\s+(on|off|status|setup|remove|bench|models)\s*$/i.test(i.prompt),
    mainmodel: isSetUp,
    recall: i => i.prompt.length > 20 && fs.existsSync(projectFile('memory', i.cwd)),
  },
  PreToolUse: {
    model: i => /^(Agent|Task)$/.test(i.tool_name) && !i.tool_input.model,
    coderules: isEdit,
    rtk: i => i.tool_name === 'Bash' && !hasRtkHook(),
    screenshot: i => /^mcp__Claude_Browser__/.test(i.tool_name) && JSON.stringify(i.tool_input).includes('"screenshot"'),
  },
  PostToolUse: {
    claudemd: i => isEdit(i) && isClaudeMd(i),
    reread: i => i.tool_name === 'Read' && !!i.tool_response?.file?.content,
    squeeze: i => !isEdit(i) && i.tool_name !== 'Read' && !i.tool_name.endsWith('__run_code') && size(i.tool_response) > 1500,
  },
  Stop: { testguard: i => TEST_CLAIM.test(i.last_assistant_message ?? ''), taskmodel: () => true },
  PreCompact: { handoff: () => true },
  SessionEnd: { handoff: () => true },
  StopFailure: { handoff: () => true },
};

// Features return { context, message, decision, reason, toolInput, toolOutput, raw }.
function run(input) {
  const results = [];
  for (const [name, wake] of Object.entries(FEATURES[input.hook_event_name] ?? {})) {
    if (isOff() && name !== 'control') continue;
    try {
      if (wake(input)) results.push(require(`../features/${name}`)(input) ?? {});
      if (results.at(-1)?.decision === 'block' && input.hook_event_name === 'UserPromptSubmit') break; // answered already
    } catch (e) {
      // A broken feature must never break the session, but must leave a trace.
      fs.appendFileSync(path.join(dataDir(), 'errors.log'), `${new Date().toISOString()} ${name}: ${e.stack}\n`);
    }
  }
  return results;
}

function format(event, results) {
  const join = key => results.map(r => r[key]).filter(Boolean).join('\n\n');
  const pick = key => results.find(r => r[key] !== undefined)?.[key];
  const specific = {
    additionalContext: join('context') || undefined,
    updatedInput: pick('toolInput'),
    updatedToolOutput: pick('toolOutput'),
  };
  const out = { decision: pick('decision'), reason: pick('reason'), systemMessage: join('message') || undefined };
  if (Object.values(specific).some(v => v !== undefined)) out.hookSpecificOutput = { hookEventName: event, ...specific };
  return JSON.parse(JSON.stringify(out));
}

const dispatch = input => format(input.hook_event_name, run(input));

if (require.main === module) {
  const input = JSON.parse(fs.readFileSync(0, 'utf8'));
  const results = run(input), raw = results.find(r => r.raw)?.raw;
  const out = format(input.hook_event_name, results);
  if (raw) process.stdout.write(raw);
  else if (Object.keys(out).length) process.stdout.write(JSON.stringify(out));
}
module.exports = { dispatch, FEATURES };
