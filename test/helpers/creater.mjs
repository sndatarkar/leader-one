// Two invented websites, and an office where Creater looks after both. Nothing here reaches the internet.
import { saveAbout, sayRight, switchBrand } from '../../tools/creater/brands.mjs';
import { makeOffice } from './base.mjs';

// A stand-in for openPage of base/site.mjs, with the same answer: { url, r }, or null. pages: { 'https://one.example/': page }, and a test may change them later. A page is
//   a string: 200, text/html     { code, type, body, url }: url is where a redirect ended     an Error: it is thrown     null: what openPage says to a private address
// An address nobody listed answers 404. asked: every address that was asked, in order
export function site(pages = {}) {
  const asked = [];
  return { pages, asked, async open(start) {
    let url; try { url = new URL(start); } catch { return null; } if (!/^https?:$/.test(url.protocol)) return null;
    asked.push(url.href); const page = Object.hasOwn(pages, url.href) ? pages[url.href] : { code: 404 }; if (page instanceof Error) throw page; if (page === null) return null;
    const { code = 200, type = 'text/html', body = '', url: end = url } = typeof page === 'string' ? { body: page } : page;
    return { url: new URL(end), r: new Response([204, 205, 304].includes(code) ? null : body, { status: code, headers: { 'content-type': type } }) };
  } };
}

// What the page "About the brand" holds, in the form of about() and saveAbout()
export const ABOUT = (name) => ({ website: `https://${name}.example`, only: [], leave: ['/app'], about: { who: `Sample customers of ${name}`, sells: `Sample service of ${name}`, truths: `Sample fact of ${name}`, voice: 'Short and plain', competitors: '', aims: 'More bookings', rules: '',
  phones: [name === 'one' ? '+91 90000 12345' : '+91 90000 54321'], emails: [`hello@${name}.example`] } });

// makeOffice() with both brands right and on since Tuesday noon, and the clock on Wednesday 6 January 2027, 10:00 in India: the shift of brand 2 begins
export function studio(pages = {}) {
  const w = makeOffice(), { open, asked } = site(pages), at = (s) => (w.clock.t = Date.parse(`${s}+05:30`)), plain = (r) => r && { ...r }; w.b.outside.web = { openPage: open };
  const run = (sql, ...a) => w.db.prepare(sql).run(...a), one = (sql, ...a) => plain(w.db.prepare(sql).get(...a)), all = (sql, ...a) => w.db.prepare(sql).all(...a).map(plain);
  at('2027-01-05T12:00');
  for (const [id, name] of [[1, 'one'], [2, 'two']]) for (const r of [saveAbout(w.b, id, ABOUT(name), w.owner), sayRight(w.b, id, w.owner), switchBrand(w.b, id, true, w.owner)]) if (!r.ok) throw new Error(r.error);
  at('2027-01-06T10:00'); return { ...w, pages, open, asked, at, run, one, all };
}
