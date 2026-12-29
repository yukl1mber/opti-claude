#!/usr/bin/env node
// opticlaude Code Mode: one MCP tool, so many reads and searches become one small answer.
const run = require('./run'), { version } = require('../.claude-plugin/plugin.json');
const root = /^\$|^$/.test(process.env.OC_PROJECT ?? '') ? process.cwd() : process.env.OC_PROJECT;
const TOOL = {
  name: 'run_code',
  description: `Code Mode. Run JavaScript that reads and searches many files in one step; only what you console.log enters context. Prefer it over 3 or more Read/Grep/Glob calls, for counting or comparing, and for shortened outputs. Read-only: no writes, network or shell.
Helpers: read(path), lines(path, from, to), glob("src/**/*.ts") -> paths, grep(/re/, glob) -> [{file,line,text}], saved("oc-….txt") -> full text of a shortened output. Top-level await works. Print only what you need.`,
  inputSchema: { type: 'object', properties: { code: { type: 'string', description: 'JavaScript (ES module)' } }, required: ['code'] },
  annotations: { title: 'Code Mode', readOnlyHint: true, openWorldHint: false },
};
const HANDLERS = {
  initialize: p => ({ protocolVersion: p.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'opticlaude', version } }),
  ping: () => ({}),
  'tools/list': () => ({ tools: [TOOL] }),
  'tools/call': async ({ name, arguments: a }) => {
    if (name !== TOOL.name || typeof a?.code !== 'string') throw new Error('Expected run_code with a "code" string');
    const r = await run(a.code, root);
    return { content: [{ type: 'text', text: r.text }], isError: r.error };
  },
};
require('readline').createInterface({ input: process.stdin }).on('line', async line => {
  let m;
  try { m = JSON.parse(line); } catch { return; }
  if (m.id === undefined) return; // notification
  const reply = await (async () => {
    if (!HANDLERS[m.method]) return { error: { code: -32601, message: `Unknown method ${m.method}` } };
    try { return { result: await HANDLERS[m.method](m.params ?? {}) }; } catch (e) { return { error: { code: -32603, message: e.message } }; }
  })();
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, ...reply }) + '\n');
});
