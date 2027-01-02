// A plain yes to the sample that our email offered: it goes on Maker's list, leaves as the answer to that yes once a person approved it, and only then the reply is closed.
// Mailer and Maker on one empty database. The pictures are invented here, so no browser starts. Everyone here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { allTools } from '../base/tools.mjs';
import { OFFER } from '../tools/mailer/compose.mjs';
import { RAJ } from './helpers/base.mjs';
import { ANSWER, fails, good, replyOffice } from './helpers/mailer-agent.mjs';

const only = (await allTools()).found.filter(f => ['mailer', 'maker'].includes(f.id)), MIN = 60_000, DAY = 86_400_000, dirs = [], MAIL = `Hello,\n\n1. Show your services.\n\nYou can do them yourself. ${OFFER}`;
const YES = { answer_needed: false, reason: 'The sample is the answer.', meaning: 'yes', meaning_words: 'Yes please send', next_step: 'sample', add_step: true, their_words: 'Yes please send' };
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
function office(d = {}) {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'leader-app-yes-')); dirs.push(data); let n = 0;
  const w = replyOffice({ only, outside: { data, browser: { pictures: async (html, sizes) => { n++; return sizes.map((s, i) => Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from(`${n} ${i}`)])); } } }, ...d });
  // somebody who answers the email that offered a sample
  const offered = (body = 'Yes please send', { mail = MAIL, ...more } = {}) => { const r = w.replied(body, { in_reply_to: '<first@x>', ...more }); w.db.prepare(`UPDATE messages SET body=?, message_id='<first@x>' WHERE lead_key=?`).run(mail, r.key); return r; };
  const maker = async (method, p, body, as = w.gita) => { const r = await w.tools.answer(as, method, new URL('http://localhost/api/maker' + p), async () => JSON.stringify(body ?? {})); return { code: r.code, ...r.data }; };
  // the sample with its two pictures, as a person sees it
  const look = async (step, as) => { const s = await maker('GET', `/jobs/${step}`, null, as), p = s.error ? {} : await maker('GET', `/samples/${s.id}/laptop`, null, as); return { ...s, made: p.made }; };
  const approve = (s, more = {}, as) => maker('POST', `/samples/${s.id}/approve`, { made: s.made, contactId: s.answer?.contactId ?? s.contacts[0]?.id, subject: s.subject, body: s.body, ...more }, as);
  const reply = (r) => ({ ...w.db.prepare('SELECT * FROM replies WHERE id=?').get(r.id) }), email = (c) => w.db.prepare(`SELECT id FROM customer_contacts WHERE customer_id=? AND kind='email'`).get(c)?.id;
  const line = (r) => w.jobs().find(j => j.id === `reply-${r.id}`), said = async (r = offered(), d) => { good(await w.says(r, { ...YES, ...d })); return { r, step: w.steps()[0] }; };
  const minutes = async (n = 2) => { for (let i = 0; i < n; i++) { await w.b.email.run(); await w.tools.runJobs(); w.clock.add(MIN); } }; // as the app does
  return { ...w, minutes, offered, maker, look, approve, reply, email, line, said };
}

test('a yes to our offer puts one sample on the list, with all that Maker needs to answer it', async () => {
  const w = office(), { r, step } = await w.said(); assert.deepEqual([step.tool, step.type, step.customerId, step.brandId, step.line, step.note, step.dueAt, step.when], ['maker', 'sample', r.customer, RAJ, 'Added by Mailer', 'They wrote: "Yes please send"', w.clock.t, 'day']);
  assert.deepEqual(step.fill, { why: 'They said yes to the sample in our email', answers: '<r1@x>', subject: 'Re: Hi', contactId: w.email(r.customer) }); assert.deepEqual([w.reply(r).handled_at, w.reply(r).label, w.count('emails_out')], [null, 'unsure', 0]);
  const o = await w.open(r); assert.deepEqual([o.suggestion.meaning, o.suggestion.step, o.suggestion.fixed, o.next.includes('sample')], ['yes', 'sample', undefined, false]); assert.deepEqual([w.line(r).line, w.line(r).folded, w.line(r).idle], ['Yes to the sample. Maker has it', 'Waits for Maker', true]);
  assert.match((await w.run(w.offered('Hi')).call('replies_to_answer', {})).rules, /a sample/);
});
test('the yes counts only after our own words, and only alone', async () => {
  const changed = OFFER.replace('It costs nothing', 'It is for free'), tries = [
    ['no offer', w => w.offered('Yes please send', { mail: 'Hello' }), /did not offer a sample/], ['an offer that a person changed', w => w.offered('Yes please send', { mail: changed }), /did not offer/],
    ['a yes to our later answer', w => { const r = w.offered(); w.message(r.key, { kind: 'reply', sent_at: w.clock.t - DAY }); return r; }, /did not offer/],
    ['by its number, a yes to an older email without it', w => { const r = w.offered(); w.db.prepare(`UPDATE messages SET message_id='<new@x>' WHERE lead_key=?`).run(r.key); const old = w.message(r.key, { kind: 'followup1', sent_at: w.clock.t - 5 * DAY }); w.db.prepare(`UPDATE messages SET message_id='<first@x>' WHERE id=?`).run(old); return r; }, /did not offer/],
    ['a question with it', w => w.offered('Yes please send. What does it cost?'), /plainly say yes/], ['one already', w => w.offered('Yes please send, we have one already'), /plainly say yes/], ["don't", w => w.offered("Don't say Yes please send"), /plainly say yes/],
    ['a customer who is Lost', w => { const r = w.offered(); w.b.customers.setStatus(r.customer, RAJ, 'lost', w.gita); return r; }, /said no/], ['words that are not theirs', w => w.offered(), /Copy their_words/, { their_words: 'Send it now' }],
    ['an answer besides', w => w.offered(), /nothing is written/, { ...ANSWER, meaning: undefined, meaning_words: undefined }], ['a quote', w => w.offered(), /Only a call or a sample/, { ...ANSWER, meaning: undefined, meaning_words: undefined, next_step: 'quote' }], ['no next step', w => w.offered(), /Only a call or a sample/, { next_step: undefined }]];
  for (const [what, make, re, d] of tries) { const w = office(), r = make(w); fails(await w.says(r, { ...YES, ...d }), re); assert.deepEqual([w.count('next_actions'), w.count('mailer_suggestions')], [0, 0], what); }
});
test('a yes without the step is only a suggestion, and a person does it with one click', async () => {
  const w = office(), r = w.offered('Yes please send. Show our menu too'); good(await w.says(r, { ...YES, add_step: undefined, their_words: undefined })); const o = await w.open(r); assert.deepEqual([o.suggestion.meaning, o.suggestion.step, o.next.includes('sample'), w.steps().length], ['yes', undefined, true, 0]); assert.equal(w.line(r).line, 'Reads like: Yes to the sample');
  const done = good(await w.post(`/replies/${r.id}/next`, { type: 'sample' })); assert.deepEqual([w.steps()[0].line, w.steps()[0].fill], ['Answered your email', { why: 'They answered our email', answers: '<r1@x>', subject: 'Re: Hi', contactId: w.email(r.customer) }]); assert.equal(w.reply(r).handled_at, w.clock.t); good(w.undo(done)); assert.deepEqual([w.steps().length, w.reply(r).handled_at], [0, null]);
  const app = office(), q = app.offered(); assert.match(good(await app.tools.claude.call('save_answer', { id: q.id, ...YES })).note, /No step was added/); assert.equal(app.count('next_actions'), 0);
});
test('not a second one: a sample on the list stays as it is, and after one was sent there is a month without', async () => {
  const w = office(), r = w.offered(), had = good(w.b.next.add({ type: 'sample', customerId: r.customer, brandId: RAJ, dueAt: w.clock.t + DAY, when: 'day', line: 'Promised', user: w.gita })); good(await w.says(r, YES)); assert.deepEqual(w.steps().map(s => [s.id, s.line, s.note, s.fill]), [[had.id, 'Promised', null, {}]]); assert.equal((await w.open(r)).suggestion.step, undefined);
  for (const [days, n] of [[29, 0], [31, 1]]) { const x = office(), q = x.offered(); x.b.history.add({ customerId: q.customer, brandId: RAJ, tool: 'maker', what: 'sample_sent', text: 'Two pictures', at: x.clock.t - days * DAY, user: x.gita }); x.db.prepare(`UPDATE history SET at=? WHERE what='sample_sent'`).run(x.clock.t - days * DAY); good(await x.says(q, YES)); assert.equal(x.steps().length, n, `${days} days`); }
});
test('Take back takes it off the list, until the sample waits to leave', async () => {
  const w = office(), { r, step } = await w.said(), back = good(await w.post(`/replies/${r.id}/step-back`)); assert.equal(w.steps().length, 0); assert.equal((await w.open(r)).suggestion.step, undefined); assert.equal(w.line(r).folded, undefined); good(w.undo(back)); assert.equal(w.steps()[0].id, step.id);
  const s = await w.look(step.id); good(await w.approve(s)); assert.deepEqual([(await w.open(r)).suggestion.step, (await w.open(r)).suggestion.fixed], ['sample', true]); fails(await w.post(`/replies/${r.id}/step-back`), /leaving/); assert.equal(w.steps().length, 1);
});

test('nothing reaches them before a person approved what they saw, not by a route and not in the database', async () => {
  const w = office(), { step } = await w.said(); await w.go(5); assert.deepEqual([w.box.out.length, w.count('emails_out')], [0, 0]); const s = await w.look(step.id); await w.go(5); assert.equal(w.box.out.length, 0);
  fails(await w.approve(s, { made: 'x' }), /changed/); fails(await w.approve(s, { body: 'Other words' }), /changed/); fails(await w.maker('POST', `/samples/${s.id}/sent-by-hand`), /Approve/); for (const state of ['approved', 'sent']) assert.throws(() => w.db.prepare('UPDATE samples SET state=? WHERE id=?').run(state, s.id), /approved/); await w.go(5); assert.equal(w.box.out.length, 0);
});
test('it leaves as the answer to their yes, in the same talk and to the address they wrote from, and only then the reply is closed', async () => {
  const w = office(), { r, step } = await w.said(), s = await w.look(step.id); assert.deepEqual([s.subject, s.answer], ['Re: Hi', { contactId: w.email(r.customer) }]);
  good(await w.approve(s)); await w.tools.runJobs(); assert.equal(w.reply(r).handled_at, null, 'approved, but still here'); w.clock.add(MIN); await w.minutes(3);
  const [m] = w.box.out; assert.deepEqual([w.box.out.length, m.inReplyTo, m.references, m.subject, m.to], [1, '<r1@x>', '<r1@x>', 'Re: Hi', w.reply(r).from_email]); assert.equal(m.attachments.filter(a => /^Sample, /.test(a.filename)).length, 2);
  assert.ok(w.reply(r).handled_at); assert.equal(w.reply(r).label, 'unsure'); assert.equal(w.line(r), undefined); assert.equal(w.db.prepare('SELECT done_how h FROM next_actions WHERE id=?').get(step.id).h, 'sample sent'); assert.ok(w.steps().some(x => x.line === 'Ask if they saw the sample'));
  const talk = (await w.get(`/replies/${r.id}`)).items ?? (await w.open(r)).items; assert.match(talk.at(-1).body, /sample/);
});

test('the address: another one is shown and chosen by the person, and a wrong one is never used', async () => {
  const w = office(), r = w.offered(); w.db.prepare(`UPDATE replies SET from_email='asha@sample.example' WHERE id=?`).run(r.id); const { step } = await w.said(r); assert.equal(step.fill.contactId, null); const s = await w.look(step.id); assert.deepEqual(s.answer, { contactId: null }); assert.ok(s.contacts.length);
  fails(await w.approve(s, { contactId: undefined }), /Choose an email address/); good(await w.approve(s)); await w.minutes(3); assert.equal(w.box.out[0].to, s.contacts[0].value); assert.equal(w.box.out[0].inReplyTo, '<r1@x>');
  const x = office(), { r: q, step: later } = await x.said(); x.b.customers.wrongContact(x.email(q.customer), x.gita); assert.deepEqual((await x.look(later.id)).answer, { contactId: null }); assert.equal((await x.look(later.id)).byHand, true);
});
test('a page from before the yes is refused, because the email has another subject now', async () => {
  const w = office(), id = w.offered(), had = good(w.b.next.add({ type: 'sample', customerId: id.customer, brandId: RAJ, user: w.gita })), old = await w.look(had.id); assert.deepEqual([old.subject === 'Re: Hi', old.answer], [false, null]);
  good(await w.post(`/replies/${id.id}/next`, { type: 'sample' })); fails(await w.approve(old), /changed/); const s = await w.look(had.id); assert.equal(s.subject, 'Re: Hi'); good(await w.approve(s)); await w.minutes(3); assert.deepEqual([w.box.out.length, w.box.out[0].inReplyTo], [1, '<r1@x>']);
});
test('one sample and one email, also with two people, a double click and a pulled plug', async () => {
  const w = office(), r = w.offered(), run = w.run(r), both = await Promise.all([run.call('save_answer', { id: r.id, ...YES }), run.call('save_answer', { id: r.id, ...YES })]); run.stop(); assert.equal(both.filter(x => x.error).length, 1); assert.equal(w.steps().length, 1);
  const s = await w.look(w.steps()[0].id), two = await Promise.all([w.approve(s), w.approve(s, {}, w.ravi), w.approve(s)]); assert.equal(two.filter(x => x.ok).length, 1); assert.equal(w.count('samples'), 1); w.clock.add(MIN); await w.b.email.run();
  const again = w.start(); for (let i = 0; i < 3; i++) { await again.b.email.run(); await again.tools.runJobs(); w.clock.add(MIN); } assert.deepEqual([w.box.out.length, !!w.reply(r).handled_at], [1, true]);
});
test('a sample that was not sent leaves the reply to a person: skipped, done by hand, taken back or sent as a test', async () => {
  for (const [what, end] of [['skipped', async (w, s) => w.maker('POST', `/samples/${s.id}/skip`, { reason: 'other' })], ['done', async (w, s, step) => w.b.next.done(step.id, 'done', w.gita)], ['taken back', async (w, s, step, r) => w.post(`/replies/${r.id}/step-back`)]]) {
    const w = office(), { r, step } = await w.said(), s = await w.look(step.id); good(await end(w, s, step, r)); await w.minutes(); const o = await w.open(r); assert.deepEqual([w.reply(r).handled_at, o.suggestion.step, o.next.includes('sample'), w.line(r).line, w.line(r).folded], [null, undefined, true, 'Reads like: Yes to the sample', undefined], what);
  }
  const t = office({ live: false }), { r, step } = await t.said(), s = await t.look(step.id); good(await t.approve(s)); await t.minutes(3); assert.deepEqual([t.box.out.length, t.box.out[0].to, t.reply(r).handled_at, t.steps().length], [1, 'owner@media.example', null, 1]);
});
test('sent by hand closes the reply too, each once, so a person can open it again', async () => {
  const w = office(), { r, step } = await w.said(), s = await w.look(step.id); good(await w.maker('POST', `/samples/${s.id}/approve`, { made: s.made, byHand: true })); good(await w.maker('POST', `/samples/${s.id}/sent-by-hand`)); await w.minutes(); assert.ok(w.reply(r).handled_at);
  w.db.prepare('UPDATE replies SET handled_at=NULL WHERE id=?').run(r.id); await w.minutes(); assert.equal(w.reply(r).handled_at, null);
});
test('a no takes the offered sample away, wherever it is said, and Undo brings it back', async () => {
  for (const [what, no] of [['No', (w, r) => w.post(`/replies/${r.id}/label`, { label: 'no' })], ['Stop', (w, r) => w.post(`/replies/${r.id}/label`, { label: 'stop' })], ['on their page', (w, r) => w.b.undo.around(w.gita, () => w.b.customers.setStatus(r.customer, RAJ, 'lost', w.gita))], ['Never contact', (w, r) => w.b.undo.around(w.gita, () => w.b.dnc.block(r.customer, 'Never contact', w.gita))]]) {
    const w = office(), { r, step } = await w.said(), s = await w.look(step.id), said = good(await no(w, r)); assert.equal(w.steps().length, 0, what); assert.match((await w.approve(s)).error, /already done|Never contact/, what); good(w.undo(said)); assert.deepEqual(w.steps().map(x => x.id), [step.id], what);
    const late = office(), { r: q, step: on } = await late.said(); good(await late.approve(await late.look(on.id))); const back = await no(late, q); await late.minutes(3); assert.equal(late.box.out.length, back.error ? 1 : 0, `${what}, while it waits to leave`);
  }
  const own = office(), c = own.offered(); good(own.b.next.add({ type: 'sample', customerId: c.customer, brandId: RAJ, user: own.gita })); own.b.customers.setStatus(c.customer, RAJ, 'lost', own.gita); assert.equal(own.steps().length, 1, 'one that a person planned stays, as before');
});
test('their words change nothing for anybody else, and a changed step is no longer taken back from here', async () => {
  const w = office(), other = w.offered('Yes please send', { message_id: '<r0@x>' }), { r, step } = await w.said(w.offered()); assert.deepEqual([w.steps().map(s => s.customerId), (await w.open(other)).suggestion], [[r.customer], null]);
  w.b.next.move(step.id, w.clock.t + DAY, 'day', w.gita); assert.equal((await w.open(r)).suggestion.fixed, true); fails(await w.post(`/replies/${r.id}/step-back`), /changed it/); assert.equal(w.steps().length, 1);
});
test('a subject with [words] that their mail program added, or a very long one, can still be approved', async () => {
  for (const [subject, clean] of [['Re: [EXTERNAL] Three ideas', 'Re: Three ideas'], ['[SPAM?] RE: Three [ideas', 'Re: Three ideas'], [`Re: ${'word '.repeat(90)}`, null]]) {
    const w = office(), { step } = await w.said(w.offered('Yes please send', { subject })), s = await w.look(step.id); if (clean) assert.equal(s.subject, clean); good(await w.approve(s)); await w.minutes(3); assert.equal(w.box.out.length, 1, subject);
  }
});
test('Undo of "I sent them" keeps the reply, because it is closed only after the seconds for Undo', async () => {
  const w = office(), { r, step } = await w.said(), s = await w.look(step.id); good(await w.maker('POST', `/samples/${s.id}/approve`, { made: s.made, byHand: true })); const sent = good(await w.maker('POST', `/samples/${s.id}/sent-by-hand`));
  w.clock.add(5_000); await w.tools.runJobs(); good(w.undo(sent)); assert.deepEqual([w.reply(r).handled_at, w.steps().map(x => x.id)], [null, [step.id]]); w.clock.add(MIN); await w.tools.runJobs(); assert.equal(w.reply(r).handled_at, null);
  good(await w.maker('POST', `/samples/${s.id}/sent-by-hand`)); await w.minutes(); assert.ok(w.reply(r).handled_at);
});
test('when they wrote again after the yes, a person decides', async () => {
  const w = office(), r = w.offered(), more = (id, label) => w.db.prepare(`INSERT INTO replies (lead_key,message_id,in_reply_to,from_email,body,history_id,subject,received_at,label,test) SELECT lead_key,?,in_reply_to,from_email,'Sorry, we do not need it any more',0,subject,received_at+30000,?,0 FROM replies WHERE id=?`).run(id, label, r.id);
  more('<away@x>', 'auto'); more('<later@x>', 'unsure'); fails(await w.says(r, YES), /wrote again/); assert.equal(w.steps().length, 0); w.db.prepare(`DELETE FROM replies WHERE message_id='<later@x>'`).run(); good(await w.says(r, YES)); assert.equal(w.steps().length, 1, 'an automatic reply is no answer');
});
test('a yes to an email of another tool is no yes to the offer', async () => {
  const w = office(), r = w.offered(), mail = (body, at, id) => { const q = good(w.b.email.queue({ tool: 'quoter', ref: id, customerId: r.customer, contactId: w.email(r.customer), brandId: RAJ, subject: 'Your quote', body, approvedBy: w.gita })); w.db.prepare(`UPDATE emails_out SET state='sending', sent_at=?, message_id=? WHERE id=?`).run(at, id, q.id); w.db.prepare(`UPDATE emails_out SET state='sent' WHERE id=?`).run(q.id); return q.id; };
  const quote = mail('Shall I send the contract?', w.clock.t - 10 * DAY, '<q@x>'); w.db.prepare(`UPDATE replies SET in_reply_to='<q@x>', email_id=? WHERE id=?`).run(quote, r.id); fails(await w.says(r, YES), /did not offer/); assert.equal(w.steps().length, 0);
});
