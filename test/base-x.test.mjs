// The connection to X in the base: what reading costs, what is kept for posts, and that it shares Poster's sign-in without getting in its way.
import { test } from 'node:test';
import assert from 'node:assert';
import { makeBase } from '../base/base.mjs';
import { money, saveMoney, spend } from '../base/x.mjs';
import { allTools, makeTools } from '../base/tools.mjs';
import { addDraft, approve } from '../tools/poster/posts.mjs';
import { fakeX } from './helpers/fake-x.mjs';
import { makeWorld } from './helpers/outreach.mjs';

const OWNER = { id: 1, role: 'owner' }, MIN = 60_000, HOUR = 60 * MIN, MEET = 2, RAJ = 1, WHO = { tool: 'listener', atMost: 10 }, ist = (s) => Date.parse(`${s}:00+05:30`);
const SEARCH = `/2/tweets/search/recent?query=${encodeURIComponent('sample words')}&max_results=10&tweet.fields=author_id,created_at`, { found } = await allTools();
const some = (n) => Array.from({ length: n }, (_, i) => ({ id: String(7000 + i), text: `Sample post ${i}`, author_id: '5', created_at: '2027-01-04T04:00:00.000Z' }));
// The base with Poster beside it, and a pretend X. The brand's account is connected
async function world({ connect = ['brand'], keys = { xId: 'the-id', xSecret: 'the-secret' }, now = ist('2027-01-04T10:00') } = {}) {
  const w = makeWorld({ now }), x = fakeX(); x.now = w.clock.now; x.feed = () => some(10);
  const outside = { secrets: () => keys, callback: 'http://127.0.0.1:5178/x-callback', xSend: x.send }, tools = makeTools({ O: w.O, found: found.filter(f => f.id === 'poster'), now: w.clock.now, outside }), b = tools.base;
  w.db.prepare(`INSERT INTO users (id,username,name,pass_hash,role) VALUES (1,'owner','Olive Owner','x','owner')`).run();
  for (const v of connect) { x.who = v === 'brand' ? 'meeticulous' : 'sndatarkar'; assert.equal((await b.outside.finishX({ state: new URL(b.x.link.startConnect(v, OWNER).url).searchParams.get('state'), code: 'good-code' })).ok, true); }
  const rows = () => w.db.prepare('SELECT voice, post_id, usd FROM poster_costs ORDER BY id').all().map(r => ({ ...r })), reads = () => x.calls.filter(c => /search\/recent|mentions/.test(c.url)).length;
  return { ...w, x, tools, b, rows, reads, used: () => money(w.O).used, read: (path = SEARCH, o = WHO) => b.x.read(MEET, path, o) };
}

test('reading gives the posts, and counts each one under the brand', async () => {
  const w = await world(), before = w.used(); w.x.feed = () => some(7); const r = await w.read(); assert.equal(r.posts.length, 7); assert.equal(r.usd, 0.035); assert.equal(Math.round((w.used() - before) * 1000), 35); assert.deepEqual(w.rows().at(-1), { voice: 'brand', post_id: null, usd: 0.035 });
  w.x.feed = () => []; const none = await w.read(); assert.deepEqual([none.posts, none.usd], [[], 0]); assert.equal(w.rows().length, 2, 'nothing came, so nothing is kept');
});
test('mentions are asked for with the number of the brand\'s own account', async () => {
  const w = await world(); w.x.mentions = some(2); const r = await w.read('/2/users/:me/mentions?max_results=5', { tool: 'listener', atMost: 5 }); assert.equal(r.posts.length, 2); assert.match(w.x.calls.at(-1).url, /\/2\/users\/22\/mentions/);
});
test('the most it can cost is saved before X is asked, so a closed app never pays without counting', async () => {
  const w = await world(), before = w.used(); let during; w.x.during = async (at) => { if (at.includes('search')) during = w.used(); }; w.x.feed = () => some(3); await w.read();
  assert.equal(Math.round((during - before) * 1000), 50); assert.equal(Math.round((w.used() - before) * 1000), 15);
});
test('an answer that got lost counts as paid, and one that X refused or never heard doesn\'t', async () => {
  for (const [how, usd, words] of [[(x) => { x.broken = 'ECONNRESET'; }, 0.05, /didn't answer/], [(x) => { x.no = { status: 503 }; }, 0.05, /503/], [(x) => { x.down = true; }, 0, /reached/], [(x) => { x.no = { status: 429 }; }, 0, /wait/], [(x) => { x.no = { status: 402 }; }, 0, /credit/], [(x) => { x.no = { status: 401, body: { title: 'Unauthorized' } }; }, 0, /401: Unauthorized/], [(x) => { x.no = { status: 200, body: {} }; }, 0.05, /can't be read/]]) {
    const w = await world(), before = w.used(); how(w.x); const r = await w.read(); assert.match(r.error, words); assert.equal(r.usd, usd, r.error); assert.equal(Math.round((w.used() - before) * 1000), usd * 1000, r.error); assert.equal(w.b.x.connected(MEET), true, 'a refused read never ends the sign-in that posts need');
  }
});
test('what posts need until the end date is never read away', async () => {
  const w = await world(); // 4 January to 31 March are 87 days, with at most 3 posts a day for each account: 87 x 6 x $0.02 = $10.44, and $0.25 aside
  const left = (usd) => { w.db.exec('DELETE FROM poster_costs'); spend(w.O, 22 - usd, { at: 1 }); }; left(10.69 + 0.05); assert.equal((await w.read()).posts.length, 10);
  left(10.69 + 0.049); const calls = w.x.calls.length, no = await w.read(); assert.match(no.error, /kept for your posts/); assert.equal(w.x.calls.length, calls, 'X was never asked'); assert.equal(w.used(), 11.261);
  w.O.setSetting('poster', { limits: { founder: 2, brand: 3 } }); assert.ok((await w.read()).posts, 'fewer posts a day need less'); w.O.setSetting('poster', { limits: { founder: 3, brand: 3 } });
  left(1); w.tools.switchTool(OWNER, 'poster', false); assert.ok((await w.read()).posts, 'with Poster switched off nothing is kept'); left(0.049); assert.match((await w.read()).error, /used up/);
});
test('two reads at once can\'t spend the same money', async () => {
  const w = await world(); w.db.exec('DELETE FROM poster_costs'); spend(w.O, 22 - 10.69 - 0.05, { at: 1 }); const both = await Promise.all([w.read(), w.read()]); assert.equal(both.filter(r => r.posts).length, 1); assert.equal(w.reads(), 1);
});
test('it says why it can\'t read', async () => {
  const none = await world({ connect: [], keys: {} }); assert.match((await none.read()).error, /X_CLIENT_ID/); const w = await world({ connect: ['founder'] }); assert.match((await w.read()).error, /@meeticulous is not connected/); assert.equal(w.reads(), 0);
  const v = await world(); assert.match((await v.b.x.read(RAJ, SEARCH, WHO)).error, /not connected/); v.clock.t = ist('2027-04-01T00:10'); assert.match((await v.read()).error, /end date/); assert.ok(saveMoney(v.O, { until: '2027-04-30', budget: 40 }, OWNER, v.clock.t).ok); assert.ok((await v.read()).posts);
  v.O.setSetting('toolsOff', ['listener']); assert.match((await v.read()).error, /switched off/);
});
test('nothing but the two lists of posts can be asked for', async () => {
  const w = await world(); for (const path of ['/2/tweets', '/2/users/me?a=b', '@evil.example/2/tweets/search/recent?query=a', '/2/tweets/search/recent?query=a&expansions=author_id', '/2/users/5/mentions?max_results=5', SEARCH + '&%65xpansions=author_id', SEARCH + '&x=\n&expansions=author_id', SEARCH + '&expansion\ts=author_id', SEARCH + '&max_results=10', SEARCH.replace('=10', '=11'), SEARCH.replace('=10', '=1e2'), SEARCH.replace('&max_results=10', '')]) await assert.rejects(w.read(path), /not something to read/, path);
  for (const o of [{ tool: 'listener' }, { atMost: 5 }, { tool: 'listener', atMost: 0 }]) await assert.rejects(w.read(SEARCH, o), /not something to read/); assert.equal(w.reads(), 0); assert.equal(w.rows().length, 1, 'only the sign-in');
});
test('a tool that is switched off while the sign-in is renewed reads nothing', async () => {
  const w = await world(), before = w.used(); w.clock.add(3 * HOUR); w.x.during = async (at) => { if (at.includes('token')) w.O.setSetting('toolsOff', ['listener']); };
  const r = await w.read(); assert.match(r.error, /switched off/); assert.deepEqual([r.usd, w.reads(), w.used()], [0, 0, before]);
});
test('a saved number that nobody can read stops reading', async () => {
  for (const [k, v] of [['poster_money', { budget: 'abc' }], ['poster_money', { until: 'rubbish' }], ['poster', { limits: { founder: 3 } }]]) { const w = await world(); w.O.setSetting(k, v); assert.ok((await w.read()).error, JSON.stringify(v)); assert.equal(w.reads(), 0); }
});
test('reading works while posting is off, and the switch of posting stays as it is', async () => {
  const w = await world(); assert.equal(w.b.x.link.state().on, false); assert.ok((await w.read()).posts); assert.equal(w.b.x.link.state().on, false);
});
test('reading and posting at the same moment renew the sign-in once, and the post goes out once', async () => {
  const w = await world(); w.b.x.link.set({ on: true, since: 0 }); const p = addDraft(w.O, { voice: 'brand', lane: 'planned', kind: 'joke', text: 'A sample line' }, { now: w.clock.t }); assert.ok(approve(w.O, p.id, {}, OWNER, w.clock.t).ok);
  w.db.prepare('UPDATE poster_posts SET at=? WHERE id=?').run(w.clock.t + 3 * HOUR, p.id); w.clock.add(3 * HOUR); const [, r] = await Promise.all([w.tools.runJobs(), w.read()]); assert.equal(r.posts.length, 10);
  assert.equal(w.x.calls.filter(c => /grant_type=refresh_token/.test(c.body)).length, 1); assert.deepEqual(w.x.posts.map(q => q.text), ['A sample line']); assert.equal(w.b.x.connected(MEET), true);
});
test('a sign-in that X no longer accepts is the same for both', async () => {
  const w = await world(); w.clock.add(3 * HOUR); w.x.codes.clear(); assert.match((await w.read()).error, /did not accept/); assert.equal(w.b.x.connected(MEET), false); assert.equal(w.rows().length, 1, 'X was never asked for posts'); assert.match(w.b.x.whyNot(MEET, WHO), /not connected/);
});
test('the sign-in, the budget and the costs stay where the version before finds them', async () => {
  const w = await world(); await w.read(); const a = w.O.getSetting('poster_x').accounts.brand; assert.deepEqual(Object.keys(a).sort(), ['expires', 'id', 'name', 'sealed']); assert.equal(w.db.prepare('SELECT COUNT(*) n FROM poster_costs').get().n, 2);
  saveMoney(w.O, { budget: 30 }, OWNER, w.clock.t); assert.equal(w.O.getSetting('poster_money').budget, 30); assert.doesNotMatch(JSON.stringify(w.db.prepare('SELECT * FROM settings').all()), /access-\d|refresh-\d|the-secret/);
  const later = makeBase(w.O, w.clock.now, { secrets: () => ({ xId: 'the-id', xSecret: 'the-secret' }), xSend: w.x.send }); assert.match(later.x.whyNot(MEET, WHO), /Poster hasn't started/); later.x.keep('poster', () => 0); assert.ok((await later.x.read(MEET, SEARCH, WHO)).posts, 'and a restart needs no new sign-in');
});
