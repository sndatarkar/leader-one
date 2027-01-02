// The day a customer names when they say "later". Claude copies their words, and this finds the day in them. Pure: the clock comes from outside.
// It knows a few plain ways, in English, Hindi and Marathi, also in English letters. With none of them, or with two different days, it names no day: then it is 30 days, and the page says so.
import { startOfIndiaDay } from '../../base/policy.mjs';
import { plain, valueOf } from '../../base/words.mjs';

const DAY = 86_400_000, INDIA = 19_800_000, WITHOUT = 30, MOST = 366, LETTERS = 2000;
// January first. "May" and "मे" are also ordinary words, so they stand apart
export const MONTHS = ['january|jan|janvari|जनवरी|जानेवारी', 'february|feb|farvari|फरवरी|फेब्रुवारी', 'march|मार्च', 'april|apr|aprail|अप्रैल|एप्रिल', 'मई', 'june|jun|जून', 'july|jul|जुलाई|जुलै', 'august|aug|अगस्त|ऑगस्ट', 'september|sept|sep|sitambar|सितंबर|सितम्बर|सप्टेंबर',
  'october|oct|aktubar|अक्टूबर|अक्तूबर|ऑक्टोबर', 'november|nov|navambar|नवंबर|नवम्बर|नोव्हेंबर', 'december|dec|disambar|दिसंबर|दिसम्बर|डिसेंबर'].map(s => s.split('|'));
const L = '[\\p{L}\\p{M}\\p{N}]', START = `(?<!${L})`, END = `(?!${L})`, TH = '(?:st|nd|rd|th)?';
// "May" only beside a day, or after "in" and the like
export const MAY = `${START}(?:in|on|by|from|of|till|until|after|before|since|mid) may${END}|${START}may \\d|\\d${TH} may${END}`;

const any = (words) => words.map(plain).sort((a, b) => b.length - a.length).join('|'), re = (s) => new RegExp(START + s + END, 'gu');
const UNITS = { day: 'days?|din|dino|दिन|दिनो|दिनों|दिवस', week: 'weeks?|hafte|hafta|hafton|हफ्ते|हफ्ता|हफ्तों|सप्ताह|आठवडे|आठवडा|athavde|aathavde', month: 'months?|mahine|mahina|mahino|महीने|महीना|महीनों|महिने|महिना' };
// "दिवसांनी": the ending says "after"
const ENDED = { day: 'दिवसांनी|दिवसांनंतर|दिवसांत|दिवसात|divsani|divsanni', week: 'आठवड्यांनी|आठवड्याने|आठवड्यानंतर|आठवड्यांनंतर|athavdyani|aathavdyani', month: 'महिन्यांनी|महिन्याने|महिन्यानंतर|महिन्यांनंतर|mahinyani|mahinyanni' };
const ONE = { a: 1, an: 1, one: 1, 'एक': 1, ek: 1, do: 2, don: 2, teen: 3, tin: 3, char: 4, chaar: 4, panch: 5, paanch: 5, pach: 5, chhe: 6, che: 6, saha: 6, saat: 7, sat: 7, aath: 8, nau: 9, das: 10, daha: 10 };
const number = (w) => (/^\d+$/.test(w) ? Number(w) : ONE[w] ?? Number(valueOf(w))); // NaN for any other word
const N = '(?:\\S{1,12} ?(?:-|–|to|or|से|ते) ?)?(\\d{1,2}|[\\p{L}\\p{M}]+)', AFTER = 'later|from now|(?:ke |के )?(?:baad|bad|बाद)|नंतर|nantar|में|मे|mein|मध्ये'; // of "2-3 weeks" the 3
const NEXT = '(?:next|अगले|अगला|पुढच्या|पुढील|पुढचा|agle|agla|pudhchya|pudhil) ';
const IN_MONTH = `(?:मध्ये|नंतर|पर्यंत|च्या|ला|त|ात)?`;
const NAMES = MONTHS.map((w, i) => any(i === 4 ? [...w, 'may', 'मे'] : w)), NAME = `(${NAMES.join('|')})`, monthOf = (w) => NAMES.findIndex(s => s.split('|').includes(w));
const YEAR = '(?:,? (20\\d\\d))?';
// Behind a name: after it, or its end. Both are the first day after it
const OVER = '(?: के बाद| ke baad| baad| नंतर| nantar|(?: के| ke)? (?:अंत|आखिर|आखिरी|end|ant|akhir)|,? (?:शेवटी|अखेर|अखेरीस|shevti|akher|akheris))', LAST = 'after|end|end of|late|late in|last (?:week|days) (?:of|in)';

// A no in the same part of a sentence: "don't write in March", "मार्चमध्ये नको". Not a no to now ("not now write in March"), and not one until then ("not before March")
const BREAK = new RegExp(`[,;:!?.()"\\u0964]|${START}(?:but|and|so|because|लेकिन|पण|और|आणि|lekin|aur|ani|aani)${END}`, 'u');
const NOT = "(?:\\S{0,12}n't|not|no|never|none|nothing|cannot|dont|cant|wont|busy|closed)", NAHI = '(?:नहीं|नही|मत|न|नको|नका|नाही|nahi|nahin|nahee|nhi|nai|mat|nako|naka)';
const TO_NOW = new RegExp(`${START}${NOT}(?: \\S+){0,3} (?:now|today|yet|currently|moment)${END}|${START}(?:अभी|आत्ता|सध्या|आज|abhi|atta|aatta|sadhya|aaj)(?: \\S+){0,3}? ${NAHI}${END}`, 'gu');
const REFUSED = new RegExp(`${START}(?:${NOT}|${NAHI}|last year|ago|पिछले साल|मागच्या वर्षी|गेल्या वर्षी)${END}`, 'u'), HIDDEN = /\[(?:number|phone)\] ?$/; // a number that was hidden may have had the day in it
const TILL = new RegExp(`${START}(?:before|until|till)(?: the)? $`, 'u'), TILL_IN = /^(?:before|until|till) |पर्यंत/u, TILL_BEHIND = new RegExp(`^ ?(?:तक|पर्यंत|tak|paryant)${END}`, 'u');
const ONE_OF_ITS_WEEKS = new RegExp(`^ ?(?:के |ke |च्या )?(?:${any(['दूसरे', 'तीसरे', 'चौथे', 'दुसऱ्या', 'तिसऱ्या', 'चौथ्या', 'dusre', 'doosre', 'teesre', 'tisre', 'dusrya', 'tisrya'])})${END}`, 'u');
function refused(text, at, match) {
  const left = text.slice(0, at), right = text.slice(at + match.length); if (HIDDEN.test(left) || ONE_OF_ITS_WEEKS.test(right)) return true;
  if (TILL.test(left) || TILL_IN.test(match) || TILL_BEHIND.test(right)) return false;
  return [left.split(BREAK).at(-1), right.split(BREAK)[0]].some(s => REFUSED.test(s.replace(TO_NOW, ' ')));
}

const parts = (ts) => { const d = new Date(ts + INDIA); return [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()]; };
const start = (y, m, d) => Date.UTC(y, m, d) - INDIA;
export const noSunday = (ts) => (new Date(ts + INDIA).getUTCDay() === 0 ? ts + DAY : ts);
export const inDays = (now, n) => noSunday(startOfIndiaDay(now) + n * DAY);
// From tomorrow on, and at most a year away
export const isLater = (ts, now) => Number.isFinite(ts) && ts >= startOfIndiaDay(now) + DAY && ts < startOfIndiaDay(now) + (MOST + 1) * DAY;

// Every day that the text names. null stands for a time that is named and says no day
function named(text, at) {
  const [y, m, d] = parts(at), out = []; let t = plain(text).slice(0, LETTERS).replace(/\s+/g, ' ');
  const take = (pattern, fn) => { t = t.replace(pattern, (...a) => { const r = fn(...a); if (r === undefined) return a[0]; out.push(r && refused(a.at(-1), a.at(-2), a[0]) ? null : r); return ' | '; }); };
  const step = { day: (n) => startOfIndiaDay(at) + n * DAY, week: (n) => startOfIndiaDay(at) + n * 7 * DAY, month: (n) => start(y, m + n, Math.min(d, new Date(Date.UTC(y, m + n + 1, 0)).getUTCDate())) };
  for (const [unit, words] of Object.entries(UNITS)) {
    const go = (_, w) => { const n = number(w); return n > 0 ? step[unit](n) : undefined; };
    take(re(`(?:after|in|within) (?:about |around )?${N} (?:${words})`), go); take(re(`${N} (?:${words}) (?:${AFTER})`), go); take(re(`${N} (?:${ENDED[unit]})`), go);
  }
  take(re(`(?:(${LAST}) |(next to ))?${NEXT}(?:week|hafte|hafta|हफ्ते|हफ्ता|सप्ताह|आठवड्यात|आठवड्याला|आठवडा|a?athavdyat)(${OVER})?`), (_, end, twice, behind) => step.week(end || twice || behind ? 2 : 1));
  take(re(`(?:(${LAST}) |(next to )|(mid |middle of ))?${NEXT}(?:month|mahine|mahina|महीने|महीना|महिन्यात|महिन्याला|महिना|mahinyat)(${OVER})?`), (_, end, twice, mid, behind) => start(y, m + (end || twice || behind ? 2 : 1), mid ? 15 : 1));
  take(re('(?:tomorrow|उद्या|udya)'), () => step.day(1));
  // A day in a month: in this year, or in the next one when that month is over
  const date = (day, name, year) => { const mo = monthOf(name), yr = year ? Number(year) : mo < m ? y + 1 : y, ts = start(yr, mo, day); return parts(ts)[1] === mo && day > 0 && ts > at ? ts : null; };
  take(re(`(\\d{1,2})${TH} (?:of )?${NAME}${IN_MONTH}${YEAR}`), (_, day, name, year) => date(Number(day), name, year));
  take(re(`${NAME} (\\d{1,2})${TH}(?! ?(?:${Object.values(UNITS).join('|')}|[ap]m|:))${YEAR}`), (_, name, day, year) => date(Number(day), name, year));
  // A month alone: its first day, the 15th for "mid", and the first day after it for "after" and "the end of"
  take(new RegExp(`${START}(?:(since|last|पिछले|मागच्या|(?:not|no) (?:in|on|during)|(?:second|third|fourth|2nd|3rd|4th) (?:week|half) of) |(${LAST}) |(mid[ -]|middle of )|((?:in|on|by|from|of|till|until|before) ))?${NAME}(${IN_MONTH})${YEAR}(${OVER}| से| पासून)?( महिन्यात| मध्ये| में| mein| महीने में| महिन्याला)?${END}`, 'gu'), (_, no, after, mid, lead, name, ending, year, behind = '', inside) => {
    const mo = monthOf(name); if (['may', 'मे'].includes(name) && !(no || after || mid || lead || ending || behind || inside)) return undefined; // "you may"
    if (no || / (?:से|पासून)/.test(behind)) return null;
    const next = after || behind || ending === 'नंतर', yr = year ? Number(year) : mo < m ? y + 1 : y;
    return next ? start(yr, mo + 1, 1) : mo === m && yr === y ? null : start(yr, mo, mid ? 15 : 1); // this month: nobody can say which one
  });
  return out;
}

// at: when they wrote, because "in ten days" counts from then. found: whether one clear day was named that is still to come
export function dayFrom(text, { at, now }) {
  const days = new Set(named(text, at).map(x => x && noSunday(x))), [dueAt] = days;
  return days.size === 1 && dueAt && isLater(dueAt, now) ? { dueAt, found: true } : { dueAt: inDays(now, WITHOUT), found: false };
}
