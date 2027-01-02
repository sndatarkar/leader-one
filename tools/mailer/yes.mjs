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
// Where their signature begins: after that come names and numbers, which only have to hold no "no", no later day and no condition
const SIGNATURE = /^(?:(?:many )?(?:thanks|thank you)|(?:thanks (?:and|&) )?(?:(?:best|kind|warm|with) )?regards|best wishes|sincerely|yours \p{L}+|cheers|धन्यवाद|सादर|आभार|dhanyavad|dhanyawad)(?![\p{L}\p{M}\p{N}])/u, ASIDE = /(?<![\p{L}\p{M}\p{N}])(?:but|later|first|wait|only|price|cost|पण|लेकिन|मगर|नंतर|बाद|pan|lekin|magar|nantar|baad)(?![\p{L}\p{M}\p{N}])/u;

export function isPlainYes(said) {
  const all = plain(said).trim(); if (all.length > 1000 || all.includes('?')) return false;
  const lines = all.split(/\r?\n/), end = lines.findIndex((l, i) => i > 0 && SIGNATURE.test(l.trim())), body = (end < 0 ? lines : lines.slice(0, end)).join('\n'), signature = end < 0 ? '' : lines.slice(end).join(' ').replace(/\s+/g, ' ');
  if (ODD.test(body) || [NO, LATER, ASIDE].some(re => re.test(signature))) return false;
  const own = TOGETHER.reduce((t, [from, to]) => t.replace(from, to), body.replace(/\s+/g, ' ')).match(/[\p{L}\p{M}\p{N}']+/gu) ?? []; return own.length <= 15 && own.some(w => YES.has(w)) && own.every(w => YES.has(w) || TOO.has(w));
}
