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
import { copied, never, posted } from '../tools/listener/questions.mjs';
import { isQuiet, lookOnX } from '../tools/listener/x.mjs';
import { fakeX } from './helpers/fake-x.mjs';
import { makeDb } from './helpers/outreach.mjs';

const { all: tools } = await allTools(), HOUR = 3_600_000, DAY = 24 * HOUR, owner = { id: 1, role: 'owner', active: 1 }, T = Date.parse('2027-01-04T10:00:00+05:30');
test('after a restore reading is off, and no answered post and nobody who is left alone comes back', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'listener-restore-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })); const file = path.join(dir, 'leads.db'), clock = { t: T }, x = fakeX(); x.now = () => clock.t; x.who = 'meeticulous';
  const open = () => { const O = initOutreach(makeDb(file), () => clock.t), b = makeBase(O, () => clock.t, { secrets: () => ({ xId: 'the-id', xSecret: 'the-secret' }), xSend: x.send, callback: 'http://127.0.0.1/x-callback' }); b.x.keep('poster', () => 0); return { O, b, db: O.db }; }; let w = open();
  w.db.exec(`INSERT INTO users (id,username,name,pass_hash,role) VALUES (1,'owner','Olive Owner','x','owner')`); assert.ok((await w.b.x.link.finishConnect({ state: new URL(w.b.x.link.startConnect('brand', owner).url).searchParams.get('state'), code: 'good-code' })).ok);
  const post = (id, by) => ({ id, author_id: by, text: `Sample post ${id}`, created_at: new Date(clock.t - HOUR).toISOString() }), rows = () => w.db.prepare('SELECT q.link_key k, q.closed_at c, q.why_closed why, q.asked, q.author_key a, r.posted_at p, r.copied_text t FROM listener_questions q JOIN listener_replies r ON r.question_id=q.id ORDER BY q.link_key').all();
  w.O.setSetting('listener', { x: { on: true, accounts: ['sample_one'], topics: [], rivals: [] } }); x.feed = () => [post('101', '1'), post('102', '2'), post('103', '3')]; await lookOnX(w.b);
  const backup = backupNow(w.db, path.join(dir, 'backups'), clock.t); // all three are open in it
  clock.t += HOUR; assert.ok(copied(w.b, 1, { text: 'A kind line for you.' }, owner).ok); assert.ok(posted(w.b, 1, { yes: true }, owner).ok); assert.ok(never(w.b, 2, owner).ok); clock.t += DAY; x.feed = () => [post('104', '4')]; await lookOnX(w.b); assert.ok(copied(w.b, 4, { text: 'Another dry line.' }, owner).ok); assert.ok(posted(w.b, 4, { yes: true }, owner).ok); const key4 = rows()[3].a; w.db.close();
  const r = restoreBackup({ tools, file, backup, now: clock.t }); assert.equal(r.error, undefined); assert.equal(r.blockedLost, false); w = open(); const all = rows(); assert.equal(settings(w.b).x.on, false); assert.deepEqual(settings(w.b).x.accounts, ['sample_one']);
  assert.deepEqual(all.map(q => [q.k, q.why, !!q.p]), [['x:101', 'posted', true], ['x:102', 'skipped', false], ['x:103', null, false], ['x:104', 'posted', true]]); assert.equal(all[0].t, 'A kind line for you.'); assert.deepEqual(all.map(q => q.asked), ['', '', '', ''], 'the words are older than a day'); assert.equal(isQuiet(w.b, key4), true); assert.equal(w.db.prepare('SELECT COUNT(*) n FROM listener_quiet WHERE until IS NULL').get().n, 1);
  w.O.setSetting('listener', { x: { ...settings(w.b).x, on: true } }); const before = x.calls.length; await lookOnX(w.b); assert.equal(x.calls.length, before, 'a look that was paid isn\'t paid again'); clock.t += DAY; x.feed = () => [post('101', '1'), post('104', '4'), post('105', '2'), post('106', '4')]; await lookOnX(w.b); assert.equal(rows().filter(q => !q.c).length, 1, 'only the one that was open then'); w.db.close();
});
test('a database with Listener\'s first tables and data in them gets the new columns, and loses nothing', () => {
  const db = openDb(':memory:'), early = tools.map(x => (x.id === 'listener' ? { ...x, changes: x.changes.slice(0, 1) } : x)); runChanges(db, early);
  db.exec(`INSERT INTO listener_places (id,name,may_name) VALUES (1,'X','yes'); INSERT INTO listener_questions (id,link,link_key,place_id,brand_id,asked,wants_reply,added_at,due_at,late_at) VALUES (1,'https://x.com/i/status/5','x:5',1,2,'How?',1,1,1,9); INSERT INTO listener_replies (question_id,text) VALUES (1,'Like this.')`);
  runChanges(db, tools); const q = db.prepare('SELECT q.*, r.text, r.claude_no, r.tool_ok FROM listener_questions q JOIN listener_replies r ON r.question_id=q.id').get(); assert.deepEqual([q.found_by, q.found_in, q.author_key, q.times_again, q.text, q.claude_no, q.tool_ok, q.asked], ['person', null, null, 0, 'Like this.', 0, 0, 'How?']);
  db.exec(`INSERT INTO listener_questions (link,link_key,place_id,brand_id,asked,wants_reply,added_at,due_at,late_at) VALUES ('l','x:6',1,2,'The version before still writes',1,1,1,9)`);
});
