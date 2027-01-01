// Which find fits the plan, what is wrong with a plan, and what a goal means for a week. Plain rules: no database and no clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fitsPlan, planWrong, workBack } from '../base/plan.mjs';

const DAY = 86_400_000, from = Date.parse('2027-01-04T00:00+05:30');
const line = (o) => ({ group: 'gym', city: 'Sample City', areas: ['Sample Nagar', 'Demo Road'], searches: 2, emails: 35, ...o });
const plan = (o) => ({ id: 1, brandId: 1, from, to: from + 7 * DAY, lowestScore: 60, lines: [line()], calls: 4, samples: 1, quotes: 2, ...o });
const find = (o) => ({ group: 'gym', city: 'Sample City', locality: 'Sample Nagar', searchedAreas: ['Other Area'], score: 60, ...o });

// ---------- fitsPlan ----------
test('a find fits when its kind, its score and the area it lies in are in the plan', () => {
  assert.equal(fitsPlan(find(), plan()), true); assert.equal(fitsPlan(find({ locality: '  demo   ROAD ', city: 'sample city' }), plan()), true, 'capitals and spaces don\'t matter');
  assert.equal(fitsPlan(find({ group: 'dentist' }), plan()), false); assert.equal(fitsPlan(find({ score: 59 }), plan()), false); assert.equal(fitsPlan(find({ city: 'Demo City' }), plan()), false, 'the same name in another city');
  assert.equal(fitsPlan(find({ locality: 'Other Area', searchedAreas: ['Sample Nagar'] }), plan()), false, 'found by the search, but it lies elsewhere');
});
test('the same letters written in two ways are the same area', () => { const [one, two] = ['Caf\u00e9 Nagar', 'Cafe\u0301 Nagar']; assert.equal(fitsPlan(find({ locality: two }), plan({ lines: [line({ areas: [one] })] })), true); assert.match(planWrong(plan({ lines: [line({ areas: [one, two] })] })) ?? 'nothing', /twice/); });
test('without an area from Google, all areas of its search must be in the plan', () => {
  for (const locality of [null, undefined, '', '  ']) { assert.equal(fitsPlan(find({ locality, searchedAreas: ['Sample Nagar', 'demo road'] }), plan()), true); assert.equal(fitsPlan(find({ locality, searchedAreas: ['Sample Nagar', 'Other Area'] }), plan()), false); for (const searchedAreas of [[], null, undefined, [''], ['Sample Nagar', null]]) assert.equal(fitsPlan(find({ locality, searchedAreas }), plan()), false); }
});
test('areas of two lines count together only for the same kind and city', () => {
  const both = find({ locality: null, searchedAreas: ['A', 'B'] }), two = (o) => plan({ lines: [line({ areas: ['A'] }), line({ areas: ['B'], ...o })] });
  assert.equal(fitsPlan(both, two()), true); assert.equal(fitsPlan(both, two({ group: 'dentist' })), false); assert.equal(fitsPlan(both, two({ city: 'Demo City' })), false);
});
test('when in doubt it does not fit', () => {
  for (const o of [{ score: null }, { score: undefined }, { score: NaN }, { score: '90' }, { group: null }, { group: '' }, { city: null }, { city: '' }]) assert.equal(fitsPlan(find(o), plan()), false, JSON.stringify(o));
  for (const p of [null, undefined, {}, plan({ lowestScore: null }), plan({ lowestScore: '0' }), plan({ lines: null }), plan({ lines: [] }), plan({ lines: [null] }), plan({ lines: [line({ areas: null })] }), plan({ lines: [line({ areas: [''] })] }), plan({ lines: [line({ group: undefined, city: undefined })] })]) { assert.equal(fitsPlan(find(), p), false); assert.equal(fitsPlan(find({ group: undefined, city: undefined, locality: '' }), p), false); }
  for (const f of [null, undefined, {}]) assert.equal(fitsPlan(f, plan()), false);
});

// ---------- planWrong ----------
test('a good plan has nothing wrong', () => { assert.equal(planWrong(plan()), null); assert.equal(planWrong(plan({ lines: [] })), null, 'a week of calls only'); assert.equal(planWrong(plan(), { groups: ['gym'], limits: { emails: 35, searches: 2, calls: 4, samples: 1, quotes: 2 } }), null); });
test('what is wrong is said in plain words', () => {
  const cases = [
    [null, /no plan/], [plan({ brandId: null }), /brand/], [plan({ from: null }), /first and its last day/], [plan({ to: from }), /after its first/], [plan({ to: from + 8 * DAY }), /one week/],
    [plan({ lowestScore: null }), /lowest score/], [plan({ lowestScore: 101 }), /0 to 100/], [plan({ lines: {} }), /list of kinds/],
    [plan({ lines: [line({ group: ' ' })] }), /Line 1: choose a kind/], [plan({ lines: [line(), line({ city: '' })] }), /Line 2: write the city/], [plan({ lines: [line({ areas: [] })] }), /at least one area/], [plan({ lines: [line({ areas: ['A', ' '] })] }), /empty area/],
    [plan({ lines: [line({ areas: ['A', 'a '] })] }), /"a" is in the plan twice for gym in Sample City/], [plan({ lines: [line(), line({ areas: ['sample nagar'] })] }), /twice/],
    [plan({ lines: [line({ emails: -1 })] }), /Line 1: emails must be a whole number/], [plan({ lines: [line({ searches: 1.5 })] }), /searches must be a whole number/], [plan({ calls: '4' }), /calls must be a whole number/], [plan({ quotes: undefined }), /quotes must/],
    [plan({ lines: [], calls: 0, samples: 0, quotes: 0 }), /nothing in it/], [plan({ lines: [line({ city: 'x'.repeat(81) })] }), /80 letters/],
  ];
  for (const [p, says] of cases) assert.match(planWrong(p) ?? 'nothing', says);
  assert.equal(planWrong(plan({ lines: [line(), line({ city: 'Demo City' }), line({ group: 'dentist' })] })), null, 'another city or kind is no double');
  assert.match(planWrong(plan(), { groups: ['dentist'] }), /doesn't know the kind "gym"/);
});
test('a plan never goes over a limit, all lines together', () => {
  const two = plan({ lines: [line({ emails: 30 }), line({ group: 'dentist', emails: 31 })] });
  assert.equal(planWrong(two, { limits: { emails: 61 } }), null); assert.equal(planWrong(two, { limits: { emails: 60 } }), 'The plan has 61 emails. The most is 60.'); assert.match(planWrong(two, { limits: { searches: 3 } }), /4 searches/); assert.match(planWrong(plan(), { limits: { calls: 0 } }), /4 calls. The most is 0/);
  assert.throws(() => planWrong(two, { limits: { email: 60 } }), /email/, 'a limit with a wrong name would protect nothing'); for (const x of [null, NaN, -1, '60']) assert.throws(() => planWrong(two, { limits: { emails: x } }), /limit/);
});

test('any value in any place gets a sentence, never a crash', () => {
  const odd = [null, false, true, '', 'x', -1, 1.5, 1e300, [], {}, { toString: 1, valueOf: 1 }, [null], [{ toString: 1, valueOf: 1 }]];
  for (const x of odd) { for (const k of Object.keys(plan())) { const r = planWrong(plan({ [k]: x })); assert.ok(r === null || typeof r === 'string'); fitsPlan(find(), plan({ [k]: x })); } for (const k of Object.keys(line())) { assert.equal(typeof planWrong(plan({ lines: [line({ [k]: x })] })), ['group', 'city'].includes(k) && x === 'x' ? 'object' : 'string', `${k} ${JSON.stringify(x)}`); } for (const k of Object.keys(find())) fitsPlan(find({ [k]: x }), plan()); }
  for (const x of odd.filter(x => x !== null)) assert.match(planWrong(plan({ brandId: x })) ?? 'nothing', /brand/); assert.match(planWrong(plan({ from: from + 1 })) ?? 'nothing', /midnight/); assert.match(planWrong(plan({ lines: [line({ areas: ['\u200b'] })] })) ?? 'nothing', /empty area/);
  for (const x of [5, {}, true]) assert.equal(fitsPlan(find({ locality: x, searchedAreas: ['Sample Nagar'] }), plan()), false, 'an area that can not be read is in doubt'); assert.equal(fitsPlan(find({ score: 101 }), plan()), false); assert.throws(() => planWrong(plan(), { limits: null }), /limits/);
});

// ---------- workBack ----------
const guesses = { quotes: { guess: 0.5 }, samples: { guess: 0.5 }, calls: { guess: 0.5 }, answers: { guess: 0.5 }, emails: { guess: 0.1 }, finds: { guess: 0.5 } };
const limits = { finds: 1000, emails: 120, calls: 30, samples: 10, quotes: 10 };
const ask = (o) => workBack({ goal: { clients: 2, have: 0 }, from, by: from + 77 * DAY, rates: guesses, limits, ...o }), ns = (r) => Object.fromEntries(Object.entries(r.week).map(([k, v]) => [k, v.n]));
test('a goal becomes the numbers of a week', () => {
  // 2 clients: 4 quotes, 8 samples, 16 calls, 32 answers in 11 weeks; 320 emails to 640 finds in the 8 weeks before the last 21 days
  const r = ask(); assert.equal(r.can, true); assert.deepEqual(ns(r), { quotes: 1, samples: 1, calls: 2, answers: 3, emails: 40, finds: 80 }); assert.match(r.says, /2 clients by 22 March 2027 can be reached/);
});
test('our own rate counts from 100 on. Before that it is the guess, and marked', () => {
  const r = ask({ rates: { ...guesses, emails: { got: 20, of: 100, guess: 0.1 }, finds: { got: 49, of: 99, guess: 0.5 } } });
  assert.deepEqual(r.rates.emails, { rate: 0.2, guess: false }); assert.deepEqual(r.rates.finds, { rate: 0.5, guess: true }); assert.equal(r.week.emails.n, 20);
  const ours = (got) => ({ got, of: 100 }), all = ask({ rates: { quotes: ours(50), samples: ours(50), calls: { guess: 0.5 }, answers: ours(50), emails: ours(10), finds: ours(50) } });
  assert.deepEqual(Object.entries(all.week).map(([k, v]) => [k, v.guess]), [['quotes', false], ['samples', false], ['calls', true], ['answers', true], ['emails', true], ['finds', true]], 'every number that rests on a guess is one'); assert.match(all.says, /guess/);
  assert.doesNotMatch(ask({ rates: Object.fromEntries(Object.keys(guesses).map(k => [k, ours(50)])) }).says, /guess/);
});
test('a rate nobody knows is asked for, never made up', () => {
  assert.equal(ask({ goal: { clients: 1, have: 2 }, rates: {} }).can, true, 'reached already'); assert.equal(ask({ open: { quotes: 4 }, rates: { quotes: { guess: 0.5 } } }).can, true, 'open quotes are enough'); assert.equal(ask({ goal: { clients: 2, have: 2 } }).week.quotes.guess, false); assert.equal(ask({ open: { quotes: 4 } }).week.quotes.guess, true);
  const r = ask({ rates: { ...guesses, samples: { got: 3, of: 9 }, finds: undefined } }); assert.equal(r.can, null); assert.deepEqual(r.missing, ['samples', 'finds']); assert.equal(r.week, null); assert.match(r.says, /how many of 100 samples.*how many of 100 finds/);
});
test('what we have and what is under way count', () => {
  const r = ask({ goal: { clients: 5, have: 3 } }); assert.deepEqual(r.week, ask().week);
  const open = ask({ open: { quotes: 2, answers: 4, finds: 100 } }); assert.deepEqual(ns(open), { quotes: 1, samples: 1, calls: 1, answers: 2, emails: 15, finds: 18 }); // 2 quotes to write, 4 samples, 8 calls, 16-4 answers, 120 emails, 240-100 finds
  const done = ask({ goal: { clients: 2, have: 2 }, by: from + DAY }); assert.equal(done.can, true); assert.ok(Object.values(ns(done)).every(n => n === 0)); assert.match(done.says, /reached/);
  const late = ask({ by: from + 7 * DAY, open: { quotes: 4 } }); assert.equal(late.can, true, 'open quotes can still do it in the last week');
});
test('a goal that can not be reached is called that, with a day and a number that can', () => {
  const r = ask({ goal: { clients: 20, have: 1 } }); assert.equal(r.can, false); assert.equal(r.week, null); assert.match(r.says, /20 clients by 22 March 2027 can't be reached/); assert.match(r.says, new RegExp(`${r.fewer} clients by 22 March 2027`)); assert.equal(r.stops, 'emails');
  const later = (by) => ask({ goal: { clients: 20, have: 1 }, by }), fewer = (clients) => ask({ goal: { clients, have: 1 } });
  assert.equal(later(r.later).can, true); assert.equal(later(r.later - DAY).can, false, 'the first day that works'); assert.equal(fewer(r.fewer).can, true); assert.equal(fewer(r.fewer + 1).can, false, 'the largest number that works');
});
test('the days of waiting are kept free of first emails', () => {
  const r = ask({ by: from + 21 * DAY }); assert.equal(r.can, false); assert.equal(r.fewer, null); assert.ok(r.later > from + 21 * DAY); assert.match(r.says, /21 days/);
  const free = workBack({ goal: { clients: 1, have: 0 }, from, by: from + 21 * DAY, rates: guesses }); assert.equal(free.can, false, 'also without any limit');
  assert.equal(ask({ by: from + 21 * DAY, waits: 0, goal: { clients: 1, have: 0 } }).can, true);
});
test('no week is ever above a limit, and both offers hold, for many goals', () => {
  let yes = 0, no = 0;
  for (const clients of [1, 3, 7, 40]) for (const days of [1, 10, 22, 30, 45, 90, 200]) for (const k of [0.1, 0.5, 1, 3]) for (const emails of [0.03, 0.2]) {
    const own = Object.fromEntries(Object.entries(limits).map(([s, n]) => [s, n * k])), q = { from, rates: { ...guesses, emails: { guess: emails } }, limits: own }, by = from + days * DAY, r = workBack({ ...q, goal: { clients, have: 0 }, by });
    if (r.can) { yes++; for (const s of Object.keys(own)) assert.ok(r.week[s].n <= own[s], `${s} ${r.week[s].n} of ${own[s]}`); continue; } no++;
    if (r.later) assert.equal(workBack({ ...q, goal: { clients, have: 0 }, by: r.later }).can, true); if (r.fewer) { assert.ok(r.fewer < clients); assert.equal(workBack({ ...q, goal: { clients: r.fewer, have: 0 }, by }).can, true); }
  } assert.ok(yes > 20 && no > 20);
});
test('a limit of nothing, or a rate of nothing, has no later day', () => {
  for (const o of [{ limits: { ...limits, emails: 0 } }, { rates: { ...guesses, quotes: { got: 0, of: 100, guess: 0.5 } } }]) { const r = ask(o); assert.equal(r.can, false); assert.equal(r.later, null); assert.equal(r.fewer, null); assert.match(r.says, /can't be reached/); assert.doesNotMatch(r.says, /NaN|Infinity|null|undefined/); }
  assert.equal(ask({ goal: { clients: 9000, have: 0 } }).later, null, 'not in the next two years');
});
test('a goal far too large is answered at once', () => { const at = performance.now(), r = ask({ goal: { clients: 9_000_000_000, have: 0 } }); assert.equal(r.can, false); assert.equal(r.fewer, 6); assert.ok(performance.now() - at < 500); });
test('a goal can also be answers or calls held', () => {
  const r = ask({ goal: { calls: 16, have: 0 }, rates: { answers: { guess: 0.5 }, emails: { guess: 0.1 }, finds: { guess: 0.5 } } }); assert.deepEqual(ns(r), { calls: 2, answers: 3, emails: 40, finds: 80 }); assert.match(r.says, /16 calls/); assert.equal(r.week.calls.guess, false, 'the goal itself is no guess');
  const much = ask({ goal: { calls: 100, have: 0 }, by: from + 14 * DAY, rates: {}, open: {}, limits: { calls: 30 } }); assert.equal(much.can, null); const over = ask({ goal: { calls: 100, have: 0 }, by: from + 14 * DAY, rates: { ...guesses, answers: { guess: 1 } }, open: { answers: 100 } }); assert.equal(over.can, false, 'also the goal has a limit'); assert.equal(over.stops, 'calls'); assert.equal(over.fewer, 60); assert.match(over.says, /50 calls a week, and the most is 30/);
  assert.deepEqual(Object.keys(ask({ goal: { answers: 32, have: 0 } }).week), ['answers', 'emails', 'finds']); assert.match(ask({ goal: { clients: 1, have: 0 } }).says, /1 client by/);
});
test('what can not be read is refused', () => {
  const bad = [{ goal: null }, { goal: { clients: 0, have: 0 } }, { goal: { clients: 1.5, have: 0 } }, { goal: { clients: 2, have: -1 } }, { goal: { clients: 2 } }, { goal: { clients: 2, calls: 3, have: 0 } }, { by: from }, { by: NaN }, { from: null }, { waits: -1 },
    { rates: null }, { rates: { ...guesses, emails: { guess: 30 } } }, { rates: { ...guesses, emails: { guess: 0 } } }, { rates: { ...guesses, emails: { got: 101, of: 100 } } }, { rates: { ...guesses, emails: { got: 1 } } }, { limits: null }, { limits: { calls: 0.5 } }, { open: null }, { by: 1e17 }, { from: 1e17, by: 1e17 + DAY }, { rates: { ...guesses, emails: 5 } }, { limits: { email: 5 } }, { limits: { emails: -1 } }, { limits: { emails: null } }, { open: { quote: 1 } }, { open: { quotes: -1 } }];
  for (const o of bad) { const r = ask(o); assert.equal(typeof r.error, 'string', JSON.stringify(o)); assert.equal(r.week, undefined); }
});
