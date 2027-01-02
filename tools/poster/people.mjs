// people.mjs — finds people on X by a word in their bio or the link on their profile, a few at a time, because X charges for each one.
// X can search bios but not links. So links are found through posts of the last 7 days that share the address, and then checked on the profile.
import { money, PRICE, spend } from '../../base/x.mjs';

const DAY = 86_400_000, EACH = 10, LOOKS = 6, QUIET = 14 * DAY;
export const MOST = 2 * EACH * (PRICE.user + PRICE.read); // what one look can cost: a profile and one post for each
const FIELDS = 'user.fields=created_at,description,entities,location,name,protected,public_metrics,url,username';
const saved = (O) => ({ word: '', at: 0, looks: 0, usd: 0, next: { bio: '', link: '' }, seen: {}, ...O.getSetting('poster_people', {}) }); // next: '' is the start, null is the end
const timeOf = (id) => (/^\d{16,19}$/.test(id ?? '') ? Number((BigInt(id) >> 22n) + 1288834974657n) : null); // X puts the time in a post's number
const open = (s) => s.looks < LOOKS && Object.values(s.next).some(n => n !== null);

function person(u, last, word) {
  const real = (list) => (list ?? []).map(e => [e.url, e.expanded_url || e.display_url || e.url]), has = (t) => String(t).toLowerCase().includes(word.toLowerCase());
  const bio = real(u.entities?.description?.urls).reduce((t, [short, long]) => t.replaceAll(short, long.replace(/^https?:\/\//, '')), String(u.description ?? '')), link = real(u.entities?.url?.urls)[0]?.[1] ?? '';
  const m = u.public_metrics ?? {}, weeks = Math.max(1, ((last ?? 0) - Date.parse(u.created_at)) / (7 * DAY));
  return { name: String(u.name ?? ''), username: u.username, location: String(u.location ?? ''), bio, link: /^https?:\/\//.test(link) ? link : '', followers: m.followers_count ?? 0, lastAt: last, weekly: Math.round((m.post_count ?? 0) / weeks) || 0, closed: !!u.protected, where: has(bio) ? (has(link) ? 'both' : 'bio') : has(link) ? 'link' : null };
}

// What the screen shows. Nobody is dropped silently: the ones left out are counted
export function people(O) {
  const s = saved(O), all = Object.values(s.seen), on = all.filter(p => p.where), good = on.filter(p => !p.closed && p.lastAt && s.at - p.lastAt < QUIET);
  return { word: s.word, at: s.at, usd: s.usd, most: MOST, more: s.looks > 0 && open(s), quiet: on.length - good.length, elsewhere: all.length - on.length, list: good.sort((a, b) => b.followers - a.followers).map(({ closed, ...p }) => p) };
}

const NO = { 402: 'X has no credit left for this app. Add some in the X Developer Console.', 429: 'X asked the app to wait. Try again in 15 minutes.' };
// get(path) asks X. One look: ten people by bio, and ten posts that share the address
export async function findPeople(O, { word, more }, { get, user, now }) {
  const old = saved(O); more ||= old.word === word && now - old.at < DAY; // the same word on the same day goes on: starting again would pay twice
  const s = more ? old : { word, at: 0, looks: 0, usd: 0, next: { bio: '', link: /^[^\s@]+\.[^\s@]+$/.test(word) ? '' : null }, seen: {} };
  if (more && !open(old)) return { error: old.looks >= LOOKS ? `This word was looked for ${LOOKS} times, which is the limit.` : 'X has no more people for this word.' };
  let error = null, asked = false;
  for (const [where, path] of [['bio', `/2/users/search?query=${encodeURIComponent(s.word)}&max_results=${EACH}&expansions=most_recent_post_id&${FIELDS}`], ['link', `/2/tweets/search/recent?query=${encodeURIComponent(`url:"${s.word}" -is:retweet`)}&max_results=${EACH}&expansions=author_id&${FIELDS}`]]) {
    if (s.next[where] === null) continue;
    let r; try { r = await get(path + (s.next[where] && `&next_token=${encodeURIComponent(s.next[where])}`)); } catch { error = "X can't be reached. Try again."; break; }
    if (!r.ok) { error = NO[r.status] ?? `X answered ${r.status}: ${String(r.body.detail || r.body.title || 'no reason given').slice(0, 200)}`; break; }
    const data = r.body.data ?? [], bio = where === 'bio', users = bio ? data : r.body.includes?.users ?? [], posts = bio ? r.body.includes?.posts ?? r.body.includes?.tweets ?? [] : data;
    const usd = users.length * PRICE.user + posts.length * PRICE.read; spend(O, usd, { at: now }); s.usd = Math.round((s.usd + usd) * 1000) / 1000;
    for (const u of users) { const last = Math.max(0, ...(bio ? [u.most_recent_post_id] : posts.filter(p => p.author_id === u.id).map(p => p.id)).map(timeOf), s.seen[u.id]?.lastAt ?? 0) || null; s.seen[u.id] = person(u, last, s.word); }
    s.next[where] = r.body.meta?.next_token ?? null; asked = true;
  }
  if (asked) { s.looks++; s.at = now; O.setSetting('poster_people', s); O.log({ userId: user.id, action: 'looked for people on X' }); }
  return error ? { error } : { ok: true };
}

export function wrongWord(word) {
  return typeof word === 'string' && /^[\p{L}\p{M}\p{N} _.&-]{3,50}$/u.test(word) && /[\p{L}\p{N}]/u.test(word) ? null : 'Type a word or an address of 3 to 50 letters, without quotation marks.';
}
export const tooDear = (O) => (money(O).budget - money(O).used < MOST ? 'The budget in Settings has too little left for this.' : null);
