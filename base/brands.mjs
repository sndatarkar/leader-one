// The brands. The sender, voice, facts and rules still live in the settings of the older tools, and are read from there
// until those tools move. So nothing has to be changed in two places.
import { settings as poster } from '../poster/db.mjs';
import { settings as prospector } from '../prospects/db.mjs';

export const RAJMUDRA = 1, MEETICULOUS = 2; // the brands of Mailer's and Prospector's old mailboxes

function live(b, id) {
  if (id === RAJMUDRA) { const { senderName = '', legalName = '', address = '', signature = '' } = b.getSetting('identity', {}); return { sender: { name: senderName, business: legalName, address, signature }, services: b.getSetting('services', ''), voice: b.getSetting('voice', ''), facts: b.getSetting('proof', ''), booking: b.getSetting('booking', ''), rules: '' }; }
  if (id === MEETICULOUS) { const p = prospector(b), post = poster(b); return { sender: { name: p.senderName, business: p.business, address: p.address, signature: p.signature }, voice: '', facts: post.facts, rules: post.brandRules }; }
  return {};
}
const read = (b, r) => ({ id: r.id, name: r.name, ...JSON.parse(r.profile_json), ...live(b, r.id) });
export function get(b, id) { const r = b.db.prepare('SELECT * FROM brands WHERE id=?').get(Number(id) || 0); return r ? read(b, r) : null; }
export const all = (b) => b.db.prepare('SELECT * FROM brands ORDER BY id').all().map(r => read(b, r));
