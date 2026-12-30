// Quoter's plain rules: money in whole paise, days in India, GST numbers, and the standard words.
import test from 'node:test';
import assert from 'node:assert/strict';
import { paiseOf } from '../base/ui/parts.mjs';
import { amounts, ASK, asText, dayStart, fillIn, gstWrong, money, nextAsk, otherDay, PRICE, QUOTE, ranOut, stateNamed, totalWrong } from '../tools/quoter/rules.mjs';

const at = (s) => Date.parse(`${s}+05:30`), DAY = 86_400_000;
test('money is whole paise, and each line has its own discount', () => {
  const a = amounts([{ qty: 1, pricePaise: 2_000_000 }, { qty: 3, pricePaise: 33_333 }], 10); assert.deepEqual([a.lines[0].discountPaise, a.lines[1].fullPaise, a.lines[1].discountPaise, a.lines[1].netPaise], [200_000, 99_999, 10_000, 89_999]); assert.deepEqual([a.fullPaise, a.discountPaise, a.netPaise], [2_099_999, 210_000, 1_889_999]);
  for (let d = 0; d <= 100; d++) { const x = amounts([{ qty: 7, pricePaise: 12_345 }, { qty: 99, pricePaise: 1 }], d); assert.equal(x.fullPaise - x.discountPaise, x.netPaise); assert.ok(Number.isInteger(x.netPaise) && x.netPaise >= 0); assert.equal(x.lines.reduce((n, l) => n + l.netPaise, 0), x.netPaise); }
  assert.equal(amounts([{ qty: 1, pricePaise: 100 }], 100).netPaise, 0); assert.equal(money(123_456_700), '₹12,34,567'); assert.equal(money(50), '₹0.50');
  assert.deepEqual(['5,000', '₹ 1,20,000.5', '0.05', '19.99', '', '-5', '1e5', '5.001', 'free'].map(paiseOf), [500_000, 12_000_050, 5, 1999, null, null, null, null, null]);
});
test('the total from Papertrail has to fit the price before GST', () => {
  assert.equal(totalWrong(2_360_000, 2_000_000), null); assert.equal(totalWrong(2_000_000, 2_000_000), null, 'no GST on it'); assert.equal(totalWrong(2_800_000, 2_000_000), null, '40%'); assert.match(totalWrong(1_900_000, 2_000_000), /less than ₹20,000/); assert.match(totalWrong(23_600_000, 2_000_000), /much more/); for (const x of [0, -1, 1.5, null, undefined, '5']) assert.match(totalWrong(x, 100), /Type the total/);
});
test('a GST number belongs to its state', () => {
  assert.equal(gstWrong('', 'Goa'), null); assert.equal(gstWrong('27ABCDE1234F1Z5', 'Maharashtra'), null); assert.match(gstWrong('27ABCDE1234F1Z5', 'Goa'), /from Maharashtra, not from Goa/); assert.match(gstWrong('27ABCDE1234F1Z', 'Maharashtra'), /15 letters/); assert.match(gstWrong('99ABCDE1234F1Z5', 'Goa'), /number of a state/);
  assert.equal(stateNamed(' maharashtra '), 'Maharashtra'); assert.equal(stateNamed('Jammu & Kashmir'), 'Jammu and Kashmir'); assert.equal(stateNamed('Nowhere'), null); assert.equal(stateNamed(null), null);
});
test('it asks on day 3, on day 7, two days before it runs out, and the day after', () => {
  const sentAt = at('2026-12-21T18:00'), validUntil = at('2027-01-04T00:00'), s = { asks: [3, 7], before: 2 }, next = (now) => { const d = nextAsk({ sentAt, validUntil, now: at(now) }, s); return d && new Date(d + 19_800_000).toISOString().slice(0, 10); };
  assert.deepEqual(['2026-12-21T18:00', '2026-12-24T09:00', '2026-12-28T09:00', '2027-01-02T09:00', '2027-01-05T09:00'].map(next), ['2026-12-24', '2026-12-28', '2027-01-02', '2027-01-05', null]);
  assert.equal(ranOut(validUntil, at('2027-01-04T23:59')), false); assert.equal(ranOut(validUntil, at('2027-01-05T00:00')), true); assert.equal(dayStart(at('2026-12-31T00:10')), at('2026-12-31T00:00'));
});
test('the standard words are filled in, in three languages', () => {
  const until = at('2027-01-04T00:00'); for (const set of [QUOTE, ASK]) for (const lang of ['en', 'hi', 'mr']) for (const text of Object.values(set[lang])) { const t = fillIn(text, { name: 'Sample $& Gym', validUntil: until, lang }); assert.doesNotMatch(t, /[{}]/); if (text.includes('{name}')) assert.ok(t.includes('Sample $& Gym')); assert.doesNotMatch(t, PRICE); }
  const mine = fillIn('Valid until {day}. I added this.', { name: '', validUntil: until, lang: 'en' }); assert.equal(otherDay(mine, until, until + DAY), 'Valid until 5 January. I added this.');
});
test('the text for Papertrail has every line, the discount and the day', () => {
  const t = asText({ customer: 'Sample Gym', state: 'Goa', gstin: '', address: '1 Sample Road', lines: [{ name: 'Website', qty: 2, pricePaise: 100_000, taxRate: 18, sac: '998314' }], discount: 10, validUntil: at('2027-01-04T00:00'), terms: 'Half first' });
  for (const x of ['Quote for Sample Gym', 'GST number: none', '1. Website: 2 x ₹1,000 = ₹2,000, SAC 998314, GST 18%', 'Discount 10%: ₹200', 'Before GST: ₹1,800', 'Valid until: 4 January 2027', 'Half first']) assert.ok(t.includes(x), x);
});
