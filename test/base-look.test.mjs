// Looking up one customer on Google, or opening their website. What could not be looked at is "Not checked", never a guess.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBase } from '../base/base.mjs';
import { makeOffice } from './helpers/base.mjs';

const office = (outside) => { const w = makeOffice(); return { ...w, b: makeBase(w.O, w.clock.now, outside) }; };
const google = (rows, ready = true) => ({ google: { ready: async () => ready, runCell: async () => { if (rows instanceof Error) throw rows; return rows; } } });
const place = (d) => ({ key: 'ChIJother', place_id: 'ChIJother', name: 'Sample Shop', phone: '', website: '', rating: 4.5, review_count: 20, ...d });

test('Google: the same place, phone or website counts. A name alone does not', async () => {
  const run = async (row, d = {}) => { const w = office(google([place({ rating: 1 }), place(row)])), { id } = w.add({ phone: '90000 12345', website: 'https://demo-shop.example', ...d }); return { w, id, r: await w.b.look.google(id) }; };
  const { w, id, r } = await run({ phone: '+91 90000 12345' }); assert.deepEqual(r, { rating: { value: 4.5, source: 'Google', at: w.clock.t }, reviews: { value: 20, source: 'Google', at: w.clock.t } }); assert.equal(w.b.numbers.save(id, r).saved, 2);
  assert.equal((await run({ website: 'http://www.demo-shop.example/x' })).r.rating.value, 4.5); assert.equal((await run({ key: 'ChIJmine' }, { placeKey: 'ChIJmine' })).r.rating.value, 4.5);
  assert.match((await run({})).r.error, /Not checked: Google doesn't show them/); assert.match((await run({ phone: '9000012345', rating: 0 })).r.error, /Not checked: Google shows no rating/);
});
test('Google: no Docker, no answer or no such customer is said in words', async () => {
  let w = office(google([], false)); assert.match((await w.b.look.google(w.add().id)).error, /Not checked: Docker/); assert.match((await w.b.look.google(99)).error, /find that customer/);
  w = office(google(new Error('x'))); assert.match((await w.b.look.google(w.add().id)).error, /Not checked: Google didn't answer/);
});
test('website: opens, safe, on a phone, and how fast. One that does not answer is not checked', async () => {
  const w = office({ web: { readHtml: async (url) => { w.clock.add(1240); return url.hostname === 'demo-shop.example' ? { url, html: '<meta name="viewport" content="width=device-width"><p>Hi</p>' } : null; } } });
  const r = await w.b.look.website(w.add({ website: 'demo-shop.example' }).id); assert.deepEqual([r.opens, r.safe, r.phone, r.seconds], [true, true, true, 1.2]); assert.match(r.website.value, /1.2 seconds, safe address, works on a phone/);
  assert.match((await w.b.look.website(w.add({ website: 'https://gone.example', name: 'Demo Gone' }).id)).error, /Not checked: the website didn't answer/); assert.match((await w.b.look.website(w.add({ name: 'Demo None' }).id)).error, /Not checked: no website/);
});
test('a website on this PC or the home network is never opened', async () => { const w = office({}); assert.match((await w.b.look.website(w.add({ website: 'http://127.0.0.1:5178' }).id)).error ?? '', /Not checked|find that customer/); });
