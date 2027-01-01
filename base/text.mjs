// Small text rules that every tool shares.
const ascii = (s) => s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966)), D = '[\\d०-९]'; // Marathi and Hindi digits too
export const tidy = (v, max = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// The form two contacts are compared in: the last 10 digits, or small letters
export const samePhone = (p) => ascii(String(p ?? '')).replace(/\D/g, '').slice(-10);
export const sameEmail = (e) => String(e ?? '').trim().toLowerCase();

// Takes out phone numbers and email addresses. Phone numbers have 10 digits or more, or follow a word such as "Call"
const AFTER_WORD = new RegExp(`(?<!\\w)(ph|phone|tel|telephone|call|mob|mobile|whatsapp|contact)\\b([^\\w\\n०-९]{0,6}(?:us|no|number|at|on)?[^\\w\\n०-९]{0,6})\\+?${D}[\\d०-९ \\t\\u00a0\\u2000-\\u200b\\u202f()/-]{5,}${D}`, 'gi'), LONG = new RegExp(`\\+?\\(?${D}[\\d०-९ \\t().-]{7,}${D}`, 'g');
// The same numbers, parted by other spaces, other dashes or the end of a line. Prices, years, times and PIN codes stand like this too, so here it must look like an Indian
// mobile (10 digits from 6, 7, 8 or 9) or a landline (from 0), in groups of two digits or more, and not stand after a currency
const GAP = '[\\s\\u200b\\u2010-\\u2015\\u2212().-]{1,4}', WIDE = new RegExp(`(?<!${D})(?<!(?:₹|\\brs\\.?|\\binr)\\s*)(?:\\+?(?:91|९१)(?:${GAP})?|[0०](?:${GAP})?)?[6-9६-९]${D}+(?:${GAP}${D}{2,}){0,4}(?!${D})|(?<!${D})[0०]${D}{1,4}(?:${GAP}${D}{3,8}){1,2}(?!${D})`, 'gi');
const inWide = (n) => /^(?:(?:91|0)?[6-9]\d{9}|0\d{9,10})$/.test(ascii(n).replace(/\D/g, ''));
// The groups before and after a number may belong to something else, such as a year on the next line, so each row of groups is looked at
function wide(n, isPhone) {
  const parts = n.split(new RegExp(`(${GAP})`)), join = (i, j) => parts.slice(i, j).join('');
  for (let i = 0; i < parts.length; i += 2) for (let j = parts.length; j > i; j -= 2) if (inWide(join(i, j)) && isPhone(ascii(join(i, j)))) return join(0, i) + '[phone]' + wide(join(j), isPhone);
  return n;
}
export const hidePeople = (s, isPhone = (n) => n.replace(/\D/g, '').length >= 10) => String(s || '')
  .replace(/[\w.+-]{1,64}\s?(?:@|\[at\]|\(at\))\s?[\w-]+(?:\.[\w-]+)+/gi, '[email]')
  .replace(AFTER_WORD, '$1$2[phone]')
  .replace(LONG, (n) => (isPhone(ascii(n)) ? '[phone]' : n))
  .replace(WIDE, (n) => wide(n, isPhone));

// A to Z only: some letters, such as İ, grow longer in lower case, and every position after them would be wrong
export const smaller = (s) => s.replace(/[A-Z]+/g, x => x.toLowerCase());
// HTML to plain text in one pass, so no crafted email can make it slow. Quoted parts get "> ".
export function htmlToText(html) {
  const src = String(html || '').slice(0, 500_000), low = smaller(src);
  let out = '', i = 0, quoted = 0;
  const line = () => { out += '\n' + (quoted > 0 ? '> ' : ''); };
  while (i < src.length) {
    const lt = src.indexOf('<', i);
    out += src.slice(i, lt < 0 ? src.length : lt).replace(/\s+/g, ' ');
    if (lt < 0) break;
    if (src.startsWith('<!--', lt)) { const end = src.indexOf('-->', lt); if (end < 0) break; i = end + 3; continue; }
    const gt = src.indexOf('>', lt); if (gt < 0) break;
    const [, slash, tag] = /^<(\/?)([a-z0-9]*)/.exec(low.slice(lt, lt + 20)) || [];
    i = gt + 1;
    if (!slash && ['script', 'style', 'head', 'title'].includes(tag)) { const end = low.indexOf(`</${tag}`, i); if (end < 0) break; i = end; continue; }
    if (tag === 'blockquote') { quoted = Math.max(0, quoted + (slash ? -1 : 1)); line(); }
    else if (['br', 'p', 'div', 'tr', 'li', 'hr', 'table', 'h1', 'h2', 'h3'].includes(tag)) line();
  }
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: "'", lsquo: "'" };
  return out.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,6});/gi, (all, e) => {
    if (e[0] !== '#') return named[e.toLowerCase()] ?? all;
    const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
  }).split('\n').map(l => l.trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
