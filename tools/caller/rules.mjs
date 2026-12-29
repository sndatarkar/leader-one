// Caller's rules: the results and what each one does, calling days and hours, and what Claude may write. Pure: no database,
// clock or network. The browser loads this file too.
const DAY = 86_400_000, INDIA = 5.5 * 3_600_000, india = (ts) => new Date(ts + INDIA), startOfDay = (ts) => Math.floor((ts + INDIA) / DAY) * DAY - INDIA; // India has no summer time

// In the order of the buttons. days: when they come back on the list. stop: Mailer writes nothing more by itself. status: only ever forward
export const RESULTS = [
  { id: 'interested', name: 'Interested', key: '1', stop: true, status: 'interested' },
  { id: 'details', name: 'Send details', key: '2', stop: true, status: 'contacted', days: 3 },
  { id: 'back', name: 'Call back', key: '3', stop: true, status: 'contacted' },
  { id: 'later', name: 'Not now', key: '4', stop: true, status: 'contacted', days: 30 },
  { id: 'no', name: 'Not interested', key: '5', stop: true, status: 'lost' },
  { id: 'no_answer', name: 'No answer', key: '6' },
  { id: 'wrong', name: 'Wrong number', key: '7' },
  { id: 'never', name: 'Never contact', stop: true, status: 'lost' },
];
export const UNANSWERED = ['no_answer', 'wrong'], TRIES = 3;

// ---------- days and hours ----------
export const HOURS = { days: [1, 2, 3, 4, 5, 6], start: 10, end: 19 }; // Monday to Saturday
const calling = (ts, { days }) => days.includes(india(ts).getUTCDay());
// The start of that day, or of the first calling day after it
export function callingDay(ts, hours = HOURS) { let d = startOfDay(ts); for (let i = 0; i < 7 && !calling(d, hours); i++) d += DAY; return d; }
export const openNow = (ts, hours = HOURS) => calling(ts, hours) && india(ts).getUTCHours() >= hours.start && india(ts).getUTCHours() < hours.end;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const clock = (h, m = 0) => `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
export function startsAgain(ts, hours = HOURS) {
  const today = startOfDay(ts), d = callingDay(india(ts).getUTCHours() < hours.start ? ts : ts + DAY, hours);
  return `Calls start again ${d === today ? '' : d === today + DAY ? 'tomorrow ' : `on ${DAYS[india(d).getUTCDay()]} `}at ${clock(hours.start)}`;
}
export function sayWhen(ts, when, now) {
  const d = india(ts), days = Math.round((startOfDay(ts) - startOfDay(now)) / DAY), day = days === 0 ? 'today' : days === 1 ? 'tomorrow' : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  return when === 'day' ? day : `${day}, ${clock(d.getUTCHours(), d.getUTCMinutes())}`;
}
// Sunday belongs to the week before it
export const weekStart = (ts) => { const d = startOfDay(ts); return d - ((india(d).getUTCDay() + 6) % 7) * DAY; };
export { startOfDay, DAY };

// ---------- words ----------
export const LANGUAGES = ['mr', 'hi', 'en'], LANGUAGE = { mr: 'Marathi', hi: 'Hindi', en: 'English' };
export const fillIn = (text, { name, brand }) => String(text ?? '').replace(/\{(name|brand)\}/g, (_, k) => (k === 'name' ? name : brand) ?? '');
// The owner may write their own in Settings
export const STANDARD = {
  say: {
    mr: 'नमस्कार, {brand} कडून बोलत आहे.\n{name} बद्दल थोडं बोलायचं होतं. आत्ता बोलायला वेळ आहे का?',
    hi: 'नमस्ते, {brand} से बात कर रहे हैं।\n{name} के बारे में थोड़ी बात करनी थी। क्या अभी बात कर सकते हैं?',
    en: 'Hello, this is {brand}.\nWe wanted to talk about {name}. Is this a good time?',
  },
  message: {
    mr: 'नमस्कार, {brand} कडून संदेश. {name} बद्दल आमच्याशी बोलल्याबद्दल धन्यवाद. तुम्हाला काय माहिती हवी आहे ते इथे लिहा, आम्ही पाठवतो.',
    hi: 'नमस्ते, {brand} की ओर से संदेश। {name} के बारे में हमसे बात करने के लिए धन्यवाद। आपको क्या जानकारी चाहिए, यहाँ लिखिए, हम भेज देंगे।',
    en: 'Hello, this is {brand}. Thank you for talking to us about {name}. Write here what you would like to know, and we will send it.',
  },
};

// ---------- what Claude may write ----------
// One spelling for the same word: "मुफ़्त" and "मुफ्त", and Devanagari digits as 0 to 9
const plain = (s) => String(s ?? '').normalize('NFC').replace(/[\u093c\u200b-\u200d\ufeff]/g, '').replace(/[०-९]/g, d => d.charCodeAt(0) - 0x966).replace(/[’‘]/g, "'").toLowerCase();
// A whole word, because "आठवडा" is a week and not eight, and "सहाय्य" is help and not six. after: endings that keep the meaning
const word = (list, after = '') => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(${list.map(w => plain(w)).sort((a, b) => b.length - a.length).join('|')})${after}(?![\\p{L}\\p{M}\\p{N}])`, 'gu');
// "एक" and "one" are left out: they mostly mean "a"
const NUMBER = {
  2: 'दोन दो दोनों दोन्ही two both', 3: 'तीन three', 4: 'चार four', 5: 'पाच पाँच पांच five', 6: 'सहा छह छः छे six', 7: 'सात seven', 8: 'आठ eight', 9: 'नऊ नौ nine', 10: 'दहा दस ten', 11: 'अकरा ग्यारह eleven', 12: 'बारा बारह twelve', 13: 'तेरा तेरह thirteen', 14: 'चौदा चौदह fourteen',
  15: 'पंधरा पंद्रह पन्द्रह fifteen', 16: 'सोळा सोलह sixteen', 17: 'सतरा सत्रह seventeen', 18: 'अठरा अठारह eighteen', 19: 'एकोणीस उन्नीस nineteen', 20: 'वीस बीस twenty', 24: 'चोवीस चौबीस', 25: 'पंचवीस पच्चीस', 30: 'तीस thirty', 40: 'चाळीस चालीस forty', 50: 'पन्नास पचास fifty', 60: 'साठ sixty', 70: 'सत्तर seventy', 75: 'पंच्याहत्तर पचहत्तर', 80: 'ऐंशी अस्सी eighty', 90: 'नव्वद नब्बे ninety',
  100: 'शंभर सौ hundred', 1000: 'हजार thousand', 100000: 'लाख lakh lac', 10000000: 'कोटी करोड़ crore', '%': 'टक्के टक्का प्रतिशत फीसदी percent', half: 'अर्धा अर्धे अर्ध्या आधा आधे आधी half', double: 'दुप्पट दुगुना दोगुना double', triple: 'तिप्पट तिगुना triple', 1.5: 'दीड डेढ़', 2.5: 'अडीच ढाई',
  // never in what we know as a number, so always boasting
  dozens: 'डझनभर दर्जनों dozen dozens', hundreds: 'शेकडो सैकड़ों hundreds', thousands: 'हजारो हजारों हज़ारों thousands', lakhs: 'लाखो लाखों lakhs', crores: 'कोट्यवधी करोड़ों crores millions million',
};
const VALUE = new Map(Object.entries(NUMBER).flatMap(([n, words]) => words.split(' ').map(w => [plain(w), n]))), WORDS = word([...VALUE.keys()], '(शे|च|ही|जण|जणांनी|पट|वेळा)?');
const digits = (s) => (plain(s).match(/\d[\d,.]*/g) || []).map(n => n.replace(/[,.]+$/, '').replace(/,/g, ''));
// How people ask for a moment on the phone. Without a promise in it: "in two minutes" stays refused
const POLITE = new RegExp(['(are you|if you are|you\'re) (free|busy)( right now)?', '(talk|speak) right now', 'best time( is it)? to (call|talk|speak)', '(?<!(in|within|under|just) )two minutes',
  'आप (अभी )?(फ्री|बिजी) हैं', '(आपण|तुम्ही) (आत्ता |आता )?(फ्री|बिझी) आहात', 'दो मिनट(?! (में|मे|के अंदर))', 'दोन (मिनिटं|मिनिटे|मिनिट)(?! मध्ये)'].map(p => `(?<![\\p{L}\\p{M}\\p{N}])(?:${p})(?![\\p{L}\\p{M}\\p{N}])`).join('|'), 'gu');
// The first number that isn't in what we know, as Claude wrote it, or null
export function madeUpNumber(words, known) {
  const text = plain(words).replace(POLITE, ' ');
  const have = new Set(known.flatMap(k => [...digits(k), ...[...plain(k).matchAll(WORDS)].filter(m => !m[2]).map(m => VALUE.get(m[1]))]));
  for (const n of digits(text)) if (!have.has(n)) return n;
  if (/%/.test(text) && !known.some(k => /%/.test(k))) return '%';
  for (const m of plain(text).matchAll(WORDS)) if (m[2] || !have.has(VALUE.get(m[1]))) return m[0];
  return null;
}
// Hurry, promises, gifts and boasting. Only the owner decides about a price or an offer
const PUSHY = [
  word(`ताबडतोब लगेच त्वरित आजच घाई ऑफर सवलत डिस्काउंट मोफत फुकट फ्री हमी हमखास खात्रीशीर गॅरंटी गॅरेंटी सर्वोत्तम सर्वोत्कृष्ट मर्यादित ऑफर्स सवलतीत सवलती स्वस्त स्वस्तात`.split(' '), '(चा|ची|चे|च)?'), word(['शेवटची संधी', 'संधी सोडू नका', 'संधी गमावू नका', 'नंबर वन', 'नंबर एक', 'क्रमांक एक', 'फक्त आज', 'खात्री देतो', 'खात्री देते', 'खात्री देतात']),
  word(`तुरंत फौरन ऑफर छूट डिस्काउंट मुफ्त मुफ्त फ्री गारंटी गारन्टी गैरंटी पक्का सर्वश्रेष्ठ बेहतरीन शानदार सीमित ऑफर्स गारंटीड सस्ता सस्ती सस्ते`.split(' ')), word(['अभी के अभी', 'आज ही', 'आखिरी मौका', 'मौका न गंवाएं', 'मौका मत', 'जल्दी करें', 'जल्दी कीजिए', 'सबसे अच्छा', 'सबसे अच्छी', 'सबसे अच्छे', 'नंबर वन', 'नंबर एक', 'सिर्फ आज']),
  word(`free guarantee guaranteed discount hurry urgent urgently immediately offer offers best amazing unbeatable exclusive limited discounts discounted guarantees cheap cheaper cheapest`.split(' ')), word(['last chance', 'act now', 'today only', 'only today', 'number one', 'no. 1', 'no.1', 'no 1', '#1', 'special price', 'lowest price', "don't miss", 'do not miss', 'right now']),
  /!/gu,
];
export function pushy(text) { const t = plain(text).replace(POLITE, ' '); for (const re of PUSHY) { const m = t.match(re); if (m) return m[0]; } return null; }
export const LINK = /https?:|www\.|\b[\w-]{1,63}\.(com|in|org|net|co|io|app|dev)\b/i;
const letters = (s, re) => (String(s).match(re) || []).length;
// Marathi and Hindi in their own letters, because a person reads it aloud
export const inScript = (text, lang) => { const own = letters(text, /\p{Script=Devanagari}/gu), latin = letters(text, /[A-Za-z]/g); return lang === 'en' ? own === 0 && latin > 0 : own > latin; };
export const countWords = (s) => String(s ?? '').trim().split(/\s+/).filter(Boolean).length;
