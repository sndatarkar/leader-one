// About the brand: what Creater knows about each one, when it works for it, which addresses are its own, and our own phone and email as marks.
import { wrongShifts } from '../../base/agents/rules.mjs';
import { hidePeople, sameEmail } from '../../base/text.mjs';
import { websiteOf } from '../../base/website.mjs';

const DAYS = [0, 3, 4, 5, 6], RUNS = { runs: 8, checks: 3 }, MOST = { text: 5000, aims: 3, parts: 50, part: 200, own: 10, url: 2000 }; // Wednesday to Sunday
const HOURS = [{ from: 600, to: 750 }, { from: 900, to: 1050 }]; // 10:00 to 12:30 and 15:00 to 17:30
// The texts of the page, with the words the owner reads. A brand works only when it has those of NEEDED
const TEXTS = { who: 'who it is for', sells: 'what we sell', truths: 'what is true about us', voice: 'how we sound', competitors: 'competitors', aims: 'what we want now', rules: 'what you always want' }, NEEDED = ['who', 'sells', 'truths', 'voice'];
const AGAIN = 'It has no shifts until you say "This is right" and switch it on.', TOGETHER = { error: "The two brands can't work at the same time." };
const rowOf = (b, id) => b.db.prepare('SELECT * FROM creater_brands WHERE brand_id=?').get(id), text = (v) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim() : '');

// ---------- what it knows ----------
// The hours nobody chose yet: of the first two brands the second has the morning. A later one has none, so it moves nobody
function startingShift(b, id) { const i = b.brands.all().slice(0, 2).reverse().findIndex(x => x.id === id); return i < 0 ? null : { days: DAYS, ...HOURS[i], ...RUNS }; }
const shiftOf = (b, id, r) => (r?.days_json ? { days: JSON.parse(r.days_json), from: r.from_min, to: r.to_min, runs: r.runs, checks: r.checks } : startingShift(b, id));
// Until the owner saves this page, it shows what the older tools know. An address we can't use is left out
function starting(brand) {
  const site = brand.posts?.site, typed = typeof site !== 'string' || !site ? '' : /^[a-z]+:/i.test(site) ? site : `https://${site}`;
  return { website: origin(typed).website ?? '', about: { who: '', sells: text(brand.services), truths: text(brand.facts), voice: text(brand.voice), competitors: '', aims: '', rules: text(brand.rules), phones: [], emails: [] } };
}
// { brandId, name, website, only, leave, about: { who … rules, phones, emails }, rightAt, on, shift, missing }, or null when there is no such brand. It writes nothing
export function about(b, brandId) {
  const brand = b.brands.get(brandId); if (!brand) return null; const r = rowOf(b, brand.id), first = starting(brand), website = r?.website ?? first.website, words = r?.about_json ? JSON.parse(r.about_json) : first.about;
  return { brandId: brand.id, name: brand.name, website, only: JSON.parse(r?.only_json ?? '[]'), leave: JSON.parse(r?.leave_json ?? '[]'), about: words, rightAt: r?.right_at ?? null, on: !!r?.on_at, shift: shiftOf(b, brand.id, r), missing: [...(website ? [] : ['website']), ...NEEDED.filter(k => !words[k])] };
}
// The shifts of the brands that are right and on, in the form of base/agents/rules.mjs
export const shiftsOf = (b) => b.brands.all().flatMap(({ id }) => { const r = rowOf(b, id), shift = r?.right_at && r.on_at ? shiftOf(b, id, r) : null; return shift ? [{ brandId: id, ...shift }] : []; });

// ---------- which addresses are its own ----------
const bare = (host) => host.replace(/\.$/, '').replace(/^www\./, '');
// What the owner typed, as { website }, such as https://one.example. Or { error }
function origin(typed) {
  let u = null; try { if (/^https:\/\/[^\s/?#\\]+\/?$/i.test(typed) && typed.length <= MOST.part) u = new URL(typed); } catch { /* not an address */ }
  const own = u && !u.port && !u.username && !u.password ? websiteOf(u.href) : { skip: 'invalid' }; if (own.skip === 'platform') return { error: 'This address belongs to a website many people share. Write the address of your own.' };
  return own.skip ? { error: 'Write the whole address of the website and nothing behind it, such as https://sample.example.' } : { website: `https://${u.hostname.replace(/\.$/, '')}` };
}
// The steps of a path as a server reads them: /%61pp, //app, /a/../app and /app%2Fx are all in /app. Capitals don't count, so a part that is left alone isn't opened by another spelling
function steps(path) {
  const plain = path.replace(/(?:%[\da-f]{2})+/gi, x => Buffer.from(x.replaceAll('%', ''), 'hex').toString()).normalize('NFC').toLowerCase(), out = [];
  for (const s of plain.split(/[\\/]+/)) if (s === '..') out.pop(); else if (s && s !== '.') out.push(s); return out;
}
const within = (path, part) => steps(part).every((s, i) => path[i] === s);
// Real endings of files only, because a page may be called /vs/cal.com or /asha.rao. A script has to stay out, so /blog/next.js does too
const isFile = (name = '') => /\.(?:pdf|jpe?g|png|gif|webp|svg|avif|ico|bmp|tiff?|heic|mp[34]|m4[av]|webm|mov|avi|mkv|wav|og[gv]|aac|flac|woff2?|ttf|otf|eot|zip|rar|7z|t?gz|tar|dmg|exe|msi|apk|css|m?js|map|json|xml|txt|csv|ics|vcf|docx?|xlsx?|pptx?|od[tsp]|rtf|epub|rss|atom|wasm|webmanifest)$/.test(name);
// The address of a page this brand looks after, without what stands behind ? and #, or null. row: what about(b, brandId) gives. href: a whole address, from anywhere.
// It is always on the brand's own website, whatever was asked: an address of another brand can't come out of it
export function pageOf({ website, only, leave }, href) {
  let u; try { u = new URL(href); } catch { return null; }
  if (!website || !/^https?:$/.test(u.protocol) || u.port || u.username || u.password || bare(u.hostname) !== bare(new URL(website).hostname) || u.href.length > MOST.url) return null;
  const path = steps(u.pathname); if (isFile(path.at(-1)) || leave.some(p => within(path, p)) || (only.length && !only.some(p => within(path, p)))) return null;
  return website + u.pathname;
}

// ---------- our own phone and email ----------
// Digits in Hindi and Marathi, and wide ones (９), count too
const digits = (s) => s.replace(/[०-९０-９]/g, d => d.charCodeAt(0) - (d < '０' ? 0x966 : 0xff10)).replace(/\D/g, ''), D = '[\\d०-९０-９]', each = (n) => [...n].map(d => `[${d}${String.fromCharCode(0x966 + Number(d), 0xff10 + Number(d))}]`);
// Between two digits of ours anything but letters, digits, money and a mark may stand, because all ten must follow. In front, where 0 or 91 may belong to something else, only what parts a number. %20: as written in a link
const GAP = '(?:[^\\p{L}\\p{N}\\p{Sc}\\[\\]@%]|%[\\da-f]{2}){0,40}', SHORT = '(?:[\\s\\p{Cf}\\p{Pd}\\u2212()+＋./]|%[\\da-f]{2}){0,4}', CODE = '(?<=%[\\da-f]{2})';
// A number without 0, 91 or +91 in front: the form two of them are compared in
const core = (p) => { const n = digits(p).replace(/^0+/, ''); return n.length >= 12 ? n.replace(/^910?/, '') : n; };
// An address as people write it to hide it from programs: hello [at] one [dot] example, also with spaces and letters nobody sees
const AIR = '[\\s\\p{Cf}]{0,5}', said = (word) => `[\\[({]\\s?${word}\\s?[\\])}]`, AT = `${AIR}(?:[@＠]|%40|${said('at')})${AIR}`, DOT = `(?:\\p{Cf}?\\.\\p{Cf}?|${AIR}${said('dot')}${AIR})`;
const address = (e) => sameEmail(e).split('@').map(x => x.replaceAll('+', '\\+').replaceAll('.', DOT)).join(AT) + `(?!${DOT}?[\\w-])`, ownEmail = (e) => new RegExp(`(?:(?<![\\w.+-])|${CODE})${address(e)}`, 'giu');
// Not when it is the beginning of an email address, unless that one is ours and only stands right behind it. So phones come first
const ownPhone = (p, emails) => new RegExp(`(?:(?<!${D})|${CODE})(?:\\((?=[^()]{1,8}\\)))?(?:[+＋][( ]{0,2})?${[`${each('0')}{1,2}`, each('91').join(''), each('0')].map(n => `(?:${n}${SHORT})?`).join('')}${each(core(p)).join(GAP)}(?:(?<=\\(${D}{1,8})\\))?(?!${D}|${emails.length ? `(?!${emails.map(address).join('|')})` : ''}[\\w.+-]{0,60}@)`, 'giu');
const mark = (what, i) => `[our ${what}${i ? ` ${i + 1}` : ''}]`, MARK = /(\[(?:our (?:phone|email)(?: \d{1,2})?|phone|email)\])/;
// A number of 7 or 8 digits right behind ours, as in "90000 12345 / 2234567". hidePeople knew it by what stood before it. Two years are not one, and two prices behind a space aren't either
const SEEN = '\\[our phone(?: \\d{1,2})?\\]', SPACE = '[ \\t\\u00a0]', BESIDE = new RegExp(`(${SEEN}${SPACE}*[(/\\u2013-]${SPACE}*)(?!(?:19|20)\\d\\d[ -](?:19|20)\\d\\d)(?:${D}{7,8}|${D}{3,4}[ -]${D}{4})(?!${D})|(${SEEN}${SPACE}+)${D}{7,8}(?!${D})`, 'g');
// Our own phone and email as marks: [our phone], the second [our phone 2]. Everybody else's are hidden. about: the part "about" of what about() gives, with phones and emails.
// Marks that are there stay, and what stands between them is looked at piece by piece, because hidePeople takes the word "phone" in a mark for the one before a number
export function mask(words, own) {
  const { phones, emails } = own, was = String(words ?? ''); let s = was; phones.forEach((p, i) => { s = s.replace(ownPhone(p, emails), mark('phone', i)); }); emails.forEach((e, i) => { s = s.replace(ownEmail(e), mark('email', i)); });
  s = s.replace(BESIDE, '$1$2[phone]').split(MARK).map(x => hidePeople(x)).join(''); return s === was ? s : mask(s, own); // until nothing changes, so doing it once more later doesn't either
}
// The real ones in place of the marks, as they were typed. A mark we have nothing for stays
export const unmask = (words, { phones, emails }) => { const real = new Map([...phones.map((p, i) => [mark('phone', i), p]), ...emails.map((e, i) => [mark('email', i), e])]); return String(words ?? '').split(MARK).map(x => real.get(x) ?? x).join(''); };

// ---------- what the owner does ----------
// Each answers { ok, said } or { error, box }. All of it is saved, or nothing
function act(b, brandId, user, work) {
  if (user?.role !== 'owner') return { error: 'Only the owner can change this.' };
  return b.together(() => { const now = about(b, brandId); return now ? work(now, rowOf(b, now.brandId)) : { error: "Can't find that brand." }; });
}
function put(b, { brandId }, user, action, cols) {
  const names = Object.keys(cols), values = Object.values(cols);
  if (rowOf(b, brandId)) b.db.prepare(`UPDATE creater_brands SET ${names.map(k => `${k}=?`)} WHERE brand_id=?`).run(...values, brandId); else b.db.prepare(`INSERT INTO creater_brands (brand_id,${names}) VALUES (?,${names.map(() => '?')})`).run(brandId, ...values);
  b.log({ userId: user.id, action: `creater: ${action}`, detail: { brand: brandId } });
}
const columns = ({ website, only, leave, about: words }) => ({ website, only_json: JSON.stringify(only), leave_json: JSON.stringify(leave), about_json: JSON.stringify(words) });
const others = (b, id) => b.brands.all().filter(x => x.id !== id).map(x => about(b, x.id));
const taken = (b, id, website) => website && others(b, id).some(x => x.website && bare(new URL(x.website).hostname) === bare(new URL(website).hostname)) ? { error: 'Another brand has this website already.', box: 'website' } : null;
const meets = (b, id, shift) => others(b, id).some(x => x.shift && wrongShifts([{ brandId: id, ...shift }, { brandId: x.brandId, ...x.shift }]));

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v), listOf = (v) => (Array.isArray(v) && v.every(x => typeof x === 'string') ? v.map(x => x.trim()).filter(Boolean) : null), once = (list, key) => [...new Map(list.map(x => [key(x), x]).reverse()).values()].reverse();
// body: the same form as about(), { website, only, leave, about: { … } }. What isn't in it stays as it is
export function saveAbout(b, brandId, body, user) {
  return act(b, brandId, user, (now, row) => {
    const no = (box, error) => ({ error, box }), typed = isObject(body) ? body.about ?? {} : null; if (!isObject(typed)) return { error: 'Something is missing. Load this page again.' };
    const next = { website: now.website, only: now.only, leave: now.leave, about: { ...now.about } };
    if (body.website != null) { const o = body.website === '' ? { website: '' } : origin(typeof body.website === 'string' ? body.website.trim() : ''); if (o.error) return no('website', o.error); next.website = o.website; }
    const moved = next.website !== now.website, same = moved && taken(b, now.brandId, next.website); if (same) return same;
    for (const k of ['only', 'leave']) if (body[k] != null) {
      const list = listOf(body[k]); if (!list || list.some(p => p.length > MOST.part || !/^\/[^\s?#*\\]*$/.test(p))) return no(k, "Write each part as it stands behind the website's address, such as /app."); if (list.length > MOST.parts) return no(k, `Keep to ${MOST.parts} parts.`); next[k] = [...new Set(list)];
    }
    if ((next.only.length ? next.only : ['/']).every(p => next.leave.some(l => within(steps(p), l)))) return no('leave', 'This leaves nothing of the website to look after.');
    for (const [k, name] of Object.entries(TEXTS)) if (typed[k] != null) { if (typeof typed[k] !== 'string') return no(k, `Write ${name} as words.`); next.about[k] = text(typed[k]); if (next.about[k].length > MOST.text) return no(k, 'Use at most 5,000 letters.'); }
    const aims = next.about.aims.split('\n').map(x => x.trim()).filter(Boolean); if (aims.length > MOST.aims) return no('aims', 'Write at most three aims, one on each line.'); next.about.aims = aims.join('\n');
    for (const [k, name, fits, key] of [['phones', 'phone number', (p) => /^[+＋\d०-९０-９\s\u2010-\u2015().\/-]+$/.test(p) && digits(p).length <= 15 && /^\d{10,13}$/.test(core(p)), core], ['emails', 'email address', (e) => e.length <= 200 && /^[\w.+-]{1,64}@[\w-]+(?:\.[\w-]+)+$/.test(e), sameEmail]]) if (typed[k] != null) {
      const list = listOf(typed[k]), bad = list?.find(x => !fits(x)); if (!list || bad) return no(k, bad ? `"${bad.slice(0, 40)}" is not one whole ${name}.` : `Write each ${name} on its own line.`); next.about[k] = once(list, key); if (next.about[k].length > MOST.own) return no(k, `Keep to ${MOST.own}.`);
    }
    const stops = moved || !next.website || NEEDED.some(k => !next.about[k]), held = row?.right_at || row?.on_at;
    put(b, now, user, 'about the brand saved', { ...columns(next), ...(moved && { sitemap_at: null }), ...(stops && { right_at: null, right_by: null, on_at: null }) }); return { ok: true, said: stops && held ? `Saved. ${AGAIN}` : 'Saved' };
  });
}
// Keeps what the owner saw, so an older tool can't change it afterwards
export function sayRight(b, brandId, user) {
  return act(b, brandId, user, (now) => {
    if (now.missing.length) return { error: `Fill in first: ${now.missing.map(k => TEXTS[k] ?? k).join(', ')}.`, box: now.missing[0] }; const same = taken(b, now.brandId, now.website); if (same) return same;
    if (!now.rightAt) put(b, now, user, 'about the brand is right', { ...columns(now), right_at: b.now(), right_by: user.id }); return { ok: true, said: 'This is right now' };
  });
}
// Switching on keeps the hours too, so a brand that is added later can't move them
export function switchBrand(b, brandId, on, user) {
  return act(b, brandId, user, (now) => {
    if (typeof on !== 'boolean') return { error: 'Choose on or off.' };
    if (on && !now.rightAt) return { error: 'Say "This is right" on the page About the brand first.' }; if (on && !now.shift) return { error: 'Choose its days and hours first.' }; if (on && !now.on && meets(b, now.brandId, now.shift)) return TOGETHER;
    if (on !== now.on) put(b, now, user, `switched ${on ? 'on' : 'off'}`, on ? { on_at: b.now(), ...hours(now.shift) } : { on_at: null }); return { ok: true, said: on ? 'Its shifts are on' : 'Its shifts are off' };
  });
}
const hours = ({ days, from, to, runs, checks }) => ({ days_json: JSON.stringify(days), from_min: from, to_min: to, runs, checks });
// The base's words for a wrong shift are for programmers. These are for the owner
const WRONG = [[/^runs/, 'runs', 'The runs of a shift are a whole number from 1 to 30.'], [/^checks/, 'checks', 'The checks of a shift are a whole number from 0 to 30.'], [/lasts/, 'to', 'A shift lasts at least 30 minutes.'], [/./, 'to', 'The end comes after the start, on the same day.']];
export function saveShift(b, brandId, body, user) {
  return act(b, brandId, user, (now) => {
    const { days, from, to, runs, checks } = body ?? {}, shift = { days, from, to, runs, checks }; if (!Array.isArray(days) || !days.length || days.some(d => !Number.isInteger(d) || d < 0 || d > 6)) return { error: 'Choose at least one day.', box: 'days' };
    shift.days = [...new Set(days)].sort(); const why = wrongShifts([{ brandId: now.brandId, ...shift }]); if (why) { const [, box, error] = WRONG.find(([re]) => re.test(why)); return { error, box }; }
    if (meets(b, now.brandId, shift)) return { ...TOGETHER, box: 'from' };
    const moved = ['days', 'from', 'to'].some(k => String(shift[k]) !== String(now.shift?.[k])); // new hours count from now: nothing was missed under them before
    put(b, now, user, 'hours saved', { ...hours(shift), ...(now.on && moved && { on_at: b.now() }) }); return { ok: true, said: 'Saved' };
  });
}
