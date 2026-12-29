const { tasks, describe } = require('../lib/models');
module.exports = ({ transcript_path }) => { const t = tasks(transcript_path).pop(); return t ? { message: `Model: ${describe(t)}` } : {}; };
