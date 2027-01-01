// What never reaches Claude, and never stands in what it writes: phone numbers and email addresses, in any spelling. Pure.
import { hidePeople } from '../../base/text.mjs';

// Customers write numbers and addresses in ways the base's hidePeople doesn't know: odd spaces and dashes, two lines, "asha at example dot com".
// It hides too much rather than too little. A name is tried once, from its start, and every gap has a limit, so a long text stays quick
export const bare = (s) => String(s ?? '').replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g, '').replace(/[^\S\r\n]/g, ' ').replace(/[\p{Pd}\u2212]/gu, '-'); // no letters that nobody can see, and plain spaces and dashes
// 10 digits or more, with any spaces and usual signs between them, or up to 3 of any sign. It can be a price or a date too, so it isn't called a phone number
const NUMBER = /\p{Nd}(?:(?:[\s.,/()[\]{}+-]*|(?=[\s.,/()[\]{}+-]*[^\s.,/()[\]{}+\p{L}\p{N}-])[^\p{L}\p{N}]{1,3})\p{Nd}){9,}/gu;
const NAME = '(?<![\\p{L}\\p{M}\\p{N}._%+-])[\\p{L}\\p{M}\\p{N}._%+-]+', PART = '[\\p{L}\\p{M}\\p{N}_-]{1,63}', IN = '\\s{0,9}[[({<]\\s{0,3}', OUT = '\\s{0,3}[\\])}>]\\s{0,9}';
const DOT = `(?:${IN}dot${OUT}|\\s{1,9}dot\\s{1,9})`, TIGHT = '\\.(?=[\\p{L}\\p{N}])';
const SIGN = new RegExp(`${NAME}(?:\\s{0,9}@\\s{0,9}|${IN}(?:at|@)${OUT})${PART}(?:(?:${DOT}|${TIGHT}|\\s{1,9}\\.\\s{0,9}|\\.\\s{1,9}(?=(?:com|net|org|in|co)(?!\\p{L})))${PART})+`, 'giu');
// "look at our shop. Come" is no address, so after the plain word "at" there must be a "dot" in words or a known ending
const WORD = new RegExp(`${NAME}\\s{1,9}at(?:\\s{1,9}the\\s{1,9}rate)?\\s{1,9}${PART}(?:${TIGHT}${PART}){0,4}?(?:${DOT}${PART}|(?:\\s{0,9}\\.(?:com|net|org)|\\.(?:in|co|io|app|dev|info|biz))(?!\\p{L}))(?:(?:${DOT}|${TIGHT})${PART})*`, 'giu');
const MAILBOX = new RegExp(`${NAME}(?:\\s{0,9}@\\s{0,9}|\\s{1,9}at\\s{1,9})(?:gmail|yahoo|hotmail|outlook|rediffmail)(?!\\p{L})(?:\\s{1,9}com(?!\\p{L}))?`, 'giu'); // these are enough by themselves
const SPELLED = [SIGN, WORD, MAILBOX];
// The addresses in a text, also the ones in words
export const addressesIn = (s) => SPELLED.flatMap(re => bare(s).match(re) ?? []);
export const hide = (s) => (s == null ? null : hidePeople(SPELLED.reduce((t, re) => t.replace(re, '[email]'), bare(s)).replace(NUMBER, '[number]')));
