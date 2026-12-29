// What X charged: kept for each post, and added up for today, this month and each account.
import { test } from 'node:test';
import assert from 'node:assert';
import { makeWorld } from './helpers/outreach.mjs';
import { fakeX } from './helpers/fake-x.mjs';
import { costs, money, saveMoney, spend } from '../poster/budget.mjs';
import { initPoster } from '../poster/db.mjs';
import { addDraft, approve, calendar, markPosted, posted } from '../poster/posts.mjs';
import { makeX } from '../poster/x.mjs';

const OWNER = { id: 1 }, ist = (s) => Date.parse(`${s}:00+05:30`);
let n = 0;
async function world() {
  const w = makeWorld({ now: ist('2026-12-25T09:00') }), now = w.clock.now, x = fakeX(); x.now = now;
  const app = makeX({ O: w.O, secret: () => ({ xId: 'the-id', xSecret: 'the-secret' }), send: x.send, now, callback: 'http://127.0.0.1:5178/x-callback' });
  for (const [voice, who] of [['founder', 'sndatarkar'], ['brand', 'meeticulous']]) { x.who = who; assert.equal((await app.finishConnect({ state: new URL(app.startConnect(voice, OWNER).url).searchParams.get('state'), code: 'good-code' })).ok, true); }
  app.switchOn(true, OWNER);
  const ready = () => { const r = addDraft(w.O, { voice: 'founder', lane: 'planned', kind: 'joke', text: `Cost line ${++n}` }, { now: now() }); assert.equal(approve(w.O, r.id, {}, OWNER, now()).ok, true); return r.id; };
  const at = async (when) => { w.clock.t = ist(when); await app.run(); }, shown = (id) => [...posted(w.O, now()).posts, ...calendar(w.O, now()).unplaced, ...calendar(w.O, now()).posts].find(p => p.id === id);
  return { ...w, now, x, app, ready, at, shown };
}

test('a post carries what X charged for it, also for reading its results', async () => {
  const w = await world(), a = w.ready(), b = w.ready(); await w.at('2026-12-25T09:30');
  assert.equal(w.shown(a).cost, 0.015); assert.equal(w.shown(b).cost, null, 'nothing was charged for one that has not gone out');
  await w.at('2026-12-27T10:00'); assert.equal(w.shown(a).cost, 0.02);
});
test('a post put on X by hand cost nothing, and an unclear answer counts as paid', async () => {
  const w = await world(), a = w.ready(); assert.equal(markPosted(w.O, a, {}, OWNER, w.now()).ok, true); assert.equal(w.shown(a).cost, 0);
  const v = await world(), b = v.ready(); v.x.next = 'lost'; await v.at('2026-12-25T09:30'); assert.equal(v.shown(b).cost, 0.015);
});
test('costs add up for today, this month and each account, by the day in India', () => {
  const { O } = makeWorld({ now: ist('2027-01-10T12:00') }); initPoster(O);
  for (const [voice, when, usd] of [['founder', '2026-12-31T23:59', 1], ['founder', '2027-01-01T00:00', 2], ['founder', '2027-01-09T23:59', 4], ['founder', '2027-01-10T00:00', 8], ['brand', '2027-01-10T11:00', 0.015]]) spend(O, usd, { voice, at: ist(when) });
  assert.deepEqual(costs(O, ist('2027-01-10T12:00')), { founder: { today: 8, month: 14, all: 15 }, brand: { today: 0.015, month: 0.015, all: 0.015 }, earlier: 0 });
  assert.equal(money(O).used, 15.015);
});
test('money spent before each cost was kept still counts, once', () => {
  const { O } = makeWorld({ now: ist('2026-12-29T12:00') }), now = ist('2026-12-29T12:00'); initPoster(O); O.setSetting('poster_money', { budget: 22, until: '2027-03-31', used: 0.5 });
  spend(O, 0.015, { voice: 'brand', at: now }); assert.equal(money(O).used, 0.515); assert.equal(saveMoney(O, { budget: 30 }, OWNER, now).ok, true); assert.equal(saveMoney(O, { budget: 31 }, OWNER, now).ok, true);
  assert.equal(money(O).used, 0.515); assert.equal(costs(O, now).earlier, 0.5);
});
test('the dollar rate can be changed, and a bad one is refused', () => {
  const { O } = makeWorld({ now: ist('2026-12-29T12:00') }), now = ist('2026-12-29T12:00'); initPoster(O); assert.equal(money(O).rate, 93);
  assert.equal(saveMoney(O, { rate: '94.256' }, OWNER, now).ok, true); assert.deepEqual([money(O).rate, money(O).budget], [94.26, 22]);
  for (const rate of [0, 9, 1001, 'x', '']) assert.match(saveMoney(O, { rate }, OWNER, now).error, /rupees/, String(rate)); assert.equal(money(O).rate, 94.26);
});
