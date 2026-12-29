#!/usr/bin/env node
const { COMMANDS } = require('../features/control');
const command = COMMANDS[process.argv[2]];
console.log(command ? command() : `Usage: opticlaude ${Object.keys(COMMANDS).join('|')}`);
process.exitCode = command ? 0 : 1;
