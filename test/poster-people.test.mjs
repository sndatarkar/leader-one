// Finding people on X by a word in their bio or the link on their profile: who is kept, what it costs, and when it stops.
import { test } from 'node:test';
import assert from 'node:assert';
import { makeWorld } from './helpers/outreach.mjs';
import { fakeX } from './helpers/fake-x.mjs';
import { money, saveMoney } from '../tools/poster/budget.mjs';
import { people } from '../tools/poster/people.mjs';
import { makeX } from '../tools/poster/x.mjs';

const OWNER = { id: 1, role: 'owner' }, DAY = 86_400_000, NOW = Date.parse('2026-12-29T06:30:00Z');
const idAt = (t, n = 0) => String((BigInt(t - 1288834974657) << 22n) + BigInt(n)); // X puts the time in a post's number
let n = 0;
const person = (o = {}) => { const id = String(1000 + ++n); return { id, username: `sample_${id}`, last: idAt(NOW - DAY), followers: 100, posts: 1040, ...o }; };
async function world(list = [], { connect = true } = {}) {
  const w = makeWorld({ now: NOW }), x = fakeX(); x.now = w.clock.now; x.people = list;
  const app = makeX({ O: w.O, secret: () => ({ xId: 'the-id', xSecret: 'the-secret' }), send: x.send, now: w.clock.now, callback: 'http://127.0.0.1:5178/x-callback' });
  if (connect) { x.who = 'sndatarkar'; assert.equal((await app.finishConnect({ state: new URL(app.startConnect('founder', OWNER).url).searchParams.get('state'), code: 'good-code' })).ok, true); }
  const before = money(w.O).used, find = (word = 'book.example', more) => app.find({ word, more }, OWNER);
  return { ...w, x, app, find, seen: () => people(w.O), cost: () => Math.round((money(w.O).used - before) * 1000) / 1000, asked: (what) => x.calls.filter(c => c.at === `GET /2/${what}`) };
}

test('finds the word in the bio, and in the link of people who shared it this week', async () => {
  const bio = person({ bio: 'Coach. book.example/a' }), link = person({ bio: 'Designer', link: 'https://book.example/b', shared: idAt(NOW - 2 * DAY) }), only = person({ bio: 'Writer', link: 'https://other.example', shared: idAt(NOW - DAY, 1) });
  const w = await world([bio, link, only]); assert.deepEqual(await w.find(), { ok: true });
  const { list, elsewhere } = w.seen(); assert.deepEqual(list.map(p => [p.username, p.where]), [[bio.username, 'bio'], [link.username, 'link']]); assert.equal(elsewhere, 1, 'shared it, but it is not on the profile');
  assert.equal(list[0].bio, 'Coach. book.example/a', 'the real address, not the short one X shows'); assert.equal(list[1].link, 'https://book.example/b');
});
test('someone found both ways is in the list once', async () => {
  const p = person({ bio: 'book.example/a', link: 'https://book.example/a', shared: idAt(NOW - DAY) }), w = await world([p]); await w.find();
  assert.deepEqual(w.seen().list.map(q => q.where), ['both']);
});
test('people quiet for two weeks and closed accounts are left out, and the most followed come first', async () => {
  const quiet = person({ bio: 'book.example', last: idAt(NOW - 15 * DAY) }), never = person({ bio: 'book.example', last: undefined }), closed = person({ bio: 'book.example', closed: true }), small = person({ bio: 'book.example', followers: 5 }), big = person({ bio: 'book.example', followers: 9000, last: idAt(NOW - 13 * DAY) });
  const w = await world([quiet, never, closed, small, big]); await w.find(); const s = w.seen();
  assert.deepEqual(s.list.map(p => p.username), [big.username, small.username]); assert.equal(s.quiet, 3);
  assert.equal(s.list[1].lastAt, NOW - DAY); assert.equal(s.list[1].weekly, 10, '1040 posts in 104 weeks');
});
test('every profile and post is paid for, and written down', async () => {
  const w = await world([...Array.from({ length: 12 }, () => person({ bio: 'book.example' })), person({ link: 'https://book.example', shared: idAt(NOW) })]); await w.find();
  assert.equal(w.cost(), 0.165); assert.equal(w.seen().usd, 0.165); assert.equal(w.asked('users/search').length, 1); // 10 people and their last post, 1 post and its writer
});
test('Find more goes on where it stopped, and ends when X has no more', async () => {
  const w = await world(Array.from({ length: 12 }, () => person({ bio: 'book.example' }))); await w.find(); assert.equal(w.seen().list.length, 10); assert.equal(w.seen().more, true);
  await w.find('book.example', true); assert.equal(w.seen().list.length, 12); assert.equal(w.seen().more, false); assert.equal(w.asked('tweets/search/recent').length, 1, 'the search that was finished is not paid for again');
  const calls = w.x.calls.length; assert.ok((await w.find('book.example', true)).error); assert.equal(w.x.calls.length, calls);
});
test('the same word on the same day goes on, so the list is not lost and nobody is paid for twice', async () => {
  const w = await world(Array.from({ length: 12 }, () => person({ bio: 'book.example' }))); await w.find(); await w.find(); assert.equal(w.seen().list.length, 12);
  const cost = w.cost(); assert.match((await w.find()).error, /no more/); assert.equal(w.cost(), cost); assert.equal(w.seen().list.length, 12);
  w.clock.add(DAY + 1); await w.find(); assert.equal(w.seen().list.length, 10, 'a day later it starts again');
});
test('it stops after six looks at one word', async () => {
  const w = await world(Array.from({ length: 100 }, () => person({ bio: 'book.example' }))); for (let i = 0; i < 6; i++) assert.equal((await w.find('book.example', i > 0)).error, undefined);
  assert.equal(w.seen().more, false); assert.match((await w.find('book.example', true)).error, /6/); assert.equal(w.seen().list.length, 60);
});
test('it never goes over the budget', async () => {
  const w = await world([person({ bio: 'book.example' })]); saveMoney(w.O, { budget: 1 }, OWNER, NOW); w.O.setSetting('poster_money', { ...w.O.getSetting('poster_money', {}), used: 0.75 });
  assert.match((await w.find()).error, /budget/); assert.equal(w.asked('users/search').length, 0);
});
test('a word X could read as something else is refused before anything is paid', async () => {
  const w = await world(); for (const word of ['', 'ab', 'a"b" OR c', 'x'.repeat(51), null, 7]) assert.ok((await w.find(word)).error, String(word)); assert.equal(w.asked('users/search').length, 0);
});
test('a plain word looks only in bios', async () => {
  const w = await world([person({ bio: 'I coach people' })]); await w.find('coach'); assert.equal(w.seen().list.length, 1); assert.equal(w.asked('tweets/search/recent').length, 0);
});
test('when X refuses, it says why and keeps what was found before', async () => {
  const w = await world(Array.from({ length: 12 }, () => person({ bio: 'book.example' }))); await w.find();
  w.x.no = { status: 402 }; assert.match((await w.find('book.example', true)).error, /credit/); assert.equal(w.seen().list.length, 10); assert.equal(w.seen().more, true);
  w.x.down = true; assert.match((await w.find('book.example', true)).error, /reached/); w.x.down = false; assert.deepEqual(await w.find('book.example', true), { ok: true }); assert.equal(w.seen().list.length, 12);
});
test('without a connected account it says so', async () => {
  const w = await world([], { connect: false }); assert.match((await w.find()).error, /Connect/);
});
test('two clicks pay once, and the sign-in is not renewed twice at the same time', async () => {
  const w = await world([person({ bio: 'book.example' })]); w.app.switchOn(true, OWNER); w.clock.add(3 * 3_600_000);
  const [a, b] = await Promise.all([w.find(), w.find(), w.app.run()]); assert.deepEqual(a, { ok: true }); assert.ok(b.error);
  assert.equal(w.asked('users/search').length, 1); assert.equal(w.x.calls.filter(c => /grant_type=refresh_token/.test(c.body)).length, 1); assert.equal(w.app.view().accounts.founder.connected, true);
});
