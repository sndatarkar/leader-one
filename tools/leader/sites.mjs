// Check website: Leader opens the websites of the next businesses Mailer would write to. What it can't read, a person looks at.
import { checkMailDomain } from '../../base/email/domains.mjs';
import { webOf } from '../../base/look.mjs';
import { checkOf, howMany, rawCheck, saveCheck, toWrite, whoChose } from '../../base/site-checks.mjs';
import { hidePeople } from '../../base/text.mjs';
import { classifyWeb } from '../../base/web-kind.mjs';
import { websiteOf } from '../../base/website.mjs';
import { scoreSome } from './scores.mjs';
import { isOff, stateOf } from './db.mjs';
import { CHOSE, findCode } from './rules.mjs';

const DAY = 86400_000, AHEAD = 40, MOST = 30, FRESH = 30 * DAY, OLD = 7 * DAY, LEAST = 80;
const GONE = { error: "This business isn't on the list any more." };
const web = (v) => { try { const u = new URL(v); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; } };

// Those that wait for a person: the ones waiting longest than a week first, then in Mailer's order
function waiting(b) {
  let left = howMany(b); const out = [];
  if (left) for (const l of toWrite(b)) { const c = checkOf(b, l); if (c?.state === 'person') { out.push({ l, c, old: b.now() - c.person_at >= OLD }); if (!--left) break; } }
  return out.sort((x, y) => y.old - x.old);
}
const shape = ({ l, c, old }) => ({ key: l.key, name: l.name || 'No name', kind: l.category, area: l.locality, rating: l.rating || null, reviews: l.review_count ?? null, reason: c.reason, old, since: c.person_at });
export function list(b) { const rows = waiting(b).map(shape); return { rows, total: rows.length }; }
export function noteLine(b) { const n = waiting(b).length; return n ? `${n} ${n === 1 ? 'website' : 'websites'} to check by hand` : ''; }

// Is their email address on the website's own domain, and does that domain take no email? Then an email would only come back
async function takesMail(b, l) {
  const site = websiteOf(l.website).website, domain = String(l.email).toLowerCase().split('@').pop(); if (!site || (domain !== site && !domain.endsWith('.' + site)) || b.outside.checksOff) return true;
  return await checkMailDomain(b, l.email, { now: b.now(), ...(b.outside.resolver && { resolver: b.outside.resolver }) }) !== 'no';
}
export async function read(b, code) {
  const hit = waiting(b).find(x => findCode(x.l.key) === code); if (!hit) return GONE; const { l, c } = hit;
  return { ...shape(hit), website: web(l.website), address: l.website, mapsUrl: web(l.maps_url), first: c.first_at, last: c.last_at, mail: await takesMail(b, l) };
}

// ---------- the look ----------
// The next ones Mailer would write to, without those that wait. What isn't known, or is a month old, is opened
function due(b) {
  const out = []; let n = 0;
  for (const l of toWrite(b)) {
    if (classifyWeb(l.website).kind === 'own') {
      const c = checkOf(b, l), now = b.now();
      if (c && (c.state === 'person' || c.state === 'nomail' || (c.state === 'again' && c.next_at > now))) continue;
      if (!c || c.state === 'again' || (c.state === 'ok' && now - c.last_at >= FRESH)) out.push(l);
    }
    if (++n === AHEAD) break;
  }
  return out;
}
// What a look means for this website. A refusal and an empty page will be the same tomorrow, so a person looks at once
function outcome(b, r, was) {
  const now = b.now(); if (r.text) return { state: 'ok', last_at: now };
  const tries = (was?.state === 'again' ? was.tries : 0) + 1, person = tries > 1 || ['refused', 'thin'].includes(r.why);
  return { state: person ? 'person' : 'again', reason: r.why, tries, first_at: (tries > 1 && was.first_at) || now, last_at: now, next_at: person ? null : now + DAY, person_at: person ? now : null };
}
export async function look(b) {
  if (b.outside.checksOff) return;
  const { openSite, online } = webOf(b), todo = due(b); let n = waiting(b).length;
  for (const l of todo) {
    if (isOff(b) || n >= MOST) return;
    const r = await b.busy('website', () => openSite(l.website));
    if (!r.text && ['gone', 'silent'].includes(r.why) && !await online()) return; // our own internet is down: that says nothing about them
    const is = stateOf(b).q.getLead.get(l.key), was = is && checkOf(b, is); if (is?.website !== l.website || ['person', 'works', 'none', 'nomail'].includes(was?.state)) continue; // someone was here meanwhile
    const next = outcome(b, r, was); saveCheck(b, l.key, l.website, next); if (next.state === 'person') n++;
  }
}

// ---------- what a person chooses ----------
const SITE = 'website, has_website, web_kind, web_platform, web_group, contacts_at, audit_json, audit_status, has_booking, has_social, socials_json';
const both = (b, key) => ({ check: rawCheck(b, key), site: b.db.prepare(`SELECT ${SITE} FROM gmaps_leads WHERE key=?`).get(key) ?? null });
const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
// The business while it still waits, or why not. Two people may have it open
function open(b, key) {
  const l = stateOf(b).q.getLead.get(String(key)), c = l && checkOf(b, l); if (c?.state === 'person') return { l, c };
  const who = whoChose(b, c);
  return who ? { error: `${who} was here first and chose "${CHOSE[c.state] ?? CHOSE.address}".` } : GONE;
}
// Saves it with Undo, which puts the check and the address back as they were
function choose(b, key, user, fn, said) {
  const was = both(b, key); let is;
  return b.undo.around(user, () => { fn(); scoreSome(b, [key]); is = both(b, key); b.log({ userId: user.id, action: 'website checked', leadKey: key, detail: { state: is.check.state } }); return { ok: true, said }; }, () => {
    if (!same(both(b, key), is)) return { error: "This can't be undone, because it was changed again since." };
    const { key: _, website, ...row } = was.check; saveCheck(b, key, website, row);
    b.db.prepare(`UPDATE gmaps_leads SET ${SITE.split(', ').map(k => `${k}=?`)} WHERE key=?`).run(...Object.values(was.site), key); scoreSome(b, [key]);
  });
}
const chosen = (b, user, c, d) => ({ ...c, next_at: null, user_id: user.id, chosen_at: b.now(), ...d });

export function works(b, key, { lines }, user) {
  const o = open(b, key); if (o.error) return o; const { l, c } = o;
  const text = hidePeople(String(lines ?? '').replace(/\r\n?/g, '\n')).trim().slice(0, 5000); if (text.length < LEAST) return { error: `Paste a little more: at least ${LEAST} characters.` };
  return choose(b, l.key, user, () => saveCheck(b, l.key, l.website, chosen(b, user, rest(c), { state: 'works', lines: text })), 'Saved. Claude can write from these lines');
}
export async function none(b, key, user) {
  const first = open(b, key); if (first.error) return first; const mail = await takesMail(b, first.l), o = open(b, key); if (o.error) return o; const { l, c } = o; // asked again: the look at the domain took a moment
  return choose(b, l.key, user, () => saveCheck(b, l.key, l.website, chosen(b, user, rest(c), { state: mail ? 'none' : 'nomail' })), mail ? 'Saved. Claude can write a general email' : 'Saved. They get no email, because their address takes none');
}
export async function address(b, key, { website }, user) {
  const first = open(b, key); if (first.error) return first;
  const typed = String(website ?? '').trim(), url = websiteOf(typed).skip === 'invalid' ? null : web(/^https?:\/\//i.test(typed) ? typed : `https://${typed}`); if (!url) return { error: "This address can't be used. Write it like sample.com." };
  const kind = classifyWeb(url), r = kind.kind !== 'own' || b.outside.checksOff ? { text: 'not opened' } : await b.busy('website', () => webOf(b).openSite(url)), o = open(b, key); if (o.error) return o; const { l } = o;
  const now = b.now(), d = r.text ? { state: 'ok' } : { state: 'person', reason: r.why, tries: 1, first_at: now, person_at: o.c.person_at };
  return choose(b, l.key, user, () => {
    b.db.prepare(`UPDATE gmaps_leads SET website=?, has_website='YES', web_kind=?, web_platform=?, web_group=?, contacts_at=NULL, audit_json='{}', audit_status='error', has_booking=CASE WHEN COALESCE(booking_link,'')='' THEN 'UNKNOWN' ELSE has_booking END, has_social='UNKNOWN', socials_json='{}' WHERE key=?`).run(url, kind.kind, kind.platform, kind.group, l.key);
    saveCheck(b, l.key, url, { ...d, last_at: now, user_id: user.id, chosen_at: now });
  }, r.text ? 'Address saved. Claude can write' : 'Address saved, but it still needs a look');
}
const rest = ({ key, website, ...c }) => c;
