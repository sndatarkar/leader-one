// Reads a business's website as plain text, with contact details taken out.
import { hidePeople, htmlToText, smaller } from './text.mjs';
import dns from 'node:dns/promises';
import net from 'node:net';

const PAGES = 3, HOME_CHARS = 5000, PAGE_CHARS = 2500, MAX_BYTES = 1_500_000, TIMEOUT = 12_000, HOPS = 4, LITTLE = 80; // LITTLE: with fewer characters there is nothing to write from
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
// One page: { url, html }, or { why } when it can't be read: 'gone' there is no such address, 'refused' it doesn't let programs in, 'silent' anything else
async function askPage(start, { get = fetch, lookup = dns.lookup } = {}) {
  try {
    const page = await openPage(start, { get, lookup, signal: AbortSignal.timeout(TIMEOUT), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; LeadBot/1.0)', Accept: 'text/html' } }); if (!page) return { why: 'silent' };
    const { url, r } = page; if ([401, 403, 429].includes(r.status)) return { why: 'refused' }; if (!r.ok || !(r.headers.get('content-type') || '').includes('text/html')) return { why: 'silent' };
    const parts = []; let size = 0; for await (const c of r.body) { parts.push(c); size += c.length; if (size > MAX_BYTES) break; }
    return { url, html: Buffer.concat(parts).toString('utf8') };
  } catch (e) { return { why: (e?.code ?? e?.cause?.code) === 'ENOTFOUND' ? 'gone' : 'silent' }; } // slow, broken or blocked
}
export async function readHtml(start, how) { const p = await askPage(start, how); return p.why ? null : p; }
// Does this PC reach the internet at all? If not, no website can be blamed. The address is one that is kept for examples
export const online = () => fetch('https://example.com/', { method: 'HEAD', signal: AbortSignal.timeout(8000) }).then(() => true, () => false);

// A page that wants visitors to prove they are human
const CHALLENGE = /cf-chl|challenge-platform|_Incapsula_Resource|sgcaptcha|px-captcha/i;
export function asksHuman(html) {
  const words = htmlToText(html), title = htmlToText(html.match(/<title[^>]{0,300}>([^<]{0,200})/i)?.[1] || '');
  return /^(just a moment|one moment|attention required|are you a robot|verify you are human)/i.test(title) || (words.length < 600 && (CHALLENGE.test(html) || /captcha|request is being verified|verify (?:that )?you(?:'re| are) (?:a )?human|are you a robot|checking your browser/i.test(words)));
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

// The same address with and without www, on https and http
function otherForms(u) {
  return ['https:', 'http:'].flatMap(p => [bare(u.hostname), `www.${bare(u.hostname)}`].map(h => { const x = new URL(u); x.protocol = p; x.hostname = h; return x; })).filter(x => x.href !== u.href);
}
// { text }, or { text: '', why } so nobody has to guess what the website says. why: as above, or 'thin' when the page has almost no text.
// A website that refuses is not tried another way
export async function openSite(website, { get = fetch, lookup = dns.lookup } = {}) {
  const start = parse(website || ''); if (!start) return { text: '', why: 'gone' };
  let home = await askPage(start, { get, lookup });
  if (['gone', 'silent'].includes(home.why)) {
    const others = await Promise.all(otherForms(start).map(u => askPage(u, { get, lookup })));
    home = others.find(o => !o.why) ?? { why: ['refused', 'silent'].find(w => w === home.why || others.some(o => o.why === w)) ?? 'gone' };
  }
  if (home.why) return { text: '', why: home.why }; if (asksHuman(home.html)) return { text: '', why: 'refused' };
  const links = new Set();
  for (const [, href, label] of home.html.matchAll(/<a\b[^>]*\bhref=["']([^"'#]{1,300})[^>]*>([\s\S]{0,300}?)<\/a>/gi)) {
    const u = parse(href, home.url); if (!u || bare(u.hostname) !== bare(home.url.hostname) || /\.\w{2,4}$/.test(u.pathname) && !/\.(html?|php|aspx?)$/i.test(u.pathname)) continue;
    u.search = ''; u.hash = ''; if (u.href !== home.url.href && USEFUL.test(u.pathname + ' ' + htmlToText(label))) links.add(u.href);
    if (links.size === PAGES - 1) break;
  }
  const more = await Promise.all([...links].map(u => readHtml(new URL(u), { get, lookup })));
  const text = hidePeople([textOf(home.html).slice(0, HOME_CHARS), ...more.filter(Boolean).map(p => `--- ${p.url.pathname}\n${textOf(p.html).slice(0, PAGE_CHARS)}`)].join('\n\n')).trim();
  return text.length > LITTLE ? { text } : { text: '', why: 'thin' };
}
export const readSite = async (website, how) => (await openSite(website, how)).text;
