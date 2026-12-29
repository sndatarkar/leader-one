// The brands. The sender, voice, facts and rules still live in the settings of the older tools, and are read from there
// until those tools move. So nothing has to be changed in two places.
import { settings as poster } from '../tools/poster/db.mjs';
import { settings as prospector } from '../prospects/db.mjs';

export const RAJMUDRA = 1, MEETICULOUS = 2; // the brands of Mailer's and Prospector's old mailboxes

function live(b, id) {
  if (id === RAJMUDRA) { const { senderName = '', legalName = '', address = '', signature = '' } = b.getSetting('identity', {}); return { sender: { name: senderName, business: legalName, address, signature }, services: b.getSetting('services', ''), voice: b.getSetting('voice', ''), facts: b.getSetting('proof', ''), booking: b.getSetting('booking', ''), rules: '' }; }
  if (id === MEETICULOUS) { const p = prospector(b), post = poster(b); return { sender: { name: p.senderName, business: p.business, address: p.address, signature: p.signature }, voice: '', facts: post.facts, rules: post.brandRules }; }
  return {};
}
const read = (b, r) => ({ id: r.id, name: r.name, ...JSON.parse(r.profile_json), ...live(b, r.id) });
export function get(b, id) { const r = b.db.prepare('SELECT * FROM brands WHERE id=?').get(Number(id) || 0); return r ? read(b, r) : null; }
const LANGUAGES = ['en', 'hi', 'mr'];
// The name, the city and the languages. The rest is changed in the older tools until they move
export function change(b, id, { name, city, languages } = {}, user) {
  if (user?.role !== 'owner') return { error: 'Only the owner can change this.' };
  const r = b.db.prepare('SELECT * FROM brands WHERE id=?').get(Number(id) || 0), line = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max); if (!r) return { error: "Can't find that brand." };
  if ([name, city].some(v => v != null && typeof v !== 'string')) return { error: 'Write the name and the city as words.' };
  if (!line(name, 80)) return { error: 'Write the name customers know.' };
  if (!Array.isArray(languages) || !languages.length || languages.some(l => !LANGUAGES.includes(l))) return { error: 'Choose at least one language.' };
  b.db.prepare('UPDATE brands SET name=?, profile_json=? WHERE id=?').run(line(name, 80), JSON.stringify({ ...JSON.parse(r.profile_json), city: line(city, 80), languages: LANGUAGES.filter(l => languages.includes(l)) }), r.id);
  b.log({ userId: user.id, action: 'brand changed', detail: { brand: r.id } }); return { ok: true, said: 'Saved' };
}
export const all = (b) => b.db.prepare('SELECT * FROM brands ORDER BY id').all().map(r => read(b, r));
