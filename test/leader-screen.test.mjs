import test from 'node:test';
import assert from 'node:assert/strict';
import * as parts from '../base/ui/parts.mjs';
import { groupJobs, listHtml, nextJob } from '../base/ui/today.mjs';
import { backlinkRows, downloadUrl, duration, estimate, findCode, findJob, findsQuery, gapLine, quickFilter, quickOf, searchProblems, workLine } from '../tools/leader/rules.mjs';
import screen, { S, backlinksHtml, countsHtml, findHtml, list, repeatsHtml, rowsHtml, searchesHtml, work } from '../tools/leader/screen.mjs';

const row = (more = {}) => ({ key: 'maps/Sample Dental', name: 'Sample Dental', kind: 'Dentist', area: 'Sadar', rating: 4.5, reviews: 1200, grade: 'A', priority: 'P1', gaps: ['no_website', 'no_social', 'no_sitemap'], email: true, status: 'new', never: false, notFit: false, customerId: null, ...more });
const find = (more = {}) => row({ email: 'hello@example.com', phone: '90000 10001', whatsapp: 'https://wa.me/919000010001', website: '', webKind: 'none', webName: '', mapsUrl: 'https://maps.example/x', booking: '', hasBooking: 'UNKNOWN',
  address: 'Sample Road', score: 80, why: ['Strong rating'], say: 'Hello there', notes: '', foundAt: 0, seenAt: 0, search: { id: 1, name: 'Dentist' }, ...more });

test('the words under the search form', () => {
  assert.equal(estimate(['a', 'b', 'c'], ['d', 'e', 'f', 'g'], 40), '12 searches: 3 areas × 4 kinds of business, about 8 minutes');
  assert.equal(estimate(['a'], ['b'], null), '1 search: 1 area × 1 kind of business');
  assert.equal(estimate([], ['b'], 40), 'Write at least one area and one kind of business.');
  assert.equal(duration(20_000), 'less than a minute');
  assert.equal(duration(65 * 60_000), '1 hour 5 minutes');
});

test('the search form says which box is wrong', () => {
  const ok = { city: 'Sample City', areas: 'Sadar\n', kinds: 'Dentist', most: '30', hours: '' };
  assert.deepEqual(searchProblems(ok), {});
  assert.deepEqual(Object.keys(searchProblems({ ...ok, city: ' ', areas: '\n', most: '501', hours: '0' })), ['city', 'areas', 'most', 'hours']);
  assert.deepEqual(Object.keys(searchProblems({ ...ok, name: '' }, true)), ['name', 'hours']);
});

test('gaps, progress and rows in words', () => {
  assert.equal(gapLine(['no_website', 'no_social', 'no_sitemap']), 'No website, no social media and 1 more');
  assert.equal(gapLine(['ai_crawlers_blocked', 'new_thing']), 'AI search blocked, new thing');
  assert.equal(workLine('contacts', { on: true, done: 4, total: 10, found: 1 }), 'Looking: 4 of 10 websites done, found contact details for 1.');
  assert.equal(workLine('scoring', { on: false, done: 7, total: 7 }), 'Scored 7 finds.');
  assert.equal(workLine('scoring', null), '');
  const job = findJob(row());
  assert.equal(job.id, 'find-' + findCode('maps/Sample Dental'));
  assert.equal(job.group, 'new');
  assert.equal(job.line, 'Dentist in Sadar. No website, no social media and 1 more');
  assert.equal(findJob(row({ never: true, status: 'won' })).line.startsWith('Never contact'), true);
});

test('columns of a backlinks export', () => {
  const made = backlinkRows([['Page ascore', 'Source title', 'Source url', 'Target url', 'Anchor'], [12, 't', 'https://a.example/p', 'https://b.example', 'here'], [1, 't', '', '', '']]);
  assert.deepEqual(made.rows, [{ source_url: 'https://a.example/p', target_url: 'https://b.example', anchor: 'here', ascore: 12 }]);
  assert.match(backlinkRows([['Name'], ['x']]).error, /Source url/);
  assert.equal(backlinkRows([['Source url']]).error, 'That file has no rows.');
});

test('filters, quick filters and downloads', () => {
  const f = quickFilter({ q: 'a b', status: 'new', gap: 'thin', grade: 'A' }, 'first');
  assert.equal(quickOf(f), 'first');
  assert.equal(quickOf({ gap: 'thin' }), '');
  assert.equal(quickOf({}), 'all');
  assert.equal(findsQuery(f, 50), '?q=a+b&grade=A&priority=P1&status=new&offset=50');
  assert.equal(findsQuery({}), '');
  assert.equal(downloadUrl({ grade: 'B', priority: 'P2', status: 'won', webkind: 'own', webgroup: 'social', search: 3, email: '1' }, 'json'),
    '/api/gmaps/tw-export.json?tw_grade=B&tw_priority=P2&outreach=won&web_kind=own&web_group=social&job_id=3&email=1&shown=1');
});

test('the address of a find says nothing about the business', () => {
  const keys = ['maps/Sample Dental', 'Sample Dental|1 Sample Road', 'https://maps.example/?cid=1', '', ...Array.from({ length: 5000 }, (_, i) => 'Demo Salon ' + i)];
  const codes = keys.map(findCode); for (const c of codes) assert.match(c, /^[0-9a-z]{1,11}$/);
  assert.equal(new Set(codes).size, keys.length); assert.equal(findCode(keys[0]), codes[0]);
  const job = findJob(row()); assert.equal(job.key, 'maps/Sample Dental'); assert.equal(job.id, 'find-' + codes[0]);
});

test('the frame shows a tool\'s new ones in their own group, with the total, and goes on to the next', () => {
  const jobs = [findJob(row()), findJob(row({ key: 'b', name: 'Demo Salon' })), { id: 'step-1', tool: 'leader', group: 'today', title: 'Sample', dueAt: 0, when: 'day' }];
  assert.deepEqual(groupJobs(jobs).map(g => g.label), ['Today', 'New to check']);
  const html = listHtml(jobs, jobs[0], 'leader', 0, { new: 212 });
  assert.match(html, /New to check <span class="n">212<\/span>/);
  assert.ok(html.includes(`href="/leader/${jobs[0].id}"`)); assert.doesNotMatch(html, /href="[^"]*Sample/);
  assert.match(html, /4\.5 ★/);
  assert.equal(nextJob(jobs.slice(0, 2), jobs.slice(1, 2), jobs[0].id), jobs[1].id);
});

test('text from outside is escaped everywhere', () => {
  const bad = '"><img src=x onerror=alert(1)>';
  const f = find({ key: bad, name: bad, kind: bad, area: bad, address: bad, phone: bad, email: bad, website: 'javascript:alert(1)' + bad, mapsUrl: bad, booking: bad, whatsapp: bad, socials: [{ name: bad, url: bad }, { name: 'facebook', url: 'javascript:alert(1)' }], webName: bad, webKind: 'free_site', why: [bad], say: bad, notes: bad, gaps: [bad], grade: bad, search: { id: 1, name: bad } });
  const search = { id: 1, name: bad, city: bad, state: bad, done: 1, total: 2, now: bad };
  const all = [findHtml(parts, f), rowsHtml(parts, [row({ key: bad, name: bad, kind: bad, area: bad })], '', false),
    searchesHtml(parts, [search], { id: 1, kinds: [bad], areas: [{ name: bad }], failed: [{ area: bad, kind: bad, error: bad }] }),
    repeatsHtml(parts, [{ id: 1, name: bad, city: bad, hours: 2, on: true }]), countsHtml(parts, { kinds: [{ name: bad, n: 1 }] }),
    backlinksHtml(parts, [{ url: bad, domain: bad, state: bad, type: bad, name: bad, email: bad, phone: bad, authority: bad, why: bad }], 'score', 'desc')];
  for (const html of all) {
    assert.doesNotMatch(html, /<img/);
    assert.doesNotMatch(html, /href="javascript/);
  }
});

test('social accounts on a find: links, none found, or not checked', () => {
  const html = (socials, hasSocial) => findHtml(parts, find({ socials, hasSocial })), line = /<dt>Social media<\/dt><dd>(.*?)<\/dd>/s;
  const two = line.exec(html([{ name: 'facebook', url: 'https://facebook.com/demo' }, { name: 'instagram', url: 'https://instagram.com/demodental' }], 'YES'))[1];
  assert.match(two, /^<a [^>]*href="https:\/\/instagram\.com\/demodental"[^>]*rel="noopener noreferrer">Instagram<\/a>, <a [^>]*>Facebook<\/a>$/);
  assert.equal(line.exec(html([], 'NO'))[1], 'None found'); assert.equal(line.exec(html([], 'UNKNOWN'))[1], 'Not checked'); assert.equal(line.exec(html(undefined, undefined))[1], 'Not checked');
});
test('a find: Keep first, facts in words, and not checked is never "no"', () => {
  const html = findHtml(parts, find());
  assert.match(html, /class="btn go" data-a="keep">Keep</);
  assert.match(html, /Not a fit/);
  assert.match(html, /href="tel:9000010001"/);
  assert.match(html, /href="https:\/\/wa\.me\/919000010001" rel="noopener noreferrer" target="_blank"/);
  assert.match(html, /<dt>Online booking<\/dt><dd>Not checked</);
  assert.match(findHtml(parts, find({ grade: null, gaps: [], phone: '', email: '' })), /<p class="s">Not checked<\/p>/);
  assert.match(findHtml(parts, find({ phone: '', email: '' })), /<dt>Email<\/dt><dd>Not found</);
});

test('never contact has no Keep, call, WhatsApp or copy; hidden has Put back; kept opens the customer', () => {
  const never = findHtml(parts, find({ never: true }));
  assert.doesNotMatch(never, /data-a="keep"|tel:|wa\.me|data-a="copy"|What to say/);
  assert.match(never, /Never contact/);
  const hidden = findHtml(parts, find({ notFit: true }));
  assert.match(hidden, /Put back/);
  assert.doesNotMatch(hidden, /data-a="keep"/);
  const kept = findHtml(parts, find({ customerId: 4 }));
  assert.match(kept, /href="\/customers\/4"/);
  assert.doesNotMatch(kept, /data-a="keep"|data-a="no"/);
});

// a page made of one element, enough for what work() does with it
async function open(answers = {}) {
  const sent = [], asked = [], el = { isConnected: true, innerHTML: '', querySelector: () => null };
  const ctx = { parts: { ...parts, waiting: () => () => {}, ask: o => asked.push(o), toast: () => {} }, api: async () => find(),
    act: async (path, body) => { sent.push([path, body]); return answers[path.split('/').at(-1)] ?? { ok: true }; } };
  S.typed = {};
  await work(el, { key: 'maps/Sample Dental' }, ctx);
  const click = (a, v) => el.onclick({ target: { closest: () => ({ dataset: { a, v } }) } });
  return { el, sent, asked, click };
}

test('what the buttons of a find send', async () => {
  const { sent, asked, click } = await open();
  await click('keep'); await click('no'); await click('putback');
  const at = '/api/leader/finds/maps%2FSample%20Dental';
  assert.deepEqual(sent, [[at + '/keep', {}], [at + '/no', {}], [at + '/back', {}]]);
  assert.equal(asked.length, 0);
});

test('a find we may already have asks which one it is', async () => {
  const { sent, asked, click } = await open({ keep: { error: 'Which one is it?', matches: [{ id: 3, name: 'Sample <Dental>', area: 'Sadar' }] } });
  await click('keep');
  assert.match(asked[0].body, /Sample &lt;Dental&gt;, Sadar/);
  assert.match(asked[0].body, /None of these/);
  for (const v of ['3', 'new']) await asked[0].onYes({ querySelector: () => ({ value: v }) });
  assert.deepEqual(sent.slice(1).map(x => x[1]), [{ customerId: 3 }, { asNew: true }]);
});

test('the rows of the tool page come from /new, and a failure is said', async () => {
  assert.deepEqual(await list({ api: async () => ({ error: 'No answer.' }) }), { jobs: [], error: 'No answer.' });
  const got = await list({ api: async path => (assert.equal(path, '/api/leader/new'), { rows: [row()], total: 60 }) });
  assert.equal(got.total, 60);
  assert.equal(got.jobs[0].key, 'maps/Sample Dental');
  assert.equal(screen.list, list);
  assert.equal(screen.views.find(v => v.id === 'bring').owner, true);
});
