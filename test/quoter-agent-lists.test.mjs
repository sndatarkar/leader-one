// Quoter's parts for its agent: who began a quote, what the database refuses the agent, and lists that only read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { allTools } from '../base/tools.mjs';
import { quotesToAsk } from '../tools/quoter/claude.mjs';
import { changes, restored } from '../tools/quoter/db.mjs';
import { closeSent, mailFor, nextMail, rowOf, save, TEAM } from '../tools/quoter/quotes.mjs';
import { mailOffice } from './helpers/mail.mjs';

const { found } = await allTools(), only = found.filter(f => ['mailer', 'quoter'].includes(f.id)), at = (s) => Date.parse(`${s}+05:30`), CHOSEN = { at: 5, items: [{ id: 'x', because: 'They asked for a website', check: false }], missing: ['A logo'] }, BEGUN = /Somebody began this quote already/;
async function desk() {
  const w = mailOffice({ only }), call = (method, p, body, as = w.owner) => w.tools.answer(as, method, new URL('http://localhost/api/' + p), async () => JSON.stringify(body ?? {})).then(r => r.data), claude = async (name, a = {}) => { const r = await w.tools.claude.call(name, a); return r?.content ? JSON.parse(r.content[0].text) : r; };
  const { prices: [item] } = await call('POST', 'base/brands/1/prices', { name: 'Website with 5 pages', pricePaise: 2_000_000, taxRate: 18, sac: '', on: true }), words = { items: [{ priceId: item.id, qty: 1 }], discount: 0, state: 'Goa', gstin: '', address: '1 Sample Road' };
  const fresh = async () => { const customer = w.person(), stepId = w.step(customer, { type: 'quote' }), q = await call('GET', `quoter/jobs/${stepId}`); return { id: q.id, customer, stepId }; }, post = (id, body, p = '', as) => call('POST', `quoter/quotes/${id}${p}`, body, as), show = (id) => call('GET', `quoter/quotes/${id}`), one = (id) => rowOf(w.b, id);
  const agent = (id, d = {}) => save(w.b, id, { ...words, ...d }, TEAM, CHOSEN), yes = async (id) => post(id, { seen: (await show(id)).seen }, '/approve');
  const sent = async () => { const q = await fresh(); await post(q.id, words); await yes(q.id); const r = await post(q.id, { seen: one(q.id).print, number: `RM${q.id}`, totalPaise: 2_360_000, byHand: true }, '/number'); assert.ok(r.ok, r.error); return q; };
  const rows = () => JSON.stringify(['quotes', 'quote_lines', 'quote_mails'].map(t => w.db.prepare(`SELECT * FROM ${t}`).all()));
  return { ...w, call, claude, item, words, fresh, save: post, show, one, agent, yes, sent, rows };
}

test('a person\'s save says who began, and the agent\'s words go', async () => {
  const w = await desk(), q = await w.fresh(); await w.show(q.id); assert.equal(w.one(q.id).begun_at, null, 'opening is not beginning');
  const r = w.agent(q.id); assert.ok(r.ok, r.error); assert.deepEqual(r.chosen, CHOSEN); assert.deepEqual([w.one(q.id).begun_at, r.lines.length], [null, 1]); assert.match(w.agent(q.id).error, BEGUN, 'the agent saves once');
  await w.save(q.id, { seen: w.one(q.id).print }, '/ask', w.gita); assert.equal(w.one(q.id).state, 'asking'); const asked = w.rows(); assert.match(w.agent(q.id, { discount: 5 }).error, BEGUN); assert.equal(w.rows(), asked, 'it still waits for the owner'); assert.deepEqual((await w.show(q.id)).chosen, CHOSEN);
  const began = w.clock.t, s = await w.save(q.id, { ...w.words, items: [], chosen: CHOSEN, chosen_json: '{}', begun_at: null }); assert.ok(s.ok, s.error); assert.equal(s.chosen, null); assert.deepEqual([w.one(q.id).begun_at, w.one(q.id).chosen_json], [began, null]);
  w.clock.add(1000); await w.save(q.id, w.words); assert.equal(w.one(q.id).begun_at, began, 'set once');
  const x = await w.fresh(); await w.save(x.id, { ...w.words, items: [] }); assert.equal(w.one(x.id).begun_at, w.clock.t, 'also without an item');
});
test('the database refuses the agent on a quote somebody began, or that is approved', async () => {
  const w = await desk(), begun = await w.fresh(), yes = await w.fresh(), sql = (id) => () => w.db.prepare('UPDATE quotes SET chosen_json=? WHERE id=?').run('{"new":1}', id); await w.save(begun.id, w.words); assert.throws(sql(begun.id), /nobody began/);
  w.agent(yes.id); assert.ok((await w.yes(yes.id)).ok); assert.equal(w.one(yes.id).begun_at, null); assert.throws(sql(yes.id), /nobody began/); assert.equal((await w.show(yes.id)).chosen, null);
  for (const q of [begun, yes]) { const was = w.rows(); assert.match(w.agent(q.id).error, BEGUN); assert.equal(w.rows(), was, 'the same through save'); }
  assert.ok((await w.save(yes.id, w.words)).ok, 'a person still changes an approved quote'); assert.deepEqual([w.one(yes.id).state, w.one(yes.id).chosen_json], ['draft', null]);
});
test('quotes from before count as begun', async () => {
  const w = await desk(), draft = await w.fresh(), left = await w.sent(); await w.save(draft.id, w.words); w.db.exec('DROP TRIGGER quotes_chosen; ALTER TABLE quotes DROP COLUMN begun_at; ALTER TABLE quotes DROP COLUMN chosen_json'); const was = w.one(draft.id);
  changes.find(c => c.n === 2).up(w.db); for (const q of [draft, left]) assert.equal(w.one(q.id).begun_at, w.one(q.id).created_at); assert.deepEqual({ ...w.one(draft.id) }, { ...was, begun_at: was.created_at, chosen_json: null }); assert.equal(w.count('quote_lines', `quote_id=${draft.id}`), 1); assert.match(w.agent(draft.id).error, BEGUN);
});
test('the list of quotes to ask about only reads', async () => {
  const w = await desk(), q = await w.sent(); w.clock.t = at('2026-12-24T11:00'); w.O.setSetting('inbox', { lastOkAt: w.clock.t }); assert.equal(w.count('quote_mails'), 0);
  w.db.exec('PRAGMA query_only=ON'); const list = quotesToAsk(w.b), shown = await w.claude('quotes_to_follow'); w.db.exec('PRAGMA query_only=OFF'); assert.deepEqual(list.map(x => x.ref), [`ask:${q.id}:1`]); assert.deepEqual(shown.quotes.map(x => x.id), [q.id]); assert.equal(w.count('quote_mails'), 0);
  const next = nextMail(w.b, w.one(q.id)); assert.deepEqual([next.id, next.quote_id, next.by, next.state, next.email_id], [null, q.id, 'standard', 'draft', null]); const made = mailFor(w.b, w.one(q.id)); assert.deepEqual([made.subject, made.body], [next.subject, next.body]); assert.deepEqual(nextMail(w.b, w.one(q.id)), made);
  w.db.prepare('UPDATE customer_contacts SET wrong_at=1 WHERE customer_id=?').run(q.customer); assert.equal(quotesToAsk(w.b).length, 1, 'a draft that is there stays on the list'); w.db.prepare('UPDATE customer_contacts SET wrong_at=NULL WHERE customer_id=?').run(q.customer);
  const a = await w.save(q.id, { subject: made.subject, body: made.body, contactId: w.contact(q.customer) }, '/mail/approve'); assert.ok(a.ok, a.error); await w.go(2); closeSent(w.b); assert.equal(w.box.out.length, 1); assert.deepEqual(quotesToAsk(w.b), []);
  w.clock.t = at('2026-12-28T11:00'); assert.deepEqual(quotesToAsk(w.b).map(x => x.ref), [`ask:${q.id}:2`]); assert.equal(w.count('quote_mails'), 1);
});
test('Undo puts the agent\'s words back exactly', async () => {
  const w = await desk(), q = await w.fresh(); w.agent(q.id); await w.show(q.id); const was = w.rows(); assert.match(was, /They asked for a website/);
  for (const go of [() => w.yes(q.id), () => w.save(q.id, { reason: 'other' }, '/skip')]) { const r = await go(); assert.ok(r.ok, r.error); assert.notEqual(w.rows(), was); const u = w.undo(r, w.owner); assert.ok(u.ok, u.error); assert.equal(w.rows(), was); }
});
test('a wrong GST number shows on a draft without lines', async () => {
  const w = await desk(), q = await w.fresh(); assert.equal((await w.show(q.id)).gstProblem, null); w.b.customers.change(q.customer, { state: 'Goa', gstin: '27ABCDE1234F1Z5' }, w.owner, 'quoter'); assert.match((await w.show(q.id)).gstProblem, /from Maharashtra, not from Goa/);
  w.b.customers.change(q.customer, { gstin: '' }, w.owner, 'quoter'); w.agent(q.id); w.b.customers.change(q.customer, { gstin: '27ABCDE1234F1Z5' }, w.owner, 'quoter'); const s = await w.show(q.id); assert.equal(s.gstProblem, null, 'with lines, problem says it'); assert.equal(s.problem.box, 'gstin');
});
test('a restored copy remembers the day', async () => {
  const w = await desk(), kept = []; assert.equal(restored(w.db, { now: 5, setSetting: (...a) => kept.push(a) }), 0); assert.deepEqual(kept, [['quoterRestoredAt', 5]]); assert.equal(restored(w.db), 0);
});
