// The base on an empty database, with an owner, a team member, and one more who may open Prospector.
import { giveAccess } from '../../base/access.mjs';
import { makeBase } from '../../base/base.mjs';
import { change } from '../../base/prospector-tables.mjs';
import { importRows } from '../../tools/prospector/import.mjs';
import { decide } from '../../tools/prospector/review.mjs';
import { makeWorld, seedLead } from './outreach.mjs';

export const RAJ = 1, MEET = 2;
export function makeOffice() {
  const w = makeWorld(), b = makeBase(w.O, w.clock.now); let n = 0;
  const person = (id, role) => { w.db.prepare(`INSERT INTO users (id,username,name,pass_hash,role) VALUES (?,?,?,'x',?)`).run(id, 'user' + id, 'Sample ' + id, role); return { id, role, active: 1, name: 'Sample ' + id }; };
  const owner = person(1, 'owner'), gita = person(2, 'gtm_engineer'), ravi = person(3, 'gtm_engineer'); for (const u of [owner, ravi]) giveAccess(w.db, u.id, 'prospector', true); // gita may not open it
  change(w.O, { senderName: 'Olive' });
  const lead = (d = {}) => { n++; return seedLead(w, { phone: `90000 ${10000 + n}`, email: `hello@demo${n}.example`, website: '', ...d }); };
  // someone in Prospector who fits, with a saved address unless email is null
  const prospect = (site, { email = `me@${site}`, first_name = 'Asha' } = {}) => {
    importRows(w.O, [{ domain: site }], owner); const id = w.db.prepare('SELECT id FROM prospects WHERE website=?').get(site).id; decide(w.O, id, { decision: 'fits', group: 'A' }, owner, w.clock.t);
    if (email) w.db.prepare('INSERT INTO prospect_contacts (prospect_id,email,source_url,found_at,confirmed_by,first_name,service,price,payment_step) VALUES (?,?,?,?,1,?,?,?,?)').run(id, email, `https://${site}/`, w.clock.t, first_name, 'coaching', '₹1,500', 'they send a screenshot'); return id;
  };
  const message = (key, d = {}) => Number(w.db.prepare(`INSERT INTO messages (lead_key,kind,to_email,subject,body,status,test,sent_at,approved_by) VALUES (?,?,(SELECT email FROM gmaps_leads WHERE key=?),'Hi','Hello',?,?,?,?)`).run(key, d.kind ?? 'first', key, d.status ?? 'sent', d.test ?? 0, d.sent_at ?? (['sent', 'unsure'].includes(d.status ?? 'sent') ? w.clock.t : null), d.status === 'draft' ? null : 1).lastInsertRowid);
  const of = (tool, ref) => w.db.prepare('SELECT customer_id id FROM customer_sources WHERE tool=? AND ref=?').get(tool, String(ref))?.id ?? null, column = (key) => w.db.prepare('SELECT outreach_status s FROM gmaps_leads WHERE key=?').get(key).s;
  const count = (table, where = '1=1') => w.db.prepare(`SELECT COUNT(*) n FROM ${table} WHERE ${where}`).get().n, add = (d = {}) => b.customers.add({ name: 'Sample Shop', tool: 'caller', user: owner, brandId: RAJ, ...d });
  return { ...w, b, owner, gita, ravi, lead, prospect, message, of, column, count, add };
}
