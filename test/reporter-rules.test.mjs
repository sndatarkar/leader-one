// Reporter's days, words and warnings. Plain functions, so nothing starts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cell, claims, firstOf, judge, LANGUAGES, latestDue, longDay, monthKey, monthly, newestOf, nextDue, NUMBERS, sayNumber, weekStart, WORDS } from '../tools/reporter/rules.mjs';

const at = (s) => Date.parse(`${s}+05:30`), DAY = 86_400_000, say = (x) => new Date(x + 5.5 * 3_600_000).toISOString().slice(0, 16);

test('a report is due on the same day each month, and the 31st becomes the last day of a shorter one', () => {
  const since = at('2027-01-31T16:20'); assert.deepEqual([1, 2, 3, 12].map(n => say(monthly(since, n))), ['2027-02-28T10:00', '2027-03-31T10:00', '2027-04-30T10:00', '2028-01-31T10:00']);
  assert.equal(say(monthly(at('2028-01-30T09:00'), 1)), '2028-02-29T10:00'); assert.equal(say(monthly(at('2026-12-15T23:50'), 1, 18)), '2027-01-15T18:00');
});
test('nothing is due in the first month, and after months with the PC off it is one, the newest', () => {
  const since = at('2026-12-01T12:00'); assert.equal(latestDue(since, at('2027-01-01T09:59'), 10), null); assert.equal(say(latestDue(since, at('2027-01-01T10:00'), 10)), '2027-01-01T10:00'); assert.equal(say(latestDue(since, at('2027-05-20T08:00'), 10)), '2027-05-01T10:00');
  assert.equal(say(nextDue(since, at('2027-01-01T10:00'), 10)), '2027-02-01T10:00'); assert.equal(say(nextDue(since, since, 10)), '2027-01-01T10:00'); assert.equal(monthKey(at('2027-01-01T00:10')), '2027-01');
});
test('a week starts on Monday in India', () => { for (const d of ['2026-12-28T00:00', '2026-12-30T12:00', '2027-01-03T23:59']) assert.equal(say(weekStart(at(d))), '2026-12-28T00:00', d); });

test('the first number is the one of the first day, not an old one, or the first look after it', () => {
  const since = at('2026-12-01T12:00'), x = (days, value, what = 'rating') => ({ what, value, at: since + days * DAY });
  assert.equal(firstOf([x(-40, 4), x(-3, 4.3), x(20, 4.5)], 'rating', since).value, 4.3); assert.equal(firstOf([x(-40, 4), x(2, 4.4), x(20, 4.5)], 'rating', since).value, 4.4); assert.equal(firstOf([x(-40, 4)], 'rating', since), null); assert.equal(newestOf([x(5, 4.1), x(2, 4.4)], 'rating').value, 4.1);
  assert.equal(firstOf([x(-1, 'https://sample.example', 'website')], 'website', since), null, 'the address says nothing about how it does'); assert.equal(firstOf([x(-1, 'none on Google', 'website')], 'website', since).value, 'none on Google');
});
test('what was not checked says so, with the last number known and its day', () => {
  const now = at('2027-01-01T10:00'), c = cell('en', 'rating', { value: null, at: now, known: { value: 4.3, at: at('2026-12-01T10:00') } });
  assert.deepEqual([c.text, c.known, c.missing], ['Not checked on 1 January 2027', 'Last known: 4.3, on 1 December 2026', true]); assert.equal(cell('en', 'rating', { value: null, at: now, known: null }).known, null); assert.equal(cell('en', 'reviews', null).text, 'Not known'); assert.deepEqual(cell('en', 'reviews', { value: 0, at: now }), { text: '0', day: '1 January 2027' });
});
test('every language has every word, and its own numbers and months', () => {
  for (const l of LANGUAGES) { assert.deepEqual(Object.keys(WORDS[l]).sort(), Object.keys(WORDS.en).sort(), l); for (const k of NUMBERS) assert.ok(WORDS[l][k]); assert.match(longDay(at('2027-01-01T10:00'), l), /^1 .+ 2027$/, l); }
  const site = 'Opens in 1.2 seconds, address not safe, doesn\'t work well on a phone'; assert.match(sayNumber('en', 'website', site), /^Opens in 1\.2 seconds\. Address not safe\. Doesn't work well on a phone\.$/); for (const l of ['hi', 'mr']) { assert.match(sayNumber(l, 'website', site), /1\.2/); assert.doesNotMatch(sayNumber(l, 'website', site), /[a-z]{3}/i); assert.notEqual(sayNumber(l, 'website', site), sayNumber(l, 'website', site.replace('not safe', 'safe').replace('address safe', 'safe address'))); }
});
test('words that claim a cause are noticed in every language, and plain ones are not', () => {
  assert.deepEqual(claims('More calls because of our work', 'Growth is guaranteed'), ['because of', 'guaranteed']); assert.ok(claims('हमारी मेहनत की वजह से').length); assert.ok(claims('आमच्यामुळे वाढ झाली').length); assert.deepEqual(claims('Added the new timings. Answered 4 reviews.', 'आम्ही नवीन वेळा लिहिल्या.', null), []);
});
test('no percentage for a handful', () => { assert.equal(judge(9, 49), 'Too early to judge'); assert.equal(judge(30, 80), '50% more than usual'); assert.equal(judge(10, 80), '50% fewer than usual'); assert.equal(judge(20, 80), 'As usual'); });
