// What the older tools bring to Today: one line for each person who waits, one for all drafts of a kind.
import test from 'node:test';
import assert from 'node:assert/strict';
import { addDnc } from '../base/dnc.mjs';
import { OLD_ACTIONS } from '../base/old-tools.mjs';
import { allTools, makeTools } from '../base/tools.mjs';
import { makeOffice } from './helpers/base.mjs';

const DAY = 86_400_000, { found } = await allTools();
const office = () => { const w = makeOffice(), tools = makeTools({ O: w.O, found, now: w.clock.now, taken: OLD_ACTIONS, log: (...a) => { throw new Error(a.join(' ')); } }); return { ...w, today: (u) => tools.today(u) }; };
const reply = (w, key, d = {}) => w.db.prepare(`INSERT INTO replies (lead_key,message_id,from_email,body,received_at,label,test,handled_at) VALUES (?,?,'x@demo.example',?,?,?,?,?)`).run(key, `<${Math.random()}@demo>`, d.body ?? 'Call me', d.at ?? w.clock.t, d.label ?? 'later', d.test ?? 0, d.handled ?? null);

test('nothing to do is an empty list', () => { const w = office(); assert.deepEqual(w.today(w.owner), []); });
test('a reply that waits is one job with their words. Tests are folded, automatic and answered ones are not there', () => {
  const w = office(), key = w.lead({ name: 'Demo Salon', outreach_status: 'replied' }); w.b.customers.fill(); reply(w, key, { at: w.clock.t - DAY }); reply(w, key, { test: 1 }); reply(w, key, { label: 'auto' }); reply(w, key, { label: 'stop' }); reply(w, key, { handled: 1 });
  const jobs = w.today(w.gita); assert.deepEqual(jobs.map(j => [j.tool, j.title, j.said, j.group, j.customerId, j.href]), [['mailer', 'Demo Salon', 'Call me', 'late', w.of('leader', key), undefined], ['mailer', 'Demo Salon', 'Call me', 'folded', w.of('leader', key), undefined]]); assert.equal(jobs[1].folded, 'Answers to your tests');
});
test('five drafts have a line of their own and wait for a yes. The others are folded, so they bury nothing', () => {
  const w = office(); for (let i = 0; i < 7; i++) w.message(w.lead(), { status: 'draft' }); const jobs = w.today(w.gita); assert.deepEqual(jobs.map(j => [j.id, j.group, j.folded]), [1, 2, 3, 4, 5].map(i => [`email-${i}`, 'approve', undefined]).concat([6, 7].map(i => [`email-${i}`, 'folded', 'More emails to approve'])));
  w.db.exec(`UPDATE messages SET status='unsure' WHERE id=1`); assert.deepEqual(w.today(w.gita).filter(j => j.group !== 'folded').map(j => [j.id, j.group]).sort(), [2, 3, 4, 5, 6].map(i => [`email-${i}`, 'approve']).concat([['problem-m1', 'today']]));
});
test('posts are for the owner, who approves them. An old draft is gone, and looking changes nothing', () => {
  const w = office(), post = (d) => w.db.prepare(`INSERT INTO poster_posts (voice,lane,kind,text,original,status,created_at,at,expires_at) VALUES ('founder','planned','tip','Hello','Hello','draft',?,?,?)`).run(w.clock.t, w.clock.t + DAY, d);
  post(null); post(w.clock.t - 1); assert.deepEqual(w.today(w.owner).map(j => [j.title, j.group]), [['1 post to read', 'approve']]); assert.deepEqual(w.today(w.gita), []); assert.equal(w.count('poster_posts', `status='draft'`), 2);
});
test('Prospector: only for the people the owner named', () => {
  const w = office(), id = w.prospect('coach.example'); w.b.customers.fill(); w.db.prepare(`INSERT INTO prospect_emails (prospect_id,number,subject,body,status,created_by) VALUES (?,1,'Hi','Hello','draft',1)`).run(id);
  assert.deepEqual(w.today(w.ravi).map(j => [j.id, j.title]), [['prospector-drafts', '1 email to read']]); assert.deepEqual(w.today(w.gita), []); assert.deepEqual(w.today({ ...w.ravi, active: 0 }), []);
});
test('blocked people and failed test emails leave Today, and no waiting reply is left out', () => {
  const w = office(), key = w.lead({ email: 'no@demo-no.example' }); w.message(key, { status: 'draft' }); const sure = w.lead(); w.message(sure, { status: 'unsure' }); w.message(w.lead(), { status: 'failed', test: 1 }); w.b.customers.fill();
  assert.deepEqual(w.today(w.gita).map(j => j.id), ['email-1', 'problem-m2']); addDnc(w.O, { email: 'no@demo-no.example', reason: 'Asked us' }); w.b.dnc.block(w.of('leader', sure), 'Asked us', w.gita); assert.deepEqual(w.today(w.gita), []);
  const blocked = w.lead({ outreach_status: 'replied' }); w.b.customers.fill(); w.b.dnc.block(w.of('leader', blocked), 'Asked us', w.gita); for (let i = 0; i < 3; i++) reply(w, blocked);
  for (let i = 0; i < 101; i++) reply(w, w.lead({ outreach_status: 'replied' }), { at: w.clock.t + i }); w.b.customers.fill(); assert.equal(w.today(w.gita).length, 101);
  const p = w.prospect('no-coach.example'); w.b.customers.fill(); w.db.prepare(`INSERT INTO prospect_emails (prospect_id,number,subject,body,status,created_by) VALUES (?,1,'Hi','Hello','draft',1)`).run(p); const theirs = () => w.today(w.ravi).filter(j => j.tool === 'prospector').map(j => j.id);
  assert.deepEqual(theirs(), ['prospector-drafts']); w.b.dnc.block(w.of('prospector', p), 'Asked us', w.ravi); assert.deepEqual(theirs(), []);
});
