// People we must never contact again, by email, phone or website. Every tool shares it. The lines are written here; the
// customers they belong to are marked by the database itself (see db.mjs), and checked again here at every start.
import crypto from 'node:crypto';
import { websiteOf } from './website.mjs';
import { group, visible } from './customers.mjs';
import { line } from './history.mjs';
import { skipWaiting } from './old-work.mjs';
import { ask, together } from './together.mjs';
import { samePhone } from './text.mjs';
import { note, noteRow } from './undo.mjs';

const mail = (e) => String(e || '').trim().toLowerCase();
const last10 = (p) => { const d = samePhone(p); return d.length === 10 ? d : ''; };

// A website is blocked by its own entry, by one for its subdomain or parent, or by an email address at it.
// The list is read once, so a large import can ask about every website.
const family = (site) => { const out = [site]; for (let i; (i = site.indexOf('.')) >= 0;) out.push(site = site.slice(i + 1)); return out; };
export const BOUNCED = 'Email bounced'; // stops that address, and nobody else
const byEmail = (O) => O.db.prepare(`SELECT email FROM dnc WHERE email LIKE '%_@_%' AND reason IS NOT '${BOUNCED}'`).all().map(r => r.email.toLowerCase().split('@').pop());
const bySite = (O) => O.db.prepare('SELECT domain FROM dnc WHERE domain IS NOT NULL UNION SELECT website FROM never_sites').all().map(r => r.domain);
export function related(domains, alone = []) {
  const sites = new Set([...domains, ...alone]), parents = new Set(domains.flatMap(family));
  return (site) => parents.has(site) || family(site).some(x => sites.has(x));
}
export const websiteBlocks = (O) => related(bySite(O), byEmail(O));

const find = (O, email, phone) => ask(O, `SELECT id FROM dnc WHERE (?1<>'' AND email=?1) OR (?2<>'' AND phone=?2) LIMIT 1`).get(email, phone);
// Someone whose details were deleted is remembered only as a keyed hash of their email. The key is made once and
// stays in leads.db, so a restored backup still knows them.
export function hashOf(O, email, make = false) {
  let key = O.getSetting('dncKey'); if (!key && make) O.setSetting('dncKey', key = crypto.randomBytes(32).toString('hex'));
  return scramble(key, email);
}
const scramble = (key, same) => (key && same ? crypto.createHmac('sha256', key).update(same).digest('hex') : null);
// Whether a number or an address is known only in its scrambled form: from someone who was deleted, or from a blocked private entry
export const scrambled = (O, same) => scrambledCheck(O)(same);
// The same for many: the key and the scrambled entries are read one time
function scrambledCheck(O) {
  let all, key;
  return (same) => {
    if (!same) return false; all ??= new Set(ask(O, `SELECT email_hash h FROM dnc WHERE email_hash IS NOT NULL UNION SELECT website FROM never_sites WHERE instr(website,'.')=0`).all().map(r => r.h));
    return all.size > 0 && all.has(scramble(key ??= O.getSetting('dncKey'), same));
  };
}
export const isDnc = (O, who) => dncCheck(O)(who);
// The same for many people at once: the websites and the scrambled entries are read one time. So make a new one for each task, and never keep it
export function dncCheck(O) {
  let blocks, at; const known = scrambledCheck(O);
  return ({ email, phone, domain } = {}) => {
    const site = websiteOf(domain).website, e = mail(email), p = last10(phone);
    return !!find(O, e, p) || known(e) || known(p) || (!!site && (blocks ??= websiteBlocks(O))(site))
      || (!!domain && !!ask(O, 'SELECT 1 FROM dnc WHERE domain=?').get(mail(domain))) // a directory that Prospector blocked before those were left out
      || (e.includes('@') && (at ??= related(bySite(O)))(e.split('@').pop())); // an address at a blocked website
  };
}

// The number in a WhatsApp link from Google
export const chatOf = (find) => String(find.whatsapp ?? '').match(/^https?:\/\/(?:wa\.me\/|api\.whatsapp\.com\/send\/?\?(?:.*&)?phone=)\+?(\d{10,15})/)?.[1] ?? find.whatsapp;
// One rule for Leader and Mailer: a find is blocked by any number, address or website of theirs
export function findCheck(O) { const no = dncCheck(O); return (find) => no({ email: find.email, phone: find.phone, domain: find.website }) || (!!find.whatsapp && no({ phone: chatOf(find) })); }

// hide: keep only a hash of the email address, not the address
export function addDnc(O, { email, phone, domain, hide = false, reason = '', userId = null, now = Date.now() }) {
  const whole = mail(email), e = hide ? null : whole || null, h = hide ? hashOf(O, whole, true) : null, p = last10(phone) || null, d = websiteOf(domain).website || null;
  if (!e && !h && !p && !d) throw new Error('Enter an email address, a phone number or a website.');
  const had = O.db.prepare('SELECT id, reason FROM dnc WHERE email IS ? AND email_hash IS ? AND phone IS ? AND domain IS ?').get(e, h, p, d);
  if (had) { noteRow(O, 'dnc', had.id); if (had.reason === BOUNCED && reason !== BOUNCED) { O.db.prepare('UPDATE dnc SET reason=?, added_by=?, ts=? WHERE id=?').run(reason, userId, now, had.id); } return had.id; } // now it is a real no
  const id = Number(O.db.prepare('INSERT INTO dnc (email,email_hash,phone,domain,reason,added_by,ts) VALUES (?,?,?,?,?,?,?)').run(e, h, p, d, reason, userId, now).lastInsertRowid); noteRow(O, 'dnc', id, null);
  if (h) O.db.prepare(`UPDATE customers SET never_at=? WHERE never_at IS NULL AND id IN (SELECT customer_id FROM customer_contacts WHERE kind='email' AND same=?)`).run(now, whole); // the database can't recognise a hash
  O.log({ userId, action: 'do not contact added', detail: { id, reason } });
  return id;
}

export function removeDnc(O, id, user) {
  if (user?.role !== 'owner') return { error: 'Only the owner can remove this.' };
  const row = O.db.prepare('SELECT domain, email, email_hash, phone FROM dnc WHERE id=?').get(Number(id) || 0);
  if (row?.domain || row?.email_hash) return { error: "This entry can't be removed from the list." };
  if (!row) return { error: "Can't find that entry." };
  together(O, () => {
    O.db.prepare('DELETE FROM dnc WHERE id=?').run(Number(id)); const still = blocker(O); // its customers are free again, unless something else blocks them
    for (const { id: c } of O.db.prepare(`SELECT DISTINCT customer_id id FROM customer_contacts WHERE same=? OR (same=? AND wrong_at IS NULL)`).all(mail(row.email), row.phone ?? '')) { const rows = group(O, c); if (!rows.some(still)) for (const x of rows) O.db.prepare('UPDATE customers SET never_at=NULL WHERE id=?').run(x.id); }
  });
  O.log({ userId: user.id, action: 'do not contact removed', detail: { id: Number(id) } });
  return { ok: true };
}
export const listDnc = (O) => O.db.prepare('SELECT * FROM dnc ORDER BY id DESC').all();

// ---------- for customers ----------
// Whether an entry is blocked, by the same rule as the database's own, and also by the hash of an address. The list is read once
export function blocker(b) {
  const lines = b.db.prepare(`SELECT email, phone, email_hash FROM dnc WHERE reason IS NOT '${BOUNCED}'`).all(), set = (k) => new Set(lines.map(l => l[k]).filter(Boolean)), emails = new Set([...set('email')].map(mail)), phones = set('phone'), hashes = new Set([...set('email_hash'), ...bySite(b).filter(s => !s.includes('.'))]), at = related(bySite(b));
  const contacts = b.db.prepare('SELECT kind, same, wrong_at FROM customer_contacts WHERE customer_id=?');
  const known = (same) => hashes.size > 0 && hashes.has(hashOf(b, same));
  return (c) => (!!c.site && at(c.site)) || contacts.all(c.id).some(x => (x.kind === 'email' ? emails.has(x.same) || at(x.same.split('@').pop()) || known(x.same) : !x.wrong_at && x.same.length === 10 && (phones.has(x.same) || known(x.same))));
}
// true: they may not be contacted. A bounced address counts for that address, not for the customer
export function has(b, { customerId, phone, email, website } = {}) {
  if (customerId != null) { const rows = group(b, customerId); if (rows.some(c => c.never_at) || rows.some(blocker(b))) return true; }
  return (phone != null || email != null || website != null) && isDnc(b, { phone, email, domain: website });
}
// Customers who share a number, an address or a website with these: a block of one marks them as well
export function alike(b, ids) {
  const all = JSON.stringify(ids), sites = b.db.prepare('SELECT site FROM customers WHERE site IS NOT NULL AND id IN (SELECT value FROM json_each(?))').all(all).map(r => r.site), near = related(sites);
  const by = b.db.prepare('SELECT DISTINCT customer_id id FROM customer_contacts WHERE same IN (SELECT same FROM customer_contacts WHERE customer_id IN (SELECT value FROM json_each(?)))').all(all).map(r => r.id);
  const at = sites.length ? [...b.db.prepare('SELECT id, site FROM customers WHERE site IS NOT NULL').all().filter(c => near(c.site)), ...b.db.prepare(`SELECT customer_id id, same FROM customer_contacts WHERE kind='email'`).all().filter(c => near(c.same.split('@').pop()))].map(c => c.id) : [];
  return [...new Set([...ids, ...by, ...at].flatMap(id => group(b, id).map(c => c.id)))];
}
// What a person blocks by hand and may allow again: a website, or a private number or address in its scrambled form
function keep(b, what, customerId, user) {
  const had = b.db.prepare('SELECT rowid r FROM never_sites WHERE website=?').get(what); if (had) return noteRow(b, 'never_sites', had.r);
  noteRow(b, 'never_sites', Number(b.db.prepare('INSERT INTO never_sites (website,customer_id,at,user_id) VALUES (?,?,?,?)').run(what, customerId, b.now(), user?.id ?? null).lastInsertRowid), null);
}
export function block(b, customerId, why, user) {
  if (!visible(b, customerId, user).length) return { error: "Can't find that customer." };
  return together(b, () => {
    const rows = group(b, customerId), ids = rows.map(c => c.id), hidden = new Set(rows.filter(c => c.tool === 'prospector').map(c => c.id)), reason = String(why || 'Never contact').slice(0, 200), at = b.now(); note(b, alike(b, ids));
    for (const c of b.db.prepare('SELECT * FROM customer_contacts WHERE customer_id IN (SELECT value FROM json_each(?))').all(JSON.stringify(ids))) {
      if (c.kind !== 'email' && (c.same.length !== 10 || c.wrong_at)) continue; // a wrong number is someone else's
      if (!hidden.has(c.customer_id)) { addDnc(b, { [c.kind === 'email' ? 'email' : 'phone']: c.same, reason, userId: user?.id ?? null, now: at }); continue; }
      keep(b, hashOf(b, c.same, true), c.customer_id, user); b.db.prepare('UPDATE customers SET never_at=? WHERE never_at IS NULL AND id IN (SELECT customer_id FROM customer_contacts WHERE same=? AND (kind=\'email\' OR wrong_at IS NULL))').run(at, c.same); // the database can't recognise a hash
    }
    for (const c of rows) if (c.site) keep(b, c.site, c.id, user);
    b.db.prepare('UPDATE customers SET never_at=? WHERE never_at IS NULL AND id IN (SELECT value FROM json_each(?))').run(at, JSON.stringify(ids));
    skipWaiting(b, ids, 'never contact'); line(b, { customerId: rows.find(c => c.id === Number(customerId)).id, tool: hidden.has(Number(customerId)) ? 'prospector' : 'base', what: 'never', text: reason, user });
    return { ok: true, said: 'Never contacted again' };
  });
}
export function allow(b, customerId, user) {
  if (user?.role !== 'owner') return { error: 'Only the owner can do this.' };
  if (!visible(b, customerId, user).length) return { error: "Can't find that customer." };
  const rows = group(b, customerId), ids = JSON.stringify(rows.map(c => c.id)), contacts = b.db.prepare('SELECT * FROM customer_contacts WHERE customer_id IN (SELECT value FROM json_each(?))').all(ids), emails = contacts.filter(c => c.kind === 'email').map(c => c.same);
  const locked = related(b.db.prepare('SELECT domain FROM dnc WHERE domain IS NOT NULL').all().map(r => r.domain));
  if ([...rows.map(c => c.site).filter(Boolean), ...emails.map(e => e.split('@').pop())].some(locked)) return { error: 'Prospector blocked this website, and that stays so.' };
  if (emails.some(e => { const h = hashOf(b, e); return h && b.db.prepare('SELECT 1 FROM dnc WHERE email_hash=?').get(h); })) return { error: 'This person asked us to delete their details, and that stays so.' };
  const NO = Symbol('no');
  try {
    return together(b, () => {
      note(b, rows.map(c => c.id));
      for (const l of b.db.prepare('SELECT id, email FROM dnc WHERE domain IS NULL AND email_hash IS NULL').all()) {
        const mine = b.db.prepare(`SELECT kind, wrong_at FROM customer_contacts WHERE customer_id IN (SELECT value FROM json_each(?1)) AND same IN (lower(?2), (SELECT phone FROM dnc WHERE id=?3))`).all(ids, l.email ?? '', l.id); if (!mine.length) continue;
        noteRow(b, 'dnc', l.id); if (mine.some(c => c.kind === 'email' && c.wrong_at)) b.db.prepare('UPDATE dnc SET reason=? WHERE id=?').run(BOUNCED, l.id); else b.db.prepare('DELETE FROM dnc WHERE id=?').run(l.id); // an address that bounced still doesn't work
      }
      for (const { r } of b.db.prepare('SELECT rowid r FROM never_sites WHERE customer_id IN (SELECT value FROM json_each(?1)) OR website IN (SELECT site FROM customers WHERE id IN (SELECT value FROM json_each(?1)))').all(ids)) { noteRow(b, 'never_sites', r); b.db.prepare('DELETE FROM never_sites WHERE rowid=?').run(r); }
      if (rows.some(blocker(b))) throw NO;
      b.db.prepare('UPDATE customers SET never_at=NULL WHERE id IN (SELECT value FROM json_each(?))').run(ids);
      b.log({ userId: user.id, action: 'do not contact removed', detail: { customer: rows[0].id } }); return { ok: true, said: 'May be contacted again' };
    });
  } catch (e) { if (e !== NO) throw e; return { error: 'Another customer with this number, address or website is blocked, so this one stays blocked too.' }; }
}
// At every start: whoever the list blocks is marked, also if a hash or an older version kept the database from seeing it
export function check(b) {
  return together(b, () => { const blocked = blocker(b); let n = 0; for (const c of b.db.prepare('SELECT * FROM customers WHERE never_at IS NULL').all()) if (blocked(c)) n += Number(b.db.prepare('UPDATE customers SET never_at=? WHERE id=? AND never_at IS NULL').run(b.now(), c.id).changes); return n; });
}
