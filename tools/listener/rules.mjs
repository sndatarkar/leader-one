// Listener's plain rules: which link is which question, what a reply may say, and its days. The screen and the server both use these.
const IST = 19_800_000, DAY = 86_400_000;
export const LIMITS = { asked: 600, reply: 2000, place: 60, problem: 80, searches: 10, search: 60, words: 120 };
export const START = { hour: 10, days: 7, result: 3, times: 5, more: 2, perDay: 5 }; // the owner can change these in Settings
export const KEEP = 30, ENOUGH = 50; // days the words of a question stay after it closed, and the replies needed before places are compared
export const MAY = { yes: 'You may name your business there.', ask: 'You may name your business only if they ask.', no: 'You may not name your business there.' };
export const SKIPS = { answered: 'Others answered it well', 'not us': 'We can\'t help with this', rules: 'That place doesn\'t allow it', other: 'Another reason' };
export const RESULTS = { signup: 'They signed up', talk: 'We talked', none: 'No answer' };

export const dayStart = (t) => Math.floor((t + IST) / DAY) * DAY - IST; // midnight in India
export const monthStart = (t) => { const d = new Date(t + IST); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - IST; };
export const isSunday = (t) => new Date(t + IST).getUTCDay() === 0;

// ---------- one question, one key ----------
const TRACKING = /^(utm_\w+|__\w+|fbclid|gclid|igsh|igshid|mibextid|ref|ref_src|ref_url|source|share_id|rdt|si|feature|trk)(\[\d+\])?$/i; // not t or s: a forum's "?t=12" is the question itself
const PERSON = [/^\/(u|user|users|profile|profiles|member|members|people|author|authors)\/[^/]+/i, /^\/@[^/]+\/?$/, /^\/profile\.php$/i];
const SITES = { 'x.com': 'X', 'twitter.com': 'X', 'instagram.com': 'Instagram', 'threads.net': 'Threads', 'threads.com': 'Threads', 'facebook.com': 'Facebook', 'fb.com': 'Facebook', 'tiktok.com': 'TikTok', 'linkedin.com': 'LinkedIn' };
const NOT_NAMES = ['home', 'search', 'explore', 'hashtag', 'i', 'groups', 'watch', 'marketplace', 'notifications', 'messages', 'settings', 'feed', 'jobs', 'company', 'share', 'photo', 'story.php', 'permalink.php', 'events'];
const PERSONAL = { error: 'This is the page of a person. Add the link of the question.' }, NOT_ONE = { error: 'This is not the link of a question. Open the question and copy its link.' }, SHORT = { error: 'This is a short link. Open it, then copy the link from the address bar.' };
// The sites that write one question in several ways. Each gives { key, link, place }, or nothing when it is no question
function known(host, path, u) {
  const get = (re) => path.match(re)?.[1];
  if (host === 'redd.it' || host === 'reddit.com') {
    const id = (host === 'redd.it' ? get(/^\/([a-z0-9]+)$/i) : get(/\/comments\/([a-z0-9]+)/i))?.toLowerCase(), sub = get(/^\/r\/((?!u_)[a-z0-9_]+)/i); // r/u_name is the page of a person
    return id && { key: `reddit:${id}`, link: `https://www.reddit.com/${sub ? `r/${sub}/` : ''}comments/${id}/`, place: sub ? `r/${sub}` : 'Reddit' };
  }
  if (host === 'x.com' || host === 'twitter.com') { const id = get(/\/status(?:es)?\/(\d+)/); return id && { key: `x:${id}`, link: `https://x.com/i/status/${id}`, place: 'X' }; }
  if (host === 'linkedin.com') { const [, kind, id] = path.match(/(activity|ugcPost|share)[-:](\d{10,})/i) ?? []; return id && { key: `linkedin:${id}`, link: `https://www.linkedin.com/feed/update/urn:li:${{ activity: 'activity', ugcpost: 'ugcPost', share: 'share' }[kind.toLowerCase()]}:${id}/`, place: 'LinkedIn' }; }
  if (host === 'instagram.com') { const id = get(/\/(?:p|reel|tv)\/([\w-]+)/); return id && { key: `instagram:${id}`, link: `https://www.instagram.com/p/${id}/`, place: 'Instagram' }; }
  if (host === 'threads.net' || host === 'threads.com') { const id = get(/\/(?:post|t)\/([\w-]+)/); return id && { key: `threads:${id}`, link: `https://www.threads.net/t/${id}`, place: 'Threads' }; }
  if (host === 'facebook.com' || host === 'fb.com') {
    const group = get(/^\/groups\/([\w.-]+)/), id = get(/\/(?:posts|permalink|videos)\/(?:[^/]+\/)?(\d+|pfbid\w+)/) ?? (/^\/(permalink|story|photo)(\.php)?$/.test(path) ? u.searchParams.get('story_fbid') ?? u.searchParams.get('fbid') : null); if (!/^(\d+|pfbid\w+)$/.test(id ?? '')) return null;
    const page = u.searchParams.get('id'); return { key: `facebook:${id}`, link: group ? `https://www.facebook.com/groups/${group}/posts/${id}/` : /^\d+$/.test(page ?? '') ? `https://www.facebook.com/permalink.php?story_fbid=${id}&id=${page}` : `https://www.facebook.com/${id}`, place: group ? `Facebook group ${group}`.slice(0, LIMITS.place) : 'Facebook' }; // each group has its own rules
  }
  if (host === 'youtu.be' || host === 'youtube.com') { const id = host === 'youtu.be' ? get(/^\/([\w-]{6,})$/) : /^\/watch$/.test(path) ? u.searchParams.get('v') : get(/^\/(?:shorts|live)\/([\w-]+)/), talk = u.searchParams.get('lc'); return /^[\w-]+$/.test(id ?? '') ? { key: `youtube:${id}${talk ? `:${talk}` : ''}`, link: `https://www.youtube.com/watch?v=${id}${talk ? `&lc=${encodeURIComponent(talk)}` : ''}`, place: 'YouTube' } : null; }
  if (/(^|\.)(stackexchange|stackoverflow|superuser|serverfault|askubuntu)\.com$/.test(host)) { const id = get(/^\/(?:questions|q)\/(\d+)/); return id && { key: `${host}:${id}`, link: `https://${host}/questions/${id}`, place: host }; }
  return null;
}
// { link, key, place } or { error }. The link is kept without what follows people around, and without a person's name where the site allows it
export function readLink(text) {
  let u; try { u = new URL(String(text ?? '').trim()); } catch { return { error: 'Copy the whole link of the question, from https on.' }; }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.') || u.username || u.password) return { error: 'Copy the whole link of the question, from https on.' };
  if (u.href.length > 1000) return { error: 'This link is too long. Open the question and copy the link from the address bar.' };
  const host = u.hostname.toLowerCase().replace(/^(www|m|mobile|old|new|np|amp|in)\./, ''), site = SITES[host]; let path = u.pathname.replace(/\/+$/, '');
  const one = known(host, path, u); if (one) return one;
  if ((host === 'reddit.com' && /\/s\/[^/]+$/.test(path)) || (site === 'Facebook' && /^\/share\//.test(path)) || host === 'fb.watch' || host === 'lnkd.in' || host === 't.co') return SHORT;
  if (PERSON.some(p => p.test(path)) || (host === 'linkedin.com' && /^\/in\//i.test(path))) return PERSONAL; if (/^(reddit\.com|redd\.it|youtu\.be|youtube\.com)$/.test(host)) return NOT_ONE;
  if (site) return path && !NOT_NAMES.includes(path.split('/')[1].toLowerCase()) ? PERSONAL : NOT_ONE; // what we can't read there could be a person's
  if (!path && !u.search) return { error: 'This is the front page of a website. Open the question and copy its link.' };
  if (/(^|\.)quora\.com$/.test(host)) path = path.replace(/\/(answers?|log)(\/.*)?$/i, ''); // one question, many answers, each with a name
  const asks = [...u.searchParams].filter(([k]) => !TRACKING.test(k)).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)), search = asks.length ? '?' + new URLSearchParams(asks) : '', hash = /^#[\w-]*\d[\w-]*$/.test(u.hash) ? u.hash : ''; // #post-12 is one of several questions on a page
  return { key: `${host}${path}${search}${hash}`, link: `${u.protocol}//${u.host}${path || '/'}${search}${hash}`, place: host };
}
// Someone's account name. We don't keep who asked
export const NAMED = /(^|[\s(,])(@[a-z_][a-z0-9_.]+|\/?u\/[\w-]{2,})/i, HAS_LINK = /https?:\/\/|www\./i;

// ---------- what a reply may say ----------
const LINK = /[Hh][Tt][Tt][Pp][Ss]?:|[Ww]{3}\.|\b[\w-]{1,63}\.(com|in|org|net|co|io|app|dev|ai|me|site|shop|online|link|ly|studio|xyz|store|tech|info|example|club|live|page|pro|blog|website|space|agency|design|software|cloud|digital|biz|us|uk|COM|ORG|NET)\b|\b(youtu\.be|forms\.gle|wa\.me|goo\.gl)\b/; // "first.In my case" is no link
const NO_FEE = /(?<![\d.])(?:0|zero|no|never (?:an?|any)|without(?: an?| any)?|free of|शून्य|बिना|विना)[\s-]*(?:%|percent|per cent|टक्के|प्रतिशत)?[\s-]*(?:commission|कमीशन|कमिशन)|(?:commission|कमीशन|कमिशन)[\s-]*(?:free|फ्री|नाही|नहीं)/i;
const plain = (s) => String(s ?? '').normalize('NFC').replace(/[’‘]/g, "'").toLowerCase(), esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Marathi and Hindi add letters to the end of a name ("राजमुद्राचं", "Meeticulousवर"). In English that is another word
const finder = (name) => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${esc(plain(name).trim()).replace(/\s+/g, '\\s*')}${/[a-z0-9]$/i.test(name.trim()) ? '(?![a-z0-9])' : ''}`, 'gu');
// names: for each of our brands, all its names. Each brand in the text becomes one letter that nobody types
const MARK = 0xE000, marked = (text, names) => names.map((all, i) => all.filter(n => plain(n).trim()).map(n => ({ n, i }))).flat().sort((a, b) => b.n.length - a.n.length).reduce((t, { n, i }) => t.replace(finder(n), String.fromCharCode(MARK + i)), plain(text));
export const namesIn = (text, names) => { const t = marked(text, names); return names.map((_, i) => i).filter(i => t.includes(String.fromCharCode(MARK + i))); };
// Whose it is has to be said of the brand itself. "I run a studio and (brand) saved my evenings" says nothing about the brand
const ANY = '[\\uE000-\\uE0FF]', DID = '(?:built|build|building|made|make|making|run|running|own|started|founded|created|develop|developed|developing|work (?:at|for|on)|working (?:at|for|on))', WE = `(?:i|we)(?:'ve|'m|'re| have| am| are)?(?: also| both)? ${DID}`;
const SMALL = '(?:(?:the|a|an|my|our|own|small|little|free|new|web|design|booking|scheduling|tool|app|product|company|agency|studio|software|platform|startup|business|website|called|named) ){0,5}', THING = '(?:tool|app|product|company|agency|studio|software|platform|startup|business|website|project)', OTHERS = `(?:${ANY}(?:,? and |, | & ))*`;
// "I made a (brand) account" is what a customer says
const NOT_MINE = '(?! (?:free |pro |new |public |booking )*(?:account|page|profile|link|login|event|calendar|booking(?! (?:tool|app|product|software|platform|page builder)))s?\\b)', WHO = '(?:co-?)?(?:founders?|owners?|makers?|creators?)';
const MINE = '(?:माझ|माझे|आमच|मेर|हमार|अपन)[\\u0900-\\u097F]*(?: स्वत[\\u0900-\\u097F]*)?', GOODS = '(?:प्रॉडक्ट|प्रोडक्ट|उत्पादन|उत्पाद|टूल|ॲप|अॅप|ऐप|एप|कंपनी|स्टुडिओ|स्टूडियो|एजन्सी|एजेंसी|product|tool|app|company|studio|agency|business)', NOT_WITH = '(?! ?(?:से|पर|ने|वर|वरून|वापर|सोबत|मधून|के |में|se |pe |par |ne |var |ke |mein ))';
const OWNS = (x) => new RegExp([
  `\\b${WE} ${SMALL}${OTHERS}${x}${NOT_MINE}`, `${x}(?:'s)?(?: is|,| \\()?(?: ${SMALL}(?:one|something|what|${THING})?)? ?(?:that |which )?${WE}(?= (?:it(?! work)|this|that|myself|ourselves|so|and|but|because|for|last|in|here)\\b|[,.!)]|$)`, `\\b(?:i'm|i am|we're|we are|i was|as|from|here)(?: (?:also|both|one|part|of|on|in|from|with|the|a|an|two|three)){0,5} (?:${WHO}|team|people) (?:of|behind|at) ${SMALL}${OTHERS}${x}`, `^\\W*(?:(?:full )?disclosure|disclaimer)?\\W*${WHO} (?:of|behind|at) ${SMALL}${OTHERS}${x}(?= here|[,.!)]|$)`,
  `${x}(?: is|,) (?:my|our) (?:own )?(?:\\w+ )?${THING}\\b`, `\\b(?:my|our) (?:own )?(?:\\w+ )?${THING},? (?:called |named )?${x}(?= (?:is|does|has|can|lets|takes)\\b|[,.!?]|$)`, `\\b(?:i'm|i am|we're|we are) (?:from |with )?(?:the )?(?:${x} (?:founder|owner|team|maker)|(?:co-?)?(?:founder|owner|maker) ${x})`,
  `(?:^|[\\s,(])(?:मी|आम्ही|मैं|मैंने|हम|हमने|maine|mene|main|humne|hamne|hum|mi|amhi|aamhi) (?:[^\\s,.]+ ){0,2}${OTHERS}${x}${NOT_WITH}(?: [^\\s,.]+){0,3} ?(?:बनव|बनाय|बनाई|बनात|चालव|चलात|तयार के|तैयार कि|सुरू के|शुरू कि|bana|chala|tayar|taiyar|shuru k|suru k)`,
  `${x}(?: (?:हे|ही|हा|यह|ये|ye|yeh|hi|he))?,? (?:${MINE}|(?:mera|meri|hamara|hamari|humara|humari|maza|mazi|majha|majhi|amcha|amchi|aamcha)(?: khud ka| khudka| swatacha)?) ${GOODS}`].join('|'), 'u');
const ABOUT_IT = new RegExp(`^\\W*(?:(?:full )?disclosure|disclaimer)?\\W*(?:${WE} (?:(?:it|both|them)\\b|(?:this|that)(?=[.,!)]|$))|(?:it|this|that)(?:'s| is) (?:mine|ours|my|our)(?: own)?(?: \\w+)?(?: ${THING})?[.,!]|(?:मी|आम्ही|मैंने|हमने) (?:ते|हे|ही|यह|इसे) (?:बनव|बनाय|तयार के))`, 'u'), BOTH = new RegExp(`${WE} (?:both|them)\\b`);
// Every brand it names is said to be ours: in the sentence with its name, or in the next one with "I built it"
export function saysOurs(text, names) {
  const parts = marked(text, names).split(/(?<=[.!?।])\s+|\n+/); return namesIn(text, names).every(i => { const x = String.fromCharCode(MARK + i), re = OWNS(x); return parts.some((p, n) => p.includes(x) && (re.test(p) || (ABOUT_IT.test(parts[n + 1] ?? '') && (BOTH.test(parts[n + 1]) || new Set(p.match(/[\uE000-\uE0FF]/g)).size === 1)))); });
}
const FEE = 'Say "0% commission on appointments with Pro". Other sales still have a commission.', feeWrong = (t) => NO_FEE.test(t.replace(/[०-९]/g, d => d.charCodeAt(0) - 0x966)) && !/on appointments with pro\b/i.test(t);
const manyToday = (n) => `You posted ${n} ${n === 1 ? 'reply' : 'replies'} today. Many in one day can look like advertising.`;
// [{ kind: 'stop' | 'note' | 'ok', text }]. A stop can't be copied. names: for each of our brands, all its names. may: the rule of the place
export function checkReply({ text, may, names, linkOk = false, today = 0, perDay = START.perDay }) {
  const out = [], add = (kind, words) => out.push({ kind, text: words }), t = String(text ?? '').trim();
  if (!MAY[may]) add('stop', 'Choose first what this place allows.');
  if (!t) add('stop', 'Write the reply first.'); if (t.length > LIMITS.reply) add('stop', `Use at most ${LIMITS.reply} letters.`);
  else if (t) {
    const named = namesIn(t, names).length > 0, own = named && saysOurs(t, names);
    if (named && may === 'no') add('stop', 'This place doesn\'t allow naming your business. Take the name out.');
    else if (named && !own) add('stop', 'It names your business. Say that you built it or run it, right beside the name, such as "I built (name)".');
    else if (named) { add('ok', 'It says that this is yours.'); if (may === 'ask') add('note', 'It names your business. Did they ask for a tool or a service?'); }
    else add('ok', 'It doesn\'t name your business.');
    if (LINK.test(t) && !linkOk) add('stop', 'It has a link. Take it out, or tick that they asked for it.');
    if (NAMED.test(t)) add('stop', 'Leave out account names. We don\'t keep who asked.');
    if (named && feeWrong(t)) add('stop', FEE);
  }
  if (today >= perDay) add('note', manyToday(today));
  return out;
}
export const mayCopy = (checks) => !checks.some(c => c.kind === 'stop');
// Its first sentence, for a list
export const titleOf = (asked) => { const s = String(asked ?? '').replace(/\s+/g, ' ').trim().match(/^.*?[.?!।](?=\s|$)|^.*/)[0]; return s.length > 90 ? s.slice(0, 88).replace(/\s+\S*$/, '') + '…' : s; };

// ---------- posts that Listener found on X by itself ----------
// letters: in a reply. look and rivals: how many posts of one look, and about a competitor on one day, are offered. life, words, person: how long a post is offered, its words stay, and a person we answered is left alone
export const X = { letters: 280, look: 3, rivals: 2, life: 16 * 3_600_000, words: DAY, person: 7 * DAY, until: 21, search: 512, voice: 12_000, most: { accounts: 20, topics: 15, rivals: 5 } };
export const FOUND_IN = { mentions: 'It mentions us', accounts: 'From an account you chose', competitors: 'About a competitor', topics: 'About one of your topics' };
export const CLOSED = { 'not useful': 'Nothing useful to say', person: 'We answered this person already', never: 'Never this person again' }; // beside SKIPS, which a person chooses from
// What each look asks for, and the most posts X may give. Topics only when few people talk about a competitor
export const LOOKS = { morning: [['accounts', 10], ['mentions', 5]], evening: [['competitors', 10], ['topics', 10]] }, FEW = 3;
// X's own page with the reply filled in. A person presses Reply there
export const replyLink = (link, text) => { const id = /^https:\/\/x\.com\/i\/status\/(\d+)$/.exec(link ?? '')?.[1]; return id ? `https://x.com/intent/post?in_reply_to=${id}&text=${encodeURIComponent(String(text ?? '').toWellFormed())}` : null; };

// One search for each list, because every search costs at least ten posts. s: { accounts, topics, rivals: [{ name, account }] }. ours: our own accounts, which are never offered
const ABOUT = ['alternative', 'fee', 'expensive', 'refund', 'payout', 'support', 'scam', 'worst', 'switching', '"set up"', '"setting up"', 'launching', '"should i"', '"thinking of"', 'bookings', '"first booking"', '"first sale"', '"sessions done"', 'milestone'];
const any = (list) => `(${list.join(' OR ')})`, without = (names) => names.map(n => ` -from:${n.replace(/^@/, '')}`).join(''), PLAIN = ' -is:retweet -is:reply -has:links';
export function searchFor(list, s, ours = []) {
  if (list === 'accounts') return s.accounts.length ? any(s.accounts.map(a => `from:${a}`)) + PLAIN : null;
  if (list === 'topics') return s.topics.length ? any(s.topics.map(t => `(${t})`)) + without(ours) + PLAIN : null;
  return s.rivals.length ? `${any(s.rivals.map(r => `"${r.name}"`))} ${any(ABOUT)}${without([...s.rivals.map(r => r.account).filter(Boolean), ...ours])}${PLAIN}` : null;
}

// Anything X may turn into a link, also without https
const ANY_LINK = /https?:\/\/\S+|[\p{L}\p{M}\p{N}-]+(?:\.[\p{L}\p{M}\p{N}-]+)*\.[\p{L}\p{M}]{2,}(?:\/\S*)?/giu;
// How long X says a text is: most letters count 1, ₹, Chinese letters and emoji 2, a link 23. ponytail: an emoji made of several parts counts more than X says, so a reply is refused too early, never too late
export const lengthOnX = (text) => { let n = 0; for (const c of String(text ?? '').normalize('NFC').replace(ANY_LINK, 'x'.repeat(23))) { const k = c.codePointAt(0); n += k <= 4351 || (k >= 8192 && k <= 8205) || (k >= 8208 && k <= 8223) || (k >= 8242 && k <= 8247) ? 1 : 2; } return n; };
// The sentences of a reply in the form two are compared in. One word alone is no line of ours
export const linesOf = (text) => String(text ?? '').split(/[.!?।\n]+(?=\s|$)|\n+/).map(x => plain(x).replace(/[^\p{L}\p{M}\p{N}%₹]+/gu, ' ').trim()).filter(x => x.includes(' '));
const PRICE = /[₹$€£%]|\b(?:percent|per cent|rupees?|dollars?|rs|inr|usd)\b|(?:टक्के|टक्का|प्रतिशत|रुपये|रुपए|रुपया)/i;
// rivals: [{ name, account }]. mention: they mentioned us. pitched: a reply that names us went out today, or may have. rival: this post is about a competitor. rivalsToday: how many others of those we answered today. used: linesOf() everything we replied on X
export function checkOnX({ text, names, rivals = [], used = [], mention = false, pitched = false, linkOk = false, toolOk = false, rival = false, rivalsToday = 0, today = 0, perDay = START.perDay }) {
  const out = [], add = (kind, words) => out.push({ kind, text: words }), t = String(text ?? '').trim(), n = lengthOnX(t); if (!t) add('stop', 'Write the reply first.');
  else {
    const named = namesIn(t, names).length > 0, before = new Set(used), sentences = t.split(/(?<=[.!?।])\s+|\n+/);
    if (n > X.letters) add('stop', `X allows ${X.letters} letters, and this has ${n}.`);
    if (named && !mention && pitched && !toolOk) add('stop', 'A reply that names your business went out today already. Take the name out, or tick that they asked for a tool.');
    if (LINK.test(t) && !linkOk) add('stop', 'It has a link. Take it out, or tick that they asked for it.');
    if (NAMED.test(t)) add('stop', 'Leave out account names.');
    if (linesOf(t).some(x => before.has(x))) add('stop', 'We used one of these sentences on X before. X forbids repeated replies, so say it another way.');
    if (sentences.some(x => PRICE.test(x) && rivals.some(r => finder(r.name).test(plain(x))))) add('stop', 'A sentence has a competitor\'s name and a price or a percentage. Take one of them out.');
    if (named && feeWrong(t)) add('stop', FEE);
    if (!out.length) add('ok', named ? 'It names your business, from its own account.' : 'It doesn\'t name your business.');
  }
  if (rival && rivalsToday >= X.rivals) add('note', `You replied to ${rivalsToday} posts about a competitor today. More than ${X.rivals} a day can look like a campaign.`);
  if (today >= perDay) add('note', manyToday(today)); return out;
}
