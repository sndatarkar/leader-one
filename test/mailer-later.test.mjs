// "Later" on a reply: it is put away, and the customer comes back on a day with a text ready. Nothing leaves by itself. Everyone here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AGAIN } from '../tools/mailer/again.mjs';
import { ANSWER, fails, good, replyOffice } from './helpers/mailer-agent.mjs';
import { RAJ } from './helpers/base.mjs';

const HOUR = 3_600_000, DAY = 24 * HOUR, D = (d) => Date.parse(`${d}T00:00+05:30`), MARCH = D('2027-03-01'); // the office opens on Monday 21 December 2026, at 10:30
const later = (w, r, dueAt = MARCH, as) => w.post(`/replies/${r.id}/later`, { dueAt }, as);

test('Later puts the reply away and brings the customer back on its day, with a text ready', async () => {
  const w = replyOffice(), r = w.replied('Ask me in March'), o = await w.open(r); assert.deepEqual([o.later, o.call], [{ dueAt: MARCH, found: true }, null]);
  assert.equal(good(await later(w, r, o.later.dueAt)).said, 'Back on Monday 1 March'); const [s] = w.steps(); assert.deepEqual([s.type, s.customerId, s.brandId, s.line, s.note, s.dueAt, s.when], ['email', r.customer, RAJ, 'Write to them again', 'They wrote: "Ask me in March"', MARCH, 'day']);
  const row = w.db.prepare('SELECT label, label_source s, handled_at h FROM replies WHERE id=?').get(r.id); assert.deepEqual([row.label, row.s, row.h], ['later', 'person', w.clock.t]); assert.equal(w.jobs().find(j => j.id === `step-${s.id}`).group, 'later');
  w.clock.t = MARCH + 11 * HOUR; w.O.setSetting('inbox', { lastOkAt: w.clock.t }); assert.equal(w.jobs().find(j => j.id === `step-${s.id}`).group, 'today'); const m = await w.post(`/jobs/step-${s.id}/open`); assert.deepEqual([m.subject, m.body, m.note], [AGAIN.en.subject, AGAIN.en.body, 'They wrote: "Ask me in March"']);
  await w.go(3); assert.equal(w.box.out.length, 0, 'not without a person'); good(await w.post(`/emails/${m.ref}/approve`)); w.clock.add(60_000); await w.go(2); assert.equal(w.box.out.length, 1);
});
test("the agent's words decide the day when there are some, else the whole reply", async () => {
  const w = replyOffice(), r = w.replied('We moved in June. Write to me in March.'); assert.equal((await w.open(r)).later.found, false); good(await w.says(r, { answer_needed: false, reason: 'Another time.', meaning: 'later', meaning_words: 'Write to me in March' }));
  assert.deepEqual((await w.open(r)).later, { dueAt: MARCH, found: true }); good(await later(w, r)); assert.equal(w.steps()[0].note, 'They wrote: "Write to me in March"');
});
test('words that show another meaning, or that name no day, hide no day that stands in the reply', async () => {
  for (const [meaning, words] of [['question', 'What does it cost?'], ['later', 'Not now.']]) {
    const w = replyOffice(), r = w.replied('Not now. What does it cost? Write to me in March.'); good(await w.says(r, { ...ANSWER, meaning, meaning_words: words })); assert.deepEqual((await w.open(r)).later, { dueAt: MARCH, found: true }, meaning);
    good(await w.post(`/replies/${r.id}/label`, { label: 'later' })); assert.deepEqual(w.steps().map(s => [s.dueAt, s.note]), [[MARCH, 'They wrote: "Not now. What does it cost? Write to me in March."']]);
  }
});
test('an answer can leave and bring them back on a day, and Undo takes both back', async () => {
  const send = (w, r, back) => w.post(`/replies/${r.id}/send`, { body: 'Thank you. I will write again.', back }), row = (w) => ({ ...w.db.prepare('SELECT label, handled_at h FROM replies').get() });
  const w = replyOffice(), r = w.replied('What does it cost? Write to me in March.'), x = good(await send(w, r, MARCH)); assert.equal(x.said, 'Your answer leaves soon. Back on Monday 1 March'); assert.deepEqual([w.steps().map(s => s.dueAt), row(w)], [[MARCH], { label: 'later', h: w.clock.t }]);
  good(w.undo(x)); assert.deepEqual([w.steps(), row(w)], [[], { label: 'unsure', h: null }]); w.clock.add(60_000); await w.go(2); assert.equal(w.box.out.length, 0);
  good(await send(w, r, MARCH)); w.clock.add(60_000); await w.go(2); assert.equal(w.box.out.length, 1); assert.deepEqual(w.steps().map(s => s.dueAt), [MARCH], 'the answer that left does not close the day');
  const v = replyOffice(), q = v.replied(); for (const back of [v.clock.t, 'x']) fails(await send(v, q, back), /Choose a day/); assert.deepEqual([v.steps(), row(v), v.count('messages')], [[], { label: 'unsure', h: null }, 1]);
  good(await send(v, q)); assert.deepEqual([v.steps(), row(v).label], [[], 'unsure'], 'without a day it is as before');
});
test('an open page sends no planned email after a no, and none that moved to another day', async () => {
  const ready = async () => { const w = replyOffice(), r = w.replied(), m = await w.post(`/jobs/step-${w.step(r.customer)}/open`); assert.equal(m.due, w.steps()[0].dueAt); return { w, r, yes: (due = m.due) => w.post(`/emails/${m.ref}/approve`, { contactId: m.contactId, subject: 'Hi', body: 'Hello there', due }) }; }, quiet = async (w) => { w.clock.add(60_000); await w.go(3); assert.equal(w.box.out.length, 0); };
  const a = await ready(); good(await a.w.post(`/replies/${a.r.id}/label`, { label: 'no' })); fails(await a.yes(), /already done/); await quiet(a.w);
  const b = await ready(); good(await later(b.w, b.r)); fails(await b.yes(), /moved to another day/); await quiet(b.w); assert.equal(b.w.steps()[0].dueAt, MARCH); good(await b.yes(MARCH)); b.w.clock.add(60_000); await b.w.go(2); assert.equal(b.w.box.out.length, 1, 'who sees the new day may send it');
});
test('a planned email that somebody only opened gets the ready text, and words that somebody wrote stay', async () => {
  for (const [words, want] of [[null, AGAIN.en.body], ['My own words', 'My own words']]) {
    const w = replyOffice(), r = w.replied(), id = w.step(r.customer), m = await w.post(`/jobs/step-${id}/open`), body = () => w.db.prepare('SELECT body FROM mailer_drafts').get().body, was = words ?? m.body; if (words) good(await w.post(`/emails/${m.ref}/save`, { subject: 'Hi', body: words }));
    const x = good(await later(w, r)); assert.equal(body(), want); good(w.undo(x)); assert.equal(body(), was);
  }
});
test('one planned email is moved, whether it was sooner or later, and Undo gives it its old day', async () => {
  for (const old of [D('2026-12-24'), D('2027-06-01')]) {
    const w = replyOffice(), r = w.replied(), id = w.step(r.customer, { dueAt: old }), x = good(await later(w, r)); assert.deepEqual(w.steps().map(s => [s.id, s.dueAt, s.when]), [[id, MARCH, 'day']]); assert.match(w.steps()[0].note, /Five pages[\s\S]*They wrote/);
    good(w.undo(x)); assert.deepEqual([w.b.next.get(id, w.gita).dueAt, w.b.next.get(id, w.gita).note, w.db.prepare('SELECT label FROM replies').get().label], [old, 'Five pages', 'unsure']);
  }
});
test('an email that is on its way is not moved: it would close the day with it', async () => {
  const w = replyOffice(), r = w.replied(), m = await w.post(`/jobs/step-${w.step(r.customer)}/open`); await w.post(`/emails/${m.ref}/save`, { subject: 'Hi', body: 'Hello there' }); good(await w.post(`/emails/${m.ref}/approve`));
  fails(await later(w, r), /on its way/); assert.equal(w.db.prepare('SELECT label FROM replies').get().label, 'unsure'); w.clock.add(60_000); await w.go(1); w.b.next.open({ user: w.gita }).forEach(s => w.b.next.done(s.id, 'email sent', w.gita)); good(await later(w, r)); assert.equal(w.steps()[0].dueAt, MARCH);
});
test('a planned email that did not go is not called on its way', async () => {
  for (const state of ['failed', 'unsure']) { const w = replyOffice(), r = w.replied(), m = await w.post(`/jobs/step-${w.step(r.customer)}/open`); good(await w.post(`/emails/${m.ref}/approve`, { subject: 'Hi', body: 'Hello there' })); w.db.prepare('UPDATE emails_out SET state=?, sent_at=?').run(state, w.clock.t); fails(await later(w, r), /may not have left/); }
});
test('a promised call stays where it is, and the page can name it', async () => {
  const w = replyOffice(), r = w.replied(), at = w.clock.t + 2 * HOUR; good(w.b.next.add({ type: 'call', customerId: r.customer, brandId: RAJ, dueAt: at, when: 'at', fill: { why: 'They asked' }, user: w.gita })); assert.equal((await w.open(r)).call, at); good(await later(w, r));
  assert.deepEqual(w.steps().map(s => [s.type, s.dueAt, s.when]), [['call', at, 'at'], ['email', MARCH, 'day']]);
});
test('the text is in the language they wrote in', async () => {
  const text = async (body, said, customer) => { const w = replyOffice(), r = w.replied(body); if (customer) w.db.prepare('UPDATE customers SET language=? WHERE id=?').run(customer, r.customer); if (said) good(await w.says(r, { answer_needed: false, reason: 'Another time.', meaning: 'later', meaning_words: body, language: said })); good(await later(w, r)); return w.steps()[0].fill; };
  for (const [want, ...a] of [['hi', 'अभी नहीं', 'hi'], ['hi', 'अभी नहीं', null, 'hi'], ['mr', 'आत्ता नको', null, 'mr'], ['mr', 'आत्ता नको'], ['en', 'Not now'], ['en', 'Not now', null, 'mr'], ['hi', 'abhi nahi', 'hi']]) assert.deepEqual(await text(...a), AGAIN[want], a.join());
});
test('the label alone, as an old page sends it, gets a day too', async () => { const w = replyOffice(), r = w.replied('Not now'); assert.equal(good(await w.post(`/replies/${r.id}/label`, { label: 'later' })).said, 'Back on Wednesday 20 January'); assert.equal(w.steps()[0].dueAt, D('2027-01-20')); });
test('a second click, or a second person, adds nothing', async () => { const w = replyOffice(), r = w.replied(); good(await later(w, r)); for (const as of [w.gita, w.owner]) fails(await later(w, r, D('2027-04-01'), as), /already/); assert.deepEqual(w.steps().map(s => s.dueAt), [MARCH]); });
test('a Sunday becomes Monday, and the hour does not matter', async () => { const w = replyOffice(), r = w.replied(); assert.equal(good(await later(w, r, D('2027-02-28') + 9 * HOUR)).said, 'Back on Monday 1 March'); assert.equal(w.steps()[0].dueAt, MARCH); });
test('refused without a good day, and nothing changes', async () => {
  const w = replyOffice(), r = w.replied(), today = D('2026-12-21'); for (const dueAt of [today, today + 23 * HOUR, today - DAY, today + 367 * DAY, 'x', null, undefined, NaN]) fails(await w.post(`/replies/${r.id}/later`, { dueAt }), /Choose a day/); good(await later(w, r, today + DAY));
  const v = replyOffice(), q = v.replied(); v.b.dnc.block(q.customer, 'Asked us', v.gita); fails(await later(v, q), /Never contact/); fails(await v.post('/replies/999/later', { dueAt: MARCH }), /Can't find/); assert.deepEqual([v.steps(), v.db.prepare('SELECT handled_at h FROM replies').get().h], [[], null]); assert.equal((await v.open(q)).later, null);
});
test('the answer to a test is only put away', async () => { const w = replyOffice(), r = w.replied('Not now', { test: 1 }); assert.equal((await w.open(r)).later, null); good(await w.post(`/replies/${r.id}/label`, { label: 'later' })); assert.deepEqual(w.steps(), []); assert.equal(w.db.prepare('SELECT label FROM replies').get().label, 'later'); });

// ---------- a no ends it ----------
const again = (w, r, body) => ({ ...r, id: Number(w.db.prepare(`INSERT INTO replies (lead_key,message_id,from_email,subject,body,received_at,label,history_id) SELECT lead_key, '<again@x>', from_email, subject, ?, ?, 'unsure', 0 FROM replies WHERE id=?`).run(body, w.clock.t, r.id).lastInsertRowid) });
test('a no, a stop and Never contact leave nothing planned, wherever they come from', async () => {
  const ends = { 'a no here': (w, r) => w.post(`/replies/${again(w, r, 'No thanks').id}/label`, { label: 'no' }), 'a stop here': (w, r) => w.post(`/replies/${again(w, r, 'Please stop').id}/label`, { label: 'stop' }), 'a no on the phone': (w, r) => w.b.undo.around(w.gita, () => w.b.customers.setStatus(r.customer, RAJ, 'lost', w.gita, { tool: 'caller' })), 'never contact': (w, r) => w.b.dnc.block(r.customer, 'Asked us', w.gita) };
  for (const [what, end] of Object.entries(ends)) { const w = replyOffice(), r = w.replied(); good(await later(w, r)); assert.equal(w.steps().length, 1, what); good(await end(w, r)); assert.deepEqual(w.steps(), [], what); w.clock.t = MARCH + 11 * HOUR; assert.deepEqual(w.jobs().filter(j => j.id.startsWith('step-')), [], what); }
});
test('after a no a person may still plan an email by hand', async () => { const w = replyOffice(), r = w.replied(); good(await later(w, r)); w.b.customers.setStatus(r.customer, RAJ, 'lost', w.gita); const id = w.step(r.customer); assert.deepEqual(w.steps().map(s => s.id), [id]); });
test('an email that was approved before the no does not leave, and one that may have left is still asked about', async () => {
  const ready = async () => { const w = replyOffice(), r = w.replied(), m = await w.post(`/jobs/step-${w.step(r.customer)}/open`); await w.post(`/emails/${m.ref}/save`, { subject: 'Hi', body: 'Hello there' }); good(await w.post(`/emails/${m.ref}/approve`)); return { w, r }; };
  const a = await ready(); a.w.clock.add(1000); a.w.b.customers.setStatus(a.r.customer, RAJ, 'lost', a.w.gita); a.w.clock.add(60_000); await a.w.go(3); assert.equal(a.w.box.out.length, 0); assert.match(a.w.db.prepare('SELECT error FROM emails_out').get().error, /stopped/);
  const { w, r } = await ready(); w.db.prepare(`UPDATE emails_out SET state='unsure', sent_at=?`).run(w.clock.t); w.b.customers.setStatus(r.customer, RAJ, 'lost', w.gita); assert.deepEqual(w.jobs().filter(j => j.customerId === r.customer && /^problem-o/.test(j.id)).map(j => j.mark), ['Check']);
});

// ---------- Today ----------
test('Today says what a reply reads like, and one to read yourself stands first', async () => {
  const w = replyOffice(), a = w.replied('Busy. Ask me in March', { received_at: w.clock.t - 5 * 60_000 }), b = w.replied('Tell me more', { received_at: w.clock.t - 4 * 60_000 }), c = w.replied('I will go to the police', { received_at: w.clock.t - 3 * 60_000 }); const rows = () => w.jobs().filter(j => j.type === 'reply').map(j => [j.id, j.line]), id = (r) => `reply-${r.id}`;
  assert.deepEqual(rows(), [[id(a), 'They replied'], [id(b), 'They replied'], [id(c), 'They replied']]); const NONE = { answer_needed: false, reason: 'None is needed.' };
  good(await w.says(a, { ...NONE, meaning: 'later', meaning_words: 'Ask me in March' })); good(await w.says(c, { ...NONE, meaning: 'careful', meaning_words: 'the police' }));
  assert.deepEqual(rows(), [[id(c), 'Read this yourself'], [id(a), 'Reads like: Later'], [id(b), 'They replied']]); assert.equal(w.jobs().find(j => j.id === id(c)).weight, 99);
  good(await w.post(`/replies/${c.id}/label`, { label: 'interested' })); assert.deepEqual(rows().map(r => r[1]), ['Reads like: Later', 'They replied', 'They replied'], 'the label of a person wins');
});
