// What is a fact and what may be luck. Code counts and compares, and Claude may only repeat it.
// Plain maths: no database, no clock. A side is { answered, of }: businesses that answered, of those that got a first email.
export const CHANCE = 0.01, ONCE = 0.05, EACH = 100, WAIT = 21, REHEARSAL = { of: 20, needed: 15 }; // CHANCE: how rare luck must be when someone may look at any time. ONCE: for a fair test, which looks once. EACH: businesses on each side. WAIT: days until no answer counts as none
const FAR = 20_000; // so many on each side is further than we will ever get

const whole = (n) => Number.isSafeInteger(n) && n >= 0;
function check(...sides) { for (const s of sides) if (!whole(s?.answered) || !whole(s?.of) || s.answered > s.of) throw new Error('a side needs its count: { answered, of }, in whole numbers'); }

// How often luck alone gives a difference at least this rare: Fisher's exact test, two-sided.
// It starts at the likeliest split and steps outwards, so nothing gets too large, however many there are
export function luck(a, b) {
  check(a, b); const all = a.answered + b.answered, n = a.of, m = b.of, low = Math.max(0, all - m), high = Math.min(all, n), top = Math.min(high, Math.max(low, Math.floor((n + 1) * (all + 1) / (n + m + 2))));
  const odds = new Float64Array(high - low + 1); odds[top - low] = 1;
  for (let x = top; x < high; x++) odds[x + 1 - low] = odds[x - low] * ((n - x) * (all - x)) / ((x + 1) * (m - all + x + 1));
  for (let x = top; x > low; x--) odds[x - 1 - low] = odds[x - low] * (x * (m - all + x)) / ((n - x + 1) * (all - x + 1));
  const mine = odds[a.answered - low] * (1 + 1e-9); let sum = 0, rare = 0; // two equally rare splits may differ in the last digit
  for (const o of odds) { sum += o; if (o <= mine) rare += o; }
  return rare / sum;
}
const isFact = (a, b, chance) => a.of >= EACH && b.of >= EACH && luck(a, b) < chance;

// About how many more each side needs, if both go on as they did. The smaller side catches up first. Rounded against the
// difference. Luck goes on, so it is often a little more. Null: too alike to say
function needed(a, b, chance) {
  if (!a.of || !b.of || a.answered * b.of === b.answered * a.of) return null;
  const firstHigher = a.answered * b.of > b.answered * a.of, grow = (s, n, higher) => (n <= s.of ? s : { of: n, answered: (higher ? Math.floor : Math.ceil)(s.answered * n / s.of) });
  for (let n = Math.max(EACH, Math.min(a.of, b.of)); n <= FAR; n = Math.ceil(Math.max(n + 1, n * 1.01) / 10) * 10) { const x = grow(a, n, firstHigher), y = grow(b, n, !firstHigher); if (isFact(x, y, chance)) return { first: x.of - a.of, second: y.of - b.of }; }
  return null;
}
const moreWords = ({ first, second }) => { const are = (n) => `${n} more ${n === 1 ? 'is' : 'are'} needed`; return first === second ? `About ${are(first)} on each side.` : !second ? `About ${are(first)} on the first side.` : !first ? `About ${are(second)} on the second side.` : `About ${are(first)} on the first side, and ${second} on the second.`; };

// Is the difference between two groups a fact? better: 'first', 'second' or null. more: { first, second } or null
// Looking again and again finds luck sooner or later, so a page needs 1 in 100: two equal sides then give a false fact about 4 times in 100,
// however often it looks up to 1,000 on each side. That is for one pair: compare a kind with all others together, not with each of them.
// once: true is only for a fair test at its end, whose size was fixed before it began
export function compare(a, b, { once = false } = {}) {
  const p = luck(a, b), chance = once === true ? ONCE : CHANCE;
  if (isFact(a, b, chance)) { const better = a.answered * b.of > b.answered * a.of ? 'first' : 'second'; return { fact: true, better, luck: p, more: null, says: `The ${better} side gets more answers. That is rarely luck.` }; }
  const more = needed(a, b, chance);
  return { fact: false, better: null, luck: p, more, says: `Too early to know. ${more ? moreWords(more) : a.of >= EACH && b.of >= EACH ? 'So far both sides are about the same.' : `At least ${EACH} on each side are needed.`}` };
}

// Businesses on each side of a fair test, so that it notices 80 of 100 times when one side gets twice as many answers.
// rate: the share that answers today. The usual formula for two shares, with the correction that fits the exact test. Null: a rate that can't double
export function testSize(rate) {
  if (!Number.isFinite(rate) || rate <= 0 || rate > 0.5) return null;
  const twice = rate * 2, middle = rate * 1.5, n = (1.959964 * Math.sqrt(2 * middle * (1 - middle)) + 0.841621 * Math.sqrt(rate * (1 - rate) + twice * (1 - twice))) ** 2 / rate ** 2;
  return Math.max(EACH, Math.ceil(n / 4 * (1 + Math.sqrt(1 + 4 / (n * rate))) ** 2));
}
// size: on each side. perDay: new businesses a day for both sides together, counted over all days and not only sending days
export function testDays(size, perDay) { if (!(size > 0) || !(perDay > 0)) return null; const writing = Math.ceil(2 * size / perDay); return { writing, waiting: WAIT, days: writing + WAIT }; }

// After each pick: is it decided? picks: 'new', 'old' or 'same', in their order
export function rehearsal(picks) {
  const { of, needed: enough } = REHEARSAL; let liked = 0, left = of;
  for (const p of picks) { if (!['new', 'old', 'same'].includes(p)) throw new Error('a pick is new, old or same'); if (liked >= enough || liked + left < enough) break; left--; if (p === 'new') liked++; }
  const better = liked >= enough, decided = better || liked + left < enough;
  return { decided, better, liked, left, says: !decided ? null : better ? 'The new one is better.' : 'No clear difference. The old one stays.' };
}
