// Undo for 10 seconds. Every base call notes what a customer's rows looked like before it changed them, and Undo puts
// exactly that back, or says why it can't. Kept in memory only: after a restart there is nothing left to undo.
import crypto from 'node:crypto';
import { blocker } from './dnc.mjs';
import { together } from './together.mjs';

const FOR = 10_000, stores = new WeakMap(), storeOf = (b) => stores.get(b.db) ?? stores.set(b.db, { rec: null, tokens: new Map() }).get(b.db);
const KEYS = `(SELECT ref FROM customer_sources WHERE tool='leader' AND customer_id=?)`;
// In the order they are put back: a block goes first, because the database would set it again. Of the old tables only what the base changes there
const TABLES = {
  dnc: null, never_sites: 'customer_id=?', customers: 'id=?', customer_contacts: 'customer_id=?', customer_brands: 'customer_id=?', customer_sources: 'customer_id=?', customer_apart: '?1 IN (a,b)', customer_numbers: 'customer_id=?',
  next_actions: 'customer_id=?', gmaps_leads: `key IN ${KEYS}`, messages: `lead_key IN ${KEYS}`, prospects: null, history: 'customer_id=?',
  agent_comments: null, agent_decisions: null, agent_questions: null, agent_plans: null, agent_notes: null, // noted one by one, with noteRow
};
const COLUMNS = { gmaps_leads: 'key,name,category,locality,address,phone,whatsapp,email,website,has_website,has_phone,has_email,outreach_status,contacted_at', messages: 'status,skip_reason,approved_by,approved_at', prospects: 'bounced_at' };
const CHILDREN = ['customer_contacts', 'customer_brands', 'customer_sources', 'customer_numbers', 'next_actions', 'history', 'agent_comments', 'agent_questions', 'agent_proposals'];
const read = (b, t, where, ...a) => b.db.prepare(`SELECT rowid AS r, ${COLUMNS[t] ?? '*'} FROM ${t} WHERE ${where}`).all(...a), row = (b, t, r) => read(b, t, 'rowid=?', r)[0] ?? null;
const blocked = (b, id) => !!b.db.prepare('SELECT 1 FROM customers WHERE id=? AND never_at IS NOT NULL').get(id);
const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);

// Before a change to these customers. isNew: right after adding them, so there was nothing before
export function note(b, ids, isNew = false) {
  const { rec } = storeOf(b); if (!rec) return;
  for (const id of ids) if (!rec.customers.has(id)) { rec.customers.add(id); if (!isNew) for (const [t, where] of Object.entries(TABLES)) if (where) for (const x of read(b, t, where, id)) if (!rec.before.has(`${t} ${x.r}`)) rec.before.set(`${t} ${x.r}`, { t, r: x.r, was: x }); }
}
// Before a change to one row that hangs on no customer, or after adding it (was: null). Also when someone else now relies
// on the row as it is, such as a second "no" from the same address: then an earlier Undo may not take it away
export function noteRow(b, t, id, was = row(b, t, id)) {
  const { rec, tokens } = storeOf(b); for (const k of tokens.values()) if (k.rows.some(c => c.t === t && c.r === id)) k.later = true;
  if (rec && !rec.before.has(`${t} ${id}`)) rec.before.set(`${t} ${id}`, { t, r: id, was });
}
// Someone asks for what another person did a moment ago: that one's Undo may not take it away. Their own second click changes nothing
export function stands(b, ids, user) { for (const k of storeOf(b).tokens.values()) if (k.userId !== user.id && k.rows.some(c => c.t === 'customers' && ids.includes(c.r))) k.later = true; }

function changed(b, rec) {
  const all = new Map(rec.before);
  for (const id of rec.customers) for (const [t, where] of Object.entries(TABLES)) if (where) for (const x of read(b, t, where, id)) if (!all.has(`${t} ${x.r}`)) all.set(`${t} ${x.r}`, { t, r: x.r, was: null });
  // An email, or a business from Google, that hangs on this customer since now was there before. It is never deleted
  const older = (c) => !c.was && (c.t === 'messages' || (c.t === 'gmaps_leads' && !c.is?.key.startsWith('customer:')));
  return [...all.values()].map(c => ({ ...c, is: row(b, c.t, c.r) })).filter(c => !same(c.was, c.is) && !older(c));
}

// Runs fn, all or nothing, and gives what it returned with an undo token. putBack does the same for the tool's own rows
export function around(b, user, fn, putBack) {
  const s = storeOf(b), NO = Symbol('no'); if (s.rec) throw new Error('undo.around() can not be used inside itself');
  if (!user?.id) throw new Error('undo.around() needs the person who does it');
  const rec = s.rec = { customers: new Set(), before: new Map() }; let r, rows;
  try {
    together(b, () => {
      b.db.exec('SAVEPOINT around'); // so an answer with an error takes everything back, also inside other work
      try { r = fn(); if (typeof r?.then === 'function') { r.then(null, () => {}); throw new Error('undo.around() is only for work that finishes at once'); } if (r?.error) throw NO; rows = changed(b, rec); b.db.exec('RELEASE around'); }
      catch (e) { if (b.db.isTransaction) b.db.exec('ROLLBACK TO around; RELEASE around'); if (e !== NO) throw e; }
    });
  } finally { s.rec = null; }
  if (r?.error) return r;
  const token = crypto.randomUUID(); s.tokens.set(token, { userId: user.id, until: b.now() + FOR, rows, putBack, free: [...rec.customers].filter(id => !blocked(b, id)) });
  setTimeout(() => s.tokens.delete(token), FOR + 5000).unref(); // it holds a person's details
  return { ...r, undo: token };
}

const TAKEN = [1555, 2067]; // SQLite's words for "there is one already": another one took its place since
const LATER = { error: "This can't be undone, because it was changed again since." };
export function back(b, token, user) {
  const { tokens } = storeOf(b), t = tokens.get(String(token)); if (!t || b.now() > t.until) return { error: 'It is too late to undo this.' };
  if (t.userId !== user?.id) return { error: 'Only the person who did this can undo it.' };
  if (t.later || t.rows.some(c => !same(row(b, c.t, c.r), c.is)) || t.free.some(id => blocked(b, id))) return LATER; // a block by someone else in between stands
  const made = new Set(t.rows.filter(c => c.t === 'customers' && !c.was).map(c => c.r)), known = new Set(t.rows.map(c => `${c.t} ${c.r}`));
  for (const id of made) for (const child of CHILDREN) if (read(b, child, 'customer_id=?', id).some(x => !known.has(`${child} ${x.r}`))) return LATER; // someone has worked on the new customer already
  const NO = Symbol('no'); let r;
  try {
    together(b, () => {
      // What was added goes first: a second open step of the same kind has no room beside the one that comes back
      for (const table of Object.keys(TABLES)) for (const c of t.rows.filter(x => x.t === table).sort((x, y) => !!x.was - !!y.was)) if (!(table !== 'customers' && made.has((c.is ?? c.was).customer_id))) putRow(b, c);
      for (const id of made) b.db.prepare('DELETE FROM customers WHERE id=?').run(id); // with all that hangs on it
      if (t.rows.some(c => c.t === 'customers' && c.is?.never_at && c.was && !c.was.never_at)) { const still = blocker(b); if (t.rows.some(c => c.t === 'customers' && c.was && !c.was.never_at && still(c.was))) { r = LATER; throw NO; } } // a real no came in meanwhile
      r = t.putBack?.(); if (r?.error) throw NO;
    });
  } catch (e) { if (TAKEN.includes(e.errcode)) return LATER; if (e !== NO) throw e; return r; }
  tokens.delete(String(token)); return { ok: true, said: 'Undone' };
}
function putRow(b, { t, r, was, is }) {
  if (!was) { if (t === 'customers') return; b.db.prepare(t === 'history' ? 'UPDATE history SET undone_at=?2 WHERE rowid=?1' : `DELETE FROM ${t} WHERE rowid=?1`).run(r, ...(t === 'history' ? [b.now()] : [])); return; }
  const { r: _, ...old } = was, cols = Object.keys(old).filter(k => !is || old[k] !== is[k]);
  if (is) b.db.prepare(`UPDATE ${t} SET ${cols.map(k => `"${k}"=?`)} WHERE rowid=?`).run(...cols.map(k => old[k]), r);
  else b.db.prepare(`INSERT INTO ${t} (rowid,${cols.filter(k => k !== 'id').map(k => `"${k}"`)}) VALUES (?,${cols.filter(k => k !== 'id').map(() => '?')})`).run(r, ...cols.filter(k => k !== 'id').map(k => old[k]));
}
