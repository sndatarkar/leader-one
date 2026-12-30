// Two mailboxes, one sender: Mailer's and Prospector's. Neither can send, stop or count for the other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { allTools } from '../base/tools.mjs';
import { MEET, RAJ } from './helpers/base.mjs';
import { mailOffice, MONDAY } from './helpers/mail.mjs';

const { found } = await allTools(), MIN = 60_000, both = found.filter(f => ['mailer', 'prospector'].includes(f.id));
const meetBox = () => { const m = { ready: true, domain: 'meet.example', address: 'asha@meet.example', out: [], errors: [], inbox: [], async send(x) { const e = m.errors.shift(); if (e) throw Object.assign(new Error('x'), e); m.out.push(x); }, async findSent(id) { return m.out.some(x => x.messageId === id); },
  async fetchNew() { return { messages: m.inbox.splice(0), state: { n: 1 }, more: false }; }, async check() { const ok = { ok: true, detail: 'Fine.' }; return { smtp: ok, imap: ok, spf: ok, dkim: ok, dmarc: ok }; } }; return m; };
function office({ live = true, only = both, sending = {} } = {}) {
  const meet = meetBox(), w = mailOffice({ only, outside: { meetMailer: meet, checksOff: true } });
  w.O.setSetting('prospectSending', { live, ...sending }); w.O.setSetting('prospectInbox', { lastOkAt: MONDAY });
  w.O.setSetting('prospects', { ...w.O.getSetting('prospects', {}), senderName: 'Olive', business: 'Sample Meet', address: '2 Sample Road, Nagpur', testAddress: 'owner@meet.example' });
  return { ...w, meet, hear: (d) => meet.inbox.push({ messageId: `<m${Math.random()}@x>`, ids: [], subject: 'Re: Hi', text: 'Tell me more', receivedAt: w.clock.t, ...d }) };
}

test('an email of each brand leaves from its own mailbox, in its own design', async () => {
  const w = office(); w.queue(w.person()); w.queue(w.person(), { brandId: MEET }); w.clock.add(MIN); await w.go();
  assert.deepEqual(w.box.out.map(m => [m.to, m.fromName]), [['studio1@sample1.example', 'Asha']]); assert.deepEqual(w.meet.out.map(m => [m.to, m.fromName]), [['studio2@sample2.example', 'Olive']]);
  assert.match(w.meet.out[0].text, /Sample Meet/); assert.doesNotMatch(w.meet.out[0].text, /Sample Media/); assert.match(w.box.out[0].text, /Sample Media/);
  assert.match(w.b.email.preview('Hello', MEET), /Sample Meet/); assert.match(w.b.email.preview('Hello'), /Sample Media/);
});
test('test mode, a pause and a wrong password belong to one mailbox', async () => {
  const t = office({ live: false }), id = t.person(); t.queue(id, { brandId: MEET }); t.queue(t.person()); t.clock.add(MIN); await t.go(); assert.deepEqual(t.meet.out.map(m => [m.to, m.subject]), [['owner@meet.example', '[Test] Your quote']]); assert.equal(t.box.out[0].to, 'studio2@sample2.example'); assert.equal(t.b.email.live(MEET), false); assert.equal(t.b.email.live(RAJ), true);
  assert.equal(t.O.getSetting('prospectSending').testAddress, undefined, 'the address stays with the sender');
  const p = office({ sending: { paused: true } }); p.queue(p.person(), { brandId: MEET }); p.queue(p.person()); p.clock.add(MIN); await p.go(3); assert.deepEqual([p.box.out.length, p.meet.out.length], [1, 0]);
  const a = office(); a.meet.errors.push({ kind: 'auth' }); a.queue(a.person(), { brandId: MEET }); a.queue(a.person()); a.clock.add(MIN); await a.go(); assert.match(a.O.getSetting('prospectSending').pausedReason, /MEET_SMTP_PASS/); assert.ok(!a.O.getSetting('sending').paused); assert.equal(a.box.out.length, 1);
});
test('a mailbox that breaks or is missing never stops the other', async () => {
  const w = office(); w.meet.fetchNew = async () => { throw new Error('gone'); }; w.O.setSetting('prospectInbox', { lastOkAt: 0 }); w.queue(w.person(), { brandId: MEET }); w.queue(w.person()); w.clock.add(MIN); await w.go(2); assert.deepEqual([w.box.out.length, w.meet.out.length], [1, 0]); assert.ok(w.O.getSetting('prospectInbox').error);
  const x = office(); x.box.ready = false; x.queue(x.person(), { brandId: MEET }); x.clock.add(MIN); await x.go(); assert.equal(x.meet.out.length, 1);
});
test('20 new people a day from the Meeticulous mailbox, whichever tool writes, and none of them count for Mailer', async () => {
  const w = office(); for (let i = 0; i < 22; i++) w.queue(w.person(), { brandId: MEET }); w.clock.add(MIN); await w.go(30); assert.equal(w.meet.out.length, 20); assert.match(w.b.email.may(w.b.email.rows(['waiting'])[0], w.clock.t).reason, /limit/);
  w.queue(w.person()); w.clock.add(MIN); await w.go(); assert.equal(w.box.out.length, 1);
});
test('five addresses that do not work pause that mailbox only', async () => {
  const w = office(); for (let i = 0; i < 6; i++) { w.meet.errors.push({ kind: 'rejected' }); w.queue(w.person(), { brandId: MEET }); } w.clock.add(MIN); await w.go(8); assert.equal(w.O.getSetting('prospectSending').paused, true); assert.ok(!w.O.getSetting('sending').paused); assert.equal(w.count('emails_out', `state='waiting'`), 1);
});
test('an answer to a Meeticulous email is a reply in Mailer, about that brand, and goes back from that mailbox', async () => {
  const w = office(), id = w.person(), q = w.queue(id, { brandId: MEET }); w.clock.add(MIN); await w.go(); w.hear({ from: 'studio1@sample1.example', ids: [w.meet.out[0].messageId], messageId: '<theirs@x>' }); w.clock.add(10 * MIN); await w.go();
  const [j] = w.jobs(); assert.deepEqual([j.type, j.customerId, j.brandId], ['reply', id, MEET]); const c = w.b.customers.get(id, w.gita); assert.deepEqual([c.brands[MEET].status, c.brands[RAJ].status], ['replied', 'new'], 'the other brand has not talked to them');
  assert.equal(w.b.history.of(id, w.gita).find(h => h.what === 'reply').brandId, MEET);
  const ref = j.id.split('-')[2] ?? j.id.split('-').at(-1), seen = await w.post(`/jobs/reply-${ref}/open`); assert.deepEqual([seen.brandId, seen.brand, seen.live, seen.items.map(i => i.from).join()], [MEET, w.b.brands.get(MEET).name, true, 'us,them']);
  const r = await w.post(`/replies/${ref}/send`, { body: 'Yes, on Monday.' }); assert.equal(r.code, 200, r.error); assert.equal((await w.post(`/replies/${ref}/send`, { body: 'Twice' })).code, 400); assert.deepEqual(w.jobs(), []);
  const going = (await w.post(`/jobs/reply-${ref}/open`)).items.at(-1); assert.equal(going.status, 'approved'); assert.equal((await w.post(`/emails/${going.id}/back`)).said, 'Back in your drafts'); assert.equal(w.jobs().length, 1); const r2 = await w.post(`/replies/${ref}/send`, { body: 'Yes, on Monday.' });
  assert.ok(w.undo(r).error, 'already taken back'); assert.ok(w.undo(r2).ok); assert.equal(w.jobs().length, 1); assert.equal((await w.post(`/replies/${ref}/send`, { body: 'Yes, on Tuesday.' })).code, 200); w.clock.add(MIN); await w.go();
  assert.deepEqual([w.meet.out.length, w.meet.out[1].inReplyTo, w.box.out.length], [2, '<theirs@x>', 0]); assert.match(w.meet.out[1].text, /Tuesday/); assert.equal((await w.post(`/jobs/reply-${ref}/open`)).items.at(-1).body, 'Yes, on Tuesday.'); assert.ok(q.ok);
});
test('an answer that came back opens its reply again, once', async () => {
  const w = office(), id = w.person(); w.queue(id, { brandId: MEET }); w.clock.add(MIN); await w.go(); w.hear({ from: 'studio1@sample1.example', ids: [w.meet.out[0].messageId] }); w.clock.add(10 * MIN); await w.go(); const ref = w.db.prepare('SELECT id FROM replies').get().id;
  await w.post(`/replies/${ref}/send`, { body: 'My words' }); w.b.email.allBack('Real sending was switched.', 'prospector'); await w.tools.runJobs(); assert.equal(w.jobs().length, 1); assert.equal((await w.post(`/jobs/reply-${ref}/open`)).draft, 'My words');
  w.clock.add(MIN); await w.post(`/replies/${ref}/label`, { label: 'done' }); w.clock.add(2 * MIN); await w.tools.runJobs(); assert.deepEqual(w.jobs(), []);
});
test('"stop" in the Meeticulous mailbox blocks for every tool, also while Prospector is off', async () => {
  const w = office(), id = w.person(); w.queue(id, { brandId: MEET }); w.clock.add(MIN); await w.go(); w.tools.switchTool(w.owner, 'prospector', false); w.queue(id, { subject: 'From Mailer' }); w.hear({ from: 'studio1@sample1.example', ids: [w.meet.out[0].messageId], text: 'STOP' }); w.clock.add(10 * MIN); await w.go(2);
  assert.equal(w.b.customers.get(id, w.gita).never, true); assert.equal(w.box.out.length, 0);
});
test('an answer without a number still finds the tool that wrote, and mail from strangers is left alone', async () => {
  const w = office(), id = w.person(); w.queue(id, { brandId: MEET }); w.clock.add(MIN); await w.go(); w.hear({ from: 'studio1@sample1.example' }); w.hear({ from: 'nobody@else.example' }); w.clock.add(10 * MIN); await w.go(); assert.equal(w.count('replies'), 1); assert.equal(w.count('prospect_replies'), 0);
});
test('the owner hears from the app through Mailer\'s mailbox', async () => {
  const w = office(); w.O.setSetting('owner.email', 'owner@home.example'); w.b.email.toOwner({ subject: 'Hello', text: 'x' }); await w.go(); assert.deepEqual([w.box.out.length, w.meet.out.length], [1, 0]);
});
test('while Prospector is off nothing of it leaves, and other tools still use the mailbox', async () => {
  const w = office(), p = w.prospect('coach.example'); w.db.exec(`UPDATE prospect_contacts SET first_name='Asha' WHERE prospect_id=${p}; INSERT INTO prospect_emails (prospect_id,number,subject,body,status,created_by,approved_by,approved_at) VALUES (${p},1,'Hi','Hello','approved',1,1,${w.clock.t}); INSERT INTO prospect_outbox (prospect_id,email_id,state,test,by_user,created_at) VALUES (${p},1,'queued',0,1,${w.clock.t})`);
  w.tools.switchTool(w.owner, 'prospector', false); w.queue(w.person(), { brandId: MEET }); w.clock.add(MIN); await w.go(4); assert.deepEqual(w.meet.out.map(m => m.to), ['studio1@sample1.example']); w.tools.switchTool(w.owner, 'prospector', true); await w.go(3); assert.equal(w.meet.out.length, 2);
});
