// One brand at a time: what another brand did with a business, before this one writes its first email. For Mailer's list, the approval and the
// last check before an email leaves. Somebody only Prospector knows is secret: not everyone may open it, so the reason never says so.
import { MEETICULOUS } from './brands.mjs';
import { hashOf } from './dnc.mjs';
import { sameEmail } from './text.mjs';
import { websiteOf } from './website.mjs';

export const PAUSE = 30 * 86400_000; // after the last email of the other brand
const siteOf = (address) => (address ? websiteOf(address).website ?? null : null);

// Gives (find) => null when no other brand knows them, or { at: its last email, answered, waits, secret }. answered: they wrote back, said no or
// became a client there, so only a person may start here. Everything is read once, because a list asks about thousands
export function otherBrand(O, brandId, now) {
  const all = (sql, ...a) => O.db.prepare(sql).all(...a), by = { email: new Map(), hash: new Map(), site: new Map(), root: new Map() };
  const add = (kind, key, x) => { if (key == null || key === '') return; const had = by[kind].get(key); by[kind].set(key, had ? { at: Math.max(had.at, x.at), answered: had.answered || x.answered, secret: had.secret && x.secret } : x); };
  const roots = new Map(all('SELECT id, COALESCE(joined_to,id) root FROM customers').map(r => [r.id, r.root]));
  for (const m of all(`SELECT to_email, customer_id, COALESCE(sent_at,approved_at,0) at FROM emails_out WHERE brand_id<>? AND test=0 AND tool<>'reminder' AND state IN ('sending','sent','unsure')`, brandId)) { const x = { at: m.at, answered: false, secret: false }; add('email', sameEmail(m.to_email), x); add('root', roots.get(m.customer_id), x); }
  for (const c of all(`SELECT customer_id id FROM customer_brands WHERE brand_id<>? AND (status IN ('replied','interested','client','lost') OR emails_stopped_at IS NOT NULL)`, brandId)) add('root', roots.get(c.id), { at: 0, answered: true, secret: false });
  if (brandId !== MEETICULOUS) for (const p of all(`SELECT p.website, p.email_hash, p.ended, c.email, MAX(MAX(COALESCE(e.sent_at,0),COALESCE(e.copied_at,0))) at FROM prospects p JOIN prospect_emails e ON e.prospect_id=p.id LEFT JOIN prospect_contacts c ON c.prospect_id=p.id WHERE e.copied_at IS NOT NULL OR e.sent_at IS NOT NULL GROUP BY p.id`)) {
    const x = { at: p.at, answered: p.ended === 'replied', secret: true }; add('email', sameEmail(p.email), x); add('hash', p.email_hash, x); add('site', p.website, x);
  }
  const ofFind = O.db.prepare(`SELECT customer_id id FROM customer_sources WHERE tool='leader' AND ref=?`), ofEmail = O.db.prepare(`SELECT customer_id id FROM customer_contacts WHERE kind='email' AND same=?`);
  return (l, email = l.email) => {
    const same = sameEmail(email), hit = [by.email.get(same), by.hash.size && by.hash.get(hashOf(O, same)), by.site.size && by.site.get(siteOf(l.website)), ...(by.root.size ? [...ofFind.all(l.key), ...(same ? ofEmail.all(same) : [])].map(c => by.root.get(roots.get(c.id))) : [])].filter(Boolean);
    if (!hit.length) return null; const at = Math.max(...hit.map(x => x.at)), answered = hit.some(x => x.answered);
    return { at, answered, waits: answered || now - at < PAUSE, secret: hit.every(x => x.secret) };
  };
}
// Why this first email may not go, or null. claude: nobody changed what Claude wrote
export function notNow(x, claude) {
  if (!x || (x.answered ? !claude : !x.waits)) return null;
  return x.secret ? "This business can't get a first email now." : x.answered ? 'They answered another brand. Only an email that a person wrote may go to them.' : 'Another brand wrote to them less than 30 days ago.';
}
