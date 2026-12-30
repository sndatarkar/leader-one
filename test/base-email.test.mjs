// The one sender for every tool. Nothing leaves twice, without a yes, or to someone who said no, whatever happens in between.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { mailOffice, MONDAY } from './helpers/mail.mjs';

const MIN = 60_000, DAY = 86_400_000, MEET = 2;
const until = async (fn) => { for (let i = 0; i < 200 && !fn(); i++) await new Promise(r => setImmediate(r)); };
// an approved email in either list: its row, its state, and its name on the screen
async function approved(w, list) {
  if (list === 'emails_out') { const { id } = w.queue(w.person()); return { id, ref: `o${id}`, state: () => w.mail(id).state }; }
  const { id } = w.draft(), r = await w.post(`/emails/m${id}/approve`); assert.equal(r.code, 200, r.error); return { id, ref: `m${id}`, state: () => w.msg(id).status };
}

test('an email of a tool waits ten seconds, leaves once, and stands in the history', async () => {
  const w = mailOffice(), id = w.person(), r = w.queue(id); assert.ok(r.ok, r.error); await w.go(1, 0); assert.equal(w.box.out.length, 0, 'Undo still works'); w.clock.add(10_000); await w.go(4);
  assert.equal(w.box.out.length, 1); const [m] = w.box.out; assert.equal(m.to, 'studio1@sample1.example'); assert.match(m.text, /1 Sample Road[\s\S]*Reply STOP/); assert.equal(w.mail(r.id).state, 'sent');
  assert.deepEqual(w.b.history.of(id, w.gita).filter(h => h.what === 'email_sent').map(h => [h.tool, h.text]), [['quoter', 'Your quote']]); assert.equal(w.b.customers.get(id, w.gita).brands[1].status, 'contacted');
});
for (const list of ['emails_out', 'messages']) {
  test(`the plug is pulled before the claim, ${list}: it still leaves, once`, async () => {
    const w = mailOffice(), m = await approved(w, list); w.clock.add(MIN); const { b } = w.start(); await b.email.run(); w.clock.add(10 * MIN); await b.email.run(); assert.equal(w.box.out.length, 1); assert.equal(m.state(), 'sent');
  });
  test(`the plug is pulled after the claim, ${list}: it is never sent blindly, and a person says what happened`, async () => {
    const w = mailOffice(), m = await approved(w, list); w.clock.add(MIN); w.box.before = () => new Promise(() => {}); w.b.email.run(); await until(() => m.state() === 'sending'); assert.equal(m.state(), 'sending', '"sending" is saved before it leaves');
    w.box.before = null; const { b, tools } = w.start(); await b.email.run(); await b.email.run(); assert.equal(w.box.out.length, 0); assert.equal(m.state(), 'unsure'); assert.ok(tools.today(w.gita).some(j => j.id === `problem-${m.ref}`));
    assert.equal((await w.post(`/emails/${m.ref}/settle`, {})).code, 400); assert.equal((await w.post(`/emails/${m.ref}/settle`, { sent: false })).code, 200); w.clock.add(DAY); await b.email.run(); assert.equal(w.box.out.length, 0, 'without a new yes nothing leaves');
  });
  test(`the plug is pulled after it left, ${list}: the Sent folder knows, and it isn't sent again`, async () => {
    const w = mailOffice(), m = await approved(w, list), send = w.box.send; w.clock.add(MIN); w.box.send = async (x) => { await send(x); return new Promise(() => {}); }; w.b.email.run(); await until(() => w.box.out.length); w.box.send = send; assert.equal(w.box.out.length, 1);
    const { b } = w.start(); await b.email.run(); w.clock.add(10 * MIN); await b.email.run(); assert.equal(w.box.out.length, 1); assert.equal(m.state(), 'sent');
  });
}
test('the limits count every list together: the pause between emails, the hour, the hours and the day', async () => {
  const w = mailOffice(); for (let i = 0; i < 7; i++) { await approved(w, 'emails_out'); await approved(w, 'messages'); } w.clock.add(MIN);
  await w.go(6, 1000); assert.equal(w.box.out.length, 1, 'a pause between emails to new people'); await w.go(100, MIN);
  const left = w.db.prepare(`SELECT sent_at t FROM messages WHERE sent_at>0 UNION ALL SELECT sent_at FROM emails_out WHERE sent_at>0 ORDER BY 1`).all().map(r => r.t); assert.ok(left.length > 10); assert.ok(w.db.prepare(`SELECT COUNT(*) n FROM messages WHERE status='sent'`).get().n && w.db.prepare(`SELECT COUNT(*) n FROM emails_out WHERE state='sent'`).get().n, 'both lists');
  for (const [i, t] of left.entries()) { assert.ok(left.filter(x => x > t - 60 * MIN && x <= t).length <= 10, 'never more than 10 in an hour'); if (i) assert.ok(t - left[i - 1] >= 2 * MIN); }
  const night = mailOffice(); night.clock.t = MONDAY + 9 * 60 * MIN; night.queue(night.person()); night.clock.add(MIN); await night.go(2, 0); assert.equal(night.box.out.length, 0); assert.match(night.b.email.may(night.mail(1), night.clock.t).reason, /hours/);
  const full = mailOffice(), { cap } = await full.get('/status'); full.clock.add(3 * 60 * MIN); for (let i = 0; i < cap; i++) full.message(full.lead(), { sent_at: MONDAY }); full.queue(full.person()); full.clock.add(MIN); await full.go(2, 0); assert.equal(full.box.out.length, 0); assert.match(full.b.email.may(full.mail(1), full.clock.t).reason, /daily limit/);
});
test('someone who talked to us gets their email at any hour. New people wait', async () => {
  const w = mailOffice(); w.clock.t = MONDAY + 10 * 60 * MIN; const id = w.person(); w.talked(id); w.queue(id); w.queue(w.person()); w.clock.add(MIN); await w.go(3, MIN); assert.deepEqual(w.box.out.map(m => m.to), ['studio1@sample1.example']);
});
test('two tools write first to one address: one email', async () => {
  const w = mailOffice(), to = { email: 'both@sample.example', phone: '' }, { id } = w.draft(to), other = w.person(to); assert.equal((await w.post(`/emails/m${id}/approve`)).code, 200); assert.ok(w.queue(other).ok); w.clock.add(MIN); await w.go(4);
  assert.equal(w.box.out.filter(m => m.to === 'both@sample.example').length, 1);
});
test('and the database refuses the second one by itself, both ways round', () => {
  const w = mailOffice(), o = w.queue(w.person({ email: 'one@sample.example', phone: '' })).id, m = w.message(w.lead({ email: 'one@sample.example' }), { status: 'approved' }); w.db.exec(`UPDATE emails_out SET state='sending', sent_at=1, test=0 WHERE id=${o}`); assert.throws(() => w.db.exec(`UPDATE messages SET status='sending' WHERE id=${m}`), /already emailed/);
  const x = mailOffice(), a = x.queue(x.person({ email: 'one@sample.example', phone: '' })).id; x.message(x.lead({ email: 'one@sample.example' })); assert.throws(() => x.db.exec(`UPDATE emails_out SET state='sending', sent_at=1, test=0 WHERE id=${a}`), /already emailed/);
});
test('the same quote is not queued twice, and may be again once it came back', async () => {
  const w = mailOffice(), id = w.person(), a = w.queue(id, { ref: 'same' }); assert.match(w.queue(id, { ref: 'same' }).error, /already on its way/); assert.ok(w.b.email.takeBack(a.id).ok); assert.ok(w.queue(id, { ref: 'same' }).ok); assert.ok(w.b.email.takeBack(a.id).error); w.clock.add(MIN); await w.go(3); assert.equal(w.box.out.length, 1);
});
test('STOP to a quote blocks for every tool, and what waits for them stays here', async () => {
  const w = mailOffice(), id = w.person(), a = w.queue(id); w.clock.add(MIN); await w.go(); assert.equal(w.box.out.length, 1); const more = w.queue(id, { subject: 'One more' }); assert.ok(more.ok, more.error); w.incoming({ from: 'studio1@sample1.example', ids: [w.mail(a.id).message_id], text: 'STOP' }); await w.go(3);
  assert.equal(w.box.out.length, 1); assert.equal(w.mail(more.id).state, 'back'); assert.equal(w.b.customers.get(id, w.gita).never, true); assert.match(w.queue(id).error, /Never contact/);
  const x = mailOffice(), who = x.person(), r = x.queue(who); x.b.dnc.block(who, 'Asked us', x.gita); assert.throws(() => x.db.exec(`UPDATE emails_out SET state='sending' WHERE id=${r.id}`), /never contact/);
});
test('an answer to a quote is a reply in Mailer', async () => {
  const w = mailOffice(), id = w.person(), a = w.queue(id); w.clock.add(MIN); await w.go(); w.incoming({ from: 'studio1@sample1.example', ids: [w.mail(a.id).message_id], text: 'When can you start?' }); await w.go(); const [j] = w.jobs(); assert.deepEqual([j.type, j.customerId, j.said], ['reply', id, 'When can you start?']); assert.equal(w.b.customers.get(id, w.gita).brands[1].status, 'replied');
});
test('changed after the yes: nothing leaves, and a person sees why', async () => {
  for (const [what, change] of [['a wrong address', (w, id) => w.b.customers.wrongContact(w.contact(id), w.gita)], ['emails stopped', (w, id) => w.b.customers.stopEmails(id, 1, 'They asked', w.gita)], ['lost', (w, id) => w.b.customers.setStatus(id, 1, 'lost', w.gita)], ['blocked', (w, id) => w.b.dnc.block(id, 'Asked us', w.gita)],
    ['another address', (w, id) => w.db.prepare(`UPDATE customer_contacts SET value='new@sample.example', same='new@sample.example' WHERE id=?`).run(w.contact(id))]]) { const w = mailOffice(), id = w.person(), r = w.queue(id); w.clock.add(1000); change(w, id); w.clock.add(MIN); await w.go(2); assert.equal(w.box.out.length, 0, what); assert.equal(w.mail(r.id).state, 'back', what); assert.ok(w.mail(r.id).error, what); }
});
test('refused at once: no such brand, a gap to fill in, an address of somebody else, nobody who said yes', () => {
  const w = mailOffice(), id = w.person(); assert.match(w.queue(id, { brandId: 99 }).error, /brand/); assert.match(w.queue(id, { body: 'Hello [name]' }).error, /\[name\]/); assert.ok(w.queue(id, { contactId: w.contact(w.person()) }).error); assert.ok(w.queue(id, { approvedBy: null }).error); assert.equal(w.count('emails_out'), 0);
});
test('the words of an approved email can not change, and SQL can not send one to somebody else or without a yes', () => {
  const w = mailOffice(), id = w.person(), r = w.queue(id); for (const sql of [`body='Other'`, `to_email='x@sample.example'`, `approved_by=3`]) assert.throws(() => w.db.exec(`UPDATE emails_out SET ${sql} WHERE id=${r.id}`), /not changed/, sql);
  assert.throws(() => w.db.prepare(`INSERT INTO emails_out (tool,ref,customer_id,contact_id,to_email,brand_id,subject,body,approved_by,approved_at,leave_at) VALUES ('quoter','x',?,?,'x@sample.example',1,'a','b',1,1,1)`).run(id, w.contact(id)), /does not belong/);
  assert.throws(() => w.db.prepare(`INSERT INTO emails_out (tool,ref,customer_id,contact_id,to_email,brand_id,subject,body,leave_at) VALUES ('quoter','x',?,?,'studio1@sample1.example',1,'a','b',1)`).run(id, w.contact(id)), /CHECK/);
});
test('it waited for days, because the PC was off: a person reads it again', async () => {
  const w = mailOffice(), r = w.queue(w.person()); w.clock.add(4 * DAY); await w.go(2); assert.equal(w.box.out.length, 0); assert.equal(w.mail(r.id).state, 'back'); assert.match(w.mail(r.id).error, /read it again/);
});
test('files go along as they were approved. Changed, or outside the folder: nothing leaves', async (t) => {
  const w = mailOffice(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mail-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); w.b.outside.data = path.join(dir, 'data'); fs.mkdirSync(w.b.outside.data); const f = path.join(w.b.outside.data, 'q.pdf'); fs.writeFileSync(f, '%PDF-1 sample'); fs.writeFileSync(path.join(dir, 'secret.pdf'), '%PDF-1 no');
  const a = w.person(), z = w.person(); w.talked(a); w.talked(z); const files = [{ name: 'q.pdf', as: 'Quote.pdf' }]; assert.match(w.queue(a, { files: [{ name: '../secret.pdf' }] }).error, /own folder/); assert.ok(w.queue(a, { files }).ok); w.clock.add(MIN); await w.go(); assert.equal(w.box.out[0].attachments.at(-1).filename, 'Quote.pdf');
  const r = w.queue(z, { files }); fs.writeFileSync(f, '%PDF-1 other'); w.clock.add(MIN); await w.go(); assert.equal(w.box.out.length, 1); assert.match(w.mail(r.id).error, /changed after/);
});
test('what the app tells its owner also goes when sending is paused. Nothing else does', async () => {
  const w = mailOffice(), sending = w.O.getSetting('sending', {}); w.O.setSetting('sending', { ...sending, testAddress: '' }); assert.match(w.b.email.toOwner({ subject: 'x', text: 'y' }).error, /own email/); w.O.setSetting('sending', sending); w.O.setSetting('owner.email', 'owner@media.example'); w.b.email.toOwner({ subject: 'Backup is late', text: 'Look at it.' }); w.queue(w.person()); await w.post('/pause'); w.clock.add(MIN); await w.go(3); assert.deepEqual(w.box.out.map(m => [m.to, m.subject]), [['owner@media.example', 'Backup is late']]);
});
test('test mode: it goes to the owner and says so, and nothing is written down about the customer', async () => {
  const w = mailOffice({ live: false }), id = w.person(), r = w.queue(id); w.clock.add(MIN); await w.go(); assert.deepEqual([w.box.out[0].to, w.box.out[0].subject], ['owner@media.example', '[Test] Your quote']); assert.equal(w.mail(r.id).test, 1); assert.equal(w.b.customers.get(id, w.gita).brands[1].wrote, false); assert.equal(w.b.history.of(id, w.gita).filter(h => h.what === 'email_sent').length, 0);
});
test('going live takes every waiting email of every list back to a person', async () => {
  const w = mailOffice({ live: false }); w.message(w.lead(), { test: 1 }); const a = await approved(w, 'emails_out'), m = await approved(w, 'messages'); assert.equal((await w.post('/live', { understood: true }, w.owner)).code, 400); const r = await w.post('/live', { understood: true, rules: true }, w.owner); assert.equal(r.code, 200, r.error); assert.deepEqual([a.state(), m.state()], ['back', 'draft']);
  w.clock.add(MIN); await w.go(3); assert.equal(w.box.out.length, 0);
});
test('Mailer is off: its emails wait, a quote still goes, and STOP is still read', async () => {
  const w = mailOffice(), m = await approved(w, 'messages'), who = w.person(), a = w.queue(who); w.O.setSetting('toolsOff', ['mailer']); w.clock.add(MIN); await w.go(3); assert.deepEqual(w.box.out.map(x => x.to), ['studio1@sample1.example']); assert.equal(m.state(), 'approved');
  w.incoming({ from: 'studio1@sample1.example', ids: [w.mail(a.id).message_id], text: 'stop' }); await w.go(); assert.equal(w.b.customers.get(who, w.gita).never, true); w.O.setSetting('toolsOff', []); await w.go(2); assert.equal(w.box.out.length, 2);
});
test('refused, no connection, a wrong password', async () => {
  const w = mailOffice(), id = w.person(), a = w.queue(id); w.box.errors.push({ kind: 'rejected' }); w.clock.add(MIN); await w.go(); assert.equal(w.mail(a.id).state, 'failed'); assert.equal(w.b.customers.get(id, w.gita).never, false, 'a wrong address is not a no'); assert.ok(w.queue(id).error);
  const x = mailOffice(), c = x.queue(x.person()); for (let i = 0; i < 4; i++) x.box.errors.push({ kind: 'temporary', message: 'later' }); x.clock.add(MIN); await x.go(1, 10 * MIN); assert.equal(x.mail(c.id).state, 'waiting'); await x.go(1, 31 * MIN); await x.go(1, 121 * MIN); await x.go(); assert.equal(x.mail(c.id).state, 'failed'); assert.match(x.mail(c.id).error, /Gave up after 4/);
  const y = mailOffice(), d = y.queue(y.person()); y.box.errors.push({ kind: 'auth' }); y.clock.add(MIN); await y.go(); assert.equal(y.mail(d.id).state, 'waiting'); assert.match((await y.get('/status')).pausedReason, /password/);
});
// It knows only "messages", so what it writes must still pass, and the database must stop it where the new list was first
test('going back to the version before this one: its writes pass, and it sends nothing twice', async () => {
  const w = mailOffice(), m = await approved(w, 'messages'); w.queue(w.person()); w.clock.add(MIN); await w.go(3); assert.equal(w.box.out.length, 2); assert.equal(m.state(), 'sent'); assert.equal(w.count('messages', `status='approved'`), 0);
  const key = w.lead({ email: 'studio1@sample1.example' }), late = w.message(key, { status: 'approved' }); assert.throws(() => w.db.exec(`UPDATE messages SET status='sending', sent_at=1, message_id='<x>' WHERE id=${late}`), /already emailed/);
  const other = w.message(w.lead(), { status: 'approved' }); w.db.exec(`UPDATE messages SET status='sending', sent_at=${w.clock.t}, message_id='<y>' WHERE id=${other}; UPDATE messages SET status='sent' WHERE id=${other}`); w.db.prepare(`INSERT INTO replies (lead_key,message_id,from_email,subject,body,received_at,label) VALUES (?,'<z>','x@sample.example','Re','Hi',?,'unsure')`).run(w.msg(other).lead_key, w.clock.t);
  await w.go(3); const c = w.of('leader', w.msg(other).lead_key); assert.deepEqual(w.b.history.of(c, w.gita).filter(h => ['email_sent', 'reply'].includes(h.what)).map(h => h.what).sort(), ['email_sent', 'reply'], 'and forward again: each has its line in the history, once');
});
test('the version before this one can put aside a first email that this one refuses, and one that was not sent is not counted', () => {
  const w = mailOffice(); w.db.prepare(`UPDATE emails_out SET state='unsure', sent_at=? WHERE id=?`).run(w.clock.t, w.queue(w.person()).id); assert.equal(w.b.email.settle(1, false, w.gita).ok, true); assert.deepEqual([w.mail(1).state, w.mail(1).sent_at], ['back', null]);
  const x = mailOffice(), o = x.queue(x.person({ email: 'one@sample.example', phone: '' })).id, m = x.message(x.lead({ email: 'one@sample.example' }), { status: 'approved' }); x.db.exec(`UPDATE emails_out SET state='sending', sent_at=1, message_id='<a>' WHERE id=${o}`); assert.throws(() => x.db.exec(`UPDATE messages SET status='sending', sent_at=1, message_id='<b>' WHERE id=${m}`), /UNIQUE/); // its sender only knows that word
});
