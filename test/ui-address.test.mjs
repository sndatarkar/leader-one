// The rules for addresses, used by the page and by the server
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PAGES, TOOL_IDS, address, inView, isPage, parse, settle, takes } from '../base/ui/address.mjs';

const IDS = ['mailer', 'leader', 'poster'];
test('an address is read part by part', () => {
  assert.deepEqual(parse('/'), { page: 'today', sub: '' });
  assert.deepEqual(parse('/nonsense/3'), { page: 'today', sub: '' });
  assert.deepEqual(parse('/customers/12'), { page: 'customers', sub: '12' });
  assert.deepEqual(parse('/caller/a%20b'), { page: 'caller', sub: 'a b' });
  assert.deepEqual(parse('/leader/a%2Fb'), { page: 'leader', sub: 'a/b' });
  assert.deepEqual(parse('/today/%'), { page: 'today', sub: '%' });
  assert.deepEqual(parse('/mailer/'), { page: 'mailer', sub: '' });
  assert.equal(parse('/adder', ['adder']).page, 'adder');
  assert.deepEqual(parse('/customers/3/'), { page: 'customers', sub: '3' });
  for (const same of ['#mailer/sent', 'mailer/sent', '/mailer/sent']) assert.deepEqual(parse(same), { page: 'mailer', sub: 'sent' });
  for (const sub of ['reply-214', 'a/b', 'a b', '%', 'नाव?#']) assert.deepEqual(parse(address('mailer', sub)), { page: 'mailer', sub });
  assert.equal(address('today'), '/today');
  assert.equal(address('mailer', 'sent', 'm12'), '/mailer/sent/m12');
  assert.deepEqual(parse('/mailer/sent/m12'), { page: 'mailer', sub: 'sent/m12' });
});
test('a thing on a page of a tool belongs to that page', () => {
  const sent = { id: 'sent', opens: true }, works = { id: 'works' };
  for (const [view, sub, want] of [[sent, 'sent', true], [sent, 'sent/m12', true], [sent, 'sentence', false], [sent, 'done/m12', false], [sent, '', false], [works, 'works', true], [works, 'works/3', false]]) assert.equal(inView(view, sub), want, sub);
});
test('only our own pages count as pages', () => {
  for (const yes of ['/', '/today', '/setup', '/mailer', '/mailer/', '/mailer/sent', '/leader/a%2Fb', '/settings/brands', '/mailer/a..b', '/mailer/.a']) assert.equal(isPage(yes, IDS), true, yes);
  for (const no of ['', 'mailer', '//example.com', '/\\example.com', 'https://example.com', '/mailer//example.com', '/mailer\\x', '/mailer/x\r\nSet-Cookie: a=b', '/mailer?x=1', '/mailer#x', '/old', '/api/me', '/api', '/tools/mailer/screen.mjs', '/x-callback', '/admin/lists', '/caller', '/Mailer', '/constructor', '/mailer/../old', '/mailer/..', '/mailer/.', '/mailer/%2e%2e/old', '/mailer/.%2E/api/logout', '/mailer/x/%2E/y', '/mailer/' + 'x'.repeat(600), undefined, null, 5, ['/today']])
    assert.equal(isPage(no, IDS), false, String(no));
});
test('every old address leads to its page', () => {
  const to = hash => settle('/', hash);
  assert.deepEqual(['#dashboard', '#people', '#prospects-import', '#poster-week', '#poster-posted', '#poster-settings', '#emails', '#replies', '#mail-settings', '#leads', '#scrape', '#backlinks'].map(to),
    ['/today', '/settings/people', '/prospector/bring', '/poster/calendar', '/poster/results', '/settings/poster', '/mailer', '/mailer', '/settings/mailer', '/leader/all', '/leader/searches', '/leader/bring']);
  assert.deepEqual(['', '#', '#today', '#nonsense', '#mailer/sent', '#customers/301', '#setup', '#caller/a%2Fb'].map(to), ['/today', '/today', '/today', '/today', '/mailer/sent', '/customers/301', '/setup', '/caller/a%2Fb']);
  assert.equal(settle('/mailer/sent', '#leads'), '/mailer/sent', 'only at / does a hash say where to go');
  assert.equal(settle('/adder', '', ['adder']), '/adder');
});
test('a plain click on our own link changes the page, and the rest is the browser\'s', () => {
  const at = 'http://localhost:5178/mailer', link = (href, more = {}) => ({ href: new URL(href, at).href, target: '', download: false, ...more }), plain = { button: 0 };
  assert.equal(takes(plain, link('/customers/3'), at, IDS), 'go');
  assert.equal(takes(plain, link('/mailer'), at, IDS), 'stay');
  for (const key of ['ctrlKey', 'metaKey', 'shiftKey', 'altKey']) assert.equal(takes({ button: 0, [key]: true }, link('/customers/3'), at, IDS), '', key);
  assert.equal(takes({ button: 1 }, link('/customers/3'), at, IDS), '');
  assert.equal(takes({ button: 0, defaultPrevented: true }, link('/customers/3'), at, IDS), '');
  for (const l of [link('/old'), link('/api/gmaps/tw-export.csv'), link('/admin/lists'), link('https://example.com/mailer'), link('http://localhost:9999/mailer'), link('mailto:a@example.com'), link('/customers/3', { target: '_blank' }), link('/customers/3', { download: true })])
    assert.equal(takes(plain, l, at, IDS), '', l.href);
});
test('no link and no code goes by # any more', () => {
  const root = path.join(import.meta.dirname, '..'), dirs = ['base/ui', ...fs.readdirSync(path.join(root, 'tools')).map(t => 'tools/' + t)];
  const files = dirs.flatMap(d => fs.readdirSync(path.join(root, d)).filter(f => f.endsWith('.mjs')).map(f => `${d}/${f}`));
  const names = [...PAGES, ...TOOL_IDS].join('|'), old = [new RegExp(`['"\`]#(${names})(?=['"\`/$])`), /href(=\\?|: ?)["'`]#(\$|['"`] ?\+)/, /go\(['"`]#/];
  for (const s of ["href: '#settings/brands'", 'href="#${esc(t.id)}"', "href: '#' + at", "ctx.go('#' + r.tool.id)", 'here = `#customers/${id}`']) assert.ok(old.some(re => re.test(s)), 'the check itself: ' + s);
  assert.ok(files.length > 25);
  for (const f of files) {
    const text = fs.readFileSync(path.join(root, f), 'utf8');
    for (const re of old) assert.equal(text.match(re)?.[0], undefined, f);
    if (f !== 'base/ui/frame.mjs') assert.doesNotMatch(text, /location\.hash|hashchange/, f);
  }
});
