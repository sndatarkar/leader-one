// What the database itself refuses, tried directly in SQL. Everyone here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeOffice, MEET, RAJ } from './helpers/base.mjs';

const never = (w, id) => !!w.db.prepare('SELECT never_at n FROM customers WHERE id=?').get(id).n;
const step = (w, id, type = 'call') => w.db.prepare(`INSERT INTO next_actions (tool,type,customer_id,brand_id,due_at,"when",made_at) VALUES ('caller',?,?,1,1,'day',1)`).run(type, id);

test('a line on the list blocks everyone with that number, address or website, and closes their steps', () => {
  for (const [line, who] of [[`phone) VALUES ('9000010001'`, { phone: '+91 90000 10001' }], [`email) VALUES ('Me@Shop.example'`, { email: 'me@shop.example' }], [`domain) VALUES ('shop.example'`, { website: 'https://www.shop.example/about' }], [`domain) VALUES ('shop.example'`, { website: 'https://blog.shop.example' }], [`domain) VALUES ('shop.example'`, { email: 'anyone@mail.shop.example' }]]) {
    const w = makeOffice(), { id } = w.add(who), other = w.add({ name: 'Demo Other', phone: '90000 20002', website: 'https://othershop.example' }).id; step(w, id); step(w, other);
    w.db.exec(`INSERT INTO dnc (${line})`); assert.equal(never(w, id), true, line); assert.equal(never(w, other), false, 'nobody else'); assert.equal(w.count('next_actions', 'done_at IS NULL'), 1);
    assert.throws(() => step(w, id), /never contact/); assert.throws(() => w.db.exec(`UPDATE next_actions SET done_at=NULL`), /never contact/);
    assert.throws(() => w.db.prepare(`UPDATE next_actions SET customer_id=? WHERE done_at IS NULL`).run(id), /never contact/, 'nor moved to them');
  }
});
test('someone who is added later with a blocked number, address or website is blocked at once', () => {
  const w = makeOffice(); w.db.exec(`INSERT INTO dnc (phone) VALUES ('9000010001'); INSERT INTO dnc (email) VALUES ('no@mail.example'); INSERT INTO dnc (domain) VALUES ('shop.example'); INSERT INTO never_sites (website,at) VALUES ('gym.example',1)`);
  const raw = (site = null) => Number(w.db.prepare(`INSERT INTO customers (name,site,tool,added_at) VALUES ('Sample',?,'caller',1)`).run(site).lastInsertRowid), contact = (id, kind, same) => w.db.prepare(`INSERT INTO customer_contacts (customer_id,kind,value,same,tool,added_at) VALUES (?,?,?,?,'caller',1)`).run(id, kind, same, same);
  for (const site of ['shop.example', 'a.shop.example', 'gym.example']) assert.equal(never(w, raw(site)), true, site); assert.equal(never(w, raw('workshop.example')), false);
  for (const [k, v] of [['phone', '9000010001'], ['whatsapp', '9000010001'], ['email', 'no@mail.example'], ['email', 'x@gym.example']]) { const id = raw(); contact(id, k, v); assert.equal(never(w, id), true, v); }
  const id = raw(); contact(id, 'phone', '9000033333'); assert.equal(never(w, id), false); w.db.prepare(`UPDATE customer_contacts SET same='9000010001' WHERE customer_id=?`).run(id); assert.equal(never(w, id), true, 'also when it is changed');
  const s = raw(); w.db.prepare(`UPDATE customers SET site='gym.example' WHERE id=?`).run(s); assert.equal(never(w, s), true);
});
test('an address that bounced is marked wrong, and does not block the customer', () => {
  const w = makeOffice(), { id } = w.add({ email: 'a@shop.example', phone: '90000 10001' }); w.db.exec(`INSERT INTO dnc (email,reason) VALUES ('a@shop.example','Email bounced')`);
  assert.equal(never(w, id), false); const c = w.b.customers.get(id, null); assert.deepEqual(c.contacts.map(x => [x.kind, x.wrong]), [['phone', false], ['email', true]]); assert.equal(w.b.dnc.has({ email: 'b@shop.example' }), false, 'nor others at that website');
  w.db.exec(`UPDATE dnc SET reason='Asked us to stop'`); assert.equal(never(w, id), true, 'until they really said no');
});
test('two entries of one customer are blocked together', () => {
  const w = makeOffice(), a = w.add({ phone: '90000 10001' }).id, b = w.add({ name: 'Demo B', phone: '90000 20002' }).id, c = w.add({ name: 'Demo C', phone: '90000 30003' }).id; step(w, a); step(w, b);
  assert.ok(w.b.customers.join(a, b, w.owner).ok); w.db.exec(`INSERT INTO dnc (phone) VALUES ('9000020002')`); assert.deepEqual([never(w, a), never(w, b), never(w, c)], [true, true, false]); assert.equal(w.count('next_actions', 'done_at IS NULL'), 0);
  w.db.prepare('UPDATE customers SET joined_to=? WHERE id=?').run(a, c); assert.equal(never(w, c), true, 'and whoever is joined later'); assert.throws(() => w.db.prepare('UPDATE customers SET joined_to=? WHERE id=?').run(b, c), /not joined itself/); assert.throws(() => w.db.prepare('UPDATE customers SET joined_to=id WHERE id=?').run(a), /not joined itself/);
});
test('history can not be rewritten or deleted, only undone or erased with the person', () => {
  const w = makeOffice(), { id } = w.add({ phone: '90000 10001' }); w.b.history.add({ customerId: id, brandId: RAJ, tool: 'caller', what: 'call', text: 'Talked', user: w.owner }); w.b.history.add({ brandId: MEET, tool: 'poster', what: 'post' });
  for (const sql of [`UPDATE history SET text='x'`, 'UPDATE history SET at=1', 'UPDATE history SET customer_id=NULL', 'UPDATE history SET test=1']) assert.throws(() => w.db.exec(sql), /not rewritten/, sql); assert.throws(() => w.db.exec('DELETE FROM history'), /not deleted/);
  w.db.exec('UPDATE history SET undone_at=1'); w.db.prepare('DELETE FROM customers WHERE id=?').run(id); assert.equal(w.count('history'), 1, 'the person is gone, with their line'); assert.throws(() => w.db.exec('DELETE FROM history'), /not deleted/);
  const other = w.add({ name: 'Demo B' }).id; w.b.numbers.save(other, { rating: { value: 4.5, source: 'Google', at: 5 } }); assert.throws(() => w.db.exec('UPDATE customer_numbers SET value=5'), /never changed/);
});
test('a step needs a customer, unless it is an idea, and one kind is open once', () => {
  const w = makeOffice(), { id } = w.add(); assert.throws(() => step(w, null), /needs a customer/); step(w, null, 'idea'); step(w, id); assert.throws(() => step(w, id), /UNIQUE/); w.db.exec('UPDATE next_actions SET done_at=1'); step(w, id);
});
