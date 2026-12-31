// Contact details from the website of a business: email, social pages, a booking page and WhatsApp. extract() reads one
// page; enrichWebsite() fills in what a find is missing, with the booking and WhatsApp
// detectors. Flags are YES | NO | UNKNOWN: never claim NO without evidence
// (no website, or fetch failed => UNKNOWN, not NO).

import { jsonLdThings } from './site.mjs';
import { classifyWeb } from './web-kind.mjs';

const BOOKING_HOSTS = ['calendly.com','cal.com','setmore.com','topmate.io','zcal.co','tidycal.com',
  'acuityscheduling.com','squareup.com/appointments','book.squareup.com','practo.com','zocdoc.com',
  'simplybook.me','appointlet.com','savvycal.com','calendar.google.com','calendar.app.google'];
const BOOKING_RE = new RegExp('https?:\\/\\/(?:www\\.)?(?:' +
  BOOKING_HOSTS.map(h => h.replace(/[.\/]/g, m => '\\' + m)).join('|') + ')[^"\'<>\\s]*', 'i');
const WHATSAPP_RE = /https?:\/\/(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)\/[^"'<>\s]+/i;

export function detectBooking(html) { const m = String(html || '').match(BOOKING_RE); return m ? m[0] : ''; }
export function detectWhatsapp(html) { const m = String(html || '').match(WHATSAPP_RE); return m ? m[0] : ''; }

const parsed = (json) => { try { return JSON.parse(json || '{}'); } catch { return {}; } };
const yn = (b) => (b ? 'YES' : 'NO');

// derive flags from a lead's known fields + whether the website was observed.
// observed=false => contact-derived flags stay UNKNOWN.
export function deriveFlags(lead, observed) {
  const hasSocial = Object.keys(parsed(lead.socials_json) ?? {}).length > 0;
  return {
    has_phone: yn(!!lead.phone),
    has_website: yn(!!lead.website),
    has_email: observed ? yn(!!lead.email) : (lead.email ? 'YES' : 'UNKNOWN'),
    has_social: observed ? yn(hasSocial) : (hasSocial ? 'YES' : 'UNKNOWN'),
    has_booking: observed ? yn(!!lead.booking_link) : (lead.booking_link ? 'YES' : 'UNKNOWN'),
    has_whatsapp: observed ? yn(!!lead.whatsapp) : (lead.whatsapp ? 'YES' : 'UNKNOWN'),
  };
}

// The contact and about pages a page links to, on the same website. At most 2, contact first
const A_RE = /<a\s[^<>]{0,500}?\bhref\s{0,5}=\s{0,5}["']([^"'<>]{1,300})["']/gi, FILE_RE = /\.(pdf|jpe?g|png|gif|webp|svg|docx?|zip)$/i;
export function contactPages(html, url) {
  let home; try { home = new URL(url); } catch { return []; }
  const bare = (u) => u.hostname.replace(/^www\./, ''), found = [new Set(), new Set()];
  for (const [, href] of html.matchAll(A_RE)) {
    let u; try { u = new URL(href.replaceAll('&amp;', '&'), home); } catch { continue; }
    u.hash = ''; if (!/^https?:$/.test(u.protocol) || bare(u) !== bare(home) || u.href === home.href || FILE_RE.test(u.pathname)) continue;
    if (/contact|reach-?us|enquir/i.test(u.pathname)) found[0].add(u.href); else if (/about/i.test(u.pathname)) found[1].add(u.href);
  }
  return [...found[0], ...found[1]].slice(0, 2);
}

// enrich one lead in place. deps = { fetchText, extract } are given.
// Returns the enrichment patch (email, socials_json, booking_link, whatsapp, flags, enrich_status).
export async function enrichWebsite(lead, deps) {
  const { fetchText, extract } = deps;
  const base = {
    email: lead.email || '', socials_json: lead.socials_json || '{}',
    booking_link: lead.booking_link || '', whatsapp: lead.whatsapp || '',
  };
  if (!lead.website) {
    return { ...base, ...deriveFlags({ ...lead, ...base }, false), enrich_status: 'skipped' };
  }
  // Their website is a page on a network: that is their account. What the network shows strangers says nothing about them
  const account = socialOf(lead.website);
  if (account) {
    const socials_json = JSON.stringify({ ...cleanSocials(parsed(base.socials_json)), [account.name]: [account.url] });
    return { ...base, socials_json, ...deriveFlags({ ...lead, ...base, socials_json }, false), enrich_status: 'ok' };
  }
  let host = ''; try { host = new URL(lead.website).hostname.replace(/^www\./, ''); } catch {}
  const html = await fetchText(lead.website);
  if (!html) {
    // couldn't observe the site — leave contact flags UNKNOWN
    return { ...base, ...deriveFlags({ ...lead, ...base }, false), enrich_status: 'error' };
  }
  const r = extract(html, host);
  const merged = {
    email: base.email || (r.emails[0] || ''),
    booking_link: base.booking_link || detectBooking(html),
    whatsapp: base.whatsapp || detectWhatsapp(html),
  };
  const { kind, group } = classifyWeb(lead.website), pages = kind === 'own' ? contactPages(html, lead.website) : [];
  let socials = r.socials || {}, phones = r.phones?.length, unread = pages.length;
  // Many homepages have no email, but their contact page does. It only fills what the homepage didn't give
  for (const page of merged.email ? [] : pages) {
    const more = await fetchText(page); if (!more) continue; unread--;
    const x = extract(more, host); merged.email = x.emails[0] || ''; merged.booking_link ||= detectBooking(more); merged.whatsapp ||= detectWhatsapp(more);
    socials = { ...x.socials, ...socials }; phones ||= x.phones?.length; if (merged.email) break;
  }
  if (unread) socials = { ...cleanSocials(parsed(base.socials_json)), ...socials }; // what we know may stand on a page that wasn't read now
  if (group === 'directory') socials = {}; // those are the accounts of the directory
  merged.socials_json = JSON.stringify(socials);
  const flags = deriveFlags({ ...lead, ...merged }, true);
  if (['directory', 'social'].includes(group) && flags.has_social === 'NO') flags.has_social = 'UNKNOWN'; // we saw no website of theirs
  const hasContact = !!(merged.email || phones || Object.keys(socials).length);
  return { ...merged, ...flags, enrich_status: hasContact ? 'ok' : 'no_contact' };
}

// ---------- reading contact details from a page ----------
const JUNK = [
  'example.com','example.org','sentry','wixpress.com','wix.com','godaddy.com',
  'squarespace.com','shopify.com','cloudflare','domain.com','yourdomain','email.com',
  'yoursite','.png','.jpg','.jpeg','.gif','.svg','.webp','.css','.js','@2x','@x',
  'sentry.io','core.js','jquery','bootstrap','@sentry','wixpress',
];
const EMAIL_RE  = /(?<![a-zA-Z0-9._%+\-])[a-zA-Z0-9._%+\-]{1,64}@[a-zA-Z0-9.\-]{1,255}\.[a-zA-Z]{2,24}/g; // the limits keep a crafted page from freezing the app
const MAILTO_RE = /mailto:([^"'?<>\s]+)/gi;
const TEL_RE    = /tel:([+\d][\d\s\-().]{6,40}\d)/gi;
const WHATSAPP_ALL_RE = /https?:\/\/(?:wa\.me|api\.whatsapp\.com)\/[^"'<>\s]+/gi;

// ---------- social accounts ----------
const SOCIAL_RE = /(?:https?:)?\/\/(?:[a-z0-9-]{1,20}\.)?(?:(?:linkedin|instagram|twitter|x|facebook|fb|youtube)\.com|t\.me)\/[^"'<>\s\\]{1,300}/gi;
const list = (s) => new Set(s.trim().split(/\s+/)), one = (no, ok = /^[\w.%-]+$/) => (p) => (ok.test(p[0] ?? '') && !no.has(p[0].toLowerCase()) ? p[0] : null);
const after = (first, n = 2) => (p) => (first.has(p[0]?.toLowerCase()) && p.length >= n ? p.slice(0, n).join('/') : null);
const BUILDERS = list('wix wixcom wordpress wordpressdotcom wordpresscom squarespace godaddy shopify'); // their own accounts stand in the pages people make with them
// For each network its name, its address, and the part of a path that is an account. Share buttons, posts and tracking codes are not
const facebookName = one(list('tr sharer share dialog plugins login home help policies privacy groups events watch hashtag photo photos story permalink reel media marketplace gaming business l people pages p pg about legal settings ads reg recover docs latest'), /^(?!.*\.php$|\d{4}$|v\d+\.\d+$)[\w.%-]+$/i);
const instagramName = one(list('p reel reels tv explore accounts stories share developer about legal'), /^[\w.]+$/);
const NETWORKS = {
  'linkedin.com': ['linkedin', 'linkedin.com', after(list('in company school'))],
  'instagram.com': ['instagram', 'instagram.com', (p) => instagramName(p[0]?.toLowerCase() === '_u' ? p.slice(1) : p)],
  'x.com': ['twitter', 'x.com', one(list('intent share home hashtag search i login signup tos privacy explore settings compose en'), /^\w+$/)],
  'facebook.com': ['facebook', 'facebook.com', (p, q) => { const id = q.get('id');
    if (p[0]?.toLowerCase() === 'profile.php') return /^\d+$/.test(id ?? '') ? `profile.php?id=${id}` : null;
    return after(list('people pages'), p[1]?.toLowerCase() === 'category' ? 4 : 3)(p) ?? after(list('p'))(p) ?? facebookName(p[0]?.toLowerCase() === 'pg' ? p.slice(1) : p); }],
  'youtube.com': ['youtube', 'youtube.com', (p) => (/^@[\w.%-]+$/.test(p[0] ?? '') ? p[0] : after(list('channel c user'))(p))],
  't.me': ['telegram', 't.me', one(list('share joinchat addstickers s c iv proxy'), /^\w+$/)],
};
NETWORKS['twitter.com'] = NETWORKS['x.com']; NETWORKS['fb.com'] = NETWORKS['facebook.com'];
const SAME_HOST = /^((www|m|mobile|web|mbasic|touch|[a-z]{2}(-[a-z]{2})?)\.)?$/; // help., developers. and pic. are not where accounts live
// The account a link belongs to: { name, url }, or null when it is not one
export function socialOf(link) {
  let u; try { u = new URL(String(link ?? '').replaceAll('&amp;', '&').replace(/^\/\//, 'https://')); } catch { return null; }
  const host = u.hostname, short = host.split('.').slice(-2).join('.'); if (!/^https?:$/.test(u.protocol) || !Object.hasOwn(NETWORKS, short) || !SAME_HOST.test(host.slice(0, -short.length))) return null;
  const [name, home, pick] = NETWORKS[short], path = pick(u.pathname.split('/').filter(Boolean), u.searchParams);
  return path && !BUILDERS.has(path.replace('@', '').toLowerCase()) ? { name, url: `https://${home}/${path}` } : null;
}
// Links to { network: [address] }, at most 3 of each
function accounts(links) {
  const out = {}; for (const { name, url } of links.map(socialOf).filter(Boolean)) { const had = out[name] ??= []; if (had.length < 3 && !had.some(x => x.toLowerCase() === url.toLowerCase())) had.push(url); }
  return out;
}
// The accounts of a find: [{ name, url }], and whether it has any. Only share buttons were saved: then nobody looked for real
// accounts yet. WhatsApp has its own button
export function socialsOf(l) {
  const { group } = classifyWeb(l.website); if (group === 'directory') return { socials: [], hasSocial: 'UNKNOWN' }; // what was saved belongs to the directory
  const saved = parsed(l.socials_json) ?? {}, { whatsapp, ...clean } = cleanSocials({ ...saved, website: [l.website] }), socials = Object.entries(clean).flatMap(([name, urls]) => urls.map(url => ({ name, url })));
  const names = Object.keys(saved), read = l.has_social === 'NO' || (l.has_social === 'YES' && names.length && names.every(n => n === 'whatsapp'));
  return { socials, hasSocial: socials.length ? 'YES' : read && group !== 'social' ? 'NO' : 'UNKNOWN' };
}
// What was saved for a find, without what is not an account. Before 2027 share buttons were saved too
export function cleanSocials(saved) {
  const links = (v) => (Array.isArray(v) ? v.filter(x => typeof x === 'string') : []), { whatsapp, ...rest } = saved && typeof saved === 'object' ? saved : {}, chats = links(whatsapp);
  return { ...accounts(Object.values(rest).flatMap(links)), ...(chats.length && { whatsapp: chats }) };
}

function cleanEmails(set, domain) {
  let list = [...set]
    .map(e => e.toLowerCase().replace(/^mailto:/, '').trim())
    .filter(e => e.includes('@') && e.length < 100)
    .filter(e => !JUNK.some(j => e.includes(j)))
    .filter(e => /\.[a-z]{2,}$/.test(e));
  list = [...new Set(list)];
  list.sort((a, b) => (b.endsWith('@' + domain) ? 1 : 0) - (a.endsWith('@' + domain) ? 1 : 0));
  return list;
}
function cleanPhones(set) {
  return [...new Set([...set].map(p => p.replace(/[^\d+]/g, '')))]
    .filter(p => { const d = p.replace(/\D/g, ''); return d.length >= 8 && d.length <= 15; });
}
// best-effort name + company from JSON-LD, og:site_name, title
function extractIdentity(html) {
  let name = '', company = '';
  const og = html.match(/<meta[^<>]{1,500}property=["']og:site_name["'][^<>]{1,500}content=["']([^"']{1,80})["']/i);
  if (og) company = og[1].trim();
  for (const x of jsonLdThings(html)) {
    if (/organization|localbusiness/.test(x.type) && !company) company = x.name.slice(0, 80);
    if (x.type.includes('person') && !name) name = x.name.slice(0, 80);
  }
  return { name, company };
}
const EXAMPLE_RE = /\bplaceholder\s{0,5}=\s{0,5}(?:"[^"]{0,300}"|'[^']{0,300}')/gi; // the example in an empty box of a form
export function extract(html, domain) {
  if (!html) return { emails: [], phones: [], socials: {}, title: '', name: '', company: '' };
  html = html.replace(EXAMPLE_RE, '');
  const emails = new Set(), phones = new Set();
  let m;
  while ((m = MAILTO_RE.exec(html)) !== null) emails.add(m[1]);
  while ((m = EMAIL_RE.exec(html))  !== null) emails.add(m[0]);
  while ((m = TEL_RE.exec(html))    !== null) phones.add(m[1]);
  const chats = [...new Set(html.match(WHATSAPP_ALL_RE))].slice(0, 3), socials = { ...accounts(html.match(SOCIAL_RE) ?? []), ...(chats.length && { whatsapp: chats }) };
  const t = html.match(/<title[^<>]{0,300}>([^<]{0,200})<\/title>/i);
  const id = extractIdentity(html);
  return { emails: cleanEmails(emails, domain), phones: cleanPhones(phones), socials, title: t ? t[1].trim() : '', ...id };
}
