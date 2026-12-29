import test from 'node:test';
import assert from 'node:assert/strict';
import * as parts from '../base/ui/parts.mjs';
import { badBox, buttons, calendarHtml, card, filterPosts, S, jobPosts, peopleHtml, ready, settingsBody } from '../tools/poster/screen.mjs';

const post = (more = {}) => ({ id: 1, voice: 'founder', kind: 'story', text: 'Sample post', length: 11, version: 'a', status: 'draft', state: 'needs', confirm: [], warnings: [], check: null, at: null, when: null, ...more });
const x = { accounts: { founder: { connected: true }, brand: { connected: false } } };
const names = (p, owner) => buttons(p, { owner, x }).map(b => b[0]);
const env = { parts, owner: true, name: 'Socket', x, rate: 93, now: 0 };

test('Approve all takes only drafts with nothing to read or tick', () => {
  const list = [post({ id: 1 }), post({ id: 2, check: { wrong: 'no' } }), post({ id: 3, check: { sensitive: 'money' } }), post({ id: 4, confirm: ['a'] }),
    post({ id: 5, confirm: ['a'], check: { facts: [{ holds: true }] } }), post({ id: 6, status: 'approved' }), post({ id: 7, state: 'problem' })];
  assert.deepEqual(ready(list).map(p => p.id), [1, 5]);
});

test('each state has the buttons of the owner, and a team member only reads, edits, marks and enters results', () => {
  const approved = post({ status: 'approved', state: 'going' }), out = post({ status: 'posted', state: 'posted', postedAt: 1 });
  assert.deepEqual(names(post(), true), ['approve', 'edit', 'retime', 'skip', 'hold']);
  assert.deepEqual(names(post(), false), ['edit']);
  assert.deepEqual(names(approved, true), ['copy', 'openx', 'posted', 'retime', 'back', 'skip', 'hold']);
  assert.deepEqual(names(approved, false), ['copy', 'openx', 'posted']);
  assert.deepEqual(names(post({ status: 'approved', state: 'sent', postingAt: 1 }), true), ['copy', 'openx', 'posted', 'back']);
  assert.ok(names(post({ held: true, state: 'onx' }), true).includes('release'));
  assert.ok(!names(post({ voice: 'brand' }), true).includes('hold'), 'an account that is not connected');
  assert.deepEqual(names(out, false), ['numbers']);
  assert.deepEqual(names(post({ status: 'skipped', state: 'dropped' }), true), []);
  assert.equal(buttons(post(), { owner: true, x, ticked: false })[0][3], true, 'Approve waits for the ticks');
});

test('words from a post are escaped, in the card and in the calendar', () => {
  const bad = '<img src=x onerror=alert(1)>"', p = post({ text: bad, confirm: [bad], firstReply: bad, picture: bad, xError: bad, dropped: bad,
    source: { name: bad, url: 'javascript:alert(1)', date: bad }, check: { wrong: bad, facts: [] }, when: Date.parse('2026-12-29T10:00:00+05:30') });
  const html = card(p, env) + calendarHtml({ from: '2026-12-28', today: '2026-12-29', accounts: { founder: '@sample', brand: '@demo' }, free: {}, posts: [p], attention: [p], unplaced: [], auto: {}, x: { on: true, problem: bad },
    money: { used: 1, budget: 2, rate: 93 }, notes: [{ id: 1, text: bad, from: 'Listener', link: 'javascript:alert(1)', canRemove: true }], notesThisWeek: 1, last: { kind: 'round', startedAt: 0, saved: 1, reason: bad, failed: [bad] } }, env);
  assert.doesNotMatch(html, /<img|href="javascript/);
  assert.match(html, /&lt;img/);
  assert.match(html, /From Listener/);
});

test('filters by account and by posts, and the two gathered jobs share nothing', () => {
  const list = ['posted', 'going', 'checking', 'onx', 'needs', 'problem', 'sent', 'missing', 'dropped'].map((state, id) => post({ id, state, voice: id % 2 ? 'brand' : 'founder' }));
  const states = (acc, show) => filterPosts(list, acc, show).map(p => p.state);
  assert.deepEqual(states('both', 'coming'), ['going', 'checking', 'onx']);
  assert.deepEqual(states('both', 'needs'), ['needs', 'problem', 'sent', 'missing']);
  assert.deepEqual(states('brand', 'needs'), ['problem', 'missing']);
  assert.equal(states('both', 'all').length, 9);
  assert.deepEqual(jobPosts(list, 'poster-problems').map(p => p.state), ['problem', 'sent', 'missing']);
  assert.equal(jobPosts(list, 'poster-posts').length, 6);
});

test('the open post stays open when it moves to another part of the calendar', () => {
  const j = { from: '2026-12-28', today: '2026-12-29', attention: [], unplaced: [], notes: [], notesThisWeek: 0, free: {}, last: null, money: { used: 0, budget: 1, rate: 93 }, x: { on: true }, auto: {}, accounts: { founder: '@a', brand: '@b' } };
  const p = post({ status: 'approved', state: 'going', when: Date.parse('2026-12-30T12:00:00Z') });
  S.cur = { id: 1, at: 'top' };
  assert.equal(calendarHtml({ ...j, posts: [p] }, env).match(/data-card="1"/g)?.length, 1);
  assert.equal(S.cur.at, 'day2026-12-30');
  assert.equal(calendarHtml({ ...j, posts: [{ ...p, status: 'skipped', state: 'dropped' }] }, env).match(/data-card="1"/g)?.length, 1, 'a stopped post stands at the top');
  S.cur = null;
});

test('settings boxes become what the server takes, and a refusal finds its box', () => {
  const v = { 'ps-fa': '@sample', 'ps-ba': 'demo', 'ps-fl': '3', 'ps-bl': '30', 'ps-ft': '9:00 Planned\n\n11:00 any', 'ps-bt': '', 'ps-rules': 'r', 'ps-facts': ' ', 'ps-search': 'a\n b \n', 'ps-dates': '' };
  const b = settingsBody(v);
  assert.deepEqual(b.times.founder, [{ time: '9:00', lane: 'planned' }, { time: '11:00', lane: 'any' }]);
  assert.deepEqual(b.searches, ['a', 'b']);
  assert.equal(badBox('An account name looks like @name.', v), 'ps-ba');
  assert.equal(badBox('The daily limit is a number from 1 to 20.', v), 'ps-bl');
  assert.equal(badBox("Brand rules and product facts can't be empty.", v), 'ps-facts');
  assert.equal(badBox('One of these is too long.', v), '');
});

test('what strangers wrote about themselves on X is shown as text, with the cost and who was left out', () => {
  const f = { word: 'book.example', at: 1, usd: 0.3, most: 0.3, more: true, quiet: 2, elsewhere: 0, list: [{ username: 'sample_1', name: '<img src=x>', bio: '<script>x</script>', link: '', location: '', followers: 1200, lastAt: Date.now(), weekly: 9, where: 'both' }] };
  const html = peopleHtml(parts, f, 93, Date.now()); assert.doesNotMatch(html, /<script>|<img/); assert.match(html, /1 person with .*₹27\.90.*2 left out/); assert.match(html, /1,200 followers/); assert.match(html, /Find more \(up to ₹27\.90\)/);
  assert.equal(peopleHtml(parts, { at: 0 }, 93, 0), ''); assert.match(peopleHtml(parts, { ...f, list: [], more: false }, 93, Date.now()), /Nobody with/);
});
