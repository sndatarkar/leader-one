// How many businesses answered, by kind of business and area. Everyone here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { results } from '../tools/mailer/results.mjs';
import { mailOffice } from './helpers/mail.mjs';

const MIN = 60_000, DAY = 86_400_000, WAIT = 21 * DAY;
const HEALTH = 'Dental / Ortho', BEAUTY = 'Beauty & Salon', OTHER = 'Other / Unclear';
// A business that got its first email at T, in a world where its 21 days are just over
const world = () => { const w = mailOffice(); w.T = w.clock.t - WAIT; return w; };
const first = (w, d = {}) => {
  const key = d.key ?? w.lead({ category: 'Dental clinic', locality: 'Sadar', ...d.lead }), id = w.message(key, { sent_at: w.T + (d.at ?? 0), test: d.test, kind: d.kind });
  if (d.back) w.db.prepare('UPDATE messages SET bounced_at=sent_at+1 WHERE id=?').run(id); return key;
};
const reply = (w, key, d = {}) => w.db.prepare(`INSERT INTO replies (lead_key,message_id,from_email,body,received_at,label,test,email_id) VALUES (?,?,'x@demo.example','Hello',?,?,?,?)`).run(key, `<${Math.random()}@demo>`, w.T + (d.at ?? DAY), 'label' in d ? d.label : 'unsure', d.test ?? 0, d.email_id ?? null);
const rows = (w, d = {}) => results(w.b, { from: 0, to: w.clock.t, ...d });
const row = (n, group = HEALTH, area = 'Sadar') => ({ group, area, n: { wrote: 0, answered: 0, stopped: 0, back: 0, ...n } });

test('nobody was written to', () => assert.deepEqual(rows(world()), []));
test('a business counts once its 21 days are over, and not a minute earlier', () => {
  const w = world(); first(w); assert.deepEqual(rows(w), [row({ wrote: 1 })]); first(w, { at: MIN }); assert.deepEqual(rows(w), [row({ wrote: 1 })]); w.clock.add(MIN); assert.deepEqual(rows(w), [row({ wrote: 2 })]);
});
test('the first moment of the period is in it, the last is not', () => {
  const w = world(); first(w); assert.deepEqual([rows(w, { from: w.T }), rows(w, { from: w.T + 1 }), rows(w, { to: w.T }), rows(w, { to: w.T + 1 })], [[row({ wrote: 1 })], [], [], [row({ wrote: 1 })]]);
});
test('only a first email that really left counts', () => {
  const w = world(), key = first(w, { test: 1 }); first(w, { key, kind: 'followup1' }); w.message(w.lead(), { status: 'draft' }); w.message(w.lead(), { status: 'unsure', sent_at: w.T }); assert.deepEqual(rows(w), []);
});
test('an answer counts within 21 days of the email', () => {
  const after = (at) => { const w = world(); reply(w, first(w), { at }); w.clock.add(9 * DAY); return rows(w)[0].n.answered; };
  assert.deepEqual([after(DAY), after(WAIT), after(WAIT + 1), after(22 * DAY), after(-1)], [1, 1, 0, 0, 0]);
});
test('automatic answers, tests and answers to another brand are no answer', () => {
  const w = world(), key = first(w); w.b.customers.fill(); const id = w.of('leader', key);
  const other = (brand) => Number(w.db.prepare(`INSERT INTO emails_out (tool,ref,customer_id,contact_id,to_email,brand_id,subject,body,approved_by,approved_at,leave_at,sent_at,state) VALUES ('mailer',?,?,?,(SELECT email FROM gmaps_leads WHERE key=?),?,'Hi','Hello',1,1,1,1,'sent')`).run('x' + brand, id, w.contact(id), key, brand).lastInsertRowid);
  reply(w, key, { label: 'auto' }); reply(w, key, { test: 1 }); reply(w, key, { label: 'stop', test: 1 }); reply(w, key, { email_id: other(2) }); assert.deepEqual(rows(w), [row({ wrote: 1 })]);
  reply(w, key, { email_id: other(1) }); assert.deepEqual(rows(w), [row({ wrote: 1, answered: 1 })]);
});
test('an answer and a later stop count in both, two answers once, and a stop alone is no answer', () => {
  const w = world(), key = first(w); reply(w, key); reply(w, key, { label: null }); reply(w, key, { label: 'stop', at: 2 * DAY }); assert.deepEqual(rows(w), [row({ wrote: 1, answered: 1, stopped: 1 })]);
  const s = world(); reply(s, first(s), { label: 'stop' }); assert.deepEqual(rows(s), [row({ wrote: 1, stopped: 1 })]);
});
test('an address that does not exist got no email, unless a later one arrived', () => {
  const w = world(), key = first(w, { at: -9 * DAY, back: true }); reply(w, key, { at: -8 * DAY }); reply(w, key, { at: -8 * DAY, label: 'stop' }); assert.deepEqual(rows(w), [row({ back: 1 })]);
  w.db.prepare(`UPDATE gmaps_leads SET email='new@demo.example' WHERE key=?`).run(key); first(w, { key }); assert.deepEqual(rows(w), [row({ wrote: 1 })]); assert.deepEqual(rows(w, { to: w.T }), [], 'it counts on the day of the one that arrived');
  reply(w, key); assert.deepEqual(rows(w), [row({ wrote: 1, answered: 1 })]);
});
test('two finds joined to one customer are one business, with the answers to both', () => {
  const w = world(), a = first(w), b = first(w, { at: -DAY, lead: { category: 'Salon', locality: 'Dharampeth' } }); w.b.customers.fill(); assert.equal(rows(w).length, 2);
  assert.ok(w.b.customers.join(w.of('leader', a), w.of('leader', b), w.owner).ok); reply(w, a, { at: 2 * DAY }); assert.deepEqual(rows(w), [row({ wrote: 1, answered: 1 }, BEAUTY, 'Dharampeth')]);
});
test('each kind and area has its own row, in order, with no name in it', () => {
  const w = world(); for (const [category, locality] of [['Salon', 'Sadar'], ['Dental clinic', 'Sadar'], ['Dentist', 'Sadar'], ['Dental clinic', 'Dharampeth'], ['Dental clinic', '']]) reply(w, first(w, { lead: { category, locality } }));
  assert.deepEqual(rows(w), [row({ wrote: 1, answered: 1 }, BEAUTY), row({ wrote: 1, answered: 1 }, HEALTH, null), row({ wrote: 1, answered: 1 }, HEALTH, 'Dharampeth'), row({ wrote: 2, answered: 2 })]);
});
test('one area in two spellings is one row, shown as it was first written', () => {
  const w = world(); for (const [category, locality] of [['Dentist', ' Ring  Road '], ['Dentist', 'ring road'], ['Salon', 'RING ROAD'], ['Dentist', '  ']]) first(w, { lead: { category, locality } });
  assert.deepEqual(rows(w), [row({ wrote: 1 }, BEAUTY, 'Ring Road'), row({ wrote: 1 }, HEALTH, null), row({ wrote: 2 }, HEALTH, 'Ring Road')]);
});
test('a find that is gone still counts, without a kind or area', () => {
  const w = world(), key = first(w); w.db.exec('PRAGMA foreign_keys=OFF'); w.db.prepare('DELETE FROM gmaps_leads WHERE key=?').run(key); assert.deepEqual(rows(w), [row({ wrote: 1 }, OTHER, null)]);
});
