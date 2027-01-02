// Mailer's agent at work: what waits for it, what a run may reach and save, the checker, a person's comment, and what is kept of a decision. Everyone here is invented.
// The app and Claude's connection are two sets of tools on one database. Nothing here starts Claude or reaches the internet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { printOf } from '../base/agents/checks.mjs';
import { claim, end, leftToday } from '../base/agents/runs.mjs';
import { openDb, runChanges } from '../base/changes.mjs';
import { allTools, makeTools } from '../base/tools.mjs';
import { asksForCall } from '../tools/mailer/asking.mjs';
import { hide } from '../tools/mailer/hide.mjs';
import { readRef } from '../tools/mailer/written.mjs';
import { mailOffice } from './helpers/mail.mjs';
import { upgrade } from './helpers/outreach.mjs';
import { startApp } from './helpers/server.mjs';

const MIN = 60_000, DAY = 86_400_000, RAJ = 1, { found, all: TOOLS } = await allTools(), only = found.filter(f => f.id === 'mailer');
const SITE = 'Smile Dental. We let children sit in the chair before any treatment. Open since 1998. Parking is behind the clinic, off the lane.', Q = 'let children sit in the chair before any treatment';
const SELL = '\n\nI run Sample Media, based in Nagpur.', BODY = 'Hello,\n\nYour website says you let children sit in the chair before any treatment. That line is near the bottom of the page.\n\nIt probably means most nervous parents never read it, and your phone stays quiet when it could have rung.' + SELL;
const NOTES = [{ note: 'Move the line about children sitting in the chair to the top of your first page, because a worried parent wants to know that first.', quote: Q }, { note: 'Say how long you have been open beside your name. People choosing a dentist look for that before the treatments.', quote: 'Open since 1998' }, { note: 'Put the chair visit in your Google listing too, because many parents read only that and never open the website.', quote: Q }];
const FIRST = { notes: NOTES, tier: 'personal', insight: 'Children sit in the chair first', scores: { specific: 3, relevant: 2, recent: 1, safe: 3 }, alternate_subject: 'Nervous children', shape: 'hidden_strength', critique: 'Starts with their own idea.', subject: 'The chair first', body: BODY, quotes: [Q], assumed_problem: 'Parents never read it and call someone else',
  other_versions: [{ shape: 'honest_question', subject: 'Before the treatment', body: 'Hello,\n\nChildren sit in your chair before any treatment, according to your website. I had not seen a clinic say that.\n\nI am guessing parents only learn it once they arrive, so the ones who are unsure choose somewhere else. At Sample Media, based in Nagpur, we help clinics put such things where people look first.' },
    { shape: 'customer_moment', subject: 'A nervous parent', body: 'Hello,\n\nSomeone who has a frightened child wants to know one thing: whether the dentist is patient. Your website answers it, because children sit in the chair before any treatment.\n\nThat person usually looks at the first screen and leaves. Sample Media, based in Nagpur, moves lines like yours to where they are read.' }] };
const FOLLOW = { email_number: 2, angle: 'Parking behind the clinic', why: 'People worry about parking', body: 'Hello,\n\nYour website says parking is behind the clinic, off the lane. People who drive in for the first time usually want to know that before they leave home.',
  notes: [{ note: 'Put the parking line next to your address, because people look for both together.', quote: 'Parking is behind the clinic' }, { note: 'Add the year you opened to your Google listing, where people compare clinics.', quote: 'Open since 1998' }, { note: 'Name the lane in your directions, so that nobody drives past the turning.', quote: 'off the lane' }] };
const good = (r) => { assert.equal(r.error, undefined, r.error); return r; }, fails = (r, re) => assert.match(r?.error ?? 'no error', re);

function office(d = {}) {
  const outside = { readSite: async () => SITE }, w = mailOffice({ outside, ...d }), { b } = w, msg = (id) => ({ ...w.db.prepare('SELECT * FROM messages WHERE id=?').get(id) }); let n = 0;
  const agent = () => only[0].tool.start(makeTools({ O: w.O, found: only, now: w.clock.now, outside, log() {} }).base).agent; // the same description as the one in use
  const mine = agent(), work = (id) => { w.db.exec('PRAGMA query_only=ON'); try { return mine.kinds.find(k => k.id === id).work().map(x => x.ref); } finally { w.db.exec('PRAGMA query_only=OFF'); } };
  const find = (x = {}) => { n++; return w.lead({ key: `place:${n}`, name: `Sample Dental ${n}`, category: 'Dental clinic', locality: 'Sadar', address: '1 Sample Road, Sadar, Nagpur', website: `https://dental${n}.example`, rating: 4.6, review_count: 38, ...x }); };
  const note = (key, facts) => Number(w.db.prepare(`INSERT INTO analyses (lead_key,reason,facts_json,status) VALUES (?,'Why',?,'claude')`).run(key, JSON.stringify(facts)).lastInsertRowid);
  // somebody who got a first email so many days ago
  const wrote = (days = 7, x = {}) => { const key = find({ outreach_status: 'contacted', ...x }), id = w.message(key, { sent_at: w.clock.t - days * DAY }); w.db.prepare(`UPDATE messages SET subject='The chair first', body='Hello, a first email.', message_id=?, analysis_id=? WHERE id=?`).run(`<f${id}@media.example>`, note(key, { site: SITE, tier: 'personal', insight: 'The chair first', notes: [], ending: 'three_pointers' }), id); w.b.customers.fill(); return key; };
  const replied = (body = 'What does it cost?') => { const key = wrote(3, { outreach_status: 'replied' }); return { key, id: Number(w.db.prepare(`INSERT INTO replies (lead_key,message_id,from_email,subject,body,received_at,label,history_id) VALUES (?,?,(SELECT email FROM gmaps_leads WHERE key=?),'Re: Hi',?,?,'unsure',0)`).run(key, `<r${++n}@x>`, key, body, w.clock.t - MIN).lastInsertRowid), customer: w.of('leader', key) }; };
  const run = (kind, refs, lane = 'work', tool = 'mailer') => { const r = claim(b, { tool, kind, lane, refs }); assert.ok(r, 'a run is going'); const c = makeTools({ O: w.O, found: only, now: w.clock.now, outside, log() {}, run: r.id }).claude; return { id: r.id, names: () => c.list().map(x => x.name), call: (name, args) => c.call(name, args), stop: () => end(b, r.id, { state: 'done' }) }; };
  // Written in a run. Two emails in a row may not have one shape, so the second one is put there as a run leaves it
  const first = async (key = find()) => { const r = run('first', [`first:${key}`]);
    if (w.count('messages', 'agent IS NOT NULL')) {
      const id = Number(w.db.prepare(`INSERT INTO messages (lead_key,kind,to_email,subject,body,status,agent,agent_run) VALUES (?,'first',(SELECT email FROM gmaps_leads WHERE key=?),?,?,'draft','mailer',?)`).run(key, key, 'The chair first', BODY, r.id).lastInsertRowid); r.stop();
      w.db.prepare('UPDATE messages SET analysis_id=? WHERE id=?').run(note(key, { site: SITE, tier: 'personal', shape: 'fix_today', notes: [], original: { subject: 'The chair first', body: BODY }, by: { draft: id, agent: 'mailer', run: r.id } }), id); return { key, run: r.id, id };
    } good(await r.call('read_business', { id: key })); good(await r.call('save_draft', { id: key, ...FIRST })); r.stop(); return { key, run: r.id, ...w.db.prepare(`SELECT id FROM messages WHERE lead_key=? AND status='draft'`).get(key) }; };
  const base = async (method, p, body = {}, as = w.gita) => { const r = await w.tools.answer(as, method, new URL('http://localhost/api/base' + p), async () => JSON.stringify(body)); return { code: r.code, ...r.data }; };
  const comment = (id, text, as) => base('POST', '/agents/comments', { tool: 'mailer', ref: `m${id}`, text }, as);
  const waits = () => w.db.prepare('SELECT id, length(text) n FROM agent_comments WHERE done_at IS NULL ORDER BY id DESC').get(), rewriting = () => { const c = waits(); return run('comment', [`comment:${c.id}:${c.n}`], 'talk'); };
  const check = async (id, holds, why = 'Nobody said so.') => { const m = w.msg(id), r = run('check', [`mailer:m${id}:${printOf({ subject: m.subject, body: m.body })}`], 'work', 'checker'); const x = await r.call('save_verdict', { id: 1, holds, wrong: holds ? [] : [{ quote: 'Hello', why }] }); r.stop(); return x; };
  const decision = (id) => w.db.prepare('SELECT * FROM agent_decisions WHERE draft=?').get(`m${id}`), facts = (id) => JSON.parse(w.db.prepare('SELECT facts_json f FROM analyses WHERE id=?').get(w.msg(id).analysis_id)?.f ?? '{}');
  const score = (key, n) => w.db.prepare(`INSERT INTO lead_scores (key,brand_id,score,checked,need,may,parts_json,at) VALUES (?,1,?,80,10,1,'[]',0)`).run(key, n);
  return { ...w, msg, score, agent: mine, work, find, wrote, replied, run, first, base, comment, rewriting, check, decision, facts };
}

// ---------- what waits ----------
test('each sort of work waits once, first things first, and looking writes nothing', () => {
  const w = office(), r = w.replied(), old = w.wrote(9), young = w.wrote(7), fresh = w.find();
  assert.deepEqual([w.work('answer'), w.work('followup'), w.work('first')], [[`reply:${r.id}`], [`f:${old}:2`, `f:${young}:2`], [`first:${fresh}`]]); assert.deepEqual(w.agent.kinds.map(k => [k.id, !!k.drafts, !!k.asks, !!k.web]), [['answer', false, false, false], ['followup', true, false, false], ['first', true, false, false]]); assert.deepEqual(w.agent.earn, []);
});
test('in test mode only comments wait, because every tried email would count as due', () => {
  const w = office({ live: false }); w.replied(); w.find(); const key = w.find(); w.message(key, { test: 1 }); assert.deepEqual(['answer', 'followup', 'first'].map(w.work), [[], [], []]);
});
test('none are written while the number of the day waits for a yes. Those who said no since do not count', async () => {
  const w = office(); for (let i = 0; i < 5; i++) w.find(); w.wrote(); w.db.prepare(`INSERT INTO agents (tool,runs_a_day,drafts_a_day) VALUES ('mailer',12,3)`).run(); const a = await w.first(); await w.first(w.find()); assert.deepEqual([w.work('first').length, w.work('followup').length], [5, 1]);
  await w.first(w.find()); assert.deepEqual([w.work('first'), w.work('followup')], [[], []]); w.db.prepare('UPDATE gmaps_leads SET not_fit_at=1 WHERE key=?').run(a.key); assert.equal(w.work('first').length, 5);
});
test('what the engine gave up today holds nobody else up', () => {
  const w = office(); w.db.prepare(`INSERT INTO agents (tool,runs_a_day,drafts_a_day) VALUES ('mailer',12,3)`).run(); for (let i = 0; i < 8; i++) { w.wrote(20 - i); w.find(); }
  for (const kind of ['followup', 'first']) { for (let i = 0; i < 2; i++) { const r = claim(w.b, { tool: 'mailer', kind, refs: w.work(kind).slice(0, 5) }); end(w.b, r.id, { state: 'done' }); } const left = leftToday(w.b, 'mailer'); assert.equal(w.work(kind).filter(ref => !left.has(ref)).length, 3, kind); }
});
test('a find with neither a kind of business nor a website of its own is no work, because no save would pass', () => {
  const w = office(); w.find({ category: '', website: '' }); w.find({ category: ' ', website: 'https://instagram.com/demo' }); const own = w.find({ category: '' }), kind = w.find({ website: '' }); assert.deepEqual(w.work('first').sort(), [`first:${own}`, `first:${kind}`].sort());
});
test('with a plan: best first, one for each address, nobody who may not be written to, and what did not fit is asked again after half an hour', () => {
  const w = office(), from = Date.parse('2026-12-21T00:00+05:30'), job = Number(w.db.prepare(`INSERT INTO jobs (city,params_json) VALUES ('Nagpur','{"areas":["Sadar"]}')`).run().lastInsertRowid), ref = (...keys) => keys.map(k => `first:${k}`);
  const low = w.find(), twin = w.find({ email: 'same@demo.example' }), best = w.find({ email: 'Same@demo.example' }), searched = w.find({ address: '1 Sample Road, Nagpur' }), blocked = w.find(), salon = w.find({ category: 'Salon' }), far = w.find({ locality: 'Dharampeth', address: '1 Road, Dharampeth' }), poor = w.find();
  for (const [k, n] of [[low, 77], [twin, 76], [best, 90], [searched, 80], [blocked, 95], [salon, 99], [far, 99], [poor, 70]]) w.score(k, n); w.db.prepare('UPDATE gmaps_leads SET job_id=?').run(job); w.O.setSetting('newScores', true); w.db.prepare('INSERT INTO dnc (email) SELECT email FROM gmaps_leads WHERE key=?').run(blocked);
  good(w.b.agents.putPlan({ brandId: RAJ, from, to: from + 6 * DAY, lowestScore: 75, lines: [{ group: 'Dental / Ortho', city: 'Nagpur', areas: ['Sadar'], searches: 1, emails: 5 }], calls: 0, samples: 0, quotes: 0 }, w.owner));
  const is = ref(best, searched, low); assert.deepEqual(w.work('first'), is); w.db.prepare('UPDATE lead_scores SET score=85 WHERE key=?').run(poor); assert.deepEqual(w.work('first'), is, 'remembered'); w.clock.add(31 * MIN); assert.deepEqual(w.work('first'), ref(best, poor, searched, low));
});
test('with a plan only finds that fit it, and without one as before. The list for a person in the Claude app never changes', async () => {
  const w = office(), from = Date.parse('2026-12-21T00:00+05:30'), here = w.find(), there = w.find({ locality: 'Dharampeth', address: '2 Sample Road, Dharampeth, Nagpur' }), low = w.find();
  const plan = () => w.b.agents.putPlan({ brandId: RAJ, from, to: from + 6 * DAY, lowestScore: 50, lines: [{ group: 'Dental / Ortho', city: 'Nagpur', areas: ['Sadar'], searches: 1, emails: 5 }], calls: 0, samples: 0, quotes: 0 }, w.owner);
  assert.equal(w.work('first').length, 3); good(plan()); assert.deepEqual(w.work('first'), [], 'nothing is known of their city and score, so nothing fits'); assert.equal((await w.tools.claude.call('businesses_to_write', {})).businesses.length, 3);
  const { findFacts } = await import('../base/find-facts.mjs'), job = Number(w.db.prepare(`INSERT INTO jobs (city,params_json) VALUES ('Nagpur','{}')`).run().lastInsertRowid); w.db.prepare('UPDATE gmaps_leads SET job_id=?').run(job);
  for (const [key, score] of [[here, 80], [there, 80], [low, 20]]) w.score(key, score); w.O.setSetting('newScores', true); assert.equal(findFacts(w.b, here).score, 80); assert.deepEqual(w.work('first'), [`first:${here}`]); good(w.b.agents.endPlan(RAJ, 'x', w.owner)); assert.ok(w.work('first').length > 1);
});
test('who a piece of work is about, also with odd signs in the key', () => {
  const w = office(), r = w.replied(), of = (kind, ref) => w.agent.kinds.find(k => k.id === kind).about(ref), is = { customerId: r.customer, leadKey: r.key, brandId: RAJ };
  assert.deepEqual([of('answer', `reply:${r.id}`), of('followup', `f:${r.key}:3`), of('first', `first:${r.key}`)], [is, is, is]); assert.deepEqual(readRef('f:a:b:2:4'), { kind: 'followup', key: 'a:b:2', number: 4 }); assert.deepEqual(of('answer', 'reply:999'), { customerId: null, leadKey: null, brandId: RAJ }); for (const bad of ['f:x:5', 'x', 'reply:x', 'first:']) assert.equal(readRef(bad), null);
});

// ---------- a run ----------
test('a run sees and saves only its own things, and the draft says who wrote it', async () => {
  const w = office(), key = w.find(), other = w.find(), r = w.run('first', [`first:${key}`]); assert.deepEqual(r.names(), ['businesses_to_write', 'read_business', 'save_draft']);
  assert.deepEqual((await r.call('businesses_to_write', { count: 9, search: 'nothing' })).businesses.map(x => x.id), [key]); fails(await r.call('read_business', { id: other }), /not part of your work/); fails(await r.call('save_draft', { id: other, ...FIRST }), /not part/); assert.equal(await r.call('save_followup', {}), null);
  const app = w.tools.claude; assert.deepEqual((await app.call('businesses_to_write', {})).businesses.map(x => x.id), [other], 'what an agent holds is left out'); await app.call('read_business', { id: key }); fails(await app.call('save_draft', { id: key, ...FIRST }), /An agent is working/);
  good(await r.call('read_business', { id: key })); good(await r.call('save_draft', { id: key, ...FIRST })); const m = w.db.prepare('SELECT * FROM messages').get(); assert.deepEqual([m.status, m.agent, m.agent_run, m.touched_at, m.edited, m.approved_by], ['draft', 'mailer', r.id, null, 0, null]); fails(await r.call('save_draft', { id: key, ...FIRST }), /saved already/); assert.deepEqual(w.work('first'), [`first:${other}`]);
});
test('a follow-up in a run, and then it is no work any more', async () => {
  const w = office(), key = w.wrote(), other = w.wrote(), r = w.run('followup', [`f:${key}:2`]), l = await r.call('followups_to_write', { count: 1 }); assert.deepEqual(l.businesses.map(x => [x.id, x.email_number]), [[key, 2]]); assert.deepEqual((await w.tools.claude.call('followups_to_write', {})).businesses.map(x => x.id), [other]);
  fails(await r.call('save_followup', { id: key, ...FOLLOW, email_number: 3 }), /not part/); good(await r.call('save_followup', { id: key, ...FOLLOW })); const m = w.db.prepare(`SELECT * FROM messages WHERE kind='followup1'`).get(); assert.deepEqual([m.status, m.agent, m.agent_run, m.subject], ['draft', 'mailer', r.id, 'Re: The chair first']); assert.deepEqual(w.work('followup'), [`f:${other}:2`]);
});
test('from the Claude app everything is as before: a draft without an agent, and no decision is kept', async () => {
  const w = office(), key = w.find(), c = w.tools.claude; await c.call('read_business', { id: key }); good(await c.call('save_draft', { id: key, ...FIRST })); const m = w.db.prepare('SELECT * FROM messages').get(); assert.deepEqual([m.status, m.agent, m.agent_run], ['draft', null, null]); assert.deepEqual(w.agent.drafts.unchecked(), []);
  const e = await w.get(`/emails/m${m.id}`); assert.deepEqual([e.agent, e.check], [null, undefined]); good(await w.post(`/emails/m${m.id}/approve`)); assert.equal(w.count('agent_decisions'), 0);
});
test("why a save was refused is kept without what Claude wrote, and Claude hears all of it", async () => {
  const w = office(), key = w.find(), r = w.run('first', [`first:${key}`]); await r.call('read_business', { id: key }); const e = await r.call('save_draft', { id: key, ...FIRST, quotes: ['Ask for Sample Asha at the desk'] }); fails(e, /not in website_text word for word.*\(1\)/); assert.deepEqual(e.the_words, ['Ask for Sample Asha at the desk']); assert.doesNotMatch(w.db.prepare('SELECT note FROM agent_work').get().note, /Asha/);
  fails(await r.call('save_draft', { id: key, ...FIRST, body: BODY.replace('That line', 'See www.sample-asha.example now. That line') }), /The link \(1\)/); assert.doesNotMatch(w.db.prepare('SELECT note FROM agent_work').get().note, /asha/);
});
test('blocked in the middle of a run: nothing is saved', async () => {
  const w = office(), key = w.wrote(), r = w.run('followup', [`f:${key}:2`]); w.b.dnc.block(w.of('leader', key), 'Asked us', w.gita); assert.deepEqual((await r.call('followups_to_write', {})).businesses, []); assert.ok((await r.call('save_followup', { id: key, ...FOLLOW })).error); assert.equal(w.count('messages', `kind='followup1'`), 0);
});
test("an agent's draft takes the same road as any other: approval, Undo, the limits, and it leaves once", async () => {
  const w = office(), { id } = await w.first(); await w.go(3); assert.equal(w.box.out.length, 0, 'not without a person'); const e = await w.get(`/emails/m${id}`); assert.equal(w.jobs()[0].approve, true); assert.equal(e.agent, 'mailer');
  const a = good(await w.post(`/emails/m${id}/approve`)); assert.ok(a.undo); fails(await w.post(`/emails/m${id}/approve`), /no longer/); await w.go(1, 0); assert.equal(w.box.out.length, 0, 'as long as Undo works'); w.clock.add(MIN); await w.go(4); assert.equal(w.box.out.length, 1); assert.deepEqual([w.msg(id).status, w.msg(id).approved_by, w.msg(id).agent], ['sent', w.gita.id, 'mailer']);
  const p = office(), x = await p.first(); good(await p.post('/pause')); await p.post(`/emails/m${x.id}/approve`); p.clock.add(MIN); await p.go(3); assert.equal(p.box.out.length, 0); const t = office({ live: false }), y = await t.first(); await t.post(`/emails/m${y.id}/approve`); t.clock.add(MIN); await t.go(3); assert.ok(t.box.out.every(m => m.to === 'owner@media.example'), 'test mode: only to the owner');
  const n = office(), z = await n.first(); await n.post(`/emails/m${z.id}/approve`); n.db.prepare('INSERT INTO dnc (email) VALUES (?)').run(n.msg(z.id).to_email); n.clock.add(MIN); await n.go(3); assert.equal(n.box.out.length, 0);
});

// ---------- an answer ----------
const ANSWER = { answer_needed: true, language: 'en', text: 'Thank you for writing. May I call you to hear what you need?' };
test('a suggested answer names its run, and the step they ask for is added once, for today', async () => {
  const w = office(), r = w.replied('Please call me. My number is 90000 10001'), x = w.run('answer', [`reply:${r.id}`]); assert.match((await x.call('replies_to_answer', {})).rules, /add_step/); const before = JSON.stringify(w.db.prepare('SELECT * FROM replies').all());
  good(await x.call('save_answer', { id: r.id, ...ANSWER, next_step: 'call', add_step: true, their_words: 'Please call me' })); x.stop(); const [s] = w.b.next.open({ user: w.gita }); assert.deepEqual([s.type, s.customerId, s.line, s.note, s.dueAt, s.when], ['call', r.customer, 'Added by Mailer', 'They wrote: "Please call me"', w.clock.t, 'day']);
  assert.equal(JSON.stringify(w.db.prepare('SELECT * FROM replies').all()), before, 'the reply still waits, without a label'); const o = await w.post(`/jobs/reply-${r.id}/open`); assert.deepEqual([o.suggestion.agent, o.suggestion.step, o.handled], ['mailer', 'call', false]); assert.equal(w.db.prepare('SELECT run FROM mailer_suggestions').get().run, x.id); assert.deepEqual(w.work('answer'), []);
  const back = good(await w.post(`/replies/${r.id}/step-back`)); assert.deepEqual(w.b.next.open({ user: w.gita }), []); assert.equal((await w.post(`/jobs/reply-${r.id}/open`)).suggestion.step, undefined); fails(await w.post(`/replies/${r.id}/step-back`), /not on the list/); good(w.undo(back)); assert.equal(w.b.next.open({ user: w.gita }).length, 1);
});
test('no step without their own words for it, and none from the Claude app', async () => {
  const tries = [['What does it cost?', 'call', 'What does it cost?', /did not plainly ask/], ['Please do not call me. Write', 'call', 'call me', /did not plainly/], ['मुझे कॉल मत करना', 'call', 'कॉल', /did not plainly/], ['Can you show a sample?', 'sample', 'show a sample', /The sample is the answer/], ['Send me a quote', 'quote', 'Send me a quote', /Only a call/], ['Call me', 'call', 'Call us tomorrow', /Copy their_words/], ['Call me', 'call', undefined, /Copy/], ['Call me', undefined, 'Call me', /Only a call/]];
  for (const [said, next_step, their_words, re] of tries) { const w = office(), r = w.replied(said), x = w.run('answer', [`reply:${r.id}`]); const text = /\p{Script=Devanagari}/u.test(said) ? { language: 'hi', text: 'लिखने के लिए धन्यवाद। आपको क्या चाहिए?', english: 'Thank you for writing. What do you need?' } : {}; fails(await x.call('save_answer', { id: r.id, ...ANSWER, ...text, next_step, add_step: true, their_words }), re); assert.deepEqual([w.count('next_actions'), w.count('mailer_suggestions')], [0, 0]); }
  const w = office(), r = w.replied('Call me'); assert.match((await w.tools.claude.call('save_answer', { id: r.id, ...ANSWER, next_step: 'call', add_step: true, their_words: 'Call me' })).note, /No step was added/); assert.equal(w.count('next_actions'), 0);
  const hi = office(), q = hi.replied('मुझे फ़ोन कीजिए'), y = hi.run('answer', [`reply:${q.id}`]); good(await y.call('save_answer', { id: q.id, answer_needed: true, language: 'hi', text: 'लिखने के लिए धन्यवाद। आपको क्या चाहिए?', english: 'Thank you for writing. What do you need?', next_step: 'call', add_step: true, their_words: 'मुझे फ़ोन कीजिए' })); assert.equal(hi.count('next_actions'), 1);
});
test('only a plain wish to be called counts, and one "no" anywhere in the reply is enough against it', () => {
  const no = [['Stop calling me.', 'calling me'], ['Please avoid calling us.', 'calling us'], ['I hate phone calls. Write here.', 'phone calls'], ['Why did you call?', 'you call'], ['I will call you if we need it.', 'I will call you'], ['Calls are unwelcome.', 'Calls are unwelcome'], ['Nobody should call us', 'should call us'], ['I do not want Mr. Patil to call me', 'to call me'], ['Do NOT, e.g. on Sunday, call me', 'call me'],
    ['We talked to another company already', 'We talked to another company'], ['We are on WhatsApp only, calling is useless', 'calling is useless'], ['Without my permission you may call? Dont call', 'Dont call'], ['Dont call me', 'call me'], ['call mat karo', 'call mat karo'], ['phone mat karna', 'phone mat karna'], ['phone nako', 'phone nako'], ['mala call karu naka', 'call karu naka'], ['call nahi chahiye', 'call nahi chahiye'],
    ['कृपया फोन न करें', 'फोन न करें'], ['फोन ना करें', 'फोन ना करें'], ['फोन करना बंद करें', 'फोन करना बंद करें'], ['कृपया फोन करू नये', 'फोन करू नये'], ['फोन करणे टाळा', 'फोन करणे टाळा'], ['कॉल करणे बंद करा', 'कॉल करणे बंद करा'], ['फोन करू नका', 'फोन करू नका'], ['आम्ही बोलणार नाही', 'बोलणार'], ['कॉल मत करो', 'कॉल'], ['यह बात गलत है', 'बात गलत है'], ['You can reach me by phone', 'by phone'], ['Ring ceremony is on', 'Ring ceremony'],
    ['Call me. Just never on my old number', 'Call me'], ['Write to me.\n\nPlease don’t send more, call me', 'call me'], ['Call me a taxi', 'Call me'], ['Please call your lawyer', 'Please call'], ['He told you to call me', 'call me'], ['Call me once more and I go to the police', 'Call me'], ['फोन करें?', 'फोन करें तो'], ['Who asked you to call me?', 'call me'], ['Call us stupid', 'Call us'], ['मुझे फ़ोन कीजिए, पर कल नहीं', 'मुझे फ़ोन कीजिए'],
    ['We need a call back button on our website. Can you add it?', 'We need a call back'], ...['I want a call now button on my page, how much?', 'We need a call for action on the home page.', 'Thanks for your email.\n\nSample Dental\nCall us on 0712 255 1234 for appointments', 'Got it, will read.\n-- \nSample Clinic. For appointments, call us at 0712-2551234', 'Out of clinic till Monday. In an emergency please call on 90000 12345.', 'The last company used to\ncall me in the evening. Please send details by email.',
      'Other agencies always\ncall us at dinner time. We prefer email.', 'Call me when you lower your price.', 'Please call only the office, I am retired.', 'Please call back after Diwali, we are closed.', 'Call me next month, we have exams in the house.', 'Who told you to call me? I have a website.', 'You people call me every day, it is too much.', 'Interested nhi hu. Aap call karo ya email, farak padta nhi', 'Aap log roz call karte ho, pareshan ho gaya hu', 'मुझे रोज कॉल करते हैं ये लोग, ईमेल भेजिए',
      'Call karke time waste karu naye', 'तुम्ही रोज फोन करता, कंटाळा आला आहे', 'फोन करा म्हणणारे खूप आहेत, ईमेल पाठवा', 'Website nhi chahiye. Call karna ho to dusre ko karo', 'Please call it a day, we are fine with our site.', 'Mala phone kara ase sangitle hote ka mi?', 'Customers say: please call us back. That is our problem with the old site.', 'Customers say, please call us back', 'Our old site says "Call us now" in red. Is that bad?', 'Phone karu nka, email kara', 'Call nhi, email karo', 'Kripya call na karen', 'I will call you when I am free.',
      'Call me about the price', 'Please call me on 15 January', 'Call me after 6 months', 'For booking, please call us on 90000 10001', 'Regards\nSample Clinic\nCall us today', 'The red one reads “Please call me”', 'Call me next week', 'Please call me regarding the website', 'Yes, give me a call on Monday morning', 'Please call me. Next month', 'Please call me, but only in March.', 'Please call me. We open in May', 'Call me. We are back on 15 Oct', 'Please call me. We are free in two weeks', 'Call me, 10 days later', 'मुझे फोन कीजिए। अगले महीने', 'मला फोन करा. दोन दिवसांनी', 'Mujhe call karo, 2 din baad', 'Please call me on the 15','I already have a site but want a new one. Please call me.' /* a day that isn't tomorrow, and "already", stay a hint */].map(s => [s, s])];
  for (const [said, theirs] of no) assert.equal(asksForCall(said, theirs), false, said);
  for (const said of ['Call me', 'Please call me tomorrow at 5 pm', 'Could you please call us?', 'Thanks, looks good. Please call', 'Yes, call me back', 'Can we have a call?', 'I would like you to call me', 'Interested.\nCall me on [phone]', 'Please call me tomorrow at 5.', 'Can you call me on this number 90000 12345?', 'Interested. Please call me on this no. 90000 12345', 'Hi, please call. Thanks', 'मुझे कल सुबह फोन कीजिए', 'कृपया कॉल करें', 'मला उद्या फोन करा', 'Mala udya sakali phone kara', 'Kal subah call kijiye', 'Haan ji, call karo', 'Sounds good, could we talk on the phone?', 'Ring me after 6', 'Please call us\nafter 6 pm', 'Call kar lijiye shaam ko', 'Please give a call', 'Pls call on 90000 12345 sir', 'Need your call tomorrow', 'Please call me today after 4:30 pm', 'You may call me', 'मला कॉल करा, माझी वेबसाइट जुनी झाली आहे',
    'We like it and please ring me', 'मुझे फ़ोन कीजिए', 'कृपया कल फोन करें', 'कल शाम को फ़ोन करना, वेबसाइट के बारे में बात करनी है।', 'क्या आप फोन कर सकते हैं?', 'वेबसाइटबद्दल माहिती हवी आहे. मला फोन करा.', 'उद्या सकाळी कॉल करा', 'तुम्ही फोन करू शकता का?', 'Mala phone kara', 'Mujhe phone kijiye', 'udya call kara please']) assert.equal(asksForCall(said, said), true, said);
});
test('Take back is there only while nobody has changed the call', async () => {
  for (const change of [(w, s) => w.b.next.move(s.id, w.clock.t + DAY, 'at', w.gita), (w, s) => w.b.next.add({ type: 'call', customerId: s.customerId, brandId: RAJ, dueAt: w.clock.t, when: 'day', note: 'Ask for Asha', user: w.gita })]) {
    const w = office(), r = w.replied('Please call me'), x = w.run('answer', [`reply:${r.id}`]); good(await x.call('save_answer', { id: r.id, ...ANSWER, next_step: 'call', add_step: true, their_words: 'Please call me' })); x.stop(); const [s] = w.b.next.open({ user: w.gita }); good(change(w, s)); assert.equal((await w.post(`/jobs/reply-${r.id}/open`)).suggestion.step, undefined); fails(await w.post(`/replies/${r.id}/step-back`), /not on the list/); assert.equal(w.b.next.open({ user: w.gita }).length, 1);
  }
});
test('a step that stands on the list already is left as it is', async () => {
  const w = office(), r = w.replied('Please call me'); const had = good(w.b.next.add({ type: 'call', customerId: r.customer, brandId: RAJ, dueAt: w.clock.t + DAY, when: 'at', line: 'Promised', user: w.gita })), x = w.run('answer', [`reply:${r.id}`]); good(await x.call('save_answer', { id: r.id, ...ANSWER, next_step: 'call', add_step: true, their_words: 'call me' }));
  const open = w.b.next.open({ user: w.gita }); assert.deepEqual(open.map(s => [s.id, s.line, s.note]), [[had.id, 'Promised', null]]); fails(await w.post(`/replies/${r.id}/step-back`), /not on the list/);
});

// ---------- the checker ----------
test('a draft waits for the checker until somebody has changed it', async () => {
  const w = office(), { id, run } = await w.first(), m = w.msg(id), print = printOf({ subject: m.subject, body: m.body }); assert.deepEqual(w.agent.drafts.unchecked(), [{ draft: `m${id}`, print }]); const d = w.agent.drafts.read(`m${id}`); assert.deepEqual([d.fields, d.agent, d.runId, d.leadKey], [{ subject: m.subject, body: m.body }, 'mailer', run, m.lead_key]);
  const all = JSON.stringify(d); assert.ok(all.includes('Parking is behind')); assert.doesNotMatch(JSON.stringify(d.facts), /place:|@demo|90000/); assert.equal((await w.get(`/emails/m${id}`)).check, null); good(await w.check(id, true)); assert.deepEqual((await w.get(`/emails/m${id}`)).check, { holds: true, why: '' });
  good(await w.post(`/emails/m${id}/save`, { body: m.body + ' Thanks.' })); assert.deepEqual(w.agent.drafts.unchecked(), []); assert.equal((await w.get(`/emails/m${id}`)).check, undefined); assert.ok(w.msg(id).touched_at); for (const x of ['m999', 'd1', 'x']) assert.equal(w.agent.drafts.read(x), null);
});
test('a draft the checker refused goes back to its writer once, with the reason', async () => {
  const w = office(), { id, key } = await w.first(); good(await w.check(id, false)); assert.match((await w.get(`/emails/m${id}`)).check.why, /"Hello"\. Nobody said so/); w.agent.drafts.wrong(`m${id}`, 'Nobody said so.'); assert.deepEqual(w.work('first'), [`first:${key}`]);
  const r = w.run('first', [`first:${key}`]), [x] = (await r.call('businesses_to_write', {})).businesses; assert.equal(x.a_checker_says, 'Nobody said so.'); assert.match(x.your_last_text, /^The chair first/); await r.call('read_business', { id: key }); good(await r.call('save_draft', { id: key, ...FIRST, subject: 'The chair again' })); r.stop();
  assert.deepEqual([w.msg(id).subject, w.msg(id).back_why, w.msg(id).rewrites, w.msg(id).agent_run], ['The chair again', null, 1, r.id]); w.agent.drafts.wrong(`m${id}`, 'Still wrong.'); assert.deepEqual([w.work('first'), w.msg(id).back_why], [[], null], 'the second time a person gets it');
});
test('nor does one go back that a person has touched, or asked to be different, or that is no agent\'s', async () => {
  const w = office(), a = await w.first(), b2 = await w.first(w.find()); good(await w.post(`/emails/m${a.id}/save`, { subject: 'Mine now' })); w.agent.drafts.wrong(`m${a.id}`, 'x'); assert.equal(w.msg(a.id).back_why, null); w.agent.drafts.wrong(`m${b2.id}`, 'x'); assert.equal(w.work('first').length, 1); good(await w.comment(b2.id, 'Shorter')); assert.equal(w.work('first').length, 0);
  const { id } = w.draft(); w.agent.drafts.wrong(`m${id}`, 'x'); assert.equal(w.msg(id).back_why, null); w.agent.drafts.wrong('m999', 'x');
});
test('a follow-up goes back in the same way', async () => {
  const w = office(), key = w.wrote(); let r = w.run('followup', [`f:${key}:2`]); good(await r.call('save_followup', { id: key, ...FOLLOW })); r.stop(); const { id } = w.db.prepare(`SELECT id FROM messages WHERE kind='followup1'`).get(); w.agent.drafts.wrong(`m${id}`, 'Said twice.'); assert.deepEqual(w.work('followup'), [`f:${key}:2`]);
  r = w.run('followup', [`f:${key}:2`]); const [x] = (await r.call('followups_to_write', {})).businesses; assert.deepEqual([x.id, x.a_checker_says, x.previous_emails.length], [key, 'Said twice.', 1]); good(await r.call('save_followup', { id: key, ...FOLLOW, why: 'Now right' })); assert.equal(w.msg(id).rewrites, 1); assert.equal(w.count('messages', `kind='followup1'`), 1);
});

test('nor after the customer wrote or said no, and not after a person approved it, also when they take that back', async () => {
  const after = { replied: (w, key) => w.db.prepare(`INSERT INTO replies (lead_key,message_id,from_email,body,received_at,label) VALUES (?,'<z>',(SELECT email FROM gmaps_leads WHERE key=?),'Not now',?,'unsure')`).run(key, key, w.clock.t), 'never contact by address': (w, key) => w.db.prepare('INSERT INTO dnc (email) SELECT email FROM gmaps_leads WHERE key=?').run(key), lost: (w, key) => w.b.customers.setStatus(w.of('leader', key), RAJ, 'lost', w.gita) };
  for (const [name, then] of Object.entries(after)) { const w = office(), key = w.wrote(); let r = w.run('followup', [`f:${key}:2`]); good(await r.call('save_followup', { id: key, ...FOLLOW })); r.stop(); const { id } = w.db.prepare(`SELECT id FROM messages WHERE kind='followup1'`).get(); w.agent.drafts.wrong(`m${id}`, 'x'); assert.equal(w.work('followup').length, 1, name); then(w, key); assert.deepEqual(w.work('followup'), [], name); r = w.run('followup', [`f:${key}:2`]); assert.deepEqual((await r.call('followups_to_write', {})).businesses, [], name); assert.ok((await r.call('save_followup', { id: key, ...FOLLOW })).error, name); }
  for (const [back, gap] of [[(w, id, r) => w.undo(r), 0], [(w, id) => w.post(`/emails/m${id}/back`), MIN]]) { const w = office(), { id } = await w.first(); w.agent.drafts.wrong(`m${id}`, 'x'); const r = good(await w.post(`/emails/m${id}/approve`)); w.clock.add(gap); good(await back(w, id, r)); assert.equal(w.msg(id).status, 'draft'); assert.deepEqual([w.work('first'), w.msg(id).back_why], [[], null]); }
});

test('nor after a person skipped it and took that back', async () => {
  for (const [verb, body] of [['skip', { reason: 'other' }], ['never', {}]]) { const w = office(), { id } = await w.first(); w.agent.drafts.wrong(`m${id}`, 'x'); assert.equal(w.work('first').length, 1); const r = good(await w.post(`/emails/m${id}/${verb}`, body)); assert.equal(w.undo(r).said, 'Undone'); assert.deepEqual([w.msg(id).status, w.msg(id).back_why, w.work('first')], ['draft', null, []], verb); }
});
test('a save says whether the words that stand there now were checked', async () => {
  const w = office(), { id } = await w.first(), { body } = w.msg(id); good(await w.check(id, true)); const other = good(await w.post(`/emails/m${id}/save`, { body: body + ' Mine.' })); assert.equal('check' in other, false); assert.deepEqual(good(await w.post(`/emails/m${id}/save`, { body, version: other.version })).check, { holds: true, why: '' });
});

// ---------- Ask for changes ----------
const SHORT = { subject: 'The chair first', body: 'Hello,\n\nYour website says you let children sit in the chair before any treatment.\n\n1. Move that line to the top of your first page.\n\n2. ' + NOTES[1].note };
test('a comment gives a new text, its pointers are read again, and the earlier text comes back with all it rested on', async () => {
  const w = office(), { id, run } = await w.first(), was = { ...w.msg(id) }, facts = w.facts(id); good(await w.comment(id, 'Two points are enough')); const asked = (await w.get(`/emails/m${id}`)).asked; assert.deepEqual([asked.comments[0].state, asked.comments[0].text], ['waits', 'Two points are enough']); assert.match(asked.why, /off/);
  const r = w.rewriting(), l = await r.call('comments_to_answer', {}); assert.deepEqual([l.drafts[0].a_person_says, l.drafts[0].fields.subject], ['Two points are enough', 'The chair first']); fails(await w.post(`/emails/m${id}/save`, { body: 'x' }), /being written again/); fails(await w.post(`/emails/m${id}/approve`), /being written again/); assert.deepEqual(w.msg(id), was);
  fails(await r.call('save_rewrite', { id: 1, fields: { ...SHORT, body: SHORT.body + '\n\nIt costs 4999.' } }), /number/); fails(await r.call('save_rewrite', { id: 1, fields: { ...SHORT, body: SHORT.body + '\n\nSee www.other.example.' } }), /link/); good(await r.call('save_rewrite', { id: 1, fields: SHORT })); r.stop();
  const m = w.msg(id), now = w.facts(id); assert.deepEqual([m.body, m.agent, m.agent_run, m.edited, m.status], [SHORT.body, 'mailer', r.id, 0, 'draft']); assert.ok(m.touched_at); assert.deepEqual(now.notes, [{ note: 'Move that line to the top of your first page.', quote: '' }, NOTES[1]]); assert.equal(now.versions, undefined); assert.equal(now.site, facts.site); assert.equal(w.agent.drafts.unchecked().length, 1, 'the new words are checked too');
  fails(await w.tools.claude.call('save_draft', { id: m.lead_key, ...FIRST }), /read_business/); await w.tools.claude.call('read_business', { id: m.lead_key }); fails(await w.tools.claude.call('save_draft', { id: m.lead_key, ...FIRST }), /A person has already worked/);
  const c = (await w.get(`/emails/m${id}`)).asked.comments[0], back = good(await w.base('POST', `/agents/comments/${c.id}/earlier`)); const b2 = w.msg(id); assert.deepEqual([b2.body, b2.subject, b2.analysis_id, b2.edited, b2.agent, b2.agent_run], [was.body, was.subject, was.analysis_id, 0, 'mailer', run], 'it is the agent\'s own text again'); good(w.undo(back)); assert.deepEqual(w.msg(id), m);
});
test('the earlier text comes back also when what Claude gave ended with a space or an empty line', async () => {
  for (const end of [' ', '\n\n']) { const w = office(), { id } = await w.first(), was = w.msg(id).body; good(await w.comment(id, 'Two points')); const r = w.rewriting(); await r.call('comments_to_answer', {}); good(await r.call('save_rewrite', { id: 1, fields: { ...SHORT, body: SHORT.body + end } })); r.stop(); const back = good(await w.base('POST', '/agents/comments/1/earlier')); assert.equal(w.msg(id).body, was); good(w.undo(back)); assert.equal(w.msg(id).body, SHORT.body); }
});
test('a letter without points has no pointers any more, and one a person began is counted for nobody', async () => {
  const w = office(), { id } = w.draft(); good(await w.post(`/emails/m${id}/save`, { body: 'Hello, I called you on Monday about 3 pages.' })); const was = { ...w.msg(id) }; assert.equal(was.edited, 1); good(await w.comment(id, 'Kinder')); const r = w.rewriting(); await r.call('comments_to_answer', {}); good(await r.call('save_rewrite', { id: 1, fields: { subject: was.subject, body: 'Hello,\n\nI called you on Monday about 3 pages. Thank you for your time.' } })); r.stop();
  assert.deepEqual([w.facts(id).notes, w.facts(id).ending, w.msg(id).edited], [[], '', 0]); const e = await w.get(`/emails/m${id}`); assert.deepEqual([e.agent, e.claude], ['mailer', null]); const c = e.asked.comments[0]; good(await w.base('POST', `/agents/comments/${c.id}/earlier`)); assert.deepEqual([w.msg(id).edited, w.msg(id).analysis_id, w.msg(id).body], [1, null, was.body], 'it is a person\'s text again');
  good(await w.post(`/emails/m${id}/approve`, { warningsAck: true })); assert.equal(w.count('agent_decisions'), 0);
});
test('Skip and Never contact end what the run is writing', async () => {
  for (const [verb, body] of [['skip', { reason: 'bad draft' }], ['never', {}]]) { const w = office(), { id } = await w.first(); w.b.customers.fill(); await w.comment(id, 'Shorter'); const r = w.rewriting(); await r.call('comments_to_answer', {}); good(await w.post(`/emails/m${id}/${verb}`, body)); assert.ok((await r.call('save_rewrite', { id: 1, fields: SHORT })).error, verb); assert.equal(w.msg(id).status, 'skipped'); assert.equal(w.count('agent_comments', 'done_at IS NULL'), 0); }
});
test('a draft that a person wants to be different is left alone, by the agent and by the Claude app', async () => {
  const w = office(), { id, key } = await w.first(), c = w.tools.claude; good(await w.comment(id, 'Only shorter')); await c.call('read_business', { id: key }); fails(await c.call('save_draft', { id: key, ...FIRST, subject: 'App words here' }), /asked for changes/); const f = w.wrote(); good(await c.call('save_followup', { id: f, ...FOLLOW })); const m = w.db.prepare(`SELECT id FROM messages WHERE kind='followup1'`).get(); good(await w.comment(m.id, 'x')); fails(await c.call('save_followup', { id: f, ...FOLLOW, why: 'Again' }), /asked for changes/);
});
test('words typed into an old text never go over the new one, and an approval needs the words that were seen', async () => {
  const w = office(), { id } = await w.first(), old = await w.get(`/emails/m${id}`); await w.comment(id, 'Two points'); const r = w.rewriting(); await r.call('comments_to_answer', {}); good(await r.call('save_rewrite', { id: 1, fields: SHORT })); r.stop();
  for (const verb of ['save', 'approve']) { const x = await w.post(`/emails/m${id}/${verb}`, { subject: old.subject, body: old.body + ' Mine.', version: old.version }); fails(x, /changed meanwhile/); assert.equal(x.newer, true); } assert.equal(w.msg(id).body, SHORT.body);
  for (const body of [{}, { subject: 'x' }, { body: 'x' }]) fails(await w.ask(w.gita, 'POST', `/emails/m${id}/approve`, body), /Load this page again/); const now = await w.get(`/emails/m${id}`); assert.notEqual(now.version, old.version); good(await w.post(`/emails/m${id}/save`, { body: 'Hello, mine.', version: now.version })); good(await w.post(`/emails/m${id}/approve`, { version: now.version }));
});
test('a number or an address in an odd spelling never reaches the agent, in no text', async () => {
  const LEAK = /90000|\w+@[\w.]+|(asha|ravi) at example|98 90/, w = office(); for (const [k, v] of [['proof', 'A site for Sample Cafe, call 90000 12345 or cafe@sample.example'], ['services', 'Websites. Ask asha at example dot com'], ['voice', 'Write to ravi at example dot com']]) w.O.setSetting(k, v);
  const key = w.wrote(7, { name: 'Salon 90000 55555' }); w.db.exec(`UPDATE messages SET body='Hello, asha at example dot com and 90000 77777'`); const c = w.tools.claude; assert.doesNotMatch(JSON.stringify([await c.call('followups_to_write', {}), w.agent.rehearse('followup', `f:${key}:2`)]), LEAK); w.find(); assert.doesNotMatch(JSON.stringify(await c.call('businesses_to_write', {})), LEAK);
  const d = await w.first(w.find()); assert.doesNotMatch(JSON.stringify(w.agent.drafts.read(`m${d.id}`).facts), LEAK); good(await w.comment(d.id, 'Use ravi at example dot com')); const e = await w.get(`/emails/m${d.id}`); assert.match(e.asked.why, /Your comment names/); assert.equal(w.agent.rewrite.read(`m${d.id}`), null); const r = w.rewriting(); assert.deepEqual((await r.call('comments_to_answer', {})).drafts, []); r.stop(); good(await w.base('POST', `/agents/comments/${e.asked.comments[0].id}/back`));
  good(await w.post(`/emails/m${d.id}/save`, { body: 'Hello, write to asha at example dot com.' })); assert.match((await w.get(`/emails/m${d.id}`)).asked.no, /This text holds/); assert.ok((await w.comment(d.id, 'Shorter')).error);
});
test('only first emails and follow-ups can be written again', async () => {
  const w = office(), who = w.person(); w.talked(who); const d = await w.post(`/jobs/step-${w.step(who)}/open`); assert.equal(d.asked, undefined); fails(await w.base('POST', '/agents/comments', { tool: 'mailer', ref: d.ref, text: 'x' }), /Can't find that draft/); const { id } = w.draft(); await w.post(`/emails/m${id}/approve`); fails(await w.comment(id, 'x'), /Can't find/);
});

// ---------- what people decide ----------
test('approved as it was, changed, or skipped: each is kept once, with how long it was open', async () => {
  const w = office(), a = await w.first(); await w.post(`/jobs/email-${a.id}/open`); w.clock.add(9000); good(await w.post(`/emails/m${a.id}/approve`)); const d = w.decision(a.id); assert.deepEqual([d.kind, d.brand_id, d.agent, d.run_id, d.result, d.share, d.seconds, d.test, d.lead_key, d.decided_by], ['first', RAJ, 'mailer', a.run, 'approved', 0, 9, 0, a.key, w.gita.id]);
  const b2 = await w.first(w.find()), m = w.msg(b2.id); good(await w.post(`/emails/m${b2.id}/approve`, { subject: m.subject, body: m.body.replace('Hello,', 'Good morning,') })); assert.equal(w.decision(b2.id).result, 'changed'); assert.ok(w.decision(b2.id).share > 0);
  for (const [reason, is] of [['bad draft', 'draft'], ['not a fit', 'customer'], ['wrong service', 'customer'], ['other', 'customer']]) { const x = await w.first(w.find()); good(await w.post(`/emails/m${x.id}/skip`, { reason })); assert.deepEqual([w.decision(x.id).result, w.decision(x.id).reason], ['skipped', is], reason); }
  const n = await w.first(w.find()); good(await w.post(`/emails/m${n.id}/never`)); assert.equal(w.decision(n.id).reason, 'customer'); const t = office({ live: false }), x = await t.first(); good(await t.post(`/emails/m${x.id}/approve`)); assert.equal(t.decision(x.id).test, 1);
});
test('Undo takes the decision back and opens the comment again, exactly as it was', async () => {
  for (const [verb, body] of [['approve', {}], ['skip', { reason: 'bad draft' }], ['never', {}]]) {
    const w = office(), { id } = await w.first(); w.b.customers.fill(); await w.get(`/emails/m${id}`); await w.comment(id, 'Shorter'); w.clock.add(MIN); const all = () => JSON.stringify(['messages', 'agent_comments', 'agent_decisions', 'customers', 'dnc'].map(t => w.db.prepare(`SELECT * FROM ${t}`).all().map(({ attempts, warnings_ack, ...x }) => x))), was = all();
    const r = good(await w.post(`/emails/m${id}/${verb}`, body)); assert.equal(w.count('agent_comments', `done_how='closed'`), 1, verb); assert.ok(w.decision(id).result); assert.equal(w.undo(r).said, 'Undone', verb); assert.equal(all(), was, verb);
  }
});
test('one sent back counts as that, also when the earlier text was put back', async () => {
  const w = office(), { id } = await w.first(); await w.comment(id, 'Two points'); const r = w.rewriting(); await r.call('comments_to_answer', {}); good(await r.call('save_rewrite', { id: 1, fields: SHORT })); r.stop(); good(await w.base('POST', '/agents/comments/1/earlier')); good(await w.post(`/emails/m${id}/approve`)); assert.deepEqual([w.decision(id).agent, w.decision(id).commented, w.decision(id).result], ['mailer', 1, 'approved']);
});
test('approved, taken back and approved again: only the first decision is kept, and nothing stands in the way', async () => {
  const w = office(), { id } = await w.first(); good(await w.post(`/emails/m${id}/approve`)); w.clock.add(MIN); good(await w.post(`/emails/m${id}/back`)); good(await w.comment(id, 'x')); good(await w.post(`/emails/m${id}/approve`)); assert.equal(w.count('agent_decisions'), 1); assert.equal(w.count('agent_comments', 'done_at IS NULL'), 0); const s = office(), b2 = await s.first(); good(await s.post(`/emails/m${b2.id}/approve`)); s.clock.add(MIN); await s.post(`/emails/m${b2.id}/back`); good(await s.post(`/emails/m${b2.id}/skip`, { reason: 'bad draft' }));
});

test('a person is never made to approve what Claude saves in the same moment: the lock comes before the look', { timeout: 60_000 }, async (t) => {
  const app = await startApp(), as = await app.owner(); t.after(() => app.stop());
  const put = (d, n, subject, body) => d.prepare(`INSERT INTO analyses (id,lead_key,reason,facts_json,status) VALUES (?,'place:1','Why',?,'claude')`).run(n, JSON.stringify({ notes: [], site: '', original: { subject, body }, by: { draft: 1, agent: 'mailer', run: n } }));
  app.open(d => { d.exec(`INSERT INTO gmaps_leads (key,name,category,email,website,outreach_status) VALUES ('place:1','Sample Gym','Gym','hello@demo1.example','','new')`); put(d, 1, 'A website', 'Hello, I saw your page.'); d.exec(`INSERT INTO messages (id,lead_key,kind,to_email,subject,body,status,analysis_id,agent,agent_run) VALUES (1,'place:1','first','hello@demo1.example','A website','Hello, I saw your page.','draft',1,'mailer',1)`); });
  const ask = async (verb, body) => (await app.req(`/api/mailer/emails/m1${verb}`, { as, ...(body && { method: 'POST', body }) })).json(), row = () => app.open(d => ({ ...d.prepare('SELECT status, body, edited FROM messages').get() }));
  let n = 1; for (const verb of ['/approve', '/save']) {
    const page = await ask(''), words = `Hello, new text ${++n} that nobody saw.`, claude = new DatabaseSync(app.file); claude.exec('PRAGMA busy_timeout=5000; BEGIN IMMEDIATE'); put(claude, n, 'New', words); claude.prepare(`UPDATE messages SET subject='New', body=?, analysis_id=? WHERE id=1`).run(words, n);
    const said = ask(verb, { to: page.to, subject: page.subject, body: page.body + (verb === '/save' ? ' Mine.' : ''), version: page.version }); await new Promise(r => setTimeout(r, 300)); claude.exec('COMMIT'); claude.close(); const r = await said; assert.equal(r.newer, true, `${verb}: ${JSON.stringify(r)}`); assert.deepEqual(row(), { status: 'draft', body: words, edited: 0 }, verb);
  }
});
test('an old page never goes over what a colleague wrote by hand, and its own saves are no conflict', async () => {
  const w = office(), { id } = await w.first(), page = await w.get(`/emails/m${id}`), mine = { to: page.to, subject: page.subject, body: page.body, version: page.version }, raw = (verb, d, as) => w.ask(as ?? w.gita, 'POST', `/emails/m${id}/${verb}`, d);
  const ravi = good(await raw('save', { ...mine, body: 'Hello, Ravi wrote this.' }, w.ravi)); assert.notEqual(ravi.version, page.version); for (const verb of ['approve', 'save']) assert.equal((await raw(verb, { ...mine, body: 'Hello, from an old page.' })).newer, true, verb); assert.equal((await raw('approve', mine)).newer, true); assert.equal(w.msg(id).body, 'Hello, Ravi wrote this.');
  const to = good(await raw('save', { to: 'other@demo.example', version: ravi.version }, w.ravi)); assert.equal((await raw('approve', { ...mine, body: 'Hello, Ravi wrote this.', version: ravi.version })).newer, true, 'nor over another address'); const more = good(await raw('save', { body: 'Hello, Ravi wrote this too.', version: to.version }, w.ravi));
  const no = await raw('approve', { to: 'other@demo.example', subject: page.subject, body: 'Hello, it costs 4999.', version: more.version }); assert.ok(no.warnings); good(await raw('approve', { to: 'other@demo.example', subject: page.subject, body: 'Hello, it costs 4999.', version: no.version, warningsAck: true }));
});
test('prices, years and hours stay, and every number and address of a person goes', () => {
  for (const s of ['Websites ₹15,000-25,000', '₹15,000-₹25,000, upkeep ₹2,000', 'Rs. 75,000 - 90,000 a year', '₹1,00,000-1,50,000', '2019-2021, 2022-2024', 'In 2023, 2024, 2025 we built', 'Sample Cafe (2019-2024), 120 tables', 'Mon-Sat 10:00-13:00, 17:00-21:00', '१०:००-१३:००, १७:००-२१:००', '₹१५,०००-२५,०००', '₹999, ₹1,999, ₹2,999', '₹15000-25000', 'Rs 500/750/- a month', 'Plans: ₹1500, ₹2500, ₹12000', 'Look at Sample.in', 'We looked at sample.com']) assert.equal(hide(s), s);
  for (const s of ['₹90000 10001', '₹253-2345678', 'Rs 2532-345678', 'Rs 1800-1234567', 'Rs 98765-43210', '₹98,765-43,210', '₹15,000-25,000, 90000 10001', '2021, 90000 10001', '2019 2020 2021', '201920202021', '+2019-2021, 2022-2024', '10:12:13:14:15', '98,765 43,210', '₹98,765 43,210', '90,00,01,00,01', '9000,010,001', '₹15,000-25,000-90,001', '98:76 54:32 10:10', '10:00-13:00 90000', '₹900,001,000,1', 'Rs.9000010001', '₹70123-98765', 'Rs 62000/62345', '₹701, ₹2,398, ₹765', '₹98765, ₹43210', '₹15000-25000, 90000 10001', '15000-25000', '₹999, 90000 10001', '2019-2021, 2022-2024, 9000', 'asha at sample.in', 'look@sample.in', 'look at sample dot in', 'info at Sample.in', 'look at example.com or ravi at example.com']) assert.match(hide(s), /\[(?:number|phone|email)\]/, s);
});

test('an approval that leaves something out is refused, for each sort of email', async () => {
  const w = office(), { id } = await w.first(), m = w.msg(id), full = { to: m.to_email, subject: m.subject, body: m.body }, ask = (ref, d) => w.ask(w.gita, 'POST', `/emails/${ref}/approve`, d), less = (d, k) => Object.fromEntries(Object.entries(d).filter(([x]) => x !== k));
  for (const k of Object.keys(full)) fails(await ask(`m${id}`, less(full, k)), /Load this page again/); good(await ask(`m${id}`, full));
  const who = w.person(); w.talked(who); const d = await w.post(`/jobs/step-${w.step(who)}/open`), known = { subject: 'Hi', body: 'Hello there', contactId: d.contactId }; for (const k of Object.keys(known)) fails(await ask(d.ref, less(known, k)), /Load this page again/); fails(await ask(d.ref, { ...known, contactId: null }), /Choose an email address/); good(await ask(d.ref, known));
});
test('a save whose answer was lost is no change by somebody else', async () => {
  const w = office(), { id } = await w.first(), page = await w.get(`/emails/m${id}`), put = (verb, d) => w.ask(w.gita, 'POST', `/emails/m${id}/${verb}`, { to: page.to, subject: page.subject, version: page.version, ...d }), one = { to: page.to, subject: page.subject, body: 'Hello, one.' };
  good(await put('save', { body: one.body })); assert.equal((await put('save', { body: 'Hello, one two.' })).newer, true); good(await put('save', { body: 'Hello, one two.', sent: [one] })); good(await put('approve', { body: 'Hello, one two three.', sent: [one, { ...one, body: 'Hello, one two.' }] })); for (const sent of ['x', [null], [1], {}]) assert.ok((await put('save', { body: 'x', sent })).error);
});

// ---------- numbers, rehearsals, Today, and an old database ----------
test('results reach the base as numbers', () => {
  const w = office(); w.wrote(30); const r = w.b.agents.results({ from: 0, to: w.clock.t }); assert.deepEqual(r, { failed: [], rows: [{ tool: 'mailer', group: 'Dental / Ortho', area: 'Sadar', n: { wrote: 1, answered: 0, stopped: 0, back: 0 } }] });
});
test('a rehearsal gives what Claude needs to write, and leaves nothing behind', () => {
  const w = office(), key = w.wrote(), r = w.replied(), before = w.db.prepare('SELECT total_changes() n').get().n; w.db.exec('PRAGMA query_only=ON');
  const first = w.agent.rehearse('first', `first:${key}`), second = w.agent.rehearse('followup', `f:${key}:2`), answer = w.agent.rehearse('answer', `reply:${r.id}`); assert.equal(first.businesses[0].website_text, SITE); assert.ok(first.rules); assert.deepEqual([second.businesses[0].email_number, second.businesses[0].previous_emails.length], [2, 1]); assert.equal(answer.replies[0].they_said, 'What does it cost?');
  for (const [kind, ref] of [['first', `f:${key}:2`], ['first', 'first:nobody'], ['answer', 'reply:99'], ['first', 'x']]) assert.equal(w.agent.rehearse(kind, ref), null); w.db.exec('PRAGMA query_only=OFF'); assert.equal(w.db.prepare('SELECT total_changes() n').get().n, before); w.b.dnc.block(w.of('leader', key), 'x', w.gita); assert.equal(w.agent.rehearse('first', `first:${key}`), null);
});
test('a business in a fair test is told its side in a run, and nowhere else', async () => {
  const w = office(), key = w.find(); const side = (run) => { const t = makeTools({ O: w.O, found: only, now: w.clock.now, log() {}, run }); t.base.agents.side = (d) => { asked.push(d); return 'second'; }; return t.claude.call('businesses_to_write', {}); }, asked = [];
  assert.equal((await side(null)).businesses[0].test_side, undefined); assert.deepEqual(asked, []); const r = w.run('first', [`first:${key}`]); assert.equal((await side(r.id)).businesses[0].test_side, 'second'); assert.deepEqual(asked[0], { tool: 'mailer', agent: 'mailer', kind: 'first', brandId: RAJ, customerId: null, leadKey: key });
});
test('a job says how far the customer is', async () => {
  const w = office(); await w.first(); const r = w.replied(); const by = Object.fromEntries(w.jobs().map(j => [j.type === 'reply' ? 'reply' : j.id.split('-')[0], j.weight])); assert.deepEqual(by, { email: 0, reply: 2 }); w.b.customers.setStatus(r.customer, RAJ, 'interested', w.gita); assert.equal(w.jobs().find(j => j.type === 'reply').weight, 3);
});
test('an old database: nobody knows who wrote the old emails, and nothing is guessed', () => {
  const before = TOOLS.map(t => (t.id === 'mailer' ? { ...t, changes: t.changes.slice(0, 3) } : t)), db = openDb(':memory:'); runChanges(db, before); db.exec(`INSERT INTO analyses (id,lead_key,facts_json,status) VALUES (5,'old','{}','claude'); INSERT INTO messages (id,lead_key,kind,subject,body,status,analysis_id,edited) VALUES (7,'old','first','Hi','Hello','draft',5,1)`);
  assert.deepEqual(runChanges(db, TOOLS).map(c => [c.tool, c.n]), [['mailer', 4], ['mailer', 5]]); const row = () => ({ ...db.prepare('SELECT agent, agent_run, touched_at, back_why, subject, body, edited, status FROM messages').get() }), is = { agent: null, agent_run: null, touched_at: null, back_why: null, subject: 'Hi', body: 'Hello', edited: 1, status: 'draft' }; assert.deepEqual(row(), is); upgrade(db); assert.deepEqual(row(), is);
});
