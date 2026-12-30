// Reads a business's website as plain text, with contact details taken out.
import { hidePeople, htmlToText, smaller } from './text.mjs';
import dns from 'node:dns/promises';
import net from 'node:net';

const PAGES = 3, HOME_CHARS = 5000, PAGE_CHARS = 2500, MAX_BYTES = 1_500_000, TIMEOUT = 12_000, HOPS = 4;
const USEFUL = /about|service|treatment|course|product|menu|work|portfolio|project|speciali|facilit|why/i;

// This PC, the home network and other private addresses. A listing must not lead us there.
const PRIVATE = new net.BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16], ['192.0.0.0', 24], ['198.18.0.0', 15], ['224.0.0.0', 3]]) PRIVATE.addSubnet(a, n, 'ipv4');
for (const [a, n] of [['::', 96], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['2002::', 16]]) PRIVATE.addSubnet(a, n, 'ipv6');
export const isPrivate = (ip) => !net.isIP(ip) || PRIVATE.check(ip, net.isIPv6(ip) ? 'ipv6' : 'ipv4');

const parse = (u, base) => { try { const x = new URL(u, base); return /^https?:$/.test(x.protocol) ? x : null; } catch { return null; } };
const bare = (h) => h.replace(/^www\./, '');

// Opens an address and follows it. It never opens a private one, also not after a redirect. { url, r }, or null
export async function openPage(start, { get = fetch, lookup = dns.lookup, signal, headers } = {}) {
  let url = parse(start); if (!url) return null;
  for (let i = 0; i <= HOPS; i++) {
    // ponytail: the name is looked up again by fetch, so a hostile DNS server could still switch answers. We only read pages, and hide contacts.
    const found = await lookup(url.hostname.replace(/^\[|\]$/g, ''), { all: true }); if (!found.length || found.some(a => isPrivate(a.address))) return null;
    const r = await get(url.href, { redirect: 'manual', signal, headers }), next = r.status >= 300 && r.status < 400 ? r.headers.get('location') : null; if (!next) return { url, r };
    url = parse(next, url); if (!url) return null;
  }
  return null;
}
// One page, or null when it can't be read
export async function readHtml(start, { get = fetch, lookup = dns.lookup } = {}) {
  try {
    const page = await openPage(start, { get, lookup, signal: AbortSignal.timeout(TIMEOUT), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; LeadBot/1.0)', Accept: 'text/html' } }); if (!page) return null;
    const { url, r } = page; if (!r.ok || !(r.headers.get('content-type') || '').includes('text/html')) return null;
    const parts = []; let size = 0; for await (const c of r.body) { parts.push(c); size += c.length; if (size > MAX_BYTES) break; }
    return { url, html: Buffer.concat(parts).toString('utf8') };
  } catch { /* slow, broken or blocked */ }
  return null;
}

// Takes out comments and whole <script>, <style>... blocks in one pass, so no crafted page can make it slow
const HIDDEN = { '<!--': '-->', '<script': '</script', '<style': '</style', '<noscript': '</noscript', '<svg': '</svg', '<template': '</template' };
export function dropHidden(html, only = Object.keys(HIDDEN)) {
  const low = smaller(html), open = new RegExp(only.map(t => (t === '<!--' ? t : t + '\\b')).join('|'), 'g'), unclosed = new Set(); let out = '', at = 0;
  for (let m; (m = open.exec(low));) {
    if (unclosed.has(m[0])) continue;
    const end = low.indexOf(HIDDEN[m[0]], m.index + m[0].length); if (end < 0) { unclosed.add(m[0]); continue; }
    const past = m[0] === '<!--' ? end + 3 : low.indexOf('>', end) + 1 || low.length;
    out += html.slice(at, m.index) + ' '; at = open.lastIndex = past;
  }
  return out + html.slice(at);
}
// The JSON-LD blocks of a page, in one pass
function jsonLd(html) {
  const open = /<script\b([^<>]{0,500})>/gi, low = smaller(html), out = [];
  for (let m; (m = open.exec(html));) { const end = low.indexOf('</script', open.lastIndex); if (end < 0) break; if (/application\/ld\+json/i.test(m[1])) try { out.push(JSON.parse(html.slice(open.lastIndex, end).trim())); } catch { /* not JSON */ } open.lastIndex = end; }
  return out;
}
const words = (v) => [v].flat(3).filter(x => typeof x === 'string').join(','); // whatever shape a page gives it
// The things those blocks describe, each with its type in small letters
export const jsonLdThings = (html) => jsonLd(html).flatMap(d => (Array.isArray(d) ? d : [d?.['@graph'] || d].flat())).filter(x => x && typeof x === 'object').map(x => ({ type: words(x['@type']).toLowerCase(), name: words(x.name) }));
const titleOf = (html) => htmlToText(html.match(/<title[^>]{0,300}>([^<]{1,300})/i)?.[1] || '');
function descriptionOf(html) {
  for (const [, tag] of html.matchAll(/<meta\b([^>]{0,1000})>/gi)) if (/\bname=["']description["']/i.test(tag)) return htmlToText(tag.match(/\bcontent="([^"]{1,500})/i)?.[1] || '');
  return '';
}
export function textOf(html) {
  return `${[titleOf(html), descriptionOf(html)].filter(Boolean).join('\n')}\n${htmlToText(dropHidden(html))}`.trim();
}

// '' when nothing useful could be read, so nobody has to guess what the website says
export async function readSite(website, { get = fetch, lookup = dns.lookup } = {}) {
  const start = parse(website || ''); if (!start) return '';
  const home = await readHtml(start, { get, lookup }); if (!home) return '';
  const links = new Set();
  for (const [, href, label] of home.html.matchAll(/<a\b[^>]*\bhref=["']([^"'#]{1,300})[^>]*>([\s\S]{0,300}?)<\/a>/gi)) {
    const u = parse(href, home.url); if (!u || bare(u.hostname) !== bare(home.url.hostname) || /\.\w{2,4}$/.test(u.pathname) && !/\.(html?|php|aspx?)$/i.test(u.pathname)) continue;
    u.search = ''; u.hash = ''; if (u.href !== home.url.href && USEFUL.test(u.pathname + ' ' + htmlToText(label))) links.add(u.href);
    if (links.size === PAGES - 1) break;
  }
  const more = await Promise.all([...links].map(u => readHtml(new URL(u), { get, lookup })));
  return hidePeople([textOf(home.html).slice(0, HOME_CHARS), ...more.filter(Boolean).map(p => `--- ${p.url.pathname}\n${textOf(p.html).slice(0, PAGE_CHARS)}`)].join('\n\n')).trim();
}
