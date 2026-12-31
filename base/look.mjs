// Looks up one customer on Google, or opens their website, now. What could not be looked at is { error }, never a guess.
// The answer of google() and of website() can go to numbers.save() as it is.
import { auditHtml } from './audit.mjs';
import { extract } from './contacts.mjs';
import { group, side } from './customers.mjs';
import { fetchStatus, fetchText } from './fetch.mjs';
import { dockerReady, runCell } from './google.mjs';
import { online, openSite, readHtml } from './site.mjs';
import { ask } from './together.mjs';
import { samePhone } from './text.mjs';
import { websiteOf } from './website.mjs';

// The way to the internet and to Google. A test gives stand-ins through outside
export const webOf = (b) => ({ fetchText, fetchStatus, extract, readHtml, openSite, online, ...b.outside.web });
export const googleOf = (b) => ({ ready: dockerReady, runCell, ...b.outside.google });

const no = (why) => ({ error: `Not checked: ${why}` });
// Only the entries that are as open as this one: what Prospector knows about a joined entry stays in Prospector
const customer = (b, id) => { const same = ask(b, 'SELECT 1 FROM customers WHERE id=?').get(Number(id) || 0) ? side(b, Number(id)) : [], rows = same.length ? group(b, id).filter(c => same.includes(c.id)) : []; return rows.length ? { ...rows[0], ids: rows.map(c => c.id), website: rows.map(c => c.website).find(Boolean), placeKey: rows.map(c => c.place_key).find(Boolean) } : null; };

export async function google(b, customerId) {
  const c = customer(b, customerId); if (!c) return { error: "Can't find that customer." };
  const { ready, runCell: search } = googleOf(b); if (!await ready()) return no("Docker isn't open.");
  let found; try { found = await b.busy('search', () => search({ query: c.name, area: c.area ?? '', now: b.now() }, { city: c.city ?? '', cap: 10 })); }
  catch (e) { console.error('Google:', e.message); return no("Google didn't answer."); }
  const phones = new Set(ask(b, `SELECT same FROM customer_contacts WHERE kind<>'email' AND customer_id IN (SELECT value FROM json_each(?))`).all(JSON.stringify(c.ids)).map(r => r.same)), site = websiteOf(c.website).website; // never a page on Facebook or a directory: many businesses share those
  // The same place, or the same phone or website. A name alone is a guess
  const hit = found.find(x => c.placeKey && [x.key, x.place_id, x.cid, x.maps_url].includes(c.placeKey)) ?? found.find(x => (x.phone && phones.has(samePhone(x.phone))) || (site && websiteOf(x.website).website === site));
  if (!hit) return no("Google doesn't show them for this name and area.");
  if (!hit.rating) return no('Google shows no rating.');
  const at = b.now(); return { rating: { value: hit.rating, source: 'Google', at }, reviews: { value: hit.review_count, source: 'Google', at } };
}

export async function website(b, customerId) {
  const c = customer(b, customerId); if (!c) return { error: "Can't find that customer." }; if (!c.website) return no('no website is known.');
  let url; try { url = new URL(/^https?:/i.test(c.website) ? c.website : `https://${c.website}`); } catch { return no("this website address can't be used."); }
  const from = b.now(), page = await webOf(b).readHtml(url); if (!page) return no("the website didn't answer.");
  const at = b.now(), seconds = Math.round((at - from) / 100) / 10, phone = !auditHtml(page.html, page.url.href).web.not_mobile, safe = page.url.protocol === 'https:';
  return { opens: true, safe, phone, seconds, website: { value: `Opens in ${seconds} seconds, ${safe ? 'safe address' : 'address not safe'}, ${phone ? 'works' : "doesn't work well"} on a phone`, source: c.website, at } };
}
