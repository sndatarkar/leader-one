// What the older tools bring to Today: one line for each person who waits, one for all drafts of a kind.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OLD_ACTIONS } from '../base/old-tools.mjs';
import { makeTools } from '../base/tools.mjs';
import { makeOffice } from './helpers/base.mjs';

const DAY = 86_400_000;
const office = () => { const w = makeOffice(), tools = makeTools({ O: w.O, found: [], now: w.clock.now, taken: OLD_ACTIONS, log: (...a) => { throw new Error(a.join(' ')); } }); return { ...w, today: (u) => tools.today(u) }; };
const reply = (w, key, d = {}) => w.db.prepare(`INSERT INTO replies (lead_key,message_id,from_email,body,received_at,label,test,handled_at) VALUES (?,?,'x@demo.example',?,?,?,?,?)`).run(key, `<${Math.random()}@demo>`, d.body ?? 'Call me', d.at ?? w.clock.t, d.label ?? 'later', d.test ?? 0, d.handled ?? null);

test('nothing to do is an empty list', () => { const w = office(); assert.deepEqual(w.today(w.owner), []); });
test('a reply that waits is one job with their words. Tests, automatic and answered ones are not', () => {
  const w = office(), key = w.lead({ name: 'Demo Salon', outreach_status: 'replied' }); w.b.customers.fill(); reply(w, key, { at: w.clock.t - DAY }); reply(w, key, { test: 1 }); reply(w, key, { label: 'auto' }); reply(w, key, { label: 'stop' }); reply(w, key, { handled: 1 });
  const jobs = w.today(w.gita); assert.deepEqual(jobs.map(j => [j.tool, j.title, j.said, j.group, j.customerId, j.href]), [['mailer', 'Demo Salon', 'Call me', 'late', w.of('leader', key), '/old#replies']]);
});
test('many drafts are one line, and wait for a yes', () => {
  const w = office(); for (let i = 0; i < 3; i++) w.message(w.lead(), { status: 'draft' }); const jobs = w.today(w.gita); assert.deepEqual(jobs.map(j => [j.id, j.title, j.group]), [['mailer-drafts', '3 emails to read', 'approve']]);
  w.db.exec(`UPDATE messages SET status='unsure' WHERE id=1`); assert.deepEqual(w.today(w.gita).map(j => j.title), ['2 emails to read', '1 email needs a look']);
});
test('posts are for the owner, who approves them. An old draft is gone, and looking changes nothing', () => {
  const w = office(), post = (d) => w.db.prepare(`INSERT INTO poster_posts (voice,lane,kind,text,original,status,created_at,at,expires_at) VALUES ('founder','planned','tip','Hello','Hello','draft',?,?,?)`).run(w.clock.t, w.clock.t + DAY, d);
  post(null); post(w.clock.t - 1); assert.deepEqual(w.today(w.owner).map(j => [j.title, j.group]), [['1 post to read', 'approve']]); assert.deepEqual(w.today(w.gita), []); assert.equal(w.count('poster_posts', `status='draft'`), 2);
});
test('Prospector: only for the people the owner named', () => {
  const w = office(), id = w.prospect('coach.example'); w.b.customers.fill(); w.db.prepare(`INSERT INTO prospect_emails (prospect_id,number,subject,body,status,created_by) VALUES (?,1,'Hi','Hello','draft',1)`).run(id);
  assert.deepEqual(w.today(w.ravi).map(j => [j.id, j.title]), [['prospector-drafts', '1 email to read']]); assert.deepEqual(w.today(w.gita), []); assert.deepEqual(w.today({ ...w.ravi, active: 0 }), []);
});
