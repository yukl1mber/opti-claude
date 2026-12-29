const { firstTime } = require('../lib/paths'), bench = require('../lib/bench'), setup = require('../lib/setup');
module.exports = () => {
  if (!firstTime('install', 'welcome')) {
    const l = bench.live();
    return l ? { message: `opticlaude on. Shortened outputs are ${l.percent}% smaller so far, about ${l.tokens.toLocaleString('en')} tokens saved.` } : {};
  }
  const b = bench(5000), found = setup.overlaps();
  const result = b.before > 1e5 ? `Test on your own past sessions: tool output ${b.percent}% smaller.` : 'Not enough past sessions here to measure savings yet.';
  const offer = setup.isApplied() ? '' : ` Type "opticlaude setup" to also apply token-saving settings${found.length ? ` and disable overlapping plugins (${found.join(', ')})` : ''}. "opticlaude off" reverts everything.`;
  return { message: `opticlaude connected. ${result}${offer}` };
};
