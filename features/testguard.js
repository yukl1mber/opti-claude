// Blocks the stop when a reply claims tests ran but the transcript shows none since the last edit.
const { blocks } = require('../lib/transcript');
const TEST_CMD = /\b(?:pytest|unittest|jest|vitest|mocha|ava|playwright test|cypress run|go test|cargo (?:nextest|test)|dotnet test|ctest|rspec|phpunit|gradlew? \S*test|mvn \S*(?:test|verify)|node --test|(?:npm|pnpm|yarn|bun)(?: run)? test|deno test|make (?:test|check)|tox)\b|\b(?:node|python3?|bash|sh)\s+\S*test\S*/i;
const SAYS_PASS = /\b(pass(es|ed|ing)?|succeed(s|ed)?|green)\b/i;
const HONEST = /\bno tests?\b|\bnone (?:ran|were run|exist)\b|\bnothing was (?:run|tested|verified)\b|\bnever ran\b|\b(?:did(?:n't| not)|have(?:n't| not)|could(?:n't| not)|not) (?:run|been run|tested?)\b/i;

module.exports = input => {
  if (HONEST.test(input.last_assistant_message)) return {};
  let state = 'not run', running = new Set();
  for (const b of blocks(input.transcript_path)) {
    if (b.type === 'tool_use' && /^(Edit|Write|NotebookEdit)$/.test(b.name) && !/\.(md|txt)$/i.test(b.input?.file_path ?? '')) state = 'not run';
    if (b.type === 'tool_use' && TEST_CMD.test(b.input?.command ?? '')) { state = 'ran'; running.add(b.id); }
    if (b.type === 'tool_result' && running.has(b.tool_use_id)) state = b.is_error ? 'failed' : 'ran';
  }
  if (state === 'ran' || (state === 'failed' && !SAYS_PASS.test(input.last_assistant_message))) return {};
  const lie = state === 'failed' ? 'SAID TESTS PASS, BUT THE LAST RUN FAILED' : 'SAID IT RAN TESTS BUT DID NOT';
  if (input.stop_hook_active) return { message: `🚨 OPTICLAUDE: CLAUDE STILL ${lie}. Do not trust that claim.` };
  return {
    decision: 'block',
    reason: `opticlaude: you claimed tests ran or passed, but ${state === 'failed' ? 'the last test run failed' : 'no test command ran since your last code edit'}. Run the relevant tests now and report the real result. If none exist, say so plainly.`,
    message: `🚨🚨 OPTICLAUDE: CLAUDE ${lie}. Forcing a real test run now.`,
  };
};
