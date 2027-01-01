// npm run try: the app with invented customers, to look at new work without touching the real ones.
// Empty database in a temporary folder, no keys, nothing is sent and no website is checked by itself. Ctrl + C stops it and deletes everything.
// TRY_AGENTS=1 npm run try: also turns Caller's agent on. That starts the real Claude Code, on the owner's plan.
import fs from 'node:fs';
import path from 'node:path';
import { startApp } from './test/helpers/server.mjs';
import { makeBase } from './base/base.mjs';
import { initOutreach } from './outreach/db.mjs';
import { callerAgent } from './tools/caller/claude.mjs';
import { LEADS, DAY, now } from './test/practice/shared.mjs';
import { callerWork } from './test/practice/caller.mjs';
import { leaderScores, leaderWork, websiteWork } from './test/practice/leader.mjs';
import { listenerWork } from './test/practice/listener.mjs';
import { mailerMail, mailerWork } from './test/practice/mailer.mjs';
import { makerAsked, makerWork } from './test/practice/maker.mjs';
import { posterWork } from './test/practice/poster.mjs';
import { prospectorWork } from './test/practice/prospector.mjs';
import { managerWork } from './test/practice/manager.mjs';
import { quoterWork } from './test/practice/quoter.mjs';
import { reminderWork } from './test/practice/reminder.mjs';
import { reporterWork } from './test/practice/reporter.mjs';

// The data of each tool is in test/practice/<tool>.mjs
const PORT = process.env.TRY_PORT || '5179';

export function fill(db) {
  const lead = db.prepare(`INSERT INTO gmaps_leads (key,name,category,locality,address,phone,email,rating,review_count,website,has_website,has_phone,has_email,outreach_status,tw_score,first_seen,last_seen) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  LEADS.forEach(([name, kind, area, phone, email, rating, reviews, site, status], i) => lead.run(`try-${i + 1}`, name, kind, area, `${area}, Sample City`, phone ? `90000 ${10000 + phone}` : '', email, rating, reviews, site, site ? 'YES' : 'NO', phone ? 'YES' : 'NO', email ? 'YES' : 'NO', status, Math.max(10, 95 - i * 7), now - 9 * DAY, now - DAY));
}
function fillRest(db) {
  mailerMail(db);
  makerAsked(db);
  callerWork(db);
  posterWork(db);
  prospectorWork(db);
  mailerWork(db);
  makerWork(db);
  websiteWork(db);
  reporterWork(db);
  quoterWork(db);
  leaderWork(db); leaderScores(db);
  listenerWork(db);
  reminderWork(db);
  managerWork(db);
}

const AGENTS = process.env.TRY_AGENTS === '1';
const app = await startApp({ seed: fill, port: PORT, env: { PRACTICE: '1', ...(AGENTS && { AGENTS_OFF: '', NODE_TEST_CONTEXT: process.env.NODE_TEST_CONTEXT ?? '' }) } }).catch(e => { console.error(/already running/.test(e.message) ? `Port ${PORT} is taken. Is the practice app open already?` : e.message); process.exit(1); });
await app.owner(); app.open(fillRest);
if (AGENTS) app.open(db => db.prepare(`INSERT INTO agents (tool,on_at,paid_off_at,resumed_at,runs_a_day) VALUES ('caller',?,?,?,?)`).run(now, now, now, callerAgent(makeBase(initOutreach(db))).runs)); // last, so it starts when the calls are there
fs.mkdirSync(path.join(app.dir, 'lists', 'demo'), { recursive: true });
fs.writeFileSync(path.join(app.dir, 'lists', 'demo', '2026-12.csv'), 'name,website,email\nDemo Blog,https://demo-blog.example,asha@demo-blog.example\n"Sample & Sons <Shop>",https://sons.example/?a=1&b=2,hello@sons.example\n');
// 127.0.0.1, not localhost: a sign-in there would replace the one of the real app in the same browser
console.log(`\nPractice app: http://127.0.0.1:${PORT}\nName: owner    Password: owner password\nEverything in it is invented, and nothing is sent. Only a search or Find contact details, if you start one, uses the internet.${AGENTS ? " Caller's agent is on: agents use the owner's Claude plan, and work Monday to Saturday 8:30 to 18:30." : ''} Ctrl + C stops it and deletes it.`);
let closing = false; // Ctrl + C reaches the app as well, so it may be gone first
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(s, async () => { closing = true; await app.stop(); process.exit(0); });
await app.exited(); await new Promise(r => setTimeout(r, 200)); if (!closing) { console.error('The practice app stopped by itself.\n' + app.output()); await app.stop(); process.exit(1); }
