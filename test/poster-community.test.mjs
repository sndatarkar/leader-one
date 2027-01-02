import { test } from 'node:test';
import assert from 'node:assert';
import { createHmac } from 'node:crypto';
import { makeWorld, upgrade } from './helpers/outreach.mjs';
import { community, makeCommunity, switchCommunity } from '../tools/poster/community.mjs';
import { addDraft, approve, editPost, markPosted, calendar, skip } from '../tools/poster/posts.mjs';
import { makePosterTools } from '../tools/poster/claude.mjs';

const OWNER = { id: 1 }, MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, KEY = 'k'.repeat(40), URL = 'https://meeticulous.com/community/p/x';
let n = 0;
// Friday 25 December 2026, 9:00 in India. The founder's times are 9:30, 12:30, 15:30, 18:30 and 21:30.
function world({ on = true, key = KEY } = {}) {
  const w = makeWorld({ now: Date.parse('2026-12-25T03:30:00Z') }), now = w.clock.now, sent = [], reply = { status: 201, body: { ok: true, url: URL } };
  const sender = makeCommunity({ O: w.O, secret: () => key, now, send: async (url, o) => { sent.push({ url, ...o, ...JSON.parse(o.body) }); if (reply.down) throw new Error('down'); return new Response(JSON.stringify(reply.body), { status: reply.status }); } });
  if (on) assert.deepEqual(switchCommunity(w.O, true, KEY, OWNER, now()), { ok: true });
  const draft = (o = {}) => { const r = addDraft(w.O, { voice: 'founder', lane: 'planned', kind: 'joke', text: `Line number ${++n}`, ...o }, { now: now() }); assert.equal(r.error, undefined); return r.id; };
  const at = async (hhmm, day = 25) => { w.clock.t = Date.parse(`2026-12-${day}T${hhmm}:00+05:30`); const before = sent.length; await sender.run(); return sent.slice(before).map(s => Number(s.key.split('-')[1])); };
  return { ...w, now, sent, reply, sender, draft, at, row: (id) => w.db.prepare('SELECT * FROM poster_posts WHERE id=?').get(id) };
}

test('facts to check and brand posts wait; the rest go, one at each time', async () => {
  const w = world(), fact = w.draft({ confirm: ['He paid ₹500'] }), brand = w.draft({ voice: 'brand' }), a = w.draft(), b = w.draft();
  assert.deepEqual(await w.at('09:29'), []);
  assert.deepEqual(await w.at('09:30'), [a]);
  for (const t of ['09:31', '12:29']) assert.deepEqual(await w.at(t), [], t);
  assert.deepEqual(await w.at('12:30'), [b]);
  assert.deepEqual(await w.at('15:30'), []);
  assert.equal(approve(w.O, fact, { confirmed: [0] }, OWNER, w.now()).ok, true); approve(w.O, brand, {}, OWNER, w.now());
  assert.deepEqual(await w.at('15:31'), [fact]);
  assert.deepEqual(await w.at('18:30'), [], 'nothing twice, and never the brand');
  assert.equal(w.row(a).status, 'draft', 'it still needs approval for X'); assert.equal(w.row(a).community_url, URL);
});
test('skipped, old, later and faulty drafts stay out; today\'s and approved ones go first', async () => {
  const w = world(), skipped = w.draft(), spare = w.draft(), later = w.draft({ day: '2026-12-26' }), missed = w.draft({ day: '2026-12-24' }), planned = w.draft({ day: '2026-12-25' }), okd = w.draft(), long = w.draft({ day: '2026-12-25' });
  skip(w.O, skipped, 'not us', OWNER); approve(w.O, okd, {}, OWNER, w.now()); editPost(w.O, long, { text: 'a'.repeat(281) }, OWNER, w.now());
  assert.deepEqual([...await w.at('09:30'), ...await w.at('12:30'), ...await w.at('15:30'), ...await w.at('18:30')], [okd, planned, spare]);
  assert.deepEqual(await w.at('09:30', 26), [later]); assert.equal(w.row(missed).community_at, null);
  const old = w.draft(); w.clock.add(2 * DAY); assert.deepEqual(await w.at('21:30', 28), []); assert.equal(w.row(old).community_at, null);
});
test('switching on sends nothing at once, times missed are not made up for, and off sends nothing', async () => {
  const w = world({ on: false }), a = w.draft(), b = w.draft();
  assert.deepEqual(await w.at('16:00'), []);
  switchCommunity(w.O, true, KEY, OWNER, w.now()); assert.deepEqual(await w.at('16:01'), []);
  assert.deepEqual([...await w.at('22:00'), ...await w.at('22:01')], [a], '18:30 and 21:30 both passed: one post');
  switchCommunity(w.O, false, KEY, OWNER, w.now()); assert.deepEqual(await w.at('09:30', 26), []); assert.equal(w.row(b).community_at, null);
  assert.match(switchCommunity(w.O, true, '', OWNER, w.now()).error, /COMMUNITY_WEBHOOK_SECRET/); assert.ok(switchCommunity(w.O, 'yes', KEY, OWNER, w.now()).error);
});
test('a post marked as posted on X goes without waiting, but not one from before the switch', async () => {
  const w = world({ on: false }), before = w.draft(), after = w.draft(); for (const i of [before, after]) approve(w.O, i, {}, OWNER, w.now());
  markPosted(w.O, before, {}, OWNER, w.now()); w.clock.add(MIN); switchCommunity(w.O, true, KEY, OWNER, w.now()); w.clock.add(MIN); markPosted(w.O, after, {}, OWNER, w.now());
  assert.deepEqual([...await w.at('09:10'), ...await w.at('09:11')], [after]);
});
test('it is signed, X names are plain, and the link goes at the end', async () => {
  const w = world(), id = w.draft({ text: 'Comedian @ReheSamay charges ₹59.\n\nWe built @meeticulous for you. Mail a@b.in', first_reply: 'Source: https://a.in/@x/1' }); approve(w.O, id, {}, OWNER, w.now()); await w.at('09:30');
  const [s] = w.sent; assert.equal(s.text, 'Comedian ReheSamay charges ₹59.\n\nWe built Meeticulous for you. Mail a@b.in\n\nSource: https://a.in/@x/1');
  assert.equal(s.url, 'https://meeticulous-api.onrender.com/api/webhooks/founder-post'); assert.equal(s.headers['X-Poster-Signature'], 'sha256=' + createHmac('sha256', KEY).update(s.body).digest('hex')); assert.match(s.key, /^[a-z0-9-]{1,40}$/);
});
test('when Meeticulous is down it tries again later with the same key, and says why', async () => {
  const w = world(), a = w.draft();
  for (const [t, change, why] of [['09:30', { down: true }, /reached/], ['09:40', { down: false, status: 401 }, /key/], ['09:50', { status: 503, body: { message: 'switched off' } }, /503: switched off/], ['10:00', { status: 200, body: {} }, /200/]]) { Object.assign(w.reply, change); assert.deepEqual(await w.at(t), [a], t); assert.match(community(w.O).problem, why); }
  assert.deepEqual(await w.at('10:05'), [], 'not every minute');
  Object.assign(w.reply, { status: 200, body: { url: URL, repeated: true } }); assert.deepEqual(await w.at('10:10'), [a]); assert.equal(community(w.O).problem, null);
  assert.equal(new Set(w.sent.map(s => s.key)).size, 1); assert.equal(w.row(a).community_url, URL);
  const none = world({ key: '' }); none.draft(); assert.deepEqual(await none.at('09:30'), []); assert.match(community(none.O).problem, /COMMUNITY_WEBHOOK_SECRET/);
});
test('refused words are shown, do not block the next post, and may go again once edited', async () => {
  const w = world(), a = w.draft(), b = w.draft(); Object.assign(w.reply, { status: 400, body: { message: 'No phone numbers.' } });
  assert.deepEqual(await w.at('09:30'), [a]); assert.equal(calendar(w.O, w.now()).attention.find(p => p.id === a).community.error, 'No phone numbers.');
  Object.assign(w.reply, { status: 201, body: { url: URL } }); assert.deepEqual(await w.at('09:31'), [b]);
  editPost(w.O, a, { text: 'Better words' }, OWNER, w.now()); assert.deepEqual(await w.at('12:30'), [], 'changed words wait for the owner'); approve(w.O, a, {}, OWNER, w.now()); assert.deepEqual(await w.at('12:31'), [a]);
});
test('Claude is told only while it is on, and posts already out do not fill the waiting list', async () => {
  for (const on of [true, false]) {
    const w = world({ on }), tools = makePosterTools({ O: w.O, get: async () => { throw new Error('offline'); }, now: w.now }), first = await tools.call('poster_round', { kind: 'round' });
    assert.equal(/without anyone reading it first/.test(first.rules), on);
    for (let i = 0; i < 15; i++) addDraft(w.O, { voice: 'founder', lane: 'planned', kind: 'joke', text: `Number ${++n}` }, { roundId: first.round, now: w.now() });
    w.clock.add(2 * HOUR); assert.match((await tools.call('poster_round', { kind: 'round' })).nothing_to_do, /15 drafts/);
    w.db.prepare('UPDATE poster_posts SET community_at=1 WHERE id=1').run(); assert.ok((await tools.call('poster_round', { kind: 'round' })).round);
  }
});
test('a database from before this gets the new columns', () => {
  const { db, O } = makeWorld();
  for (const { name } of db.prepare(`SELECT name FROM sqlite_master WHERE type='trigger' AND tbl_name='poster_posts'`).all()) db.exec(`DROP TRIGGER ${name}`); for (const c of ['posting_at', 'community_at', 'community_url', 'community_error']) db.exec(`ALTER TABLE poster_posts DROP COLUMN ${c}`);
  upgrade(O.db); upgrade(O.db); assert.equal(db.prepare(`SELECT COUNT(*) n FROM pragma_table_info('poster_posts') WHERE name LIKE 'community_%' OR name='posting_at'`).get().n, 4);
});
