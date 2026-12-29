// A client's numbers with their dates: what Google and the website said on which day. Lines are added, never changed.
import { visible } from './customers.mjs';
import { knownNumbers } from './old-work.mjs';
import { note } from './undo.mjs';

const WHAT = ['rating', 'reviews', 'website'];
const put = (b, id, look) => { note(b, [id]); let n = 0; for (const what of WHAT) { const x = look?.[what]; if (x?.value == null || !Number.isFinite(x.at)) continue; b.db.prepare('INSERT INTO customer_numbers (customer_id,what,value,source,at) VALUES (?,?,?,?,?)').run(id, what, x.value, x.source ?? null, x.at); n++; } return n; };

// look: { rating: { value, source, at }, reviews, website }. Something without a value was not checked, so it is not saved
export function save(b, customerId, look) { if (!b.db.prepare('SELECT 1 FROM customers WHERE id=?').get(customerId)) return { error: "Can't find that customer." }; return { ok: true, saved: put(b, customerId, look) }; }
export function of(b, customerId, user) {
  const ids = visible(b, customerId, user).map(c => c.id);
  return b.db.prepare('SELECT id, what, value, source, at FROM customer_numbers WHERE customer_id IN (SELECT value FROM json_each(?)) ORDER BY at, id').all(JSON.stringify(ids)).map(r => ({ ...r }));
}
// What is known on the day someone becomes a client, with the days it was looked at. Only once
export function first(b, id, ids) {
  if (b.db.prepare('SELECT 1 FROM customer_numbers WHERE customer_id IN (SELECT value FROM json_each(?))').get(JSON.stringify(ids))) return;
  put(b, id, knownNumbers(b, ids));
}
