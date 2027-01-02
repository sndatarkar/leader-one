// Poster on X through its official API: signing in, what goes out and when, and what happens when X says no.
import { test } from 'node:test';
import assert from 'node:assert';
import { createHash } from 'node:crypto';
import { makeWorld, upgrade } from './helpers/outreach.mjs';
import { fakeX } from './helpers/fake-x.mjs';
import { own, setPosts } from '../base/brands.mjs';
import { BRAND } from '../tools/poster/db.mjs';
import { money, saveMoney, spend } from '../base/x.mjs';
import { addDraft, approve, backToDraft, editPost, hold, markPosted, calendar, posted, saveResults, setTime } from '../tools/poster/posts.mjs';
import { hasLink } from '../tools/poster/rules.mjs';
import { makeX } from '../tools/poster/x.mjs';

const OWNER = { id: 1, role: 'owner' }, MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, KEYS = { xId: 'the-id', xSecret: 'the-secret' }, BACK = 'http://127.0.0.1:5178/x-callback';
let n = 0;
// Friday 25 December 2026, 9:00 in India. Planned posts get the founder's times in this order: 9:30, 15:30, 21:30, 12:30, 18:30. The brand's: 16:30, 20:30, 10:30.
async function world({ connect = ['founder', 'brand'], on = true, keys = KEYS } = {}) {
  const w = makeWorld({ now: Date.parse('2026-12-25T03:30:00Z') }), now = w.clock.now, x = fakeX(), secret = { ...keys }; x.now = now;
  const make = () => makeX({ O: w.O, secret: () => secret, send: x.send, now, callback: BACK }), app = make();
  const signIn = async (voice, who = voice === 'founder' ? 'sndatarkar' : 'meeticulous') => { x.who = who; const { url } = app.startConnect(voice, OWNER); return app.finishConnect({ state: new URL(url).searchParams.get('state'), code: 'good-code' }); };
  for (const v of connect) assert.deepEqual(await signIn(v), { ok: true, name: `@${x.who}` });
  if (on) assert.deepEqual(app.switchOn(true, OWNER), { ok: true });
  w.O.setSetting('poster', { limits: { founder: 5, brand: 5 } });
  const ready = (o = {}) => { const r = addDraft(w.O, { voice: 'founder', lane: 'planned', kind: 'joke', text: `Line number ${++n}`, ...o }, { now: now() }); assert.equal(r.error, undefined); assert.equal(approve(w.O, r.id, {}, OWNER, now()).ok, true); return r.id; };
  const at = async (hhmm, day = 25, by = app) => { w.clock.t = Date.parse(`2026-12-${day}T${hhmm}:00+05:30`); const before = x.posts.length; await by.run(); return x.posts.slice(before).map(p => p.text); };
  const row = (id) => w.db.prepare('SELECT * FROM poster_posts WHERE id=?').get(id), text = (id) => row(id).text;
  const shown = (id) => { const c = calendar(w.O, now()); return [...c.attention, ...c.unplaced, ...c.posts].find(p => p.id === id); };
  return { ...w, now, x, app, make, shown, secret, signIn, ready, at, row, text, sends: () => x.calls.filter(c => c.at === 'POST /2/tweets').length };
}

// ---------- signing in ----------
test('Connect sends the owner to X with a one-time code and PKCE', async () => {
  const w = await world({ connect: [], on: false }), u = new URL(w.app.startConnect('founder', OWNER).url), q = u.searchParams;
  assert.equal(u.origin + u.pathname, 'https://x.com/i/oauth2/authorize');
  assert.deepEqual([q.get('response_type'), q.get('client_id'), q.get('redirect_uri'), q.get('scope'), q.get('code_challenge_method')], ['code', 'the-id', BACK, 'tweet.read tweet.write users.read offline.access', 'S256']);
  await w.app.finishConnect({ state: q.get('state'), code: 'good-code' });
  const sent = new URLSearchParams(w.x.calls[0].body); assert.equal(createHash('sha256').update(sent.get('code_verifier')).digest('base64url'), q.get('code_challenge')); assert.equal(sent.get('redirect_uri'), BACK);
});
test('a made-up, used or old code connects nothing', async () => {
  const w = await world({ connect: [], on: false }), start = () => new URL(w.app.startConnect('founder', OWNER).url).searchParams.get('state');
  assert.match((await w.app.finishConnect({ state: 'guess', code: 'good-code' })).error, /Connect again/);
  const used = start(); await w.app.finishConnect({ state: used, code: 'good-code' }); const calls = w.x.calls.length;
  assert.ok((await w.app.finishConnect({ state: used, code: 'good-code' })).error); const old = start(); w.clock.add(11 * MIN); assert.ok((await w.app.finishConnect({ state: old, code: 'good-code' })).error);
  assert.equal(w.x.calls.length, calls, 'X was never asked');
  assert.match((await w.app.finishConnect({ state: start(), error: 'access_denied' })).error, /access/);
});
test('only the account named in Settings is accepted', async () => {
  const w = await world({ connect: [], on: false }); assert.match((await w.signIn('founder', 'meeticulous')).error, /@meeticulous.*@sndatarkar/);
  assert.equal(w.app.view().accounts.founder.connected, false);
});
test('without keys, or with no account connected, it says what is missing', async () => {
  const none = await world({ connect: [], on: false, keys: {} }); assert.match(none.app.startConnect('founder', OWNER).error, /X_CLIENT_ID/); assert.match(none.app.switchOn(true, OWNER).error, /X_CLIENT_ID/);
  const w = await world({ connect: [], on: false }); assert.match(w.app.switchOn(true, OWNER).error, /Connect/); assert.ok(w.app.startConnect('nobody', OWNER).error); assert.ok(w.app.switchOn('yes', OWNER).error);
});
test('the tokens are never readable in the database or shown to the page', async () => {
  const w = await world(), saved = JSON.stringify(w.db.prepare('SELECT * FROM settings').all()); assert.doesNotMatch(saved + JSON.stringify(w.app.view()), /access-\d|refresh-\d|the-secret/); assert.doesNotMatch(JSON.stringify(w.app.view()), /sealed/);
});
test('access is renewed when it runs out, and also after a restart', async () => {
  const w = await world(), a = w.ready(), b = w.ready(); assert.deepEqual(await w.at('09:30'), [w.text(a)]);
  assert.deepEqual(await w.at('15:30', 25, w.make()), [w.text(b)]); assert.equal(w.x.calls.filter(c => /grant_type=refresh_token/.test(c.body)).length, 1);
});
test('when X no longer accepts the sign-in, nothing is lost and Settings asks to connect again', async () => {
  const w = await world({ connect: ['founder'] }), a = w.ready(); w.x.tokens.clear();
  assert.deepEqual(await w.at('09:30'), []); assert.equal(w.row(a).posting_at, null); assert.equal(w.app.view().accounts.founder.connected, false);
  await w.at('09:31'); assert.equal(w.sends(), 1, 'it does not keep trying');
  await w.signIn('founder'); assert.deepEqual(await w.at('09:40'), [w.text(a)]);
  w.secret.xSecret = 'changed'; const b = w.ready(); assert.deepEqual(await w.at('15:30'), []); assert.equal(w.row(b).posting_at, null); assert.equal(w.app.view().accounts.founder.connected, false);
});
test('Disconnect or switching off while the sign-in is being renewed is respected', async () => {
  for (const stop of [(w) => w.app.disconnect('founder', OWNER), (w) => w.app.switchOn(false, OWNER)]) {
    const w = await world({ connect: ['founder'] }), a = w.ready(); w.clock.t = Date.parse('2026-12-25T15:30:00+05:30');
    let stopped = 0; w.x.during = async (at, body) => { if (/refresh_token/.test(body) && !stopped++) await stop(w); }; await w.app.run(); assert.equal(stopped, 1); assert.equal(w.sends(), 0, String(stop)); assert.equal(w.row(a).posting_at, null); if (/disconnect/.test(stop)) assert.equal(w.app.view().accounts.founder.connected, false);
  }
});
test('Disconnect forgets the account and tells X', async () => {
  const w = await world(); assert.deepEqual(await w.app.disconnect('founder', OWNER), { ok: true }); assert.equal(w.app.view().accounts.founder.connected, false); assert.ok(w.x.calls.some(c => c.at === 'POST /2/oauth2/revoke'));
});

// ---------- what goes out ----------
test('approved posts go out at their time, each from its own account, and the link is saved', async () => {
  const w = await world(), a = w.ready(), b = w.ready({ voice: 'brand' }), draft = addDraft(w.O, { voice: 'founder', lane: 'planned', kind: 'joke', text: 'Nobody approved this' }, { now: w.now() }).id;
  assert.deepEqual(await w.at('09:29'), []); assert.deepEqual(await w.at('09:30'), [w.text(a)]); assert.deepEqual(await w.at('16:30'), [w.text(b)]); assert.deepEqual(w.x.posts.map(p => p.who), ['sndatarkar', 'meeticulous']);
  assert.equal(w.row(a).status, 'posted'); assert.equal(w.row(a).post_url, 'https://x.com/sndatarkar/status/9000'); assert.equal(w.row(b).post_url, 'https://x.com/meeticulous/status/9001'); assert.equal(w.row(draft).status, 'draft');
  for (const t of ['19:30', '21:30']) assert.deepEqual(await w.at(t), [], 'nothing twice, and never a draft');
});
test('it starts off, and switching on sends nothing for times that passed', async () => {
  const w = await world({ on: false }), a = w.ready(), b = w.ready(), c = w.ready(); assert.deepEqual(await w.at('12:31'), []);
  w.app.switchOn(true, OWNER); assert.deepEqual(await w.at('12:32'), []); assert.deepEqual(await w.at('15:30'), [w.text(b)]);
  w.app.switchOn(false, OWNER); assert.deepEqual(await w.at('18:30'), []); assert.deepEqual([a, c].map(i => w.row(i).status), ['approved', 'approved']);
});
test('late posts go one at a time, 30 minutes apart, and stop at 22:30', async () => {
  const w = await world(), ids = [1, 2, 3, 4, 5].map(() => w.ready());
  assert.deepEqual(await w.at('21:31'), [w.text(ids[0])]); assert.deepEqual(await w.at('21:32'), []); assert.deepEqual(await w.at('22:00'), []);
  assert.equal((await w.at('22:02')).length, 1); assert.deepEqual(await w.at('22:40'), []); assert.equal((await w.at('09:30', 26)).length, 1);
});
test('the daily limit holds', async () => {
  const w = await world(); w.O.setSetting('poster', { limits: { founder: 1, brand: 5 } }); w.ready(); w.ready(); assert.equal((await w.at('09:30')).length, 1); assert.deepEqual(await w.at('12:30'), []);
});
test('a post with a link stays here, because X charges much more for it', async () => {
  const w = await world(), a = w.ready({ text: 'Read this https://example.com/a' }), b = w.ready();
  assert.deepEqual(await w.at('09:30'), []); assert.match(w.row(a).x_error, /link/); assert.equal(w.sends(), 0); assert.equal(w.shown(a).state, 'problem'); assert.deepEqual(await w.at('15:30'), [w.text(b)], 'the next post keeps its own time');
});
test('a post someone scheduled on X by hand is left alone until released', async () => {
  const w = await world(), a = w.ready(); assert.deepEqual(hold(w.O, a, true, OWNER), { ok: true }); assert.deepEqual(await w.at('09:30'), []); assert.equal(w.shown(a).state, 'onx');
  hold(w.O, a, false, OWNER); assert.deepEqual(await w.at('15:30'), [w.text(a)], 'it gets a new time'); assert.ok(hold(w.O, a, true, OWNER).error); assert.ok(hold(w.O, 999, true, OWNER).error); assert.ok(hold(w.O, a, 'x', OWNER).error);
});
test('one account can work while the other is not connected, or was renamed in Settings', async () => {
  const w = await world({ connect: ['brand'] }); w.ready(); const b = w.ready({ voice: 'brand' }), c = w.ready({ voice: 'brand' }); assert.deepEqual(await w.at('09:30'), []); assert.deepEqual(await w.at('16:30'), [w.text(b)]);
  const s = own(w.O, BRAND); setPosts(w.O, BRAND, { ...s, posts: { accounts: { founder: '@sndatarkar', brand: '@other' } } }, OWNER); assert.deepEqual(await w.at('20:30'), []); assert.equal(w.row(c).status, 'approved'); assert.equal(w.app.view().accounts.brand.connected, false);
});

// ---------- when X says no ----------
test('X refusing the words shows on the post, and it may go again once changed', async () => {
  const w = await world(), a = w.ready(), b = w.ready(); w.x.next = { status: 403, body: { title: 'Forbidden', detail: 'You are not allowed to create a Tweet with duplicate content.' } };
  assert.deepEqual(await w.at('09:30'), []); assert.match(w.row(a).x_error, /duplicate content/); assert.equal(w.row(a).posting_at, null); assert.equal(w.shown(a).xError, w.row(a).x_error);
  assert.deepEqual(await w.at('15:30'), [w.text(b)]);
  backToDraft(w.O, a, OWNER); assert.equal(w.row(a).x_error, null); editPost(w.O, a, { text: 'Different words' }, OWNER, w.now()); approve(w.O, a, {}, OWNER, w.now()); assert.deepEqual(await w.at('21:30'), ['Different words']);
});
test('no credit, a limit or a locked account holds everything and says why, without blaming the post', async () => {
  for (const [how, why, wait] of [
    [{ status: 402, body: { type: 'https://api.x.com/2/problems/credits-depleted' } }, /credit/, 30],
    [{ status: 429, headers: { 'retry-after': '300' } }, /wait/, 5],
    [{ status: 429, body: { type: 'https://api.x.com/2/problems/usage-capped' } }, /spending limit/, 30],
    [{ status: 403, body: { type: 'https://api.x.com/2/problems/client-forbidden', detail: 'App not enrolled.' } }, /App not enrolled/, 30],
    [{ status: 403, body: { detail: 'Your account is temporarily locked.' } }, /locked/, 30],
  ]) {
    const w = await world(), a = w.ready(); w.x.next = how; await w.at('09:30'); assert.match(w.app.view().problem, why); assert.deepEqual([w.row(a).x_error, w.row(a).posting_at, w.row(a).status], [null, null, 'approved'], String(why));
    await w.at('09:31'); assert.equal(w.sends(), 1, 'it waits'); assert.deepEqual(await w.at(`09:${30 + wait}`.replace('09:60', '10:00')), [w.text(a)]); assert.equal(w.app.view().problem, null);
  }
});
test('with no internet nothing is claimed, and it goes later', async () => {
  const w = await world(), a = w.ready(); w.x.down = true; await w.at('09:30'); assert.equal(w.row(a).posting_at, null); assert.match(w.app.view().problem, /reached/); w.x.down = false; assert.deepEqual(await w.at('09:40'), [w.text(a)]);
});
test('a connection that broke after the post left is treated as maybe posted', async () => {
  for (const code of ['ECONNRESET', 'ENETUNREACH', 'EHOSTUNREACH', 'ETIMEDOUT']) {
    const w = await world(), a = w.ready(); w.x.broken = code; await w.at('09:30'); assert.ok(w.row(a).posting_at, code); await w.at('10:10'); assert.equal(w.sends(), 1, code);
  }
});
test('a lost answer is never sent again: the app finds the post on the profile', async () => {
  const w = await world(), a = w.ready({ text: 'Tea & biscuits' }); w.x.next = 'lost'; await w.at('09:30'); assert.ok(w.row(a).posting_at); assert.equal(w.row(a).status, 'approved');
  await w.at('09:31'); assert.equal(w.row(a).status, 'approved'); await w.at('09:33'); assert.equal(w.row(a).status, 'posted'); assert.equal(w.row(a).post_url, 'https://x.com/sndatarkar/status/9000'); assert.equal(w.sends(), 1);
});
test('a fault at X that left no post waits for a person and is never sent again by itself', async () => {
  const w = await world(), a = w.ready(); w.x.next = { status: 503 }; await w.at('09:30');
  for (const t of ['09:33', '10:10', '11:00', '12:30', '15:30', '18:30']) await w.at(t); assert.equal(w.sends(), 1); assert.equal(w.row(a).status, 'approved'); assert.ok(w.row(a).posting_at);
  assert.ok(w.x.calls.filter(c => /\/2\/users\/11\/tweets/.test(c.url)).length <= 7, 'it looks only for a few hours'); const looks = w.x.calls.length; await w.at('18:31'); assert.equal(w.x.calls.length, looks);
});
test('two runs at once send a post once', async () => {
  const w = await world(), a = w.ready(), other = w.make(); w.clock.t = Date.parse('2026-12-25T09:30:00+05:30'); await Promise.all([w.app.run(), w.app.run(), other.run()]); assert.deepEqual(w.x.posts.map(p => p.text), [w.text(a)]);
});

test('while a post is on its way to X, nobody can move, hold or mark it', async () => {
  for (const act of [(w, a) => backToDraft(w.O, a, OWNER, w.now()), (w, a) => markPosted(w.O, a, {}, OWNER, w.now()), (w, a) => hold(w.O, a, true, OWNER)]) {
    const w = await world(), a = w.ready(); let said; w.x.during = async (at) => { if (at === 'POST /2/tweets') said = act(w, a); }; await w.at('09:30');
    assert.match(said.error, /sent/); assert.equal(w.row(a).post_url, 'https://x.com/sndatarkar/status/9000');
  }
  const w = await world(), a = w.ready(); w.x.next = { status: 503 }; await w.at('09:30'); w.clock.add(3 * MIN); assert.equal(backToDraft(w.O, a, OWNER, w.now()).ok, true, 'a person decides once it is clear no answer comes');
});
test('news that was sent does not expire while its answer is missing', async () => {
  const w = await world(), a = w.ready(); w.x.next = 'lost'; await w.at('09:30'); w.db.prepare('UPDATE poster_posts SET expires_at=? WHERE id=?').run(w.now(), a); w.clock.add(MIN); calendar(w.O, w.now()); await w.at('09:33'); assert.equal(w.row(a).status, 'posted');
});
test('anything X could turn into a link counts as one', () => {
  for (const t of ['wa.me/9198', 'see bit.ly/x', 'meeticulous.xyz', 'www.foo.tech', 'https://a.b', 'Go to example.com.', 'उदाहरण.भारत']) assert.ok(hasLink(t), t);
  for (const t of ['It costs ₹2.5 lakh', 'At 3.30pm, wait...and see', 'Done. Next one', '9 a.m. today']) assert.equal(hasLink(t), false, t);
});
test('trouble with one account does not stop the other, and names the account', async () => {
  const w = await world(), a = w.ready(), b = w.ready({ voice: 'brand' }), c = w.ready({ voice: 'brand' }); w.x.lock = 'sndatarkar';
  assert.deepEqual(await w.at('16:30'), [w.text(b)]); assert.deepEqual(await w.at('20:30'), [w.text(c)]); assert.match(w.app.view().problem, /@sndatarkar.*locked/); assert.equal(w.row(a).x_error, null);
  w.x.lock = null; assert.deepEqual(await w.at('21:00'), [w.text(a)]); assert.equal(w.app.view().problem, null);
});
test('words X blocks are about the post; the same refusal twice in a row is about the account', async () => {
  const w = await world(), a = w.ready(), no = (detail) => { w.x.next = { status: 403, body: { detail } }; }; no('It contains a phrase blocked by X.'); await w.at('09:30'); assert.match(w.row(a).x_error, /blocked/);
  const b = w.ready(), sends = w.sends(); no('You are not permitted to perform this action.'); await w.at('15:30'); assert.equal(w.row(b).x_error, null); assert.match(w.app.view().problem, /@sndatarkar.*not permitted/);
  await w.at('15:31'); assert.equal(w.sends(), sends + 1, 'it waits'); assert.deepEqual(await w.at('16:00'), [w.text(b)]); assert.equal(w.app.view().problem, null);
});
test('the notice says what is wrong now, not what was', async () => {
  const w = await world(), a = w.ready(); w.x.down = true; await w.at('09:30'); assert.match(w.app.view().problem, /reached/); w.x.down = false; backToDraft(w.O, a, OWNER, w.now()); await w.at('09:41'); assert.equal(w.app.view().problem, null, 'nothing to send, nothing wrong');
  approve(w.O, a, {}, OWNER, w.now()); w.x.down = true; await w.at('15:30'); w.x.down = false; w.x.codes.clear(); await w.at('15:41'); assert.match(w.app.view().problem, /@sndatarkar.*connected again/);
  const v = await world({ connect: ['founder'] }); assert.equal(v.app.view().problem, null); v.ready({ voice: 'brand' }); assert.match(v.app.view().problem, /@meeticulous is not connected/);
});
test('posts scheduled on X by hand leave their times to the others', async () => {
  const w = await world(); for (let i = 0; i < 5; i++) hold(w.O, w.ready(), true, OWNER); const a = w.ready(); assert.deepEqual(await w.at('09:30'), [w.text(a)]);
});
test('a post found after midnight counts for the day it went out', async () => {
  const w = await world(), a = w.ready(); w.x.next = 'lost'; await w.at('22:10'); assert.ok(w.row(a).posting_at, 'late, but before 22:30'); await w.at('00:10', 26); assert.equal(w.row(a).status, 'posted'); assert.equal(calendar(w.O, w.now()).free['2026-12-26'].founder, 5);
});

// ---------- results ----------
test('results come in two days after posting, and typed ones are kept', async () => {
  const w = await world(), a = w.ready(), typed = w.ready(), gone = w.ready(), noLink = w.ready(); await w.at('09:30');
  for (const [id, url] of [[typed, 'https://x.com/sndatarkar/status/71'], [gone, 'https://x.com/sndatarkar/status/404'], [noLink, '']]) markPosted(w.O, id, { url }, OWNER, w.now()); saveResults(w.O, typed, { views: '5' }, OWNER, w.now());
  await w.at('09:00', 27); assert.equal(w.row(a).views, null); await w.at('15:31', 27); const { views, likes, replies, saves } = w.row(a); assert.deepEqual([views, likes, replies, saves], [1200, 9, 2, 1]); assert.equal(w.row(typed).views, 5); assert.equal(w.row(gone).results_at, null);
  const asks = w.x.calls.filter(c => c.at === 'GET /2/tweets').length; await w.at('15:32', 27); assert.equal(w.x.calls.filter(c => c.at === 'GET /2/tweets').length, asks, 'not every minute');
});
test('the first reply is offered on the posted card', async () => {
  const w = await world(), a = w.ready({ first_reply: 'https://a.in/b' }); await w.at('09:30'); assert.equal(posted(w.O, w.now()).posts.find(p => p.id === a).firstReply, 'https://a.in/b'); assert.equal(w.sends(), 1, 'and never sent by the app');
});
test('a database from before this gets the new columns', () => {
  const { db, O } = makeWorld(); for (const { name } of db.prepare(`SELECT name FROM sqlite_master WHERE type='trigger' AND tbl_name='poster_posts'`).all()) db.exec(`DROP TRIGGER ${name}`); for (const c of ['held', 'x_error', 'at', 'checked_version', 'check_json', 'owner_only', 'moved']) db.exec(`ALTER TABLE poster_posts DROP COLUMN ${c}`); upgrade(O.db); upgrade(O.db);
  assert.equal(db.prepare(`SELECT COUNT(*) n FROM pragma_table_info('poster_posts') WHERE name IN ('held','x_error','at','checked_version','check_json','owner_only','moved')`).get().n, 7);
});

// ---------- posts scheduled on X by hand, and money ----------
test('a post scheduled on X by hand is found on the profile once it is out', async () => {
  const w = await world(), a = w.ready({ text: 'Tea & rain' }), b = w.ready(), at = Date.parse('2026-12-25T13:30:00+05:30'), looks = () => w.x.calls.filter(c => /users\/11\/tweets/.test(c.url)).length; for (const id of [a, b]) { hold(w.O, id, true, OWNER); assert.deepEqual(setTime(w.O, id, at, OWNER, w.now()), { ok: true }); }
  await w.at('13:35'); assert.equal(looks(), 0, 'not before ten minutes'); w.x.posts.push({ id: '777', text: 'Tea & rain', who: 'sndatarkar', created_at: '2026-12-25T08:00:01.000Z' });
  await w.at('13:41'); assert.deepEqual([w.row(a).status, w.row(a).post_url, w.row(a).posted_at], ['posted', 'https://x.com/sndatarkar/status/777', at + 1000]); assert.equal(w.row(b).status, 'approved');
  await w.at('13:42'); assert.equal(looks(), 1, 'not every minute'); await w.at('16:42'); assert.equal(looks(), 2); await w.at('17:00', 26); const n = looks(); await w.at('21:00', 26); assert.equal(looks(), n, 'it gives up after a day'); assert.equal(w.shown(b).state, 'missing'); assert.equal(w.sends(), 0);
});
test('spending adds up, and posting stops when the budget is used', async () => {
  const w = await world(); assert.equal(money(w.O).used, 0.02, 'two sign-ins'); const a = w.ready(); await w.at('09:30'); assert.equal(w.row(a).status, 'posted'); assert.equal(money(w.O).used, 0.035); const v = await world(); v.ready(); v.x.next = 'lost'; await v.at('09:30'); assert.equal(money(v.O).used, 0.035, 'X may have taken it');
  await w.at('10:00', 27); assert.equal(money(w.O).used, 0.04, 'its results were read'); w.x.next = { status: 403, body: { detail: 'No.' } }; w.ready(); await w.at('15:30', 27); assert.equal(money(w.O).used, 0.04, 'a refused post costs nothing');
  spend(w.O, 21.95, { at: w.now() }); const b = w.ready(); for (const d of [28, 29]) await w.at('15:30', d); assert.equal(w.row(b).status, 'approved'); assert.match(w.app.view().problem, /budget/); assert.equal(saveMoney(w.O, { budget: 40 }, OWNER, w.now()).ok, true); assert.equal(w.app.view().problem, null); await w.at('15:31', 29); await w.at('18:30', 29); await w.at('21:30', 29); assert.equal(w.row(b).status, 'posted');
});
test('with the budget used up nothing more is read, and an unclear answer counts as paid', async () => {
  const w = await world(), h = w.ready(), at = Date.parse('2026-12-25T09:40:00+05:30'); hold(w.O, h, true, OWNER); setTime(w.O, h, at, OWNER, w.now()); spend(w.O, 22, { at: w.now() }); const used = money(w.O).used, n = w.x.calls.length; w.x.posts.push({ id: '9', text: 'Other', who: 'sndatarkar', created_at: '2026-12-25T04:10:00.000Z' }); await w.at('10:00'); assert.equal(money(w.O).used, used); assert.equal(w.x.calls.length, n);
  const v = await world(); v.ready(); v.x.next = { status: 503, body: {} }; await v.at('09:30'); assert.equal(money(v.O).used, 0.035);
});
