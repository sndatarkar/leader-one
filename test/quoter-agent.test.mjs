// What the agent may do in Quoter: choose the items of a quote nobody began, with the words they rest on. Never a price, never over a person.
import test from 'node:test';
import assert from 'node:assert/strict';
import { allTools } from '../base/tools.mjs';
import { itemNumber, noMoney, quotesToFill } from '../tools/quoter/fill.mjs';
import { ofStep, rowOf, save, TEAM } from '../tools/quoter/quotes.mjs';
import { MEET, RAJ } from './helpers/base.mjs';
import { mailOffice } from './helpers/mail.mjs';

const { found } = await allTools(), only = found.filter(f => ['mailer', 'quoter'].includes(f.id)), SAID = 'We want a website and two reels. Call 90000 12345 or asha@sample.example. Budget ₹20,000, 10% less is better.', GONE = /not on the list any more/, WRONG = '27ABCDE1234F1Z5';
async function desk() {
  const w = mailOffice({ only }), call = (method, p, body, as = w.owner) => w.tools.answer(as, method, new URL('http://localhost/api/' + p), async () => JSON.stringify(body ?? {})).then(r => r.data), claude = async (name, a = {}) => { const r = await w.tools.claude.call(name, a); return r?.content ? JSON.parse(r.content[0].text) : r; };
  const price = async (d) => (await call('POST', 'base/brands/1/prices', { taxRate: 18, sac: '998314', on: true, ...d })).prices, list = () => w.b.brands.own(RAJ).prices, num = (i) => itemNumber(i + 1, list()[i]);
  await price({ name: 'Website with 5 pages', pricePaise: 1_876_500 }); await price({ name: 'Reel', pricePaise: 432_100 });
  const ask = (note = SAID, d = {}, who = w.person({ state: 'Goa', address: '1 Sample Road' })) => ({ customer: who, step: w.step(who, { type: 'quote', line: 'Wants a quote', note, ...d }) });
  const fill = () => claude('quotes_to_fill'), put = (id, items, more = {}) => claude('save_quote_items', { id, items, ...more }), one = (i = 0, d = {}) => ({ item: num(i), qty: 1, because: 'We want a website', ...d });
  const open = (step) => call('GET', `quoter/jobs/${step}`), person = async (step, d = {}) => call('POST', `quoter/quotes/${(await open(step)).id}`, { items: [], discount: 0, state: 'Goa', gstin: '', address: '1 Sample Road', ...d });
  const dump = () => JSON.stringify(['quotes', 'quote_lines', 'customers', 'customer_contacts', 'next_actions'].map(t => w.db.prepare(`SELECT * FROM ${t}`).all())), refs = () => quotesToFill(w.b).map(x => x.ref);
  const refused = async (id, items, re, more) => { const was = dump(), r = await put(id, items, more); assert.match(r.error ?? 'taken', re, JSON.stringify([items, more])); assert.doesNotMatch(r.error.replace(/item \d+/g, 'item'), /₹|18,?765|4,?321/); assert.equal(dump(), was, 'nothing stays'); }; // the number of an item is random, so it may look like a price by chance
  return { ...w, call, claude, price, list, num, askFor: ask, fill, put, one, open, human: person, dump, refs, refused, lines: (q) => w.db.prepare('SELECT * FROM quote_lines WHERE quote_id=? ORDER BY place').all(q) };
}

test('Claude gets what was said and the names, and no price, total, discount or tax', async () => {
  const w = await desk(), a = w.askFor(), say = (d) => w.b.history.add({ customerId: a.customer, brandId: RAJ, tool: 'caller', user: w.gita, ...d }); await w.price({ name: 'Photos for ₹4,321 or 5000 views, 90000 54321', pricePaise: 777_700 }); w.clock.add(1000);
  say({ what: 'reply', text: 'Re: hello', said: 'आम्हाला ५०,००० रुपयांत वेबसाइट हवी. Or 45000 by 2027?' }); w.clock.add(1000); say({ what: 'call', text: 'Talked about a logo' }); say({ what: 'call', text: 'No answer. Rang twice' }); say({ what: 'quote_sent', text: 'Quote RM7', amountPaise: 1_876_500 }); say({ what: 'note', text: 'A test', test: true }); say({ what: 'note', text: 'For the other brand', brandId: MEET });
  const r = await w.fill(), t = JSON.stringify(r), [q] = r.quotes; assert.equal(r.quotes.length, 1); assert.equal(r.more, 0); assert.ok(r.rules); assert.equal(r.left_to_a_person, undefined); assert.equal(q.id, a.step); assert.deepEqual(Object.keys(q), ['id', 'name', 'said', 'items']);
  assert.doesNotMatch(JSON.stringify(r.quotes), /₹|%|18,?765|4,?321|1876500|432100|998314|20,?000|45000|५०|90000|54321|@|taxRate|discount/i); assert.doesNotMatch(t, /18,?765|998314|RM7|Rang twice|A test|other brand/);
  assert.deepEqual(q.said.map(s => s.who), ['we', 'we', 'we', 'customer']); assert.equal(q.said[2].text, 'Talked about a logo'); assert.match(q.said[3].text, /^आम्हाला \[amount\] वेबसाइट हवी\. Or \[amount\] by 2027\?$/); assert.match(q.said[1].text, /\[phone\] or \[email\]\. Budget \[amount\], \[amount\] less/); assert.match(q.said[3].when, /^21 December 2026$/);
  assert.deepEqual(q.items, [{ item: w.num(0), name: 'Website with 5 pages' }, { item: w.num(1), name: 'Reel' }], 'the one with a price in its name is for a person');
});
test('money is hidden however it is written, and other numbers stay', () => {
  for (const s of ['₹20,000', 'Rs. 500', 'rs 1,50,000/-', 'INR 900', '500 rupees', '५०० रुपये', '५०० रु.', '10%', '१० टक्के', '10 प्रतिशत', '20k', '20 K', '5-10k', '₹20,000-25,000', '5 to 10 thousand', '1.5 lakh', '2 crore', '२० हजार', '20 हज़ार रुपये', '३ लाख', '2 कोटी', '2 करोड़', '900/-', 'twenty thousand', 'twenty five thousand rupees', 'दहा हजार रुपये', 'दोन लाखांत', '₹ 18 765', '₹500 and 900', '₹५०० आणि ९००', '₹500 और 900']) assert.equal(noMoney(`for ${s} now`), 'for [amount] now', s);
  for (const s of ['20,000', '45000', '४५०००', '1,50,000', '18.765', '20 000', '1 500 000', 'fifteen hundred', '15 hundred', 'दोन शे', 'पंधराशे', 'साढ़े तीन सौ', '15 grand', 'fifteen grand', '15 thou', '999', '2000', 'शंभर']) assert.equal(noMoney(`for ${s} now`), 'for [amount] now', s);
  for (const s of ['Price: 80', 'cost is 900', 'budget 2500', '999 only', '1500 for it', '१५०० मध्ये', 'फक्त ९९९', '800 per reel', 'at 800', '@ 800', 'pay 750', 'around 900 max', 'max 900', 'under 700', 'upto 600', '900 tak', '900 तक', '900 पर्यंत', '900 each']) assert.match(noMoney(s), /\[amount\]/, s);
  assert.equal(noMoney('12 thousand 500 now'), '[amount] [amount] now');
  for (const s of ['a grand opening', 'सौ. आशा', 'for 30 days', 'only 2 reels', 'for 2027', '12 for the shop', 'the price list', '150 followers', 'open at 10.30', 'under 2 names', '5 per month']) assert.equal(noMoney(s), s);
  for (const s of ['5 pages', '२ वेबसाइट', 'since 2019', 'at 10.30', 'on 25.12.2026', '20 kg', '24x7', '3-4 websites', 'two websites', 'किती रुपये', '5 logos']) assert.equal(noMoney(`for ${s} now`), `for ${s} now`, s);
  assert.equal(noMoney('5 reels at ₹2000 each'), '5 reels at [amount] each'); assert.equal(noMoney('₹20,000 and 2 reels'), '[amount] and 2 reels'); assert.equal(noMoney('Rs 500 and ₹900'), '[amount] and [amount]'); assert.equal(noMoney('for 5 ₹2000 each'), 'for 5 [amount] each');
});
test('a number in the name of an item stays, also in what they said', async () => {
  const ads = async (note, more = [500_000]) => { const w = await desk(); await w.price({ name: 'Ads with 5000 views', pricePaise: 900_000 }); await w.price({ name: 'Ads with 10000 views', pricePaise: 1_600_000 }); for (const [i, pricePaise] of more.entries()) await w.price({ name: `Poster ${'abc'[i]}`, pricePaise }); const a = w.askFor(note); return { ...w, a, q: (await w.fill()).quotes[0] }; }, names = (q) => q.items.map(i => i.name);
  for (const more of [[500_000], [1_000_000], [500_000, 1_000_000]]) { const w = await ads('We want the ads with 10000 views', more); assert.equal(w.q.said[1].text, 'We want the ads with 10000 views'); assert.deepEqual(names(w.q).slice(2, 4), ['Ads with 5000 views', 'Ads with 10000 views']); await w.refused(w.a.step, [w.one(2, { because: 'the ads with 10000 views' })], /because.*number/); const r = await w.put(w.a.step, [w.one(3, { because: 'the ads with 10000 views' })]); assert.ok(r.ok, r.error); assert.equal(w.lines(1)[0].name, 'Ads with 10000 views'); }
  const w = await desk(); await w.price({ name: 'Reel 1000 views', pricePaise: 100_000 }); await w.price({ name: 'Reel 5000 views', pricePaise: 500_000 }); w.askFor('reel, 1000 each'); assert.deepEqual(names((await w.fill()).quotes[0]), ['Website with 5 pages', 'Reel', 'Reel 1000 views', 'Reel 5000 views']);
  for (const note of ['We want the ads with 20000 views', 'We want the ads with twenty thousand views', 'We want the ads', 'We want the ads for ₹10000']) { const v = await ads(note); for (const i of [2, 3]) await v.refused(v.a.step, [v.one(i, { because: 'We want the ads' })], /because.*number.*missing/); assert.ok((await v.put(v.a.step, [], { missing: ['Ads'] })).ok); }
  for (const s of ['10,000', '10k', '10 thousand', '१०,०००']) { const v = await ads(`We want the ads with ${s} views, for ₹5000 or Rs 10000`); assert.equal(v.q.said[1].text, `We want the ads with ${s} views, for [amount] or [amount]`); assert.ok((await v.put(v.a.step, [v.one(3, { because: `ads with ${s} views` })])).ok, s); }
  const m = await desk(); await m.price({ name: '5 stories, 10 posts', pricePaise: 100 }); await m.price({ name: '10 stories, 5 posts', pricePaise: 200 }); m.askFor('10 stories and 5 posts'); assert.deepEqual(names((await m.fill()).quotes[0]), ['Website with 5 pages', 'Reel']);
  const k = await desk(); await k.price({ name: 'Ads with 5k views', pricePaise: 900_000 }); await k.price({ name: 'Ads with 1 lakh views', pricePaise: 1_600_000 }); const b = k.askFor('We want the ads with 1 lakh views'), q = (await k.fill()).quotes[0]; assert.deepEqual([q.said[1].text, ...names(q).slice(2)], ['We want the ads with 1 lakh views', 'Ads with 5k views', 'Ads with 1 lakh views']); assert.ok((await k.put(b.step, [k.one(3, { because: 'the ads with 1 lakh views' })])).ok);
  const p = await desk(); await p.price({ name: 'Website with 10 pages', pricePaise: 2_900_000 }); const c = p.askFor('A website with ten pages'); await p.refused(c.step, [p.one(0, { because: 'A website with ten pages' })], /number/); assert.ok((await p.put(c.step, [p.one(2, { because: 'website with ten pages' })])).ok);
});
test('two items with nearly the same name are never mixed up', async () => {
  const shop = async (names, note, off = []) => { const w = await desk(), [site] = w.list(); await w.price({ ...site, name: 'Board' }); for (const name of names) await w.price({ name, pricePaise: 700_000 }); for (const p of w.list().filter(x => off.includes(x.name))) await w.price({ ...p, on: false }); return { ...w, a: w.askFor(note) }; };
  const sites = ['Site with 5 pages', 'Site with 10 pages'], reels = ['Pack of 5 reels', 'Pack of 10 reels'];
  for (const [names, note, because, qty, off] of [[['Site with 5 pages', 'Site with 10 pages'], 'We want 5 sites with 10 pages', '5 sites with 10 pages', 10], [['Site with 5 pages', 'Site with 10 pages'], 'We want 5 sites with 10 pages', 'We want 5 sites', 1], [['Pack of 5 reels', 'Pack of 10 reels'], '5 packs of 10 reels', '5 packs of 10 reels', 5], [['One page site', 'Five page site'], 'a five page site', 'a five page site', 1], [['Site, 5 pages', '10 page site'], 'a 10 page site', 'a 10 page site', 10], [sites, 'Site with 5 or 10 pages', 'Site with 5 or 10 pages', 1], [sites, '५ साइट हव्यात, १० पानांच्या', '५ साइट हव्यात, १० पानांच्या', 10], [sites, 'हमें 10 पेज की साइट चाहिए, 5 जनवरी तक', 'हमें 10 पेज की साइट चाहिए, 5 जनवरी तक', 10], [sites, '5 portals with 10 inner pages', '5 portals with 10 inner pages', 10], [['Site with 10 pages', 'Site with 15 pages'], 'Site with 10 to 15 pages', 'Site with 10 to 15 pages', 1],
    [['Site with 1 page', 'Site with 5 pages'], 'a site with 5 pages', 'a site with 5 pages', 1], [['Film, 5000 views', 'Film 10000 views'], 'film with 10000 views', 'film with 10000 views', 1], [['Site, five pages', 'Site, ten pages'], 'a site with ten pages', 'a site with ten pages', 1], [['Site with 5 pages', 'Site with 10 pages'], 'a site with 10 pages', 'a site with 10 pages', 10, ['Site with 10 pages']], [['Site with 5 pages', 'Site with 10 pages ₹9,999'], 'a site with 10 pages', 'a site with 10 pages', 1]]) {
    const w = await shop(names, note, off); await w.refused(w.a.step, [w.one(2, { because, qty })], /nearly the same name/);
  }
  for (const [names, note, i, qty, out] of [[sites, 'two sites with 10 pages', 3, 2, 2], [sites, '5 sites with 10 pages', 3, 5, 5], [reels, '10 packs of 5 reels', 2, 10, 10], [sites, 'a site with 5 pages and 10 reels', 2, 1, 1], [sites, 'a site with 5 pages by 10 January', 2, 1, 1], [sites, 'Site with 5 pages\nLogo\nCall at 10', 2, 1, 1], [sites, '५ पानांची साइट', 2, 1, 1],
    [['Site with 1 page', 'Site with 5 pages'], 'one site with 5 pages', 3, 1, 1], [['Site with 1 page', 'Site with 5 pages'], 'एक साइट हवी, 5 pages', 3, 1, 1], [['Site with 5 pages'], 'a site with 10 pages', 2, 10, 1], [['Site with 5 pages'], '१० पानांची साइट हवी', 2, 10, 1], [['Reels, 10 in a month', 'Reels, 20 in a month'], '20 reels in a month', 3, 1, 1], [['Reels x 10', 'Reels x 5'], '10 reels', 2, 1, 1], [['Calendar 2026', 'Calendar 2027'], 'the 2027 calendar', 3, 1, 1]]) {
    const w = await shop(names, note), r = await w.put(w.a.step, [w.one(i, { because: note, qty })]); assert.ok(r.ok, `${note}: ${r.error}`); assert.equal(w.lines(1)[0].qty, out, note); if (names === sites) await shop(names, note).then(x => x.refused(x.a.step, [x.one(5 - i, { because: note, qty })], /nearly the same name/));
  }
  for (const names of [['Two-hour film', 'Three-hour film'], ['Double page ad', 'Half page ad'], ['Hundred cards', 'Thousand cards'], ['Google listing', 'Logo', 'Reels, 10 in a month']]) assert.equal((await shop(names, 'We want ads').then(x => x.fill())).quotes[0].items.length, names.length + 2, names[0]);
  const v = await shop(['Ads with 10000 views', 'Ads with 1.1 lakh views', 'Shirt 100% cotton'], 'Our budget is ₹500 and 10000 views, or 110000 views'); const q = (await v.fill()).quotes[0]; assert.equal(q.said[1].text, 'Our budget is [amount] and 10000 views, or 110000 views'); assert.equal(q.items.at(-1).name, 'Shirt 100% cotton');
  for (const name of ['Ads 5000 (INR)', 'Ads ₹(5000)', 'Ads ₹ – 5000', 'Ads ₨5000', 'Ads AED 5000', 'Ads ¥5000', 'Ads five hundred rupees']) assert.equal((await shop([name], 'We want ads').then(x => x.fill())).quotes[0].items.length, 2, name);
  const x = await shop(['Ads ₹500'], 'We want ads', ['Board', 'Reel']), r = await x.fill(); assert.deepEqual(r.quotes, []); assert.match(r.left_to_a_person[0].why, /price in its name/);
});
test('undo of a join takes the other customer\'s wish off the quote, and never what a person saved', async () => {
  const reel = (w) => [w.one(1, { because: 'two reels', qty: 2 })], joined = async (then) => { const w = await desk(), a = w.askFor('We want a website'), b = w.askFor('two reels'), j = w.b.undo.around(w.owner, () => w.b.customers.join(a.customer, b.customer, w.owner)); assert.deepEqual(w.refs(), [`quote:${a.step}`]); assert.ok((await w.put(a.step, [w.one(), ...reel(w)])).ok); const s = await w.open(a.step); assert.equal(s.lines.length, 2, 'joined: both wishes'); await then?.(w, a, s); assert.ok(w.b.undo.back(j.undo, w.owner).ok); return { w, a, b, s }; };
  const { w, a, b, s } = await joined(); assert.deepEqual(w.refs().sort(), [`quote:${a.step}`, `quote:${b.step}`]); assert.ok((await w.call('POST', `quoter/quotes/${s.id}/approve`, { seen: s.seen })).error, 'an open page approves nothing'); const o = await w.open(a.step); assert.deepEqual([o.lines, o.chosen], [[], null]);
  assert.ok((await w.put(a.step, [w.one()])).ok); assert.ok((await w.put(b.step, reel(w))).ok); assert.deepEqual([a, b].map(x => w.lines(ofStep(w.b, x.step).id).map(l => l.name)), [['Website with 5 pages'], ['Reel']]);
  const asked = await joined(async (v, x, q) => assert.ok((await v.call('POST', `quoter/quotes/${q.id}/ask`, { seen: q.seen }, v.gita)).ok)); assert.deepEqual([(await asked.w.open(asked.a.step)).state, asked.w.lines(asked.s.id)], ['draft', []]);
  const own = await joined(async (v, x, q) => assert.ok((await v.call('POST', `quoter/quotes/${q.id}`, { items: [{ priceId: v.list()[1].id, qty: 3 }], discount: 0, state: 'Goa', gstin: '', address: '1 Sample Road' })).ok)); assert.equal((await own.w.open(own.a.step)).lines[0].qty, 3);
});
test('after a joining, a quote with only missing words holds up the other one too', async () => {
  const w = await desk(), a = w.askFor(), b = w.askFor(); assert.ok((await w.put(a.step, [], { missing: ['A logo'] })).ok); w.b.customers.join(b.customer, a.customer, w.owner); assert.deepEqual(w.refs(), []);
});
test('an item with a price in its name is for a person', async () => {
  const w = await desk(), a = w.askFor('We want the ads package'); await w.price({ name: 'Ads package ₹20,000', pricePaise: 2_000_000 }); await w.price({ name: 'ADS package ₹40,000', pricePaise: 4_000_000 });
  assert.deepEqual((await w.fill()).quotes[0].items.map(i => i.name), ['Website with 5 pages', 'Reel']); for (const i of [2, 3]) await w.refused(a.step, [w.one(i, { because: 'the ads package' })], /not on the list/); const l = w.list(); await w.price({ ...l[0], on: false }); await w.price({ ...l[1], on: false }); assert.deepEqual(w.refs(), [], 'nothing to choose from');
});
test('long texts are cut first, at a space, and never in half a number', async () => {
  const w = await desk(), a = w.askFor(), say = (said) => { w.clock.add(1000); w.b.history.add({ customerId: a.customer, brandId: RAJ, tool: 'mailer', what: 'reply', said }); }, last = async () => (await w.fill()).quotes[0].said[2].text, pad = (n) => 'word '.repeat(n / 5);
  for (const at of [1480, 1490, 2980, 2990]) for (const tail of ['90000 12345', '98 76 54 32 10', '₹ 18 765', '20 thousand']) { say(pad(at) + tail + ' end'.repeat(900)); const t = await last(); assert.ok(t.length <= 1500); assert.doesNotMatch(t, /\d|₹/, `${at} ${tail}`); assert.match(t, /(word|end|\])$/); }
  say('x'.repeat(2995) + '9000012345'); assert.equal((await w.fill()).quotes[0].said.length, 11, 'the one without a space is gone'); for (let i = 0; i < 10; i++) say('1 से '.repeat(3200)); const from = performance.now(); assert.equal((await w.fill()).quotes.length, 1); await w.put(a.step, [w.one()]); assert.ok(performance.now() - from < 2000, `${performance.now() - from} ms`);
});
test('a price from our own list is hidden, also as a bare number', async () => {
  const w = await desk(); await w.price({ name: 'Story', pricePaise: 200_000 }); await w.price({ name: 'Poster', pricePaise: 80_000, on: false }); await w.price({ name: 'Logo 3000', pricePaise: 300_000 }); await w.price({ name: 'Small 5', pricePaise: 500 });
  w.askFor('A story is 2000 each, a poster 800, a website 18765 and 5 pages since 2019'); const [q] = (await w.fill()).quotes; assert.equal(q.said[1].text, 'A story is [amount] each, a poster [amount], a website [amount] and 5 pages since 2019'); assert.deepEqual(q.items.map(i => i.name), ['Website with 5 pages', 'Reel', 'Story', 'Logo 3000', 'Small 5']);
});
test('a number cut out of a longer one is not sure', async () => {
  for (const [note, because, qty, out] of [['We want twenty five reels', 'five reels', 5, 1], ['two or three reels', 'three reels', 3, 1], ['two or three reels', 'two', 2, 1], ['दोन किंवा तीन रील', 'तीन रील', 3, 1], ['a website and two reels for the shop', 'two reels', 2, 2], ['We have 3 shops. Make two reels. Call at 5', 'two reels', 2, 2], ['2 reels and 3 websites', '2 reels', 2, 1], ['two / three reels', 'three reels', 3, 1], ['two, maybe three reels', 'three reels', 3, 1], ['between two and three reels', 'three reels', 3, 1], ['twenty - five reels', 'five reels', 5, 1], ['3 + 4 reels', '4 reels', 4, 1], ['2 doz reels', '2 doz reels', 2, 1], ['We want two, max. five reels', 'five reels', 5, 1], ['2 doz. reels', '2 doz', 2, 1], ['two reels. Or make three reels', 'reels', 2, 1], ['5 reels or 5000', '5 reels', 5, 1], ['two reels', 'two reels', 2, 2]]) {
    const w = await desk(), a = w.askFor(note), r = await w.put(a.step, [w.one(1, { because, qty })]); assert.ok(r.ok, r.error); assert.deepEqual([w.lines(ofStep(w.b, a.step).id)[0].qty, r.check_the_number.length], [out, out === 1 ? 1 : 0], `${note}: ${because}`);
  }
});
test('after two customers are joined, the same wish is not filled twice', async () => {
  const w = await desk(), a = w.askFor(), b = w.askFor('We want a website'); assert.ok((await w.put(a.step, [w.one()])).ok); assert.deepEqual(w.refs(), [`quote:${b.step}`]); assert.ok(w.b.customers.join(b.customer, a.customer, w.owner).ok); assert.deepEqual(w.refs(), []); await w.refused(b.step, [w.one()], GONE);
});
test('only a quote that still goes on holds up another one', async () => {
  const w = await desk(), a = w.askFor(), more = () => w.step(a.customer, { type: 'quote', line: 'Wants a quote', note: 'two reels' }), set = (sql) => w.db.prepare(`UPDATE quotes SET ${sql} WHERE action_id=?`).run(a.step); assert.ok((await w.put(a.step, [w.one()])).ok); w.b.next.done(a.step, 'done by hand', w.owner); const b = more(); assert.deepEqual(w.refs(), [`quote:${b}`], 'its step is closed');
  set(`state='approved', print='x', approved_for='x', approved_by=1, approved_at=1`); set(`state='issued', number='S1', total_paise=5, how='by hand'`); set(`state='sent', sent_at=1`); assert.deepEqual(w.refs(), [], 'sent, and no answer yet'); set(`state='declined', answer='no'`); assert.deepEqual(w.refs(), [`quote:${b}`]); set(`state='sent', answer=NULL`); w.clock.add(20 * 86_400_000); assert.deepEqual(w.refs(), [`quote:${b}`], 'it ran out'); assert.ok((await w.put(b, [w.one(1, { because: 'two reels', qty: 2 })])).ok);
});
test('an address that is too long is for a person', async () => {
  const w = await desk(), a = w.askFor(), why = /at most 400 letters/; w.db.prepare('UPDATE customers SET address=? WHERE id=?').run('a '.repeat(210) + 'b', a.customer); const r = await w.fill(); assert.deepEqual([r.quotes, w.refs()], [[], []]); assert.match(r.left_to_a_person[0].why, why); await w.refused(a.step, [w.one()], why); assert.match((await w.open(a.step)).addressProblem, why); w.b.customers.change(a.customer, { billingAddress: '1 Sample Road' }, w.owner); assert.equal(w.refs().length, 1); assert.equal((await w.open(a.step)).addressProblem, null);
});
test('looking writes nothing', async () => {
  const w = await desk(), a = w.askFor(), was = w.dump(); w.db.exec('PRAGMA query_only=ON'); const refs = w.refs(), r = await w.fill(); w.db.exec('PRAGMA query_only=OFF'); assert.deepEqual(refs, [`quote:${a.step}`]); assert.equal(r.quotes[0].id, a.step); assert.equal(w.count('quotes'), 0); assert.equal(w.dump(), was);
  assert.equal((await w.claude('quotes_to_fill', { count: 1 })).more, 0); w.askFor(); w.askFor(); const two = await w.claude('quotes_to_fill', { count: 1 }); assert.deepEqual([two.quotes.length, two.more], [1, 2]);
});
test('who waits: an open step, somebody said something, and there is a price list', async () => {
  const w = await desk(); w.askFor(null, { line: 'Write the quote' }); w.askFor(null, { line: 'New version of quote RM1' }); w.askFor(null, { line: null }); assert.deepEqual(w.refs(), []); assert.match((await w.fill()).say, /No quote/); const a = w.askFor(null), b = w.askFor(SAID, { brandId: null }); assert.deepEqual(w.refs(), [`quote:${a.step}`, `quote:${b.step}`]);
  await w.open(a.step); assert.equal(w.refs().length, 2, 'opening is not beginning'); w.b.next.done(b.step, 'x', w.owner); assert.equal(w.refs().length, 1); for (const p of w.list()) await w.price({ ...p, on: false }); assert.deepEqual(w.refs(), []);
});
test('the code fills in name, price, tax and SAC', async () => {
  const w = await desk(), a = w.askFor(), r = await w.put(a.step, [w.one(), { item: w.num(1), qty: 2, because: 'two reels' }], { missing: ['A logo'] }); assert.deepEqual(r, { ok: true, saved: w.b.customers.get(a.customer, TEAM).name, check_the_number: ['Website with 5 pages'] });
  const q = ofStep(w.b, a.step); assert.deepEqual(w.lines(q.id).map(l => [l.price_id, l.name, l.qty, l.price_paise, l.tax_rate, l.sac]), w.list().map((p, i) => [p.id, p.name, i + 1, p.pricePaise, p.taxRate, p.sac]));
  assert.deepEqual(JSON.parse(q.chosen_json), { at: w.clock.t, ids: [a.customer], items: [{ id: w.list()[0].id, because: 'We want a website', check: true }, { id: w.list()[1].id, because: 'two reels', check: false }], missing: ['A logo'] }); assert.equal(q.begun_at, null);
  const s = await w.open(a.step); assert.equal(s.problem, null); const y = await w.call('POST', `quoter/quotes/${q.id}/approve`, { seen: s.seen }); assert.ok(y.ok, y.error); assert.equal(rowOf(w.b, q.id).state, 'approved');
});
test('nothing of the customer is lost', async () => {
  const w = await desk(), a = w.askFor(); w.b.customers.change(a.customer, { state: 'Maharashtra', gstin: WRONG, billingAddress: '2 Demo Lane, Nagpur' }, w.owner); w.db.prepare(`UPDATE customers SET billing_address='2  Demo Lane,  Nagpur' WHERE id=?`).run(a.customer); const row = () => JSON.stringify(w.db.prepare('SELECT * FROM customers ORDER BY id').all()), was = row();
  assert.ok((await w.put(a.step, [w.one()])).ok); assert.equal(row(), was); const q = ofStep(w.b, a.step); assert.deepEqual([q.state_name, q.gstin, q.address], ['Maharashtra', WRONG, '2  Demo Lane,  Nagpur']);
  const other = w.askFor(SAID, {}, w.person({ state: 'Goa', address: '3 Sample Road' })), o = await w.open(other.step), then = row(); w.db.prepare('UPDATE quotes SET discount=15 WHERE id=?').run(o.id); const r = save(w.b, o.id, { items: [{ priceId: w.list()[1].id, qty: 1 }], discount: 15, state: o.stateName, gstin: o.gstin, address: o.address }, TEAM, { at: 1, items: [], missing: [] }); assert.ok(r.ok, r.error); assert.equal(rowOf(w.b, o.id).discount, 15); assert.equal(row(), then);
  const empty = w.askFor(SAID, {}, w.person()); const before = row(); assert.ok((await w.put(empty.step, [w.one()])).ok); assert.equal(row(), before);
});
test('a wrong GST number that is there already', async () => {
  const w = await desk(), a = w.askFor(); w.b.customers.change(a.customer, { gstin: WRONG }, w.owner); assert.deepEqual(w.refs(), []); const r = await w.fill(), why = /from Maharashtra, not from Goa/; assert.deepEqual(r.quotes, []); assert.equal(r.left_to_a_person.length, 1); assert.match(r.left_to_a_person[0].why, why); assert.match(r.left_to_a_person[0].name, /^Sample Studio/);
  await w.refused(a.step, [w.one()], why); assert.equal(w.count('quotes'), 0); assert.match((await w.open(a.step)).gstProblem, why);
});
test('an item that isn\'t on the list', async () => {
  const w = await desk(), a = w.askFor(), first = w.num(0), at = (item) => [w.one(0, { item })]; for (const item of [99999, 0, -1, 1.5, String(first), null, undefined, { toString: 1 }, [first]]) await w.refused(a.step, at(item), /not on the list/); await w.refused(a.step, [null], /not on the list/); await w.refused(a.step, [w.one(), w.one()], new RegExp(`${first}.*twice`));
  const [site] = w.list(); await w.price({ ...site, on: false }); await w.refused(a.step, at(first), new RegExp(`${first}.*not on the list`)); await w.price({ ...site, name: 'Website with 6 pages' }); await w.refused(a.step, at(first), /not on the list/);
  await w.price(site); await w.price({ ...site, on: false }); await w.price({ ...site, pricePaise: 2_222_200 }); assert.equal(w.num(0), first); assert.ok((await w.put(a.step, at(first))).ok); assert.equal(w.lines(1)[0].price_paise, 2_222_200);
});
test('the shape of what is saved', async () => {
  const w = await desk(), a = w.askFor(); for (const qty of [0, 100, 1.5, '2', null]) await w.refused(a.step, [w.one(0, { qty })], /1 to 99/); for (const items of [undefined, 'x', Array(13).fill(w.one())]) await w.refused(a.step, items, /at most 12/); await w.refused(a.step, [], /Leave this quote out/); await w.refused(999, [w.one()], GONE);
});
test('because is copied word for word', async () => {
  const w = await desk(), a = w.askFor('We want a website.\nTwo  reels too, 10.30 is fine'); for (const because of ['They need a shop', 'We want a web', 'e want a website', 'Wants a quote We want a website', '', '  ', 'We', null, 5, '30 is fine', 'x'.repeat(201)]) await w.refused(a.step, [w.one(0, { because })], new RegExp(`${w.num(0)}: because`));
  assert.ok((await w.put(a.step, [w.one(0, { because: ' website. Two reels\n too ' })])).ok); const m = w.askFor('फक्त ₹500 मध्ये वेबसाइटची गरज'); await w.refused(m.step, [w.one(0, { because: 'वेबसाइट' })], /because/); await w.refused(m.step, [w.one(0, { because: '[amount]' })], /because/); assert.ok((await w.put(m.step, [w.one(0, { because: 'वेबसाइटची गरज' })])).ok);
});
test('a number nobody said is 1 and marked', async () => {
  const w = await desk(); for (const [because, i, qty, out, check] of [['two websites', 1, 2, 1, true], ['दोन reels', 1, 2, 2, false], ['२ reels', 1, 2, 2, false], ['दोन वेबसाइट', 0, 2, 1, true], ['a website with 5 pages', 0, 5, 1, true], ['5 websites with 5 pages', 0, 5, 5, false], ['3-4 websites', 1, 3, 1, true], ['call after 10.30', 1, 10, 1, true], ['two websites', 1, 3, 1, true], ['a website', 1, 1, 1, true], ['one reel', 1, 1, 1, false], ['एक reel', 1, 1, 1, false], ['एकदा बोलू', 1, 1, 1, true], ['1 reel', 1, 1, 1, false], ['12 reels', 1, 12, 12, false], ['12 reels', 1, 2, 1, true], ['one website and 5 reels', 1, 5, 1, true], ['2nd website', 1, 2, 1, true], ['call 10/10 for website', 1, 10, 1, true], ['2,5 website', 1, 2, 1, true], ['5-page website', 1, 5, 1, true], ['two-page website', 1, 2, 1, true], ['एक वेबसाइट आणि ५ रील', 1, 5, 1, true], ['two websites', 0, 2, 2, false], ['2 websites, with 5 pages each', 0, 2, 2, false], ['(2) reels', 1, 2, 2, false], ['दोनच reels', 1, 2, 2, false], ['दोनदा reels', 1, 2, 1, true], ['x2 reels', 1, 2, 1, true]]) {
    const a = w.askFor(`Hello, ${because}, thanks`), r = await w.put(a.step, [w.one(i, { because, qty })]); assert.ok(r.ok, r.error); const q = ofStep(w.b, a.step); assert.deepEqual([w.lines(q.id)[0].qty, JSON.parse(q.chosen_json).items[0].check, r.check_the_number.length], [out, check, check ? 1 : 0], because);
  }
});
test('a hundred is an amount, so it is never copied as a number of pieces', async () => { const w = await desk(), a = w.askFor('Hello, two hundred reels, thanks'); assert.match(JSON.stringify((await w.fill()).quotes[0].said), /\[amount\] reels/); await w.refused(a.step, [w.one(1, { because: 'two hundred reels', qty: 2 })], /because/); });
test('a number is sure only when what it counts stands in the name of the item', async () => {
  const w = await desk(); await w.price({ name: 'Poster design', pricePaise: 50_000 }); await w.price({ name: 'Logo for a shop', pricePaise: 70_000 });
  // what the review found: each number belongs to something else
  for (const [because, i, qty] of [['two reels and a poster design', 2, 2], ['पैंतीस पोस्टर और दो रील चाहिए', 2, 2], ['reels for 3 branches', 1, 3], ['call at 5 about reels', 1, 5], ['Meet on 12 Jan about the reels', 1, 12], ['a logo at 5 for the shop', 3, 5], ['reels in 10 days', 1, 10], ['दोन डझन reels', 1, 2], ['a dozen reels', 1, 12]]) {
    const a = w.askFor(because), r = await w.put(a.step, [w.one(i, { because, qty })]); assert.ok(r.ok, r.error); assert.deepEqual([w.lines(ofStep(w.b, a.step).id)[0].qty, r.check_the_number.length], [1, 1], because);
  }
  for (const [because, i, qty] of [['We want 3 reels', 1, 3], ['two reels please', 1, 2], ['Reels: 4 reels a month', 1, 4], ['twelve reels', 1, 12], ['पैंतीस reels', 1, 35], ['2 posters for the shop', 2, 2], ['one poster design', 2, 1], ['३ websites with 5 pages', 0, 3], ['2 logos for the shop', 3, 2], ['10 reels for Instagram', 1, 10]]) {
    const a = w.askFor(because), r = await w.put(a.step, [w.one(i, { because, qty })]); assert.ok(r.ok, r.error); assert.deepEqual([w.lines(ofStep(w.b, a.step).id)[0].qty, r.check_the_number.length], [qty, 0], because);
  }
});
test('never one a person began, never an approved one', async () => {
  const w = await desk(), set = (sql) => async (s) => { const q = await w.open(s); w.db.prepare(`UPDATE quotes SET ${sql} WHERE id=?`).run(q.id); }, item = () => [{ priceId: w.list()[0].id, qty: 1 }], post = async (s, p, body) => { const r = await w.call('POST', `quoter/quotes/${(await w.open(s)).id}/${p}`, body ?? { seen: (await w.open(s)).seen }); assert.ok(r.ok, r.error); };
  for (const [what, go] of Object.entries({ 'no item': (s) => w.human(s), 'a discount': (s) => w.human(s, { discount: 10 }), asking: async (s) => { await w.human(s, { items: item() }); await post(s, 'ask'); }, approved: async (s) => { await w.human(s, { items: item() }); await post(s, 'approve'); }, skipped: async (s) => post(s, 'skip', { reason: 'other' }), 'look first': set('look_first=1'), 'only a discount': set('discount=5'), 'own words': set('own_words=1') })) {
    const a = w.askFor(); assert.equal(w.refs().length, 1, what); await go(a.step); assert.deepEqual(w.refs(), [], what); assert.deepEqual((await w.fill()).quotes, []); await w.refused(a.step, [w.one()], GONE);
  }
});
test('saved is not work again', async () => {
  const w = await desk(), a = w.askFor(), b = w.askFor(); assert.ok((await w.put(a.step, [w.one()])).ok); assert.deepEqual(w.refs(), [`quote:${b.step}`]); const r = await w.put(b.step, [], { missing: ['A logo'] }); assert.deepEqual(r.check_the_number, []); assert.ok(r.ok, r.error); assert.deepEqual(w.refs(), []); for (const x of [a, b]) await w.refused(x.step, [w.one()], GONE);
});
test('people we may not write to', async () => {
  const w = await desk(), a = w.askFor(), b = w.askFor(), c = w.askFor(), d = w.askFor(); w.b.dnc.block(a.customer, 'asked', w.owner); w.db.prepare(`UPDATE customers SET tool='prospector' WHERE id=?`).run(b.customer); w.db.prepare('UPDATE next_actions SET brand_id=? WHERE id=?').run(MEET, c.step);
  const secret = w.person(); w.db.prepare(`UPDATE customers SET tool='prospector' WHERE id=?`).run(secret); w.db.prepare('UPDATE customers SET joined_to=? WHERE id=?').run(secret, d.customer); assert.deepEqual(w.refs(), []); const r = await w.fill(); assert.deepEqual([r.quotes, r.left_to_a_person], [[], undefined]); for (const x of [a, b, c, d]) await w.refused(x.step, [w.one()], GONE);
});
test('after a restored backup only new steps', async () => {
  const w = await desk(), a = w.askFor(); w.clock.add(1000); w.b.setSetting('quoterRestoredAt', w.clock.t); w.clock.add(1000); const b = w.askFor(); assert.deepEqual(w.refs(), [`quote:${b.step}`]); await w.refused(a.step, [w.one()], GONE);
});
test('missing is checked too', async () => {
  const w = await desk(), a = w.askFor(); for (const [m, re] of [['A logo for ₹5,000', /price/], ['A logo for 5k', /price/], ['10% off', /price/], ['A discount', /price/], ['Call 90000 12345', /phone/], ['Write to a@sample.example', /phone/], ['Like www.sample.example', /link/], ['A [logo]', /bracket/], ['7 logos', /number/], ['', /letters/], ['5', /letters/], [5, /letters/], ['x'.repeat(121), /letters/]]) await w.refused(a.step, [w.one()], re, { missing: [m] });
  for (const missing of ['A logo', Array(6).fill('A logo')]) await w.refused(a.step, [w.one()], /at most 5/, { missing }); assert.ok((await w.put(a.step, [], { missing: ['Two  logos'] })).ok); assert.deepEqual(JSON.parse(ofStep(w.b, a.step).chosen_json).missing, ['Two logos']);
});
test('if save refuses, not even an empty quote stays', async () => {
  const w = await desk(), a = w.askFor(); w.db.prepare('UPDATE customers SET billing_address=? WHERE id=?').run('a'.repeat(500), a.customer); await w.refused(a.step, [w.one()], /at most 400/); assert.equal(w.count('quotes'), 0);
});
test('an approval of what was there before is refused', async () => {
  const w = await desk(), a = w.askFor(), old = await w.open(a.step); assert.ok((await w.put(a.step, [w.one()])).ok); const r = await w.call('POST', `quoter/quotes/${old.id}/approve`, { seen: old.seen }); assert.match(r.error, /changed since/); assert.equal(rowOf(w.b, old.id).state, 'draft');
});
