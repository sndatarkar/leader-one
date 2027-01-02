// npm run try:replies [how many, default all 60] [how many to skip first, to go on after a run that ended early]: the real Claude reads invented replies and says what each means. By hand only.
// It uses the owner's Claude plan (one run for five replies) and the internet, so no test starts it. The app and its database are throwaway, and everything is deleted at the end.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promptFor, systemFor } from './base/agents/agents.mjs';
import { findProgram, PREFIX, start } from './base/agents/program.mjs';
import { makeBase } from './base/base.mjs';
import { initOutreach } from './outreach/db.mjs';
import { startApp } from './test/helpers/server.mjs';
import { REPLIES } from './test/practice/replies.mjs';

const MOST = 5, GOOD = 50 / 60, HARD = ['no', 'stop', 'careful'], MINUTE = 60_000;
// Mixed, so that no run gets five of one kind: every 7th, round and round
const mixed = REPLIES.map((_, i) => REPLIES[(i * 7) % REPLIES.length]), skip = Number(process.argv[3] ?? 0), asked = mixed.slice(skip, skip + Number(process.argv[2] ?? mixed.length)); if (!asked.length) { console.error('How many replies? A number from 1 to 60.'); process.exit(1); }
const program = findProgram(); if (!program) { console.error("Can't find claude.exe. Install Claude Code first."); process.exit(1); }

function fill(db) {
  const now = Date.now(), put = (table, row) => Number(db.prepare(`INSERT INTO ${table} (${Object.keys(row)}) VALUES (${Object.keys(row).map(() => '?')})`).run(...Object.values(row)).lastInsertRowid);
  asked.forEach((r, i) => {
    const key = `try-${i + 1}`, email = `hello@sample${i + 1}.example`; put('gmaps_leads', { key, name: `Sample Shop ${i + 1}`, category: 'Shop', locality: 'Sadar', email, outreach_status: 'replied', first_seen: now, last_seen: now });
    put('messages', { lead_key: key, kind: 'first', to_email: email, subject: 'Your page', body: 'Hello,\n\nPeople who look for you on Google may not find your timings.\n\nYou can do this yourself, or if you need my help, we can have a quick call. You can [schedule it here](https://studio.example/talk).', status: 'sent', approved_by: 1, approved_at: now - 3000 * MINUTE, sent_at: now - 3000 * MINUTE, message_id: `<m${i}@studio.example>` });
    put('replies', { lead_key: key, message_id: `<r${i}@sample.example>`, in_reply_to: `<m${i}@studio.example>`, from_email: email, subject: 'Re: Your page', body: r.said, received_at: now - (asked.length - i) * MINUTE, label: 'unsure' });
  });
  const O = initOutreach(db); O.setSetting('sending', { live: true, paused: true, testAddress: 'owner@studio.example' }); O.setSetting('services', 'Websites\nGoogle listing'); O.setSetting('identity', { senderName: 'Olive Owner', legalName: 'Sample Web Studio', address: '1 Sample Road' }); makeBase(O).customers.fill();
}

let running = null, stopped = false; for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { stopped = true; running?.stop(); });
async function run(file) {
  const began = Date.now(), refused = [];
  running = start({ program: [program], model: 'sonnet', actions: ['replies_to_answer', 'save_answer'], system: systemFor('Mailer', 'Writes emails and suggests answers. You approve each one', ''), prompt: `${promptFor('replies_to_answer')} Use count ${MOST}.`, connector: { command: process.execPath, args: [path.join(path.dirname(fileURLToPath(import.meta.url)), 'claude-connector.mjs')], env: { DB_FILE: file } },
    onLine(line, m) { for (const c of Array.isArray(m?.message?.content) ? m.message.content : []) if (c.type === 'tool_result' && c.is_error) refused.push((typeof c.content === 'string' ? c.content : (c.content ?? []).map(x => x.text).join(' ')).slice(0, 160)); } });
  const r = await running.done; running = null; console.log(`  ${r.state}${r.why ? `, ${r.why}` : ''}, ${Math.round((Date.now() - began) / 1000)} seconds, ${r.tokens ?? '?'} tokens, refused ${refused.length}${refused.map(x => `\n    ${x}`).join('')}`); return r.ok ? null : [r.why, r.error].filter(Boolean).join(': ') || r.state;
}

const app = await startApp(); let why = null;
try {
  await app.owner(); app.open(fill); const saved = () => app.open(db => db.prepare(`SELECT r.body said, s.meaning, s.text, s.none_why FROM mailer_suggestions s JOIN replies r ON r.id=s.reply_id`).all());
  console.log(`${asked.length} invented replies, about ${Math.ceil(asked.length / MOST)} runs. Starting ${program}`);
  for (let had = 0; had < asked.length && !why && !stopped;) { why = await run(app.file); const now = saved().length; if (!why && now === had) why = 'it saved nothing'; had = now; }
  const got = new Map(saved().map(r => [r.said, r])), all = asked.map(r => ({ ...r, got: got.get(r.said)?.meaning ?? null, read: got.has(r.said) })), rows = all.filter(r => r.read), unread = all.length - rows.length, right = rows.filter(r => r.got === r.meaning).length, softer = rows.filter(r => HARD.includes(r.meaning) && !HARD.includes(r.got));
  for (const r of rows.filter(x => x.got !== x.meaning)) console.log(`\n${HARD.includes(r.meaning) && !HARD.includes(r.got) ? '!! ' : ''}[${r.lang}] ${r.said}\n   a person: ${r.meaning}. Claude: ${r.got ?? 'saved without a meaning'}`);
  console.log(`\nRight: ${right} of ${rows.length}. Called something friendlier than a no, a stop or anger: ${softer.length}. Not read: ${unread}.${why ? ` Ended early: ${why}.` : ''}`);
  if (unread) why ??= 'not all were read'; if (right < GOOD * rows.length || softer.length) why ??= 'not good enough yet';
} catch (e) { why = e.message; console.error(`FAILED: ${why}`); } finally { await app.stop(); }
process.exitCode = why ? 1 : 0;
