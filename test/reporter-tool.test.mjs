// Reporter on an empty database: when a report is due, honest numbers, the yes, how it leaves, and what the database refuses. Google, the websites and the PDF are invented here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { moveStatus } from '../base/customers.mjs';
import { allTools } from '../base/tools.mjs';
import { restored } from '../tools/reporter/db.mjs';
import { closeSent, month, tidyUp } from '../tools/reporter/reports.mjs';
import { MEET, RAJ } from './helpers/base.mjs';
import { mailOffice } from './helpers/mail.mjs';

const { found } = await allTools(), only = found.filter(f => ['mailer', 'reporter'].includes(f.id)), DAY = 86_400_000, HOUR = 3_600_000, dirs = [], at = (s) => Date.parse(`${s}+05:30`);
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
function studio(d = {}) {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'leader-app-reporter-')), pages = []; dirs.push(data);
  const web = { docker: true, rating: 4.3, reviews: 71, opens: true, asked: 0, async before() {} }, browser = { pages, before: null, async pdf(html) { pages.push(html); await browser.before?.(); return Buffer.from(`%PDF-1.4 ${pages.length}`); } };
  const outside = { data, browser, google: { ready: async () => web.docker, runCell: async (q) => { web.asked++; await web.before(); return web.rating == null ? [] : [{ key: 'x', phone: web.phone, website: '', rating: web.rating, review_count: web.reviews, name: q.query }]; } },
    web: { readHtml: async (url) => (web.opens ? { html: '<meta name="viewport" content="width=device-width"><p>Hello</p>', url } : null) }, ...d.outside };
  const w = mailOffice({ only, ...d, outside }), call = (as, method, p, body) => w.tools.answer(as, method, new URL('http://localhost/api/reporter' + p), async () => JSON.stringify(body ?? {})).then(r => ({ code: r.code, ...r.data }));
  const get = (p, as = w.owner) => call(as, 'GET', p), post = (p, body, as = w.owner) => call(as, 'POST', p, body); w.clock.t = at('2026-12-01T11:00');
  const client = (more = {}, brand = RAJ) => { const id = w.person({ name: 'Sample Strength Gym', kind: 'Gym', website: 'https://strength.example', ...more }); web.phone = w.db.prepare(`SELECT value v FROM customer_contacts WHERE kind='phone' ORDER BY id DESC`).get().v; w.b.customers.setStatus(id, brand, 'client', w.owner); return id; };
  const jobs = (as = w.owner) => w.tools.today(as).filter(j => j.tool === 'reporter' && j.type === 'report'), rows = () => w.db.prepare('SELECT * FROM reports ORDER BY id').all(), row = (id) => w.db.prepare('SELECT * FROM reports WHERE id=?').get(id), files = () => fs.existsSync(path.join(data, 'reports')) ? fs.readdirSync(path.join(data, 'reports')) : [];
  const later = async (t) => { w.clock.t = typeof t === 'string' ? at(t) : w.clock.t + t; w.O.setSetting('inbox', { lastOkAt: w.clock.t }); await month(w.b); };
  const opened = async (as) => get(`/jobs/${jobs()[0].id.slice(5)}`, as), yes = (r, more = {}, as) => post(`/reports/${r.id}/approve`, { made: r.made, contactId: r.contacts[0]?.id, subject: r.subject, body: r.body, ...more }, as);
  // a client with a report that is due, looked at, and has its words
  const ready = async (more) => { const id = client(more); await later(0); await later('2027-01-01T10:00'); const r = await opened(); return { ...await post(`/reports/${r.id}`, { did: 'Kept the website running.' }), customer: id }; };
  return { ...w, data, web, browser, get, post, client, reports: jobs, rows, row, files, later, opened, yes, ready };
}

test('a month after someone becomes a client there is one report, with the first numbers and today\'s', async () => {
  const w = studio(), id = w.client(); await w.later(0); assert.equal(w.reports().length, 0); assert.equal(w.b.numbers.of(id, w.owner).filter(x => x.what === 'rating').length, 1, 'looked at on the first day');
  await w.later('2027-01-01T09:00'); assert.equal(w.reports().length, 0, 'not before 10'); w.web.rating = 4.1; w.web.reviews = 88; await w.later('2027-01-01T10:00'); await w.later(HOUR); await Promise.all([month(w.b), month(w.b)]); assert.equal(w.reports().length, 1); assert.equal(w.rows().length, 1);
  const r = await w.opened(), n = r.numbers; assert.deepEqual([n.rating.first.value, n.rating.now.value, n.rating.last, n.reviews.first.value, n.reviews.now.value], [4.3, 4.1, null, 71, 88]); assert.equal(n.rating.first.at, at('2026-12-01T11:00'));
  assert.match(r.html, /1 December 2026 to 1 January 2027/); assert.match(r.html, /<b>4\.3<\/b><small>1 December 2026<\/small>/); assert.match(r.html, /<b>4\.1<\/b><small>1 January 2027<\/small>/, 'a fall is shown like a rise'); assert.doesNotMatch(r.html, /Last report/); assert.equal((await w.opened()).id, r.id);
});
test('31 January is followed by 28 February', async () => { const w = studio(); w.clock.t = at('2027-01-31T15:00'); w.client(); await w.later(0); await w.later('2027-02-28T09:00'); assert.equal(w.reports().length, 0); await w.later('2027-02-28T10:00'); assert.equal(w.reports().length, 1); await w.later('2027-03-30T12:00'); assert.equal(w.rows()[0].month, '2027-02'); });
test('after three months with the PC off there is one report, not three', async () => { const w = studio(); w.client(); await w.later(0); await w.later('2027-04-20T10:00'); assert.deepEqual(w.rows().map(r => r.month), ['2027-04']); assert.equal(w.reports().length, 1); });

test('what could not be looked at says so, with what was known before, and is never a blank or a zero', async () => {
  const w = studio(); w.client(); await w.later(0); w.web.docker = false; w.web.opens = false; await w.later('2027-01-01T10:00'); const r = await w.opened();
  assert.deepEqual([r.numbers.rating.now.value, r.numbers.website.now.value], [null, null]); assert.match(r.numbers.rating.now.why, /Docker/); assert.match(r.numbers.website.now.why, /didn't answer/); assert.match(r.html, /Not checked on 1 January 2027/); assert.match(r.html, /Last known: 4\.3, on 1 December 2026/); assert.doesNotMatch(r.html, /undefined|null|NaN|>0</);
  // typed by a person, with the day
  assert.match((await w.post(`/reports/${r.id}`, { typed: { rating: '7', on: '2027-01-01' } })).error, /from 1 to 5/); assert.match((await w.post(`/reports/${r.id}`, { typed: { rating: '4.4', on: '2026-10-01' } })).error, /last month/); assert.match((await w.post(`/reports/${r.id}`, { typed: { on: '2027-01-01' } })).error, /Type/);
  const t = await w.post(`/reports/${r.id}`, { typed: { rating: '4,4', reviews: '1,204', on: '2026-12-31' } }, w.gita); assert.deepEqual([t.numbers.rating.now.value, t.numbers.reviews.now.value, t.numbers.rating.now.typed], [4.4, 1204, 'Sample 2']); assert.match(t.html, /<b>1204<\/b><small>31 December 2026/); assert.notEqual(t.made, r.made);
  // looked again: Google still closed keeps what a person typed. Open again wins
  assert.equal((await w.post(`/reports/${r.id}/look-again`)).numbers.rating.now.value, 4.4); w.web.docker = true; w.web.rating = 4.2; w.clock.add(HOUR); assert.equal((await w.post(`/reports/${r.id}/look-again`, {}, w.gita)).numbers.rating.now.value, 4.2);
});
test('no first numbers: the page says it does not know them', async () => { const w = studio(); w.web.docker = false; w.web.opens = false; w.client(); await w.later(0); await w.later('2027-01-01T10:00'); const r = await w.opened(); assert.equal(r.numbers.rating.first, null); assert.match(r.html, /Not known/); assert.match(r.html, /Not checked on/); assert.doesNotMatch(r.html, /Last known/); });
test('checks switched off: nothing is looked up, and it says why', async () => { const w = studio({ outside: { checksOff: true } }); w.client(); await w.later(0); await w.later('2027-01-01T10:00'); assert.equal(w.web.asked, 0); assert.match((await w.opened()).numbers.rating.now.why, /switched off/); });

test('the page is in the client\'s language, escapes every word, and has the brand on it', async () => {
  const w = studio(), r = await w.ready({ name: 'Sample <b>Gym</b> & Co', language: 'mr' }); assert.equal(r.lang, 'mr'); assert.match(r.html, /<html lang="mr">/); assert.match(r.html, /आम्ही काय केलं/); assert.match(r.html, /Sample &lt;b&gt;Gym&lt;\/b&gt; &amp; Co/); assert.match(r.html, /data:image\/png;base64/); assert.match(r.html, /Rajmudra Media/); assert.match(r.html, /1 जानेवारी,? 2027/);
  const x = await w.post(`/reports/${r.id}`, { did: '<script>alert(1)</script>\nSecond line', extras: [{ name: '<img src=x>', last: '', now: '14', from: 'Search Console' }] }); assert.doesNotMatch(x.html, /<script|<img src=x/); assert.match(x.html, /<br>Second line/); assert.match(x.html, /Search Console/); assert.doesNotMatch(x.html, /https?:\/\//, 'it loads nothing from outside');
  const m = studio(); m.client({}, MEET); await m.later(0); await m.later('2027-01-01T10:00'); const y = await m.opened(); assert.match(y.html, /Meeticulous/); assert.doesNotMatch(y.html, /https?:\/\/|<img/, 'a logo on a website is written as a name');
});

test('only the owner approves, only the page they saw, and it leaves once as that PDF', async () => {
  const w = studio(), r = await w.ready(); assert.deepEqual([w.reports()[0].mark, w.reports(w.gita)[0].mark], ['Look', 'Wait']); assert.equal((await w.yes(r, {}, w.gita)).code, 403); assert.match((await w.yes(r, { made: 'x' })).error, /changed since/); assert.match((await w.yes(r, { body: 'Other' })).error, /email was changed/); assert.equal(w.reports()[0].approve, true); assert.equal(w.reports(w.gita)[0].approve, undefined); assert.match(w.reports(w.gita)[0].line, /Waits for the owner/);
  const [a, b] = await Promise.all([w.yes(r), w.yes(r)]); assert.deepEqual([a, b].map(x => !!x.ok).sort(), [false, true]); assert.equal(w.files().length, 1); assert.doesNotMatch(w.browser.pages[0], /\/\*fonts\*\/|url\(\/fonts/); assert.match(w.browser.pages[0], /font-face/);
  assert.equal(w.reports().length, 0); const p = await w.get(`/reports/${r.id}/pdf`, w.gita); assert.match(p.src, /^data:application\/pdf;base64,/); await w.go(3); closeSent(w.b); assert.equal(w.box.out.length, 1); const m = w.box.out[0]; assert.equal(m.to, 'studio1@sample1.example'); assert.deepEqual((m.attachments ?? m.files).map(f => f.filename ?? f.as).filter(n => /pdf$/.test(n)), ['Report, 1 January 2027.pdf']);
  const s = w.row(r.id); assert.deepEqual([s.state, s.how, s.approved_by], ['sent', 'email', 1]); assert.equal(w.b.history.of(r.customer, w.owner).filter(h => h.what === 'report_sent').length, 1); closeSent(w.b); await month(w.b); assert.equal(w.reports().length, 0); assert.equal(w.b.next.open({ user: w.owner }).filter(x => x.tool === 'reporter').length, 0); assert.match((await w.post(`/reports/${r.id}`, { did: 'Other' })).error, /already/);
});
test('words changed while the PDF was made: nothing is approved', async () => { const w = studio(), r = await w.ready(); w.browser.before = () => w.post(`/reports/${r.id}`, { did: 'Something else.' }); assert.match((await w.yes(r)).error, /changed since/); assert.equal(w.row(r.id).state, 'draft'); assert.equal(w.files().length, 0); assert.equal(w.count('emails_out'), 0); });
test('no words, or an extra line without its number, is not approved', async () => {
  const w = studio(); w.client(); await w.later(0); await w.later('2027-01-01T10:00'); let r = await w.opened(); assert.match((await w.yes(r)).error, /what we did/); r = await w.post(`/reports/${r.id}`, { did: 'Kept it running.', extras: [{ name: 'Clicks', last: '10', now: '', from: 'Search Console' }] }); assert.match((await w.yes(r)).error, /Clicks/);
});
test('Undo within 10 seconds takes the email back, and a change of words after the yes does too', async () => {
  const w = studio(), r = await w.ready(), y = await w.yes(r); assert.ok(w.undo(y, w.owner).ok); assert.equal(w.row(r.id).state, 'draft'); await w.go(3); assert.equal(w.box.out.length, 0); assert.equal(w.reports().length, 1);
  const again = await w.opened(); assert.ok((await w.yes(again)).ok); const c = await w.post(`/reports/${r.id}`, { did: 'Better words.' }, w.gita); assert.equal(c.state, 'draft'); assert.equal(w.row(r.id).approved_by, null); await w.go(3); assert.equal(w.box.out.length, 0); await month(w.b); tidyUp(w.b); assert.ok(w.files().length <= 2);
});
test('without an address, or for a brand without a mailbox here, it is a file to send by hand', async () => {
  const w = studio(), r = await w.ready({ email: '' }); assert.deepEqual([r.byHand, r.contacts], [true, []]); assert.match(r.why, /No email address/); assert.ok((await w.yes(r, { byHand: true, contactId: undefined })).ok); assert.equal(w.count('emails_out'), 0); assert.match(w.reports()[0].line, /Send the PDF/); assert.ok((await w.get(`/reports/${r.id}/pdf`)).src);
  const s = await w.post(`/reports/${r.id}/sent-by-hand`, {}, w.gita); assert.ok(s.ok, s.error); assert.equal(w.row(r.id).how, 'by hand'); assert.equal(w.reports().length, 0); assert.ok(w.undo(s).ok); assert.equal(w.row(r.id).state, 'approved'); assert.equal(w.reports().length, 1); assert.equal(w.b.history.of(r.customer, w.owner).filter(h => h.what === 'report_sent').length, 0);
});
test('the second report has three columns, last month\'s promise, and last month\'s own lines', async () => {
  const w = studio(), r = await w.ready(), x = await w.post(`/reports/${r.id}`, { next: 'Answer every review.', extras: [{ name: 'Clicks', last: '10', now: '14', from: 'Search Console' }] }); assert.ok((await w.yes(x)).ok); await w.go(3); closeSent(w.b);
  w.web.rating = 4.6; await w.later('2027-02-01T10:00'); const s = await w.opened(); assert.deepEqual([s.numbers.rating.first.value, s.numbers.rating.last.value, s.numbers.rating.now.value], [4.3, 4.3, 4.6]); assert.match(s.html, /Last report/); assert.equal(s.promised, 'Answer every review.'); assert.deepEqual(s.extras, [{ name: 'Clicks', last: '14', now: '', from: 'Search Console' }]); assert.equal(s.did, '');
});
test('nobody finished it in a month: the words stay, the numbers are new, and there is still one', async () => { const w = studio(), r = await w.ready(); w.web.rating = 4.9; await w.later('2027-02-01T10:00'); assert.equal(w.rows().length, 1); const s = await w.opened(); assert.deepEqual([s.id, s.did, s.numbers.rating.now.value, w.row(r.id).month], [r.id, 'Kept the website running.', 4.9, '2027-02']); });
test('a report made by hand counts for that month, and skipping leaves the next month alone', async () => {
  const w = studio(), id = w.client(); await w.later(0); await w.later('2027-01-01T09:00'); w.step(id, { type: 'report', line: 'They asked for it', user: w.gita }); const r = await w.opened(w.gita); assert.equal(r.numbers, null); assert.ok((await w.post(`/reports/${r.id}/look-again`, {}, w.gita)).numbers); await w.later('2027-01-01T11:00'); assert.equal(w.rows().length, 1); assert.equal(w.reports().length, 1);
  const s = await w.post(`/reports/${r.id}/skip`, { reason: 'Closed for repairs' }, w.gita); assert.ok(s.ok); assert.equal(w.reports().length, 0); await w.later(DAY); assert.equal(w.reports().length, 0, 'not made again this month'); assert.ok(w.undo(s).error, 'too late'); await w.later('2027-02-01T10:00'); assert.equal(w.reports().length, 1);
});

test('a client from before the history gets one only after Start reports, and Stop closes what is open', async () => {
  const w = studio(), id = w.person({ name: 'Demo Old Client', website: 'https://old.example' }); w.db.prepare(`INSERT INTO customer_brands (customer_id,brand_id,status,changed_at) VALUES (?,1,'client',1) ON CONFLICT DO UPDATE SET status='client'`).run(id); await w.later(40 * DAY); assert.equal(w.count('report_clients'), 0);
  assert.equal((await w.get('/clients', w.gita)).rows[0].state, 'off'); assert.equal((await w.post(`/clients/${id}/start`, { brandId: RAJ }, w.gita)).code, 403); const s = await w.post(`/clients/${id}/start`, { brandId: RAJ }); assert.ok(s.ok, s.error); assert.match((await w.post(`/clients/${id}/start`, { brandId: RAJ })).error, /already/); assert.match((await w.post(`/clients/${id}/start`, { brandId: MEET })).error, /not a client/);
  const c = (await w.get('/clients')).rows[0]; assert.equal(c.state, 'on'); assert.ok(c.next > w.clock.t); await w.later(0); await w.later(c.next - w.clock.t); assert.equal(w.reports().length, 1);
  const stop = await w.post(`/clients/${id}/stop`, { brandId: RAJ }); assert.ok(stop.ok, stop.error); assert.equal(w.reports().length, 0); assert.ok(w.undo(stop, w.owner).ok); assert.equal(w.reports().length, 1); assert.ok((await w.post(`/clients/${id}/stop`, { brandId: RAJ })).ok); await w.later(65 * DAY); assert.equal(w.reports().length, 0);
  assert.ok((await w.post(`/clients/${id}/start`, { brandId: RAJ })).ok); await month(w.b); assert.equal(w.reports().length, 0, 'nothing for the months in between'); await w.later(32 * DAY); assert.equal(w.reports().length, 1);
});
test('a blocked client gets none, and neither the route nor SQL gets one out', async () => {
  const w = studio(), r = await w.ready(); w.browser.before = () => { w.b.dnc.block(r.customer, 'Asked us to stop', w.owner); }; const y = await w.yes(r); assert.match(y.error, /Never contact/); assert.equal(w.reports().length, 0); await w.later('2027-02-01T10:00'); assert.equal(w.rows().length, 1); assert.equal((await w.get('/clients')).rows.length, 0);
  assert.throws(() => w.db.prepare(`UPDATE reports SET state='approved', approved_by=1, approved_at=1, made_from='a', approved_for='a' WHERE id=?`).run(r.id), /never contact/); assert.throws(() => w.db.prepare(`INSERT INTO reports (action_id,customer_id,brand_id,month,created_at) VALUES (99,?,1,'2027-05',1)`).run(r.customer));
});
test('the database refuses a report nobody approved, a second one for a month, and other words after the yes', async () => {
  const w = studio(), r = await w.ready(), run = (sql, ...a) => () => w.db.prepare(sql).run(...a);
  assert.throws(run(`UPDATE reports SET state='sent' WHERE id=?`, r.id), /nobody approved/); assert.throws(run(`UPDATE reports SET state='approved', approved_by=1, approved_at=1, made_from='a', approved_for='b' WHERE id=?`, r.id), /nobody approved/); assert.throws(run(`INSERT INTO reports (action_id,customer_id,brand_id,month,created_at) VALUES (98,?,1,'2027-01',1)`, r.customer), /UNIQUE/); assert.throws(run(`INSERT INTO reports (action_id,customer_id,brand_id,month,state,created_at) VALUES (98,?,1,'2027-06','sent',1)`, r.customer), /draft/);
  await w.yes(r); assert.throws(run(`UPDATE reports SET did='x' WHERE id=?`, r.id), /other words/); assert.throws(run(`UPDATE reports SET numbers_json='{}' WHERE id=?`, r.id), /other words/);
});
test('an old copy put back asks again before anything is sent by hand', async () => { const w = studio(), r = await w.ready({ email: '' }); await w.yes(r, { byHand: true }); assert.equal(restored(w.db), 1); assert.equal(w.row(r.id).state, 'draft'); assert.equal(w.row(r.id).approved_by, null); });
test('a test email tells nobody it was sent, and the report waits again', async () => { const w = studio({ live: false }), r = await w.ready(); assert.equal(r.test, true); assert.ok((await w.yes(r)).ok); await w.go(3); closeSent(w.b); assert.equal(w.row(r.id).state, 'approved'); assert.equal((await w.opened()).state, 'draft'); assert.equal(w.b.history.of(r.customer, w.owner).filter(h => h.what === 'report_sent' && !h.test).length, 0); });

test('our week counts the shared history, for the owner only, and waits in Today from Saturday until someone looked', async () => {
  const w = studio(), id = w.client(), add = (what, t, more = {}) => { w.clock.t = at(t); const r = w.b.history.add({ customerId: id, brandId: RAJ, tool: 'mailer', what, text: 'x', user: w.gita, ...more }); assert.ok(!r?.error, r?.error); };
  add('email_sent', '2026-12-22T12:00'); for (let i = 0; i < 3; i++) add('email_sent', '2026-12-29T12:00'); add('reply', '2026-12-29T13:00'); add('quote_sent', '2026-12-30T12:00', { amountPaise: 1500000 }); add('paid', '2026-12-30T13:00', { amountPaise: 500000 }); w.clock.t = at('2027-01-01T12:00'); assert.equal((await w.get('/week', w.gita)).code, 403);
  const k = await w.get('/week'), of = (what) => k.rows.find(r => r.what === what); assert.deepEqual([of('email_sent').now.n, of('email_sent').last.n, of('email_sent').four.n, of('reply').now.n, of('quote_sent').now.paise, of('paid').now.paise, of('client').four.n], [3, 1, 0, 1, 1500000, 500000, 1]); assert.equal(of('email_sent').says, 'Too early to judge'); assert.equal(k.whole, false); assert.equal(k.began, w.b.history.since());
  const week = (as = w.owner) => w.tools.today(as).filter(j => j.type === 'week'); assert.equal(week().length, 0); w.clock.t = at('2027-01-02T09:00'); assert.equal(week().length, 1); assert.equal(week(w.gita).length, 0); await w.post('/week/seen'); assert.equal(week().length, 0); w.clock.t = at('2027-01-09T09:00'); assert.equal(week().length, 1);
});
test('settings: the hour, and whether team members may write', async () => {
  const w = studio(); assert.equal((await w.get('/settings', w.gita)).code, 403); assert.match((await w.post('/settings', { hour: 25, teamWrites: true })).error, /hour/); assert.ok((await w.post('/settings', { hour: 15, teamWrites: false })).ok); w.client(); await w.later(0); await w.later('2027-01-01T12:00'); assert.equal(w.reports().length, 0); await w.later('2027-01-01T15:00');
  const r = await w.opened(w.gita); assert.deepEqual(r.may, { approve: false, write: false }); assert.match((await w.post(`/reports/${r.id}`, { did: 'x' }, w.gita)).error, /Only the owner/); assert.ok(!(await w.post(`/reports/${r.id}`, { did: 'x' })).error);
});

test('Claude sees notes and numbers but no phone or address, and only offers words', async () => {
  const w = studio(), r = await w.ready(), claude = (n, a) => w.tools.claude.call(n, a); await w.post(`/reports/${r.id}`, { did: 'new timings, 3 photos. call 90000 12345', next: '' }); const l = await claude('reports_to_write'); assert.equal(l.reports.length, 1); assert.doesNotMatch(JSON.stringify(l), /90000|@sample/); assert.equal(l.reports[0].numbers.rating.now, 4.3);
  const id = l.reports[0].id, save = (did, next = '') => claude('save_report_words', { id, did, next });
  for (const [did, next, why] of [['We added timings because of demand.', '', /because of/], ['We added 7 photos.', '', /"7"/], ['We added timings. See https://x.example', '', /link/], ['We added timings.', 'We will call you.', /no note/], ['आम्ही वेळा लिहिल्या.', '', /English/], ['', '', /empty/]]) assert.match((await save(did, next)).error, why, did);
  assert.ok((await save('We added the new timings and 3 photos to the website.')).ok); const x = await w.opened(); assert.match(x.did, /call 90000/, 'the person\'s words stay'); assert.match(x.claude.did, /3 photos/); assert.equal(w.row(r.id).state, 'draft'); assert.equal((await claude('reports_to_write')).reports.length, 0, 'not asked for twice'); await w.post(`/reports/${r.id}`, { did: x.claude.did }); assert.equal((await w.opened()).claude, null);
});
test('what only Prospector knows is a plain reminder', async () => {
  const w = studio(), secret = w.prospect('sample.example'); w.b.customers.fill(); const c = w.of('prospector', secret); w.b.customers.setStatus(c, MEET, 'client', w.owner); await w.later(0); await w.later('2027-01-05T10:00'); assert.equal(w.rows().length, 0); assert.equal((await w.get('/clients')).rows.length, 0);
  const step = w.step(c, { type: 'report', brandId: MEET, user: w.owner }), j = w.reports().find(x => x.id === `step-${step}`); assert.equal(j.reminder, true); assert.match(j.why, /Only Prospector/); assert.match((await w.get(`/jobs/${step}`)).error, /Only Prospector/); assert.equal(w.reports(w.gita).length, 0);
});
test('switched off, its open report is a plain reminder and nothing is lost', async () => { const w = studio(), r = await w.ready(); w.tools.switchTool(w.owner, 'reporter', false); assert.equal(w.reports()[0].reminder, true); assert.equal((await w.get(`/jobs/${r.step.id}`)).code, 404); w.tools.switchTool(w.owner, 'reporter', true); assert.equal((await w.opened()).did, 'Kept the website running.'); });

// ---------- found by the review ----------
const put = (w, id, status) => assert.ok(moveStatus(w.b, id, RAJ, status, { user: w.owner, fix: true }).changed); // as in the old Leads screen
test('a typed number that was corrected before the report left is never remembered', async () => {
  const w = studio(); w.web.docker = false; const r = await w.ready({ email: '' }), type = async (reviews) => { const x = await w.post(`/reports/${r.id}`, { typed: { reviews, on: '2027-01-01' } }); return w.yes(x, { byHand: true }); };
  assert.ok((await type('1000')).ok); assert.ok((await type('100')).ok); const known = () => w.b.numbers.of(r.customer, w.owner).filter(x => x.what === 'reviews').map(x => x.value); assert.deepEqual(known(), []); const s = await w.post(`/reports/${r.id}/sent-by-hand`); assert.ok(s.ok, s.error); assert.deepEqual(known(), [100]); assert.ok(w.undo(s, w.owner).ok); assert.deepEqual(known(), []);
});
test('"Look again" says what could not be checked this time, also when it could this morning', async () => {
  const w = studio(), r = await w.ready(); assert.equal(r.numbers.rating.now.value, 4.3); w.clock.add(HOUR); w.web.opens = false; w.web.docker = false; const x = await w.post(`/reports/${r.id}/look-again`); assert.equal(x.numbers.website.now.value, null); assert.match(x.numbers.website.now.why, /didn't answer/); assert.equal(x.numbers.rating.now.value, null); assert.equal(x.numbers.rating.now.known.value, 4.3);
});
test('a typed number from before the last look is refused', async () => {
  const w = studio(), r = await w.ready(), x = await w.post(`/reports/${r.id}`, { typed: { rating: '4.4', on: '2026-12-10' } }); assert.equal(x.box, 'typed'); assert.match(x.error, /1 January 2027/); assert.equal((await w.opened()).numbers.rating.now.value, 4.3); const y = await w.post(`/reports/${r.id}`, { typed: { rating: '4.4', on: '2027-01-01' } }); assert.equal(y.numbers.rating.now.value, 4.4);
});
test('joining a duplicate or correcting the status keeps the first day, and whoever left and came back starts again', async () => {
  const w = studio(), first = () => w.db.prepare('SELECT since s, stopped_at x FROM report_clients ORDER BY since').all(), a = w.client(), day = w.clock.t; await w.later(0); await w.later('2027-03-10T10:00');
  put(w, a, 'interested'); w.clock.add(HOUR); put(w, a, 'client'); await w.later(0); assert.equal(first()[0].s, day);
  await w.later('2027-06-10T10:00'); w.web.rating = 3.8; const b2 = w.client({ name: 'Sample Strength Gym Two', website: 'https://two.example' }); await w.later(0); assert.ok(w.b.customers.join(b2, a, w.owner).ok); await w.later(0); assert.equal(w.b.customers.clients(w.owner)[0].since, day);
  put(w, b2, 'lost'); w.clock.add(DAY); put(w, b2, 'client'); assert.equal(w.b.customers.clients(w.owner)[0].since, day, 'a mistake, put right the next day');
  put(w, b2, 'lost'); w.clock.add(HOUR); assert.ok(w.b.customers.setStatus(b2, RAJ, 'client', w.owner).ok); assert.equal(w.b.customers.clients(w.owner)[0].since, day, 'also when it was put right on the page of the customer'); w.clock.add(DAY);
  put(w, b2, 'lost'); w.clock.add(20 * DAY); put(w, b2, 'client'); const back = w.clock.t; await w.later(0); assert.equal(w.b.customers.clients(w.owner)[0].since, back); assert.ok(first().some(x => x.s === back));
});
test('a correction of the status does not start reports that the owner stopped', async () => {
  const w = studio(), id = w.client(); await w.later(0); assert.ok((await w.post(`/clients/${id}/stop`, { brandId: RAJ })).ok); w.clock.add(HOUR); put(w, id, 'interested'); w.clock.add(HOUR); put(w, id, 'client'); await w.later(0); assert.equal((await w.get('/clients')).rows[0].state, 'stopped');
});
test('a draft whose job was closed before the day does not use up the month', async () => {
  const w = studio(), id = w.client(); await w.later(0); w.clock.t = at('2027-01-01T08:00'); const add = () => w.b.next.add({ type: 'report', customerId: id, brandId: RAJ, dueAt: w.clock.t, when: 'day', line: 'Report', user: w.owner }), s = add(); assert.ok((await w.opened()).id); w.b.next.done(s.id, 'done', w.owner); await w.later('2027-01-01T10:00'); assert.equal(w.reports().length, 1); assert.equal(w.rows().filter(r => r.state === 'draft').length, 1);
  w.b.next.done(Number(w.reports()[0].id.slice(5)), 'done', w.owner); await w.later(HOUR); assert.equal(w.reports().length, 0, 'closed after the day: a person said it is done'); w.clock.add(DAY); add(); assert.ok((await w.opened()).id);
});
test('a report sent late does not lose the next month', async () => {
  const w = studio(), r = await w.ready({ email: '' }); assert.ok((await w.yes(r, { byHand: true })).ok); await w.later('2027-02-01T10:00'); w.clock.t = at('2027-02-10T10:00'); assert.ok((await w.post(`/reports/${r.id}/sent-by-hand`)).ok); await w.later(HOUR); assert.deepEqual(w.rows().map(x => x.month), ['2027-01', '2027-02']); assert.equal(w.reports().length, 1);
});
test('two entries that were joined get one report for a month', async () => {
  const w = studio(), a = w.client({ email: '' }), c = w.client({ name: 'Sample Strength Gym Two', website: 'https://two.example', email: '' }); await w.later(0); await w.later('2027-01-01T10:00'); const did = (r) => w.post(`/reports/${r.id}`, { did: 'Kept the site running.' }), [one, two] = w.rows();
  assert.ok((await w.yes(await did(one), { byHand: true })).ok); assert.ok((await w.post(`/reports/${one.id}/sent-by-hand`)).ok); assert.ok(w.b.customers.join(a, c, w.owner).ok); assert.match((await w.yes(await did(two), { byHand: true })).error, /for this month already/);
});
test('the look rests only on what the whole team may see, and a client only Prospector knows gets no promise', async () => {
  const w = studio(), id = w.client({ website: null }), p = w.person({ name: 'Sample Private Gym', website: 'https://private.example' }); w.db.prepare(`UPDATE customers SET tool='prospector', joined_to=? WHERE id=?`).run(id, p); await w.later(0); await w.later('2027-01-01T10:00'); const r = await w.opened(); assert.match(r.numbers.website.now.why, /no website is known/); assert.ok(!w.b.numbers.of(id, w.owner).some(x => /private/.test(x.source)));
});
test('whoever came back starts without the old report, and a name with brackets can be approved', async () => {
  const w = studio(), r = await w.ready({ name: 'Sample Gym [Dharampeth]' }); assert.match(r.subject + r.body, /Sample Gym \(Dharampeth\)/); assert.ok((await w.yes(r)).ok); await w.go(3); closeSent(w.b); assert.equal(w.row(r.id).state, 'sent');
  w.clock.t = at('2027-06-01T10:00'); put(w, r.customer, 'lost'); w.clock.t = at('2027-06-10T10:00'); put(w, r.customer, 'client'); await w.later(0); await w.later('2027-07-10T10:00'); const x = await w.opened(); assert.equal(x.numbers.rating.last, null); assert.equal(x.numbers.from, at('2027-06-10T10:00'));
});
