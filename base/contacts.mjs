// Contact details from the website of a business: email, social pages, a booking page and WhatsApp. extract() reads one
// page; enrichWebsite() fills in what a find is missing, with the booking and WhatsApp
// detectors. Flags are YES | NO | UNKNOWN: never claim NO without evidence
// (no website, or fetch failed => UNKNOWN, not NO).

const BOOKING_HOSTS = ['calendly.com','cal.com','setmore.com','topmate.io','zcal.co','tidycal.com',
  'acuityscheduling.com','squareup.com/appointments','book.squareup.com','practo.com','zocdoc.com',
  'simplybook.me','appointlet.com','savvycal.com','calendar.google.com','calendar.app.google'];
const BOOKING_RE = new RegExp('https?:\\/\\/(?:www\\.)?(?:' +
  BOOKING_HOSTS.map(h => h.replace(/[.\/]/g, m => '\\' + m)).join('|') + ')[^"\'<>\\s]*', 'i');
const WHATSAPP_RE = /https?:\/\/(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)\/[^"'<>\s]+/i;

export function detectBooking(html) { const m = String(html || '').match(BOOKING_RE); return m ? m[0] : ''; }
export function detectWhatsapp(html) { const m = String(html || '').match(WHATSAPP_RE); return m ? m[0] : ''; }

const yn = (b) => (b ? 'YES' : 'NO');

// derive flags from a lead's known fields + whether the website was observed.
// observed=false => contact-derived flags stay UNKNOWN.
export function deriveFlags(lead, observed) {
  const hasSocial = (() => { try { return Object.keys(JSON.parse(lead.socials_json || '{}')).length > 0; } catch { return false; } })();
  return {
    has_phone: yn(!!lead.phone),
    has_website: yn(!!lead.website),
    has_email: observed ? yn(!!lead.email) : (lead.email ? 'YES' : 'UNKNOWN'),
    has_social: observed ? yn(hasSocial) : (hasSocial ? 'YES' : 'UNKNOWN'),
    has_booking: observed ? yn(!!lead.booking_link) : (lead.booking_link ? 'YES' : 'UNKNOWN'),
    has_whatsapp: observed ? yn(!!lead.whatsapp) : (lead.whatsapp ? 'YES' : 'UNKNOWN'),
  };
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
  let host = ''; try { host = new URL(lead.website).hostname.replace(/^www\./, ''); } catch {}
  const html = await fetchText(lead.website);
  if (!html) {
    // couldn't observe the site — leave contact flags UNKNOWN
    return { ...base, ...deriveFlags({ ...lead, ...base }, false), enrich_status: 'error' };
  }
  const r = extract(html, host);
  const merged = {
    email: base.email || (r.emails[0] || ''),
    socials_json: JSON.stringify(r.socials || {}),
    booking_link: base.booking_link || detectBooking(html),
    whatsapp: base.whatsapp || detectWhatsapp(html),
  };
  const flags = deriveFlags({ ...lead, ...merged }, true);
  const hasContact = !!(merged.email || (r.phones && r.phones.length) || Object.keys(r.socials || {}).length);
  return { ...merged, ...flags, enrich_status: hasContact ? 'ok' : 'no_contact' };
}

// ---------- reading contact details from a page ----------
const JUNK = [
  'example.com','example.org','sentry','wixpress.com','wix.com','godaddy.com',
  'squarespace.com','shopify.com','cloudflare','domain.com','yourdomain','email.com',
  'yoursite','.png','.jpg','.jpeg','.gif','.svg','.webp','.css','.js','@2x','@x',
  'sentry.io','core.js','jquery','bootstrap','@sentry','wixpress',
];
const EMAIL_RE  = /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,24}/g;
const MAILTO_RE = /mailto:([^"'?<>\s]+)/gi;
const TEL_RE    = /tel:([+\d][\d\s\-().]{6,}\d)/gi;
const SOCIAL_RES = {
  linkedin:  /https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/(?:in|company)\/[A-Za-z0-9._%\-]+/gi,
  instagram: /https?:\/\/(?:www\.)?instagram\.com\/[A-Za-z0-9._]+/gi,
  twitter:   /https?:\/\/(?:www\.)?(?:twitter|x)\.com\/[A-Za-z0-9_]+/gi,
  facebook:  /https?:\/\/(?:www\.)?facebook\.com\/[A-Za-z0-9.\-]+/gi,
  youtube:   /https?:\/\/(?:www\.)?youtube\.com\/(?:@|channel\/|c\/)[A-Za-z0-9._\-]+/gi,
  whatsapp:  /https?:\/\/(?:wa\.me|api\.whatsapp\.com)\/[^"'<>\s]+/gi,
  telegram:  /https?:\/\/t\.me\/[A-Za-z0-9_]+/gi,
};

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
  const og = html.match(/<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']{1,80})["']/i);
  if (og) company = og[1].trim();
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      let data = JSON.parse(m[1].trim());
      const arr = Array.isArray(data) ? data : (data['@graph'] || [data]);
      for (const node of arr) {
        const t = String(node['@type'] || '').toLowerCase();
        if (!node || typeof node !== 'object') continue;
        if ((t.includes('organization') || t.includes('localbusiness')) && node.name && !company) company = String(node.name).slice(0, 80);
        if (t.includes('person') && node.name && !name) name = String(node.name).slice(0, 80);
      }
    } catch { /* ignore bad json-ld */ }
  }
  return { name, company };
}
export function extract(html, domain) {
  if (!html) return { emails: [], phones: [], socials: {}, title: '', name: '', company: '' };
  const emails = new Set(), phones = new Set(), socials = {};
  let m;
  while ((m = MAILTO_RE.exec(html)) !== null) emails.add(m[1]);
  while ((m = EMAIL_RE.exec(html))  !== null) emails.add(m[0]);
  while ((m = TEL_RE.exec(html))    !== null) phones.add(m[1]);
  for (const [k, re] of Object.entries(SOCIAL_RES)) {
    const found = html.match(re);
    if (found) socials[k] = [...new Set(found)].slice(0, 3);
  }
  const t = html.match(/<title[^>]*>([^<]{0,200})<\/title>/i);
  const id = extractIdentity(html);
  return { emails: cleanEmails(emails, domain), phones: cleanPhones(phones), socials, title: t ? t[1].trim() : '', ...id };
}
