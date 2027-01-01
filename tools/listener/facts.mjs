// What Claude may say about us on X: our own prices and numbers, exactly as they stand in the brand's facts. Plain functions.
// ponytail: it looks at words, not at meaning, so it is strict: a sentence that is only a joke may have to be said another way. A person reads every reply after it
import { namesIn } from './rules.mjs';

const NUMBER = '\\d+(?:,\\d+)*(?:\\.\\d+)?', MANY = '(?:k|thousand|lakhs?|lacs?|crores?|million|हजार|हज़ार|लाख|कोटी|करोड़)';
const PERCENT = '(?:%|percent(?:age)?s?|per[ -]?cents?|pct|pc|p\\.c\\.?|टक्के|टक्का|प्रतिशत|फीसदी|फ़ीसदी|pratishat|takke)', RUPEE = '(?:₹|rs|inr|rupees?|rupaye|rupaya|rupay|rupiya|रु|रुपये|रुपए|रुपया|रुपयांत|रुपयां|paise|paisa|पैसे|\\$|€|£|usd|dollars?|/-)', TIME = '(?:(?:a|per|every|each) ?|/ ?)(?:month|year|week|mo|yr|booking|session|appointment)';
const START = '(?<![\\p{L}\\p{M}\\p{N}])', END = '(?![\\p{L}\\p{M}\\p{N}])', unit = (u) => `(?:${u})(?:(?<=[%₹$€£-])|${END})`;
const US = new RegExp(`${START}(?:we|we're|we've|we'll|we'd|our|ours|us|hum|humara|humare|humari|hamara|hamare|hamari|humne|hamne|aamhi|amhi|aamcha|aamche|aamchi|amcha|amche|amchi|हम|हमने|हमारा|हमारे|हमारी|आम्ही|आमचा|आमची|आमचे|आमचं|आमच्या|आम्हाला)${END}`, 'iu');
const IN_WORDS = '(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|hundred|thousand|lakh|lac|half|zero|no|few|couple|ek|do|teen|tin|char|chaar|paanch|panch|das|daha|sau|shambhar|hazaar|hajar|एक|दो|दोन|तीन|चार|पांच|पाँच|पाच|छह|सहा|सात|आठ|नौ|नऊ|दस|दहा|बारा|बीस|वीस|पचास|पन्नास|सौ|शंभर|हजार|हज़ार|लाख|शून्य)';
const PEOPLE = '(?:people|users?|customers?|clients?|members?|coach(?:es)?|creators?|freelancers?|professionals?|teachers?|tutors?|trainers?|doctors?|consultants?|therapists?|astrologers?|experts?|hosts?|businesses|business|founders?|folks|indians|लोग|लोगों|लोक|लोकांनी|ग्राहक|log|logon|lok)';
// One spelling: no letters that can't be seen, small letters, and every digit as 0 to 9
const flat = (s) => String(s ?? '').normalize('NFKC').replace(/[\p{Cf}]/gu, '').replace(/[०-९]/g, d => d.charCodeAt(0) - 0x966).replace(/[’‘]/g, "'").replace(/\s+/g, ' ').toLowerCase();
const TIMES = { k: 1e3, thousand: 1e3, 'हजार': 1e3, 'हज़ार': 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, 'लाख': 1e5, crore: 1e7, crores: 1e7, 'कोटी': 1e7, 'करोड़': 1e7, million: 1e6 };
const value = (n, many) => Number(n.replace(/,/g, '')) * (TIMES[many?.normalize('NFKC')] ?? 1);

const RANGE = `(${NUMBER}) ?(${MANY})?(?: ?(?:-|–|—|to|or|se|ते) ?(${NUMBER}) ?(${MANY})?)?`;
const AFTER = (u) => new RegExp(`(?<![\\p{L}\\p{N}.,])${RANGE}\\+? ?-? ?${unit(u)}`, 'gu'), BEFORE = new RegExp(`${RUPEE}\\.? ?-? ?${RANGE}`, 'gu');
// Every number with its unit: a Set such as "% 9" and "₹ 199"
function amounts(t) {
  const out = new Set(), put = (kind, m) => { out.add(`${kind} ${value(m[1], m[2])}`); if (m[3]) out.add(`${kind} ${value(m[3], m[4])}`); };
  for (const m of t.matchAll(AFTER(PERCENT))) put('%', m); for (const m of t.matchAll(AFTER(RUPEE))) put('₹', m); for (const m of t.matchAll(BEFORE)) put('₹', m); for (const m of t.matchAll(AFTER(TIME))) put('₹', m); return out;
}
const LOOSE = new RegExp(`(?:${START}|(?=[%₹$€£]))(?:%|percent(?:age)?s?|per[ -]?cents?|pct|टक्के|टक्का|प्रतिशत|फीसदी|फ़ीसदी|pratishat|takke|₹|inr|rupees?|rupaye|रुपये|रुपए|रुपया|dollars?|[$€£])|${START}${IN_WORDS}(?: ${IN_WORDS}| and)* ?-? ?${unit(`${PERCENT}|${RUPEE}`)}`, 'gu');
const CROWD = new RegExp(`${START}(?:${NUMBER} ?${MANY}?\\+?|${IN_WORDS}|hundreds|thousands|lakhs|crores|millions|dozens|many|most|all|every|so many|हजारो|हजारों|लाखो|लाखों|शेकडो|सैकड़ों|hazaaron|lakhon) ?(?:of )?(?:[\\p{L}\\p{M}]+ ){0,2}${PEOPLE}${END}|${START}(?:trusted|loved|used|chosen|preferred) by${END}[^.!?।]{0,40}`, 'gu');

// Why this can't be said, or null. names: for each of our brands, all its names
export function wrongFacts(text, facts, names) {
  const t = flat(text), own = flat(facts); if (!namesIn(text, names).length && !US.test(t)) return null; const have = amounts(own);
  for (const a of amounts(t)) if (!have.has(a)) return 'It has an amount or a percentage that is not in our facts.';
  let rest = t; for (const re of [AFTER(PERCENT), AFTER(RUPEE), BEFORE]) rest = rest.replace(re, ' ; '); if (rest.search(LOOSE) >= 0) return 'It has an amount or a percentage in words. Write it in digits, as in our facts, or leave it out.';
  for (const part of t.split(/[.!?।\n]+(?=\s|$)/)) if (US.test(part) || namesIn(part, names).length) for (const [said] of part.matchAll(CROWD)) if (!own.includes(said.trim())) return 'It says how many people use us or know us. That is not in our facts, so leave it out.';
  return null;
}
