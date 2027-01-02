// Is a reply a plain yes to the sample that our email offered? Only then may the agent put the sample on Maker's list. Pure.
// Every word has to be one of these, in English, Hindi and Marathi, also in English letters. A "but", a question, a price, a day or a name makes it something a person reads first.
import { plain } from '../../base/words.mjs';
import { LATER, NO } from './asking.mjs';

const words = (list) => new Set(list.trim().split(/\s+/).map(plain));
// At least one of these says yes. "Ok", "जी" and "thanks" alone can also be a friendly no
const YES = words(`yes yeah yep yup yah sure definitely absolutely certainly send show ahead interested
  हाँ हां जरूर भेजिए भेजिये भेजो भेजें भेज दिखाइए दिखाइये दिखाओ दिखाएं haan han haa haanji haji zaroor jarur bhejo bhej bhejiye bhejiyega bhejie dikhao dikhaiye
  हो होय पाठवा पाठव दाखवा चालेल नक्की आवडेल ho hoy hoye pathva pathava pathwa pathav dakhva dakhava chalel nakki avdel`);
const TOO = words(`please pls plz kindly it them me us the a an one to look at of for on over my our we i go course so and very much great nice perfect cool
  sample samples picture pictures photo photos image images website site homepage page design ok okay k thanks thank thankyou thx hi hello hey dear sir madam maam ma'am
  जी है कृपया प्लीज मुझे हमें सैंपल नमूना एक वह वो उसे तस्वीरें फोटो वेबसाइट नमस्ते नमस्कार धन्यवाद शुक्रिया सर मैडम दो दीजिए दीजिये दें ठीक अच्छा
  मला आम्हाला नमुना सॅम्पल चित्रे चित्रं बघायला पाहायला मॅडम तो ते द्या छान
  ji hai kripya krupya krupaya mujhe muje hume hamein mala amhala aamhala ek theek thik de dijiye dijie dya namaste namaskar dhanyavad dhanyawad shukriya accha acha chan`);
// Words that are only safe beside each other: "I see", "we are good" and "we can do it" are a friendly no
const TOGETHER = [[/thank you/g, 'thanks'], [/(?<!\p{L})(?:i am|i'm|im|we are|we're) interested(?!\p{L})/gu, 'interested'], [/(?<!\p{L})(?:(?:i|we) would|i'd|we'd)? ?(?:like|love) to(?: see)?(?!\p{L})/gu, ' yes '], [/(?<!\p{L})(bhej|dikha|please|pls|plz) do(?!\p{L})/gu, '$1']];
const ODD = /[^\p{L}\p{M}\p{N}\s.,!;:'()\-–—।|&*👍🙏😊🙂👌✅❤\ufe0f🏻-🏿]/u;
// Where their signature begins. On that line only these may stand besides the words above, and under it only a name, a place and numbers: "Thanks. How much is it" is a question
const SIGNATURE = /^(?:(?:many )?(?:thanks|thank you)|(?:thanks (?:and|&) )?(?:(?:best|kind|warm|with) )?regards|best wishes|sincerely|yours \p{L}+|cheers|धन्यवाद|सादर|आभार|dhanyavad|dhanyawad)(?![\p{L}\p{M}\p{N}])/u;
const CLOSING = words(`regards best kind warm warmest many with wishes sincerely cheers yours truly faithfully सादर आभार`);
// Not in a name or a place: a condition, a price, or somebody who says something
const ASIDE = /(?<![\p{L}\p{M}\p{N}])(?:but|later|first|wait|only|price|cost|how|what|when|i|me|my|we|us|our|you|your|will|send|पण|लेकिन|मगर|नंतर|बाद|किती|कितना|कितने|कितनी|खर्च|खर्चा|pan|lekin|magar|nantar|baad|kiti|kitna|kitne|kitni)(?![\p{L}\p{M}\p{N}])/u;
const wordsIn = (text) => text.match(/[\p{L}\p{M}\p{N}']+/gu) ?? [], joined = (text) => TOGETHER.reduce((t, [from, to]) => t.replace(from, to), plain(text).replace(/\s+/g, ' '));
// "Asha Sample", "Sample Clinic, Nagpur", "+91 90000 10001", "आशा". In English letters each word begins with a capital, so a sentence isn't one. No email address: the sample may be meant for it
const named = (line) => !line.includes('@') && line.split(/\s+/).length <= 8 && (/^\s*sent from my \S+( \S+)?\s*$/i.test(line) || wordsIn(line).every(w => /^[\p{Lu}\p{N}\p{Lo}]/u.test(w) || /^(?:and|of|www|com|in|https?)$/.test(w)));

export function isPlainYes(said) {
  const all = plain(said).trim(); if (all.length > 1000 || all.includes('?')) return false;
  const lines = String(said).trim().split(/\r?\n/), end = lines.findIndex((l, i) => i > 0 && SIGNATURE.test(plain(l).trim())), body = plain((end < 0 ? lines : lines.slice(0, end)).join('\n')), under = end < 0 ? [] : lines.slice(end);
  const closing = (l) => wordsIn(joined(l)).every(w => TOO.has(w) || CLOSING.has(w));
  if (ODD.test(body) || under.some((l, i) => !(closing(l) || (i && named(l))) || [NO, LATER].some(re => re.test(plain(l))) || (!closing(l) && !/^\s*sent from my /i.test(l) && ASIDE.test(joined(l))))) return false;
  const own = wordsIn(joined(body)); return own.length <= 15 && own.some(w => YES.has(w)) && own.every(w => YES.has(w) || TOO.has(w));
}
