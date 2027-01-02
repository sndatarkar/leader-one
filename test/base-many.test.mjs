// The base's answers for many customers at once. They must be those of customers.get and history.of, for everyone who may ask.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeOffice, MEET, RAJ } from './helpers/base.mjs';

const DAY = 86_400_000, NOBODY = { id: -1, role: 'gtm_engineer', active: 1 };
// One at a time, as it was before
const each = (b, ids, user) => new Map(ids.flatMap(id => { const c = b.customers.get(id, user); return c ? [[id, { ids: c.ids, never: c.never }]] : []; }));
const lines = (b, ids, from, user) => new Map(ids.filter(id => b.customers.get(id, user)).map(id => [id, b.history.of(id, user).filter(h => h.id !== null && h.at >= from)]));
// How often the database is asked, while work runs
function asked(db, work) { let n = 0; const was = db.prepare; db.prepare = (sql) => { const s = was.call(db, sql); return new Proxy(s, { get: (o, k) => { const v = o[k]; return typeof v === 'function' ? (...a) => { if (/FROM (customers|history|\(|json_each)|JOIN customers/.test(sql)) n++; return v.apply(o, a); } : v; } }); }; try { work(); } finally { db.prepare = was; } return n; }
// An open customer joined to what only Prospector knows
function joined() {
  const w = makeOffice(), key = w.lead({ outreach_status: 'contacted', website: 'https://coach.example', phone: '90000 10001' }), p = w.prospect('coach.example'); w.b.customers.fill(); const open = w.of('leader', key), secret = w.of('prospector', p); assert.notEqual(open, secret); assert.equal(w.b.customers.get(open, w.owner).ids.length, 2);
  const add = (customerId, d = {}) => w.b.history.add({ customerId, brandId: RAJ, tool: 'caller', what: 'note', text: 'Open line', user: w.owner, ...d }).id; return { ...w, open, secret, add };
}

test('who belongs together and who is blocked, as customers.get says', () => {
  const w = makeOffice(), [a, b, c, d] = [1, 2, 3, 4].map(n => w.add({ name: `Sample ${n}`, phone: `90000 2000${n}` }).id); w.b.customers.join(b, a, w.owner); w.b.dnc.block(d, 'no', w.owner);
  for (const user of [null, w.owner, w.gita]) { const r = w.b.customers.many([a, b, c, d, 999], user); assert.deepEqual([...r], [[a, { ids: [b, a], never: false }], [b, { ids: [b, a], never: false }], [c, { ids: [c], never: false }], [d, { ids: [d], never: true }]]); assert.deepEqual(r, each(w.b, [a, b, c, d, 999], user)); }
  w.b.dnc.block(a, 'no', w.owner); assert.equal(w.b.customers.many([b], w.gita).get(b).never, true, 'one of them is enough');
});
test('what only Prospector knows is no hint to someone who may not open it', () => {
  const w = joined(), ids = [w.open, w.secret]; w.add(w.open); w.add(w.secret, { text: 'Private entry' }); w.add(w.open, { tool: 'prospector', brandId: MEET, text: 'Private line' }); w.db.prepare('UPDATE customers SET never_at=5 WHERE id=?').run(w.secret); w.db.prepare('UPDATE customers SET never_at=NULL WHERE id=?').run(w.open);
  for (const user of [w.gita, NOBODY]) { assert.deepEqual([...w.b.customers.many(ids, user)], [[w.open, { ids: [w.open], never: false }]]); const r = w.b.history.latest(ids, 0, user); assert.deepEqual([...r.keys()], [w.open]); assert.deepEqual(r.get(w.open).map(h => h.text), ['Open line']); assert.doesNotMatch(JSON.stringify([...r]), /Private/); }
  for (const user of [null, w.owner, w.ravi]) { assert.deepEqual([...w.b.customers.many(ids, user)], ids.map(id => [id, { ids: [w.open, w.secret], never: true }])); for (const id of ids) assert.deepEqual(w.b.history.latest(ids, 0, user).get(id).map(h => h.text), ['Private line', 'Private entry', 'Open line']); }
  for (const user of [null, w.owner, w.gita, w.ravi, NOBODY]) { assert.deepEqual(w.b.customers.many(ids, user), each(w.b, ids, user)); assert.deepEqual(w.b.history.latest(ids, 0, user), lines(w.b, ids, 0, user)); }
});
test('the lines since a moment: that moment too, newest first, of the whole group, with tests and without what was undone', () => {
  const w = makeOffice(), T = w.clock.t, [a, b, c] = [1, 2, 3].map(n => w.add({ name: `Sample ${n}`, phone: `90000 2000${n}` }).id), add = (customerId, at, text, d = {}) => w.b.history.add({ customerId, brandId: RAJ, tool: 'caller', what: 'call', text, user: w.gita, at, ...d }).id; w.b.customers.join(a, b, w.owner);
  add(a, T - 1, 'before'); add(a, T, 'at'); add(b, T + 5, 'joined', { said: 'Words', language: 'mr' }); add(a, T + 5, 'same moment'); add(a, T + 2, 'a test', { test: true }); w.db.prepare('UPDATE history SET undone_at=1 WHERE id=?').run(add(b, T + 9, 'undone'));
  const r = w.b.history.latest([a, b, c, 999], T, w.gita); assert.deepEqual([...r.keys()], [a, b, c]); assert.deepEqual(r.get(c), [], 'known, and nothing happened'); assert.deepEqual(r.get(b), r.get(a)); assert.deepEqual(r.get(a).map(h => h.text), ['same moment', 'joined', 'a test', 'at']); assert.deepEqual(r.get(a).map(h => h.test), [false, false, true, false]);
  assert.deepEqual(r, lines(w.b, [a, b, c, 999], T, w.gita)); assert.equal(r.get(a)[0].by, 'Sample 2');
});
test('answers from the older tools stay with history.replies', () => {
  const w = makeOffice(), key = w.lead({ outreach_status: 'replied' }); w.db.prepare(`INSERT INTO replies (lead_key,message_id,from_email,body,received_at,label) VALUES (?,'<a@demo>','x@demo.example','Yes',?,'later')`).run(key, w.clock.t); w.b.customers.fill(); const id = w.of('leader', key);
  assert.ok(w.b.history.of(id, w.gita).some(h => h.what === 'reply')); assert.deepEqual(w.b.history.latest([id], 0, w.gita).get(id).filter(h => h.what === 'reply'), []); assert.equal(w.b.history.replies(0, w.gita).get(id), w.clock.t);
});
test('who asks must be said, also for nobody at all', () => {
  const w = makeOffice(); for (const ids of [[], [1]]) for (const user of [undefined, {}]) { assert.throws(() => w.b.customers.many(ids, user), /who is asking/); assert.throws(() => w.b.history.latest(ids, 0, user), /who is asking/); }
  assert.deepEqual(w.b.customers.many([], null), new Map()); assert.deepEqual(w.b.history.latest([], 0, null), new Map());
});
test('it only reads, with one or two questions for 2,000, and takes doubles and nonsense', () => {
  const full = () => { const w = makeOffice(), ids = []; w.b.together(() => { const put = w.db.prepare(`INSERT INTO customers (name,tool,added_at,joined_to) VALUES ('Sample','caller',1,?)`), say = w.db.prepare(`INSERT INTO history (at,tool,customer_id,what,text) VALUES (?,'caller',?,'note','x')`); for (let i = 0; i < 2000; i++) { ids.push(Number(put.run(i % 5 === 4 ? ids[i - 1] : null).lastInsertRowid)); say.run(i * DAY, ids[i]); } }); w.db.exec('PRAGMA query_only=ON'); return { ...w, ids }; };
  const other = full(), w = full(), { ids } = w; let who, what; assert.equal(asked(other.db, () => { who = other.b.customers.many(other.ids, other.gita); }), 1); assert.equal(asked(w.db, () => { what = w.b.history.latest(ids, 0, w.gita); }), 2); assert.equal(who.size, 2000); assert.equal(what.size, 2000); assert.equal(what.get(ids[4]).length, 2);
  const odd = [ids[0], ids[0], String(ids[1]), null, undefined, 'x', -1, 1.5, NaN, Infinity, {}]; assert.deepEqual([...w.b.customers.many(odd, w.gita).keys()], [ids[0], String(ids[1])], 'by the id that was asked for'); assert.deepEqual([...w.b.history.latest(odd, 0, w.gita).keys()], [ids[0], String(ids[1])]);
});
test('replies for one brand, up to a moment, and only who never answered before, also from the older tools', () => {
  const w = makeOffice(), key = w.lead(), t = w.clock.t, days = (from, o) => [...w.b.history.replies(t - from * DAY, w.gita, o).values()].map(at => (at - t) / DAY);
  for (const d of [5, 1]) w.db.prepare(`INSERT INTO replies (message_id,lead_key,from_email,subject,body,received_at,test) VALUES (?,?,'hello@demo.example','x','y',?,0)`).run(`r${d}`, key, t - d * DAY); w.b.customers.fill();
  assert.deepEqual(days(2), [-1]); assert.deepEqual(days(2, { brandId: RAJ }), [-1]); assert.deepEqual(days(2, { brandId: RAJ, first: true }), []); assert.deepEqual(days(9, { first: true }), [-5]); assert.deepEqual(days(9, { to: t - 2 * DAY }), [-5]); assert.deepEqual(days(9, { brandId: MEET }), []);
});
test('for counting, a joined customer wrote once, also where its main entry may not be seen', () => {
  const w = makeOffice(), [a, b2, c] = [1, 2, 3].map(n => w.add({ name: `Sample ${n}`, phone: `90000 7000${n}` }).id), wrote = (id) => w.b.history.add({ customerId: id, brandId: RAJ, tool: 'caller', what: 'reply', user: w.owner }), count = (o) => w.b.history.replies(0, w.gita, o); for (const id of [a, b2, c]) wrote(id);
  assert.equal(count({ first: true }).size, 3); w.b.customers.join(a, b2, w.owner); for (const o of [{ first: true }, { brandId: RAJ }, { to: w.clock.t + 1 }]) assert.deepEqual([...count(o).keys()].sort(), [w.b.customers.get(a, w.gita).id, c].sort()); assert.equal(count({}).size, 3, 'for looking somebody up, each of its entries is there');
  w.db.prepare(`UPDATE customers SET tool='prospector' WHERE id=?`).run(w.b.customers.get(a, w.owner).id); assert.equal(count({ first: true }).size, 2);
});
