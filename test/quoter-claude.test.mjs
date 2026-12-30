// What the Claude app may do in Quoter: write the email that asks about a quote. No price, no phone number, no address, no yes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { allTools } from '../base/tools.mjs';

import { mailOffice } from './helpers/mail.mjs';

const { found } = await allTools(), only = found.filter(f => ['mailer', 'quoter'].includes(f.id)), at = (s) => Date.parse(`${s}+05:30`);
async function desk(d = {}) {
  const w = mailOffice({ only }), call = (method, p, body) => w.tools.answer(w.owner, method, new URL('http://localhost/api/' + p), async () => JSON.stringify(body ?? {})).then(r => r.data), claude = async (name, a = {}) => { const r = await w.tools.claude.call(name, a); return r?.content ? JSON.parse(r.content[0].text) : r; };
  const { prices: [item] } = await call('POST', 'base/brands/1/prices', { name: 'Website with 5 pages', pricePaise: 2_000_000, taxRate: 18, sac: '', on: true }), customer = w.person({ name: 'Sample Gym', ...d }), stepId = w.step(customer, { type: 'quote' }), q = await call('GET', `quoter/jobs/${stepId}`);
  const s = await call('POST', `quoter/quotes/${q.id}`, { items: [{ priceId: item.id, qty: 1 }], discount: 10, state: 'Goa', gstin: '', address: '1 Sample Road' }); await call('POST', `quoter/quotes/${q.id}/approve`, { seen: s.seen }); await call('POST', `quoter/quotes/${q.id}/number`, { seen: s.seen, number: 'RM1', totalPaise: 2_124_000, byHand: true }); w.clock.t = at('2026-12-24T11:00');
  return { ...w, call, claude, customer, quote: q.id };
}
test('it gets what is in the quote, and never a price, a phone number or an address', async () => {
  const w = await desk(), r = await w.claude('quotes_to_follow'); assert.equal(r.quotes.length, 1); const t = JSON.stringify(r.quotes); assert.match(t, /Website with 5 pages/); assert.match(t, /4 January 2027/); assert.doesNotMatch(t, /₹|20,?000|21,?240|90000|@|Sample Road|RM1|10/); assert.equal(r.quotes[0].asked_before, 0);
  const early = await desk(); early.clock.t = at('2026-12-22T11:00'); assert.equal((await early.claude('quotes_to_follow')).quotes.length, 0);
});
test('its words are a draft that a person approves, and a price or a promise is refused', async () => {
  const w = await desk(), save = (body) => w.claude('save_quote_followup', { id: w.quote, body }), bad = async (body, re) => assert.match((await save(body)).error ?? 'taken', re, body);
  await bad('We can do it for ₹15,000.', /₹/); await bad('We can give a discount.', /discount/i); await bad('Get 20% off.', /%|20/); await bad('Call 90000 12345.', /phone/); await bad('See https://sample.example', /links/); await bad('नमस्कार, आपण कोटेशन पाहिले का?', /English/); await bad('word '.repeat(91), /91 words/); await bad('  ', /text/); await bad('Hello, it has 7 pages.', /"7"/);
  const good = 'Hello, did you look at the quote for the website with 5 pages? It is valid until 4 January 2027. Shall I change something?', r = await save(good); assert.ok(r.ok, r.error); const j = w.tools.today(w.gita).find(x => x.type === 'quote_answer'); assert.equal(j.approve, true); const q = await w.call('GET', `quoter/quotes/${w.quote}`); assert.deepEqual([q.mail.by, q.mail.body, q.netPaise], ['claude', good, 1_800_000]); assert.equal(w.box.out.length, 0); assert.match((await save(good)).error, /not on the list/); assert.equal((await w.claude('quotes_to_follow')).quotes.length, 0);
});
test('a blocked customer, and one who asked for no emails, is not on its list', async () => {
  const w = await desk(); w.b.dnc.block(w.customer, 'asked', w.owner); assert.equal((await w.claude('quotes_to_follow')).quotes.length, 0); assert.match((await w.claude('save_quote_followup', { id: w.quote, body: 'Hello, any news?' })).error, /not on the list/); const x = await desk({ email: null }); assert.equal((await x.claude('quotes_to_follow')).quotes.length, 0);
});
