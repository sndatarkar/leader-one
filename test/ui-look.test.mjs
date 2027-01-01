// The colours, the words of the band and the menu. No browser and no server.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TOOL_IDS } from '../base/ui/address.mjs';
import { barHtml, menuHtml, pagesOf, startOf, tabsHtml } from '../base/ui/menu.mjs';
import { DONE, band, own, row } from '../base/ui/parts.mjs';
import { WHAT } from '../base/history.mjs';
import { bandLine, bandTitle, doneHtml, firstDue, lateLine, listHtml, neighbours, tilesHtml, total } from '../base/ui/today.mjs';

const BAD = '"><img src=x onerror=alert(1)>';

// ---------- colours ----------
const css = fs.readFileSync(new URL('../base/ui/style.css', import.meta.url), 'utf8');
const names = (text) => Object.fromEntries([...text.matchAll(/--([\w-]+):([^;}]+)/g)].map(m => [m[1], m[2].trim()]));
const block = (start) => { const i = css.indexOf(start); assert.ok(i >= 0, start); return names(css.slice(i + start.length, css.indexOf('}', i))); };
const light = block(':root{'), dark = { ...light, ...block(':root[data-theme=dark]{') };
const auto = { ...light, ...block(':root:not([data-theme=light]){') };
const rgb = (h) => (h.length === 4 ? [...h.slice(1)].map(x => parseInt(x + x, 16)) : [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
const mix = (a, b, part) => rgb(a).map((v, i) => v * part + rgb(b)[i] * (1 - part));
const bright = (c) => c.map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((n, v, i) => n + v * [.2126, .7152, .0722][i], 0);
const contrast = (a, b) => { const [x, y] = [a, b].map(c => bright(typeof c === 'string' ? rgb(c) : c)).sort((p, q) => q - p); return (x + .05) / (y + .05); };

test('words are strong enough on every ground they stand on, in light and dark', () => {
  assert.match(css, /--tint:color-mix\(in srgb,var\(--c\) 15%,var\(--mix\)\)/);
  for (const [look, t] of [['light', light], ['dark', dark], ['dark, as this PC', auto]]) for (const id of ['socket', ...TOOL_IDS]) {
    const word = t[id + '-w'], tint = mix(t[id], t.mix, .15), row = mix(t[id], t.sheet, .2);
    for (const [what, a, b] of [['words on white', word, t.sheet], ['words on the tint', word, tint], ['words on the band', t[id + '-i'], t[id + '-b']],
      ['the second line on the tint', t.soft, tint], ['the second line on the open row', t.soft, row], ['late on the open row', t.late, row]]) assert.ok(contrast(a, b) >= 4.5, `${look}, ${id}, ${what}: ${contrast(a, b).toFixed(2)}`);
  }
  assert.deepEqual(auto, dark); // both ways to dark give the same
});

test('a tool gives its four colours', () => {
  assert.equal(own('mailer'), '--c:var(--mailer);--cw:var(--mailer-w);--b:var(--mailer-b);--bi:var(--mailer-i)');
  assert.match(own('socket'), /--c:var\(--socket\)/);
  assert.doesNotMatch(own('"><img'), /img/);
});

// ---------- the count and the words of the band ----------
const job = (id, group, more = {}) => ({ id, group, tool: 'mailer', title: id, ...more });

test('a score of 0 stands in the row, because it was scored', () => {
  assert.match(row({ href: '/x', mark: 0, title: 'Sample' }), /class="mk">0</);
  for (const mark of ['', null, undefined]) assert.doesNotMatch(row({ href: '/x', mark, title: 'Sample' }), /class="mk"/);
});

test('a row that stands for 12 counts as 12, everywhere', () => {
  assert.equal(total([job('a', 'late'), job('b', 'approve', { count: 12 }), job('c', 'today', { count: 'x' }), job('d', 'today', { count: -3 })]), 15);
  assert.match(listHtml([job('b', 'approve', { count: 12 })], undefined, 'mailer', 0), /Waiting for your approval <span class="n">12</);
});

test('on the page of a tool a row says in one short word what it is, and on Today it has the face of its tool', () => {
  const jobs = [job('a', 'today', { mark: 'Reply' }), job('b', 'today', { mark: '<b>longer than six' }), job('c', 'today')], here = listHtml(jobs, undefined, 'mailer', 0);
  assert.match(here, /<span class="mk">Reply<\/span>/); assert.match(here, /<span class="mk">&lt;b&gt;lon<\/span>/);
  assert.equal(here.match(/class="mk"/g).length, 2, 'no word: no box'); assert.doesNotMatch(here, /class="mod"/);
  const all = listHtml(jobs, undefined, 'today', 0); assert.equal(all.match(/class="mod"/g).length, 3); assert.doesNotMatch(all, /class="mk"/);
});

test('the band says how many, and never "nothing" when it does not know', () => {
  const words = ['email waits for you', 'emails wait for you'];
  assert.equal(bandTitle({ n: 1, words }), '1 email waits for you');
  assert.equal(bandTitle({ n: 1200, words }), '1,200 emails wait for you');
  assert.equal(bandTitle({ n: 2 }), '2 things wait here'); // a tool without words of its own
  assert.equal(bandTitle({ n: 0, words }), 'Nothing waits here');
  assert.equal(bandTitle({ n: 0, words, none: 'Nothing waits for you' }), 'Nothing waits for you');
  assert.equal(bandTitle({ n: 0, words, failed: true }), 'The list did not load');
  assert.equal(bandTitle({ n: 3, words, failed: true }), 'The list did not load');
  assert.equal(bandLine({ job: 'Writes emails' }), 'Writes emails');
  assert.equal(bandLine({ note: '3 of 20 sent today', job: 'Writes emails' }), '3 of 20 sent today');
  assert.equal(bandLine({ note: '3 of 20 sent today', job: 'Writes emails', folded: 7 }), '3 of 20 sent today. 7 more stand folded below');
  assert.equal(bandLine({ job: 'Writes emails.', folded: 1 }), '1 more stands folded below');
});

test('Previous and Next follow the list', () => {
  const jobs = [job('later', 'later'), job('a', 'late'), job('fold', 'folded', { folded: 'Quiet' }), job('b', 'today')];
  assert.deepEqual(['a', 'b', 'later', 'fold', 'gone'].map(id => neighbours(jobs, id)), [['', 'b'], ['a', 'later'], ['b', 'fold'], ['later', ''], ['', '']]);
});

test('the band has one heading that says the tool too, and escapes what it is given', () => {
  const html = band({ tool: 'mailer', name: 'Mailer', at: 'Sent', title: 'Sent', line: 'What has left', button: '<button>x</button>' });
  assert.equal(html.match(/<h1/g).length, 1);
  assert.match(html, /<h1 tabindex="-1"><span class="sr">Mailer: <\/span>Sent<\/h1>/);
  assert.match(html, /class="face" aria-hidden="true"/);
  assert.doesNotMatch(band({ tool: 'mailer', name: 'Mailer', title: 'x', face: false }), /class="face"/);
  assert.notEqual(band({ tool: 'mailer', name: 'Mailer', title: 'x', asleep: true }), band({ tool: 'mailer', name: 'Mailer', title: 'x' }));
  assert.doesNotMatch(band({ tool: BAD, name: BAD, at: BAD, title: BAD, line: BAD }), /<img/);
  const low = band({ tool: 'socket', name: 'Settings', low: true });
  assert.match(low, /<h1 tabindex="-1">Settings<\/h1>/); assert.doesNotMatch(low, /class="face"/);
});

const WORDS = { leader: ['find to check', 'finds to check'], prospector: ['person to check', 'people to check'], listener: ['question to answer', 'questions to answer'], poster: ['post waits for you', 'posts wait for you'],
  mailer: ['email waits for you', 'emails wait for you'], caller: ['call to make', 'calls to make'], maker: ['sample to look at', 'samples to look at'], quoter: ['quote to look at', 'quotes to look at'], reporter: ['report to look at', 'reports to look at'] };
test('each tool with work says what its work is called', async () => {
  for (const id of TOOL_IDS.filter(id => fs.existsSync(new URL(`../tools/${id}`, import.meta.url)))) { const { default: screen } = await import(`../tools/${id}/screen.mjs`); assert.deepEqual(screen.band, WORDS[id], id); assert.equal(!!screen.noJobs, !WORDS[id], id); }
});

// ---------- the menu ----------
const run = () => {};
const SCREENS = {
  mailer: { start: { name: 'Write email', run }, views: [{ id: 'write', name: 'To write' }, { id: 'sent', name: 'Sent' }, { id: 'money', name: 'Money', owner: true }, { id: 'secret', name: 'Secret', hidden: true }] },
  poster: { start: { name: 'Write post', owner: true, run }, views: [{ id: 'calendar', name: 'Calendar' }] },
  reminder: { noJobs: true, views: [{ id: 'message', name: 'Tonight\'s message' }] },
};
const state = (more = {}) => ({
  name: 'Demo App', user: { name: 'Demo Olive' }, owner: true, brands: [{ id: 1, name: 'Sample' }], brand: 0, screens: SCREENS, page: 'mailer', sub: '', folded: false, open: false,
  tools: [['mailer', 'Talk'], ['poster', 'Find'], ['caller', 'Talk'], ['reminder', 'Keep']].map(([id, group]) => ({ id, name: id[0].toUpperCase() + id.slice(1), group, on: id !== 'gone' })),
  jobs: [job('a', 'approve', { count: 12 }), job('b', 'later'), job('c', 'late', { tool: 'caller' })], ...more,
});
const said = (pages) => pages.map(p => `${p.name} ${p.href}`);

test('the pages of a tool: To do first, then its own, and only what this person may see', () => {
  assert.deepEqual(said(pagesOf('mailer', SCREENS.mailer, true)), ['To do /mailer', 'To write /mailer/write', 'Sent /mailer/sent', 'Money /mailer/money']);
  assert.deepEqual(said(pagesOf('mailer', SCREENS.mailer, false)), ['To do /mailer', 'To write /mailer/write', 'Sent /mailer/sent']);
  assert.deepEqual(said(pagesOf('reminder', SCREENS.reminder, true)), ['Tonight\'s message /reminder']);
  assert.deepEqual(pagesOf('caller', undefined, true), []); // its screen did not load
  assert.equal(startOf(SCREENS.poster, true).name, 'Write post');
  assert.equal(startOf(SCREENS.poster, false), undefined);
  assert.equal(startOf(undefined, true), undefined);
});

const current = (html) => [...html.matchAll(/<a class="su"[^>]*aria-current="page"[^>]*>([^<]*)/g)].map(m => m[1]);
test('the menu opens one tool, and marks the page you are on', () => {
  const html = menuHtml(state());
  assert.equal(html.match(/class="su"/g).length, 4); // Mailer's only
  assert.deepEqual(current(html), ['To do']);
  assert.deepEqual(current(menuHtml(state({ sub: 'reply-214' }))), ['To do']); // a job is open
  assert.deepEqual(current(menuHtml(state({ sub: 'sent' }))), ['Sent']);
  assert.deepEqual(current(menuHtml(state({ sub: 'secret' }))), []); // a hidden page is none of them
  assert.deepEqual(current(menuHtml(state({ page: 'reminder' }))), ['Tonight&#39;s message']);
  assert.doesNotMatch(menuHtml(state({ page: 'today' })), /class="su"/);
  assert.match(menuHtml(state({ page: 'settings' })), /href="\/settings"[^>]*aria-current="page"/);
});

test('the numbers in the menu, and who sleeps', () => {
  const html = menuHtml(state());
  assert.match(html, /href="\/mailer"[^>]*>.*?<span class="sr">, 12 waiting<\/span><\/a>.*?<em class="n" aria-hidden="true">12</);
  assert.match(html, /href="\/today"[^>]*>.*?, 13 waiting/);
  assert.match(html, /href="\/caller"[^>]*>.*?, 1 waiting/); // its screen did not load, and it is still there
  assert.doesNotMatch(html, /href="\/poster"[^>]*>(?:(?!<\/a>).)*waiting/);
});

test('the + has the name of the action, and is not there for who may not', () => {
  const add = (html, id) => html.match(new RegExp(`<button[^>]*data-a="start" data-v="${id}"[^>]*>`))?.[0];
  assert.match(add(menuHtml(state()), 'mailer'), /aria-label="Write email"/);
  assert.match(add(menuHtml(state()), 'poster'), /aria-label="Write post"/);
  assert.equal(add(menuHtml(state({ owner: false })), 'poster'), undefined);
  assert.equal(add(menuHtml(state()), 'caller'), undefined);
});

test('a tool that is off is not in the menu, and names are never markup', () => {
  const s = state(); s.tools[1].on = false;
  assert.doesNotMatch(menuHtml(s), /href="\/poster"/);
  const bad = menuHtml(state({ name: BAD, user: { name: BAD }, brands: [{ id: 1, name: BAD }], tools: [{ id: 'mailer', name: BAD, group: 'Talk', on: true }], screens: { mailer: { start: { name: BAD, run }, views: [{ id: BAD, name: BAD }] } } }));
  assert.doesNotMatch(bad, /<img/);
});

test('folded, every icon keeps its name, and says it as a tip', () => {
  const html = menuHtml(state({ folded: true }));
  for (const name of ['Today', 'Customers', 'Mailer', 'Caller', 'Settings']) assert.match(html, new RegExp(`<a[^>]*title="${name}"[^>]*>(?:(?!</a>).)*<span class="t">${name}</span>`), name);
  assert.match(html, /id="fold"[^>]*aria-label="Open the menu"/);
  assert.match(menuHtml(state()), /id="fold"[^>]*aria-label="Fold the menu"/);
  assert.doesNotMatch(menuHtml(state()), /<a[^>]*title=/);
});

test('the pages as tabs, and the bar of a phone', () => {
  const tabs = tabsHtml('mailer', 'Mailer', SCREENS.mailer, 'sent', true);
  assert.match(tabs, /<nav class="subs" aria-label="Pages of Mailer">/);
  assert.equal(tabs.match(/<a /g).length, 4);
  assert.match(tabs, /href="\/mailer\/sent" aria-current="page"/);
  assert.equal(tabsHtml('reminder', 'Reminder', SCREENS.reminder, '', true), ''); // one page needs no tabs
  const bar = barHtml(state());
  assert.match(bar, /id="tools"[^>]*aria-expanded="false"[^>]*>.*Mailer/s);
  assert.match(barHtml(state({ page: 'today', open: true })), /id="tools"[^>]*aria-expanded="true"[^>]*>.*Tools/s);
  assert.match(barHtml(state({ page: 'today' })), /href="\/today" aria-current="page"/);
  assert.match(bar, /data-a="search"/);
});

// ---------- Today ----------
const TOOLS = [['leader', 'Leader'], ['prospector', 'Prospector'], ['mailer', 'Mailer'], ['caller', 'Caller']].map(([id, name]) => ({ id, name, on: true }));

test('a tile for each tool that has due work, with the same number as the menu', () => {
  const jobs = [job('a', 'late'), job('b', 'approve', { count: 12 }), job('c', 'later', { tool: 'caller' }), job('d', 'folded', { tool: 'caller' }), job('e', 'today', { tool: 'quoter' })];
  const html = tilesHtml(jobs, [...TOOLS, { id: 'quoter', name: 'Quoter', on: false }]);
  assert.equal(html.match(/<a /g).length, 1); assert.match(html, /href="\/mailer"/); assert.match(html, /<b class="n">13<\/b>/);
  assert.equal(tilesHtml([job('c', 'later')], TOOLS), '');
  assert.ok(!tilesHtml(jobs, [{ id: 'mailer', name: BAD, on: true }]).includes('<img'));
});

test('the first due job, and how many are late', () => {
  assert.equal(firstDue([job('c', 'later'), job('b', 'today'), job('a', 'late')]).id, 'a');
  assert.equal(firstDue([job('c', 'later'), job('d', 'folded')]), undefined);
  assert.deepEqual([[], [job('a', 'late')], [job('a', 'late', { count: 3 }), job('b', 'late'), job('c', 'today')]].map(lateLine), ['', '1 is late', '4 are late']);
});

test('done today has words for everything the history knows, and is honest about what it does not', () => {
  assert.deepEqual(Object.keys(DONE).sort(), [...WHAT].sort());
  const two = doneHtml({ done: { email_sent: 2, call: 1 } }, TOOLS);
  assert.match(two, /2 emails sent/); assert.match(two, /1 call</); assert.match(two, /Prospector and Leader are not counted here/);
  assert.match(doneHtml({ done: {} }, TOOLS), /Nothing yet/);
  assert.match(doneHtml({ done: {} }, TOOLS.filter(t => t.id !== 'prospector')), /Leader is not counted here/);
  assert.match(doneHtml({ done: {} }, TOOLS.map(t => (t.id === 'leader' ? { ...t, on: false } : t))), /Prospector is not counted here/);
  assert.doesNotMatch(doneHtml({ done: {} }, TOOLS.slice(2)), /not counted|Prospector|Leader/);
  const failed = doneHtml({ error: BAD }, TOOLS); assert.match(failed, /did not load/); assert.doesNotMatch(failed, /Nothing yet|<img/);
  for (const what of ['never', 'lost', 'quote_no', 'note']) assert.doesNotMatch(doneHtml({ done: { [what]: 1 } }, TOOLS), /class="lg/, what); // bad news has no face
  assert.match(doneHtml({ done: { call: 1 } }, TOOLS), /class="lg/);
  assert.match(doneHtml({ done: { something_new: 4 } }, TOOLS), /4 other things/);
});
