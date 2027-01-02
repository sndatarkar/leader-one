// What Claude may write to a customer, checked by code: no made-up number, no hurry, promise or boasting, and the right letters. Pure.
// One spelling for the same word: "मुफ़्त" and "मुफ्त", and Devanagari digits as 0 to 9
export const plain = (s) => String(s ?? '').normalize('NFC').replace(/[\u093c\u200b-\u200d\ufeff]/g, '').replace(/[०-९]/g, d => d.charCodeAt(0) - 0x966).replace(/[’‘]/g, "'").toLowerCase();
// A whole word, because "आठवडा" is a week and not eight, and "सहाय्य" is help and not six. after: endings that keep the meaning
const word = (list, after = '') => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(${list.map(w => plain(w)).sort((a, b) => b.length - a.length).join('|')})${after}(?![\\p{L}\\p{M}\\p{N}])`, 'gu');
// "एक" and "one" are left out: they mostly mean "a"
const NUMBER = {
  2: 'दोन दो दोनों दोन्ही two both', 3: 'तीन three', 4: 'चार four', 5: 'पाच पाँच पांच five', 6: 'सहा छह छः छे six', 7: 'सात seven', 8: 'आठ eight', 9: 'नऊ नौ nine', 10: 'दहा दस ten', 11: 'अकरा ग्यारह eleven', 12: 'बारा बारह twelve', 13: 'तेरा तेरह thirteen', 14: 'चौदा चौदह fourteen',
  15: 'पंधरा पंद्रह पन्द्रह fifteen', 16: 'सोळा सोलह sixteen', 17: 'सतरा सत्रह seventeen', 18: 'अठरा अठारह eighteen', 19: 'एकोणीस उन्नीस nineteen', 20: 'वीस बीस twenty', 24: 'चोवीस चौबीस', 25: 'पंचवीस पच्चीस', 30: 'तीस thirty', 40: 'चाळीस चालीस forty', 50: 'पन्नास पचास fifty', 60: 'साठ sixty', 70: 'सत्तर seventy', 75: 'पंच्याहत्तर पचहत्तर', 80: 'ऐंशी अस्सी eighty', 90: 'नव्वद नब्बे ninety',
  100: 'शंभर सौ hundred', 1000: 'हजार thousand', 100000: 'लाख lakh lac', 10000000: 'कोटी करोड़ crore', '%': 'टक्के टक्का प्रतिशत फीसदी percent', half: 'अर्धा अर्धे अर्ध्या आधा आधे आधी half', double: 'दुप्पट दुगुना दुगुने दुगुनी दुगना दुगने दुगनी दोगुना दोगुने दोगुनी double', triple: 'तिप्पट तिगुना तिगुने तिगुनी triple', times: 'गुना गुने गुनी पट', 1.5: 'दीड डेढ़', 2.5: 'अडीच ढाई',
  // never in what we know as a number, so always boasting
  dozens: 'डझनभर दर्जनों dozen dozens', hundreds: 'शेकडो सैकड़ों hundreds', thousands: 'हजारो हजारों हज़ारों thousands', lakhs: 'लाखो लाखों lakhs', crores: 'कोट्यवधी करोड़ों crores millions million',
};
// 21 to 99 in Hindi and in Marathi, in order, with the other ways people write them
const TO_99 = [`इक्कीस बाईस/बाइस तेईस/तेइस चौबीस पच्चीस छब्बीस सत्ताईस/सत्ताइस अट्ठाईस/अठ्ठाईस/अट्ठाइस/अठ्ठाइस/अठाईस/अठाइस उनतीस/उन्तीस तीस इकतीस/इकत्तीस बत्तीस तैंतीस/तेंतीस/तैतीस चौंतीस/चौतीस पैंतीस/पैतीस छत्तीस सैंतीस/सैतीस अड़तीस उनतालीस/उन्तालीस चालीस
    इकतालीस बयालीस तैंतालीस/तैतालीस/तेतालीस चौवालीस/चवालीस/चौंवालीस पैंतालीस/पैतालीस छियालीस सैंतालीस/सैतालीस अड़तालीस उनचास/उन्चास पचास इक्यावन बावन तिरपन/तिरेपन चौवन/चौअन पचपन छप्पन सत्तावन अट्ठावन/अठ्ठावन/अठावन उनसठ साठ
    इकसठ बासठ तिरसठ/तिरेसठ चौंसठ/चौसठ पैंसठ/पैसठ छियासठ सड़सठ/सरसठ अड़सठ उनहत्तर/उनहतर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर/पिचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी/उन्यासी अस्सी
    इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी/सतासी अट्ठासी/अठ्ठासी/अठासी नवासी नब्बे इक्यानवे/इक्यानबे बानवे/बानबे तिरानवे/तिरानबे चौरानवे/चौरानबे पंचानवे/पंचानबे/पचानवे छियानवे/छियानबे सत्तानवे/सत्तानबे अट्ठानवे/अट्ठानबे/अठ्ठानवे/अठानवे निन्यानवे/निन्यानबे`,
  `एकवीस बावीस तेवीस चोवीस पंचवीस सव्वीस सत्तावीस अठ्ठावीस/अट्ठावीस/अठावीस एकोणतीस तीस एकतीस/एकत्तीस बत्तीस तेहेतीस/तेहतीस/तेहत्तीस चौतीस/चौतिस पस्तीस छत्तीस सदतीस/सदोतीस अडतीस एकोणचाळीस चाळीस
    एकेचाळीस/एक्केचाळीस बेचाळीस त्रेचाळीस चव्वेचाळीस पंचेचाळीस सेहेचाळीस/शेहेचाळीस/सेचाळीस सत्तेचाळीस अठ्ठेचाळीस/अट्ठेचाळीस/अठेचाळीस एकोणपन्नास पन्नास एक्कावन्न/एकावन्न बावन्न त्रेपन्न चोपन्न/चौपन्न पंचावन्न छप्पन्न सत्तावन्न अठ्ठावन्न/अट्ठावन्न/अठावन्न एकोणसाठ साठ
    एकसष्ट/एकसष्ठ बासष्ट/बासष्ठ त्रेसष्ट/त्रेसष्ठ चौसष्ट/चौसष्ठ पासष्ट/पासष्ठ सहासष्ट/सहासष्ठ सदुसष्ट/सदुसष्ठ/सदसष्ट अडुसष्ट/अडुसष्ठ/अडसष्ट एकोणसत्तर सत्तर एकाहत्तर बाहत्तर त्र्याहत्तर चौऱ्याहत्तर पंच्याहत्तर शहात्तर सत्याहत्तर/सत्त्याहत्तर अठ्ठ्याहत्तर/अठ्याहत्तर/अठ्ठाहत्तर एकोणऐंशी ऐंशी
    एक्याऐंशी ब्याऐंशी त्र्याऐंशी चौऱ्याऐंशी पंच्याऐंशी शहाऐंशी सत्त्याऐंशी/सत्याऐंशी अठ्ठ्याऐंशी/अठ्याऐंशी एकोणनव्वद नव्वद एक्याण्णव ब्याण्णव त्र्याण्णव चौऱ्याण्णव पंच्याण्णव शहाण्णव सत्त्याण्णव/सत्याण्णव अठ्ठ्याण्णव/अठ्याण्णव नव्याण्णव`]
  .map(list => list.trim().split(/\s+/).map((words, i) => [String(21 + i), words.replaceAll('/', ' ')]));
const VALUE = new Map([...Object.entries(NUMBER), ...TO_99.flat()].flatMap(([n, words]) => words.split(' ').map(w => [plain(w), n])));
// साडेतीन and साढ़े तीन are 3.5, सव्वा दोन is 2.25 and पावणे दोन is 1.75. They are one number, so they stand here as one
const SMALL = [...VALUE].filter(([, n]) => Number.isInteger(Number(n)) && Number(n) < 100);
for (const [more, words] of [[0.5, 'साडे साढ़े'], [0.25, 'सवा सव्वा'], [-0.25, 'पौने पावणे']]) for (const w of words.split(' ')) for (const [small, n] of SMALL) for (const gap of ['', ' ']) VALUE.set(plain(w) + gap + small, String(Number(n) + more));
for (const [n, words] of [[1.25, 'सवा सव्वा'], [0.75, 'पाऊण पौन पौना'], [0.25, 'चौथाई'], ['part', 'साडे साढ़े पौने']]) for (const w of words.split(' ')) VALUE.set(plain(w), String(n));
// "पाव" is bread too, and "पावणे" are guests: a number only before what they are a part of
for (const of of 'किलो लिटर लीटर तास घंटा घंटे टक्का टक्के भाग हिस्सा लाख कोटी'.split(' ')) VALUE.set(`पाव ${of}`, '0.25'); for (const of of 'शंभर हजार लाख कोटी'.split(' ')) VALUE.set(`पावणे ${of}`, 'part');
const WORDS = word([...VALUE.keys()], '(शे|च|ही|जण|जणांनी|पट|वेळा)?');
const asWritten = (words, w) => (String(words).match(/[\p{L}\p{M}\u200b-\u200d]+/gu) ?? []).find(x => plain(x) === w) ?? w;
const other = (m) => !!m[2] && m[2] !== 'च' && m[2] !== 'ही'; // "पस्तीसच" is still 35, but "दोनशे" is not 2
const digits = (s) => (plain(s).match(/\d[\d,.]*/g) || []).map(n => n.replace(/[,.]+$/, '').replace(/,/g, ''));
// How people ask for a moment on the phone. Without a promise in it: "in two minutes" stays refused
const POLITE = new RegExp(['(are you|if you are|you\'re) (free|busy)( right now)?', '(talk|speak) right now', 'best time( is it)? to (call|talk|speak)', '(?<!(in|within|under|just) )two minutes',
  'आप (अभी )?(फ्री|बिजी) हैं', '(आपण|तुम्ही) (आत्ता |आता )?(फ्री|बिझी) आहात', 'दो मिनट(?! (में|मे|के अंदर))', 'दोन (मिनिटं|मिनिटे|मिनिट)(?! मध्ये)'].map(p => `(?<![\\p{L}\\p{M}\\p{N}])(?:${p})(?![\\p{L}\\p{M}\\p{N}])`).join('|'), 'gu');
// What else is right to say of a time: "10:30" is साडेदहा and "1:30 pm" is दीड, and "45 minutes" is पाऊण तास. Only for words, so "4:30" never allows a rating of 4.5
const timesIn = (s) => { const t = plain(s); return [...[...t.matchAll(/(?<![\d.:])(\d{1,2})[:.](15|30|45)(?![\d]|[.:]\d)/g)].flatMap(([, h, m]) => [h, h > 12 ? h - 12 : h].map(x => String(Number(x) + m / 60))), ...(/(?<![\d.:])45 ?(?:min|मिन)/.test(t) ? ['0.75'] : [])]; };
// The numbers in a text with the word each one counts: [['12', 'photo'], ['3', 'post']]
const SMALL_WORD = /^(?:and|for|the|with|from|are|was|were|has|have|that|आणि|और|या|ते|से|में|मध्ये|वर|पर|का|की|के|ला|को|बजे|वाजता)$/u;
const numberOf = (w) => { if (/^\d[\d,]*(?:\.\d+)?$/.test(w)) return w.replace(/,/g, ''); if (w === 'one' || w === 'एक') return '1'; const m = [...w.matchAll(WORDS)][0]; return m && m[0] === w && !other(m) ? VALUE.get(m[1]) : null; };
export const countsIn = (text) => plain(text).split(/[.,;:!?।()\n]+(?=\s|$)|\n/).flatMap(part => { const ws = part.split(/[^\p{L}\p{M}\p{N}.,:]+/u).filter(Boolean); return ws.flatMap((w, i) => { const n = numberOf(w), of = ws[i + 1]; return n !== null && of && of.length > 2 && !SMALL_WORD.test(of) && /^[\p{L}\p{M}]+$/u.test(of) && numberOf(of) === null ? [[n, of.replace(/(?<=[a-z]{3})s$/, '')]] : []; }); });
// "पाच" and "five" are "5"
export const valueOf = (w) => VALUE.get(plain(w));
// The first number that isn't in what we know, as Claude wrote it, or null
export function madeUpNumber(words, known) {
  const text = plain(words).replace(POLITE, ' ');
  const have = new Set(known.flatMap(k => [...digits(k), ...[...plain(k).matchAll(WORDS)].filter(m => !other(m)).map(m => VALUE.get(m[1]))]));
  for (const n of digits(text)) if (!have.has(n)) return n;
  if (/%/.test(text) && !known.some(k => /%/.test(k))) return '%';
  const said = new Set([...have, ...known.flatMap(timesIn)]);
  for (const m of plain(text).matchAll(WORDS)) if (other(m) || !said.has(VALUE.get(m[1]))) return asWritten(words, m[0]);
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
// A note without its web addresses, for what Claude gets: one can hold a secret, or lead to a private page
export const noLinks = (s) => String(s ?? '').replace(/(?:https?:\/\/|www\.)\S+|(?<![\w@.-])(?:[\w-]{1,63}\.)+[a-z]{2,24}\/\S*|(?<![\w@.-])(?:[\w-]{1,63}\.)+(?:com|in|org|net|co|io|app|dev|info|shop|online|site)(?![\w-])/gi, (m) => (/^(?:https?:|www\.)/i.test(m) || /[?=&#%\d]/.test(m) || !/\.[A-Z][a-z]+(?:\/|$)/.test(m) ? '[link]' : m)); // "reels.Photos/videos" and "logo.In March" only lack a space
const letters = (s, re) => (String(s).match(re) || []).length;
// Marathi and Hindi in their own letters, because a person reads it aloud
export const inScript = (text, lang) => { const own = letters(text, /\p{Script=Devanagari}/gu), latin = letters(text, /[A-Za-z]/g); return lang === 'en' ? own === 0 && latin > 0 : own > latin; };
export const countWords = (s) => String(s ?? '').trim().split(/\s+/).filter(Boolean).length;
