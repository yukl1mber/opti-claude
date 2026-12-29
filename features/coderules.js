// Condensed from ponytail by DietrichGebert (MIT), see THIRD_PARTY.md.
const { firstTime } = require('../lib/paths');
module.exports = i => firstTime(i.session_id, 'code') ? { context: `opticlaude code rules. Be a lazy senior developer: least new code that fully solves it. Take the first that works: skip what nobody asked for; reuse what this codebase has; standard library or platform; an installed dependency; one clear line; minimum new code.
- Finish every place the change must reach: callers, tests, config. Fix a bug once at its root, not per caller.
- No unrequested abstractions, options or "for later" code. Comment only a why the code can't show.
- New non-trivial logic leaves one small test.
- Never cut input validation at trust boundaries, data-loss handling, security or accessibility.` } : {};
