// When Creater works, and how it reads a website: one address a second, only of the brand whose shift it is, and nothing of one brand under the other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBase } from '../base/base.mjs';
import { printOf } from '../base/agents/checks.mjs';
import { saveAbout, saveShift, sayRight, switchBrand } from '../tools/creater/brands.mjs';
import { restored } from '../tools/creater/db.mjs';
import { onRead, readNext } from '../tools/creater/pages.mjs';
import { keepShifts, openShift } from '../tools/creater/shifts.mjs';
import { ABOUT, studio } from './helpers/creater.mjs';

const ONE = 'https://one.example', TWO = 'https://two.example', DAY = 86400_000, T = (s) => Date.parse(`${s}+05:30`), WED = '2027-01-06', DAYS = [0, 3, 4, 5, 6];
const xml = (body) => ({ type: 'application/xml', body }), list = (...urls) => xml(`<?xml version="1.0"?><urlset>${urls.map(u => `<url><loc>${u}</loc></url>`).join('')}</urlset>`), index = (...urls) => xml(`<sitemapindex>${urls.map(u => `<sitemap><loc>${u}</loc></sitemap>`).join('')}</sitemapindex>`);
const html = (title, more = '') => `<title>${title}</title><h1>${title}</h1><p>Sample words that stand on this page.</p>${more}`, a = (...urls) => urls.map(u => `<a href="${u}">x</a>`).join('');
// The app, second by second: the shifts are looked at each minute, a page is asked for each second
function app(pages = {}) {
  const w = studio(pages), told = []; onRead((b, brandId) => { told.push(brandId); });
  const second = async () => { if (w.clock.t % 60_000 === 0) keepShifts(w.b); await readNext(w.b); w.clock.t += 1000; };
  const go = async (n) => { for (let i = 0; i < n; i++) await second(); }, from = async (t, n) => { w.at(t); keepShifts(w.b); await go(n); };
  const page = (url) => { const r = w.one('SELECT * FROM creater_pages WHERE url=?', url); return r && { ...r, facts: JSON.parse(r.facts_json) }; }, states = (brand) => Object.fromEntries(w.all('SELECT url, state FROM creater_pages WHERE brand_id=? ORDER BY url', brand).map(r => [r.url, r.state]));
  const shifts = () => w.all('SELECT brand_id brand, start_at start, state, opened_at opened, closed_at closed FROM creater_shifts ORDER BY start_at'), add = (brand, url, d = {}) => w.run('INSERT INTO creater_pages (brand_id,url,found_in,state,first_at,read_at) VALUES (?,?,?,?,1,?)', brand, url, d.found ?? 'link', d.state ?? 'new', d.read ?? null);
  const again = () => { w.b = makeBase(w.O, w.clock.now, w.b.outside); }; // the app was stopped and starts again on the same data
  return { ...w, get b() { return w.b; }, set b(b) { w.b = b; }, told, second, go, from, page, states, shifts, add, again };
}
const SITES = () => ({ [`${TWO}/sitemap.xml`]: index(`${TWO}/a.xml`, `${TWO}/b.xml`), [`${TWO}/a.xml`]: list(`${TWO}/`, `${TWO}/about`), [`${TWO}/b.xml`]: list(`${TWO}/price`), [`${TWO}/`]: html('Two'), [`${TWO}/about`]: html('About two'), [`${TWO}/price`]: html('Price two'),
  [`${ONE}/sitemap.xml`]: list(`${ONE}/`, `${ONE}/about`), [`${ONE}/`]: html('One'), [`${ONE}/about`]: html('About one') });
// Runs fn while every answer may take ms only, and says how long it would have been
async function hurried(t, ms, fn) { const real = AbortSignal.timeout, given = []; t.mock.method(AbortSignal, 'timeout', (n) => { given.push(n); return real.call(AbortSignal, ms); }); const hold = setInterval(() => {}, 50); try { await fn(); } finally { clearInterval(hold); t.mock.restoreAll(); } return given; }

// ---------- when ----------
test('from 9:59, second by second: nothing before ten, then the sitemap, its parts and the pages, one each second, and only of the brand of the shift', async () => {
  const w = app(SITES()); w.at(`${WED}T09:59`); await w.go(60); assert.deepEqual(w.asked, []); assert.equal(openShift(w.b), null);
  const order = ['/sitemap.xml', '/a.xml', '/b.xml', '/', '/about', '/price'].map(p => TWO + p); for (let i = 0; i < order.length; i++) { await w.second(); assert.deepEqual(w.asked, order.slice(0, i + 1)); }
  assert.deepEqual(w.told, []); await w.go(120); assert.deepEqual(w.asked, order, 'each once'); assert.deepEqual(w.told, [2]);
  w.at(`${WED}T12:29:58`); w.pages[`${TWO}/late`] = html('Late'); w.add(2, `${TWO}/late`); await w.go(10); w.at(`${WED}T14:00`); await w.go(5); assert.deepEqual(w.asked, order); assert.deepEqual(w.shifts().map(s => [s.brand, s.state, s.closed]), [[2, 'done', T(`${WED}T12:30`)]]);
  w.at(`${WED}T14:59:59`); await w.go(1); assert.equal(w.asked.length, 6); await w.go(10); assert.deepEqual(w.asked.slice(6), ['/sitemap.xml', '/', '/about'].map(p => ONE + p)); assert.deepEqual(w.told, [2, 1]);
  assert.deepEqual(w.all('SELECT DISTINCT brand_id b, substr(url,1,19) u FROM creater_pages ORDER BY b'), [{ b: 1, u: ONE }, { b: 2, u: TWO }]);
});
test('at the second the shift ends nothing is asked any more, also before its line is closed', async () => {
  const w = app(SITES()); await w.from(`${WED}T12:29:58`, 2); assert.equal(w.asked.length, 2); w.at(`${WED}T12:30`); await readNext(w.b); assert.equal(w.asked.length, 2); assert.equal(w.shifts()[0].state, 'open'); assert.equal(openShift(w.b), null); keepShifts(w.b); assert.equal(w.shifts()[0].state, 'done'); assert.deepEqual(w.told, []);
});
test('the app starts in the middle of a shift, or was off for a day', () => {
  const w = app(); w.at(`${WED}T11:20`); keepShifts(w.b); assert.deepEqual(w.shifts(), [{ brand: 2, start: T(`${WED}T10:00`), state: 'open', opened: T(`${WED}T11:20`), closed: null }]);
  const { brand_id, start_at, end_at, state } = openShift(w.b); assert.deepEqual([brand_id, start_at, end_at, state], [2, T(`${WED}T10:00`), T(`${WED}T12:30`), 'open']);
  const v = app(); v.at(`${WED}T09:00`); keepShifts(v.b); assert.deepEqual(v.shifts(), []); v.at('2027-01-07T16:00'); keepShifts(v.b); keepShifts(v.b);
  assert.deepEqual(v.shifts().map(s => [s.brand, s.start, s.state, s.opened]), [[2, T(`${WED}T10:00`), 'missed', null], [1, T(`${WED}T15:00`), 'missed', null], [2, T('2027-01-07T10:00'), 'missed', null], [1, T('2027-01-07T15:00'), 'open', T('2027-01-07T16:00')]]);
});
test('missed are only shifts of the last 14 days, since the brand is on with these hours, and never on a Monday or Tuesday', () => {
  const w = app(); w.at('2027-02-10T09:00'); keepShifts(w.b); const all = w.shifts(); assert.ok(all.every(s => s.state === 'missed' && s.start >= T('2027-01-27T09:00'))); assert.equal(all.length, 20); assert.ok(all.every(s => ![1, 2].includes(new Date(s.start).getUTCDay())));
  const v = app(); v.at('2027-01-08T16:00'); assert.ok(saveShift(v.b, 2, { days: DAYS, from: 540, to: 700, runs: 8, checks: 3 }, v.owner).ok); keepShifts(v.b); assert.deepEqual(v.shifts().filter(s => s.brand === 2), [], 'new hours count from now');
  const u = app(); switchBrand(u.b, 2, false, u.owner); u.at('2027-01-07T11:00'); switchBrand(u.b, 2, true, u.owner); keepShifts(u.b); assert.deepEqual(u.shifts().filter(s => s.brand === 2).map(s => [s.start, s.state]), [[T('2027-01-07T10:00'), 'open']]); u.at('2027-01-07T13:00'); keepShifts(u.b); assert.deepEqual(u.shifts().filter(s => s.brand === 2).map(s => s.state), ['done'], 'begun before it was switched on, and still not missed');
});
test('new hours in the middle of a shift: no shift is missed that began before them', () => {
  const w = app(); w.at(`${WED}T11:00`); saveShift(w.b, 2, { days: DAYS, from: 610, to: 750, runs: 8, checks: 3 }, w.owner); w.at(`${WED}T13:00`); keepShifts(w.b); assert.deepEqual(w.shifts(), []);
  const v = app(); v.at(`${WED}T10:30`); keepShifts(v.b); saveShift(v.b, 2, { days: DAYS, from: 600, to: 700, runs: 8, checks: 3 }, v.owner); keepShifts(v.b); assert.equal(openShift(v.b).end_at, T(`${WED}T11:40`)); v.at(`${WED}T11:45`); keepShifts(v.b); assert.deepEqual(v.shifts().map(s => [s.state, s.closed]), [['done', T(`${WED}T11:40`)]]);
});
test('a shift that is still on opens again in its own line: after off and on, a restored backup, and a clock put back', async () => {
  const w = app(SITES()); await w.from(`${WED}T10:00`, 30); const id = openShift(w.b).id, asked = w.asked.length, same = (why) => { keepShifts(w.b); const r = openShift(w.b); assert.deepEqual([r.id, r.closed_at, r.opened_at, w.count('creater_shifts')], [id, null, T(`${WED}T10:00`), 1], why); };
  switchBrand(w.b, 2, false, w.owner); await readNext(w.b); assert.equal(w.asked.length, asked); keepShifts(w.b); assert.deepEqual(w.shifts().map(s => [s.state, s.closed]), [['done', w.clock.t]]); switchBrand(w.b, 2, true, w.owner); assert.equal(openShift(w.b), null, 'not before its line is open'); same('off and on');
  restored(w.db, { now: w.clock.t }); keepShifts(w.b); assert.equal(w.shifts()[0].state, 'missed'); for (const b of [1, 2]) switchBrand(w.b, b, true, w.owner); same('a backup');
  w.at(`${WED}T09:30`); keepShifts(w.b); assert.equal(w.shifts()[0].state, 'done'); w.at(`${WED}T10:00`); same('the clock');
  await w.go(60); assert.equal(w.asked.length, asked, 'and what was read in it is not read again'); assert.deepEqual(w.told, [2]);
});
test('the app is killed in a shift: the next start goes on in the same line, and reads only what was not read', async () => {
  const w = app(SITES()); await w.from(`${WED}T10:00`, 4); const id = openShift(w.b).id; assert.equal(w.asked.at(-1), `${TWO}/`); w.again(); keepShifts(w.b); assert.equal(openShift(w.b).id, id); await w.go(30);
  assert.deepEqual(w.asked.slice(4), ['/sitemap.xml', '/a.xml', '/b.xml', '/about', '/price'].map(p => TWO + p)); assert.equal(w.count('creater_shifts'), 1); assert.deepEqual(w.told, [2]);
});
test('two ticks at once ask once', async () => {
  const w = app(SITES()); keepShifts(w.b); await Promise.all([readNext(w.b), readNext(w.b), readNext(w.b)]); assert.equal(w.asked.length, 1); await readNext(w.b); assert.equal(w.asked.length, 2);
});
test('checks switched off: shifts open and close, and nothing at all is asked', async () => {
  const w = app(SITES()); w.b.outside.checksOff = true; await w.from(`${WED}T10:00`, 120); assert.ok(openShift(w.b)); w.at(`${WED}T12:31`); keepShifts(w.b); assert.equal(w.shifts()[0].state, 'done'); assert.deepEqual(w.asked, []); assert.deepEqual(w.told, []);
});

// ---------- which page is next ----------
test('first what was never read, then what was read longest ago, and at most 200 in a shift', async () => {
  const w = app(), old = T('2027-01-03T10:00'); for (let i = 0; i < 150; i++) w.add(2, `${TWO}/old/${i}`, { read: old - i * 1000, state: 'ok' }); for (let i = 0; i < 100; i++) w.add(2, `${TWO}/new/${i}`);
  await w.from(`${WED}T10:00`, 400); const pages = w.asked.slice(1); assert.equal(pages.length, 200); assert.deepEqual(pages.slice(0, 100), Array.from({ length: 100 }, (_, i) => `${TWO}/new/${i}`)); assert.equal(pages[100], `${TWO}/`, 'no sitemap, so the home page is new too'); assert.deepEqual(pages.slice(101), Array.from({ length: 99 }, (_, i) => `${TWO}/old/${149 - i}`));
  assert.deepEqual(w.told, [2], '200 pages are a whole round'); w.again(); await w.go(20); assert.equal(w.asked.length, 202, 'after a new start only the sitemap is asked again'); w.at('2027-01-07T10:00'); await w.go(3); assert.deepEqual(w.asked.slice(202), ['/sitemap.xml', '/old/50', '/old/49'].map(p => TWO + p));
});
test('a clock that was a year ahead keeps no page from being read', async () => {
  const w = app({ [`${TWO}/a`]: html('A') }); w.add(2, `${TWO}/a`, { read: T('2028-01-06T10:00') }); await w.from(`${WED}T10:00`, 20); assert.equal(w.asked.filter(u => u === `${TWO}/a`).length, 1); assert.equal(w.page(`${TWO}/a`).state, 'ok');
});
test('pages outside the website, or in a part that is left alone, are never asked', async () => {
  const w = app({ [`${TWO}/sitemap.xml`]: list(`${TWO}/`, `${TWO}/app/me`, `${TWO}/%61pp/you`, `${TWO}/x.pdf`), [`${TWO}/`]: html('Two', a('/app/him', 'mailto:hello@two.example', '/y.pdf')) }); w.add(2, 'https://old.example/a'); w.add(2, `${TWO}/app/old`);
  await w.from(`${WED}T10:00`, 20); assert.deepEqual(w.asked, [`${TWO}/sitemap.xml`, `${TWO}/`]); assert.equal(w.count('creater_pages'), 3); assert.deepEqual(w.told, [2]);
});

// ---------- the sitemap ----------
test('a link to a page nobody knew becomes a page, and is read once', async () => {
  const w = app({ [`${TWO}/sitemap.xml`]: list(`${TWO}/`), [`${TWO}/`]: html('Two', a('/found', 'found/', 'https://www.two.example/found#x', 'http://two.example/found', '/', '/item?id=1', '/item?')), [`${TWO}/found`]: html('Found', a('/', '/found')) }); await w.from(`${WED}T10:00`, 20);
  assert.deepEqual(w.asked, ['/sitemap.xml', '/', '/found', '/item'].map(p => TWO + p)); assert.equal(w.page(`${TWO}/found`).found_in, 'link'); assert.equal(w.page(`${TWO}/`).found_in, 'sitemap'); assert.deepEqual(w.page(`${TWO}/`).facts.links, [`${TWO}/found`, `${TWO}/found/`, `${TWO}/`, `${TWO}/item`]);
});
test('"/a" is no new page when "/a/" is known, unless that one is gone', async () => {
  const w = app({ [`${TWO}/`]: html('Two', a('/a', '/b')) }); w.add(2, `${TWO}/a/`, { state: 'ok', read: 5 }); w.add(2, `${TWO}/b/`, { state: 'gone', read: 5 }); await w.from(`${WED}T10:00`, 20); assert.equal(w.page(`${TWO}/a`), undefined); assert.ok(w.page(`${TWO}/b`));
});
test('no sitemap: it begins with the home page and follows links. A website that answers everything with a page has none either', async () => {
  for (const map of [{ code: 404 }, html('Home'), null, xml('<urlset>'.slice(0, 4))]) {
    const w = app({ [`${TWO}/sitemap.xml`]: map, [`${TWO}/`]: html('Two', a('/b')), [`${TWO}/b`]: html('B', a('/c')), [`${TWO}/c`]: html('C') }); await w.from(`${WED}T10:00`, 20);
    assert.deepEqual(w.asked, ['/sitemap.xml', '/', '/b', '/c'].map(p => TWO + p)); assert.equal(w.one('SELECT sitemap_at n FROM creater_brands WHERE brand_id=2').n, null); assert.ok(w.all('SELECT found_in f FROM creater_pages').every(r => r.f === 'link')); assert.deepEqual(w.told, [2]);
  }
});
test('no sitemap, and only some parts to look after: it begins with those', async () => {
  const w = app({ [`${TWO}/blog`]: html('Blog', a('/blog/x', '/other')), [`${TWO}/blog/x`]: html('X') }); saveAbout(w.b, 2, { only: ['/blog'] }, w.owner); await w.from(`${WED}T10:00`, 20); assert.deepEqual(w.asked, ['/sitemap.xml', '/blog', '/blog/x'].map(p => TWO + p));
});
test('a sitemap as the world writes it: spaces, CDATA, marks, pictures, queries, twice the same, and broken', async () => {
  const w = app({ [`${TWO}/sitemap.xml`]: xml(`<urlset xmlns:image="x"><url><loc>\n  ${TWO}/a  </loc><image:image><image:loc>${TWO}/picture</image:loc></image:image></url><url><loc><![CDATA[${TWO}/b]]></loc></url><loc>${TWO}/q&amp;a</loc><loc>${TWO}/q?x=1&amp;y=2</loc><loc>${TWO}/a#top</loc><loc>not an address</loc><loc></loc><loc>${TWO}/last`) });
  await w.from(`${WED}T10:00`, 1); assert.deepEqual(Object.keys(w.states(2)), ['/a', '/b', '/last', '/q&a'].map(p => TWO + p));
});
test('only a sitemap that was read whole says which pages it names', async () => {
  const w = app({ ...SITES(), [`${TWO}/b.xml`]: { code: 500 } }), sitemapAt = () => w.one('SELECT sitemap_at n FROM creater_brands WHERE brand_id=2').n, found = () => Object.fromEntries(w.all('SELECT url, found_in f FROM creater_pages WHERE brand_id=2 ORDER BY url').map(r => [r.url.slice(TWO.length), r.f]));
  w.add(2, `${TWO}/left`, { found: 'sitemap', state: 'ok', read: 5 }); w.add(2, `${TWO}/about`, { found: 'link' }); w.add(1, `${ONE}/left`, { found: 'sitemap' });
  await w.from(`${WED}T10:00`, 3); assert.equal(sitemapAt(), null); assert.deepEqual(found(), { '/': 'sitemap', '/about': 'sitemap', '/left': 'sitemap' });
  w.at('2027-01-07T10:00'); w.pages[`${TWO}/b.xml`] = list(`${TWO}/price`); await w.go(2); assert.equal(sitemapAt(), null, 'one part is still missing'); await w.go(1); assert.equal(sitemapAt(), T('2027-01-07T10:00:02')); assert.deepEqual(found(), { '/': 'sitemap', '/about': 'sitemap', '/left': 'link', '/price': 'sitemap' });
  assert.equal(w.page(`${ONE}/left`).found_in, 'sitemap', "the other brand's stay");
});
test('at most 20 parts of a sitemap, each once, also when they name each other', async () => {
  const part = (i) => `${TWO}/p${i}.xml`, pages = { [`${TWO}/sitemap.xml`]: index(`${TWO}/sitemap.xml`, part(0), part(0), ...Array.from({ length: 30 }, (_, i) => part(i))) }; for (let i = 0; i < 30; i++) pages[part(i)] = i ? list(`${TWO}/${i}`) : index(`${TWO}/sitemap.xml`, part(1));
  const w = app(pages); await w.from(`${WED}T10:00`, 21); assert.deepEqual(w.asked, [`${TWO}/sitemap.xml`, ...Array.from({ length: 20 }, (_, i) => part(i))]); await w.go(1); assert.ok(!w.asked.at(-1).endsWith('.xml')); assert.equal(w.one('SELECT sitemap_at n FROM creater_brands WHERE brand_id=2').n, null, '10 were not read');
});
test('parts of a sitemap: ours with or without www, with a query, never of a part that is left alone', async () => {
  const w = app({ [`${TWO}/sitemap.xml`]: index(`http://www.two.example/a.xml`, `${TWO}/b.xml?from=1`, `${TWO}/app/c.xml`, 'ftp://two.example/d.xml', 'https://two.example:8080/e.xml'), 'http://www.two.example/a.xml': list(`http://www.two.example/a`), [`${TWO}/b.xml?from=1`]: list(`${TWO}/b`) }); await w.from(`${WED}T10:00`, 3);
  assert.deepEqual(w.asked, [`${TWO}/sitemap.xml`, 'http://www.two.example/a.xml', `${TWO}/b.xml?from=1`]); assert.deepEqual(Object.keys(w.states(2)), [`${TWO}/a`, `${TWO}/b`]); assert.ok(w.one('SELECT sitemap_at n FROM creater_brands WHERE brand_id=2').n);
});
test('a sitemap of 50,000 addresses goes in at once, and is read over several shifts. One that is longer than 5 MB is cut, and no half address becomes a page', async () => {
  const many = Array.from({ length: 50_000 }, (_, i) => `${TWO}/p/${i}`), w = app({ [`${TWO}/sitemap.xml`]: list(...many, `${ONE}/x`, 'https://other.example/y') }); keepShifts(w.b);
  const t = performance.now(); await readNext(w.b); const ms = performance.now() - t; if (process.env.TIMINGS) console.log(`50,000 addresses: ${Math.round(ms)} ms`); assert.ok(ms < 8000, `${ms} ms`); assert.equal(w.count('creater_pages'), 50_000); assert.ok(w.one('SELECT sitemap_at n FROM creater_brands WHERE brand_id=2').n);
  const t2 = performance.now(); await readNext(w.b); if (process.env.TIMINGS) console.log(`the next page of 50,000: ${Math.round(performance.now() - t2)} ms`);
  const v = app({ [`${TWO}/sitemap.xml`]: list(...many.slice(0, 40).map(u => `${u}-${'x'.repeat(1900)}`), ...Array.from({ length: 2700 }, (_, i) => `${TWO}/q/${i}-${'y'.repeat(1900)}`)) }); await v.from(`${WED}T10:00`, 1);
  assert.equal(v.one('SELECT sitemap_at n FROM creater_brands WHERE brand_id=2').n, null); assert.ok(v.count('creater_pages') > 2500); assert.equal(v.count('creater_pages', `url NOT LIKE '%${'y'.repeat(50)}' AND url NOT LIKE '%${'x'.repeat(50)}'`), 1, 'only the home page is added'); assert.equal(new Set(v.all(`SELECT length(url) n FROM creater_pages WHERE url LIKE '%/q/1___-%'`).map(r => r.n)).size, 1);
});

// ---------- what an answer means ----------
const FACTS = html('Before');
// Each page was read before. Then the answers change, and the next shift reads them again
async function twice(answers, more = {}) {
  const w = app({ [`${TWO}/sitemap.xml`]: list(...Object.keys(answers).map(p => TWO + p)), ...Object.fromEntries(Object.keys(answers).map(p => [TWO + p, FACTS])) }); await w.from(`${WED}T10:00`, 20); for (const p of Object.keys(answers)) assert.equal(w.page(TWO + p).state, 'ok');
  for (const [p, x] of Object.entries(answers)) w.pages[TWO + p] = x; Object.assign(w.pages, more); w.at('2027-01-07T10:00'); w.asked.length = 0; await w.go(20); return w;
}
test('gone, refused and silent: each with its state, and what was read before stays', async () => {
  const answers = { '/404': { code: 404, body: html('No') }, '/410': { code: 410 }, '/403': { code: 403, body: html('No') }, '/401': { code: 401 }, '/429': { code: 429 }, '/500': { code: 500, body: html('No') }, '/slow': new Error('slow'), '/null': null, '/pdf': { type: 'application/pdf', body: html('No') }, '/none': { code: 204 }, '/human': '<title>Just a moment...</title>' };
  const w = await twice(answers), is = { '/404': ['gone', 404], '/410': ['gone', 410], '/403': ['refused', 403], '/401': ['refused', 401], '/429': ['refused', 429], '/500': ['silent', 500], '/slow': ['silent', null], '/null': ['silent', null], '/pdf': ['silent', 200], '/none': ['silent', 204], '/human': ['refused', 200] };
  for (const [p, [state, code]] of Object.entries(is)) { const r = w.page(TWO + p); assert.deepEqual([r.state, r.code], [state, code], p); assert.equal(r.facts.title, 'Before', p); assert.ok(r.read_at >= T('2027-01-07T10:00'), p); } assert.deepEqual(w.told, [2, 2]);
  w.at('2027-01-08T10:00'); w.pages[`${TWO}/404`] = html('Back'); await w.go(20); assert.deepEqual([w.page(`${TWO}/404`).state, w.page(`${TWO}/404`).code, w.page(`${TWO}/404`).facts.title], ['ok', 200, 'Back']);
});
test('a page that leads to another of ours has moved, and that one becomes a page. With or without "/" and "www" it is the same page', async () => {
  const w = await twice({ '/a': { url: `${TWO}/new`, body: html('New') }, '/b': { url: `https://www.two.example/b/`, body: html('B') }, '/c': { url: `${TWO}/app/login`, body: html('Login') }, '/d': { url: `${TWO}/d?lang=en#x`, body: html('D') }, '/e': { url: `${TWO}/item?id=3`, body: html('E') }, '/f': { url: `${TWO}/not-found`, code: 404 }, '/g': { url: `${TWO}/f.pdf`, type: 'application/pdf' } }, { [`${TWO}/new`]: html('New') });
  assert.deepEqual(w.states(2), { [`${TWO}/a`]: 'moved', [`${TWO}/b`]: 'ok', [`${TWO}/c`]: 'moved', [`${TWO}/d`]: 'ok', [`${TWO}/e`]: 'moved', [`${TWO}/f`]: 'gone', [`${TWO}/g`]: 'moved', [`${TWO}/new`]: 'ok' });
  assert.equal(w.page(`${TWO}/a`).facts.title, 'Before'); assert.equal(w.page(`${TWO}/b`).facts.title, 'B'); assert.equal(w.page(`${TWO}/new`).found_in, 'link'); assert.deepEqual(w.asked.filter(u => u.endsWith('/new')), [`${TWO}/new`]);
});
test('ten in a row without an answer: the shift asks no more and no round is over. One answer in between, and it goes on', async () => {
  const w = app(); w.pages[`${TWO}/sitemap.xml`] = { code: 404 }; for (let i = 0; i < 30; i++) { w.add(2, `${TWO}/${i}`, { state: 'ok', read: 5 }); w.pages[`${TWO}/${i}`] = i % 2 ? new Error('down') : { code: 503 }; } w.pages[`${TWO}/`] = html('Two');
  await w.from(`${WED}T10:00`, 60); assert.equal(w.asked.length, 12, 'the sitemap, the home page and ten'); assert.deepEqual(w.told, []); assert.equal(w.count('creater_pages', `state='silent'`), 10); assert.equal(w.count('creater_pages', `state='gone'`), 0);
  w.at('2027-01-07T10:00'); w.asked.length = 0; for (let i = 0; i < 30; i++) if (i % 9 === 0) w.pages[`${TWO}/${i}`] = i % 2 ? { code: 403 } : { type: 'text/plain', body: 'x' }; await w.go(60); assert.equal(w.asked.length, 32); assert.deepEqual(w.told, [2]);
});
test('a page that never ends, is huge, has broken markup or never answers: the next one comes within 12 seconds', async (t) => {
  const bytes = new TextEncoder().encode('<p>x</p>'.repeat(1000)), stream = (pull) => new Response(new ReadableStream({ pull }), { headers: { 'content-type': 'text/html; charset=utf-8' } }); let sent = 0, stopped = false, signals = 0;
  const head = '<title>Big</title><meta name="description" content="Sample">', odd = { '/endless': () => stream(c => { sent += bytes.length; c.enqueue(bytes); }), '/stuck': () => stream((c) => { if (!stopped) { stopped = true; c.enqueue(bytes); } else return new Promise(() => {}); }), '/silent': () => new Promise(() => {}), '/huge': () => new Response(head + '<div>'.repeat(1_000_000) + '<h1>At the end</h1>', { headers: { 'content-type': 'text/html' } }), '/broken': () => new Response('<title>Broken</title><h1>One<a href="/x<p <<< </', { headers: { 'content-type': 'TEXT/HTML' } }), '/fine': () => new Response(html('Fine'), { headers: { 'content-type': 'text/html' } }) };
  const w = app(); for (const p of Object.keys(odd)) w.add(2, TWO + p); w.b.outside.web.openPage = async (u, how) => { assert.ok(how.signal instanceof AbortSignal); signals++; const p = u.slice(TWO.length), r = odd[p] ? await odd[p]() : new Response('', { status: 404 }); return { url: new URL(u), r }; };
  const given = await hurried(t, 300, () => w.from(`${WED}T10:00`, 12)); assert.deepEqual([...new Set(given)], [12_000]); assert.equal(signals, 8);
  const s = w.states(2); assert.deepEqual([s[`${TWO}/endless`], s[`${TWO}/stuck`], s[`${TWO}/silent`], s[`${TWO}/huge`], s[`${TWO}/broken`], s[`${TWO}/fine`]], ['ok', 'silent', 'silent', 'ok', 'ok', 'ok']); assert.ok(sent < 1_600_000, `${sent}`);
  const { facts } = w.page(`${TWO}/huge`); assert.deepEqual([facts.title, facts.heads.length, facts.bare], ['Big', 0, true], 'only its beginning was read, so nothing may be called missing'); assert.equal(w.page(`${TWO}/fine`).facts.bare, false); assert.deepEqual(w.told, [2]);
});
test('a page that is drawn by the browser is kept like any other', async () => {
  const w = app({ [`${TWO}/`]: '<title>App</title><script>x</script>' }); await w.from(`${WED}T10:00`, 3); const p = w.page(`${TWO}/`); assert.deepEqual([p.state, p.facts.bare, p.facts.title], ['ok', true, 'App']);
});

// ---------- what is kept ----------
test('no phone number and no email stands in what is kept, and addresses stay as they are', async () => {
  const w = app({ [`${TWO}/`]: `<title>Call 90000 54321</title><meta name="description" content="hello@two.example or asha@other.example"><meta property="og:title" content="+91 90000 54321"><meta property="og:image" content="/p/9000054321.png"><meta name="robots" content="noindex, 90000 99999"><link rel="canonical" href="/c/9000054321">
    <h1>Ring 90000-54321</h1><h2>Or 90000 99999</h2><img src="/i/9000099999.png" alt="Poster 90000 99999"><img src="/j.png"><a href="/call/9000054321">x</a><a href="tel:+919000054321">x</a><p>Write to hello@two.example, or Asha at 90000 99999</p>` }); await w.from(`${WED}T10:00`, 2);
  const p = w.page(`${TWO}/`), f = p.facts; assert.deepEqual([f.title, f.description, f.heads, f.images.map(i => i.alt), f.share.title, f.hidden.content], ['Call [our phone]', '[our email] or [email]', [[1, 'Ring [our phone]'], [2, 'Or [phone]']], ['Poster [phone]', null], '[our phone]', 'noindex, [phone]']); assert.match(f.text, /Write to \[our email\], or Asha at \[phone\]/);
  assert.deepEqual([f.links, f.canonical, f.share.image, f.images.map(i => i.src)], [[`${TWO}/call/9000054321`], `${TWO}/c/9000054321`, `${TWO}/p/9000054321.png`, [`${TWO}/i/9000099999.png`, `${TWO}/j.png`]]); assert.doesNotMatch(p.facts_json.replace(/https:[^"]*/g, ''), /90000|@/);
});
test('the fingerprint changes with the words of a page, and with nothing else', async () => {
  const w = app({ [`${TWO}/`]: html('Two') }), print = async (day, body) => { w.pages[`${TWO}/`] = body; await w.from(`2027-01-0${day}T10:00`, 3); return w.page(`${TWO}/`).print; }, first = await print(6, html('Two')); assert.ok(first); assert.equal(await print(7, `<!-- new --><body class="x">${html('Two')}`), first);
  const { title, description, text } = w.page(`${TWO}/`).facts; assert.equal(first, printOf({ title, description, text })); assert.notEqual(await print(8, html('Two').replace('Sample', 'Other')), first); assert.notEqual(await print(9, html('Two').replace('<title>Two', '<title>Three')), first);
});

// ---------- an answer that comes too late ----------
// The answer comes only after meanwhile() was done
async function late(meanwhile, { at = `${WED}T11:00`, before = 0 } = {}) {
  const w = app(SITES()); await w.from(at, before); const open = w.b.outside.web.openPage; w.b.outside.web.openPage = async (...x) => { const r = await open(...x); meanwhile(w); return r; }; const then = w.all('SELECT * FROM creater_pages'), sitemap = w.one('SELECT sitemap_at n FROM creater_brands WHERE brand_id=2')?.n; w.asked.length = 0; await readNext(w.b); w.b.outside.web.openPage = open;
  assert.equal(w.asked.length, 1); return { w, kept: () => assert.deepEqual([w.all('SELECT * FROM creater_pages'), w.one('SELECT sitemap_at n FROM creater_brands WHERE brand_id=2').n], [then, sitemap ?? null]) };
}
test('an answer that comes after the shift, after the brand was switched off, or for another website is dropped', async () => {
  const ways = { 'the end': (w) => w.at(`${WED}T12:30`), 'switched off': (w) => switchBrand(w.b, 2, false, w.owner), 'no longer right': (w) => saveAbout(w.b, 2, { about: { voice: '' } }, w.owner) };
  for (const [why, way] of Object.entries(ways)) for (const before of [2, 3]) { const { kept } = await late(way, { before }); kept(why); }
  const move = (w) => { for (const r of [saveAbout(w.b, 2, { website: 'https://new.example' }, w.owner), sayRight(w.b, 2, w.owner), switchBrand(w.b, 2, true, w.owner)]) assert.ok(r.ok); };
  for (const before of [0, 3]) { const { w, kept } = await late(move, { before }); if (before) assert.deepEqual(w.states(2), { [`${TWO}/`]: 'new', [`${TWO}/about`]: 'new', [`${TWO}/price`]: 'new' }); else kept(); keepShifts(w.b); w.asked.length = 0; await w.go(5); assert.deepEqual(w.asked, ['https://new.example/sitemap.xml', 'https://new.example/'], 'the new website begins from the start, in the same shift'); }
  const { w, kept } = await late((x) => saveAbout(x.b, 2, { leave: ['/'.concat('about')] }, x.owner), { before: 4 }); kept(); assert.equal(w.page(`${TWO}/about`).state, 'new', 'this part is left alone now');
});
test('switched off and on again while the sitemap was asked: it is asked once more, and nothing is lost', async () => {
  const { w } = await late((x) => { x.at(`${WED}T09:00`); }); w.at(`${WED}T11:01`); w.asked.length = 0; await w.go(6); assert.deepEqual(w.asked, ['/sitemap.xml', '/a.xml', '/b.xml', '/', '/about', '/price'].map(p => TWO + p));
});

// ---------- when a round is over ----------
test('an error, or an endless wait, in what follows a round stops nothing', async (t) => {
  const said = t.mock.method(console, 'error', () => {}); for (const fn of [() => { throw new Error('odd'); }, async () => { throw new Error('odd'); }, () => new Promise(() => {})]) {
    const w = app(SITES()); let n = 0; onRead((b, id) => { n++; assert.equal(b, w.b); assert.equal(id, n); return fn(); }); w.at(`${WED}T10:00`); n = 1; onRead((b, id) => { n++; assert.equal(id, 2); return fn(); }); await w.go(30); assert.equal(n, 2); assert.equal(w.asked.length, 6); onRead((b, id) => { n++; assert.equal(id, 1); return fn(); }); await w.from(`${WED}T15:00`, 20); assert.equal(n, 3); assert.equal(w.asked.length, 9);
  } assert.equal(said.mock.callCount(), 4); onRead(null); const w = app(SITES()); onRead(null); await w.from(`${WED}T10:00`, 20); assert.equal(w.asked.length, 6);
});

// ---------- two brands never mix ----------
test("a website that leads to the other brand's, names its pages and links to them: nothing of one stands under the other", async () => {
  const w = app({ [`${TWO}/sitemap.xml`]: index(`${ONE}/a.xml`, `${TWO}/a.xml`, `${TWO}/b.xml`), [`${ONE}/a.xml`]: list(`${TWO}/secret`), [`${TWO}/a.xml`]: list(`${ONE}/`, `${ONE}/about`, `${TWO}/`, `${TWO}/away`, 'https://two.example.one.example/x', 'https://two.example@one.example/y'), [`${TWO}/b.xml`]: { url: `${ONE}/b.xml`, ...list(`${TWO}/foreign`) },
    [`${TWO}/`]: html('Two', a(`${ONE}/`, `//one.example/about`, `${ONE}/only-two-knows`)), [`${TWO}/away`]: { url: `${ONE}/about`, body: html('Words of one') },
    [`${ONE}/`]: html('One', a(`${TWO}/`, `${TWO}/only-one-knows`)), [`${ONE}/about`]: { url: `${TWO}/about`, code: 404 } }); w.add(1, `${ONE}/about`);
  await w.from(`${WED}T10:00`, 30); assert.deepEqual(w.states(2), { [`${TWO}/`]: 'ok', [`${TWO}/away`]: 'refused' }); assert.deepEqual(w.states(1), { [`${ONE}/about`]: 'new' }); assert.ok(w.asked.every(u => u.startsWith(TWO))); assert.deepEqual(w.page(`${TWO}/`).facts.links, []); const away = w.page(`${TWO}/away`); assert.deepEqual([away.facts, away.print, away.code], [null, null, null]);
  assert.doesNotMatch(JSON.stringify(w.all('SELECT * FROM creater_pages WHERE brand_id=2')), /one\.example|Words of one/); assert.equal(w.one('SELECT sitemap_at n FROM creater_brands WHERE brand_id=2').n, null, 'its last part led away');
  await w.from(`${WED}T15:00`, 30); assert.deepEqual(w.states(1), { [`${ONE}/`]: 'ok', [`${ONE}/about`]: 'refused' }); assert.doesNotMatch(JSON.stringify(w.all('SELECT * FROM creater_pages WHERE brand_id=1')), /two\.example/); assert.ok(w.asked.slice(5).every(u => u.startsWith(ONE)));
});
test('an answer of the morning that comes in the afternoon is not written, and nothing else is asked meanwhile', async () => {
  const w = app(SITES()); await w.from(`${WED}T12:29:50`, 3); let answer; const open = w.b.outside.web.openPage; w.b.outside.web.openPage = (u) => new Promise(ok => { answer = () => ok(open(u)); }); const slow = readNext(w.b); w.at(`${WED}T15:00`); keepShifts(w.b); w.b.outside.web.openPage = open; const before = w.all('SELECT * FROM creater_pages');
  await readNext(w.b); assert.equal(w.asked.length, 3); answer(); await slow; assert.deepEqual(w.all('SELECT * FROM creater_pages'), before); w.asked.length = 0; await w.go(3); assert.deepEqual(w.asked, ['/sitemap.xml', '/', '/about'].map(p => ONE + p));
});
