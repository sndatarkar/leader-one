// claude-connector.mjs — started by the Claude desktop app. Lets Claude write draft emails and posts in the app.
// One JSON message per line on stdin and stdout (Model Context Protocol). Nothing else may be printed to stdout.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { openDb } from './base/changes.mjs';
import { OLD_ACTIONS } from './base/old-tools.mjs';
import { findTools, makeTools, TOOLS_DIR } from './base/tools.mjs';
import { codeVersion, whatToRestart } from './base/version.mjs';
import { initOutreach } from './outreach/db.mjs';
import { makeClaudeTools } from './outreach/claude.mjs';
import { readSite } from './outreach/site.mjs';
import { makeProspectTools } from './prospects/claude.mjs';
import { makeReader } from './prospects/reader.mjs';
import { NAME } from './base/name.mjs';

const file = process.env.DB_FILE || path.join(path.dirname(fileURLToPath(import.meta.url)), 'leads.db');
if (!fs.existsSync(file)) { console.error(`Can't find ${file}. Start ${NAME} once first.`); process.exit(1); }
const VERSION = codeVersion(); // of the files as they are now, while they are being loaded
let O; // only opened: the app alone changes the database
try { O = initOutreach(openDb(file)); } catch (e) { console.error(`Can't open ${file}. Start ${NAME} once first. (${e.message})`); process.exit(1); }
const outside = process.env.POSTER_OFFLINE === '1' ? { get: async () => { throw new Error('offline'); } } : {}; // for tests. Never the keys: this connection sends nothing
const sets = [makeClaudeTools({ O, readSite }), makeProspectTools({ O, reader: makeReader() })], toolSet = (name) => sets.find(s => s.list.some(t => t.name === name));

process.on('unhandledRejection', (e) => console.error('Something went wrong in the background:', e)); // a slip in one tool doesn't end the connection for all
const { claude } = makeTools({ O, found: await findTools(process.env.TOOLS_DIR || TOOLS_DIR), taken: OLD_ACTIONS, outside });

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const fail = (code, message) => { throw Object.assign(new Error(message), { code }); };
const namesOf = (tools) => tools.map(t => t.name).join(); let told = null; // the actions Claude was told about
async function answer(method, p = {}) {
  if (method === 'initialize') return { protocolVersion: VERSIONS.includes(p.protocolVersion) ? p.protocolVersion : VERSIONS[0], capabilities: { tools: { listChanged: true } }, serverInfo: { name: 'leader-one', title: NAME, version: '1.0.0' },
    instructions: `${NAME} was called Leader-One before, and a request may still use that name. Writes personal outreach emails as drafts in ${NAME}. For new businesses start with businesses_to_write, for follow-ups with followups_to_write, and follow the rules they return. A person approves every email. For Calendly users in Prospects, who hear about Meeticulous, start with prospects_to_write. Also drafts X posts in Poster. For those, start with poster_round. To check drafts that another session wrote, start with posts_to_check. Each post is approved by a person or, in hands-off mode, goes out once it was checked. Also writes what to say on a phone call in Caller. For those, start with calls_to_prepare.` };
  if (method === 'ping') return {};
  if (method === 'tools/list') { const tools = [...sets.flatMap(s => s.list), ...claude.list()]; told = namesOf(tools); return { tools }; }
  if (method === 'tools/call') {
    const tools = toolSet(p.name); let r, said;
    try { const old = whatToRestart(O, VERSION); r = old ? { error: old } : await (tools ?? claude).call(p.name, p.arguments); said = JSON.stringify(r, null, 1); } catch (e) { console.error(e); r = { error: `${NAME} had a problem. Try again.` }; said = JSON.stringify(r); }
    if (r == null) fail(-32602, 'Unknown tool');
    return { content: [{ type: 'text', text: said }], isError: !!r.error };
  }
  fail(-32601, 'Method not found');
}

// The list grows once the app has made its tables, and changes when the owner switches a tool. Claude is told once each time
setInterval(() => {
  if (told === null) return;
  try { const now = namesOf([...sets.flatMap(s => s.list), ...claude.list()]); if (now === told) return; told = now; } catch { return; } // the database is busy: next time
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/tools/list_changed' }) + '\n');
}, 3000).unref();

readline.createInterface({ input: process.stdin }).on('line', async (line) => {
  let m; try { m = JSON.parse(line); } catch { return; }
  if (m?.id === undefined || !m.method) return; // a notification needs no answer
  let out; try { out = { result: await answer(m.method, m.params) }; } catch (e) { out = { error: { code: e.code || -32603, message: e.message } }; }
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, ...out }) + '\n');
}).on('close', () => process.exit(0));
