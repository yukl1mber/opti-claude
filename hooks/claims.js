// "tests pass", "ran the tests", "all 12 tests passed"; not "you should run the tests".
exports.TEST_CLAIM = /\b(?:tests?|specs?|test suite)\b[^.\n]{0,40}\b(?:pass(?:es|ed|ing)?|succeed(?:s|ed)?|(?:is|are) green)\b|\b(?:I|I've|we)\s+(?:have\s+)?(?:re-?)?(?:ran|run|tested|executed)\b[^.\n]{0,40}\btests?\b|\ball\s+(?:\d+\s+)?(?:tests?|checks)\s+(?:pass|green)/i;
