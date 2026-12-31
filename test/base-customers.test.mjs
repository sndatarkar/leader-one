// One list of customers for every tool: adding, one status, blocking, the same one twice, and who may see whom.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeOffice, MEET, RAJ } from './helpers/base.mjs';
import { listEmails, openDraft } from '../outreach/drafts.mjs';
import { followupsDue } from '../outreach/followups.mjs';
import { processIncoming } from '../outreach/inbox.mjs';
import { approve, canSend, markSent } from '../outreach/queue.mjs';
import { labelReply } from '../outreach/replies.mjs';
import { followLead } from '../base/old-work.mjs';
import { draftEmail, reply, stopped } from '../tools/prospector/emails.mjs';
import { block, expire, forget } from '../base/prospects.mjs';
import { addDnc, removeDnc } from '../base/dnc.mjs';
import { one } from '../base/prospector-tables.mjs';

const status = (w, id, brand = RAJ) => w.b.customers.get(id, null).brands[brand].status, what = (w, id) => w.b.history.of(id, null).map(h => h.what);
const setLead = (w, key, s, notes = null) => { w.db.prepare('UPDATE gmaps_leads SET outreach_status=?, notes=? WHERE key=?').run(s, notes, key); followLead(w.b, key, w.owner); };

// ---------- the first fill ----------
test('only businesses someone worked on become customers, each with what is known, and twice changes nothing', () => {
  const w = makeOffice(), found = w.lead(), old = { drafted: 'new', contacted: 'contacted', replied: 'replied', interested: 'interested', won: 'client', lost: 'lost' };
  const keys = Object.keys(old).map(s => w.lead({ outreach_status: s })), noted = w.lead({ notes: 'Call in May' }), mailed = w.lead(), tested = w.lead(), drafted = w.lead(), empty = w.lead({ outreach_status: null });
  w.message(mailed); w.message(tested, { test: 1 }); w.message(drafted, { status: 'draft' }); const fits = w.prospect('coach.example'), bare = w.prospect('yoga.example', { email: null });
  assert.equal(w.b.customers.fill(), 10); const all = () => ['customers', 'customer_contacts', 'customer_brands', 'customer_sources', 'history', 'next_actions'].map(t => JSON.stringify(w.db.prepare(`SELECT * FROM ${t}`).all())), before = all(); w.clock.add(60_000);
  assert.equal(w.b.customers.fill(), 0); assert.deepEqual(all(), before); assert.equal(w.count('history'), 0, 'what happened before has no made-up date');
  keys.forEach((k, i) => assert.equal(status(w, w.of('leader', k)), Object.values(old)[i])); assert.deepEqual(keys.map(w.column), Object.keys(old), 'the old column stays as it was');
  for (const k of [found, tested, drafted, empty]) assert.equal(w.of('leader', k), null); assert.equal(w.b.customers.get(w.of('leader', noted), null).notes, 'Call in May'); assert.equal(w.b.customers.get(w.of('leader', mailed), null).brands[RAJ].wrote, true);
  const c = w.b.customers.get(w.of('prospector', fits), null); assert.deepEqual([c.name, c.contacts[0].value, c.contacts[0].person], ['coach.example', 'me@coach.example', 'Asha']); assert.deepEqual(w.b.customers.get(w.of('prospector', bare), null).contacts, []);
});
test('strange details from Google never stop the rest', () => {
  const w = makeOffice(); w.lead({ outreach_status: 'contacted', phone: 'ask at the desk', email: 'info@@x', website: 'not a website', name: '' }); w.lead({ outreach_status: 'contacted', phone: '12', whatsapp: '919000010099' }); assert.equal(w.b.customers.fill(), 2); assert.equal(w.b.customers.get(1, null).name, 'No name');
});
test('a customer another tool added at a place on Google is the same one, not a second', () => {
  const w = makeOffice(), key = w.lead({ outreach_status: 'new' }), { id } = w.add({ brandId: MEET, placeKey: key }); w.db.prepare(`UPDATE gmaps_leads SET outreach_status='contacted' WHERE key=?`).run(key); w.b.customers.fill(); assert.equal(w.of('leader', key), id); assert.equal(status(w, id), 'contacted');
});
test('two places with one phone number stay two customers, and wait in the list', () => {
  const w = makeOffice(); w.lead({ outreach_status: 'contacted', phone: '90000 11111', name: 'Demo Gym, Sitabuldi' }); w.lead({ outreach_status: 'lost', phone: '+91 9000011111', name: 'Demo Gym, Dharampeth' }); w.b.customers.fill(); assert.equal(w.count('customers', 'joined_to IS NULL'), 2);
  const [pair, more] = w.b.customers.same(w.owner); assert.equal(more, undefined); assert.deepEqual(pair.why, ['phone']); const [a, b] = pair.customers.map(c => c.id);
  assert.ok(w.b.customers.apart(a, b, w.owner).ok); assert.deepEqual(w.b.customers.same(w.owner), []); assert.ok(w.b.customers.join(a, b, w.owner).ok); assert.equal(status(w, a), 'lost', 'a no is not forgotten by joining'); assert.equal(w.b.customers.get(b, w.owner).id, a);
  assert.ok(w.b.customers.separate(b, w.owner).ok); assert.equal(w.b.customers.get(b, w.owner).id, b); assert.ok(w.b.customers.join(a, 999, w.owner).error); assert.ok(w.b.customers.join(a, a, w.owner).error);
});

// ---------- adding by hand ----------
test('adding someone who is there already gives that customer, and fills in only what is missing', () => {
  const w = makeOffice(), a = w.add({ name: 'Sample Shop', phone: '90000 10001', area: 'Sadar' }); assert.equal(a.existed, false); const b = w.add({ name: 'Other name', phone: '+91-90000-10001', area: 'Sitabuldi', email: 'a@shop.example' }); assert.deepEqual(b, { id: a.id, existed: true });
  const c = w.b.customers.get(a.id, w.owner); assert.deepEqual([c.name, c.area, c.contacts.length], ['Sample Shop', 'Sadar', 2]);
  const two = w.add({ name: 'Demo Two', phone: '90000 20002' }).id, r = w.add({ name: 'Demo Both', phone: '90000 20002', email: 'a@shop.example' }); assert.deepEqual(r.matches.map(m => m.id).sort(), [a.id, two].sort()); assert.ok(w.add({ name: 'Demo Both', phone: '90000 20002', email: 'a@shop.example', asNew: true }).id > two);
});
test('details that cannot be right are refused in words', () => {
  const w = makeOffice(); for (const [d, re] of [[{ name: '' }, /name/], [{ phone: 'call me' }, /phone/], [{ phone: '123' }, /phone/], [{ email: 'nope' }, /email/], [{ website: 'htp://??' }, /website/]]) assert.match(w.add(d).error, re); assert.equal(w.count('customers'), 0); assert.throws(() => w.b.customers.add({ name: 'x', tool: 'caller' }), /who is asking/);
  const { id } = w.add({ phone: '९०००० १०००१' }); assert.equal(w.count('customer_contacts', `same='9000010001'`), 1, 'Marathi digits'); assert.match(w.b.customers.change(id, { gstin: 'abc' }, w.owner).error, /GST/); assert.ok(w.b.customers.change(id, { city: 'Nagpur', state: 'Maharashtra', billingAddress: 'Sample Road 1' }, w.owner).ok); assert.equal(w.b.customers.get(id, w.owner).billingAddress, 'Sample Road 1');
});
test('someone added by hand can be written to from the old Mailer screen, and stays out of the finds', () => {
  const w = makeOffice(), { id } = w.add({ name: 'Demo Salon', phone: '90000 10001', email: 'hi@salon.example' }); const [row] = listEmails(w.O, 'write').rows; assert.deepEqual([row.key, row.name, row.email], [`customer:${id}`, 'Demo Salon', 'hi@salon.example']);
  w.b.customers.change(id, { name: 'Demo Salon Two', email: 'new@salon.example' }, w.owner); assert.deepEqual(listEmails(w.O, 'write').rows.map(r => [r.name, r.email]), [['Demo Salon Two', 'new@salon.example']]); const m = openDraft(w.O, row.key, w.owner); assert.ok(m.id); assert.equal(w.b.customers.fill(), 0);
  assert.deepEqual(w.b.customers.get(id, null).facts, {}, 'never looked up on Google, so nothing is claimed');
});
test('someone on the Never contact list is not added', () => { const w = makeOffice(); addDnc(w.O, { phone: '9000010001', email: null, reason: 'x' }); assert.equal(w.add({ phone: '90000 10001' }).never, true); assert.equal(w.count('customers'), 0); });

// ---------- one status ----------
test('a status only moves forward, Lost stops, and a new talk moves on from Lost', () => {
  const w = makeOffice(), { id } = w.add({ email: 'a@shop.example' }), set = (s) => { w.b.customers.setStatus(id, RAJ, s, w.owner); return status(w, id); };
  assert.deepEqual(['contacted', 'new', 'interested', 'replied', 'lost', 'contacted', 'replied', 'client', 'lost', 'interested'].map(set), ['contacted', 'contacted', 'interested', 'interested', 'lost', 'lost', 'replied', 'client', 'client', 'client']);
  assert.equal(w.column(`customer:${id}`), 'won'); assert.equal(status(w, id, MEET), 'new', 'the other brand has its own'); assert.deepEqual(what(w, id).sort(), ['client', 'interested', 'lost']); assert.throws(() => set('won'), /not a status/);
});
test('each of the four old places changes the status of the one list', () => {
  const w = makeOffice(), key = w.lead(); const m = w.message(key, { status: 'approved' }); markSent(w.O, w.db.prepare('SELECT * FROM messages WHERE id=?').get(m), w.clock.t); const id = w.of('leader', key); assert.equal(status(w, id), 'contacted'); assert.equal(w.db.prepare('SELECT contacted_at c FROM gmaps_leads WHERE key=?').get(key).c, w.clock.t);
  w.db.prepare('UPDATE messages SET message_id=? WHERE id=?').run('<m@x>', m); const mail = (text, n) => processIncoming(w.O, { from: w.db.prepare('SELECT email e FROM gmaps_leads WHERE key=?').get(key).e, ids: ['<m@x>'], messageId: `<r${n}>`, subject: 'Re', text, receivedAt: w.clock.t }, { now: w.clock.t }); mail('Tell me more', 1); assert.deepEqual([status(w, id), w.column(key)], ['replied', 'replied']);
  labelReply(w.O, 1, 'interested', w.owner, w.clock.t); assert.deepEqual([status(w, id), w.column(key)], ['interested', 'interested']); labelReply(w.O, 1, 'no', w.owner, w.clock.t); assert.deepEqual([status(w, id), w.column(key)], ['lost', 'lost']);
  mail('Are you still there?', 2); assert.equal(status(w, id), 'replied', 'they wrote again'); setLead(w, key, 'won'); assert.equal(status(w, id), 'client'); assert.deepEqual(what(w, id).filter(x => !['reply', 'email_sent'].includes(x)), ['client', 'lost', 'interested']);
  setLead(w, key, 'contacted'); assert.equal(status(w, id), 'contacted', 'a person puts a mistake right'); assert.ok(!what(w, id).includes('client'), 'and its line goes'); const other = w.lead(); followLead(w.b, other, w.owner); assert.equal(w.of('leader', other), null, 'opening a find makes no customer');
});
test('what an older version writes in the old column is taken over', () => { const w = makeOffice(), key = w.lead({ outreach_status: 'contacted' }); w.b.customers.fill(); w.db.prepare(`UPDATE gmaps_leads SET outreach_status='lost' WHERE key=?`).run(key); w.b.customers.fill(); assert.equal(status(w, w.of('leader', key)), 'lost'); });
test('marked Lost in either place, someone gets no more emails from that brand', () => {
  const w = makeOffice(), key = w.lead(), m = w.message(key, { status: 'approved' }); w.b.customers.fill(); const id = w.of('leader', key); w.O.setSetting('inbox', { lastOkAt: w.clock.t }); w.O.setSetting('identity', { senderName: 'Olive', legalName: 'Sample LLP', address: 'Sample Road' }); w.O.setSetting('sending', { live: true });
  const may = () => canSend(w.O, w.db.prepare('SELECT * FROM messages WHERE id=?').get(m), { now: w.clock.t }); assert.match(may().reason, /domain/); w.b.customers.setStatus(id, RAJ, 'lost', w.owner); assert.match(may().reason, /lost/); assert.equal(may().final, true);
  const k2 = w.lead(); w.message(k2, { sent_at: w.clock.t - 9 * 86400_000 }); w.b.customers.fill(); assert.equal(followupsDue(w.O, w.clock.t).length, 1); w.b.customers.setStatus(w.of('leader', k2), RAJ, 'lost', w.owner); assert.equal(followupsDue(w.O, w.clock.t).length, 0);
  const p = w.prospect('coach.example'); w.b.customers.fill(); assert.equal(stopped(w.O, one(w.O, p), w.clock.t), null); w.b.customers.setStatus(w.of('prospector', p), MEET, 'lost', w.owner); assert.match(stopped(w.O, one(w.O, p), w.clock.t).error, /Lost/);
});
test('stopped emails: the waiting ones are skipped and nothing new is suggested, but a person may still write', () => {
  const w = makeOffice(), key = w.lead(), m = w.message(key, { status: 'approved' }); const { id } = { id: w.b.customers.fill() && w.of('leader', key) }; assert.equal(w.b.customers.stopEmails(id, RAJ, 'asked on the phone', w.owner).skipped, 1); assert.equal(w.db.prepare('SELECT status s FROM messages WHERE id=?').get(m).s, 'skipped');
  assert.match(openDraft(w.O, key, null).error, /Only a person/); assert.ok(openDraft(w.O, key, w.owner).id); assert.equal(w.b.customers.get(id, w.owner).brands[RAJ].emailsStopped, true);
  const h = w.add({ email: 'b@demo.example' }); assert.equal(listEmails(w.O, 'write').rows.length, 1); w.b.customers.stopEmails(h.id, RAJ, 'x', w.owner); assert.equal(listEmails(w.O, 'write').rows.length, 0); const k2 = w.lead(); w.message(k2, { sent_at: w.clock.t - 9 * 86400_000 }); w.b.customers.fill(); w.b.customers.stopEmails(w.of('leader', k2), RAJ, 'x', w.owner); assert.equal(followupsDue(w.O, w.clock.t).length, 0);
  const p = w.prospect('coach.example'); w.b.customers.fill(); w.b.customers.stopEmails(w.of('prospector', p), MEET, 'x', w.owner); assert.match(stopped(w.O, one(w.O, p), w.clock.t).error, /stopped/);
});
test('becoming a client saves the first numbers, each with the day it was looked at', () => {
  const w = makeOffice(), key = w.lead({ outreach_status: 'interested', rating: 4.2, review_count: 31, website: '', last_seen: 1700 }); w.b.customers.fill(); const id = w.of('leader', key); w.b.customers.setStatus(id, RAJ, 'client', w.owner);
  assert.deepEqual(w.b.numbers.of(id, w.owner).map(n => [n.what, n.value, n.at]), [['rating', 4.2, 1700], ['reviews', 31, 1700], ['website', 'none on Google', 1700]]); w.b.customers.setStatus(id, MEET, 'client', w.owner); assert.equal(w.b.numbers.of(id, w.owner).length, 3, 'once');
  const h = w.add().id; w.b.customers.setStatus(h, RAJ, 'client', w.owner); assert.deepEqual(w.b.numbers.of(h, w.owner), [], 'nothing was checked, so nothing is claimed');
});

// ---------- never contact ----------
test('Never contact blocks every number and address, in every tool, and only the owner takes it back', () => {
  const w = makeOffice(), key = w.lead({ outreach_status: 'contacted', website: 'https://demo.example', phone: '90000 10001', email: 'a@demo.example' }), m = w.message(key, { kind: 'followup1', status: 'approved' }); w.b.customers.fill(); const id = w.of('leader', key); w.b.next.add({ type: 'call', customerId: id, brandId: RAJ, fill: { why: 'They asked' }, user: w.gita });
  assert.ok(w.b.dnc.block(id, 'Asked on the phone', w.gita).ok); for (const who of [{ customerId: id }, { phone: '+91 90000 10001' }, { email: 'a@demo.example' }, { email: 'else@demo.example' }, { website: 'www.demo.example' }]) assert.equal(w.b.dnc.has(who), true, JSON.stringify(who));
  assert.deepEqual(w.b.next.open({ user: w.owner }), []); assert.equal(w.db.prepare('SELECT status s FROM messages WHERE id=?').get(m).s, 'skipped'); assert.match(w.b.next.add({ type: 'email', customerId: id, brandId: RAJ, user: w.owner }).error, /Never contact/); assert.match(openDraft(w.O, key, w.owner).error, /do-not-contact|already/); assert.equal(approve(w.O, m, w.owner).error !== undefined, true);
  assert.match(w.b.dnc.allow(id, w.gita).error, /Only the owner/); assert.ok(w.b.dnc.allow(id, w.owner).ok); assert.equal(w.b.dnc.has({ customerId: id, phone: '90000 10001', email: 'a@demo.example', website: 'demo.example' }), false); assert.equal(w.b.customers.get(id, null).never, false); assert.deepEqual(what(w, id).slice(0, 1), ['never'], 'the history stays');
});
test('someone blocked in the old list is free again when that line goes, unless another one holds', () => {
  const w = makeOffice(), { id } = w.add({ phone: '90000 10001', email: 'a@demo.example' }), l = addDnc(w.O, { phone: '9000010001', reason: 'x' }), l2 = addDnc(w.O, { email: 'a@demo.example', reason: 'x' }), never = () => w.b.customers.get(id, null).never; assert.equal(never(), true); assert.ok(removeDnc(w.O, l, w.owner).ok); assert.equal(never(), true); removeDnc(w.O, l2, w.owner); assert.equal(never(), false);
});
test('what Prospector blocked for good can not be allowed again, and nothing is half done', () => {
  const w = makeOffice(), key = w.lead({ outreach_status: 'contacted', website: 'https://coach.example', phone: '90000 10001' }), p = w.prospect('coach.example'); w.b.customers.fill(); const id = w.of('leader', key); assert.equal(w.b.customers.get(id, w.owner).ids.length, 2);
  block(w.O, p, w.owner, w.clock.t); assert.equal(w.b.customers.get(id, w.owner).never, true); assert.match(w.b.dnc.allow(id, w.owner).error, /stays so/); assert.equal(w.b.dnc.has({ customerId: id }), true);
  const b2 = w.add({ name: 'Demo One', phone: '90000 20002' }).id, b3 = w.add({ name: 'Demo Two', phone: '90000 20002', asNew: true }).id; w.b.dnc.block(b2, 'x', w.owner); assert.equal(w.b.dnc.has({ customerId: b3 }), true, 'the same number'); const lines = w.count('dnc'); w.b.dnc.block(b3, 'x', w.owner); assert.equal(w.count('dnc'), lines);
});
test('an address that was scrambled when it was deleted is recognised when it comes back', () => {
  const w = makeOffice(), p = w.prospect('coach.example', { email: 'asha@mail.example' }); forget(w.O, p, w.owner, w.clock.t); assert.equal(w.add({ email: 'asha@mail.example' }).never, true);
  const id = Number(w.db.prepare(`INSERT INTO customers (name,tool,added_at) VALUES ('Sample','caller',1)`).run().lastInsertRowid); w.db.prepare(`INSERT INTO customer_contacts (customer_id,kind,value,same,tool,added_at) VALUES (?,'email','asha@mail.example','asha@mail.example','caller',1)`).run(id); assert.equal(w.b.dnc.has({ customerId: id }), true, 'asked before sending'); assert.equal(w.b.dnc.check(), 1); assert.equal(w.b.customers.get(id, null).never, true, 'and marked at the next start');
});
test('a wrong number is offered to nobody, and blocks nobody', () => {
  const w = makeOffice(), { id } = w.add({ phone: '90000 10001', email: 'a@demo.example' }), c = w.b.customers.get(id, w.owner).contacts; for (const x of c) assert.ok(w.b.customers.wrongContact(x.id, w.gita).ok); assert.ok(w.b.customers.get(id, w.owner).contacts.every(x => x.wrong)); assert.equal(w.b.customers.get(id, w.owner).never, false); assert.equal(listEmails(w.O, 'write').rows.length, 0, 'today\'s Mailer knows too');
  w.b.dnc.block(id, 'x', w.owner); assert.equal(w.b.dnc.has({ phone: '90000 10001' }), false, "someone else's number"); assert.ok(w.b.dnc.allow(id, w.owner).ok); assert.equal(w.db.prepare('SELECT reason r FROM dnc').get().r, 'Email bounced');
});

// ---------- Prospector's people ----------
const secrets = (w, user, id) => JSON.stringify([w.b.customers.find('coach', user), w.b.customers.find('asha', user), w.b.customers.find('me@coach', user), id ? w.b.customers.get(id, user) : 0, id ? w.b.history.of(id, user) : 0, id ? w.b.numbers.of(id, user) : 0, w.b.next.open({ user }), w.b.history.count({ from: 0, to: 9e15, user }), w.b.customers.same(user)]);
test('who may not open Prospector sees nothing of its people, in search, history, steps or counts', () => {
  const w = makeOffice(), p = w.prospect('coach.example'); w.b.customers.fill(); const id = w.of('prospector', p); w.b.history.add({ customerId: id, brandId: MEET, tool: 'prospector', what: 'reply', said: 'coach words', user: w.owner }); w.b.next.add({ type: 'email', customerId: id, brandId: MEET, line: 'coach line', user: w.owner });
  assert.match(secrets(w, w.ravi, id), /coach\.example/); assert.doesNotMatch(secrets(w, w.gita, id), /coach|Asha|"n":/); assert.equal(w.b.customers.get(id, w.gita), null); for (const r of [w.b.customers.change(id, { name: 'x' }, w.gita), w.b.customers.setStatus(id, MEET, 'lost', w.gita), w.b.customers.stopEmails(id, MEET, '', w.gita), w.b.dnc.block(id, '', w.gita), w.b.next.add({ type: 'email', customerId: id, user: w.gita }), w.b.next.done(1, '', w.gita), w.b.customers.wrongContact(1, w.gita), w.b.customers.add({ name: 'x', tool: 'prospector', user: w.gita })]) assert.ok(r.error);
  assert.throws(() => w.b.customers.get(id), /who is asking/); assert.throws(() => w.b.history.of(id), /who is asking/); assert.throws(() => w.b.next.open(), /who is asking/);
});
test('a business both know: the team sees its own half, and adding it says nothing about the other', () => {
  const w = makeOffice(), p = w.prospect('coach.example'); w.b.customers.fill(); const secret = w.of('prospector', p), r = w.add({ name: 'Demo Studio', website: 'https://coach.example', user: w.gita }); assert.equal(r.existed, false); w.b.customers.fill();
  assert.deepEqual(w.b.customers.get(r.id, w.owner).ids, [r.id, secret]); assert.deepEqual(w.b.customers.get(r.id, w.gita).ids, [r.id]); assert.doesNotMatch(JSON.stringify([w.b.customers.get(r.id, w.gita), w.b.customers.find('Demo', w.gita)]), /Asha|me@coach/); assert.equal(w.b.customers.get(secret, w.ravi).name, 'Demo Studio');
  w.b.customers.setStatus(secret, MEET, 'lost', w.owner); assert.equal(w.b.customers.get(r.id, w.owner).brands[MEET].status, 'lost'); assert.equal(w.b.customers.get(r.id, w.gita).brands[MEET].status, 'new');
});
test('deleting someone in Prospector erases their half here in the same step, by hand and after six months', () => {
  for (const gone of [(w, p) => forget(w.O, p, w.owner, w.clock.t), (w, p) => block(w.O, p, w.owner, w.clock.t), (w) => { w.clock.add(200 * 86400_000); assert.equal(expire(w.O, w.clock.t), 1); }]) {
    const w = makeOffice(), key = w.lead({ outreach_status: 'contacted', website: 'https://coach.example', name: 'Demo Studio' }), p = w.prospect('coach.example'); w.b.customers.fill(); const s = w.of('prospector', p); w.b.history.add({ customerId: s, brandId: MEET, tool: 'prospector', what: 'reply', said: 'secret words' }); w.b.next.add({ type: 'email', customerId: s, brandId: MEET, note: 'secret note', user: w.owner });
    gone(w, p); assert.equal(w.count('customers', `id=${s}`), 0); assert.doesNotMatch(JSON.stringify(['customer_contacts', 'history', 'next_actions', 'customer_sources'].map(t => w.db.prepare(`SELECT * FROM ${t}`).all())), /Asha|me@coach|secret/); assert.ok(w.b.customers.get(w.of('leader', key), null), "Leader's half stays");
  }
});
test('someone who talks to us is not deleted after six months, and one who is Lost is not written to again', () => {
  const w = makeOffice(), a = w.prospect('a.example'), b = w.prospect('b.example'); w.b.customers.fill(); w.b.customers.setStatus(w.of('prospector', a), MEET, 'interested', w.owner); w.b.customers.setStatus(w.of('prospector', b), MEET, 'lost', w.owner); w.clock.add(200 * 86400_000); assert.equal(expire(w.O, w.clock.t), 1); assert.ok(w.of('prospector', a)); w.b.customers.fill(); assert.equal(w.of('prospector', b), null); assert.ok(stopped(w.O, one(w.O, b), w.clock.t).error);
});
test("Prospector's replies move the status, and a corrected address replaces the old one", () => {
  const w = makeOffice(), p = w.prospect('coach.example'); w.b.customers.fill(); const id = w.of('prospector', p); w.db.prepare(`INSERT INTO prospect_emails (prospect_id,number,subject,body,status,approved_by,copied_at,sent_at) VALUES (?,1,'Hi','Hello','sent',1,5,5)`).run(p); w.b.customers.fill(); assert.equal(status(w, id, MEET), 'contacted'); reply(w.O, p, 'replied', w.owner, w.clock.t); w.b.customers.fill(); assert.equal(status(w, id, MEET), 'replied'); reply(w.O, p, 'undo', w.owner, w.clock.t); w.b.customers.fill(); assert.equal(status(w, id, MEET), 'contacted');
  w.b.customers.setStatus(id, MEET, 'client', w.owner); w.b.customers.fill(); assert.equal(status(w, id, MEET), 'client'); assert.match(draftEmail(w.O, p, 1, w.owner, w.clock.t).error, /talking/); w.db.prepare(`UPDATE prospect_contacts SET email='new@coach.example' WHERE prospect_id=?`).run(p); w.b.customers.fill(); assert.deepEqual(w.b.customers.get(id, null).contacts.map(c => c.value), ['new@coach.example']);
});

// ---------- details typed during a call ----------
test('a person typed with a number that is saved already is kept, and Undo takes it back', () => {
  const w = makeOffice(), { id } = w.add({ phone: '90000 10001' }), person = () => w.b.customers.get(id, w.owner).contacts[0].person;
  const r = w.b.undo.around(w.owner, () => w.b.customers.change(id, { person: 'Meera', phone: '+91 90000 10001' }, w.owner)); assert.equal(person(), 'Meera');
  w.b.undo.back(r.undo, w.owner); assert.equal(person(), null);
});
test('a number marked wrong and typed again is right again, for this customer only', () => {
  const w = makeOffice(), { id } = w.add({ phone: '90000 10001' }), wrong = () => w.b.customers.get(id, w.owner).contacts.map(c => c.wrong); w.b.customers.wrongContact(w.b.customers.get(id, w.owner).contacts[0].id, w.owner); assert.deepEqual(wrong(), [true]);
  assert.ok(w.b.customers.change(id, { phone: '90000 10001' }, w.owner).ok); assert.deepEqual(wrong(), [false]);
});
test('a new name for the person renames the one that was shown, not everybody', () => {
  const w = makeOffice(), { id } = w.add({ phone: '90000 10001', person: 'Asha' }); w.b.customers.change(id, { email: 'rao@demo.example', person: 'Dr Rao' }, w.owner); w.b.customers.change(id, { person: 'Meera' }, w.owner);
  assert.deepEqual(w.b.customers.get(id, w.owner).contacts.map(c => c.person), ['Meera', 'Dr Rao']);
});
test('a refusal for Never contact says which detail it is about', () => {
  const w = makeOffice(), { id } = w.add({ phone: '90000 10001' }); addDnc(w.O, { phone: null, email: 'no@demo.example', reason: 'x' });
  assert.equal(w.b.customers.change(id, { person: 'Asha', phone: '90000 10002', email: 'no@demo.example' }, w.owner).field, 'email');
});
