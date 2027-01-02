// Poster as a tool of the frame: its parts, who may do what, Undo, the history, ideas from Listener, and its switch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { allTools, makeTools } from '../base/tools.mjs';
import { CHECK_RULES, RULES, TOOLS } from '../tools/poster/claude.mjs';
import { BRAND, settings } from '../tools/poster/db.mjs';
import { nextPost } from '../tools/poster/community.mjs';
import { addDraft, approve, markPosted, setTime, version } from '../tools/poster/posts.mjs';
import { ready } from '../tools/poster/screen.mjs';
import { takeIdeas } from '../tools/poster/sources.mjs';
import { makeOffice } from './helpers/base.mjs';
import { serveFakeX } from './helpers/fake-x.mjs';
import { startApp } from './helpers/server.mjs';

const found = (await allTools()).found.filter(f => f.id === 'poster'), MIN = 60_000, DAY = 86_400_000;
function office(outside = {}) {
  const w = makeOffice(), said = [], tools = makeTools({ O: w.O, found, now: w.clock.now, outside, log: (...a) => said.push(a.join(' ')) }); let n = 0;
  const ask = async (as, method, p, body = {}) => { const r = await tools.answer(as, method, new URL('http://localhost/api/poster' + p), async () => JSON.stringify(body)); return [r.code, r.data]; };
  const row = (id, t = 'poster_posts') => { const r = w.db.prepare(`SELECT * FROM ${t} WHERE id=?`).get(id); return r && { ...r }; };
  const draft = (d = {}) => addDraft(w.O, { voice: 'founder', lane: 'planned', kind: 'joke', text: `A sample joke, number ${++n}`, ...d }, { now: w.clock.t }).id;
  return { ...w, tools, base: tools.base, ask, row, draft, said, lines: () => tools.base.db.prepare(`SELECT id, text, at, user_id, brand_id, customer_id FROM history WHERE what='post' ORDER BY id`).all().map(r => ({ ...r })) };
}
const all = (w) => JSON.stringify(['poster_posts', 'poster_ideas', 'next_actions', 'history WHERE undone_at IS NULL'].map(t => w.db.prepare(`SELECT * FROM ${t} ORDER BY id`).all())); // a line of the history is crossed out, never deleted

test('the words Claude gets are the same as before the move, letter by letter', () => {
  const sha = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16), { brand } = settings(office().O), got = [];
  for (let i = 0; i < 8; i++) got.push(sha(RULES(!!(i & 4), !!(i & 2), !!(i & 1), brand)));
  assert.deepEqual(got, ['a8818ba10f89b2a0', '38aacfaf527b0bb9', '3d797182681b646b', '38aacfaf527b0bb9', '10492e4049ba9d8e', '1e85286b04fadf77', 'ba4baa3bf50d04d5', '1e85286b04fadf77']);
  assert.equal(sha(CHECK_RULES(brand)), '767f22244b5ff892'); assert.equal(sha(JSON.stringify(TOOLS(brand))), '20f83ca443b25f07');
});
test('its code names no company', () => {
  const dir = new URL('../tools/poster/', import.meta.url);
  for (const f of fs.readdirSync(dir)) assert.doesNotMatch(fs.readFileSync(new URL(f, dir), 'utf8').replace(/^\s*\/\/.*$/gm, ''), /meeticulous\b(?! community)/i, f);
});
test('every address says who may use it, and a team member is refused what is the owner\'s', async () => {
  const w = office(), id = w.draft(); assert.deepEqual(w.tools.list().map(t => [t.id, t.why]), [['poster', null]]); assert.deepEqual(w.said, []);
  for (const [m, p] of [['POST', '/posts'], ...['approve', 'skip', 'back', 'hold', 'time'].map(x => ['POST', `/posts/${id}/${x}`]), ['POST', '/approve-many'], ['POST', '/extra'], ['GET', '/settings'], ['POST', '/settings'], ['POST', '/community'], ['POST', '/auto'], ['POST', '/x'], ['POST', '/x/connect'], ['POST', '/x/disconnect']]) assert.equal((await w.ask(w.gita, m, p))[0], 403, p);
  for (const [m, p, b, code] of [['GET', '/calendar', {}, 200], ['GET', '/posted', {}, 200], ['POST', '/ideas', { text: 'An idea' }, 200], ['POST', `/posts/${id}/save`, { text: 'Better words' }, 200], ['POST', `/posts/${id}/results`, {}, 400], ['POST', `/posts/${id}/posted`, {}, 400]]) assert.equal((await w.ask(w.gita, m, p, b))[0], code, p);
});
test('Undo puts back exactly what was there, for every change to a post or an idea', async () => {
  const w = office(), a = w.draft(), b = w.draft(), idea = (await w.ask(w.gita, 'POST', '/ideas', { text: 'An idea' }))[1].id; await w.ask(w.owner, 'GET', '/calendar');
  const t = w.clock.t + 3 * DAY, tries = [['/ideas', { text: 'More' }], [`/ideas/${idea}/remove`], [`/posts/${a}/save`, { text: 'Better words', firstReply: 'A reply' }], [`/posts/${a}/approve`], ['/approve-many', { posts: [a, b].map(id => ({ id, seen: undefined })) }], [`/posts/${a}/skip`, { reason: 'not us' }], [`/posts/${a}/hold`, { on: true }], [`/posts/${a}/time`, { at: t }], [`/posts/${a}/posted`, { url: 'https://x.com/a/status/1' }], ['/posts', { voice: 'brand', kind: 'tip', text: 'A tip a person wrote' }]];
  for (let [p, d] of tries) { if (/approve$/.test(p)) d = { seen: version(w.row(a)) }; if (/approve-many/.test(p)) { const c = (await w.ask(w.owner, 'GET', '/calendar'))[1]; for (const x of d.posts) x.seen = c.attention.find(i => i.id === x.id).version; } if (/posted/.test(p)) assert.equal((await w.ask(w.owner, 'POST', `/posts/${a}/approve`, { seen: version(w.row(a)) }))[0], 200);
    const before = all(w), [code, r] = await w.ask(w.owner, 'POST', p, d); assert.equal(code, 200, `${p} ${r.error}`); assert.ok(r.said, p); assert.notEqual(all(w), before, p); assert.deepEqual(w.base.undo.back(r.undo, w.owner).error, undefined, p); assert.equal(all(w), before, p); }
  await w.ask(w.owner, 'POST', `/posts/${a}/back`); const [, { undo }] = await w.ask(w.owner, 'POST', `/posts/${a}/save`, { text: 'One' }); await w.ask(w.gita, 'POST', `/posts/${a}/save`, { text: 'Two' }); assert.match(w.base.undo.back(undo, w.owner).error, /changed again/); assert.equal(w.row(a).text, 'Two');
  const [, late] = await w.ask(w.owner, 'POST', `/posts/${a}/approve`, { seen: version(w.row(a)) }); w.clock.add(11_000); assert.match(w.base.undo.back(late.undo, w.owner).error, /too late/); assert.equal(w.row(a).status, 'approved');
});
test('nothing goes to X while its approval can still be undone', async (t) => {
  const x = await serveFakeX(); t.after(() => x.stop()); const w = office({ secrets: () => ({ xId: 'the-id', xSecret: 'the-secret' }), callback: 'http://127.0.0.1:1/x-callback', xApi: x.base });
  const url = new URL((await w.ask(w.owner, 'POST', '/x/connect', { voice: 'founder' }))[1].url); const done = await w.base.outside.finishX({ state: url.searchParams.get('state'), code: 'good-code' }); assert.ok(!done.error, done.error);
  assert.equal((await w.ask(w.owner, 'POST', '/x', { on: true }))[0], 200); const id = w.draft(); await w.tools.runJobs();
  w.clock.t = w.row(id).at + 1000; assert.equal((await w.ask(w.owner, 'POST', `/posts/${id}/approve`, { seen: version(w.row(id)) }))[0], 200); const at = w.row(id).at; if (at > w.clock.t) { w.clock.t = at; w.db.prepare('UPDATE poster_posts SET approved_at=? WHERE id=?').run(at, id); }
  w.db.exec('DELETE FROM job_runs'); await w.tools.runJobs(); assert.equal(w.row(id).status, 'approved', 'not yet'); w.clock.add(MIN); await w.tools.runJobs(); assert.equal(w.row(id).status, 'posted', w.said.join()); assert.equal(w.lines().length, 1, w.said.join());
  w.clock.add(3 * 3_600_000); await w.tools.runJobs(); assert.equal(w.row(id).status, 'posted'); assert.equal(w.lines().length, 1, 'never twice'); assert.deepEqual(w.said, []);
});
test('each post that is out has one line in the history, from the day Poster moved', async () => {
  const w = office(), old = w.draft(), a = w.draft(), b = w.draft(); w.db.prepare(`UPDATE poster_posts SET status='posted', posted_at=5, history_id=0 WHERE id=?`).run(old);
  await w.ask(w.owner, 'POST', `/posts/${a}/approve`, { seen: version(w.row(a)) }); assert.equal((await w.ask(w.gita, 'POST', `/posts/${a}/posted`))[0], 200, w.said.join()); assert.deepEqual(w.lines().map(({ id, ...l }) => l), [{ text: w.row(a).text, at: w.clock.t, user_id: 2, brand_id: BRAND, customer_id: null }]);
  w.db.prepare(`UPDATE poster_posts SET status='posted', posted_at=? WHERE id=?`).run(w.clock.t, b); await w.ask(w.gita, 'GET', '/calendar'); await w.ask(w.gita, 'GET', '/calendar'); assert.equal(w.lines().length, 2);
});
test('Undo of one change leaves the history line of another post, also when the sender was not ready with it', async () => {
  const w = office(), out = w.draft(), other = w.draft(); w.db.prepare(`UPDATE poster_posts SET status='posted', posted_at=? WHERE id=?`).run(w.clock.t, out);
  const [, r] = await w.ask(w.owner, 'POST', `/posts/${other}/save`, { text: 'Better words' }); assert.equal(w.base.undo.back(r.undo, w.owner).error, undefined);
  assert.deepEqual(w.db.prepare(`SELECT text, undone_at u FROM history WHERE what='post'`).all().map(l => ({ ...l })), [{ text: w.row(out).text, u: null }]);
});
test('Approve all counts only the posts it will approve: one that a person changed is read on its own', async () => {
  const w = office(), [a, b, c] = [w.draft(), w.draft(), w.draft()]; await w.ask(w.owner, 'POST', `/posts/${c}/save`, { text: 'Better words' });
  const list = ready((await w.ask(w.owner, 'GET', '/calendar'))[1].attention); assert.deepEqual(list.map(p => p.id).sort(), [a, b]);
  const [, r] = await w.ask(w.owner, 'POST', '/approve-many', { posts: list.map(p => ({ id: p.id, seen: p.version })) }); assert.deepEqual([r.approved, r.left], [2, 0]);
});
test('the app and Claude may take the same idea at the same moment', () => {
  const w = office(), b = w.base; b.next.add({ tool: 'poster', type: 'idea', ref: 'a', line: 'No-shows', user: w.owner });
  takeIdeas({ ...b, together: (work) => { takeIdeas(b); return b.together(work); } }); // the other program is a moment faster
  assert.equal(w.db.prepare('SELECT COUNT(*) n FROM poster_ideas').get().n, 1);
});
test('a new time leaves room for its Undo, and a post marked by hand waits as long before it goes to the community', () => {
  const w = office(), a = w.draft(), now = w.clock.t; approve(w.O, a, {}, w.owner, now - MIN);
  assert.match(setTime(w.O, a, now + 9_000, w.owner, now).error, /still to come/);
  w.O.setSetting('poster_community', { on: true, since: 0 }); assert.equal(markPosted(w.O, a, {}, w.owner, now).error, undefined);
  assert.notEqual(nextPost(w.O, now + 9_000)?.id, a); assert.equal(nextPost(w.O, now + 10_000)?.id, a);
});
test('an idea from Listener is in the box, goes to a round, and its step closes when a post uses it', async () => {
  const w = office({ get: async () => { throw new Error('offline'); } }), step = (line, link = 'https://forum.example/1') => w.base.next.add({ tool: 'poster', type: 'idea', ref: line, line, note: 'their own words', fill: { link }, user: w.gita }).id, open = (id) => !w.db.prepare('SELECT done_at d FROM next_actions WHERE id=?').get(id).d;
  const one = step('No-shows on video calls'), two = step('Refund takes a week', 'javascript:alert(1)'), three = step('Paying in cash'), notes = async () => (await w.ask(w.owner, 'GET', '/calendar'))[1].notes;
  const box = await notes(); assert.deepEqual(box.map(n => [n.text, n.from, n.link]).sort(), [['No-shows on video calls', 'Listener', 'https://forum.example/1'], ['Paying in cash', 'Listener', 'https://forum.example/1'], ['Refund takes a week', 'Listener', null]]); assert.doesNotMatch(JSON.stringify(box), /their own words/);
  const [, gone] = await w.ask(w.owner, 'POST', `/ideas/${box.find(n => /cash/.test(n.text)).id}/remove`); assert.equal(open(three), false); w.base.undo.back(gone.undo, w.owner); assert.equal(open(three), true); assert.equal((await notes()).length, 3);
  w.base.next.done(two, 'Done', w.gita); assert.deepEqual((await notes()).map(n => n.text).sort(), ['No-shows on video calls', 'Paying in cash']);
  w.O.setSetting('poster_extra', { round: true }); await w.ask(w.owner, 'POST', '/extra', { kind: 'round' }); const r = await w.tools.claude.call('poster_round', { kind: 'round' }), i = r.ideas?.find(x => /No-shows/.test(x.text)); assert.ok(i, JSON.stringify(r).slice(0, 300)); assert.equal(i.from, 'listener'); assert.doesNotMatch(JSON.stringify(r), /their own words/);
  const saved = await w.tools.claude.call('save_post', { round: r.round, voice: 'founder', lane: 'planned', kind: 'joke', text: 'Your client forgot the call again', idea_ids: [i.id] }); assert.ok(!saved.error, saved.error); assert.equal(open(one), false); assert.equal(open(three), true);
});
test('a post a person wrote follows the same rules, and only the owner approves it', async () => {
  const w = office(), write = (d) => w.ask(w.owner, 'POST', '/posts', { voice: 'founder', kind: 'joke', text: 'A joke a person wrote', ...d }), [, { id }] = await write({}); assert.equal(w.row(id).status, 'draft'); assert.ok(w.row(id).owner_only);
  for (const bad of [{ text: '' }, { text: 'a'.repeat(300) }, { kind: 'news' }, { voice: 'x' }, { kind: undefined }]) assert.equal((await write(bad))[0], 400, JSON.stringify(bad).slice(0, 60));
});
test('Today: one line for all posts, only for the owner', () => {
  const w = office(); w.draft(); w.draft(); assert.deepEqual(w.tools.today(w.owner).map(j => [j.id, j.title, j.group]), [['poster-posts', '2 posts to read', 'approve']]); assert.deepEqual(w.tools.today(w.gita), []);
});
test('switched off, it has no address, no job and no action, and its open ideas stay as reminders', async () => {
  const w = office(); w.base.next.add({ tool: 'poster', type: 'idea', ref: 'a', line: 'No-shows', user: w.owner }); assert.equal(w.tools.claude.list().length, 5); w.tools.switchTool(w.owner, 'poster', false);
  assert.equal((await w.ask(w.owner, 'GET', '/calendar'))[0], 404); assert.equal(w.tools.claude.list().length, 0); await w.tools.runJobs(); assert.equal(w.db.prepare(`SELECT COUNT(*) n FROM job_runs WHERE tool='poster'`).get().n, 0); assert.deepEqual(w.tools.today(w.owner).map(j => j.type), ['idea']);
});
test('in the real app: a sign-in that comes back while Poster is off is refused in plain words', async (t) => {
  const x = await serveFakeX(), app = await startApp({ env: { X_API: x.base } }); t.after(async () => { await app.stop(); await x.stop(); }); const owner = await app.owner();
  app.open(db => db.prepare(`INSERT OR REPLACE INTO settings VALUES ('toolsOff','["poster"]')`).run()); const r = await app.req('/x-callback?state=a&code=good-code', { as: owner }); assert.match(await r.text(), /switched off/); assert.equal((await app.req('/api/poster/calendar', { as: owner })).status, 404); assert.equal((await app.req('/api/me', { as: owner })).status, 200);
});
