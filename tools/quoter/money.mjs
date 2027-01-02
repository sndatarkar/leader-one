// Money in a text, however it is written: in what people said, in the name of an item, and in what Claude wrote. Pure.
import { madeUpNumber, plain } from '../../base/words.mjs';
import { PRICE } from './rules.mjs';

const L = '[\\p{L}\\p{M}]', NUM = '\\p{Nd}(?:[.,]*\\p{Nd}|\\s\\p{Nd}{3}(?!\\p{Nd}))*', RANGE = `(?<!\\p{Nd}|\\p{Nd}[.,])${NUM}(?:\\s*(?:-|–|to|ते|से)\\s*${NUM}){0,2}`; // "20 000" is one number
const CASH = `(?:rup(?:ees?|a[iy][a-z]*)|रुप[यए]${L}*)`, SMALL = `(?:${CASH}|per ?cent|टक्क${L}*|प्रतिशत${L}*|फ\u093c?ीसदी)`, BIG = `(?:hundreds?|सौ|शे|शंभर${L}*|grands?|thou|thousands?|ha[jz]aa?r|lakhs?|lacs?|crores?|millions?|हज\u093c?ार${L}*|लाख${L}*|कोटी${L}*|करोड\u093c?${L}*)`, SHORT = '(?:rs|inr|usd|रु)';
const AND = `(?:\\s*(?:and|आणि|और)\\s*(?=[\\p{Nd}.,]{3})${NUM})?`; // "₹500 and 900", but not "₹500 and 2 reels"
const UNIT = `(?:\\s*(?:/-|%|(?:k|l|cr|${SMALL}|${BIG})(?!${L})|(?:[₹$€£]|${SHORT}(?!${L}))(?![\\s.:]*\\p{Nd})\\.?))`;
export const MONEY = new RegExp(`(?:[₹$€£]|(?<!${L})(?:${SHORT}|${SMALL}))\\s*[.:-]?\\s*${RANGE}${AND}${UNIT}*|${RANGE}${UNIT}+`, 'giu');
// "पंधराशे" is one word
const SHE = `(?:दोन|तीन|चार|पाच|सहा|सात|आठ|नऊ|अकरा|बारा|तेरा|चौदा|पंधरा|सोळा|सतरा|अठरा|एकोणीस|एकवीस|बावीस|तेवीस|चोवीस|पंचवीस)शे${L}*`;
const IN_WORDS = new RegExp(`(?<!${L})((?:${L}+[\\s-]+){0,3})((?:${SMALL}|${SHE}|${BIG})(?:[\\s-]+(?:${SMALL}|${BIG}))*)(?!${L})`, 'giu'), HAS_BIG = new RegExp(`${SHE}|${BIG}`, 'iu'), ALONE = /^(?:grands?|thou)$/iu; // "a grand opening" is no money, and neither is "सौ. आशा"
export const isNumber = (w) => madeUpNumber(w, []) !== null;
const BARE = new RegExp(NUM, 'gu'), large = (n) => { const t = plain(n); return /,\d{2}|\s/.test(t) || /\.\d{3}(?!\d)/.test(t) || (t.match(/\d{4,}/g) ?? []).some(x => !/^(19|20)\d\d$/.test(x)); };
// What a number with its word is worth: "10,000", "10k" and "10 thousand" are the same. Never one with a sign of money
const SIGN = new RegExp(`[₹$€£%]|/-|(?<!${L})(?:${SHORT}|${SMALL})(?!${L})`, 'iu'), TIMES = [[/^(hundred|सौ|शे|शंभर)/u, 100], [/^(k|thou|grand|ha[jz]|हज)/u, 1e3], [/^(l|लाख)/u, 1e5], [/^million/u, 1e6], [/^(cr|कोटी|करोड)/u, 1e7]];
export const WORTH = new RegExp(`(?<!\\p{Nd}|\\p{Nd}[.,])(${NUM})(?:\\s*(k|l|cr|${BIG})(?!${L}))?`, 'giu'), toNumber = (n) => Number(plain(n).replace(/[,\s]/g, ''));
export const worths = (s) => [...s.normalize('NFC').matchAll(WORTH)].map(([, n, word]) => Math.round(toNumber(n) * (word ? TIMES.find(([re]) => re.test(plain(word)))[1] : 1) * 100) / 100);
// A price stands in the name of an item itself, however it is written
const COIN = new RegExp(`\\p{Sc}|/-|(?<!${L})(?:${SHORT}|aed|eur|gbp|${CASH})(?!${L})`, 'iu');
export const priced = (name) => COIN.test(name) && (/\p{Nd}/u.test(name) || [...name.normalize('NFC').matchAll(IN_WORDS)].some(m => isNumber(m[0])));
// A bare number beside "price" is money, and from 100 on also beside "for", "only", "pay", "max" and the like: "she can pay 999 only". Not a year
const BESIDE = new RegExp(`(?<!${L})((?:prices?|costs?|rates?|budget|किंमत|किमत|कीमत|दाम|खर्च|बजेट|बजट)(?:\\s+(?:is|was|of|to|up|around|about))*[\\s:=-]*)(${NUM})|(?<!${L})((?:for|only|just|at|pay(?:s|ing)?|paid|total|max|maximum|under|below|within|up ?to|फक्त|सिर्फ\u093c?|केवल)\\s+|@\\s*|\\[amount\\]\\s+)(${NUM})(?!${L})|(?<!\\p{Nd}|\\p{Nd}[.,])(${NUM})(?=\\s+(?:only|final|for|per|each|max|maximum|tak|तक|पर्यंत|में|मध्ये|मधे|फक्त|साठी)(?!${L}))`, 'giu');
// named: numbers in the names of our items. They tell two items apart, so they stay, unless they carry a sign of money. ours: our prices, hidden also as a bare number
export function noMoney(s, named = new Set(), ours = new Set()) {
  const stays = (m) => !SIGN.test(m) && worths(m).every(n => named.has(n));
  // "₹500 and 10000 views": only the first one is money
  const hide = (m) => { if (stays(m)) return m; const before = [...m.matchAll(WORTH)].at(-2), rest = before && m.slice(before.index + before[0].length); return rest && stays(rest) ? `[amount]${rest}` : '[amount]'; };
  const t = s.normalize('NFC').replace(MONEY, hide).replace(IN_WORDS, (all, before, unit, at, whole) => {
    if (/\p{Nd}\s?$/u.test(whole.slice(0, at))) return all; // the "thousand" of a "10 thousand" that stays
    const words = before.split(/(?<=[\s-])(?=[^\s-])/).filter(Boolean), had = words.length; while (words.length && isNumber(words.at(-1))) words.pop(); return words.length < had || (HAS_BIG.test(unit) && !ALONE.test(unit) && !(unit === 'सौ' && whole[at + all.length] === '.')) ? `${words.join('')}[amount]` : all;
  });
  const near = t.replace(BESIDE, (all, price, n1, only = '', n2, n3) => { const n = n1 ?? n2 ?? n3, v = toNumber(n); return named.has(v) || (!price && !(v >= 100 && !/^20[23]\d$/.test(plain(n)))) ? all : `${price ?? only}[amount]`; });
  return near.replace(BARE, n => (!named.has(toNumber(n)) && (large(n) || ours.has(toNumber(n))) ? '[amount]' : n));
}
// Does a text name money, a discount or an offer? items: the names of what the quote is about, whose own numbers may stand there
export const namesMoney = (s, items = []) => PRICE.test(s) || noMoney(s, new Set(items.flatMap(worths))) !== s.normalize('NFC');
