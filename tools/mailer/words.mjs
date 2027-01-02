// What may stand in an answer that Claude suggests to a customer's reply. When in doubt it is refused: a person can still write it. Pure.
import { plain, madeUpNumber, pushy, LINK, inScript, countWords } from '../../base/words.mjs';
import { flat, GUILT, SIGN_OFF, noise } from '../../base/writing.mjs';
import { hidePeople } from '../../base/text.mjs';
import { hide } from './hide.mjs';
import { meaningOf, MEANINGS } from './meaning.mjs';

// The owner approved these three sentences on 1 January 2027. Change one only with their yes
export const CHECK = { en: 'I will check this and write to you.', hi: 'हम यह देखकर आपको लिखेंगे।', mr: 'आम्ही हे तपासून तुम्हाला लिहू.' }; // "we" in Hindi and Marathi, because "I" would say whether a man or a woman writes
export const LANGUAGES = ['mr', 'hi', 'en'];
export const withCheck = (text, language) => `${text}\n\n${CHECK[language]}`;

// Whole words only, so "Monica", "payal" and "आजोबा" pass. All of it runs on plain text: small letters, no nukta, digits 0 to 9
const L = '[\\p{L}\\p{M}\\p{N}]', START = `(?<!${L})`, END = `(?!${L})`;
const whole = (words, ends = '') => new RegExp(`${START}(?:${words.trim().split(/\s+/).map(plain).join('|')})${ends}${END}`, 'u');
// Any ending fits a long stem. A short one takes only these, because "दर" is a rate and "दरवाजा" is a door
const ANY = '[\\p{L}\\p{M}]*', CASE = '(?:(?:ां?)?(?:चा|ची|चे|चं|च्या|ला|ने|नी|शे|साठी|पर्यंत|पासून|मध्ये|बद्दल|नंतर|पूर्वी|भर|भरात|अखेर)|ां?त)?(?:च|ही)?';

const NUMBERS = [
  // Numbers that base/words.mjs doesn't have: 21 to 99 in Hindi and Marathi. From 40 on most share an ending, which also catches rare spellings
  new RegExp(`${START}${ANY}(?:ालीस|चाळीस|सठ|सष्ट|सष्ठ|हत्तर|हात्तर|ऐंशी|ण्णव|ानवे|ानबे)${CASE}${END}`, 'u'),
  whole(`इक्कीस बाईस बाइस तेईस तेइस छब्बीस सत्ताईस सत्ताइस अट्ठाईस अठ्ठाईस अट्ठाइस अठ्ठाइस अठाईस अठाइस उनतीस उन्तीस इकतीस इकत्तीस बत्तीस तैंतीस तेंतीस तैतीस चौंतीस चौतीस पैंतीस पैतीस छत्तीस सैंतीस सैतीस अड़तीस
    उनचास उन्चास इक्यावन बावन तिरपन तिरेपन चौवन चौअन पचपन छप्पन सत्तावन अट्ठावन अठ्ठावन अठावन उनासी उन्यासी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी सतासी अट्ठासी अठ्ठासी अठासी नवासी
    एकवीस बावीस तेवीस सव्वीस सत्तावीस अठ्ठावीस अट्ठावीस अठावीस एकोणतीस एकतीस एकत्तीस तेहेतीस तेहतीस तेहत्तीस चौतिस पस्तीस सदतीस सदोतीस अडतीस एकोणपन्नास
    एक्कावन्न एकावन्न बावन्न त्रेपन्न चोपन्न पंचावन्न छप्पन्न सत्तावन्न अठ्ठावन्न अट्ठावन्न अठावन्न एकोणसाठ एकोणसत्तर एकोणनव्वद उन्नासी
    हजार लाख कोटी दोनदा तीनदा तीनों चारों पांचों पाँचों सातों आठों दसों सवा सव्वा पौने पाऊण दर्जन टक्के टक्का`, CASE),
  // The ones base does have, with an ending or joined: "चारला", "दोनशेपर्यंत", "दोनतीन"
  new RegExp(`${START}(?:दोन|तीन|चार|पाच|सहा|सात|आठ|नऊ|दहा|अकरा|बारा|तेरा|चौदा|पंधरा|सोळा|सतरा|अठरा|एकोणीस|वीस|चोवीस|पंचवीस|तीस|पन्नास|साठ|सत्तर|नव्वद|शंभर)+(?:शे|[ेए]क)?${CASE}${END}`, 'u'),
  whole('साडे साढे पावणे दोघ तिघ चौघ टक्क्य टक्केवारी डझन', ANY),
];
// Is this one word a number that base/words.mjs doesn't know? No number has more than 40 letters, and on a very long word the patterns are slow
export const isRareNumber = (word) => word.length <= 40 && !madeUpNumber(word, []) && NUMBERS.some(re => re.test(plain(word)));
const BANNED = [
  /[\p{N}%\p{Sc}]/u,
  ...NUMBERS, whole('twice thrice zero'),
  // Money
  whole('price pricing priced cost costing costly rupee rs inr paisa paise fee charge charged charging payment pay paid paying advance budget amount rate money gst tax taxes bill billing invoice dollar rupaye rupye rupaya hazar hazaar hajar muft', 's?'),
  whole('किंमत किमत कीमत रुपय रुपए रुपै रूपय रूपए पैसे पैसा पैसो पैशा खर्च शुल्क निःशुल्क निशुल्क विनाशुल्क विनामूल्य बजेट बजट पेमेंट पेमेन्ट भुगतान रक्कम रकम ॲडव्हान्स अॅडव्हान्स ऍडव्हान्स एडवांस अडवांस आगाऊ चार्ज जीएसटी', ANY),
  whole('दाम दामों दर दरें दरों भाव भावों फी फीस रु रू रेट टैक्स टॅक्स मूल्य बिल बिलों', CASE),
  // Days and times
  whole('monday tuesday wednesday thursday friday saturday sunday mon tue tues wed thu thur thurs fri sat sun today tomorrow tonight day week weekend month year hour minute morning afternoon evening night deadline delivery deliveries daily weekly monthly yearly hourly seconds sec min hr noon midnight fortnight quarter instantly soon shortly asap kal aaj parso udya', 's?'),
  whole('सोमवार मंगळवार मंगलवार बुधवार गुरुवार गुरूवार बृहस्पतिवार शुक्रवार शनिवार रविवार इतवार दिवस आठवड हफ्त हप्त सप्ताह महिन महीना महीने महीनो घंटा घंटे घंटो घंट्या मिनिट मिनीट मिनट सकाळ दुपार संध्याकाळ सुबह दोपहर रात्र लवकर जल्द शीघ्र पटकन तातडी मुदत तारीख तारख सेकंड सेकंद सेकेंड दिवश पंधरवड दरवर्ष यावर्ष दरमहिन दरआठवड वीकेंड डेडलाइन डिलिव्हरी डिलीवरी डिलिवरी', ANY),
  whole('आज उद्या परवा कल परसों परसो दिन दिनों वर्ष वर्षे वर्षं वर्षों साल सालों तास शाम रात रातों रोज रोजाना काल दररोज दरमहा', CASE), whole('सोम मंगल बुध गुरु गुरू शुक्र शनि रवि', '\\s+को'), // "मंगल जी" is a name
  // Months. "May" is looked at on its own below
  whole('january february march april june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec'),
  whole('जनवरी फरवरी अप्रैल जुलाई अगस्त सितंबर सितम्बर अक्टूबर अक्तूबर नवंबर नवम्बर दिसंबर दिसम्बर जानेवारी फेब्रुवारी मार्च एप्रिल जुलै ऑगस्ट सप्टेंबर ऑक्टोबर नोव्हेंबर डिसेंबर', ANY),
  whole('जून मई', CASE), whole('मे मेमध्ये मेच्या मेपर्यंत मेपासून मेअखेर'), // "मेला" is a fair
  /(?<![\p{L}\p{N}])(?:in|by|until|till|before|after|since|early|mid|late|next|end of)[\s-]+may(?![\p{L}\p{N}])/u,
  // Promises
  whole('promise promises promised guarantee guaranteed assure assured assurance definitely certainly surely commit commitment committed pakka'),
  /(?<![\p{L}\p{N}])(?:i|we|team)(?:\s+will|\s+shall|'ll)(?![\p{L}\p{N}])/u, /(?:(?<![\p{L}\p{N}])will|(?<![\p{L}\p{N}])shall|'ll)\s+be\s+(?:\p{L}+\s+)?(?:ready|done|sent|delivered)(?![\p{L}\p{N}])/u,
  /(?:(?<![\p{L}\p{N}])(?:am|are|is)|'m|'re|'s)\s+going\s+to(?![\p{L}\p{N}])/u,
  whole('निश्चित सुनिश्चित यकीन नक्की खात्री आश्वासन', ANY), whole('वादा वादे वचन', CASE), whole('जरूर जरुर पक्की पक्के'), // not with endings: "जरूरत" is a need
  // "I will" and "we will" are in the ending of the verb
  new RegExp(`${START}${ANY}[ऊू][ंँ]ग[ाी]${END}`, 'u'),
  // Hindi often leaves "we" out ("भेज देंगे"), so it is refused unless "आप" does it. "आपको" and "आप को" are no doer, and a later "हम" takes over. चाहेंगे is "would like to", and a verb right up to a "?" asks: "भेज देंगे, ठीक है?" doesn't
  new RegExp(`${START}(?<!${START}आप(?:लोग)?${END}(?!\\s+(?:सब\\s*|सभी\\s*)?(?:को|से|का|के|की|तक|पर|में)${END})(?:(?!${START}हम(?:लोग|सब)?${END})[^।.!?\\n])*)(?!चाहे[ंँ]ग)${ANY}[ेएो][ंँ]ग[ेी]${END}(?![^।.!?\\n,]*\\?)`, 'u'),
  new RegExp(`${START}(?:हम(?:लोग|सब)?|मैं)${END}[^।.!?\\n]*?(?<word>${START}${ANY}ने\\s*वाल[ेाी])\\s+ह(?:ैं|ू[ंँ])${END}`, 'u'), // "भेजने वाले हैं", about to send
  // After "मी" and "आम्ही". The words that are left out aren't verbs
  new RegExp(`${START}(?:मी|आम्ही)(?:च|ही)?${END}[^।.!?\\n]*?(?<word>${START}${ANY}णार)${END}`, 'u'),
  new RegExp(`${START}मी(?:च|ही)?${END}[^।.!?\\n]*?(?<word>${START}(?!(?:नितीन|जतीन|नवीन|मशीन|जमीन|प्राचीन|रंगीन|शौकीन|तल्लीन|विलीन|अधीन|स्वाधीन|शालीन|मलीन|चीन|सीन|स्क्रीन|ग्रीन|क्लीन|रुटीन|कॅन्टीन|नमकीन|डिझाईन|डिजाईन|साईन|फाईन|${ANY}लाईन|पेन|ट्रेन|चेन|मेन)${END})${ANY}(?:ईन|ेन|[क-ह]ीन)च?)${END}`, 'u'),
  // "करू शकतो" is "can", "करू इच्छितो" is "would like to", "करू का" and "करू?" ask
  new RegExp(`${START}आम्ही(?:च|ही)?${END}[^।.!?\\n]*?(?<word>${START}(?!(?:सुरू|चालू|लागू|वस्तू|बाजू|मेनू|हळू|हळूहळू|भाऊ|बंधू|हेतू|गुरू|हिंदू|लघू|धातू)च?${END})${ANY}[ूऊ]च?)${END}(?!\\s*\\?|\\s+(?:शक|इच्छ|का${END}))`, 'u'),
];
// "May" in the middle of a sentence, in the letters Claude wrote. "May I" asks
const MAY = /(?<=[^\s.!?:।][ \t]+["'“‘(]*)M(?:ay|AY)(?![\p{L}\p{N}])(?!\s+(?:I|we)\b)/u;
const banned = (text) => {
  const t = plain(text);
  for (const re of BANNED) { const m = t.match(re); if (m) return m.groups?.word ?? m[0]; }
  // Each word alone, because in a whole text "two minutes" may pass
  return (t.match(new RegExp(`${L}+`, 'gu')) || []).find(w => madeUpNumber(w, [])) ?? text.match(MAY)?.[0];
};
const SITE = /[a-z0-9-]\.[a-z]{2,}/i; // also the ones LINK doesn't know, such as sample.shop
export const SIGNED = /\n\s*(सादर|भवदीय|धन्यवाद|आपला|आपली|आपका|आपकी)[\s,]*\n[^\n]{0,60}$/; // as SIGN_OFF, in Hindi and Marathi

const TOO_LONG = 'Write 3 to 90 words, in at most 1,000 letters.';
function wrongText(text) {
  const n = countWords(text);
  if (n < 3 || n > 90) return `Write 3 to 90 words. This has ${n}.`;
  if (/[[\]]/.test(text)) return 'Take out the square brackets. Leave no gap to fill in.';
  if (hidePeople(text) !== text) return 'Take out the phone number or email address.';
  if (LINK.test(text) || SITE.test(text)) return 'Take out the link.';
  if (SIGN_OFF.test(text) || SIGNED.test(text)) return 'Take out the sign-off.';
  const guilt = text.match(GUILT)?.[0];
  if (guilt) return `Take out "${guilt}". Don't make them feel guilty.`;
  const word = banned(text);
  if (word) return `Take out "${word}". Name no price, day, month, time or promise. If they ask about one, set must_check.`;
  const push = pushy(text.replace(/\bfeel free to (?=(ask|write|call|reply|tell|contact|share|send)\b)/gi, '')); // an invitation, not a gift
  if (push) return `Take out "${push}". No hurry, offer or boasting.`;
  return noise(text) || null;
}

// A sentence that says what to fix, or null. theySaid: what the customer wrote
export function wrongAnswer({ text, english, language }, theySaid) {
  if (!LANGUAGES.includes(language)) return 'The language is mr, hi or en.';
  const own = String(text ?? ''), meaning = String(english ?? '');
  // Before any pattern runs: on a long text without spaces they take minutes
  if (own.length > 1000) return TOO_LONG;
  if (language !== 'en' && meaning.length > 1000) return `English meaning: ${TOO_LONG}`;
  const letters = (s, lang) => inScript(s, lang) && !/[^\P{L}\p{Script=Latin}\p{Script=Devanagari}]/u.test(s); // in a third script no word would be checked
  if (!letters(own, language)) return language === 'en' ? 'Write English in English letters.' : 'Write Hindi and Marathi in Devanagari letters.';
  if (language === 'en' && inScript(theySaid, 'mr')) return 'They wrote in Hindi or Marathi. Answer in their language.';
  const wrong = wrongText(own);
  if (wrong || language === 'en') return wrong;
  const wrongMeaning = letters(meaning, 'en') ? wrongText(meaning) : 'Say in English, in English letters, what the answer says.';
  return wrongMeaning && `English meaning: ${wrongMeaning}`;
}

// The same for what a reply means: one of ours, and shown by words that stand in the reply. Claude saw it with the numbers hidden, so it is compared like that
export function wrongMeaning({ meaning, meaningWords, answerNeeded }, theySaid) {
  const m = meaningOf(meaning), words = typeof meaningWords === 'string' ? flat(hide(meaningWords)) : '';
  if (!m) return `meaning is one of: ${MEANINGS.map(x => x.id).join(', ')}.`;
  if (!words || meaningWords.length > 300 || !flat(hide(theySaid)).includes(words)) return 'Copy meaning_words exactly from they_said, in at most 300 letters.';
  return answerNeeded && !m.answer ? `For "${m.id}" nothing is written: answer_needed must be false, with the reason.` : null;
}
