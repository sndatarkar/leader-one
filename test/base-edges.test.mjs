// The corners where a block, a secret or a status could get lost. Each one was found by the review of this change.
// Everyone here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { addDnc, isDnc, listDnc, removeDnc } from '../base/dnc.mjs';
import { prospectHalt } from '../base/old-work.mjs';
import { listEmails, openDraft } from '../outreach/drafts.mjs';
import { approve, canSend } from '../outreach/queue.mjs';
import { decide } from '../prospects/review.mjs';
import { importRows } from '../prospects/import.mjs';
import { block as blockProspect, forget } from '../prospects/remove.mjs';
import { websiteOf } from '../prospects/website.mjs';
import { makeOffice, MEET, RAJ } from './helpers/base.mjs';

const never = (w, id) => !!w.db.prepare('SELECT never_at n FROM customers WHERE id=?').get(id)?.n;
const statusIn = (w, id, brand, user) => w.b.customers.get(id, user).brands[brand].status;
const line = (w, id, brand) => w.db.prepare('SELECT status s FROM customer_brands WHERE customer_id=? AND brand_id=?').get(id, brand)?.s ?? null;
const private_ = (w, d = {}) => w.b.customers.add({ name: 'Demo Coach', tool: 'prospector', user: w.owner, brandId: MEET, ...d });
const ready = (w) => { w.O.setSetting('identity', { senderName: 'Olive', legalName: 'Sample Media', address: 'Demo Road 1' }); w.O.setSetting('inbox', { lastOkAt: w.clock.t }); w.O.setSetting('sending', { live: true, liveSince: w.clock.t }); };

// ---------- blocked stays blocked ----------
test('someone known only by a scrambled address is blocked however they come back', () => {
  const w = makeOffice(); addDnc(w.O, { email: 'gone@coach.example', hide: true, reason: 'Details deleted' });
  const key = w.lead({ email: 'gone@coach.example', outreach_status: 'contacted' }); w.b.customers.fill(); assert.equal(never(w, w.of('leader', key)), true, 'by the fill');
  const { id } = w.add({ name: 'Demo Other' }); w.db.prepare(`UPDATE gmaps_leads SET email='gone@coach.example' WHERE key=?`).run(`customer:${id}`); w.b.customers.fill(); assert.equal(never(w, id), true, 'and when an old screen adds the address');
});
test('a business at a blocked website gets no email, also when it is not a customer yet', () => {
  const w = makeOffice(), a = w.add({ website: 'https://gym.example', phone: '90000 10001' }).id; w.b.dnc.block(a, 'No', w.owner);
  const key = w.lead({ website: 'https://www.gym.example/contact', email: 'gym.nagpur@mail.example' }), m = w.message(key, { status: 'draft' });
  assert.match(approve(w.O, m, w.owner, { warningsAck: true, now: w.clock.t }).error, /do-not-contact/); w.db.exec(`DELETE FROM messages`);
  assert.equal(listEmails(w.O, 'write').rows.length, 0); assert.match(openDraft(w.O, key, w.owner).error, /do-not-contact/);
  const queued = w.message(key, { status: 'approved' }); ready(w); const said = canSend(w.O, w.db.prepare('SELECT * FROM messages WHERE id=?').get(queued), { now: w.clock.t }); assert.equal(said.final, true); assert.match(said.reason, /do-not-contact/);
});
test('Undo does not take away a real no that came in meanwhile', () => {
  for (const no of [(w) => addDnc(w.O, { email: 'a@shop.example', reason: 'Asked us to stop' }), (w) => addDnc(w.O, { email: 'a@shop.example', phone: '90000 10001', reason: 'Asked us to stop' }), (w) => addDnc(w.O, { domain: 'shop.example', reason: 'Do not contact' })]) {
    const w = makeOffice(), { id } = w.add({ email: 'a@shop.example', phone: '90000 10001' }), r = w.b.undo.around(w.owner, () => w.b.dnc.block(id, 'Oops', w.owner)); no(w);
    assert.match(w.b.undo.back(r.undo, w.owner).error, /changed again since/); assert.equal(never(w, id), true); assert.equal(isDnc(w.O, { email: 'a@shop.example' }), true);
  }
  const w = makeOffice(), a = w.add({ website: 'https://gym.example' }).id, b = w.add({ name: 'Demo Two', website: 'https://gym.example/two', asNew: true }).id, r = w.b.undo.around(w.owner, () => w.b.dnc.block(a, 'Oops', w.owner)); w.b.dnc.block(b, 'No', w.owner);
  assert.ok(w.b.undo.back(r.undo, w.owner).error); assert.equal(w.b.dnc.has({ website: 'gym.example' }), true, 'the same website, blocked twice');
});
test('Never contact can be undone and allowed again when Prospector knows them too, and their address stays secret', () => {
  const w = makeOffice(), key = w.lead({ website: 'https://both.example', email: 'shop@both.example', outreach_status: 'contacted' }), p = w.prospect('both.example', { email: 'asha.private@mail.example' }); w.b.customers.fill(); const id = w.of('leader', key), half = w.of('prospector', p);
  const r = w.b.undo.around(w.gita, () => w.b.dnc.block(id, 'Oops', w.gita)); assert.ok(r.undo); assert.equal(never(w, half), true); assert.equal(isDnc(w.O, { email: 'asha.private@mail.example' }), true, 'blocked in every tool');
  assert.ok(!JSON.stringify([listDnc(w.O), w.db.prepare('SELECT * FROM never_sites').all()]).includes('asha.private'));
  assert.ok(w.b.undo.back(r.undo, w.gita).ok); assert.deepEqual([never(w, id), never(w, half), isDnc(w.O, { email: 'asha.private@mail.example' })], [false, false, false]);
  w.b.dnc.block(id, 'No', w.gita); const same = w.lead({ email: 'asha.private@mail.example', outreach_status: 'contacted' }); w.b.customers.fill(); assert.equal(never(w, w.of('leader', same)), true, 'found somewhere else');
  w.db.prepare('DELETE FROM customers WHERE id=?').run(w.of('leader', same)); assert.ok(w.b.dnc.allow(id, w.owner).ok); assert.equal(prospectHalt(w.O, p), null);
});
test('a private phone number is not shown in the list when it is blocked', () => {
  const w = makeOffice(), { id } = private_(w, { phone: '90000 77777' }); w.b.dnc.block(id, 'No', w.ravi); assert.ok(!JSON.stringify(listDnc(w.O)).includes('77777')); assert.equal(w.b.dnc.has({ phone: '+91 90000 77777' }), true); assert.equal(w.add({ phone: '90000 77777' }).never, true);
});
test('many businesses at one directory or mail provider are not one website', () => {
  for (const u of ['https://www.zomato.com/nagpur/a', 'https://m.zomato.com/b', 'http://gmail.com', 'https://dir.indiamart.com/x', 'https://www.swiggy.com/x', 'https://business.site', 'https://jsdl.in/x', 'https://g.page/x', 'justdial.com/Nagpur/x']) assert.equal(websiteOf(u).website, undefined, u);
  assert.equal(websiteOf('https://demo-gym.business.site/').website, 'demo-gym.business.site', "a business's own page there is its own");
  const w = makeOffice(), a = w.add({ website: 'https://www.zomato.com/nagpur/a', phone: '90000 10001' }).id, b = w.add({ name: 'Demo B', website: 'https://www.zomato.com/nagpur/b', phone: '90000 20002' }).id, c = w.add({ name: 'Demo C', website: 'http://gmail.com', phone: '90000 30003' }).id, d = w.add({ name: 'Demo D', email: 'demo.d@gmail.com' }).id;
  w.b.dnc.block(a, 'No', w.owner); w.b.dnc.block(c, 'No', w.owner); assert.deepEqual([never(w, b), never(w, d)], [false, false]);
  // one that was imported before this rule can still be blocked, and stays so
  w.db.prepare(`INSERT INTO prospects (website,url,decision,imported_by,imported_at) VALUES ('zomato.com','https://zomato.com/','new',1,1)`).run(); const p = w.db.prepare(`SELECT id FROM prospects WHERE website='zomato.com'`).get().id;
  assert.ok(blockProspect(w.O, p, w.owner).ok); assert.equal(never(w, b), false); w.db.exec(`INSERT INTO dnc (domain,reason) VALUES ('swiggy.com','Do not contact')`); assert.equal(isDnc(w.O, { domain: 'swiggy.com' }), true, 'an older line still counts in Prospector');
});
test('Undo of "may be contacted again" puts every line back, also one that belongs to nobody', () => {
  const w = makeOffice(), { id } = w.add({ website: 'https://gym.example', phone: '90000 10001' }); w.b.dnc.block(id, 'No', w.owner); w.db.exec('UPDATE never_sites SET customer_id=NULL');
  const r = w.b.undo.around(w.owner, () => w.b.dnc.allow(id, w.owner)); assert.equal(w.b.dnc.has({ website: 'gym.example' }), false); assert.ok(w.b.undo.back(r.undo, w.owner).ok); assert.equal(w.b.dnc.has({ website: 'gym.example' }), true); assert.equal(never(w, id), true);
});
test('a blocked number is recognised in Marathi digits, and a wrong number frees nobody', () => {
  const w = makeOffice(); addDnc(w.O, { phone: '90000 10001', reason: 'x' }); assert.equal(w.b.dnc.has({ phone: '९०००० १०००१' }), true);
  const { id } = w.add({ name: 'Demo B', phone: '90000 20002' }); w.b.customers.wrongContact(w.b.customers.get(id, null).contacts[0].id, w.owner); w.b.dnc.block(id, 'No', w.owner);
  const l = addDnc(w.O, { phone: '90000 20002', reason: 'someone else' }); assert.ok(removeDnc(w.O, l, w.owner).ok); assert.equal(never(w, id), true);
});
test('an address that bounced before the shared list existed is marked wrong from the start', () => {
  const w = makeOffice(); addDnc(w.O, { email: 'a@shop.example', reason: 'Email bounced' }); const key = w.lead({ email: 'a@shop.example', outreach_status: 'contacted' }); w.b.customers.fill(); const c = w.b.customers.get(w.of('leader', key), null);
  assert.equal(c.contacts.find(x => x.kind === 'email').wrong, true); assert.equal(c.never, false);
});

// ---------- what Prospector knows stays with those who may open it ----------
test('acting on the open half never tells what the private half knows', () => {
  const w = makeOffice(), key = w.lead({ website: 'https://both.example', outreach_status: 'contacted' }), p = w.prospect('both.example'); w.b.customers.fill(); const id = w.of('leader', key), half = w.of('prospector', p);
  w.b.customers.setStatus(half, MEET, 'interested', w.ravi); w.b.customers.setStatus(half, RAJ, 'client', w.ravi); assert.equal(w.column(key), 'contacted', "the team's own column says nothing");
  assert.deepEqual(w.b.customers.setStatus(id, MEET, 'contacted', w.gita), { ok: true, changed: true, status: 'contacted' }); assert.equal(statusIn(w, id, MEET, w.gita), 'contacted'); assert.equal(statusIn(w, id, MEET, w.owner), 'interested', 'and those who see it all lose nothing');
  w.b.customers.stopEmails(id, MEET, 'x', w.gita); assert.equal(line(w, id, MEET), 'contacted');
  const other = w.add({ name: 'Demo Two', phone: '90000 55555', brandId: MEET }).id; w.b.customers.join(id, other, w.owner); assert.equal(statusIn(w, id, MEET, w.gita), 'contacted'); assert.equal(statusIn(w, id, MEET, w.owner), 'interested'); assert.equal(statusIn(w, id, RAJ, w.gita), 'contacted');
  assert.ok(w.b.customers.setStatus(id, MEET, 'lost', w.gita).changed); assert.equal(statusIn(w, id, MEET, w.owner), 'lost'); assert.ok(prospectHalt(w.O, p));
});
test('a wrong private address is not written in the open list, and Prospector stops using it', () => {
  const w = makeOffice(), p = w.prospect('coach.example', { email: 'asha@coach.example' }); w.b.customers.fill(); const id = w.of('prospector', p), c = w.b.customers.get(id, w.ravi).contacts[0], bounced = () => w.db.prepare('SELECT bounced_at b FROM prospects WHERE id=?').get(p).b;
  const r = w.b.undo.around(w.ravi, () => w.b.customers.wrongContact(c.id, w.ravi)); assert.equal(w.count('dnc'), 0); assert.ok(bounced()); assert.equal(w.b.customers.get(id, w.ravi).contacts[0].wrong, true);
  assert.ok(w.b.undo.back(r.undo, w.ravi).ok); assert.equal(bounced(), null); w.b.customers.fill(); assert.equal(w.b.customers.get(id, w.ravi).contacts[0].wrong, false);
  w.b.customers.wrongContact(c.id, w.ravi); forget(w.O, p, w.owner); assert.ok(!JSON.stringify(listDnc(w.O)).includes('asha@'));
});
test('steps on the private half and on the open half stay apart', () => {
  const w = makeOffice(), key = w.lead({ website: 'https://both.example', outreach_status: 'replied' }), p = w.prospect('both.example'); w.b.customers.fill(); const id = w.of('leader', key), half = w.of('prospector', p), call = { type: 'call', brandId: RAJ, fill: { why: 'They asked' } };
  w.b.next.add({ ...call, customerId: half, note: 'Secret note', user: w.ravi }); const mine = w.b.next.add({ ...call, customerId: id, note: 'Promised', when: 'at', dueAt: w.clock.t + 5, user: w.gita });
  assert.equal(mine.existed, false); assert.deepEqual(w.b.next.open({ user: w.gita }).map(s => [s.id, s.note]), [[mine.id, 'Promised']]); assert.equal(w.b.next.add({ ...call, customerId: id, user: w.gita }).id, mine.id, 'still one of each kind');
  const other = w.add({ name: 'Demo Two', phone: '90000 55555' }).id; w.b.next.add({ ...call, type: 'email', customerId: half, note: 'Secret two', user: w.ravi }); w.b.next.add({ ...call, type: 'email', customerId: other, note: 'Open two', user: w.gita });
  w.b.customers.join(id, other, w.owner); assert.deepEqual(w.b.next.open({ user: w.gita }).map(s => s.note).sort(), ['Open two', 'Promised']);
});
test('someone added to Prospector by hand is the same entry when Prospector finds them, and goes with them', () => {
  for (const d of [{ website: 'https://coach.example' }, { email: 'me@coach.example' }]) { const w = makeOffice(), { id } = private_(w, d); const p = w.prospect('coach.example'); w.b.customers.fill(); assert.equal(w.of('prospector', p), id); assert.equal(w.count('customers'), 1); forget(w.O, p, w.owner); assert.equal(w.count('customers'), 0); }
  const w = makeOffice(); private_(w, { website: 'https://coach.example' }); importRows(w.O, [{ domain: 'coach.example' }], w.owner); forget(w.O, w.db.prepare('SELECT id FROM prospects').get().id, w.owner); assert.equal(w.count('customers'), 0, 'also before anyone chose Fits');
});

// ---------- Lost and stopped hold ----------
test('someone added by hand is recognised when Leader finds them, and Lost or stopped still counts', () => {
  for (const how of [{ placeKey: true }, { phone: '90000 88888' }, { email: 'demo@found.example' }]) for (const end of ['lost', 'stopped']) {
    const w = makeOffice(), d = { phone: '90000 88888', email: 'demo@found.example' }, { id } = w.add(how.placeKey ? { placeKey: 'place-1' } : how); end === 'lost' ? w.b.customers.setStatus(id, RAJ, 'lost', w.owner) : w.b.customers.stopEmails(id, RAJ, 'x', w.owner);
    const key = w.lead({ ...(how.placeKey ? { key: 'place-1' } : {}), ...d }), what = JSON.stringify([how, end]); assert.ok(openDraft(w.O, key, null).error, what); assert.equal(w.of('leader', key), id, what);
    const w2 = makeOffice(), two = w2.add(how.placeKey ? { placeKey: 'place-1' } : how).id; end === 'lost' ? w2.b.customers.setStatus(two, RAJ, 'lost', w2.owner) : w2.b.customers.stopEmails(two, RAJ, 'x', w2.owner);
    w2.lead({ ...(how.placeKey ? { key: 'place-1' } : {}), ...d }); w2.b.customers.fill(); assert.equal(listEmails(w2.O, 'write').rows.length, 0, 'not suggested: ' + what);
  }
  const w = makeOffice(); w.add({ phone: '90000 88888' }); const other = w.lead(); openDraft(w.O, other, null); w.b.customers.fill(); assert.equal(w.of('leader', other), null, 'a find nobody worked on stays a find');
});
test('an email approved before emails were stopped does not leave, also after a failed try or a joining', () => {
  const w = makeOffice(), key = w.lead(), m = w.message(key, { status: 'approved' }); w.b.customers.fill(); ready(w); w.db.exec(`UPDATE messages SET status='sending', approved_at=${w.clock.t}`); const read = () => w.db.prepare('SELECT * FROM messages WHERE id=?').get(m), id = w.of('leader', key);
  w.clock.t += 5; w.b.customers.stopEmails(id, RAJ, 'x', w.owner); w.db.exec(`UPDATE messages SET status='approved'`); const said = canSend(w.O, read(), { now: w.clock.t }); assert.equal(said.final, true); assert.match(said.reason, /stopped/);
  w.db.exec(`UPDATE messages SET approved_at=${w.clock.t + 1}`); assert.doesNotMatch(canSend(w.O, read(), { now: w.clock.t }).reason ?? '', /stopped/, 'a person may still write one');
  const j = makeOffice(), stopped = j.add({ phone: '90000 11111' }).id, k2 = j.lead(), m2 = j.message(k2, { status: 'approved' }); j.b.customers.stopEmails(stopped, RAJ, 'x', j.owner); j.clock.t += 5; j.db.prepare('UPDATE messages SET approved_at=? WHERE id=?').run(j.clock.t, m2); j.b.customers.fill();
  assert.ok(j.b.customers.join(j.of('leader', k2), stopped, j.owner).ok); assert.equal(j.db.prepare('SELECT status s FROM messages WHERE id=?').get(m2).s, 'skipped');
});
test('Lost on the private half stops the emails too, without saying so in the open', () => {
  const w = makeOffice(), key = w.lead({ website: 'https://both.example' }), m = w.message(key, { status: 'approved' }), p = w.prospect('both.example'); w.b.customers.fill(); ready(w); w.db.prepare('UPDATE messages SET approved_at=? WHERE id=?').run(w.clock.t, m); w.clock.t += 5;
  w.b.customers.setStatus(w.of('prospector', p), RAJ, 'lost', w.ravi); assert.equal(statusIn(w, w.of('leader', key), RAJ, w.gita), 'new'); assert.match(canSend(w.O, w.db.prepare('SELECT * FROM messages WHERE id=?').get(m), { now: w.clock.t }).reason, /stopped/);
});
test('after joining and separating, the status and the old column still say the same', () => {
  const all = ['new', 'contacted', 'interested', 'won', 'lost'];
  for (const a of all) for (const b of all) for (const first of [0, 1]) {
    const w = makeOffice(), k = [w.lead({ outreach_status: a, locality: 'Sadar' }), w.lead({ outreach_status: b, locality: 'Sitabuldi' })]; w.db.exec(`UPDATE gmaps_leads SET notes='x'`); w.b.customers.fill(); const [x, y] = k.map(q => w.of('leader', q));
    w.db.prepare('UPDATE customer_brands SET changed_at=changed_at+? WHERE customer_id=?').run(50, [x, y][first]); assert.ok(w.b.customers.join(x, y, w.owner).ok); assert.ok(w.b.customers.separate(y, w.owner).ok);
    for (const [i, id] of [x, y].entries()) assert.equal(line(w, id, RAJ) === 'client' ? 'won' : line(w, id, RAJ), w.column(k[i]), `${a} and ${b}`);
  }
});
