// The Manager's plain rules: what a goal needs, what counts as off, and the words made from numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AGENTS, before, behindOn, dayKey, dayOf, daysLeft, eveningLines, goalWords, goalWrong, isOver, leftWords, lookDue, offOf, planChanges, planLines, WRITERS } from '../tools/manager/rules.mjs';
import { kindsOf } from '../tools/manager/numbers.mjs';

const DAY = 86_400_000, at = (s) => Date.parse(`${s}+05:30`), NOW = at('2027-01-14T12:00'), d0 = at('2027-01-11T00:00');
const goal = (o) => ({ what: 'clients', n: 5, from: at('2027-01-01T00:00'), by: at('2027-01-31T00:00'), guesses: {}, ...o });
const PLAN = { brandId: 1, from: d0, to: d0 + 7 * DAY, lowestScore: 60, lines: [{ group: 'Dental / Ortho', city: 'Sample City', areas: ['Sample Nagar'], searches: 3, emails: 45 }], calls: 8, samples: 1, quotes: 2 };

test('a goal: what is wrong with one, and the box it is about', () => {
  const ok = { now: NOW, since: at('2026-12-28T15:00') }, box = (o, k = ok) => goalWrong(goal(o), k)?.box ?? null;
  assert.equal(box({}), null); assert.equal(box({ guesses: { quotes: 0.5, finds: 1 } }), null);
  for (const [o, where] of [[{ what: 'money' }, 'what'], [{ what: 'constructor' }, 'what'], [{ n: 0 }, 'n'], [{ n: 2.5 }, 'n'], [{ n: '5' }, 'n'], [{ by: dayOf('2027-01-14') }, 'by'], [{ by: NOW + DAY }, 'by'], [{ by: null }, 'by'], [{ by: dayOf('2029-06-01') }, 'by'], [{ from: dayOf('2027-01-15') }, 'from'], [{ from: dayOf('2026-12-27') }, 'from'], [{ guesses: { quotes: 2 } }, 'guess-quotes'], [{ guesses: { quotes: 0 } }, 'guess-quotes'], [{ guesses: { clients: 0.5 } }, 'what'], [{ guesses: [] }, 'what']]) assert.equal(box(o), where, JSON.stringify(o));
  assert.equal(box({ from: dayOf('2026-12-28') }), null, 'the day counting began counts'); assert.equal(box({}, { now: NOW, since: null }), 'from'); assert.equal(box({ from: dayOf('2027-01-14') }, { now: NOW, since: null }), null);
  assert.match(goalWrong(goal({ from: dayOf('2026-12-01') }), ok).error, /began on 28 December 2026/); assert.ok(goalWrong(undefined, ok).error); assert.deepEqual(before('calls'), ['answers', 'emails', 'finds']);
});
test('days are India days, and the last day still counts', () => {
  assert.equal(dayOf('2027-02-30'), NaN); assert.equal(dayOf('x'), NaN); assert.equal(dayOf(undefined), NaN); assert.equal(dayKey(dayOf('2027-01-31')), '2027-01-31');
  const g = goal(); assert.equal(daysLeft(g, NOW), 17); assert.equal(leftWords(g, g.by + DAY - 1), 'Today is the last day'); assert.equal(isOver(g, g.by + DAY - 1), false); assert.equal(isOver(g, g.by + DAY), true); assert.equal(leftWords(g, g.by - 1), '1 day left');
  assert.equal(goalWords(g, 3), '3 of 5 new clients by 31 January'); assert.equal(goalWords(goal({ n: 1, what: 'calls' }), null), '1 call by 31 January');
});
test('three looks a day, also over midnight', () => {
  assert.deepEqual(lookDue(NOW), { last: at('2027-01-14T09:00'), next: at('2027-01-14T13:00') }); assert.deepEqual(lookDue(at('2027-01-14T08:59')), { last: at('2027-01-13T17:00'), next: at('2027-01-14T09:00') }); assert.deepEqual(lookDue(at('2027-01-14T17:00')), { last: at('2027-01-14T17:00'), next: at('2027-01-15T09:00') });
});
test('behind is clearly behind, and never one call less', () => {
  const off = (done, now = d0 + 4 * DAY, more = {}) => offOf({ plan: PLAN, done: { calls: 9, samples: 9, quotes: 9, ...done }, back: null, kinds: [], now, ...more }).map(o => o.id);
  assert.deepEqual(off({ calls: 5 }), []); assert.deepEqual(off({ calls: 4 }), [], '5 should be done: one less'); assert.deepEqual(off({ calls: 3 }), ['calls']);
  for (const t of ['2027-01-11T00:00', '2027-01-11T09:30', '2027-01-11T23:59']) assert.deepEqual(off({ calls: 0 }, at(t)), [], `the first day, ${t}`); assert.deepEqual(off({ calls: 0 }, at('2027-01-13T00:00')), ['calls']);
  const sunday = at('2027-01-17T00:00'), late = (now, days) => offOf({ plan: { ...PLAN, from: sunday, to: sunday + 7 * DAY, calls: 60 }, done: { calls: 0, samples: 9, quotes: 9 }, back: null, kinds: [], now: at(now), days }).map(o => o.text); assert.deepEqual(late('2027-01-18T09:00'), [], 'Sunday is no calling day'); assert.match(late('2027-01-19T09:00')[0], /10 should be by now/); assert.deepEqual(late('2027-01-19T09:00', [2, 3]), [], 'the calling days are the owner\'s own'); assert.deepEqual(late('2027-01-30T09:00', []), []); assert.deepEqual(off({ calls: 6 }, d0 + 9 * DAY), [], '6 of 8 is three quarters'); assert.deepEqual(off({ samples: 0 }, d0 + 6.9 * DAY), [], 'one sample less');
  assert.match(offOf({ plan: PLAN, done: { calls: 1, samples: 1, quotes: 1 }, back: { can: false, says: 'No way.' }, kinds: [], now: d0 + 4 * DAY }).map(o => o.text).join(), /^No way\.,Behind on calls: 1 of the 8 in this plan are done, and 5 should be by now\.$/);
  assert.deepEqual(offOf({ plan: null, done: null, back: { can: null, says: 'x' }, kinds: [], now: NOW }), [], 'not known is not off'); assert.deepEqual(behindOn([{ id: 'goal' }, { id: 'quotes' }, { id: 'calls' }]), ['calls', 'quotes']);
});
test('a kind counts only when it is a fact, against all others together', () => {
  const row = (group, wrote, answered) => ({ tool: 'mailer', group, area: null, n: { wrote, answered } }), says = (rows, lines = PLAN.lines) => offOf({ plan: { ...PLAN, lines }, done: { calls: 9, samples: 9, quotes: 9 }, back: null, kinds: kindsOf(rows), now: NOW });
  const early = kindsOf([row('Fitness / Sports', 100, 7), row('Dental / Ortho', 100, 2)]); assert.deepEqual(early.map(k => k.fact), [false, false]); assert.ok(early[0].more.first > 0); assert.deepEqual(says([row('Fitness / Sports', 100, 7), row('Dental / Ortho', 100, 2)]), []);
  const rows = [row('Fitness / Sports', 200, 14), row('Fitness / Sports', 100, 7), row('Dental / Ortho', 300, 6)], sure = kindsOf(rows); assert.deepEqual(sure.map(k => [k.group, k.of, k.answered, k.fact, k.better]), [['Dental / Ortho', 300, 6, true, false], ['Fitness / Sports', 300, 21, true, true]]);
  assert.match(says(rows).map(o => o.text).join(' | '), /^Dental \/ Ortho: 6 of 300 answered, and 21 of 300 of all others\. The plan writes 45 emails to them\. \| Fitness.*writes to none of them\.$/); assert.deepEqual(says(rows, [{ ...PLAN.lines[0], group: 'Fitness / Sports' }]), [], 'the plan does it already'); assert.doesNotMatch(says([row('Other / Unclear', 300, 30), row('Dental / Ortho', 300, 6)]).map(o => o.text).join(), /Other/, 'an unclear kind is never in a plan'); assert.deepEqual(offOf({ plan: PLAN, done: { calls: 0, samples: 0, quotes: 0 }, back: null, kinds: kindsOf(rows), now: NOW, reached: true }), [], 'a goal that is reached');
  assert.deepEqual(kindsOf([{ tool: 'leader', group: 'Gym', area: null, n: { found: 3 } }, row(null, 5, 1), row('Gym', 0, 0)]), []); assert.deepEqual(kindsOf([row('Gym', 3, 5)]), [], 'more answers than emails is a fault');
});
test('the evening: at most two lines, and nothing without a goal or a proposal', () => {
  const say = (o) => eveningLines({ goal: goal(), have: 3, off: [], proposals: 0, now: NOW, ...o }); assert.deepEqual(say(), ['Goal: 3 of 5 new clients, 17 days left.']); assert.deepEqual(say({ off: [{ id: 'calls' }, { id: 'quotes' }], proposals: 2 }), ['Goal: 3 of 5 new clients, 17 days left. Behind on calls and quotes.', '2 proposals wait.']);
  assert.match(say({ off: [{ id: 'goal' }] })[0], /can't be reached like this\.$/); assert.match(say({ off: [{ id: 'goal', guess: true }] })[0], /like this \(a guess\)\.$/); assert.match(say({ have: 5, off: [] })[0], /It is reached\.$/); assert.deepEqual(say({ goal: null, proposals: 1 }), ['1 proposal waits.']); assert.deepEqual(say({ goal: null }), []); assert.match(say({ now: at('2027-02-02T10:00'), off: [{ id: 'goal' }] })[0], /its day is over\.$/);
});
test('a plan in words, and what another one would change', () => {
  assert.deepEqual(planLines(PLAN), [['leader', '3 searches for Dental / Ortho in Sample Nagar (Sample City)'], ['mailer', '45 first emails to Dental / Ortho in Sample Nagar (Sample City)'], ['caller', '8 calls for you', 'calls'], ['maker', '1 sample', 'samples'], ['quoter', '2 quotes', 'quotes']]);
  assert.deepEqual(planChanges(PLAN, PLAN), []); const gym = { group: 'Fitness / Sports', city: 'Sample City', areas: ['Sample Nagar'], searches: 2, emails: 35 };
  assert.deepEqual(planChanges(PLAN, { ...PLAN, calls: 9, lines: [gym] }), [{ what: 'Dental / Ortho in Sample City', was: '3 searches, 45 first emails, Sample Nagar', is: null }, { what: 'Fitness / Sports in Sample City', was: null, is: '2 searches, 35 first emails, Sample Nagar' }, { what: 'Calls', was: '8', is: '9' }]); assert.equal(planChanges(null, PLAN).every(c => c.was === null), true);
});
test('every agent has its words, and nobody may earn a price, a quote or a call', () => { for (const a of WRITERS) assert.ok(AGENTS[a]); for (const [id, a] of Object.entries(AGENTS)) assert.ok(a.own.length && a.never.length, id); assert.match(AGENTS.caller.never.join(), /Phones/); assert.match(AGENTS.quoter.never.join(), /price/); });
