// The next step for a customer, handed from one tool to another. The database refuses one for a blocked customer.
import { closedTo } from './access.mjs';
import { close } from './agents/actions.mjs';
import { get as brandOf } from './brands.mjs';
import { get as customerOf, side, visible } from './customers.mjs';
import { together } from './together.mjs';
import { note, noteRow } from './undo.mjs';

// Each kind of step, and the tool that takes it. A step for a tool that is off or not built yet is still kept
export const KINDS = { call: 'caller', email: 'mailer', sample: 'maker', quote: 'quoter', quote_answer: 'quoter', invoice: 'quoter', report: 'reporter', idea: 'poster' };
export const WHEN = ['at', 'after', 'by', 'day'];
const GONE = { error: "Can't find that step." }, one = (b, id) => b.db.prepare('SELECT * FROM next_actions WHERE id=?').get(Number(id) || 0);
const before = (b, s) => (s.customer_id ? note(b, [s.customer_id]) : noteRow(b, 'next_actions', s.id));
const shape = (s) => ({ id: s.id, tool: s.tool, type: s.type, ref: s.ref, customerId: s.customer_id, brandId: s.brand_id, line: s.line, note: s.note, fill: JSON.parse(s.fill_json), dueAt: s.due_at, when: s.when, madeAt: s.made_at, doneAt: s.done_at, how: s.done_how });
const sees = (b, s, user) => !closedTo(b.db, user).includes(s.tool) && (s.customer_id == null || visible(b, s.customer_id, user).length > 0);
const goodTime = (dueAt, when) => { if (!Number.isFinite(dueAt) || !WHEN.includes(when)) throw new Error('a step needs dueAt, and when: at, after, by or day'); };

// The same step again: the note is added and the earlier day is kept. A promised time stays, and only move() changes it
export function merge(b, s, x) {
  before(b, s); const old = JSON.parse(s.fill_json), sooner = (s.when !== 'at' || old.moved) && (x.when === 'at' || x.dueAt < s.due_at), extra = x.note && !String(s.note ?? '').includes(x.note);
  b.db.prepare('UPDATE next_actions SET note=?, line=COALESCE(line,?), fill_json=?, due_at=?, "when"=? WHERE id=?')
    .run(extra ? [s.note, x.note].filter(Boolean).join('\n') : s.note, x.line ?? null, JSON.stringify({ ...x.fill, ...old, moved: sooner ? x.fill?.moved : old.moved }), sooner ? x.dueAt : s.due_at, sooner ? x.when : s.when, s.id);
}
export const openLike = (b, ids, { tool, type, ref, brandId }) => b.db.prepare(`SELECT * FROM next_actions WHERE done_at IS NULL AND tool=? AND type=? AND ref=? AND brand_id IS ? AND (customer_id IN (SELECT value FROM json_each(?)) OR (customer_id IS NULL AND json_array_length(?)=0)) ORDER BY id`).get(tool, type, ref, brandId, JSON.stringify(ids), JSON.stringify(ids));

export function add(b, { tool, type, ref = '', customerId = null, brandId = null, dueAt = b.now(), when = 'day', line = null, note: words = null, fill = {}, user }) {
  if (!Object.hasOwn(KINDS, type)) throw new Error(`"${type}" is not a kind of step`); goodTime(dueAt, when); tool ??= KINDS[type]; ref = String(ref ?? '');
  const brand = brandId == null ? null : brandOf(b, brandId); if (brandId != null && !brand) throw new Error('no such brand');
  if (customerId == null && type !== 'idea') return { error: 'Choose a customer first.' };
  const c = customerId == null ? null : customerOf(b, customerId, user); if (customerId != null && !c) return { error: "Can't find that customer." };
  if (c?.never) return { error: 'This customer is on the Never contact list.' };
  if (brand && ((type === 'call' && !brand.calls) || (type.startsWith('quote') && !brand.quotes))) return { error: `${brand.name} doesn't use ${type === 'call' ? 'calls' : 'quotes'}.` };
  if (type === 'call' && !brand) return { error: 'Choose a brand first.' };
  if (type === 'call' && c.brands[brandId].status === 'lost') return { error: 'They said no. If they want to talk again, change their status first.' };
  // They didn't ask for a call and never spoke to us, so someone has to say why it is all right to call
  if (type === 'call' && !c.brands[brandId].talked && !String(fill?.why ?? '').trim()) return { error: 'You never talked to them. Say why you call.' };
  const x = { tool, type, ref, brandId, dueAt, when, line, note: words, fill: fill ?? {} };
  return together(b, () => {
    const ids = c ? side(b, customerId) : [], had = openLike(b, ids, x); if (c) note(b, [customerId]);
    if (had) { merge(b, had, x); return { id: had.id, existed: true }; }
    const id = Number(b.db.prepare('INSERT INTO next_actions (tool,type,ref,customer_id,brand_id,line,note,fill_json,due_at,"when",user_id,made_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(tool, type, ref, customerId, brandId, line, words, JSON.stringify(x.fill), dueAt, when, user?.id ?? null, b.now()).lastInsertRowid);
    if (!c) noteRow(b, 'next_actions', id, null); return { id, existed: false };
  });
}
export function get(b, id, user) { const s = one(b, id); return s && sees(b, s, user) ? shape(s) : null; }
export function done(b, id, how, user) {
  const s = one(b, id); if (!s || !sees(b, s, user)) return GONE;
  if (s.done_at) return { error: `This was already done${s.done_how ? `: ${s.done_how}` : ''}.`, how: s.done_how, at: s.done_at };
  before(b, s); b.db.prepare('UPDATE next_actions SET done_at=?, done_how=?, done_by=? WHERE id=?').run(b.now(), String(how ?? '').slice(0, 200) || null, user?.id ?? null, s.id);
  ended(b, s); return { ok: true };
}
// A step is over, however it ended: what an agent asked about it, or was asked to change, is over too. Undo opens it again
export const ended = (b, s) => close(b, { tool: s.tool, ref: `${s.type}:${s.id}` });
// fill.moved: this time is ours. Nobody was promised it
export function move(b, id, dueAt, when, user) {
  const s = one(b, id); if (!s || !sees(b, s, user)) return GONE; if (s.done_at) return { error: 'This was already done.' }; goodTime(dueAt, when);
  before(b, s); const fill = JSON.parse(s.fill_json); if (s.when === 'day') fill.moved = true;
  b.db.prepare('UPDATE next_actions SET due_at=?, "when"=?, fill_json=? WHERE id=?').run(dueAt, when, JSON.stringify(fill), s.id); return { ok: true };
}
// Without tool: every open step
export function open(b, { tool = null, user } = {}) {
  const closed = JSON.stringify(closedTo(b.db, user));
  return b.db.prepare(`SELECT n.*, c.name AS customer_name FROM next_actions n LEFT JOIN customers c ON c.id=n.customer_id WHERE n.done_at IS NULL AND (?1 IS NULL OR n.tool=?1)
    AND n.tool NOT IN (SELECT value FROM json_each(?2)) AND COALESCE(c.tool,'') NOT IN (SELECT value FROM json_each(?2)) ORDER BY n.due_at, n.id`).all(tool, closed).map(s => ({ ...shape(s), name: s.customer_name }));
}
