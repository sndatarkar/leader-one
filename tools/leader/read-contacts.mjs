// When Leader reads the website of a find for contact details, and what it saves of that.
import { enrichWebsite } from '../../base/contacts.mjs';

const AGAIN = 30 * 86400_000;
export const readsAgain = (l, now) => l.enrich_status === 'pending' || !l.contacts_at || now - l.contacts_at >= AGAIN;

// l: the find as it is saved now. found: an email or a WhatsApp link nobody knew
export async function readWebsite(q, l, deps) {
  const patch = await enrichWebsite(l, deps), is = q.getLead.get(l.key), read = ['ok', 'no_contact'];
  if (!is || (is.website || '') !== (l.website || '')) return { found: false }; // it got another website meanwhile, which is read next time
  if (patch.enrich_status === 'error' && read.includes(l.enrich_status)) return { found: false }; // down today. What it said before stays
  for (const k of ['email', 'whatsapp']) if (is[k]) { patch[k] = is[k]; patch[`has_${k}`] = 'YES'; } // saved meanwhile, such as by a person
  q.updateEnrich.run({ key: l.key, ...patch });
  if (l.website && read.includes(patch.enrich_status)) q.contactsRead.run({ key: l.key, at: q.now() });
  return { found: !!((patch.email && !l.email) || (patch.whatsapp && !l.whatsapp)) };
}
