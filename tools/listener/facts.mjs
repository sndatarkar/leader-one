// What Claude may say about us on X: our prices and numbers exactly as they stand in the brand's facts, for the same plan, and no boasting. Plain functions.
// ponytail: it looks at words, not at meaning, so it is strict, and a new way of saying a wrong price can still get past it. A person reads every reply after it
const NUMBER = '\\d+(?:,\\d+)*(?:\\.\\d+)?', MANY = '(?:k|thousand|lakhs?|lacs?|crores?|million|hazaar|hazar|hajar|हजार|हज़ार|लाख|कोटी|करोड़)';
const HUNDREDTH = '(?:(?:per|in a|in every|out of(?: a| every)?) ?(?:hundred|100)|taka|टका|शेकडा|sekda|shekda|सौ में(?: से)?|शंभरात|शंभरपैकी)';
const PERCENT = `(?:%|percent(?:age)?s?|per[ -]?cents?|pct|pc|p\\.c\\.?|${HUNDREDTH}|टक्के|टक्का|प्रतिशत|फीसदी|फ़ीसदी|pratishat|takke)`, RUPEE = '(?:₹|rs|inr|rupees?|rupaye|rupaya|rupay|rupiya|रु|रुपये|रुपए|रुपया|रुपयांत|रुपयां(?:चा|चे|ची|ना)?|paise|paisa|पैसे|\\$|€|£|usd|dollars?|/-)';
const MONTH = '(?:monthly|(?:(?:a|per|every|each) ?|/ ?)(?:month|mo)|(?:प्रति|दर) ?(?:महीना|महिना|माह)|महिन्याला)', YEAR = '(?:yearly|annually|(?:(?:a|per|every|each) ?|/ ?)(?:year|yr|annum)|(?:प्रति|दर) ?(?:साल|वर्ष)|वर्षाला)', TIME = `(?:${MONTH}|${YEAR}|(?:(?:per|each) ?|/ ?)(?:booking|session|appointment))`;
const START = '(?<![\\p{L}\\p{M}\\p{N}])', END = '(?![\\p{L}\\p{M}\\p{N}])', unit = (u) => `(?:${u})(?:(?<=[%₹$€£-])|${END})`, word = (w, flags = 'u') => new RegExp(`${START}(?:${w})${END}`, flags);
const NAME = '§'; // stands for each of our brands in the text that is looked at
const US = new RegExp(`${NAME}|${START}(?:(?:we|we're|we've|we'll|we'd|our|ours|us|hum|humne|hamne|a?amhi|hamaa?r\\w*|humaa?r\\w*|a?amch\\w*|हम|हमने|आपण)${END}|हमार[\\p{L}\\p{M}]*|आम्ही[\\p{L}\\p{M}]*|आम्हाला|आमच[\\p{L}\\p{M}]*)`, 'u');
const LITTLE = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|half|zero|no|few|couple|ek|do|teen|tin|char|chaar|paanch|paach|panch|das|daha|एक|दो|दोन|तीन|चार|पांच|पाँच|पाच|छह|सहा|सात|आठ|नौ|नऊ|दस|दहा|बारा|शून्य', LARGE = 'twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakh|lac|crore|million|sau|shambhar|hazaar|hazar|hajar|बीस|वीस|पचास|पन्नास|सौ|शंभर|हजार|हज़ार|लाख|कोटी|करोड़', IN_WORDS = `(?:${LITTLE}|${LARGE})`;
const PEOPLE = '(?:people|users?|customers?|clients?|members?|coach(?:es)?|creators?|freelancers?|professionals?|teachers?|tutors?|trainers?|doctors?|consultants?|therapists?|astrologers?|experts?|hosts?|business(?:es)?|founders?|folks|indians|लोग|लोगों|लोक|लोकं|लोकांनी|ग्राहक|यूजर्स?|कोच|कोचेस|logon?|lok)';
const TIMES = { k: 1e3, thousand: 1e3, hazaar: 1e3, hazar: 1e3, hajar: 1e3, 'हजार': 1e3, 'हज़ार': 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, 'लाख': 1e5, crore: 1e7, crores: 1e7, 'कोटी': 1e7, 'करोड़': 1e7, million: 1e6 };

const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// The digits of every script stand in rows of ten, so a digit is worth as much as there are digits before it in its row
const digit = (c) => { let n = 0; for (let k = c.codePointAt(0) - 1; /\p{Nd}/u.test(String.fromCodePoint(k)); k--) n++; return String(n % 10); };
// One spelling: no letters that can't be seen, small letters, digits as 0 to 9, and our names as one sign
function flat(s, names = []) {
  const plain = (x) => String(x ?? '').normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/\p{Nd}/gu, c => (/\d/.test(c) ? c : digit(c))).replace(/٪/g, '%').replace(/٫/g, '.').replace(/٬/g, ',').replace(/[’‘]/g, "'").replace(/[‐‑‒–—−]/g, '-').replace(/[^\S\n]+/g, ' ').toLowerCase().replace(/\b(rs|no)\. ?(?=\d)/g, '$1 ');
  return names.flat().map(plain).filter(n => n.trim()).sort((a, b) => b.length - a.length).reduce((t, n) => t.replace(new RegExp(`${START}${escaped(n.trim()).replace(/ /g, ' ?')}${/[a-z0-9]$/.test(n.trim()) ? '(?![a-z0-9])' : ''}`, 'gu'), NAME), plain(s));
}
const sentences = (t) => t.split(/[.!?।]+(?=\s|$)|\n+/).filter(x => x.trim());

// ---------- amounts ----------
const value = (n, many) => (n.includes(',') && !/^\d{1,3}(?:,\d{2,3})*,\d{3}(?:\.\d+)?$/.test(n) ? NaN : Number(n.replace(/,/g, '')) * (TIMES[many?.normalize('NFKC')] ?? TIMES[many] ?? 1)); // "1,99" is no number
const RANGE = `(${NUMBER}) ?(${MANY})?(?: ?(?:-|to|or|se|ते) ?(${NUMBER}) ?(${MANY})?)?`;
const AFTER = (u) => new RegExp(`(?<![\\p{L}\\p{N}.,])${RANGE}\\+? ?-? ?${unit(u)}`, 'gu'), BEFORE = new RegExp(`${RUPEE}\\.? ?-? ?${RANGE}`, 'gu'), SHAPES = [['%', AFTER(PERCENT)], ['₹', AFTER(RUPEE)], ['₹', BEFORE], ['₹', AFTER(TIME)]];
const PLAN = /(?<![\p{L}\p{M}\p{N}])(starter|pro|स्टार्टर|प्रो)(?![\p{L}\p{M}\p{N}])/gu, plans = { 'स्टार्टर': 'starter', 'प्रो': 'pro' }, planIn = (s) => [...s.matchAll(PLAN)].map(m => plans[m[1]] ?? m[1]);
const SOLD = word('products?|courses?|memberships?', 'u'), BOOKED = word('appointments?|sessions?|bookings?|calls?', 'u'), thingIn = (s) => (SOLD.test(s) ? 'sold' : BOOKED.test(s) ? 'booked' : null);
// Every amount with its plan, what it is taken from, and for how long: [{ kind, value, plan, thing, time }]
function amounts(t) {
  const out = []; let last = null;
  for (const s of sentences(t)) {
    const found = SHAPES.flatMap(([kind, re]) => [...s.matchAll(re)].map(m => ({ kind, m, from: m.index, to: m.index + m[0].length }))).sort((a, b) => a.from - b.from), all = planIn(s);
    for (const [i, a] of found.entries()) {
      const rest = s.slice(a.to, found.slice(i + 1).find(x => x.from >= a.to)?.from), near = rest.split(/[,;]| and | or | but /)[0], before = s.slice(0, a.from), on = /(?:^|\s)(?:on|with|for|in|under) (?:the |our )?(\S+)/.exec(near.replace(PLAN, '<$1>'))?.[1]?.match(/^<(.+)>/)?.[1];
      const plan = (on && (plans[on] ?? on)) ?? planIn(before).at(-1) ?? all[0] ?? (/^\s*(?:it|this|that|and|takes|plus)\b/.test(s) ? last : null), whole = s.slice(a.from, a.to) + near, time = new RegExp(unit(MONTH), 'u').test(whole) ? 'month' : new RegExp(unit(YEAR), 'u').test(whole) ? 'year' : null;
      for (const [n, many] of [[a.m[1], a.m[2]], [a.m[3], a.m[4]]]) if (n) out.push({ kind: a.kind, value: value(n, many), plan, thing: thingIn(near) ?? thingIn(before), time });
    }
    last = all.at(-1) ?? last;
  }
  return out;
}
// 0%, and what is taken from courses, is only true with its plan and its thing beside it
const fits = (a, f) => a.kind === f.kind && a.value === f.value && (!a.plan || !f.plan || a.plan === f.plan) && (!a.thing || !f.thing || a.thing === f.thing) && (!a.time || !f.time || a.time === f.time) && !(f.thing === 'sold' && a.thing !== 'sold') && !(a.kind === '%' && a.value === 0 && (!a.plan || !a.thing));
const LOOSE = new RegExp(`(?:${START}|(?=[%₹$€£]))(?:%|percent(?:age)?s?|per[ -]?cents?|pct|${HUNDREDTH}|टक्के|टक्का|प्रतिशत|फीसदी|फ़ीसदी|pratishat|takke|₹|inr|rupees?|rupaye|रुपये|रुपए|रुपया|dollars?|[$€£])|${START}${IN_WORDS}(?:[ -]${IN_WORDS}| and)* ?-? ?${unit(`${PERCENT}|${RUPEE}|${MONTH}|${YEAR}`)}|${START}(?:a|an|one|1|two|three) (?:half|third|quarter|fifth|tenth|twentieth|hundredth)s?${END}`, 'gu');

// ---------- "no fee" ----------
const FEE = '(?:fees?|commissions?|charg(?:e|es|ed|ing)|फी|फीस|शुल्क|कमीशन|कमिशन|चार्ज|shulk|kami(?:s|sh)an)', NOT = "(?:no|zero|never|not|don't|doesn't|won't|without|free|nothing|none|कोई|नहीं|नाही|नही|बिना|विना|शून्य|काहीच|काहीही|मुफ्त|मुफ़्त|मोफत|फुकट|फ्री|muft|koi|nahi|nahin|bina|kahich)", FAR = '(?: [\\p{L}\\p{M}\\p{N}\']+){0,4}? ';
const NO_FEE = new RegExp(`${START}(?:${NOT}(?:${FAR}|-)${FEE}|${FEE}(?:${FAR}|-)${NOT}|(?:takes?|costs?|charges?) (?:you )?nothing|(?:completely|totally|fully|always|entirely|100%) free|free (?:forever|for ever|for life|always))${END}`, 'u');
const ABOUT_PRO = /(?:0 ?%|zero|no) commissions? on (?:all )?appointments (?:with|on) (?:the |our )?pro(?![\p{L}\p{N}])/gu;
const FREE = new RegExp(`${NAME} (?:is|are|बिल्कुल|पूरी तरह)?[^,;]{0,12}${START}(?:free|मुफ्त|मुफ़्त|मोफत|फुकट|फ्री|muft)${END}(?! to (?:start|begin|try))`, 'u');

// ---------- how many use us, and how good we are ----------
const BIG = `(?:${NUMBER} ?${MANY}?\\+?|(?:${IN_WORDS}[ -])*(?:${LARGE})|hundreds|thousands|lakhs|crores|millions|dozens|हजारो|हजारों|लाखो|लाखों|शेकडो|सैकड़ों|hazaaron|lakhon)`;
const CROWD = new RegExp(`${START}(${BIG}) ?(?:of )?(?:[\\p{L}\\p{M}]+ ){0,2}${PEOPLE}${END}|${START}(?:trusted|loved|used|chosen|preferred) by${END}[^,;]{0,40}`, 'gu');
const USES = new RegExp(`${START}(?:use|uses|using|used|trusts?|trusted|loves?|loved|chooses?|chose|prefers?|(?:rely|relies|books?|booked|booking) (?:on|with|through|via)) (?:us${END}|${NAME}|our (?:app|tool|page|platform|calendar|link)s?)`, 'u'), ANYBODY = word(`everyone|everybody|(?:half|all|most|many) of|whole|entire|(?:every|all|most|many|${IN_WORDS}|${NUMBER}) (?:[\\p{L}\\p{M}]+ ){0,2}${PEOPLE}`);
const RANK = new RegExp(`${START}(?:(?:number|no|nr|नंबर|क्रमांक) ?-?(?:1|one|वन|एक)|best (?:booking|scheduling|calendar|tool|app|platform|in|for)|top[- ]rated|(?:leading|largest|biggest|most (?:popular|loved|trusted|used))|award[- ]?winning|(?:${NUMBER}|${IN_WORDS})[ -]?stars?|rated ${NUMBER}|${NUMBER} ?/ ?5|सबसे (?:अच्छा|अच्छी|बड़ा|बड़ी)|सर्वोत्तम|सगळ्यात (?:चांगलं|मोठं))${END}|# ?1${END}|[⭐★]`, 'u');

const AMOUNT = 'It has an amount or a percentage that is not in our facts.', CROWDED = 'It says how many people use us or know us. That is not in our facts, so leave it out.';
// Why this can't be said, or null. names: for each of our brands, all its names
export function wrongFacts(text, facts, names) {
  const t = flat(text, names), own = flat(facts, names); if (!US.test(t)) return null; const have = amounts(own);
  for (const a of amounts(t)) if (!have.some(f => fits(a, f))) return have.some(f => f.kind === a.kind && f.value === a.value) ? 'It has an amount or a percentage beside the wrong plan, or without saying what it is for. Write it as it stands in our facts.' : AMOUNT;
  let rest = t; for (const [, re] of SHAPES) rest = rest.replace(re, ' ; '); if (rest.search(LOOSE) >= 0) return 'It has an amount or a percentage in words. Write it in digits, as in our facts, or leave it out.';
  for (const s of sentences(t.replace(ABOUT_PRO, ' ; '))) if (s.split(/[,;]| and | but /).some(part => NO_FEE.test(part)) || (FREE.test(s) && !planIn(s).includes('starter'))) return 'It says that we are free or take no fee. Only Starter is free to start, and 0% is only "on appointments with Pro".';
  for (const s of sentences(t)) if (US.test(s)) {
    for (const [said, big] of s.matchAll(CROWD)) if (!(big && /^\d+(?:\.\d+)?$/.test(big) && Number(big) < 20) && !own.includes(said.trim())) return CROWDED;
    if (USES.test(s) && ANYBODY.test(s) && !own.includes(s.trim())) return CROWDED; const rank = RANK.exec(s)?.[0]; if (rank && !own.includes(rank)) return 'It says how good or how well known we are. That is not in our facts, so leave it out.';
  }
  return null;
}
