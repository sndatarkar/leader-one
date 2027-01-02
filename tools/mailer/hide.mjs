// What never reaches Claude, and never stands in what it writes: phone numbers and email addresses, in any spelling. Pure.
import { hidePeople } from '../../base/text.mjs';

// Customers write numbers and addresses in ways the base's hidePeople doesn't know: odd spaces and dashes, two lines, "asha at example dot com".
// It hides too much rather than too little. A name is tried once, from its start, and every gap has a limit, so a long text stays quick
export const bare = (s) => String(s ?? '').replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g, '').replace(/[^\S\r\n]/g, ' ').replace(/[\p{Pd}\u2212]/gu, '-'); // no letters that nobody can see, and plain spaces and dashes
// 10 digits or more, with any spaces and usual signs between them, or up to 3 of any sign. It can be a price or a date too, so it isn't called a phone number
const NUMBER = /\p{Nd}(?:(?:[\s.,/()[\]{}+-]*|(?=[\s.,/()[\]{}+-]*[^\s.,/()[\]{}+\p{L}\p{N}-])[^\p{L}\p{N}]{1,3})\p{Nd}){9,}/gu;
// But prices, years and hours stay as they are when there is nothing else in it: "₹15,000-25,000", "2019-2021, 2022-2024", "10:00-13:00, 17:00-21:00". A price needs its currency and the
// commas of a price. One digit that fits none of them, and all of it is hidden
const PRICE = '(?:\\d{1,2}(?:,\\d\\d){0,2},\\d{3}|\\d{1,3}(?:,\\d{3}){1,2})(?!,?\\d)', MONEY = '(?:₹|rs\\.?|inr)\\s?', YEAR = '(?:19|20)\\d\\d(?!\\d)', HOUR = '(?:[01]?\\d|2[0-4]):[0-5]\\d(?!\\d)';
const ITEM = `(?:${MONEY}${PRICE}(?:\\s?[-/]\\s?(?:${MONEY})?${PRICE})?|${YEAR}(?:\\s?-\\s?${YEAR})?|${HOUR}(?:\\s?-\\s?${HOUR})?)`, ORDINARY = new RegExp(`^${ITEM}(?:\\s?(?:\\)?[,;/]|\\)|&)\\s?\\(?${ITEM})*(?:\\)?,\\s\\d{1,3})?$`, 'i');
const ascii = (s) => s.replace(/[०-९]/g, d => String(d.charCodeAt(0) - 0x966)), BEFORE = new RegExp(`(?<![\\p{L}\\p{N}])${MONEY}$`, 'iu');
const worth = (p) => Number(p.replace(/\D/g, '')), falls = (s) => [...s.matchAll(new RegExp(`(${PRICE})\\s?[-/]\\s?(?:${MONEY})?(${PRICE})`, 'gi'))].some(([, x, y]) => worth(x) > worth(y)); // "₹98,765-43,210" is no range of prices
const isOrdinary = (n, before) => { const s = (before.match(BEFORE)?.[0] ?? '') + ascii(n); return !/\+\s?$/.test(before) && ORDINARY.test(s) && !falls(s); };
const numbers = (t) => t.replace(NUMBER, (n, at) => (isOrdinary(n, t.slice(Math.max(0, at - 6), at)) ? n : '[number]'));
const NAME = '(?<![\\p{L}\\p{M}\\p{N}._%+-])[\\p{L}\\p{M}\\p{N}._%+-]+', PART = '[\\p{L}\\p{M}\\p{N}_-]{1,63}', IN = '\\s{0,9}[[({<]\\s{0,3}', OUT = '\\s{0,3}[\\])}>]\\s{0,9}';
const DOT = `(?:${IN}dot${OUT}|\\s{1,9}dot\\s{1,9})`, TIGHT = '\\.(?=[\\p{L}\\p{N}])';
const SIGN = new RegExp(`${NAME}(?:\\s{0,9}@\\s{0,9}|${IN}(?:at|@)${OUT})${PART}(?:(?:${DOT}|${TIGHT}|\\s{1,9}\\.\\s{0,9}|\\.\\s{1,9}(?=(?:com|net|org|in|co)(?!\\p{L})))${PART})+`, 'giu');
// "look at our shop. Come" is no address, so after the plain word "at" there must be a "dot" in words or a known ending
// A business may be called "Look at Sample.in"
const WORD = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}._%+-])(?!look(?:s|ed|ing)?\\s{1,9}at\\s{1,9}${PART}\\.(?:in|co|io|app|dev|info|biz|com|net|org)(?!\\p{L}))${NAME}\\s{1,9}at(?:\\s{1,9}the\\s{1,9}rate)?\\s{1,9}${PART}(?:${TIGHT}${PART}){0,4}?(?:${DOT}${PART}|(?:\\s{0,9}\\.(?:com|net|org)|\\.(?:in|co|io|app|dev|info|biz))(?!\\p{L}))(?:(?:${DOT}|${TIGHT})${PART})*`, 'giu');
const MAILBOX = new RegExp(`${NAME}(?:\\s{0,9}@\\s{0,9}|\\s{1,9}at\\s{1,9})(?:gmail|yahoo|hotmail|outlook|rediffmail)(?!\\p{L})(?:\\s{1,9}com(?!\\p{L}))?`, 'giu'); // these are enough by themselves
const SPELLED = [SIGN, WORD, MAILBOX];
// The addresses in a text, also the ones in words
export const addressesIn = (s) => SPELLED.flatMap(re => bare(s).match(re) ?? []);
export const hide = (s) => (s == null ? null : hidePeople(numbers(SPELLED.reduce((t, re) => t.replace(re, '[email]'), bare(s)))));
