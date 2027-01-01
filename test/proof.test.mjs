// What is a fact and what may be luck. Plain maths: no database and no clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compare, luck, rehearsal, testDays, testSize } from '../base/proof.mjs';

const side = (answered, of) => ({ answered, of }), near = (x, y, off = 1e-9) => assert.ok(Math.abs(x - y) <= off, `${x} is not ${y}`);
// The same test in whole numbers of any length, so without any rounding
const choose = (n, k) => { let r = 1n; for (let i = 1; i <= k; i++) r = r * BigInt(n - k + i) / BigInt(i); return r; };
function exact(a, b) {
  const all = a.answered + b.answered, ways = (x) => choose(a.of, x) * choose(b.of, all - x), mine = ways(a.answered); let rare = 0n, sum = 0n;
  for (let x = Math.max(0, all - b.of); x <= Math.min(all, a.of); x++) { const w = ways(x); sum += w; if (w <= mine) rare += w; }
  return Number(rare * 10n ** 18n / sum) / 1e18;
}

test('the numbers of the design, and two from textbooks', () => {
  near(luck(side(7, 100), side(2, 100)), 0.1697, 5e-5); near(luck(side(21, 300), side(6, 300)), 0.0049, 5e-5);
  near(luck(side(3, 4), side(1, 4)), 34 / 70); near(luck(side(1, 10), side(11, 14)), 0.002759, 1e-6);
});
test('it is the same as counting in whole numbers, for every small pair', () => {
  for (const [n, m] of [[1, 1], [5, 9], [12, 12], [20, 3]]) for (let x = 0; x <= n; x++) for (let y = 0; y <= m; y++) near(luck(side(x, n), side(y, m)), exact(side(x, n), side(y, m)));
});
test('thousands on each side: still right, and quick', () => {
  for (const [a, b] of [[side(210, 3000), side(165, 3000)], [side(90, 4000), side(130, 2500)], [side(2990, 3000), side(2975, 3000)]]) near(luck(a, b), exact(a, b));
  const at = performance.now(), far = luck(side(50_000, 100_000), side(10, 100_000)); assert.ok(far >= 0 && far < 1e-100); assert.ok(performance.now() - at < 500);
});
test('the order of the sides, and counting those who did not answer, change nothing', () => {
  const p = luck(side(7, 100), side(2, 130)); near(luck(side(2, 130), side(7, 100)), p); near(luck(side(93, 100), side(128, 130)), p);
});
test('nothing to compare is all luck', () => { for (const [a, b] of [[side(0, 0), side(0, 0)], [side(0, 500), side(0, 500)], [side(5, 5), side(0, 0)], [side(9, 9), side(9, 9)]]) assert.equal(luck(a, b), 1); });
test('numbers that can not be are refused, and never become a fact', () => {
  for (const bad of [side(3, 2), side(-1, 5), side(1.5, 5), side('3', 5), side(NaN, 5), side(1, Infinity), {}, null]) for (const f of [luck, compare]) { assert.throws(() => f(bad, side(1, 5)), /count/); assert.throws(() => f(side(1, 5), bad), /count/); }
});

test('a fact needs to be rarely luck, and 100 on each side', () => {
  const yes = compare(side(21, 300), side(6, 300)); assert.equal(yes.fact, true); assert.equal(yes.better, 'first'); assert.equal(yes.more, null); assert.match(yes.says, /first side gets more answers/);
  assert.equal(compare(side(6, 300), side(21, 300)).better, 'second');
  const no = compare(side(7, 100), side(2, 100)); assert.equal(no.fact, false); assert.equal(no.better, null); assert.match(no.says, /^Too early to know\. About \d+ more are needed on each side\.$/);
  const few = compare(side(40, 99), side(0, 500)); assert.ok(few.luck < 0.001); assert.equal(few.fact, false); assert.deepEqual(few.more, { first: 1, second: 0 }); assert.match(few.says, /About 1 more is needed on the first side\.$/); assert.equal(compare(side(40, 100), side(0, 500)).fact, true);
});
test('a page that looks all the time needs 1 in 100, and a test that looks once 5 in 100', () => {
  const a = side(14, 200), b = side(4, 200), p = luck(a, b); assert.ok(p > 0.01 && p < 0.05);
  for (const r of [compare(a, b), compare(a, b, {}), compare(a, b, { once: undefined })]) { assert.equal(r.fact, false, 'whoever forgets to say it gets the stricter one'); assert.ok(r.more.first > 0); } assert.equal(compare(a, b, { once: true }).fact, true);
  assert.equal(compare(side(7, 100), side(2, 100), { once: true }).fact, false); assert.ok(compare(side(7, 100), side(2, 100), { once: true }).more.first < compare(side(7, 100), side(2, 100)).more.first);
});
test('looking again and again rarely makes luck a fact', () => {
  let seed = 7, wrong = 0; const RUNS = 1000, odds = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; }; // always the same numbers, so this test never changes its mind
  for (let r = 0; r < RUNS; r++) { let x = 0, y = 0; for (let n = 1; n <= 1000; n++) { x += odds() < 0.05; y += odds() < 0.05; if (n >= 100 && n % 20 === 0 && luck(side(x, n), side(y, n)) < 0.05 && compare(side(x, n), side(y, n)).fact) { wrong++; break; } } }
  assert.ok(wrong < RUNS * 0.05, `${wrong} of ${RUNS}`);
});
test('with that many more at the same rates it is a fact', () => {
  for (const [a, b] of [[side(7, 100), side(2, 100)], [side(3, 40), side(1, 60)], [side(30, 900), side(1, 100)], [side(2, 150), side(20, 700)], [side(5, 10), side(0, 10)]]) {
    const r = compare(a, b); assert.equal(r.fact, false); assert.ok(r.more.first + r.more.second > 0);
    const grow = (s, n) => side(Math.round(s.answered * (s.of + n) / s.of), s.of + n); assert.equal(compare(grow(a, r.more.first), grow(b, r.more.second)).fact, true, JSON.stringify([a, b, r]));
  }
  const { more } = compare(side(7, 100), side(2, 100)); assert.ok(more.first <= 200, `the design says 300 each would do, and not ${more.first + 100}`); assert.equal(more.first, more.second);
});
test('two that look the same give no number', () => {
  for (const [a, b] of [[side(5, 100), side(5, 100)], [side(0, 200), side(0, 200)], [side(0, 0), side(3, 100)], [side(501, 10_000), side(500, 10_000)]]) { const r = compare(a, b); assert.equal(r.fact, false); assert.equal(r.more, null); assert.match(r.says, /^Too early to know\./); }
  assert.match(compare(side(0, 5), side(0, 5)).says, /100 on each side/); assert.match(compare(side(5, 100), side(5, 100)).says, /about the same/); assert.match(compare(side(0, 0), side(3, 100)).says, /100 on each side/);
});

// The real chance that a test of this size notices it: every result both sides can have, weighed by how likely it is
function notices(n, p, q) {
  const odds = (rate) => { const out = [(1 - rate) ** n]; for (let k = 0; k < n; k++) out.push(out[k] * (n - k) / (k + 1) * rate / (1 - rate)); return out; }, A = odds(p), B = odds(q); let sum = 0;
  A.forEach((x, i) => { if (x > 1e-9) B.forEach((y, j) => { if (y > 1e-9 && luck(side(i, n), side(j, n)) < 0.05) sum += x * y; }); }); return sum;
}
test('a fair test is large enough to notice twice as many answers, and not much larger', () => {
  for (const rate of [0.02, 0.04, 0.1, 0.2]) { const n = testSize(rate), seen = notices(n, rate, rate * 2); assert.ok(seen > 0.795 && (seen < 0.83 || n === 100), `${rate}: ${n} notice it ${seen}`); }
  assert.equal(testSize(0.4), 100, 'never fewer than a fact needs'); assert.ok(testSize(0.01) > testSize(0.02));
});
test('no size without a rate that can double', () => { for (const x of [0, -0.1, 0.51, 1, NaN, null, undefined, '0.1']) assert.equal(testSize(x), null); });
test('the days of a test: writing to both sides, then 21 days of waiting', () => {
  assert.deepEqual(testDays(600, 20), { writing: 60, waiting: 21, days: 81 }); assert.equal(testDays(100, 7).writing, 29); assert.equal(testDays(100, 1000).days, 22); assert.equal(testDays(100, 0.5).writing, 400);
  for (const x of [0, -1, NaN, null, undefined]) { assert.equal(testDays(600, x), null); assert.equal(testDays(x, 20), null); }
});

const picks = (o) => Object.entries(o).flatMap(([k, n]) => Array(n).fill(k));
test('a rehearsal stops as soon as it is decided', () => {
  assert.deepEqual(rehearsal([]), { decided: false, better: false, liked: 0, left: 20, says: null });
  assert.equal(rehearsal(picks({ new: 14 })).decided, false); const won = rehearsal(picks({ new: 15 })); assert.equal(won.decided, true); assert.equal(won.better, true); assert.match(won.says, /new one is better/);
  assert.equal(rehearsal(picks({ old: 5 })).decided, false, 'the next 15 could all be for the new one'); const lost = rehearsal(picks({ old: 3, same: 3 })); assert.equal(lost.decided, true); assert.equal(lost.better, false); assert.match(lost.says, /No clear difference/);
  assert.equal(rehearsal(picks({ old: 5, new: 14 })).decided, false); assert.equal(rehearsal(picks({ old: 5, new: 15 })).better, true); assert.equal(rehearsal(picks({ same: 6, new: 14 })).better, false);
});
test('what was picked after it was decided changes nothing, and an unknown pick is refused', () => {
  assert.equal(rehearsal(picks({ old: 6, new: 30 })).better, false); assert.equal(rehearsal(picks({ new: 15, old: 10 })).better, true); assert.throws(() => rehearsal(['left']), /pick/);
});
