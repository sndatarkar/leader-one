// An old backup must not offer a post on X again that was answered since, or a person who is never answered again. And an older database with data in it gets the new columns.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeBase } from '../base/base.mjs';
import { openDb, runChanges } from '../base/changes.mjs';
import { allTools } from '../base/tools.mjs';
import { backupNow } from '../outreach/backup.mjs';
import { initOutreach } from '../outreach/db.mjs';
import { restoreBackup } from '../outreach/restore.mjs';
import { settings } from '../tools/listener/db.mjs';
import { copied, jobs, never, posted, saveReply } from '../tools/listener/questions.mjs';
import { money, spend } from '../base/x.mjs';
import { isQuiet, lookOnX } from '../tools/listener/x.mjs';
import { fakeX } from './helpers/fake-x.mjs';
import { makeDb } from './helpers/outreach.mjs';

const connect = async (w, x) => { for (const [voice, who] of [['founder', 'sndatarkar'], ['brand', 'meeticulous']]) { x.who = who; assert.ok((await w.b.x.link.finishConnect({ state: new URL(w.b.x.link.startConnect(voice, owner).url).searchParams.get('state'), code: 'good-code' })).ok); } };
const { all: tools } = await allTools(), HOUR = 3_600_000, DAY = 24 * HOUR, owner = { id: 1, role: 'owner', active: 1 }, T = Date.parse('2027-01-04T10:00:00+05:30');
test('after a restore reading is off, and no answered post and nobody who is left alone comes back', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'listener-restore-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })); const file = path.join(dir, 'leads.db'), clock = { t: T }, x = fakeX(); x.now = () => clock.t; x.who = 'meeticulous';
  const open = () => { const O = initOutreach(makeDb(file), () => clock.t), b = makeBase(O, () => clock.t, { secrets: () => ({ xId: 'the-id', xSecret: 'the-secret' }), xSend: x.send, callback: 'http://127.0.0.1/x-callback' }); b.x.keep('poster', () => 0); return { O, b, db: O.db }; }; let w = open();
  w.db.exec(`INSERT INTO users (id,username,name,pass_hash,role) VALUES (1,'owner','Olive Owner','x','owner')`); await connect(w, x);
  const post = (id, by) => ({ id, author_id: by, text: `Sample post ${id}`, created_at: new Date(clock.t - HOUR).toISOString() }), rows = () => w.db.prepare('SELECT q.link_key k, q.closed_at c, q.why_closed why, q.asked, q.author_key a, r.posted_at p, r.copied_text t FROM listener_questions q JOIN listener_replies r ON r.question_id=q.id ORDER BY q.link_key').all();
  w.O.setSetting('listener', { x: { on: true, accounts: ['sample_one'], topics: [], rivals: [] } }); x.feed = () => [post('101', '1'), post('102', '2'), post('103', '3')]; await lookOnX(w.b);
  const backup = backupNow(w.db, path.join(dir, 'backups'), clock.t); // all three are open in it
  clock.t += HOUR; assert.ok(copied(w.b, 1, { text: 'A kind line for you.' }, owner).ok); assert.ok(posted(w.b, 1, { yes: true }, owner).ok); assert.ok(never(w.b, 2, owner).ok); clock.t += DAY; x.feed = () => [post('104', '4')]; await lookOnX(w.b); assert.ok(copied(w.b, 4, { text: 'Another dry line.' }, owner).ok); assert.ok(posted(w.b, 4, { yes: true }, owner).ok); const key4 = rows()[3].a; w.db.close();
  const r = restoreBackup({ tools, file, backup, now: clock.t }); assert.equal(r.error, undefined); assert.equal(r.blockedLost, false); w = open(); const all = rows(); assert.equal(settings(w.b).x.on, false); assert.deepEqual(settings(w.b).x.accounts, ['sample_one']);
  assert.deepEqual(all.map(q => [q.k, q.why, !!q.p]), [['x:101', 'posted', true], ['x:102', 'skipped', false], ['x:103', 'late', false], ['x:104', 'posted', true]]); assert.equal(all[0].t, 'A kind line for you.'); assert.deepEqual(all.map(q => q.asked), ['', '', '', ''], 'the words are older than a day'); assert.equal(isQuiet(w.b, key4), true); assert.equal(w.db.prepare('SELECT COUNT(*) n FROM listener_quiet WHERE until IS NULL').get().n, 1);
  w.O.setSetting('listener', { x: { ...settings(w.b).x, on: true } }); const before = x.calls.length; await lookOnX(w.b); assert.equal(x.calls.length, before, 'a look that was paid isn\'t paid again'); clock.t += DAY; x.feed = () => [post('101', '1'), post('104', '4'), post('105', '2'), post('106', '4')]; await lookOnX(w.b); assert.equal(rows().filter(q => !q.c).length, 0); w.db.close();
});
test('a database with Listener\'s first tables and data in them gets the new columns, and loses nothing', () => {
  const db = openDb(':memory:'), early = tools.map(x => (x.id === 'listener' ? { ...x, changes: x.changes.slice(0, 1) } : x)); runChanges(db, early);
  db.exec(`INSERT INTO listener_places (id,name,may_name) VALUES (1,'X','yes'); INSERT INTO listener_questions (id,link,link_key,place_id,brand_id,asked,wants_reply,added_at,due_at,late_at) VALUES (1,'https://x.com/i/status/5','x:5',1,2,'How?',1,1,1,9); INSERT INTO listener_replies (question_id,text) VALUES (1,'Like this.')`);
  runChanges(db, tools); const q = db.prepare('SELECT q.*, r.text, r.claude_no, r.tool_ok FROM listener_questions q JOIN listener_replies r ON r.question_id=q.id').get(); assert.deepEqual([q.found_by, q.found_in, q.author_key, q.times_again, q.text, q.claude_no, q.tool_ok, q.asked], ['person', null, null, 0, 'Like this.', 0, 0, 'How?']);
  db.exec(`INSERT INTO listener_questions (link,link_key,place_id,brand_id,asked,wants_reply,added_at,due_at,late_at) VALUES ('l','x:6',1,2,'The version before still writes',1,1,1,9)`);
});
// A file of its own, a backup of it, and what came after
async function file(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'listener-restore-')), file = path.join(dir, 'leads.db'), x = fakeX(), w = { now: T, x, path: file }; x.now = () => w.now; x.feed = () => []; t.after(() => { if (w.db.isOpen) w.db.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });
  const open = () => { const O = initOutreach(makeDb(file), () => w.now), b = makeBase(O, () => w.now, { secrets: () => ({ xId: 'the-id', xSecret: 'the-secret' }), xSend: x.send, callback: 'http://127.0.0.1/x-callback' }); b.x.keep('poster', () => 0); Object.assign(w, { O, b, db: O.db }); }; open();
  w.db.exec(`INSERT INTO users (id,username,name,pass_hash,role) VALUES (1,'owner','Olive Owner','x','owner')`); await connect(w, x);
  return Object.assign(w, { on: () => w.O.setSetting('listener', { x: { on: true, accounts: ['sample_one'], topics: [], rivals: [] } }), post: (id, by) => ({ id, author_id: by, text: `Sample post ${id}`, created_at: new Date(w.now - HOUR).toISOString() }), backup: () => backupNow(w.db, path.join(dir, 'backups'), w.now), restore(backup) { if (w.db.isOpen) w.db.close(); const r = restoreBackup({ tools, file, backup, now: w.now }); assert.equal(r.error, undefined); open(); return r; }, costs: () => w.db.prepare('SELECT at, voice, post_id p, usd FROM poster_costs ORDER BY at, usd').all().map(r => ({ ...r })) });
}
test('what X charged since the backup still counts after a restore, once, also after a second restore', async (t) => {
  const w = await file(t), post = w.db.prepare(`INSERT INTO poster_posts (id,voice,lane,kind,text,original,status,created_at) VALUES (?,'brand','planned','tip','A sample','A sample','posted',?)`); post.run(1, T); spend(w.O, 0.015, { voice: 'brand', post: 1, at: T }); const reserved = spend(w.O, 0.05, { voice: 'brand', at: T + 1 }), backup = w.backup();
  w.db.prepare('UPDATE poster_costs SET usd=0.02 WHERE id=?').run(reserved); post.run(2, T + 5); spend(w.O, 0.005, { voice: 'brand', post: 1, at: T + 2 }); spend(w.O, 0.015, { voice: 'founder', post: 2, at: T + 5 }); for (let i = 0; i < 2; i++) spend(w.O, 0.01, { voice: 'brand', at: T + 6 }); w.O.setSetting('poster_money', { budget: 22, used: 1.5 }); const before = money(w.O).used, costs = w.costs();
  w.restore(backup); assert.equal(money(w.O).used, before); assert.deepEqual(w.costs(), costs.map(c => (c.p === 2 ? { ...c, p: null } : c))); w.now += HOUR; w.restore(backup); assert.equal(money(w.O).used, before); assert.equal(w.costs().length, costs.length);
});
test('the costs come over from a file without Listener\'s new columns too', async (t) => {
  const w = await file(t), backup = w.backup(); spend(w.O, 3, { voice: 'brand', at: T + 9 }); const before = money(w.O).used; w.db.exec('DROP TRIGGER listener_never_found; DROP TRIGGER listener_never_answered; DROP INDEX idx_listener_look; DROP INDEX idx_listener_author'); for (const c of ['found_by', 'found_in', 'there_at', 'author_key', 'look_id', 'times_again']) w.db.exec(`ALTER TABLE listener_questions DROP COLUMN ${c}`); w.restore(backup); assert.equal(money(w.O).used, before);
});
test('a look that had failed for free in the backup and was paid since isn\'t asked for again', async (t) => {
  const w = await file(t); w.on(); w.x.down = true; await lookOnX(w.b); const backup = w.backup(); w.x.down = false; w.now += 11 * 60_000; w.x.feed = () => [w.post('101', '1')]; await lookOnX(w.b); const paid = money(w.O).used; w.restore(backup); w.on(); w.now += HOUR; const asked = w.x.calls.length; await lookOnX(w.b); assert.equal(w.x.calls.length, asked); assert.equal(money(w.O).used, paid); assert.equal(w.db.prepare('SELECT error FROM listener_looks').get().error, null);
});
test('a reply that was copied since the backup still asks whether it was posted, keeps its words, and its writer is left alone', async (t) => {
  const w = await file(t); w.on(); w.x.feed = () => [w.post('300', '8')]; await lookOnX(w.b); const backup = w.backup(); w.now += DAY; w.x.feed = () => [w.post('301', '9')]; await lookOnX(w.b); assert.ok(copied(w.b, 1, { text: 'Another kind line.' }, owner).error ?? true); assert.ok(copied(w.b, 2, { text: 'A kind line here.' }, owner).ok); w.restore(backup);
  const q = () => w.db.prepare(`SELECT q.id, q.closed_at c, r.copied_text t, r.from_backup f FROM listener_questions q JOIN listener_replies r ON r.question_id=q.id WHERE q.link_key='x:301'`).get(); assert.deepEqual([q().c, q().t, q().f], [null, 'A kind line here.', 1]); w.on(); w.now += DAY; w.x.feed = () => [w.post('302', '9')]; await lookOnX(w.b); assert.equal(w.db.prepare(`SELECT COUNT(*) n FROM listener_questions WHERE link_key='x:302'`).get().n, 0); assert.ok(posted(w.b, q().id, { yes: true }, owner).ok);
});
test('posts that nobody had answered in the backup are over, and only a written reply is asked about', async (t) => {
  const w = await file(t); w.on(); w.x.feed = () => Array.from({ length: 10 }, (_, i) => w.post(String(400 + i), String(i + 1))); await lookOnX(w.b); saveReply(w.b, 1, { text: 'Half a joke' }, owner); const backup = w.backup(); w.db.close(); fs.rmSync(w.path); for (const x of ['-wal', '-shm']) fs.rmSync(w.path + x, { force: true }); w.restore(backup); assert.deepEqual(jobs(w.b, owner).filter(j => j.type === 'question').map(j => j.title), ['Did you post it?']); assert.equal(w.db.prepare(`SELECT COUNT(*) n FROM listener_questions WHERE why_closed='late'`).get().n, 9);
});
test('after a restore "Not yet" and then Reply on X works for the post that was copied', async (t) => {
  const w = await file(t); w.on(); w.x.feed = () => [w.post('300', '8')]; await lookOnX(w.b); const backup = w.backup(); w.now += HOUR; assert.ok(copied(w.b, 1, { text: 'A kind line here.' }, owner).ok); w.restore(backup); assert.ok(posted(w.b, 1, { yes: false }, owner).ok); assert.ok(copied(w.b, 1, { text: 'A kind line here.' }, owner).ok); assert.ok(posted(w.b, 1, { yes: true }, owner).ok); assert.equal(w.db.prepare('SELECT COUNT(*) n FROM listener_quiet').get().n, 1);
});
test('a reply that was never copied isn\'t marked as copied after a restore, and what was typed since comes along', async (t) => {
  const w = await file(t); w.on(); w.x.feed = () => [w.post('300', '8'), w.post('301', '9'), w.post('302', '10')]; await lookOnX(w.b); saveReply(w.b, 2, { text: 'Typed before' }, owner); saveReply(w.b, 3, { text: 'We run Meeticulous, a kind line' }, owner); const backup = w.backup(); w.now += HOUR; saveReply(w.b, 1, { text: 'Typed after' }, owner); saveReply(w.b, 2, { text: 'Typed before, better now' }, owner); assert.ok(never(w.b, 3, owner).ok); w.restore(backup);
  assert.deepEqual(w.db.prepare('SELECT q.why_closed why, r.text, r.copied_at c, r.copied_text t, r.from_backup f FROM listener_questions q JOIN listener_replies r ON r.question_id=q.id ORDER BY q.id').all().map(r => ({ ...r })), [{ why: null, text: 'Typed after', c: null, t: null, f: 0 }, { why: null, text: 'Typed before, better now', c: null, t: null, f: 0 }, { why: 'skipped', text: 'We run Meeticulous, a kind line', c: null, t: null, f: 0 }]); assert.ok(copied(w.b, 1, { text: 'We run Meeticulous, our tea is good.' }, owner).ok, 'a pitch that never went out uses up nothing');
});
