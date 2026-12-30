// The Meeticulous mailbox: sending approved prospect emails and reading replies. No test here connects to anything.
import { test } from 'node:test';
import assert from 'node:assert';
import { makeWorld, upgrade } from './helpers/outreach.mjs';
import { change } from '../base/prospector-tables.mjs';
import { importRows } from '../tools/prospector/import.mjs';
import { decide, detail, forget } from '../tools/prospector/review.mjs';
import { approveEmail, backToDraft, copyEmail, createTemplate, draftEmail, emailList, labelReply, markSent, newToday } from '../tools/prospector/emails.mjs';
import { boxOf } from '../base/email/boxes.mjs';
import { makeSender } from '../base/email/sender.mjs';
import { sendList, mailState, pauseMail, queueAnswer, queueEmail, resumeMail, settleSend, takeBack, turnLive, turnTest } from '../tools/prospector/send.mjs';
import { processReply } from '../base/email/prospects.mjs';
import { makeFinder } from '../tools/prospector/contacts.mjs';
import { addDnc, isDnc } from '../base/dnc.mjs';
import { pollInbox } from '../outreach/inbox.mjs';

const U = { id: 1, role: 'owner' }, G = { id: 2, role: 'gtm_engineer' }, DAY = 86400_000, MIN = 60_000, ME = 'shubham@meeticulous.example', TESTER = 'tester@home.example';
const fail = (kind, message = 'x') => Object.assign(new Error(message), { kind });
function world({ live = false } = {}) { // Wednesday 23 December 2026, 11:30 in India
  const w = makeWorld(); change(w.O, { senderName: 'Olive', testAddress: TESTER }); const t = [1, 2, 3].map(number => createTemplate(w.O, { name: 'T', number, subject: 'Subject ' + number, body: 'Hello {{first_name}}' }, U).id), left = []; let n = 0, next = null, inSent = false;
  const mailer = { ready: true, address: ME, domain: 'meeticulous.example', async send(m) { if (next) { const e = next; next = null; throw e; } left.push(m); }, async findSent() { if (inSent instanceof Error) throw inSent; return inSent; } };
  const sender = makeSender({ O: boxOf(w.O, 'prospector'), lists: () => [sendList(w.O)], mailer, resolver: { resolveMx: async () => [{ exchange: 'mx.example' }] }, now: w.clock.now, random: () => 0 }), fresh = () => w.O.setSetting('prospectInbox', { lastOkAt: w.clock.t }); fresh();
  if (live) w.O.setSetting('prospectSending', { live: true });
  const person = (group = 'A') => { const site = `p${++n}.example`; importRows(w.O, [{ domain: site }], U); const id = w.db.prepare('SELECT id FROM prospects WHERE website=?').get(site).id; decide(w.O, id, { decision: 'fits', group }, U, w.clock.t);
    w.db.prepare(`INSERT INTO prospect_contacts (prospect_id,email,source_url,found_at,confirmed_by,first_name) VALUES (?,?,?,?,1,'Asha')`).run(id, `me@${site}`, `https://${site}/`, w.clock.t); return id; };
  const approved = (id, number = 1) => { const { id: m, error } = draftEmail(w.O, id, t[number - 1], U, w.clock.t); assert.equal(error, undefined); assert.ok(approveEmail(w.O, m, U, w.clock.t).ok); return m; };
  const go = async (minutes = 0) => { w.clock.add(minutes * MIN); fresh(); await sender.tick(); }, queue = (m, u = G) => queueEmail(w.O, m, u, w.clock.t, mailState(w.O).live);
  return { ...w, left, mailer, sender, person, approved, go, queue, fresh, failNext: (e) => { next = e; }, sentFolder: (x) => { inSent = x; }, mail: (m) => w.db.prepare('SELECT * FROM prospect_emails WHERE id=?').get(m), out: (m) => w.db.prepare('SELECT * FROM prospect_outbox WHERE email_id=? ORDER BY id DESC LIMIT 1').get(m), seq: (id) => detail(w.O, id, U, w.clock.t).sequence, see: (id) => detail(w.O, id, U, w.clock.t),
    async sentTo(id, number = 1) { const m = approved(id, number); assert.ok(queue(m).ok); await go(10); return m; },
    hear: (m, o = {}) => processReply(w.O, { messageId: `<r${++n}@x>`, ids: [], from: 'x@y.example', subject: 'Re: hi', text: 'Hello', receivedAt: w.clock.t, ...(typeof m === 'number' ? { ids: [w.db.prepare('SELECT message_id FROM prospect_outbox WHERE email_id=? ORDER BY id DESC LIMIT 1').get(m).message_id] } : {}), ...o }, { now: w.clock.t, self: ME }) };
}

// ---------- test mode ----------
test('in test mode every email goes to the owner, and nothing changes for the person', async () => {
  const w = world(), id = w.person(), m = w.approved(id); assert.deepEqual(w.queue(m), { ok: true }); await w.go();
  assert.deepEqual([w.left.length, w.left[0].to, w.left[0].subject], [1, TESTER, '[Test] Subject 1']); assert.match(w.left[0].text, /Reply STOP/); assert.match(w.left[0].html, /Meeticulous/); assert.deepEqual([w.mail(m).status, w.mail(m).copied_at, w.out(m).state, w.out(m).test], ['approved', null, 'sent', 1]); assert.equal(newToday(w.O, w.clock.t), 0); assert.equal(w.seq(id).sent, 0);
  assert.deepEqual(w.queue(m), { ok: true }, 'a test can be repeated'); await w.go(); assert.equal(w.left.length, 2);
});
test('nothing is queued without approval, a test address or sender details', () => {
  const w = world(), id = w.person(), d = draftEmail(w.O, id, 4, U, w.clock.t); assert.match(w.queue(w.db.prepare('SELECT id FROM prospect_emails').get()?.id ?? d.id).error, /Approve/); const m = w.approved(w.person()); change(w.O, { testAddress: '' }); assert.match(w.queue(m).error, /test/i); change(w.O, { testAddress: TESTER, senderName: '' }); assert.match(w.queue(m).error, /Settings/); assert.ok(queueEmail(w.O, 999, U, w.clock.t, false).error);
});

// ---------- real sending ----------
test('a real email goes to the person once, counts, and starts the wait for the next one', async () => {
  const w = world({ live: true }), id = w.person(), m = await w.sentTo(id); assert.deepEqual([w.left[0].to, w.left[0].subject], ['me@p1.example', 'Subject 1']); assert.equal(w.left[0].messageId, w.out(m).message_id); const e = w.mail(m); assert.deepEqual([e.status, e.sent_by], ['sent', 2]); assert.equal(newToday(w.O, w.clock.t), 1); assert.equal(w.seq(id).state, 'wait'); await w.go(10); assert.equal(w.left.length, 1); assert.ok(w.queue(m).error);
});
test('emails leave one at a time with a pause, in working hours only', async () => {
  const w = world({ live: true }); for (let i = 0; i < 2; i++) w.queue(w.approved(w.person())); await w.go(); assert.equal(w.left.length, 1); await w.go(1); assert.equal(w.left.length, 1); await w.go(1); assert.equal(w.left.length, 2);
  const v = world({ live: true }); v.clock.add(8 * 60 * MIN); v.queue(v.approved(v.person())); await v.go(); assert.equal(v.left.length, 0, '19:30'); await v.go(15 * 60); assert.equal(v.left.length, 1, '10:30 the next day');
});
test('at most 20 new people a day, copied and sent together; the rest wait for tomorrow', async () => {
  const w = world({ live: true }); for (let i = 0; i < 5; i++) copyEmail(w.O, w.approved(w.person()), U, w.clock.t); for (let i = 0; i < 17; i++) w.queue(w.approved(w.person())); for (let i = 0; i < 30; i++) await w.go(3); assert.equal(w.left.length, 15); await w.go(24 * 60); assert.equal(w.left.length, 16);
});
test('a follow-up waits for its day', async () => { const w = world({ live: true }), id = w.person(); await w.sentTo(id); w.queue(w.approved(id, 2)); await w.go(10); assert.equal(w.left.length, 1); await w.go(3 * 24 * 60); assert.equal(w.left.length, 2); });
test('everything is checked again as an email leaves', async () => {
  const cases = { blocked: (w, id) => addDnc(w.O, { email: `me@p${id}.example` }), 'no longer Fits': (w, id) => decide(w.O, id, { decision: 'maybe', removeDetails: true }, U, w.clock.t), deleted: (w, id) => forget(w.O, id, U, w.clock.t), 'group taken away': (w, id) => w.db.prepare('UPDATE prospects SET grp=NULL WHERE id=?').run(id) };
  for (const [name, act] of Object.entries(cases)) { const w = world({ live: true }), id = w.person(); w.queue(w.approved(id)); act(w, id); await w.go(10); assert.equal(w.left.length, 0, name); }
  const w = world({ live: true }); w.queue(w.approved(w.person())); w.O.setSetting('prospectInbox', { lastOkAt: w.clock.t - 16 * MIN }); await w.sender.tick(); assert.equal(w.left.length, 0, 'replies not read'); pauseMail(w.O, G, w.clock.t); await w.go(); assert.equal(w.left.length, 0, 'paused'); assert.match(resumeMail(w.O, G, w.clock.t).error, /owner/); resumeMail(w.O, U, w.clock.t); await w.go(); assert.equal(w.left.length, 1);
});
test('an email copied by hand is not sent as well, and a queued one is not copied', async () => {
  const w = world({ live: true }), a = w.approved(w.person()), b = w.approved(w.person()); copyEmail(w.O, a, U, w.clock.t); assert.match(w.queue(a).error, /copied/); w.queue(b); assert.match(copyEmail(w.O, b, U, w.clock.t).error, /waiting/); assert.ok(markSent(w.O, b, U, w.clock.t).error); assert.ok(backToDraft(w.O, b, U).error);
  const id = w.out(b).id; assert.deepEqual(takeBack(w.O, id, U), { ok: true }); assert.ok(copyEmail(w.O, b, U, w.clock.t).text); assert.ok(takeBack(w.O, id, U).error);
});

// ---------- when something goes wrong ----------
test('a sign-in problem pauses sending and uses up nothing', async () => {
  const w = world({ live: true }), m = w.approved(w.person()); w.queue(m); w.failNext(fail('auth')); await w.go(); assert.equal(mailState(w.O).paused, true); assert.deepEqual([w.out(m).state, w.mail(m).copied_at, newToday(w.O, w.clock.t)], ['queued', null, 0]); resumeMail(w.O, U, w.clock.t); await w.go(10); assert.equal(w.left.length, 1); assert.equal(newToday(w.O, w.clock.t), 1);
});
test('a busy server is tried again later, then given up', async () => { const w = world({ live: true }), m = w.approved(w.person()); w.queue(m); for (const wait of [0, 6, 31, 121]) { w.failNext(fail('temporary')); await w.go(wait); } assert.equal(w.out(m).state, 'failed'); assert.equal(w.mail(m).copied_at, null); assert.equal(newToday(w.O, w.clock.t), 0); assert.ok(w.queue(m).ok, 'a person can try again'); });
test('a refused address is not written to again', async () => { const w = world({ live: true }), id = w.person(), m = w.approved(id); w.queue(m); w.failNext(fail('rejected')); await w.go(); assert.equal(w.seq(id).state, 'bounced'); assert.match(w.queue(m).error, /address/); });
test('when the connection drops or the app stops half way, the Sent folder decides, or a person', async () => {
  for (const [found, state] of [[true, 'sent'], [false, 'unsure']]) { const w = world({ live: true }), m = w.approved(w.person()); w.queue(m); w.failNext(fail(undefined)); w.sentFolder(found); await w.go(); assert.equal(w.out(m).state, state); assert.equal(w.mail(m).status, found ? 'sent' : 'approved'); await w.go(60); assert.equal(w.left.length, 0, 'never sent blindly again'); }
  const w = world({ live: true }), id = w.person(), m = w.approved(id); w.queue(m); w.failNext(fail(undefined)); w.sentFolder(new Error('offline')); await w.go(); assert.equal(w.out(m).state, 'sending'); w.sentFolder(false); await w.go(10); assert.equal(w.seq(id).state, 'unsure'); assert.ok(copyEmail(w.O, m, U, w.clock.t).error); assert.deepEqual(settleSend(w.O, w.out(m).id, false, U), { ok: true }); assert.ok(w.queue(m).ok); await w.go(10); assert.equal(w.left.length, 1);
  const v = world({ live: true }), n = v.approved(v.person()); v.queue(n); v.failNext(fail(undefined)); await v.go(); settleSend(v.O, v.out(n).id, true, U); assert.equal(v.mail(n).status, 'sent');
});
test('many bounces pause sending', async () => { const w = world({ live: true }); for (let i = 0; i < 5; i++) { const m = await w.sentTo(w.person()); w.hear(m, { from: 'mailer-daemon@x', bounce: { failed: true, code: '5.1.1', to: `me@p${i + 1}.example` } }); } assert.equal(mailState(w.O).paused, true); });

// ---------- turning it on ----------
const READY = { smtp: { ok: true }, imap: { ok: true }, spf: { ok: true }, dkim: { ok: true }, dmarc: { ok: true } };
test('only the owner turns on real sending, after every check and a clear yes', async () => {
  const w = world(), checks = { ...READY }, mailer = { ...w.mailer, check: async () => checks }, yes = { understood: true, allowed: true }, live = (u, b) => turnLive(w.O, u, b, { mailer, now: w.clock.now }); w.queue(w.approved(w.person())); assert.match((await live(G, yes)).error, /owner/); assert.ok((await live(U, { understood: true })).error); assert.equal((await live(U, yes)).items.find(i => /test/i.test(i.name)).ok, false);
  await w.go(); const m = w.approved(w.person()); w.queue(m); checks.dkim = { ok: false, detail: 'no DKIM' }; assert.ok((await live(U, yes)).error); checks.dkim = { ok: true }; assert.equal((await live(U, yes)).ok, true); assert.equal(mailState(w.O).live, true); assert.equal(w.out(m), undefined, 'a waiting test never becomes real'); await w.go(10); assert.equal(w.left.length, 1);
  assert.ok(turnTest(w.O, G).error); w.queue(m); assert.ok(turnTest(w.O, U).ok); await w.go(10); assert.equal(w.left.length, 1, 'and a waiting real one never becomes a test');
});

// ---------- replies ----------
test('any reply ends the emails and shows with the person', async () => {
  const w = world({ live: true }), id = w.person(), m = await w.sentTo(id); w.queue(w.approved(id, 2)); assert.equal(w.hear(m, { from: 'asha@elsewhere.example', text: 'Tell me more\n\nOn Wed Olive wrote:\n> Hello' }).label, 'unsure');
  const d = w.see(id); assert.deepEqual([d.replies.length, d.replies[0].body, d.sequence.state], [1, 'Tell me more', 'answer']); assert.deepEqual(emailList(w.O, 'now', w.clock.t).rows.map(r => r.state), ['answer']); await w.go(5 * 24 * 60); assert.equal(w.left.length, 1);
  labelReply(w.O, d.replies[0].id, 'interested', G, w.clock.t); assert.equal(w.seq(id).state, 'replied'); assert.equal(w.hear(m, { messageId: '<r1@x>' }).matched, true);
});
test('a clear stop blocks the person and keeps nothing of theirs', async () => {
  const w = world({ live: true }), id = w.person(), m = await w.sentTo(id); w.hear(m, { from: 'asha@other.example', text: 'Please stop' }); for (const email of ['me@p1.example', 'asha@other.example']) assert.equal(isDnc(w.O, { email }), true); assert.equal(w.see(id).decision, 'blocked'); assert.doesNotMatch(JSON.stringify([w.db.prepare('SELECT * FROM prospect_replies').all(), w.db.prepare('SELECT * FROM prospect_outbox').all(), w.db.prepare('SELECT * FROM dnc').all()]), /asha|Please stop|me@/);
});
test('a stop still counts after the details were deleted', async () => {
  const w = world({ live: true }), id = w.person(), m = await w.sentTo(id), ids = [w.out(m).message_id]; decide(w.O, id, { decision: 'maybe', removeDetails: true }, U, w.clock.t); w.hear(null, { ids, from: 'me@p1.example', text: 'stop' }); assert.equal(isDnc(w.O, { email: 'me@p1.example', domain: 'p1.example' }), true); assert.equal(w.see(id).decision, 'blocked');
  const v = world({ live: true }), k = v.person(), n = await v.sentTo(k), was = [v.out(n).message_id]; decide(v.O, k, { decision: 'maybe', removeDetails: true }, U, v.clock.t); v.hear(null, { ids: was, text: 'Call me' }); assert.equal(v.db.prepare('SELECT COUNT(*) n FROM prospect_replies').get().n, 0, 'the text is not kept for someone who is not a fit');
});
test('replies are found by address too, and mail from anyone else is not kept', async () => {
  const w = world({ live: true }), id = w.person(), m = w.approved(id); copyEmail(w.O, m, U, w.clock.t); markSent(w.O, m, U, w.clock.t); assert.equal(w.hear(null, { from: 'stranger@nowhere.example' }).matched, false); assert.equal(w.hear(null, { from: 'colleague@meeticulous.example' }).matched, false); assert.equal(w.hear(null, { from: ME }).matched, false); assert.equal(w.hear(null, { from: 'Me@p1.example' }).matched, true); assert.equal(w.hear(null, { from: 'desk@p1.example' }).matched, true); assert.equal(w.see(id).replies.length, 2);
  const v = world(); v.person(); assert.equal(v.hear(null, { from: 'me@p1.example' }).matched, false, 'nobody wrote to them'); assert.equal(v.db.prepare('SELECT COUNT(*) n FROM prospect_replies').get().n, 0);
});
test('an automatic reply does not end anything; a bounce means the address does not work', async () => {
  const w = world({ live: true }), id = w.person(), m = await w.sentTo(id); assert.equal(w.hear(m, { auto: true, text: 'I am away' }).label, 'auto'); assert.equal(w.seq(id).state, 'wait'); w.hear(m, { from: 'mailer-daemon@x', bounce: { failed: true, code: '4.2.2', to: 'me@p1.example' } }); assert.equal(w.seq(id).state, 'wait'); w.hear(m, { from: 'mailer-daemon@x', bounce: { failed: true, code: '5.1.1', to: 'me@p1.example' } }); assert.equal(w.seq(id).state, 'bounced');
});
test('a reply to a test email is shown and changes nothing', async () => {
  const w = world(), id = w.person(), m = w.approved(id); w.queue(m); await w.go(); assert.equal(w.hear(m, { from: 'tester@meeticulous.example', text: 'stop' }).label, 'stop'); assert.equal(isDnc(w.O, { domain: 'p1.example' }), false); assert.deepEqual([w.see(id).replies[0].test, w.seq(id).state], [1, 'approved']);
});
test('a person says what a reply meant; a no blocks them', async () => { const w = world({ live: true }), id = w.person(), m = await w.sentTo(id); w.hear(m); const r = w.see(id).replies[0].id; assert.ok(labelReply(w.O, r, 'x', G, w.clock.t).error); assert.deepEqual(labelReply(w.O, r, 'no', G, w.clock.t), { ok: true }); assert.equal(isDnc(w.O, { domain: 'p1.example' }), true); assert.ok(labelReply(w.O, 999, 'later', G, w.clock.t).error); });

// ---------- answers ----------
test('an answer goes to whoever replied, once, at any hour, and does not use the limits', async () => {
  const w = world({ live: true }), id = w.person(), m = await w.sentTo(id); w.hear(m, { from: 'asha@other.example', subject: 'Re: Subject 1', messageId: '<q@x>' }); const r = w.see(id).replies[0].id; assert.ok(queueAnswer(w.O, r, ' ', G, w.clock.t).error); assert.match(queueAnswer(w.O, r, 'Hi [name]', G, w.clock.t).error, /\[name\]/); w.clock.add(10 * 60 * MIN); assert.deepEqual(queueAnswer(w.O, r, 'Here is more', G, w.clock.t), { ok: true }); assert.ok(queueAnswer(w.O, r, 'Again', G, w.clock.t).error); await w.go();
  const a = w.left[1]; assert.deepEqual([a.to, a.subject, a.inReplyTo], ['asha@other.example', 'Re: Subject 1', '<q@x>']); assert.match(a.text, /Here is more/); assert.equal(newToday(w.O, w.clock.t), 1); assert.equal(w.seq(id).state, 'replied'); assert.equal(w.see(id).answers[0].state, 'sent');
});
test('no answer leaves for someone blocked meanwhile, or to a real person in test mode', async () => {
  const w = world({ live: true }), id = w.person(), m = await w.sentTo(id); w.hear(m, { from: 'asha@other.example' }); const r = w.see(id).replies[0].id; queueAnswer(w.O, r, 'Hi', G, w.clock.t); addDnc(w.O, { email: 'asha@other.example' }); await w.go(); assert.equal(w.left.length, 1);
  const v = world({ live: true }), k = v.person(), n = await v.sentTo(k); v.hear(n); turnTest(v.O, U); assert.match(queueAnswer(v.O, v.see(k).replies[0].id, 'Hi', G, v.clock.t).error, /Real sending is off/);
});

test('the inbox of this mailbox has its own place, apart from Mailer', async () => {
  const w = world(), before = w.O.getSetting('inbox'); const r = await pollInbox({ O: boxOf(w.O, 'prospector'), mailer: { address: ME, fetchNew: async () => ({ messages: [{ from: 'a@b.example', ids: [], text: 'x' }], state: { user: ME }, more: false }) }, now: w.clock.now, take: processReply }); assert.equal(r.ok, true); assert.deepEqual(w.O.getSetting('prospectInbox').state, { user: ME }); assert.deepEqual(w.O.getSetting('inbox'), before);
});
test('a database from before the mailbox is upgraded', () => { const w = makeWorld(); w.db.exec('DROP TABLE prospect_outbox; DROP TABLE prospect_replies; ALTER TABLE prospects DROP COLUMN bounced_at'); upgrade(w.db); assert.equal(w.db.prepare('SELECT COUNT(*) n FROM prospect_outbox').get().n, 0); w.db.prepare('SELECT bounced_at FROM prospects').all(); });

// ---------- found by a review ----------
test('a click made in one mode never sends in the other', () => {
  const w = world(), m = w.approved(w.person()); w.O.setSetting('prospectSending', { live: true }); assert.match(queueEmail(w.O, m, G, w.clock.t, false).error, /changed/); assert.match(queueEmail(w.O, m, G, w.clock.t).error, /changed/); assert.equal(w.out(m), undefined);
});
test('a test never goes to a prospect or to someone who said no', async () => {
  for (const act of [(w) => change(w.O, { testAddress: 'me@p1.example' }), (w) => addDnc(w.O, { email: TESTER })]) { const w = world(), m = w.approved(w.person()); assert.ok(w.queue(m).ok); act(w); await w.go(); assert.equal(w.left.length, 0); takeBack(w.O, w.out(m).id, U); assert.match(w.queue(m).error, /test/i); }
});
test('a stop is noticed after the details were deleted, however it was written', async () => {
  const gone = (w, id) => decide(w.O, id, { decision: 'maybe', removeDetails: true }, U, w.clock.t);
  { const w = world({ live: true }), id = w.person(), m = await w.sentTo(id); w.hear(m, { from: 'asha@other.example' }); queueAnswer(w.O, w.see(id).replies[0].id, 'Hi', G, w.clock.t); await w.go(); const ids = [w.left[1].messageId]; gone(w, id); w.hear(null, { ids, from: 'asha@other.example', text: 'Please stop' }); assert.equal(w.see(id).decision, 'blocked', 'to our answer'); assert.equal(isDnc(w.O, { email: 'asha@other.example' }), true); assert.doesNotMatch(JSON.stringify(w.db.prepare('SELECT * FROM prospect_outbox').all()), /"Hi"|other/); }
  for (const [name, email, from] of [['their own domain', 'me@p1.example', 'desk@p1.example'], ['a shared mail service', 'a.b@gmail.com', 'A.B@gmail.com']]) { const w = world({ live: true }), id = w.person(); w.db.prepare('UPDATE prospect_contacts SET email=? WHERE prospect_id=?').run(email, id); const m = w.approved(id); copyEmail(w.O, m, U, w.clock.t); markSent(w.O, m, U, w.clock.t); gone(w, id); assert.doesNotMatch(JSON.stringify(w.db.prepare('SELECT * FROM prospects').all()), /a\.b@/i); w.hear(null, { from, text: 'Please stop' }); assert.equal(w.see(id).decision, 'blocked', name); }
});
test('a reply from an office counts for everyone written to there', async () => {
  const two = async () => { const w = world({ live: true }), ids = [w.person(), w.person()]; for (const [i, id] of ids.entries()) { w.db.prepare('UPDATE prospect_contacts SET email=? WHERE prospect_id=?').run(`p${i}@agency.example`, id); await w.sentTo(id); } return { w, ids }; };
  { const { w, ids } = await two(); w.hear(null, { from: 'office@agency.example', text: 'Please stop' }); for (const id of ids) assert.equal(w.see(id).decision, 'blocked'); }
  { const { w, ids } = await two(); w.hear(null, { from: 'office@agency.example' }); assert.deepEqual(ids.map(id => ['answer', 'replied'].includes(w.seq(id).state)), [true, true]); }
  { const { w, ids } = await two(); w.hear(w.db.prepare('SELECT id FROM prospect_emails WHERE prospect_id=?').get(ids[0]).id, { from: 'p0@agency.example', text: 'Please stop' }); assert.deepEqual(ids.map(id => w.see(id).decision), ['blocked', 'blocked'], 'a stop is taken widely'); }
});
test('an answer that was taken back keeps its words', async () => {
  const w = world({ live: true }), id = w.person(), m = await w.sentTo(id); w.hear(m); const r = w.see(id).replies[0].id; queueAnswer(w.O, r, 'My long answer', G, w.clock.t); takeBack(w.O, w.see(id).answers.at(-1).id, G); let d = w.see(id); assert.deepEqual([d.answers.at(-1).state, d.answers.at(-1).body, d.sequence.state], ['failed', 'My long answer', 'answer']);
  queueAnswer(w.O, r, 'My long answer', G, w.clock.t); turnTest(w.O, U); d = w.see(id); assert.deepEqual([d.answers.at(-1).state, d.answers.at(-1).body], ['failed', 'My long answer']);
});
test('a refused address uses up nothing, and can be corrected', async () => {
  const w = world({ live: true }), id = w.person(), m = w.approved(id); w.queue(m); w.failNext(fail('rejected')); await w.go(); assert.deepEqual([w.mail(m).copied_at, newToday(w.O, w.clock.t), w.seq(id).state], [null, 0, 'bounced']);
  const finder = makeFinder({ O: w.O, now: w.clock.now, reader: { open: async (url) => ({ url, html: '<footer>right@p1.example</footer>' }) } }); await finder.find(id, U); assert.deepEqual(finder.confirm(id, 'right@p1.example', U), { ok: true }); assert.equal(w.seq(id).state, 'approved'); w.queue(m); await w.go(10); assert.equal(w.left[0].to, 'right@p1.example');
});
test('a refused or returned answer comes back to the list, and says nothing about the first address', async () => {
  const w = world({ live: true }), id = w.person(), m = await w.sentTo(id); w.hear(m, { from: 'asha@other.example' }); const r = w.see(id).replies[0].id; queueAnswer(w.O, r, 'Hi', G, w.clock.t); w.failNext(fail('rejected')); await w.go(); assert.deepEqual([w.see(id).answers.at(-1).state, w.seq(id).state], ['failed', 'answer']);
  queueAnswer(w.O, r, 'Hi', G, w.clock.t); await w.go(); assert.equal(w.seq(id).state, 'replied'); w.hear(null, { ids: [w.left.at(-1).messageId], from: 'mailer-daemon@x', bounce: { failed: true, code: '5.1.1', to: 'asha@other.example' } }); assert.equal(w.seq(id).state, 'answer'); assert.equal(w.db.prepare('SELECT bounced_at FROM prospects WHERE id=?').get(id).bounced_at, null);
});
test('a reply still finds the person after someone wrongly said the email was not sent', async () => {
  const w = world({ live: true }), id = w.person(), m = w.approved(id); w.queue(m); w.failNext(fail(undefined)); await w.go(); const old = w.out(m).message_id; settleSend(w.O, w.out(m).id, false, U); w.queue(m); w.hear(null, { ids: [old], from: 'asha@other.example', text: 'Please stop' }); assert.equal(w.see(id).decision, 'blocked'); await w.go(10); assert.equal(w.left.length, 0);
});
test('the database itself refuses a second copy of one real email', async () => { const w = world({ live: true }), m = await w.sentTo(w.person()); assert.throws(() => w.db.prepare(`INSERT INTO prospect_outbox (prospect_id,email_id,state,test,created_at) VALUES (1,?,'queued',0,1)`).run(m), /UNIQUE/); });
