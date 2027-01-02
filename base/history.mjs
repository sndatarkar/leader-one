// What happened, one line each. The database refuses to rewrite or delete a line.
import { closedTo } from './access.mjs';
import { many, visible } from './customers.mjs';
import { oldHistory, oldLast } from './old-work.mjs';
import { note, noteRow } from './undo.mjs';

// Reporter counts these words, so a new one is added in ARCHITECTURE.md first
export const WHAT = ['email_sent', 'reply', 'call', 'interested', 'sample_sent', 'quote_sent', 'quote_yes', 'quote_no', 'paid', 'client', 'lost', 'report_sent', 'post', 'online_reply', 'talk', 'signup', 'content', 'site_fix', 'note', 'never'];
const ALONE = ['post', 'online_reply', 'talk', 'signup', 'content', 'site_fix'], BY_STATUS = ['interested', 'client', 'lost', 'never']; // no customer needed; and written by setStatus and dnc.block, so never twice
// Every call has its line, so they can be counted. Nobody was reached in one that starts like this, so it isn't a talk
const NOBODY = ['No answer', 'Wrong number'];
export const reached = (h) => h.what === 'call' && !NOBODY.some(w => String(h.text ?? '').startsWith(w));
export const REACHED = `(what='call' AND ${NOBODY.map(w => `COALESCE(text,'') NOT LIKE '${w}%'`).join(' AND ')})`;
const clip = (s, max) => (s == null || s === '' ? null : String(s).slice(0, max));

export function line(b, { customerId = null, brandId = null, tool, what, text, said, language, amountPaise = null, user = null, test = false, at = b.now() }) {
  if (customerId) note(b, [customerId]);
  const id = Number(b.db.prepare('INSERT INTO history (at,tool,brand_id,customer_id,user_id,what,text,said,language,amount_paise,test) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run(at, tool, brandId, customerId, user?.id ?? null, what, clip(text, 5000), clip(said, 20_000), clip(language, 20), amountPaise, test ? 1 : 0).lastInsertRowid);
  if (!customerId) noteRow(b, 'history', id, null); return id;
}
export function add(b, h) {
  if (!WHAT.includes(h.what)) throw new Error(`"${h.what}" is not a word for the history`);
  if (BY_STATUS.includes(h.what)) throw new Error(`"${h.what}" is written by the base when the status changes`);
  if (!h.tool) throw new Error('a line needs the tool it came from');
  if (h.amountPaise != null && !(Number.isSafeInteger(h.amountPaise) && h.amountPaise >= 0)) throw new Error('amountPaise is whole paise');
  if (h.brandId != null && !b.db.prepare('SELECT 1 FROM brands WHERE id=?').get(h.brandId)) throw new Error('no such brand');
  if (h.customerId == null ? !ALONE.includes(h.what) : !b.db.prepare('SELECT 1 FROM customers WHERE id=?').get(h.customerId)) return { error: "Can't find that customer." };
  return { id: line(b, h) };
}

// The lines of these entries, without what was undone and what this person may not see. closed: see closedTo
const own = (customer) => `SELECT h.*, u.name AS by_name FROM history h LEFT JOIN users u ON u.id=h.user_id WHERE h.undone_at IS NULL AND ${customer} IN (SELECT value FROM json_each(?1)) AND h.tool NOT IN (SELECT value FROM json_each(?2))`;
const shape = (h) => ({ id: h.id, at: h.at, tool: h.tool, brandId: h.brand_id, what: h.what, text: h.text, said: h.said, language: h.language, amountPaise: h.amount_paise, by: h.by_name, test: !!h.test });
const newest = (x, y) => y.at - x.at || (y.id ?? 0) - (x.id ?? 0);
// Newest first, with what the older tools did before the history began. Without what this person may not see, and what was undone
export function of(b, customerId, user) {
  const rows = visible(b, customerId, user), closed = closedTo(b.db, user), ids = JSON.stringify(rows.map(c => c.id));
  const mine = b.db.prepare(own('h.customer_id')).all(ids, JSON.stringify(closed)).map(shape);
  return [...mine, ...oldHistory(b, rows.map(c => c.id))].sort(newest);
}
// The same since a moment (that moment too), for many at once: a Map of each id asked for to its lines, for everyone this person may see, also without any.
// Not what the older tools keep themselves: for their answers there is replies(). The +: look up by time, which is quicker for many than through all the lines of each
export function latest(b, ids, from, user) {
  const who = many(b, ids, user), lines = new Map();
  for (const h of b.db.prepare(`${own('+h.customer_id')} AND h.at>=?3`).all(JSON.stringify([...new Set([...who.values()].flatMap(c => c.ids))]), JSON.stringify(closedTo(b.db, user)), from)) { if (!lines.has(h.customer_id)) lines.set(h.customer_id, []); lines.get(h.customer_id).push(shape(h)); }
  return new Map([...who].map(([id, c]) => [id, c.ids.flatMap(x => lines.get(x) ?? []).sort(newest)]));
}

// Who wrote to us since then, and when last, for everyone at once. By every entry a joined customer has. Without tests and what this person may not see
// brandId: only answers to this brand. to: up to this moment. first: only those who never answered before, with their first time and not their last. With one of these it is for
// counting, so a joined customer is in it once, by the first of its entries that this person may see
export function replies(b, from, user, { brandId = null, to = Infinity, first = false } = {}) {
  if (brandId !== null || to !== Infinity || first) return repliesIn(b, from, user, { brandId, to, first });
  const closed = JSON.stringify(closedTo(b.db, user)), root = new Map(), last = new Map(), out = new Map();
  for (const c of b.db.prepare('SELECT id, joined_to FROM customers WHERE tool NOT IN (SELECT value FROM json_each(?))').all(closed)) root.set(c.id, c.joined_to ?? c.id);
  const own = b.db.prepare(`SELECT customer_id id, MAX(at) at FROM history WHERE what='reply' AND at>=?1 AND test=0 AND undone_at IS NULL AND customer_id IS NOT NULL AND tool NOT IN (SELECT value FROM json_each(?2)) GROUP BY customer_id`).all(from, closed);
  for (const x of [...own, ...oldLast(b).filter(x => x.what === 'reply' && x.at >= from)]) { const r = root.get(x.id); if (r != null && x.at > (last.get(r) ?? 0)) last.set(r, x.at); }
  for (const [id, r] of root) if (last.has(r)) out.set(id, last.get(r)); return out;
}

function repliesIn(b, from, user, { brandId, to, first }) {
  const closed = JSON.stringify(closedTo(b.db, user)), times = new Map(), out = new Map(), root = new Map(b.db.prepare('SELECT id, COALESCE(joined_to,id) root FROM customers WHERE tool NOT IN (SELECT value FROM json_each(?))').all(closed).map(c => [c.id, c.root]));
  const own = b.db.prepare(`SELECT customer_id id, at, brand_id brandId FROM history WHERE what='reply' AND test=0 AND undone_at IS NULL AND customer_id IS NOT NULL AND tool NOT IN (SELECT value FROM json_each(?))`).all(closed), old = [...new Set(oldLast(b).filter(x => x.what === 'reply' && root.has(x.id)).map(x => x.id))].flatMap(id => oldHistory(b, [id]).filter(h => h.what === 'reply').map(h => ({ ...h, id })));
  for (const x of [...own, ...old]) { const r = root.get(x.id); if (r != null && x.at < to && (brandId === null || x.brandId === brandId)) times.set(r, [...(times.get(r) ?? []), x.at]); }
  for (const [id, r] of root) { const at = times.get(r)?.reduce((a, t) => (first ? Math.min(a, t) : Math.max(a, t))); times.delete(r); if (at >= from) out.set(root.has(r) ? r : id, at); } return out;
}

// The day this history began. What is older was never counted here. user: without the lines this person may not see
export function since(b, user = null) {
  const closed = JSON.stringify(closedTo(b.db, user));
  return b.db.prepare(`SELECT MIN(h.at) at FROM history h LEFT JOIN customers c ON c.id=h.customer_id WHERE h.tool NOT IN (SELECT value FROM json_each(?1)) AND COALESCE(c.tool,'') NOT IN (SELECT value FROM json_each(?1))`).get(closed).at;
}

// How often each thing happened from one time up to another, and the money of it. Without tests and undone lines
export function count(b, { from, to, brandId = null, user }) {
  const closed = JSON.stringify(closedTo(b.db, user));
  return Object.fromEntries(b.db.prepare(`SELECT h.what, COUNT(*) n, COALESCE(SUM(h.amount_paise),0) paise FROM history h LEFT JOIN customers c ON c.id=h.customer_id
    WHERE h.at>=?1 AND h.at<?2 AND (?3 IS NULL OR h.brand_id=?3) AND h.test=0 AND h.undone_at IS NULL AND h.tool NOT IN (SELECT value FROM json_each(?4)) AND COALESCE(c.tool,'') NOT IN (SELECT value FROM json_each(?4)) GROUP BY h.what`).all(from, to, brandId, closed).map(r => [r.what, { n: r.n, paise: r.paise }]));
}
