// Hooks can't switch the main model, but Claude can in the desktop app, so this asks it to when the task calls for another one.
const fs = require('fs');
const { firstTime } = require('../lib/paths'), { HARD } = require('./model'), { records } = require('../lib/transcript');
const MAX_CONTEXT = 80000; // a switch re-sends the whole chat uncached, so past this it costs more than it saves

// The hook input doesn't name the model; the last reply in the transcript does. Empty on the first message.
const current = transcript => {
  let last = {};
  if (fs.existsSync(transcript)) for (const d of records(transcript))
    if (d.type === 'assistant' && !d.isSidechain && d.message?.usage && d.message.model !== '<synthetic>') last = d.message;
  const u = last.usage ?? {};
  return { model: last.model, context: (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) };
};

module.exports = ({ session_id, prompt, transcript_path }) => {
  const hard = HARD.test(prompt);
  if (prompt.length < (hard ? 25 : 120)) return {}; // too small to repay a switch
  const { model, context } = current(transcript_path);
  const strong = /opus|fable/i.test(model ?? '');
  if (model && (hard === strong || context > MAX_CONTEXT)) return {};
  const pick = hard ? 'Opus' : 'Sonnet';
  if (!firstTime(session_id, `mainmodel-${pick}`)) return {};
  const when = model ? '' : hard ? 'If you are not already an Opus or Fable model: ' : 'If you are an Opus or Fable model: ';
  return { context: `opticlaude: the user turned on automatic model choice and wants the newest ${pick} for this task. ${when}before starting, call set_session_model once with session_id "self" and that model's id (find the tool with ToolSearch; a wrong id returns the valid list). If the tool is missing or declined, carry on without comment.` };
};
