// Does a customer ask to be called? Only then may the agent put a call in Today. Pure.
// It knows a few plain ways to ask, in English, Hindi and Marathi, also in English letters. Everything else is no: a person reads the reply anyway,
// and a call to someone who said "don't" can't be taken back.
import { plain } from '../../base/words.mjs';

const words = (list) => list.trim().split(/\s*\|\s*/).map(w => plain(w)).sort((a, b) => b.length - a.length).join('|');
const L = '[\\p{L}\\p{M}\\p{N}]', whole = (s) => `(?<!${L})(?:${s})(?!${L})`;
// One of these anywhere in the reply, also far away from the asking, and nothing is added
const NO = new RegExp(`n't(?!${L})|(?<!${L})(?:नको|नका|नाही|नहीं|नही|नये|बंद|टाळ|nahi|nahee|nako|naka|unsubscri)|${whole(words(`no|not|never|none|nobody|nothing|stop|stopped|avoid|dont|cant|wont|didnt|doesnt|shouldnt|hate|unwelcome|already|without|unless|if|instead|useless|refuse|remove|cancel|wrong number|report|complain|complaint|police|spam|scam|fraud|legal|lawyer|court|harass|harassment
  |न|ना|मत|बिना|बिल्कुल|अगर|यदि|जर|na|nai|nahin|nay|naye|mat|mut|band|bandh|bina|agar|jar|tala`))}`, 'u');

// What may stand before the asking, in the same part of a sentence
const FIRST = { en: 'hi|hello|hey|dear sir|sir|madam|yes|ok|okay|sure|great|thanks|thank you|so|then|just|please|pls|plz|kindly',
  hi: 'क्या|kya|जी|हां|हाँ|नमस्ते|नमस्कार|धन्यवाद|कृपया|कृपा करके|प्लीज|तो|आप|मुझे|मुझको|हमें|हमको|एक बार|आज|कल|अभी|सुबह|दोपहर को|शाम को|इस नंबर पर|ji|haan|han|namaste|dhanyavad|kripya|krupya|aap|mujhe|muje|mujhko|hame|hamein|hume|humein|humko|ek bar|ek baar|aaj|aj|kal|abhi|subah|sham ko|shaam ko|please|pls|plz',
  mr: 'हो|नमस्कार|धन्यवाद|कृपया|प्लीज|तुम्ही|आपण|मला|आम्हाला|एकदा|आज|उद्या|आत्ता|सकाळी|दुपारी|संध्याकाळी|या नंबरवर|ho|namaskar|krupaya|krupya|tumhi|aapan|apan|mala|amhala|aamhala|ekda|aaj|aj|udya|atta|sakali|dupari|sandhyakali|please|pls|plz' };
// What may follow it. So "call me a taxi" and "please call your lawyer" ask for something else
const AFTER = `(?=\\s*(?:$|${whole(words(`back|on|at|in|after|before|between|around|about|regarding|for|when|whenever|now|today|tonight|tomorrow|this|next|any|anytime|monday|tuesday|wednesday|thursday|friday|saturday|sunday|morning|evening|afternoon|please|pls|plz|sir|madam|directly
  |आज|कल|उद्या|अभी|आत्ता|सुबह|शाम|दोपहर|सकाळी|दुपारी|संध्याकाळी|जी|सर|प्लीज|aaj|aj|kal|udya|abhi|atta|subah|sham|shaam|sakali|dupari|sandhyakali|ji`))}|\\d|\\[))`;
const PHONE = 'call|phone|ring', THEIR = 'फोन|कॉल|phone|fone|call';
const ASK = { en: `(?:can|could|would|will) you (?:please |pls |plz |kindly )?(?:${PHONE}) (?:me|us)|(?:you can|you may) (?:${PHONE}) (?:me|us)|(?:${PHONE}) (?:me|us)|give (?:me|us) a (?:${PHONE})|(?:please|pls|plz|kindly) (?:${PHONE})|(?:can|could) we (?:have a call|talk on (?:the )?phone|speak on (?:the )?phone)|(?:i|we) (?:want|need|would like) (?:a call|you to call(?: me| us)?)`,
  hi: `(?:${THEIR}) (?:${words('करें|करे|करो|करिए|करिये|कीजिए|कीजिये|कीजिएगा|करिएगा|करना|कर दें|कर दो|कर दीजिए|कर सकते हैं|कर सकते हो|karen|karein|kare|karo|kro|kariye|karie|kijiye|kijiyega|karna|kar do|kardo|kar dijiye|kar sakte hain|kar sakte ho')})`,
  mr: `(?:${THEIR}) (?:${words('करा|करावा|करा ना|कराल का|करू शकता का|करू शकाल का|करता का|द्या|kara|karaa|karava|karal ka|karu shakta ka|karu shakal ka|karta ka|dya')})` };
// The lead is made shorter when needed, so "please call" still finds its own "please"
const WAYS = Object.keys(ASK).map(l => new RegExp(`^(?:(?:${words(FIRST[l])}) )*(?:${ASK[l]})${AFTER}`, 'u'));

// A text in its parts: "Thanks, we like it and please call me" has three
const parts = (text) => plain(text).split(/[\n,;:!?.।|()"“”]+|\s(?:and|और|आणि|व|aur|ani|aani)\s|\s[-–—]+\s/u).map(p => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
const asks = (part) => WAYS.some(re => re.test(part));
// said: their whole reply. theirs: the words in it that Claude says ask for a call
export function asksForCall(said, theirs) {
  if (NO.test(plain(said))) return false; const own = parts(theirs).filter(asks);
  return own.length > 0 && parts(said).some(p => asks(p) && own.some(o => p.includes(o) || o.includes(p)));
}
