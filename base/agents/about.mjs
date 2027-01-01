// Who a line of the agents is about, and who may do something with it. Used by the files beside this one.
import { closedTo } from '../access.mjs';
import { bySource } from '../customers.mjs';
import { findCheck } from '../dnc.mjs';
import { ask } from '../together.mjs';

export const BLOCKED = { error: 'This customer is on the never contact list.' };
// The customer and Leader's key, each found from the other, so the line goes with whichever is deleted
export function about(b, { customerId = null, leadKey = null } = {}) {
  const key = leadKey ?? (customerId ? ask(b, `SELECT ref FROM customer_sources WHERE tool='leader' AND customer_id=? ORDER BY rowid LIMIT 1`).get(customerId)?.ref : null) ?? null;
  return { customerId: customerId ?? (key ? bySource(b, 'leader', key) : null), leadKey: key && ask(b, 'SELECT 1 FROM gmaps_leads WHERE key=?').get(key) ? key : null };
}
// For a list: nobody who is blocked now, also when the find became a customer after the line was written
export const MAY_REACH = (t) => `NOT EXISTS (SELECT 1 FROM customers WHERE never_at IS NOT NULL AND id IN (${t}.customer_id, (SELECT customer_id FROM customer_sources WHERE tool='leader' AND ref=${t}.lead_key)))`;
// A find that is no customer yet is marked nowhere, so its numbers, addresses and website are looked up, as Leader and Mailer do.
// For many lines the list is read one time. row: { customer_id, lead_key }
export function findFree(b) {
  const no = findCheck(b), get = ask(b, 'SELECT email, phone, whatsapp, website FROM gmaps_leads WHERE key=?');
  return (row) => { const find = row.customer_id == null && row.lead_key ? get.get(row.lead_key) : null; return !find || !no(find); };
}
export const isBlocked = (b, { customerId, leadKey }) => !findFree(b)({ customer_id: customerId, lead_key: leadKey }) || !ask(b, `SELECT ${MAY_REACH('t')} ok FROM (SELECT ? customer_id, ? lead_key) t`).get(customerId, leadKey).ok;

// null, or why not. Asked of the database, so someone who was switched off a moment ago is refused.
// Whether a tool is for the owner only isn't known here: the address that calls this asks mayOpen
const roleOf = (b, user) => ask(b, 'SELECT role FROM users WHERE id=? AND active=1').get(user?.id ?? 0)?.role;
export const noPerson = (b, user, tool) => (!roleOf(b, user) || closedTo(b.db, user).includes(tool) ? { error: "You can't do this." } : null);
export const notOwner = (b, user) => (roleOf(b, user) === 'owner' ? null : { error: 'Only the owner can do this.' });

// Words of a person or of Claude, with their lines
export const words = (v) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/\0/g, '').trim() : ''), long = (s) => [...s].length;
