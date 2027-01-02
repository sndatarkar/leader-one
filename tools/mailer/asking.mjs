// Does a customer ask to be called now? Only then may the agent put a call in Today. Pure.
// It knows a few plain ways to ask, in English, Hindi and Marathi, also in English letters, with nothing behind them but a number or a time today or tomorrow.
// Everything else is no: a person reads the reply anyway, and a call to someone who said "don't", or who meant their own customers, can't be taken back.
import { plain } from '../../base/words.mjs';

const words = (list) => list.trim().split(/\s*\|\s*/).map(w => plain(w)).sort((a, b) => b.length - a.length).join('|');
const L = '[\\p{L}\\p{M}\\p{N}]', whole = (s) => `(?<!${L})(?:${s})(?!${L})`;
// One of these anywhere in the reply, also far away from the asking, and nothing is added
const NO = new RegExp(`n't(?!${L})|(?<!${L})(?:नको|नका|नाही|नहीं|नही|नये|बंद|टाळ|nahi|nahee|nako|naka|unsubscri)|${whole(words(`no|not|never|none|nobody|nothing|stop|stopped|avoid|dont|cant|wont|didnt|doesnt|shouldnt|hate|unwelcome|already|without|unless|if|instead|useless|refuse|remove|cancel|wrong number|report|complain|complaint|police|spam|scam|fraud|legal|lawyer|court|harass|harassment
  |न|ना|मत|बिना|बिल्कुल|अगर|यदि|जर|na|nai|nahin|nhi|nhin|nay|naye|nka|nko|mat|mut|band|bandh|bina|agar|jar|tala`))}`, 'u');
// A day that is not today or tomorrow, anywhere in the reply: a month, next week, in ten days. "May" is a month only beside a day, or after "in" and the like
const LATER = new RegExp(`${whole(words(`january|february|march|april|june|july|august|september|october|november|december|jan|feb|apr|jun|jul|aug|sep|sept|oct|nov|dec|janvari|farvari|aprail|sitambar|aktubar|navambar|disambar
  |जनवरी|जानेवारी|फरवरी|फेब्रुवारी|मार्च|अप्रैल|एप्रिल|मई|जून|जुलाई|जुलै|अगस्त|ऑगस्ट|सितंबर|सितम्बर|सप्टेंबर|अक्टूबर|अक्तूबर|ऑक्टोबर|नवंबर|नवम्बर|नोव्हेंबर|दिसंबर|दिसम्बर|डिसेंबर`))}|(?<!${L})(?:in|on|by|from|of|till|until|after|before|since|mid) may(?!${L})|(?<!${L})may \\d|\\d(?:st|nd|rd|th)? may(?!${L})
  |(?<!${L})next (?:week|month|year|quarter)|(?<!${L})(?:after|in|within) (?:\\S+ ){1,3}(?:day|week|month|year)s?(?!${L})|(?<!${L})(?:day|week|month|year)s? (?:later|after|from now)(?!${L})
  |(?<!${L})(?:अगले|अगली|अगला|पुढच्या|पुढील|पुढचा|agle|agli|agla|pudhchya|pudhil) |(?:दिन|दिनों|हफ्ते|हफ्तों|महीने|महीनों|साल|din|dino|hafte|mahine|saal) (?:के |ke )?(?:बाद|baad|bad)(?!${L})|(?:दिवसांनी|दिवसांनंतर|आठवड्यांनी|आठवड्यानंतर|आठवड्याने|महिन्यांनी|महिन्यानंतर|महिन्याने|divsani|mahinyani)`.replace(/\n\s*/g, ''), 'u');
// "on this no. 90000 10001" names a number
const NUMBER_SIGN = /(?<![\p{L}\p{M}\p{N}])no\s?[.:]?\s?(?=\+?\d|\[)/gu;

// What may stand before the asking, in the same part of a sentence
const FIRST = { en: 'hi|hello|hey|dear sir|sir|madam|yes|ok|okay|sure|great|thanks|thank you|so|then|just|please|pls|plz|kindly',
  hi: 'क्या|kya|जी|हां|हाँ|नमस्ते|नमस्कार|धन्यवाद|कृपया|कृपा करके|प्लीज|तो|आप|मुझे|मुझको|हमें|हमको|एक बार|आज|कल|अभी|सुबह|दोपहर को|शाम को|इस नंबर पर|ji|haan|han|namaste|dhanyavad|kripya|krupya|aap|mujhe|muje|mujhko|hame|hamein|hume|humein|humko|ek bar|ek baar|aaj|aj|kal|abhi|subah|sham ko|shaam ko|please|pls|plz',
  mr: 'हो|नमस्कार|धन्यवाद|कृपया|प्लीज|तुम्ही|आपण|मला|आम्हाला|एकदा|आज|उद्या|आत्ता|सकाळी|दुपारी|संध्याकाळी|या नंबरवर|ho|namaskar|krupaya|krupya|tumhi|aapan|apan|mala|amhala|aamhala|ekda|aaj|aj|udya|atta|sakali|dupari|sandhyakali|please|pls|plz' };
// What may follow it, up to the end of the part: politeness, their number, and a time today or tomorrow. So not "call me next month", "call me a taxi" or "a call back button".
// "on 15" is a day, and "after 6 months" is later
const REST = `(?: (?:${words(`back|please|pls|plz|kindly|sir|madam|ji|now|today|tonight|tomorrow|morning|evening|afternoon|directly|anytime|any time|on|at|around|by|between|or|to|after|before|in|the|this|my|number|phone|mobile|whatsapp|am|pm|a m|p m
  |आज|कल|उद्या|अभी|आत्ता|सुबह|शाम|दोपहर|सकाळी|दुपारी|संध्याकाळी|को|बजे|वाजता|के बाद|नंतर|जी|सर|प्लीज|पर|इस|या|नंबर|नंबरवर|aaj|aj|kal|udya|abhi|atta|subah|sham|shaam|sakali|dupari|sandhyakali|ko|baje|vajta|ke baad|nantar|par|pe|is|ya numbervar`)}|(?<!on |on the )\\d{1,2}(?:[:.]\\d\\d)?(?: ?[ap]m)?|\\+?\\d[\\d -]{5,}\\d|\\[(?:number|phone)\\]))*$`;
const PHONE = 'call|phone|ring', THEIR = 'फोन|कॉल|phone|fone|call', ASKED = '(?:please |pls |plz |kindly )';
// "Call us on ..." alone stands under every second email, so "us" needs a please, or a question
const ASK = { en: `(?:can|could|would|will) you ${ASKED}?(?:${PHONE}) (?:me|us)|(?:you can|you may) (?:${PHONE}) me|(?:${PHONE}) me|(?<=(?:please|pls|plz|kindly) )(?:${PHONE})(?: us)?|(?<=(?:please|pls|plz|kindly) )give (?:us )?a (?:${PHONE})|give me a (?:${PHONE})|(?:can|could) we (?:have a call|talk on (?:the )?phone|speak on (?:the )?phone)|(?:i |we )?(?:want|need|would like) (?:a call|your call|you to call(?: me| us)?)`,
  hi: `(?:${THEIR}) (?:${words('करें|करे|करो|करिए|करिये|कीजिए|कीजिये|कीजिएगा|करिएगा|करना|कर दें|कर दो|कर दीजिए|कर लीजिए|कर सकते हैं|कर सकते हो|karen|karein|kare|karo|kro|kariye|karie|kijiye|kijiyega|karna|kar do|kardo|kar dijiye|kar lijiye|kar sakte hain|kar sakte ho')})`,
  mr: `(?:${THEIR}) (?:${words('करा|करावा|करा ना|कराल का|करू शकता का|करू शकाल का|करता का|द्या|kara|karaa|karava|karal ka|karu shakta ka|karu shakal ka|karta ka|dya')})` };
// The lead is made shorter when needed, so "please call" still finds its own "please"
const WAYS = Object.keys(ASK).map(l => new RegExp(`^(?:(?:${words(FIRST[l])}) )*(?:${ASK[l]})${REST}`, 'u'));

// What stands before it in the same sentence and makes it somebody else's call: "For appointments, call ...", "Customers say, please call us back"
const OTHERS = /^(?:for|in case|in an?|to|when|whenever|once|until|till|after|before)\b|\b(?:says?|said|tells?|told|asks?|asked|writes?|wrote)\b/, THING = /\b(?:button|form|banner|widget|pop-?up)s?\b|बटन|बटण|फॉर्म/;
// The parts that ask, of "Thanks, we like it and please call me" the last one. One new line doesn't end a sentence, two do
function asking(text) {
  const t = plain(text).replace(NUMBER_SIGN, 'number ').replace(/"[^"]*(?:"|$)|[“„«][^”»]*(?:[”»]|$)|(?<![\p{L}\p{N}])'[^']*'(?!\p{L})/gu, ' (quoted) ');
  return t.split(/\n\s*\n|[!?।|]+|\.(?!\d)/u).filter(s => !THING.test(s)).flatMap(s => {
    const parts = s.split(/[,;()]+|\s(?:and|और|आणि|व|aur|ani|aani)\s|\s[-–—]+\s/u).map(p => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
    return parts.filter((p, i) => WAYS.some(re => re.test(p)) && !parts.slice(0, i).some(x => OTHERS.test(x)));
  });
}
// said: their whole reply. theirs: the words in it that Claude says ask for a call
export function asksForCall(said, theirs) {
  const all = plain(said).replace(NUMBER_SIGN, 'number '); if (NO.test(all) || LATER.test(all.replace(/\s+/g, ' '))) return false;
  const own = asking(theirs); return asking(said).some(p => own.some(o => p.includes(o) || o.includes(p)));
}
