const test = require('node:test'), assert = require('node:assert');
const commands = require('../lib/commands'), cases = require('../third_party/rtk/filters.test.json');
test(`matches RTK on its own ${cases.length} filter tests`, () => {
  const bad = cases.filter(c => commands.apply(commands.RTK[c.filter], c.input).trimEnd() !== c.expected.trimEnd());
  assert.deepEqual(bad.map(c => `${c.filter}: ${c.name}`), []);
});
test('everyday commands', () => {
  assert.equal(commands('-rw-r--r-- 1 me grp 120 Dec 29 21:08 a b.js\ndrwxr-xr-x 1 me grp 0 Dec 29 21:08 src\n', 'cd /x && ls -la'), 'a b.js  120B\nsrc/');
  assert.equal(commands('src/a.js:1:foo\nsrc/a.js:9:foo: bar\nC:\\x\\b.js:2:foo', 'grep -rn foo .'), 'src/a.js:\n  1:foo\n  9:foo: bar\nC:\\x\\b.js:\n  2:foo');
  assert.equal(commands('commit 0123456789012345678901234567890123456789\nAuthor: A\n\n    Fix\n', 'git log'), 'commit 012345678\nAuthor: A\n Fix');
});
test('combined commands are left alone', () => {
  for (const c of ['ls -la | sort', 'make; cat x', 'echo $(ls)', 'node x.js']) assert.equal(commands('total 5\n\nkeep', c), 'total 5\n\nkeep', c);
});
