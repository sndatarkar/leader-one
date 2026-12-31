// One brand at a time: what another brand did with a business, before this one writes its first email. For Mailer's list, the approval and the
// last check before an email leaves. Somebody only Prospector knows is secret: not everyone may open it, so the reason never says so.
import { MEETICULOUS } from './brands.mjs';
import { hashOf } from './dnc.mjs';
import { sameEmail } from './text.mjs';
import { websiteOf } from './website.mjs';

export const PAUSE = 30 * 86400_000; // after the last email of the other brand
const siteOf = (address) => (address ? websiteOf(address).website ?? null : null);

// Gives (find) => null when no other brand knows them, or { at: its last email, answered, waits, why }. why: what everyone may hear, 'answered',
// 'wrote' or null. An email that waits to leave counts as sent now, so of two approved at the same moment the other brand goes first. answered: they wrote back, said no or
// became a client there, so only a person may start here. Everything is read once, because a list asks about thousands
export function otherBrand(O, brandId, now) {
  const all = (sql, ...a) => O.db.prepare(sql).all(...a), by = { email: new Map(), hash: new Map(), site: new Map(), root: new Map() };
  const add = (kind, key, x) => { if (key == null || key === '') return; by[kind].set(key, [...(by[kind].get(key) ?? []), x]); };
  const people = all('SELECT id, COALESCE(joined_to,id) root, tool FROM customers'), roots = new Map(people.map(r => [r.id, r.root])), private_ = new Set(people.filter(r => r.tool === 'prospector').map(r => r.id)); // Prospector's own entry
  for (const m of all(`SELECT to_email, customer_id, CASE state WHEN 'waiting' THEN ?2 ELSE COALESCE(sent_at,approved_at,0) END at FROM emails_out WHERE brand_id<>?1 AND test=0 AND tool<>'reminder' AND state IN ('waiting','sending','sent','unsure')`, brandId, now)) { const x = { at: m.at, answered: false, secret: private_.has(m.customer_id) }; add('email', sameEmail(m.to_email), x); add('root', roots.get(m.customer_id), x); }
  for (const c of all(`SELECT customer_id id FROM customer_brands WHERE brand_id<>? AND (status IN ('replied','interested','client','lost') OR emails_stopped_at IS NOT NULL)`, brandId)) add('root', roots.get(c.id), { at: 0, answered: true, secret: private_.has(c.id) });
  if (brandId !== MEETICULOUS) for (const p of all(`SELECT p.website, p.email_hash, p.ended, c.email, MAX(MAX(COALESCE(e.sent_at,0),COALESCE(e.copied_at,0)), CASE WHEN EXISTS (SELECT 1 FROM prospect_outbox o WHERE o.prospect_id=p.id AND o.test=0 AND o.state IN ('queued','sending')) THEN ? ELSE 0 END) at FROM prospects p LEFT JOIN prospect_emails e ON e.prospect_id=p.id LEFT JOIN prospect_contacts c ON c.prospect_id=p.id GROUP BY p.id HAVING at>0`, now)) {
    const x = { at: p.at, answered: p.ended === 'replied', secret: true }; add('email', sameEmail(p.email), x); add('hash', p.email_hash, x); add('site', p.website, x);
  }
  const ofFind = O.db.prepare(`SELECT customer_id id FROM customer_sources WHERE tool='leader' AND ref=?`), ofEmail = O.db.prepare(`SELECT customer_id id FROM customer_contacts WHERE kind='email' AND same=?`);
  return (l, email = l.email) => {
    const same = sameEmail(email), hit = [by.email.get(same), by.hash.size && by.hash.get(hashOf(O, same)), by.site.size && by.site.get(siteOf(l.website)), ...(by.root.size ? [...ofFind.all(l.key), ...(same ? ofEmail.all(same) : [])].map(c => by.root.get(roots.get(c.id))) : [])].flat().filter(Boolean), open = hit.filter(x => !x.secret);
    if (!hit.length) return null; const at = Math.max(...hit.map(x => x.at)), answered = hit.some(x => x.answered);
    return { at, answered, waits: answered || now - at < PAUSE, why: open.some(x => x.answered) ? 'answered' : open.some(x => now - x.at < PAUSE) ? 'wrote' : null };
  };
}
// Why this first email may not go, or null. claude: nobody changed what Claude wrote
export function notNow(x, claude) {
  if (!x || (x.answered ? !claude : !x.waits)) return null;
  return { answered: 'They answered another brand. Only an email that a person wrote may go to them.', wrote: 'Another brand wrote to them less than 30 days ago.' }[x.why] ?? "This business can't get a first email now.";
}
