// The check of a whole letter that Claude wrote again after a person's comment. The comment wins over the writing rules, not over the truth:
// any length, shape or question is fine, but nothing made up, no address, no link, no guilt, no hurry and no sign-off. Pure.
import { shortName } from './compose.mjs';
import { OFFERS } from './claude.mjs';
import { addressesIn } from './hide.mjs';
import { isRareNumber, SIGNED } from './words.mjs';
import { LINK, madeUpNumber, plain, pushy } from '../../base/words.mjs';
import { flat, GUILT, SIGN_OFF } from '../../base/writing.mjs';
import { hidePeople } from '../../base/text.mjs';

const SITE = /[\w-]\.[a-z]{2,}/; // also the ones LINK doesn't know, such as sample.shop
const ITEM = /^[ \t]*(?:[\d०-९]{1,2}[.)]|-)[ \t]+(?=\S)/gm; // "1.", "2)" or "-"
const COUNTS = /\b\w+ (?:\w+ |of (?:the|these|my) )?(?:changes|things|points|pointers|ideas|tips|notes|suggestions)\b/gi;
const RE = /^\s*(?:re|fwd?)\s*:/i;
// One spelling, one kind of quotation mark, and a new line only between paragraphs
const norm = (s) => plain(s).replace(/[“”]/g, '"').replace(/[^\S\n]+/g, ' ').replace(/(?<!\n) ?\n ?(?!\n)/g, ' ');
// The first match that did not stand in the letter before. Its last word decides, so "I have visited" may become "I visited"
const last = (m) => m[0].split(' ').pop(), fresh = (re, text, was) => { const had = [...was.matchAll(re)].map(last); return [...text.matchAll(re)].find(m => !had.includes(last(m)))?.[0]; };
const without = (s, names) => names.reduce((t, n) => t.split(n).join(' '), s);

// ---------- made-up facts ----------
const PAGE = '(?:\\S+ ){0,2}(?:web ?)?(?:site|page|listing)';
// "if I called you" asks, "I have not visited" is honest
const WE = `(?<!\\bif )\\b(?:i|we)(?:'ve|'d)?(?: (?:have|had|also|just|recently|once|already|personally|even|actually|first|briefly|both))*`;
const FAMILIAR = new RegExp(`${WE} (?:(?:visited|went to|came to)(?! ${PAGE})|called|phoned|rang|met|spoke|spoken|talked|dropped (?:by|in)|stopped by|walked (?:in|into|past|by)|came (?:by|in)|been to|bought|ordered|booked|ate|stayed|(?:tried|used) your|(?:was|were|stopped|sat|waited) (?:at|in)(?= your )(?! ${PAGE}))\\b`
  + `|\\b(?:i am|i'm|i was|i have been|i've been|we are|we're|we were) (?:a|an|your|one of your)(?: [\\w-]+){0,2} (?:customer|client|patient|guest|member|regular|fan)s?\\b(?!-)|\\b(?:told|asked) (?:me|us)\\b|\\bas (?:we )?(?:discussed|agreed|promised)\\b`
  + `|\\bour (?:last|earlier|previous) (?:call|talk|chat|meeting|conversation)\\b|\\b(?:nice|good|great|lovely) (?:meeting|talking to|speaking to|speaking with) you\\b|\\bmy (?:wife|husband|son|daughter|mother|father|parents|family|friend|kids|children|cousin|brother|sister|uncle|aunt|neighbour|colleague)\\b|\\bfriend of mine\\b|\\b(?:friend|colleague|relative|neighbour|client|customer|patient|someone)s? (?:\\w+ )?(?:recommended|suggested|referred) (?:your?|me|us)\\b`
  // "मी ... भेट दिली", "मैं ... आया था". A visit to their website is another thing
  + '|(?<![\\p{L}\\p{M}])(?:मी|आम्ही|मैं|मैंने|हम|हमने) (?:(?!वेब|साइट|साईट|पेज|नहीं)[^.?!।\\n]){0,60}?(?:भेट दिली|आलो|आले|गेलो|(?:आया|आई|आए|गया|गई|गए|मिला|मिले) (?:था|थी|थे))(?![\\p{L}\\p{M}])(?! नाही)', 'gu');
const LOOKED = new RegExp(`${WE} (?:looked (?:at|through|over)|an? (?:\\S+ )?look (?:at|through)|took an? (?:\\S+ )?look (?:at|through)|read|saw|seen|noticed|found|visited|checked|studied|reviewed|browsed|opened|went (?:to|through|over))\\b[^.?!\\n]{0,20}(?:\\byour|\\bthe|'s) (?:\\S+ ){0,2}(?:web ?)?(?:site|page)s?\\b`
  + `|\\breading your (?:web ?)?(?:site|page)\\b|(?<!\\b(?:if|that|sure|whether) )\\byour (?:web ?)?(?:site|page) (?:says|said|mentions)\\b|\\bon your (?:web ?)?(?:site|page),? (?:i|we) (?:saw|read|noticed|found)\\b`);
// We have nothing ready. But "put a picture of your team on top", "ask for a quick review" and what they do themselves ("you do audits") offer nothing.
// A function, so that claude.mjs can import this file too
const thing = () => new RegExp(`${OFFERS.source}|\\bmock ups?\\b|\\bsamples?\\b`, 'gi'), ALWAYS = /^(?:mock|prototype|rough|sample (?!of))/;
const GIVING = /\b(?:i|we|me)\b(?:(?!\byou\b).)*?\b(?:send|sent|share|show|made|make|drew|draw|prepared?|built|build|created?|offer|have|give|(?:do|did|run) (?:an?|the|your|this))(?: \S+){0,4} $|\byou (?:want|like|see)(?: \S+){0,3} $|\bhere(?:'s| is)(?: \S+){0,3} $/, READY = /\b(?:ready|attached|waiting for you)\b/;
function offered(sentence, known, old) {
  for (const { 0: m, index } of sentence.matchAll(thing())) {
    if (old.includes(m)) continue; const pre = sentence.slice(0, index), free = /^free/.test(m) || /\bfree (?:\S+ )?$/.test(pre);
    if ((ALWAYS.test(m) && !known.includes(m)) || (free && !/\bfree\b/.test(known)) || GIVING.test(pre) || READY.test(sentence)) return m;
  }
}
// Work that is said to be done. "We built a website for a clinic" is past work, and "once the page is ready" is later
const WORK = '(?:page|homepage|website|site|design|draft|video|layout|logo)';
const MADE = new RegExp(`\\b(?:i|we)(?:'ve)?(?: (?:have|already|also|just))* (?:made|built|created|designed|drew|drawn|prepared|recorded|wrote|written|drafted) (?:a|an|the|your|this)(?: \\S+){0,2} ${WORK}\\b(?! (?:for|of) (?!you))|(?<!\\b(?:when|once|if|until|after)(?: \\S+){0,3} )\\b${WORK} is (?:now |already )?(?:ready|attached|done|finished)\\b|\\bhere(?:'s| is) (?:a|the|your)(?: \\S+){0,2} ${WORK}\\b`, 'g');
// A wording that Claude suggests: 'add a button that says "..."', 'a heading such as "..."'. Not what they are said to say or have
const IDEA = /(?:^|[,:;] |\b(?:and|then|please|just|to|could|can|should|would|might) )(?:add|put|use|try|make|include|set|place|write|say|change)\b.*$/, LEADS = /\b(?:says?|writes?|such as|button|heading|title|line)[,:]? $/;
const THEIRS = /\b(?:your|the|their|you|they|he|she|it|people|patients|parents|customers|clients|reviews?)\b(?: (?!(?:that|which|to|and|could|can|should|would|might) )\S+){0,3} (?:says?|writes?)[,:]? $|(?<!\badd )\b(?:your|the|that|this) (?:\S+ ){0,2}(?:button|heading|title|line)[,:]? $/;
const suggested = (pre) => LEADS.test(pre) && !THEIRS.test(pre) && (IDEA.test(pre) || (/^an? (?:\S+ ){1,3}such as:? $/.test(pre)));
// Words in quotation marks that stand nowhere. 'Single' ones from eight letters, because of apostrophes
function invented(text, known) {
  const t = flat(text.replace(ITEM, '. ').replace(/\n{2,}/g, '. ')), have = flat(known); // a paragraph or a point begins a sentence
  for (const m of t.matchAll(/"([^"]*)"|(?<!\w)'([^'"]{8,})'(?!\w)/g)) {
    const words = (m[1] ?? m[2]).replace(/^[\s.,;:!?…]+|[\s.,;:!?…]+$/g, ''); if (words && !have.includes(words) && !suggested(t.slice(0, m.index).split(/[.?!।] /).pop().trimStart())) return words;
  }
}

// "पैंतीस" and the like. base/words.mjs has no value for them, so the same word has to stand in what we know
const hindi = (t) => String(t ?? '').match(/[\p{Script=Devanagari}\u200b-\u200d]+/gu) ?? [];
const rareNumber = (text, known) => { const have = new Set(known.flatMap(hindi).map(plain)); return [...new Set(hindi(text))].find(w => isRareNumber(w) && !have.has(plain(w))); };

// ---------- addresses ----------
const ROAD = 'Road|Rd|Street|St|Lane|Marg|Avenue|Ave|Path|Complex|Building|Tower|Plaza', AREA = 'Nagar|Colony|Layout|Chowk|Square'; // an area only becomes an address with a number
// "12 Sample Road", "Plot 4", "Shop No. 4". In capitals, because "38 parents on the same road" is no address
const SHAPE = new RegExp(`\\d[\\w/-]*,? (?:[A-Z][\\w.']*,? ){1,4}(?:${ROAD}|${AREA})\\b|\\b(?:[Pp]lot|[Ff]lat|[Gg]ala|[Ss]ector|[Ss]urvey|Shop|House|Door|Office|Block|Unit)(?: [Nn]o\\.?| [Nn]umber)?:? ?#?\\d+|\\b(?:shop|house|door|office|block|unit) no\\.? ?\\d+`);
const STREET = new RegExp(`\\d|\\b(?:${ROAD}|Arcade|Apartments?|Chambers|Opp|Opposite|Near|Behind)\\b|रोड|रस्ता|मार्ग|गली`, 'i');
// The parts of an address that lead to a door. The area and the city alone are fine, and so is "the main road"
const doors = (address, area) => String(address ?? '').split(/[,\n]/).map(p => flat(plain(p))).filter(p => p.length > 4 && /\p{L}/u.test(p) && STREET.test(p) && p !== flat(plain(area)) && !/^(?:the )?main road$/.test(p));

// ---------- tone ----------
// GUILT was made for a short opening. In a whole letter "send patients a reminder" and "a call that is not answered" are honest
const blames = (sentence) => {
  const m = sentence.match(GUILT)?.[0]; if (!m) return null;
  const aboutUs = /^remind/.test(m) ? /\b(?:gentle|friendly|quick|small|kind|final|last|just a|this is a) remind|\bremind(?:ing)? you\b|\breminder (?:that|from|about (?:my|our)|of (?:my|our))\b/ : /^ignor/.test(m) ? /\bignor\w* (?:my|our|me|us|this|these|it)\b|\byou\b/ : /^(?:no|not) /.test(m) ? /\b(?:you|i|we|me|us|my|our)\b/ : /^/;
  return aboutUs.test(sentence) ? m : null;
};
const HURRY = new RegExp(`(?<!\\b(?:no|in a|any) )\\bhurry\\b|(?<!\\b(?:not|nothing) )\\burgent(?:ly)?\\b(?! (?:care|cases?|repairs?|appointments?|calls?|orders?|help|visits?|patients?|work|jobs?)\\b)|\\b(?:immediately|right away|act now|last chance|today only|limited (?:time|seats?|spots?|slots?|offer)|before it(?:'s| is) too late|running out|ends soon)\\b`
  + `|(?<!\\b(?:they|people|who|someone|nobody|\\w+s) )\\b(?:don't|do not) miss\\b`); // "so that people do not miss the turning" is a reason
const PRESSED = new RegExp(`\\b(?:reply|answer|respond|decide|let me know|tell me|get back)(?: \\S+){0,3} (?:by|before) (?:\\w+day|tomorrow|tonight|the end of)\\b|\\b(?:last|only a) few (?:slot|seat|spot|place)s?\\b|\\b(?:slot|seat|spot|place)s? (?:are |is )?(?:left|remaining)\\b|\\bact (?:fast|quickly|soon)\\b|\\basap\\b|\\boffer (?:ends|closes|expires)\\b`
  + `|\\bbefore (?:someone|somebody|anyone|others?|your competitors?)(?: else)? (?:does|do|gets?|takes?)\\b|\\byet to hear\\b|\\b(?:i|we)(?:'ve| have)?(?: already)? (?:wrote|written|emailed|mailed)(?: to)? you (?:twice|thrice|already|many times|several times)\\b`);
const GIFT = /\bcosts? (?:you )?nothing\b|\bno (?:charge|cost)\b|\b(?:is|are) on us\b|\b(?:discount|free of (?:charge|cost)|guarantee)\w*|(?<![\p{L}\p{M}])(?:सवलत|डिस्काउंट|मोफत|फुकट|छूट|मुफ्त|गारंटी|गॅरंटी|हमी)[\p{L}\p{M}]*/gu;

// The sentence that says what to fix, or null. known: the website's words and our past work. before: the letter that stands there now, so what a person
// typed into it is no invention of Claude's: numbers, facts, something ready and gifts may stay. Hurry, guilt, links, addresses and sign-offs never may. who: the setting "identity".
// studied: whether their website was read, because our past work alone is known too
export function wrongLetter({ subject, body }, { lead, known = '', before = { subject: '', body: '' }, booking = '', who = {}, studied = !!known.trim() }) {
  const s = String(subject ?? '').trim(), b = String(body ?? '').replace(/\r\n?/g, '\n').trim(), l = lead ?? {};
  if (!s || !b) return 'Write a subject and a letter.';
  if (s.length > 300 || b.length > 10_000) return 'Too long. The subject may have 300 letters and the letter 10,000.';
  if (RE.test(s) && !RE.test(before.subject ?? '')) return 'Do not pretend this is a reply.';
  const open = (t) => String(t ?? '').replace(/\[([^\][\n]{1,80})\]\((https:\/\/[^\s()]+)\)/g, (all, words, url) => (booking && url === booking ? words : all)); // our own page is the one link that may stand here
  const said = open(b), stood = open(before.body), whole = `${s}\n\n${said}`;
  if (hidePeople(whole) !== whole) return 'Take out the phone number or email address.';
  const spelled = addressesIn(whole)[0]; if (spelled) return `Take out the email address "${spelled}".`;
  if (LINK.test(whole) || SITE.test(whole)) return 'Take out the link. Only ours to book a call may stand there, as [words](address).';
  const gap = whole.match(/\[[^\][]*\]/)?.[0]; if (gap) return `Fill in or take out ${gap}.`;

  const names = [l.name, shortName(l.name), who.legalName].filter(n => n?.length > 2), nameless = without(whole, names), text = norm(nameless.replace(ITEM, ''));
  const door = nameless.match(SHAPE)?.[0] ?? [...doors(who.address), ...doors(l.address, l.locality)].find(p => flat(plain(nameless)).includes(p)); if (door) return `Take out the address "${door.trim()}". The app adds ours, and they know theirs.`;

  // The numbers of a list are not facts. How many points it has is known, but only where it counts them ("the two changes I noted"): "two doctors" is another thing.
  // Without a list, a point can be a paragraph
  const list = (t) => t.match(ITEM)?.length ?? 0, old = `${before.subject ?? ''}\n\n${stood}`.replace(ITEM, '');
  const paragraphs = said.split(/\n{2,}/).filter(p => p.split(/\s+/).length > 3 && p.search(COUNTS) < 0).length, points = list(said) ? [list(said)] : [list(stood), ...Array.from({ length: Math.min(paragraphs, 10) }, (_, i) => i + 1)];
  const uncounted = (t, have) => t.replace(COUNTS, m => (madeUpNumber(m, have) ? m : ' '));
  const facts = [l.name, l.category, l.rating, l.review_count, l.address, l.locality, known, uncounted(old, [list(stood)])], mine = uncounted(`${s}\n${said}`.replace(ITEM, ''), points).replace(/\bboth\b|दोनों|दोन्ही/gi, ' ');
  const number = madeUpNumber(mine, facts) ?? rareNumber(mine, facts);
  if (number) return `Take out "${number}". That number is not in what we know about them.`;
  const quote = invented(whole, [known, old, l.name, l.category, l.locality].join('\n')); if (quote) return `"${quote}" stands in quotation marks, but nobody wrote it. Use their exact words, or no quotation marks.`;

  const was = norm(without(old, names)), site = norm(known), sentences = text.split(/[.?!।\n]+/);
  const met = fresh(FAMILIAR, text, was); if (met) return `Take out "${met}". What you say about us and them has to be true.`;
  const looked = !studied && !LOOKED.test(was) && text.match(LOOKED)?.[0]; if (looked) return `Take out "${looked}". Nothing was read on their website.`;
  for (const x of sentences) { const m = offered(x, site, was) ?? fresh(MADE, x, was); if (m) return `Take out "${m}". We have nothing ready to show them.`; }

  const kept = text.replace(GIFT, m => (was.includes(m.replace(/(?:s|e?d)$/, '')) ? ' ' : m)), latin = /[a-z!#]+/g; // base/words.mjs also refuses "free" and "best", which are fine in an English letter
  const tone = kept.match(GIFT)?.[0] ?? sentences.map(blames).find(Boolean) ?? text.match(HURRY)?.[0] ?? text.match(PRESSED)?.[0] ?? pushy(kept.replace(latin, ' ')); if (tone) return `Take out "${tone}". No gift, no guilt and no hurry.`;

  const end = plain(b.split('\n').pop()), own = [who.senderName, who.legalName, ...String(who.signature ?? '').split('\n')].map(n => plain(n).trim()).filter(n => n.length > 1).sort((x, y) => y.length - x.length);
  const signed = /\p{L}/u.test(end) && !/[\p{L}\p{N}]/u.test(without(end, own).replace(/\b(?:from|of|at|and|team|founder|owner)\b/g, ''));
  const more = SIGNED.test(b) || /\n\s*(?:yours (?:truly|sincerely|faithfully)|with (?:best |kind |warm )?(?:regards|wishes))\b[^\n]{0,30}(?:\n[^\n]{0,60}){0,3}$/i.test(b);
  return SIGN_OFF.test(b) || signed || more ? 'Take out the sign-off. The app adds the signature.' : null;
}

// The pointers that stand in a letter, at most three. quote: what it rests on, kept only when its words are still the same
export const pointersIn = (body, notes = []) => String(body ?? '').split('\n').filter(x => x.search(ITEM) === 0).slice(0, 3).map(x => {
  const note = x.replace(ITEM, '').trim(); return { note, quote: notes.find(n => flat(n.note) === flat(note))?.quote ?? '' };
});
