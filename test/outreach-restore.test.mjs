// Putting a backup back must never send something a second time, or reach someone who said no meanwhile.
import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { makeDb } from './helpers/outreach.mjs';
import { makeBase } from '../base/base.mjs';
import { runChanges } from '../base/changes.mjs';
import { allTools } from '../base/tools.mjs';
import { initOutreach } from '../outreach/db.mjs';
import { backupNow } from '../outreach/backup.mjs';
import { addDnc, isDnc } from '../base/dnc.mjs';
import { canSend } from '../outreach/queue.mjs';
import { due } from '../tools/poster/posts.mjs';
import { makeWorker } from '../outreach/worker.mjs';
import { boxOf } from '../base/email/boxes.mjs';
import { makeSender } from '../base/email/sender.mjs';
import { sendList } from '../tools/prospector/send.mjs';
import { makeCommunity, switchCommunity } from '../tools/poster/community.mjs';
import { makeX } from '../tools/poster/x.mjs';
import { block, forget } from '../base/prospects.mjs';
import { fakeX } from './helpers/fake-x.mjs';
import { listBackups, restoreBackup } from '../outreach/restore.mjs';

const { all: TOOLS } = await allTools(), tools = TOOLS;
const NOW = Date.parse('2026-12-29T06:00:00Z'), DAY = 86400_000;
const open = (file) => { return initOutreach(makeDb(file), () => NOW); };
const look = (file, fn) => { const O = open(file); try { return fn(O); } finally { O.db.close(); } };
const one = (O, sql, ...a) => ({ ...O.db.prepare(sql).get(...a) });

// Yesterday's backup with everything that could still leave, and the app's own file from today
function setup(t, before = () => {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leader-restore-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const file = path.join(dir, 'leads.db'), O = open(file); O.db.exec('PRAGMA journal_mode=WAL');
  O.db.exec(`INSERT INTO users (id,username,name,pass_hash,role) VALUES (1,'owner','Olive Owner','x','owner');
    INSERT INTO gmaps_leads (key,name,email,phone,outreach_status) VALUES ('a','Sample Clinic','a@clinic.example','90000 10001','new'),('b','Demo Gym','b@gym.example','90000 10002','replied');
    INSERT INTO messages (id,lead_key,kind,to_email,subject,body,status,approved_by,approved_at,attempts,next_try_at) VALUES (1,'a','first','a@clinic.example','Hi','Hello','approved',1,${NOW - DAY},1,5);
    INSERT INTO messages (id,lead_key,kind,to_email,subject,body,status,in_reply_to,approved_by) VALUES (2,'b','reply','b@gym.example','Re','Yes','approved','<r1>',1);
    INSERT INTO messages (id,lead_key,kind,to_email,subject,body,status,message_id) VALUES (3,'b','first','b@gym.example','Hi','Hello','unsure','<m3>'),(4,'b','followup1','b@gym.example','Hi','Hello','sent','<m4>');
    INSERT INTO replies (id,lead_key,message_id,handled_at) VALUES (1,'b','<r1>',${NOW - DAY});
    INSERT INTO prospects (id,website,url,imported_at,decision) VALUES (1,'coach.example','https://coach.example',1,'fits'),(2,'yoga.example','https://yoga.example',1,'fits');
    INSERT INTO prospect_emails (id,prospect_id,number,subject,body,status,approved_by) VALUES (1,1,1,'Hi','Hello','approved',1),(2,2,1,'Hi','Hello','approved',1);
    INSERT INTO prospect_replies (id,prospect_id,message_id,from_email,received_at,label,handled_at,test) VALUES (1,1,'<p1>','c@coach.example',1,'interested',5,0);
    INSERT INTO prospect_outbox (id,prospect_id,email_id,state,test,created_at) VALUES (1,1,1,'queued',0,1);
    INSERT INTO prospect_outbox (id,prospect_id,reply_id,subject,body,state,test,created_at) VALUES (2,1,1,'Re','Sure','queued',0,1);`);
  const post = O.db.prepare(`INSERT INTO poster_posts (id,voice,lane,kind,text,original,status,created_at,at,approved_by,posting_at) VALUES (?,?,'planned','tip','A sample post','A sample post',?,?,?,1,?)`);
  post.run(1, 'founder', 'approved', NOW - DAY, NOW - 60_000, null); post.run(2, 'brand', 'draft', NOW - DAY, NOW - 60_000, null); post.run(3, 'brand', 'approved', NOW - DAY, NOW - 60_000, NOW - DAY);
  O.setSetting('sending', { live: true, paused: false }); O.setSetting('prospectSending', { live: true });
  O.setSetting('poster_x', { on: true, since: 1, accounts: { founder: { name: '@sample' } } }); O.setSetting('poster_community', { on: true, since: 1 }); O.setSetting('poster_auto', { on: true, since: 1 });
  before(O); const backup = backupNow(O.db, path.join(dir, 'backups'), NOW - DAY);
  return { dir, file, backup, O, go: (o = {}) => { if (O.db.isOpen) O.db.close(); return restoreBackup({ tools, file, backup, now: NOW, ...o }); } };
}

test('nothing that was approved goes out again by itself', (t) => {
  const s = setup(t), r = s.go(); assert.equal(r.error, undefined); assert.equal(r.day, '2026-12-28'); assert.equal(r.drafts, 6);
  look(s.file, (O) => {
    assert.deepEqual(O.db.prepare('SELECT id,status FROM messages ORDER BY id').all().map(m => ({ ...m })), [{ id: 1, status: 'draft' }, { id: 2, status: 'draft' }, { id: 3, status: 'unsure' }, { id: 4, status: 'sent' }]);
    assert.deepEqual(one(O, 'SELECT approved_by, approved_at, attempts, next_try_at FROM messages WHERE id=1'), { approved_by: null, approved_at: null, attempts: 0, next_try_at: null });
    assert.equal(one(O, 'SELECT handled_at h FROM replies').h, null, 'the reply waits for an answer again');
    assert.deepEqual(O.db.prepare('SELECT status FROM prospect_emails').all().map(m => m.status), ['draft', 'draft']);
    assert.deepEqual(O.db.prepare('SELECT id,state,body FROM prospect_outbox').all().map(m => ({ ...m })), [{ id: 2, state: 'failed', body: 'Sure' }], 'an answer keeps its words');
    assert.equal(one(O, 'SELECT handled_at h FROM prospect_replies').h, null);
    assert.deepEqual(O.db.prepare('SELECT id,status FROM poster_posts ORDER BY id').all().map(m => ({ ...m })), [{ id: 1, status: 'draft' }, { id: 2, status: 'draft' }, { id: 3, status: 'approved' }], 'one that may already be on X is left for a person');
    assert.deepEqual(due(O, NOW).map(p => p.id), []);
  });
});
// The four real senders, with stand-ins for Gmail, X and the community. The plain copy is the control: it does send
test('the real senders send everything from a copied backup, and nothing from a restored one', async (t) => {
  const x = fakeX(), secret = () => ({ xId: 'the-id', xSecret: 'the-secret' }), xApp = (O) => makeX({ O, secret, send: x.send, now: () => NOW, callback: 'http://127.0.0.1:5178/x-callback' });
  const s = setup(t); s.O.setSetting('poster_x', {}); const app = xApp(s.O);
  await app.finishConnect({ state: new URL(app.startConnect('founder', { id: 1 }).url).searchParams.get('state'), code: 'good-code' }); assert.deepEqual(app.switchOn(true, { id: 1 }), { ok: true });
  s.O.db.exec(`INSERT INTO prospect_contacts (prospect_id,email,source_url,found_at,confirmed_by,first_name) VALUES (1,'me@coach.example','https://coach.example/',1,1,'Asha')`);
  s.O.db.exec(`UPDATE poster_posts SET at=${NOW - 60_000}, status='approved', confirm_json='[]' WHERE id=1`);
  s.O.setSetting('identity', { senderName: 'Asha', legalName: 'Sample Media', address: '1 Sample Road', signature: 'Asha' }); s.O.setSetting('inbox', { lastOkAt: NOW }); s.O.setSetting('prospectInbox', { lastOkAt: NOW });
  s.O.setSetting('prospects', { ...s.O.getSetting('prospects', {}), senderName: 'Asha', testAddress: 'tester@home.example' });
  const backup = backupNow(s.O.db, path.join(s.dir, 'backups'), NOW - DAY);
  const send = async (O) => {
    const out = [], had = x.posts.length, box = (name) => ({ ready: true, domain: 'us.example', address: 'me@us.example', async send(m) { out.push(`${name} ${m.to}`); }, async findSent() { return false; } });
    const o = { O, now: () => NOW, random: () => 0, resolver: { resolveMx: async () => [{ exchange: 'mx.example', priority: 1 }], resolve4: async () => [], resolve6: async () => [] } };
    for (let i = 0; i < 3; i++) { for (const make of [() => makeWorker({ ...o, mailer: box('Mailer') }), () => makeSender({ ...o, O: boxOf(O, 'prospector'), lists: () => [sendList(O)], mailer: box('Prospects') })]) await make().tick(); O.setSetting('nextSendAt', 0); O.setSetting('prospectNextSend', 0); }
    await xApp(O).run(); await makeCommunity({ O, secret: () => 'k'.repeat(40), now: () => NOW, send: async () => { out.push('community'); return new Response('{"ok":true,"url":"https://meeticulous.com/community/p/x"}', { status: 201 }); } }).run();
    return [...new Set([...out.map(l => l.split(' ')[0]), ...x.posts.slice(had).map(() => 'X')])].sort();
  };
  const copied = path.join(s.dir, 'copied.db'); fs.copyFileSync(backup, copied); const C = open(copied); try { assert.deepEqual(await send(C), ['Mailer', 'Prospects', 'X', 'community'], 'the control must send'); } finally { C.db.close(); }
  assert.equal(s.go({ backup }).error, undefined); const R = open(s.file); try { assert.deepEqual(await send(R), []); } finally { R.db.close(); }
});
test('an email of any tool that waited in the backup is read again before it goes, and counted once', (t) => {
  const s = setup(t, (O) => {
    const b = makeBase(O, () => NOW - DAY), user = { id: 1, role: 'owner', active: 1 }, { id } = b.customers.add({ name: 'Sample Shop', email: 'shop@sample.example', tool: 'caller', user, brandId: 1 }), contactId = b.customers.get(id, user).contacts[0].id;
    for (const [tool, ref] of [['mailer', '1'], ['quoter', 'q1']]) assert.ok(b.email.queue({ tool, ref, customerId: id, contactId, brandId: 1, subject: 'Hi', body: 'Hello', approvedBy: user }).ok); O.db.prepare(`INSERT INTO mailer_drafts (id,action_id,customer_id,brand_id,contact_id,subject,body,state,email_id) VALUES (1,1,?,1,?,'Hi','Hello','approved',1)`).run(id, contactId);
  }); assert.equal(s.go().drafts, 6 + 2);
  look(s.file, (O) => { assert.deepEqual(O.db.prepare('SELECT state FROM emails_out').all().map(m => m.state), ['back', 'back']); assert.match(one(O, 'SELECT error e FROM emails_out').e, /28 December was restored/); assert.throws(() => O.db.exec(`UPDATE emails_out SET state='waiting'`), /not changed/); });
});
test('every sender is stopped, and says why', (t) => {
  const s = setup(t); s.go();
  look(s.file, (O) => {
    for (const k of ['sending', 'prospectSending']) { const v = O.getSetting(k); assert.equal(v.paused, true); assert.equal(v.live, true); assert.match(v.pausedReason, /backup from 28 December/); }
    assert.match(canSend(O, { ...one(O, 'SELECT * FROM messages WHERE id=1'), status: 'approved', approved_by: 1 }, { now: NOW }).reason, /paused/);
    assert.equal(O.getSetting('poster_x').on, false); assert.ok(O.getSetting('poster_x').accounts.founder, 'the X accounts stay'); assert.equal(O.getSetting('poster_community').on, false);
  });
});
test('hands-off mode does not post an old draft by itself', (t) => {
  const s = setup(t); s.go();
  look(s.file, (O) => assert.deepEqual(O.db.prepare(`SELECT owner_only o FROM poster_posts WHERE status='draft'`).all().map(p => /backup/.test(p.o)), [true, true]));
});
test('someone who said no after the backup stays blocked', (t) => {
  const s = setup(t);
  addDnc(s.O, { email: 'a@clinic.example', phone: '90000 10001', reason: 'asked us to stop' }); addDnc(s.O, { domain: 'coach.example' }); addDnc(s.O, { email: 'gone@yoga.example', hide: true });
  const r = s.go(); assert.equal(r.blocked, 3); assert.equal(r.blockedLost, false);
  look(s.file, (O) => { for (const who of [{ email: 'a@clinic.example' }, { phone: '9000010001' }, { domain: 'coach.example' }, { email: 'gone@yoga.example' }]) assert.ok(isDnc(O, who), JSON.stringify(who)); });
});
test('someone blocked before the backup is not added twice', (t) => {
  const s = setup(t, (O) => addDnc(O, { email: 'old@clinic.example', hide: true })); assert.equal(s.go().blocked, 0);
  look(s.file, (O) => assert.equal(one(O, 'SELECT COUNT(*) n FROM dnc').n, 1));
});
test('the replaced file is kept whole, and the backup is not touched', (t) => {
  const s = setup(t); s.O.db.exec(`UPDATE gmaps_leads SET notes='written today' WHERE key='a'`); const was = fs.readFileSync(s.backup);
  const r = s.go(); assert.equal(path.dirname(r.kept), path.join(s.dir, 'backups'));
  look(path.join(r.kept, 'leads.db'), (O) => assert.equal(one(O, `SELECT notes FROM gmaps_leads WHERE key='a'`).notes, 'written today'));
  look(s.file, (O) => assert.equal(one(O, `SELECT notes FROM gmaps_leads WHERE key='a'`).notes, null));
  assert.ok(was.equals(fs.readFileSync(s.backup))); assert.deepEqual(fs.readdirSync(s.dir).filter(f => /restoring/.test(f)), []);
});
test('a damaged database is replaced, and the owner hears that newer blocks are lost', (t) => {
  const s = setup(t); s.O.db.close(); for (const x of ['-wal', '-shm']) fs.rmSync(s.file + x, { force: true }); fs.writeFileSync(s.file, 'this is not a database');
  const r = s.go(); assert.equal(r.error, undefined); assert.equal(r.blockedLost, true); assert.equal(fs.readFileSync(path.join(r.kept, 'leads.db'), 'utf8'), 'this is not a database');
  look(s.file, (O) => assert.equal(one(O, 'SELECT COUNT(*) n FROM gmaps_leads').n, 2));
});
test('a missing database can be put back too', (t) => {
  const s = setup(t); s.O.db.close(); fs.rmSync(s.file); const r = s.go(); assert.equal(r.kept, null); assert.equal(r.blockedLost, true); assert.ok(fs.existsSync(s.file));
});
test('a file that is not ours, or is broken, changes nothing', (t) => {
  const s = setup(t), other = path.join(s.dir, 'other.db'), broken = path.join(s.dir, 'broken.db'); const d = new DatabaseSync(other); d.exec('CREATE TABLE notes (a)'); d.close(); fs.writeFileSync(broken, 'nonsense');
  s.O.db.close(); const was = fs.readFileSync(s.file);
  for (const backup of [other, broken, path.join(s.dir, 'none.db'), s.file]) { assert.ok(restoreBackup({ tools, file: s.file, backup, now: NOW }).error, backup); assert.ok(was.equals(fs.readFileSync(s.file))); }
  assert.deepEqual(fs.readdirSync(s.dir).filter(f => /restoring/.test(f)), []); assert.deepEqual(fs.readdirSync(path.join(s.dir, 'backups')), ['leads-2026-12-28.db']);
});
test('while another program has the file open, nothing changes', (t) => {
  const s = setup(t), r = restoreBackup({ tools, file: s.file, backup: s.backup, now: NOW }); assert.match(r.error, /Claude/); assert.equal(one(s.O, 'SELECT COUNT(*) n FROM gmaps_leads').n, 2);
  assert.deepEqual(fs.readdirSync(path.join(s.dir, 'backups')), ['leads-2026-12-28.db']); s.O.db.close();
});
test('a backup from before Mailer, Poster and Prospects can be put back', (t) => {
  const s = setup(t), old = path.join(s.dir, 'backups', 'leads-2026-09-01.db'); const d = new DatabaseSync(old); runChanges(d, TOOLS.slice(0, 1)); d.exec(`INSERT INTO gmaps_leads (key,name) VALUES ('z','Sample Old')`); d.close();
  const r = s.go({ backup: old }); assert.equal(r.error, undefined); assert.equal(r.drafts, 0); look(s.file, (O) => assert.equal(O.getSetting('sending').paused, true));
});
test('changes left behind by a file that is gone are kept, and never mixed into the backup', (t) => {
  const s = setup(t); s.O.db.exec(`UPDATE gmaps_leads SET notes='written today'`); fs.copyFileSync(s.file + '-wal', path.join(s.dir, 'left')); s.O.db.close(); fs.rmSync(s.file); fs.renameSync(path.join(s.dir, 'left'), s.file + '-wal');
  const r = s.go(); assert.equal(r.error, undefined); assert.equal(r.blockedLost, true); assert.ok(fs.statSync(path.join(r.kept, 'leads.db-wal')).size > 0); assert.equal(fs.existsSync(s.file + '-wal'), false);
  look(s.file, (O) => assert.deepEqual([one(O, 'PRAGMA quick_check').quick_check, one(O, `SELECT notes FROM gmaps_leads WHERE key='a'`).notes], ['ok', null]));
});
test('when the last move fails, the file in use is still there and whole', (t) => {
  const s = setup(t); s.O.db.exec(`UPDATE gmaps_leads SET notes='written today'`); s.O.db.close();
  const move = t.mock.method(fs, 'renameSync', () => { throw Object.assign(new Error('no'), { code: 'EPERM' }); }), r = s.go(); move.mock.restore();
  assert.match(r.error, /nothing was changed/); look(s.file, (O) => assert.equal(one(O, 'SELECT notes FROM gmaps_leads').notes, 'written today')); assert.deepEqual(fs.readdirSync(path.join(s.dir, 'backups')), ['leads-2026-12-28.db']);
  fs.writeFileSync(s.file, 'broken'); fs.writeFileSync(s.file + '-wal', 'newest'); const again = t.mock.method(fs, 'renameSync', () => { throw Object.assign(new Error('no'), { code: 'EPERM' }); }); assert.ok(s.go().error); again.mock.restore(); assert.equal(fs.readFileSync(s.file + '-wal', 'utf8'), 'newest', 'a damaged file keeps its parts too');
});
test('restoring twice in the same second does not remove what the first one kept', (t) => {
  const s = setup(t), a = s.go(), b = s.go(); assert.ok(b.error); assert.ok(fs.existsSync(path.join(a.kept, 'leads.db')));
});
test('leads.db is there at every moment of a restore', (t) => {
  const s = setup(t); s.O.db.close(); let missing = 0; for (const name of ['copyFileSync', 'rmSync', 'renameSync', 'mkdirSync']) { const real = fs[name]; t.mock.method(fs, name, (...a) => { const r = real(...a); if (!fs.existsSync(s.file)) missing++; return r; }); }
  assert.equal(s.go().error, undefined); assert.equal(missing, 0);
});
test('a file held by another program gives a message, not a crash', { skip: process.platform !== 'win32' && 'only Windows locks an open file' }, (t) => {
  const s = setup(t), next = path.join(s.dir, 'leads-restoring.db'), held = new DatabaseSync(next); held.exec('CREATE TABLE a (b)'); try { assert.ok(s.go().error); } finally { held.close(); } assert.ok(fs.existsSync(s.file)); assert.equal(s.go().error, undefined);
});
test('an empty file the app made after the real one was gone is not taken for the real list', (t) => {
  const s = setup(t); s.O.db.close(); fs.rmSync(s.file); open(s.file).db.close(); assert.equal(s.go().blockedLost, true);
});
test('a block made with another key is told, and the others still come along', (t) => {
  const s = setup(t, (O) => addDnc(O, { email: 'old@clinic.example', hide: true })); s.O.setSetting('dncKey', 'another'); addDnc(s.O, { email: 'new@clinic.example', hide: true }); addDnc(s.O, { phone: '90000 10001' });
  const r = s.go(); assert.equal(r.blockedLost, true); assert.equal(r.blocked, 1); look(s.file, (O) => { assert.ok(isDnc(O, { phone: '9000010001' })); assert.ok(isDnc(O, { email: 'old@clinic.example' })); });
});
test('someone blocked or deleted in Prospects since then loses their details again', (t) => {
  const s = setup(t, (O) => { for (const id of [1, 2]) O.db.prepare(`INSERT INTO prospect_contacts (prospect_id,email,source_url,found_at,confirmed_by,first_name) VALUES (?,?,'https://x.example/',1,1,'Asha')`).run(id, `me${id}@x.example`); });
  block(s.O, 1, { id: 1 }, NOW); forget(s.O, 2, { id: 1 }, NOW); assert.equal(s.go().error, undefined);
  look(s.file, (O) => { assert.equal(one(O, 'SELECT COUNT(*) n FROM prospect_contacts').n, 0); assert.deepEqual(O.db.prepare('SELECT id, decision FROM prospects').all().map(p => ({ ...p })), [{ id: 1, decision: 'blocked' }]); assert.ok(isDnc(O, { email: 'me1@x.example' }) && isDnc(O, { email: 'me2@x.example' })); });
});
test('switched back on, the community gets no old post by itself', async (t) => {
  const s = setup(t, (O) => { O.db.exec(`UPDATE poster_posts SET voice='founder', confirm_json='[]'`); O.db.prepare(`INSERT INTO poster_posts (id,voice,lane,kind,text,original,status,created_at,held,approved_by) VALUES (4,'founder','planned','tip','By hand','By hand','approved',?,1,1)`).run(NOW - DAY); }); s.go();
  const O = open(s.file), sent = []; try {
    const K = 'k'.repeat(40); assert.deepEqual(switchCommunity(O, true, K, { id: 1 }, NOW), { ok: true });
    for (let h = 1; h < 24; h++) await makeCommunity({ O, secret: () => K, now: () => NOW + h * 3600_000, send: async (u, o) => { sent.push(o.body); return new Response('{}', { status: 500 }); } }).run();
    assert.deepEqual(sent, []); assert.equal(O.getSetting('poster_auto').on, false);
  } finally { O.db.close(); }
});
test('old sign-ins do not come back', (t) => {
  const s = setup(t, (O) => O.db.exec(`INSERT INTO sessions VALUES ('h',1,${NOW + DAY})`)); s.go(); look(s.file, (O) => assert.equal(one(O, 'SELECT COUNT(*) n FROM sessions').n, 0));
});
test('the list shows our backups, newest first', (t) => {
  const s = setup(t), dir = path.join(s.dir, 'backups'); for (const f of ['leads-2026-12-25.db', 'leads-2026-12-26-before-upgrade.db', 'leads-2026-12-26-before-upgrade-poster-2.db', 'notes.db', 'leads-2026-12-27.db.partial']) fs.writeFileSync(path.join(dir, f), '');
  assert.deepEqual(listBackups(dir), ['leads-2026-12-28.db', 'leads-2026-12-26-before-upgrade.db', 'leads-2026-12-26-before-upgrade-poster-2.db', 'leads-2026-12-25.db']); assert.deepEqual(listBackups(path.join(s.dir, 'none')), []); s.O.db.close();
});
test('a customer who said no after the backup stays blocked in the shared list too', (t) => {
  const s = setup(t, (O) => { makeBase(O, () => NOW).customers.fill(); }), b = makeBase(s.O, () => NOW), id = (O, ref) => O.db.prepare(`SELECT customer_id id FROM customer_sources WHERE tool='leader' AND ref=?`).get(ref).id; assert.ok(b.dnc.block(id(s.O, 'b'), 'Said no', { id: 1, role: 'owner' }).ok);
  s.O.db.exec(`INSERT INTO never_sites (website,at) VALUES ('new.example',${NOW})`); s.O.db.prepare('UPDATE customers SET never_at=? WHERE id=?').run(NOW, id(s.O, 'a')); assert.equal(s.go().error, undefined);
  look(s.file, (O) => { const back = makeBase(O, () => NOW); for (const ref of ['a', 'b']) assert.equal(back.dnc.has({ customerId: id(O, ref) }), true, ref); assert.equal(back.dnc.has({ website: 'https://new.example' }), true); assert.equal(back.dnc.has({ phone: '90000 10002' }), true); assert.equal(one(O, 'SELECT COUNT(*) n FROM next_actions WHERE done_at IS NULL').n, 0); });
});
test('someone no old tool knows, a secret address and a bounce that became a real no stay blocked too', (t) => {
  const own = { id: 1, role: 'owner', active: 1 }, ids = {};
  const s = setup(t, (O) => {
    O.db.exec(`INSERT INTO tool_access (user_id,tool) VALUES (1,'prospector') ON CONFLICT DO NOTHING; UPDATE users SET prospects=1`); O.db.exec(`INSERT INTO prospect_contacts (prospect_id,email,source_url,found_at,confirmed_by,first_name) VALUES (1,'asha@mail.example','https://coach.example/',1,1,'Asha')`);
    const b = makeBase(O, () => NOW); ids.name = b.customers.add({ name: 'Demo Only A Name', tool: 'caller', brandId: 2, user: own }).id; ids.other = b.customers.add({ name: 'Demo Free', tool: 'caller', brandId: 2, user: own }).id; b.customers.fill(); addDnc(O, { email: 'was@bounced.example', reason: 'Email bounced' }); O.setSetting('dncKey', 'k');
  }), b = makeBase(s.O, () => NOW), half = s.O.db.prepare(`SELECT customer_id id FROM customer_sources WHERE tool='prospector' AND ref='1'`).get().id;
  assert.ok(b.dnc.block(ids.name, 'No', own).ok); assert.ok(b.dnc.block(half, 'No', own).ok); addDnc(s.O, { email: 'was@bounced.example', reason: 'Asked us to stop' }); assert.equal(s.go().error, undefined);
  look(s.file, (O) => { const back = makeBase(O, () => NOW); assert.equal(back.dnc.has({ customerId: ids.name }), true); assert.equal(back.dnc.has({ customerId: half }), true); assert.equal(back.dnc.has({ customerId: ids.other }), false); assert.equal(back.dnc.has({ email: 'asha@mail.example' }), true); assert.equal(one(O, `SELECT reason FROM dnc WHERE email='was@bounced.example'`).reason, 'Asked us to stop'); });
});
test('each new tool takes back its own approvals, in the same step, or nothing is restored', (t) => {
  const tool = (restored) => [...TOOLS, { id: 'demo', name: 'Demo', changes: [{ n: 1, name: 'x', up: (db) => db.exec('CREATE TABLE IF NOT EXISTS demo_posts (id INTEGER PRIMARY KEY, approved_by)') }], restored }];
  const s = setup(t, (O) => { runChanges(O.db, tool()); O.db.exec('INSERT INTO demo_posts VALUES (1,1)'); }), was = () => fs.readFileSync(s.file); s.O.db.close(); const before = was();
  for (const bad of [() => { throw new Error('broke'); }, async () => {}]) { assert.ok(s.go({ tools: tool(bad) }).error); assert.ok(before.equals(was()), 'nothing changed'); }
  assert.equal(s.go({ tools: tool((db) => { db.exec('UPDATE demo_posts SET approved_by=NULL'); }) }).error, undefined); look(s.file, (O) => assert.equal(one(O, 'SELECT approved_by a FROM demo_posts').a, null));
});
