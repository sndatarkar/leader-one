// rules.mjs — what a post may say, and the starting times and limits. The brand's own rules, facts and search questions are kept with the brand.
const DAY = 86_400_000, IST = 5.5 * 3_600_000;
export const istDay = (ms) => new Date(ms + IST).toISOString().slice(0, 10);

// ---------- counting ----------
// X counts every link as 23, an emoji as 2, and most letters as 1. ₹ and Chinese characters are 2.
const LINK = /https?:\/\/\S*[^\s.,;:!?)'"\]]|(?<![\w@.-])(?:[a-z0-9-]+\.)+(?:com|in|org|net|io|co|app|dev|ai)\b(?:\/\S*[^\s.,;:!?)'"\]])?/gi; // ponytail: common endings only, X knows them all
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u;
const letters = new Intl.Segmenter('en', { granularity: 'grapheme' });
const light = (c) => c <= 4351 || (c >= 8192 && c <= 8205) || (c >= 8208 && c <= 8223) || (c >= 8242 && c <= 8247);
// broader than LINK on purpose: X links any word.ending and charges for it, and a false alarm costs only one post by hand
export const hasLink = (text) => /:\/\/|[\p{L}\p{M}\d-]\.[\p{L}\p{M}]{2,}/u.test(String(text ?? ''));
export function xLength(text) {
  let n = 0;
  const rest = String(text ?? '').normalize('NFC').replace(LINK, () => { n += 23; return ''; });
  for (const { segment } of letters.segment(rest)) {
    if (EMOJI.test(segment)) n += 2;
    else for (const c of segment) n += light(c.codePointAt(0)) ? 1 : 2;
  }
  return n;
}

// ---------- checks ----------
export const MAX = 280, NEWS_DAYS = 7;
export const BLOCKING = new Set(['long', 'commission']);
export const isLink = (u) => { try { return /^https?:$/.test(new URL(u).protocol); } catch { return false; } };
export const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d ?? '') && !Number.isNaN(Date.parse(d)) && new Date(Date.parse(d)).toISOString().startsWith(d);

export function problems({ text, kind, sourceUrl, sourceDate }, now) {
  const t = String(text ?? ''), n = xLength(t), out = [], today = istDay(now);
  const add = (code, message) => out.push({ code, message });
  if (n > MAX) add('long', `This is ${n} characters. X allows ${MAX}.`);
  if (/(?<![\p{L}\p{N}_&])[#＃]\p{N}*[\p{L}_]/u.test(t)) add('hashtag', 'Take out the hashtag.');
  if (/[\u2014\u2015]/.test(t)) add('dash', 'Take out the long dash.');
  if (/(?<![\d.])(?:0|zero)[\s-]*(?:%|percent|per cent)?[\s-]*commission/i.test(t) && !/on appointments with pro\b/i.test(t)) add('commission', 'Say "0% commission on appointments with Pro". Other sales still have a commission.');
  if (kind === 'news' || kind === 'research') {
    if (!isLink(sourceUrl)) add('source', 'Add the link to the source.');
    if (kind === 'news' && !(isDay(sourceDate) && sourceDate <= today && sourceDate >= istDay(now - NEWS_DAYS * DAY))) add('date', `News needs its published date, from the last ${NEWS_DAYS} days.`);
    if (kind === 'research' && sourceDate !== 'undated' && !(isDay(sourceDate) && sourceDate <= today)) add('date', 'Add the date of the source, or "undated".');
  }
  return out;
}

// the first word that needs a capital letter: at the start of a line or sentence, or "i" on its own. Bullets, links and names like iPhone are left alone
const START = /(?:^|(?<!\.\.|\b(?:e\.g|i\.e|vs|etc|rs|no|approx))[.!?][ \t]+)["'“‘(]*(?!\S+(?:\.[a-z]{2}|:\/\/))([a-z][\p{L}'’]*)/gimu, ALONE = /(?<![\p{L}\p{N}.'’-])i(?=['’\s,!?;:]|\.(?!e)|$)/u;
export function smallLetter(text) {
  const t = String(text ?? ''), word = [...t.matchAll(START)].map(m => m[1]).find(w => /^[a-z]/.test(w) && !/^[a-z]\p{Lu}/u.test(w));
  return word ?? t.match(ALONE)?.[0] ?? null;
}

// a founder's post that speaks of the brand, by name or as "we", must carry the brand's account name. "US" is the country
export const plainly = (s) => String(s ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); // a name inside a pattern
export function brandTag(text, account, name = account.slice(1)) {
  const t = String(text ?? ''), names = [...new Set([name, account.slice(1)].map(plainly))].join('|'), has = new RegExp(`${account}(?!\\w)`, 'i').test(t);
  if (new RegExp(`^\\s*${account}(?!\\w)`, 'i').test(t)) return `Don't start with ${account}. X would treat the post as a reply and show it to fewer people.`;
  if (new RegExp(`(?<![@\\w./])(?:${names})(?!\\w|\\.com)`, 'i').test(t)) return `Write ${account} instead of the brand's name.`;
  if (!has && /\b(?:[Ww]e|[Uu]s|[Oo]urs?|[Oo]urselves)\b/.test(t)) return `"We" or "our" means the brand here, so name ${account} once. If it means anyone else, say it another way.`;
  return null;
}

// each sentence as plain lower-case words, so small changes in punctuation don't hide a repeat
export const sentences = (text) => String(text ?? '').normalize('NFC').toLowerCase().split(/[.!?।\n]+/)
  .map(s => (s.match(/[\p{L}\p{M}\p{N}]+/gu) || []).join(' ')).filter(Boolean);

// ---------- starting settings (the owner can change all of these) ----------
const at = (s) => s.split(', ').map(x => { const [time, lane] = x.split(' '); return { time, lane }; });
export const DEFAULTS = {
  times: { founder: at('9:30 planned, 12:30 search, 15:30 planned, 18:30 search, 21:30 any'), brand: at('10:30 pr, 13:30 search, 16:30 planned, 19:30 search, 20:30 any') },
  limits: { founder: 3, brand: 3 },
  dates: '',
};

// ---------- the shape of a post ----------
// A shape is a few words, such as "a weather report for a desk drawer". Two are alike when most of their own words are the same
const SMALL_WORDS = new Set('a an and as at by for from in into is it its like of on one or post that the then this to told turns with'.split(' ')), own = (s) => new Set((String(s).toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).filter(w => !SMALL_WORDS.has(w)).map(w => w.replace(/(?<=\w{3})s$/, '')));
export function alike(x, y) { const a = own(x), b = own(y), both = [...a].filter(w => b.has(w)).length; return both > 0 && both / Math.min(a.size, b.size) >= 0.6; }
const LAST = 10, EVERY = 4;
// used: all shapes so far, newest first: [{ shape, isNew }]. One in four has to be new
export const mustBeNew = (used) => used.length >= EVERY - 1 && !used.slice(0, EVERY - 1).some(u => u.isNew);
// { shape, isNew } or { error }. sparks: known formats, which are never used as they are
export function shapeOf(text, used, sparks = []) {
  const shape = String(text ?? '').replace(/\s+/g, ' ').trim(), words = own(shape); if (words.size < 3 || shape.length > 90) return { error: 'Say in shape what this post is like, in 3 to 8 words. Small ones such as "a", "the" and "of" don\'t count.' };
  const plain = sparks.find(s => [...words].every(w => own(s).has(w))); if (plain) return { error: `"${shape}" is a known format, just as everybody uses it. Join it with something that doesn't belong to it, or find another shape.` };
  const again = used.slice(0, LAST).find(u => alike(u.shape, shape)); if (again) return { error: `One of the last ${LAST} posts had this shape already: "${again.shape}". Find another shape. Other words for the same one don't help.` };
  const isNew = !used.some(u => alike(u.shape, shape)); return isNew || !mustBeNew(used) ? { shape, isNew } : { error: 'It is time for something new: no earlier post may have had this shape.' };
}
// ---------- what never goes into a post ----------
const flat = (s) => (String(s ?? '').normalize('NFC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).join(' '), holds = (t, s) => ` ${t} `.includes(` ${s} `);
// A sentence of four words or more that was copied from one of these texts, or so many words of it in a row. free: what may be said all the same, because it is public, or stood in the post before
export function copied(text, secret, free = [], run = 8) {
  const t = flat(text), open = free.map(flat), old = (x) => open.some(o => holds(o, x)); if (!t) return null;
  for (const s of secret) {
    const whole = sentences(s).find(x => x.split(' ').length >= 4 && holds(t, x) && !old(x)); if (whole) return whole;
    const w = flat(s).split(' '); for (let i = 0; i + run <= w.length; i++) { const part = w.slice(i, i + run).join(' '); if (holds(t, part) && !old(part)) return part; }
  }
  return null;
}
// A link can carry words away too. What is wrong with it, or null
export function wrongLink(url, secret, free = []) {
  let u = String(url ?? ''); if (!u) return null; for (let i = 0; i < 2; i++) try { u = decodeURIComponent(u.replaceAll('+', ' ')); } catch { break; } // twice: it may be hidden in itself
  const extra = u.slice(u.search(/[?#]|$/)); if (extra.length > 300) return 'The link is too long after its "?". Give the plain address of the page.';
  return copied(u, secret, free) || copied(extra, secret, free, 4) ? "The link holds words that can't go out. Give the plain address of the page." : null;
}

// The formats the owner keeps, one on a line or with · between them. Every round hears others
export const sparksIn = (text) => [...new Set(String(text ?? '').split('\n').filter(l => !/^\s*#/.test(l)).flatMap(l => l.replace(/^\s*(?:[-*]\s+)?(?:\*\*[^*]+\*\*:?\s*)?/, '').split('·')).map(s => s.replace(/\s+/g, ' ').trim()).filter(s => s && s.length <= 120))];
export const someSparks = (all, round, n = 6) => (all.length <= n ? all : Array.from({ length: n }, (_, i) => all[(round * n + i) % all.length]));
