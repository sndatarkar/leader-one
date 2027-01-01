// The plain functions behind the agents: comments, decisions, checks, proposals, plans, questions, the notebook, permissions and results.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as checks from '../base/agents/checks.mjs';
import * as comments from '../base/agents/comments.mjs';
import * as decisions from '../base/agents/decisions.mjs';
import * as grants from '../base/agents/grants.mjs';
import * as notes from '../base/agents/notes.mjs';
import * as plans from '../base/agents/plans.mjs';
import * as proposals from '../base/agents/proposals.mjs';
import * as questions from '../base/agents/questions.mjs';
import { results } from '../base/agents/results.mjs';
import { claim, end } from '../base/agents/runs.mjs';
import { makeOffice, MEET, RAJ } from './helpers/base.mjs';

const MINUTE = 60_000, DAY = 86400_000, NOON = Date.parse('2027-01-04T06:30:00Z'), MONDAY = Date.parse('2027-01-03T18:30:00Z'); // noon and midnight in India
function office() {
  const w = makeOffice(); w.clock.t = NOON; let lane = 0;
  const run = (refs, tool = 'mailer') => claim(w.b, { tool, kind: 'x', lane: `l${++lane}`, refs }).id, stop = (id) => end(w.b, id, { state: 'done' });
  const fails = (r, re) => { assert.match(r.error ?? 'no error', re); return r; }, good = (r) => { assert.equal(r.error, undefined); assert.equal(r.ok, true); return r; };
  const back = (r, user = w.gita) => w.b.undo.back(r.undo, user), block = (id) => w.b.dnc.block(id, 'Asked us to stop', w.owner), stranger = { id: 99, role: 'owner', active: 1 };
  return { ...w, run, stop, fails, good, back, block, stranger };
}

// ---------- comments ----------
const M1 = { tool: 'mailer', ref: 'm1' };
test('a comment: a second one adds to it, a double click does not, and Undo takes back exactly one', () => {
  const { b, gita, ravi, good, back, fails, stranger } = office(), a = good(comments.add(b, { ...M1, text: ' Make it shorter ' }, gita)); assert.equal(comments.of(b, 'mailer', 'm1')[0].text, 'Make it shorter');
  good(comments.add(b, { ...M1, text: 'Make it shorter' }, gita)); const two = good(comments.add(b, { ...M1, text: 'Ask about Sunday' }, ravi)); assert.equal(two.id, a.id); assert.equal(comments.of(b, 'mailer', 'm1')[0].text, 'Make it shorter\n\nAsk about Sunday');
  fails(back(a), /changed again/); good(back(two, ravi)); assert.equal(comments.of(b, 'mailer', 'm1')[0].text, 'Make it shorter');
  fails(comments.add(b, { ...M1, text: '  ' }, gita), /Write what/); fails(comments.add(b, { ...M1, text: 'x'.repeat(1001) }, gita), /at most/); fails(comments.add(b, { ...M1, text: 'x' }, stranger), /can't do/); fails(comments.add(b, { ...M1, text: 'x' }, null), /can't do/);
  const only = good(comments.add(b, { tool: 'mailer', ref: 'm2', text: 'x' }, gita)); good(back(only)); assert.deepEqual(comments.of(b, 'mailer', 'm2'), []);
});
test('a run takes its comments, and the earlier text is kept and can be put back once', () => {
  const { b, clock, gita, run, stop, good, back, fails } = office(), c = good(comments.add(b, { ...M1, text: 'Call 90000 12345, and shorter' }, gita)); assert.deepEqual(comments.waiting(b, 'mailer'), [{ id: c.id, ref: 'm1' }]);
  const r = run(['m1']), other = run(['x']); assert.deepEqual(comments.take(b, r, ['m1', 'm9']), [{ id: c.id, ref: 'm1', text: 'Call [phone], and shorter' }]); assert.deepEqual(comments.take(b, other, ['m1']), []); assert.deepEqual(comments.take(b, run(['m1'], 'caller'), ['m1']), []);
  assert.equal(comments.of(b, 'mailer', 'm1')[0].state, 'working'); assert.deepEqual(comments.waiting(b, 'mailer'), []); fails(comments.add(b, { ...M1, text: 'more' }, gita), /being written/);
  assert.equal(comments.done(b, other, 'm1', { body: 'Old' }, { body: 'New' }), false); assert.equal(comments.done(b, r, 'm1', { body: 'Old' }, { body: 'New' }), true); assert.equal(comments.done(b, r, 'm1', { body: 'Old' }, { body: 'New' }), false); assert.throws(() => comments.done(b, r, 'm1', {}, { body: 'New' }), /until now/); stop(r);
  const now = comments.of(b, 'mailer', 'm1')[0]; assert.deepEqual([now.state, now.before, now.by], ['written', { body: 'Old' }, 'Sample 2']);
  let text = 'New'; const how = { now: { body: 'New' }, write: (x) => { text = x.body; }, undo: () => { text = 'New'; } }; fails(comments.putBack(b, c.id, gita, { ...how, write: () => ({ error: 'It left already.' }) }), /left already/); assert.equal(comments.of(b, 'mailer', 'm1')[0].putBack, false); for (const now of [{ body: 'Typed' }, undefined]) fails(comments.putBack(b, c.id, gita, { ...how, now }), /Somebody changed this text/);
  const p = good(comments.putBack(b, c.id, gita, how)); assert.equal(text, 'Old'); fails(comments.putBack(b, c.id, gita, how), /back already/); good(back(p)); assert.equal(text, 'New'); assert.equal(comments.of(b, 'mailer', 'm1')[0].putBack, false);
  const d = good(comments.add(b, { ...M1, text: 'Again' }, gita)); fails(comments.putBack(b, c.id, gita, how), /newer comment/); const r2 = run(['m1']); comments.take(b, r2, ['m1']); comments.done(b, r2, 'm1', { body: 'New' }, { body: 'Newer' }); fails(comments.putBack(b, c.id, gita, how), /again since/); assert.ok(d.id > c.id); clock.t += 1;
});
test('a run that is over or too old gives its comment free and saves nothing', () => {
  const { b, clock, gita, run, stop } = office(); comments.add(b, { ...M1, text: 'x' }, gita); const r = run(['m1']); comments.take(b, r, ['m1']); clock.t += 16 * MINUTE;
  assert.equal(comments.waiting(b, 'mailer').length, 1); assert.equal(comments.done(b, r, 'm1', { body: 'Old' }, { body: 'New' }), false); stop(r); const two = run(['m1']); assert.equal(comments.take(b, two, ['m1']).length, 1); assert.equal(comments.done(b, two, 'm1', { body: 'Old' }, { body: 'New' }), true);
});
test('taken back, or the draft is finished: the run saves nothing, and Undo of the draft brings the comment back', () => {
  const { b, gita, run, good, back, fails } = office(), c = good(comments.add(b, { ...M1, text: 'x' }, gita)), r = run(['m1']); comments.take(b, r, ['m1']); const t = good(comments.takeBack(b, c.id, gita)); assert.equal(comments.done(b, r, 'm1', { body: 'Old' }, { body: 'New' }), false); fails(comments.takeBack(b, c.id, gita), /done already/);
  const again = good(comments.add(b, { ...M1, text: 'y' }, gita)); fails(back(t), /changed again/); let status = 'draft'; const skip = b.undo.around(gita, () => { status = 'skipped'; assert.equal(comments.close(b, M1), true); return { ok: true }; }, () => { status = 'draft'; });
  assert.equal(comments.of(b, 'mailer', 'm1')[0].state, 'closed'); assert.equal(comments.close(b, M1), false); good(back(skip)); assert.equal(status, 'draft'); assert.deepEqual(comments.waiting(b, 'mailer').map(x => x.id), [again.id]);
});
test('nobody works on a comment about someone who may not be contacted, also a find that became a customer later', () => {
  const { b, gita, lead, block, fails, run } = office(), key = lead({ outreach_status: 'contacted' }); comments.add(b, { ...M1, text: 'x', leadKey: key }, gita); const r = run(['m1']); comments.take(b, r, ['m1']); b.customers.fill(); const id = b.db.prepare(`SELECT customer_id id FROM customer_sources WHERE ref=?`).get(key).id;
  comments.add(b, { tool: 'mailer', ref: 'm2', text: 'x', customerId: id }, gita); assert.equal(b.db.prepare(`SELECT lead_key k FROM agent_comments WHERE ref='m2'`).get().k, key); block(id);
  assert.deepEqual(comments.waiting(b, 'mailer'), []); assert.equal(comments.done(b, r, 'm1', { body: 'Old' }, { body: 'New' }), false); fails(comments.add(b, { tool: 'mailer', ref: 'm3', text: 'x', leadKey: key }, gita), /never contact/);
});
test("someone who may not open Prospector can't comment there", () => { const { b, gita, ravi, prospect, of, good, fails } = office(), p = prospect('coach.example'); b.customers.fill(); const c = { tool: 'prospector', ref: `p:${p}:1`, text: 'x', customerId: of('prospector', p) }; fails(comments.add(b, c, gita), /can't do/); const { id } = good(comments.add(b, c, ravi)); fails(comments.takeBack(b, id, gita), /can't do/); });

// ---------- decisions ----------
test('the share of words changed', () => {
  const s = decisions.shareChanged, ten = 'one two three four five six seven eight nine ten';
  assert.deepEqual([s(ten, ten), s(ten, `  ${ten}\n`), s(ten, ten.replace('five', '5')), s(ten, `${ten} more`), s(ten, ten.replace('five ', '')), s(ten, 'other words'), s('', ''), s('', 'a'), s(ten, '')], [0, 0, 0.1, 0.1, 0.1, 1, 0, 1, 1]); assert.equal(s('a b c d', 'b a c d'), 0.25); assert.equal(s('a', `a ${ten}`), 1);
});
const D = { tool: 'mailer', draft: 'm1', kind: 'followup', brandId: RAJ, agent: 'mailer', runId: 7 }, WHO = { agent: 'mailer', kind: 'followup', brandId: RAJ }, SAME = { result: 'approved', before: 'Hello there', after: 'Hello there' };
test('a decision: seconds since the same person opened it last, once, and Undo opens it again', () => {
  const { b, clock, gita, ravi, good, back, fails } = office(); good(decisions.opened(b, D, gita)); clock.t += 60_000; decisions.opened(b, D, gita); clock.t += 7900;
  const r = b.undo.around(gita, () => decisions.decided(b, { ...D, ...SAME }, gita)); assert.deepEqual([r.result, r.share, r.seconds], ['approved', 0, 7]); fails(decisions.decided(b, { ...D, ...SAME }, ravi), /decided already/); decisions.opened(b, D, ravi); assert.equal(decisions.last(b, WHO).length, 1);
  good(back(r)); assert.equal(decisions.last(b, WHO).length, 0); const x = good(decisions.decided(b, { ...D, result: 'approved', before: 'a b', after: 'a c' }, ravi)); assert.deepEqual([x.result, x.share, x.seconds], ['changed', 0.5, null], 'someone else had opened it');
  const y = b.undo.around(gita, () => decisions.decided(b, { ...D, draft: 'm2', ...SAME }, gita)); good(back(y)); assert.equal(b.db.prepare(`SELECT COUNT(*) n FROM agent_decisions WHERE draft='m2'`).get().n, 0);
  good(decisions.decided(b, { ...D, draft: 'm3', agent: null, ...SAME }, gita)); assert.equal(b.db.prepare(`SELECT COUNT(*) n FROM agent_decisions`).get().n, 1, 'a person wrote that one'); assert.throws(() => decisions.decided(b, { ...D, draft: 'm4', result: 'skipped' }, gita), /draft or the customer/);
});
test('the last ones that count, and which were good', () => {
  const { b, clock, gita } = office(); let n = 0;
  const go = (d = {}, { wait = 10, comment } = {}) => { const x = { ...D, draft: `d${++n}`, ...SAME, ...d }; if (comment) { const c = comments.add(b, { tool: 'mailer', ref: x.draft, text: 'x' }, gita); comments.takeBack(b, c.id, gita); } decisions.opened(b, x, gita); clock.t += wait * 1000; decisions.decided(b, x, gita); return x.draft; };
  const good = go(), fast = go({}, { wait: 4 }), test1 = go({ test: true }), bad = go({ result: 'skipped', reason: 'draft' }, { wait: 1 }), him = go({ result: 'skipped', reason: 'customer' }), much = go({ after: 'Hi' }, { wait: 1 }), sent = go({}, { comment: true, wait: 1 }), sentHim = go({ result: 'skipped', reason: 'customer' }, { comment: true }), other = go({ kind: 'first' }), meet = go({ brandId: MEET });
  const all = decisions.last(b, WHO); assert.deepEqual(all.map(x => [x.draft, x.good]), [[sentHim, false], [sent, false], [much, false], [bad, false], [good, true]]); assert.deepEqual(decisions.last(b, WHO, 2).map(x => x.draft), [sentHim, sent]); assert.ok(fast && test1 && him); assert.deepEqual(decisions.last(b, { ...WHO, kind: 'first' }).map(x => x.draft), [other]); assert.deepEqual(decisions.last(b, { ...WHO, brandId: MEET }).map(x => x.draft), [meet]);
});

// ---------- checks ----------
test('a verdict holds for exactly these words, and needs a run and true quotes', () => {
  const { b, run, stop, good, fails } = office(), r = run(['x']), c = { tool: 'mailer', draft: 'm1', words: { subject: 'Hi', body: 'You have 50 reviews' } }, wrong = [{ quote: '50 reviews', why: 'They have 5' }];
  assert.equal(checks.verdict(b, c), null); fails(checks.save(b, r, { ...c, holds: false }), /Say what/); fails(checks.save(b, r, { ...c, holds: true, wrong }), /Not both/); fails(checks.save(b, r, { ...c, holds: false, wrong: [{ quote: '60 reviews', why: 'x' }] }), /word for word/); fails(checks.save(b, r, { ...c, holds: 'yes' }), /true or false/);
  good(checks.save(b, r, { ...c, holds: false, wrong })); assert.deepEqual(checks.verdict(b, c), { holds: false, wrong, at: NOON, runId: r }); fails(checks.save(b, r, { ...c, holds: true }), /checked already/); assert.equal(checks.printOf({ body: 'b', subject: 'a' }), checks.printOf({ subject: 'a', body: 'b' })); assert.notEqual(checks.printOf({ body: 'ab', subject: '' }), checks.printOf({ body: 'a', subject: 'b' }));
  const changed = { ...c, words: { ...c.words, body: 'You have 5 reviews' } }; assert.equal(checks.verdict(b, changed), null); stop(r); fails(checks.save(b, r, { ...changed, holds: true }), /over/);
});

// ---------- proposals ----------
const P = { kind: 'freedom', tool: 'mailer', brandId: RAJ, topic: 'Follow-ups', content: { kind: 'followup' }, proof: { good: 46, of: 50 } };
test('two proposals a day, and not the same twice or within 30 days of a no', () => {
  const { b, clock, owner, good, fails } = office(), { id } = good(proposals.propose(b, P)); fails(proposals.propose(b, { ...P, topic: ' follow-ups ' }), /waits/); good(proposals.propose(b, { ...P, topic: 'first' })); fails(proposals.propose(b, { ...P, topic: 'third' }), /2 new proposals/);
  assert.deepEqual(proposals.open(b).map(p => [p.topic, p.proof.good]), [['follow-ups', 46], ['first', 46]]); clock.t = NOON + DAY; good(proposals.answer(b, id, false, owner)); fails(proposals.propose(b, { ...P, proof: { good: 50, of: 50 } }), /30 days/); clock.t += 30 * DAY - 1; fails(proposals.propose(b, P), /30 days/); clock.t += 1; good(proposals.propose(b, P));
  fails(proposals.propose(b, { ...P, kind: 'send' }), /of this kind/); fails(proposals.propose(b, { ...P, kind: 'step' }), /needs a customer/);
});
test('the day of proposals ends at midnight in India', () => { const { b, clock, good } = office(); good(proposals.propose(b, P)); good(proposals.propose(b, { ...P, topic: 'x' })); clock.t = MONDAY + DAY - 1; assert.ok(proposals.propose(b, { ...P, topic: 'y' }).error); clock.t++; good(proposals.propose(b, { ...P, topic: 'y' })); });
test('only the owner answers, once, and a yes that cannot be carried out changes nothing', () => {
  const { b, owner, gita, stranger, good, fails } = office(), { id } = proposals.propose(b, P); let did = 0; const yes = (p) => { did++; b.setSetting('sample', p.content.kind); };
  for (const u of [gita, stranger, null, { ...gita, role: 'owner' }]) fails(proposals.answer(b, id, true, u, yes), /Only the owner/); fails(proposals.answer(b, id, 'yes', owner, yes), /yes or no/); assert.throws(() => proposals.answer(b, id, true, owner), /carries it out/);
  fails(proposals.answer(b, id, true, owner, (p) => { yes(p); return { error: 'No room' }; }), /No room/); assert.throws(() => proposals.answer(b, id, true, owner, (p) => { yes(p); throw new Error('broken'); }), /broken/); assert.throws(() => proposals.answer(b, id, true, owner, async () => {}), /at once/); assert.equal(b.getSetting('sample') ?? null, null); assert.equal(proposals.get(b, id).state, 'open');
  b.together(() => { b.setSetting('kept', 1); fails(proposals.answer(b, id, true, owner, (p) => { yes(p); return { error: 'No room' }; }), /No room/); }); assert.equal(b.getSetting('kept'), 1); assert.equal(proposals.get(b, id).state, 'open');
  did = 0; good(proposals.answer(b, id, true, owner, yes)); assert.equal(did, 1); assert.equal(b.getSetting('sample'), 'followup'); fails(proposals.answer(b, id, false, owner), /answered already/); assert.deepEqual(proposals.open(b), []);
});
test('a next step for someone who is blocked meanwhile is not shown and not carried out', () => { const { b, add, owner, block, good, fails } = office(), { id } = add(), p = good(proposals.propose(b, { ...P, kind: 'step', topic: 'call', customerId: id })); block(id); assert.deepEqual(proposals.open(b), []); fails(proposals.answer(b, p.id, true, owner, () => assert.fail()), /never contact/); good(proposals.answer(b, p.id, false, owner)); });

// ---------- plans ----------
const PLAN = { brandId: RAJ, from: MONDAY, to: MONDAY + 7 * DAY, lowestScore: 60, lines: [{ group: 'Fitness / Sports', city: 'Sample City', areas: ['Sample Nagar'], searches: 2, emails: 35 }], calls: 4, samples: 1, quotes: 2 };
test('the plan in force, for its days only', () => {
  const { b, clock, owner, gita, good, fails, back } = office(); assert.equal(plans.planNow(b, RAJ), null); fails(plans.putInForce(b, PLAN, gita), /Only the owner/); const one = good(plans.putInForce(b, { ...PLAN, extra: 'x', lines: [{ ...PLAN.lines[0], note: 'x' }] }, owner)); assert.deepEqual(plans.planNow(b, RAJ), { id: one.id, ...PLAN }); assert.equal(plans.planNow(b, MEET), null);
  const two = good(plans.putInForce(b, { ...PLAN, calls: 9 }, owner)); assert.equal(plans.planNow(b, RAJ).calls, 9); fails(back(one, owner), /changed again/); good(back(two, owner)); assert.deepEqual(plans.planNow(b, RAJ), { id: one.id, ...PLAN });
  clock.t = MONDAY + 7 * DAY - 1; assert.ok(plans.planNow(b, RAJ)); clock.t++; assert.equal(plans.planNow(b, RAJ), null);
});
test('what is wrong with a plan is refused, and so is one that would leave days without a plan', () => {
  const { b, owner, clock, gita, good, fails, back } = office(), put = (d, o) => plans.putInForce(b, { ...PLAN, ...d }, owner, o), later = { from: PLAN.to, to: PLAN.to + 7 * DAY };
  fails(put({ calls: -1 }), /calls/); fails(put({ lines: [{ ...PLAN.lines[0], group: 'Public place' }] }), /doesn't know/); fails(put({}, { limits: { calls: 3 } }), /most is 3/); fails(put({ brandId: 9 }), /brand/); fails(put({ from: MONDAY - 7 * DAY, to: MONDAY }), /are over/);
  const e = good(put(later)); assert.equal(plans.planNow(b, RAJ), null); good(back(e, owner)); good(put({})); fails(put(later), /still in force/); fails(plans.end(b, RAJ, 'x', gita), /Only the owner/); const x = good(plans.end(b, RAJ, 'Holiday', owner)); assert.equal(plans.planNow(b, RAJ), null); good(back(x, owner)); assert.ok(plans.planNow(b, RAJ));
  const y = good(plans.end(b, RAJ, '', owner)); good(put({ calls: 7 })); fails(back(y, owner), /changed again/); assert.equal(plans.planNow(b, RAJ).calls, 7); clock.t = PLAN.to; good(put(later)); fails(plans.end(b, MEET, 'x', owner), /no plan/);
});
test('a yes to a plan puts it in force', () => { const { b, owner, good } = office(), { id } = proposals.propose(b, { kind: 'plan', tool: 'manager', brandId: RAJ, topic: 'week 1', content: PLAN }); good(proposals.answer(b, id, true, owner, (p) => plans.putInForce(b, p.content, owner, { proposalId: p.id }))); assert.equal(plans.planNow(b, RAJ).calls, 4); });

// ---------- questions ----------
test('an agent asks, a person answers, and the second question gives it to a person', () => {
  const { b, gita, run, stop, good, fails, back } = office(), ref = 'quote:1', r = run([ref], 'quoter'); fails(questions.ask(b, r, { ref: 'quote:2', question: 'x' }), /not your work/); fails(questions.ask(b, r, { ref, question: ' ' }), /Write your/);
  assert.equal(good(questions.ask(b, r, { ref, question: 'How many, and is a@b.example right?' })).person, false); fails(questions.ask(b, r, { ref, question: 'Again?' }), /asked about this already/); const [q] = questions.waiting(b, gita); assert.equal(q.question, 'How many, and is [email] right?'); assert.deepEqual(questions.refsWaiting(b, 'quoter'), new Set([ref])); stop(r); assert.equal(questions.answerFor(b, 'quoter', ref), null);
  fails(questions.answer(b, q.id, ' ', gita), /Write your/); const a = good(questions.answer(b, q.id, 'Three', gita)); good(back(a)); assert.equal(questions.waiting(b, gita).length, 1); good(questions.answer(b, q.id, 'Three. Call 90000 12345', gita)); fails(questions.answer(b, q.id, 'Four', gita), /answered already/); assert.deepEqual(questions.answerFor(b, 'quoter', ref).a_person_says, 'Three. Call [phone]'); assert.equal(questions.refsWaiting(b, 'quoter').size, 0);
  const r2 = run([ref], 'quoter'); assert.equal(good(questions.ask(b, r2, { ref, question: 'Which colour?' })).person, true); stop(r2); const [mine] = questions.waiting(b, gita); assert.equal(mine.forPerson, true); fails(questions.answer(b, mine.id, 'Red', gita), /a person does it/); assert.deepEqual(questions.refsWaiting(b, 'quoter'), new Set([ref]));
  const done = b.undo.around(gita, () => { questions.close(b, { tool: 'quoter', ref }); return { ok: true }; }); assert.equal(questions.refsWaiting(b, 'quoter').size, 0); good(back(done)); assert.equal(questions.refsWaiting(b, 'quoter').size, 1); questions.close(b, { tool: 'quoter', ref }); assert.equal(questions.close(b, { tool: 'quoter', ref }), false);
  assert.equal(good(questions.ask(b, run([ref], 'quoter'), { ref, question: 'New?' })).person, false);
});
test('questions about Prospector or someone blocked are not shown, and an undone answer whose thing was asked again stays', () => {
  const { b, db, gita, ravi, prospect, of, add, run, block, fails, good, back } = office(), p = prospect('coach.example'); b.customers.fill(); good(questions.ask(b, run([`p:${p}:1`], 'prospector'), { ref: `p:${p}:1`, question: 'x?', customerId: of('prospector', p) })); assert.equal(questions.waiting(b, gita).length, 0); const [q] = questions.waiting(b, ravi); fails(questions.answer(b, q.id, 'x', gita), /can't do/); questions.close(b, q);
  const { id } = add(); good(questions.ask(b, run(['call:1'], 'caller'), { ref: 'call:1', question: 'x?', customerId: id })); assert.equal(questions.waiting(b, gita).length, 1); block(id); assert.equal(questions.waiting(b, gita).length, 0); fails(questions.ask(b, run(['call:2'], 'caller'), { ref: 'call:2', question: 'x?', customerId: id }), /never contact/);
  good(questions.ask(b, run(['call:3'], 'caller'), { ref: 'call:3', question: 'x?' })); const a = good(questions.answer(b, questions.waiting(b, gita)[0].id, 'x', gita)); db.exec(`UPDATE agent_work SET state='left'`); good(questions.ask(b, run(['call:3'], 'caller'), { ref: 'call:3', question: 'y?' })); fails(back(a), /changed again/); assert.equal(db.isTransaction, false);
});

// ---------- the notebook, permissions, results ----------
test('the notebook: a page for the brand and one for each agent, 2,000 letters, with Undo', () => {
  const { b, owner, gita, good, fails, back } = office(); fails(notes.save(b, RAJ, '', 'x', gita), /Only the owner/); const one = good(notes.save(b, RAJ, '', 'Call 90000 12345\r\nBe kind', owner)); assert.equal(notes.read(b, RAJ).text, 'Call 90000 12345\nBe kind'); good(notes.save(b, RAJ, 'mailer', 'अ'.repeat(2000), owner)); assert.equal(notes.read(b, RAJ, 'mailer').left, 0);
  fails(notes.save(b, RAJ, 'mailer', '😀'.repeat(2001), owner), /1 letter too many/); fails(notes.save(b, 9, '', 'x', owner), /brand/); assert.deepEqual(notes.forAgent(b, RAJ, 'caller'), { how_we_work: 'Call [phone]\nBe kind', your_notes: '' }); assert.equal(notes.read(b, MEET).text, '');
  const two = good(notes.save(b, RAJ, '', 'Other', owner)); fails(back(one, owner), /changed again/); good(back(two, owner)); assert.match(notes.read(b, RAJ).text, /Be kind/); const three = good(notes.save(b, MEET, '', 'x', owner)); good(back(three, owner)); assert.equal(notes.read(b, MEET).at, null);
});
test('a permission is read and ended: by the owner or by code, with a reason, and never by a team member', () => {
  const { b, db, clock, owner, gita, good, fails } = office(), W = { agent: 'mailer', kind: 'followup', brandId: RAJ }, give = (at) => db.prepare(`INSERT INTO agent_grants (tool,agent,kind,brand_id,given_by,from_at) VALUES ('mailer','mailer','followup',1,1,?)`).run(at).lastInsertRowid;
  assert.equal(grants.now(b, W), null); const id = give(NOON + 5); assert.equal(grants.now(b, W), null); clock.t += 5; assert.equal(grants.now(b, W).id, Number(id)); assert.equal(grants.now(b, { ...W, kind: 'first' }), null); assert.equal(grants.open(b).length, 1);
  fails(grants.end(b, id, 'x', gita), /Only the owner/); fails(grants.end(b, id, 'x'), /Only the owner/); assert.throws(() => grants.end(b, id, '', owner), /reason/); good(grants.end(b, id, '3 came back', null)); assert.equal(grants.now(b, W), null); fails(grants.end(b, id, 'x', owner), /ended already/); good(grants.end(b, give(1), 'Not now', owner)); assert.deepEqual(grants.open(b), []);
});
test('results: only numbers, a tool that fails is named, and Prospector is never asked', () => {
  const { b } = office(), when = { from: 1, to: 2 }, agent = (fn) => ({ results: fn }), ok = agent((x) => { assert.deepEqual(x, when); return [{ group: 'Fitness / Sports', area: null, n: { wrote: 3, fits: null }, name: 'Sample Gym' }]; });
  const r = results(b, [{ id: 'mailer', agent: ok }, { id: 'caller', agent: {} }, { id: 'quoter' }, { id: 'prospector', agent: agent(() => assert.fail()) }, { id: 'a', agent: agent(() => [{ group: 'x', n: { wrote: 1 } }, { group: 'x', n: { wrote: 'Sample' } }]) }, { id: 'b', agent: agent(async () => []) }, { id: 'c', agent: agent(() => { throw new Error('a@b.example'); }) }], when);
  assert.deepEqual(r.rows, [{ tool: 'mailer', group: 'Fitness / Sports', area: null, n: { wrote: 3, fits: null } }]); assert.deepEqual(r.failed.map(f => f.tool), ['a', 'b', 'c']); assert.equal(r.failed[2].why, '[email]'); assert.throws(() => results(b, [], {}), /from and to/);
});
