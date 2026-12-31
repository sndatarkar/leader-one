// How many emails a day may leave: it grows with the days on which mail really went out, stands still when too many come back,
// and the pauses between them are short enough that the number of the day fits in the sending hours.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sentToday, todaysCap } from '../base/email/limits.mjs';
import { dailyCap, hourlyCap, pauseBetween } from '../base/policy.mjs';
import { mailOffice, MONDAY } from './helpers/mail.mjs';

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, TEN = Date.parse('2026-12-21T10:00+05:30');
// past: how many days ago each day of sending was, with how many of its emails came back, and when
function office(days, { back = {}, each = 20 } = {}) {
  const w = mailOffice(); w.O.setSetting('sending', { live: true, liveSince: MONDAY - 400 * DAY }); w.clock.t = TEN; let n = 0;
  for (let d = days; d > 0; d--) for (let i = 0; i < each; i++) {
    const { id } = w.draft(), at = MONDAY - d * DAY + i * MIN; n++;
    w.db.prepare(`UPDATE messages SET status='sent', sent_at=?, message_id=?, bounced_at=? WHERE id=?`).run(at, `<old${n}@x>`, i < (back[d]?.many ?? 0) ? back[d].at ?? at + MIN : null, id);
  }
  return w;
}
const cap = (w) => todaysCap(w.O, w.clock.t), status = async (w) => w.get('/status');

test('the limit grows by days of sending, up to 200', () => {
  assert.deepEqual([0, 2, 3, 6, 7, 10, 11, 15, 16, 20, 21, 500].map(dailyCap), [20, 20, 40, 40, 70, 70, 100, 100, 150, 150, 200, 200]);
  assert.deepEqual([[2, 20], [3, 20], [11, 50], [16, 75], [21, 100]].map(([d, each]) => cap(office(d, { each }))), [20, 40, 100, 150, 200]);
});

test('it is never more than double the busiest day so far, so many small days give no jump', () => {
  assert.equal(cap(office(21, { each: 1 })), 20); assert.equal(cap(office(21, { each: 15 })), 30); assert.equal(cap(office(21, { each: 80 })), 160);
});

test('on a big day every 50 emails are judged, not only the last ones', async () => {
  const w = office(3, { each: 100, back: { 1: { many: 3 } } }); assert.equal(cap(w), 20, 'three of the first ones came back'); assert.equal((await status(w)).held, true);
});

test('once the number of the day is reached, the emails that wait are not all looked at again each minute', async () => {
  const w = office(1); for (let i = 0; i < 40; i++) { const { id } = w.draft(); w.db.prepare(`UPDATE messages SET status='approved', approved_at=?, approved_by=? WHERE id=?`).run(TEN - HOUR, w.gita.id, id); }
  for (let i = 0; i < 20; i++) w.db.prepare(`UPDATE messages SET status='sent', sent_at=?, message_id=? WHERE id=?`).run(TEN - 8 * HOUR + i, `<now${i}@x>`, w.draft().id);
  const was = w.db.prepare.bind(w.db); let n = 0; w.db.prepare = (sql) => { if (/ORDER BY sent_at/.test(sql)) n++; return was(sql); }; await w.go(1, MIN); w.db.prepare = was; assert.equal(w.box.out.length, 0); assert.ok(n >= 1 && n < 5, `${n} times`);
});

test('a day with 3 of the last 50 come back does not make the limit grow', async () => {
  assert.equal(cap(office(3)), 40); assert.equal(cap(office(3, { back: { 2: { many: 2 } } })), 40, 'two are normal');
  const w = office(3, { back: { 1: { many: 3 } } }); assert.equal(cap(w), 20); assert.equal((await status(w)).held, true);
  assert.equal(cap(office(7, { back: { 7: { many: 3 } } })), 40, 'they count for as long as they are among the last 50: on the next days too');
  assert.equal(cap(office(10, { each: 35, back: { 10: { many: 3 } } })), 70, 'then it grows again');
});

test('a bounce that comes in later never takes back what was reached', () => {
  assert.equal(cap(office(3, { back: { 3: { many: 4, at: TEN - 1000 } } })), 40); // came back this morning
});

test('at 200 it no longer says that it stands still', async () => { const w = office(30, { back: { 1: { many: 3 } }, each: 100 }); assert.equal(cap(w), 200); assert.equal((await status(w)).held, false); });

test('the pauses are as long as before while the limit is low, and fit the day when it is high', () => {
  const hours = { days: [1], start: 10, end: 18 };
  for (const c of [20, 40]) assert.deepEqual(pauseBetween(c, hours), [2 * MIN, 9 * MIN]); assert.equal(hourlyCap(20, hours), 10); assert.equal(hourlyCap(40, hours), 10);
  for (const c of [70, 100, 150, 200]) { const [a, z] = pauseBetween(c, hours); assert.ok(a > 0 && z > 2 * a && z <= 9 * MIN); assert.ok((a + z) / 2 * c < 8 * HOUR); assert.ok(hourlyCap(c, hours) * 8 >= c && hourlyCap(c, hours) <= c / 4, `${c}`); }
  assert.ok(pauseBetween(200, { start: 10, end: 11 })[0] >= 0, 'a short day never goes below nothing');
});

// The real loop, once a minute, from 10 AM
for (const [days, most, each] of [[3, 40, 20], [11, 100, 50], [21, 200, 100]]) test(`the whole number of the day leaves within the sending hours: ${most}`, async () => {
  const w = office(days, { each });
  for (let i = 0; i < most + 10; i++) { const { id } = w.draft(); w.db.prepare(`UPDATE messages SET status='approved', approved_at=?, approved_by=? WHERE id=?`).run(TEN - HOUR, w.gita.id, id); }
  let last = 0; for (let i = 0; i < 8 * 60; i++) { const n = w.box.out.length; await w.go(1, MIN); if (w.box.out.length > n) last = w.clock.t; }
  assert.equal(w.box.out.length, most); assert.equal(sentToday(w.O, w.clock.t), most); assert.ok(last < TEN + 7.75 * HOUR, `done at ${(last - TEN) / HOUR} hours`); await w.go(30, MIN); assert.equal(w.box.out.length, most, 'nothing after 6 PM');
});
