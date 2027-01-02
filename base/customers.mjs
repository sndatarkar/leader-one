// The one list of customers. Everything about one hangs on its entry. An entry from a tool that only named people may open
// (Prospector) is always its own and seen only by them, and is joined to the open entry of the same business.
import { isUsableEmail } from './policy.mjs';
import { websiteOf } from './website.mjs';
import { closedTo, NAMED } from './access.mjs';
import { all as brandsOf, RAJMUDRA } from './brands.mjs';
import { addDnc, alike, has, scrambled } from './dnc.mjs';
import { line, REACHED } from './history.mjs';
import { ended, merge, openLike } from './next.mjs';
import { first } from './numbers.mjs';
import { leaderRow, mirror, notesOf, oldFacts, oldTalk, prospectBounced, skipWaiting, writeOld } from './old-work.mjs';
import { sameEmail, samePhone, tidy } from './text.mjs';
import { ask, together } from './together.mjs';
import { note } from './undo.mjs';

export const STEPS = ['new', 'contacted', 'replied', 'interested', 'client'], STATUSES = [...STEPS, 'lost'];
const TOLD = ['interested', 'client', 'lost']; // these also get a line in the history
const DETAILS = { name: 200, kind: 120, area: 120, address: 400, city: 80, state: 60, language: 20, gstin: 20, billing_address: 400 }, OTHER = { billingAddress: 'billing_address' };
const GONE = { error: "Can't find that customer." }, NEVER = { error: 'They are on the Never contact list.', never: true };

const one = (b, id) => ask(b, 'SELECT * FROM customers WHERE id=?').get(Number(id) || 0), json = JSON.stringify, IN = '(SELECT value FROM json_each(?))';
const rootOf = (c) => c.joined_to ?? c.id, isPrivate = (c) => NAMED.has(c.tool), idsOf = (rows) => rows.map(c => c.id);
// Every entry of one customer, the main one first
export function group(b, id) { const c = one(b, id); return c ? ask(b, 'SELECT * FROM customers WHERE id=?1 OR joined_to=?1 ORDER BY id<>?1, id').all(rootOf(c)) : []; }
// Only the entries on the same side: a private one with private ones, an open one with open ones. What one side knows never shows on the other
export function side(b, id) { const mine = isPrivate(one(b, id)); return idsOf(group(b, id).filter(c => isPrivate(c) === mine)); }
// Only a tool for named people may write to them
export const secret = (b, id) => [one(b, id), group(b, id)[0]].some(c => c && isPrivate(c));
// Addresses every tool may use: not the ones only a tool for named people knows
export function openEmails(b, c) { return contactsOf(b, c.ids, [...NAMED]).filter((x, i, all) => x.kind === 'email' && all.findIndex(y => y.kind === 'email' && y.same === x.same) === i); }
// The one with this contact id. Joined customers can have an address twice, and openEmails has it once
export function openEmail(b, c, contactId) { const same = ask(b, `SELECT same FROM customer_contacts WHERE id=? AND kind='email'`).get(Number(contactId) || 0)?.same; return openEmails(b, c).find(x => x.same === same); }
// The entries this person may see, or none
export function visible(b, id, user) { const closed = closedTo(b.db, user), c = one(b, id); return !c || closed.includes(c.tool) ? [] : group(b, id).filter(x => !closed.includes(x.tool)); }
// The same for many at once, in one question: a Map of each id asked for to { ids: what visible() gives, the main one first, never: one of those is blocked }. One that isn't there, or that this person may not see, is missing
export function many(b, ids, user) {
  const closed = json(closedTo(b.db, user)), found = new Map(), wanted = (id) => Number(id) || 0;
  for (const r of ask(b, `SELECT c.id asked, g.id, g.never_at FROM customers c JOIN customers g ON g.id=COALESCE(c.joined_to,c.id) OR g.joined_to=COALESCE(c.joined_to,c.id)
    WHERE c.id IN ${IN} AND c.tool NOT IN ${IN} AND g.tool NOT IN ${IN} ORDER BY c.id, g.id<>COALESCE(c.joined_to,c.id), g.id`).all(json(ids.map(wanted)), closed, closed)) { let c = found.get(r.asked); if (!c) found.set(r.asked, c = { ids: [], never: false }); c.ids.push(r.id); if (r.never_at) c.never = true; }
  return new Map(ids.filter(id => found.has(wanted(id))).map(id => [id, found.get(wanted(id))]));
}
const contactsOf = (b, ids, closed = []) => ask(b, `SELECT * FROM customer_contacts WHERE customer_id IN ${IN} AND tool NOT IN ${IN} ORDER BY wrong_at IS NOT NULL, id`).all(json(ids), json(closed));
const linesOf = (b, ids, brandId) => ask(b, `SELECT * FROM customer_brands WHERE customer_id IN ${IN} AND brand_id=? ORDER BY changed_at DESC, customer_id DESC`).all(json(ids), brandId);
export const statusOf = (b, ids, brandId) => linesOf(b, ids, brandId)[0]?.status ?? 'new';
export const emailsStopped = (b, ids, brandId) => linesOf(b, ids, brandId).some(l => l.emails_stopped_at);

// ---------- reading ----------
export function get(b, id, user) {
  const rows = visible(b, id, user); if (!rows.length) return null;
  const ids = idsOf(rows), main = rows[0], pick = (k) => rows.map(r => r[k]).find(v => v != null && v !== '') ?? null, contacts = new Map();
  for (const c of contactsOf(b, ids, closedTo(b.db, user))) { const key = `${c.kind} ${c.same}`; if (!contacts.has(key)) contacts.set(key, { id: c.id, kind: c.kind, value: c.value, person: c.person, wrong: !!c.wrong_at, tool: c.tool }); }
  return { id: main.id, ids, name: main.name, kind: pick('kind'), area: pick('area'), address: pick('address'), city: pick('city'), state: pick('state'), website: pick('website'), language: pick('language'), gstin: pick('gstin'), billingAddress: pick('billing_address'), placeKey: pick('place_key'),
    tool: main.tool, addedAt: main.added_at, never: rows.some(r => r.never_at), notes: notesOf(b, ids), facts: Object.assign(oldFacts(b, ids), ...rows.map(r => JSON.parse(r.facts_json))), contacts: [...contacts.values()],
    brands: Object.fromEntries(ask(b, 'SELECT id FROM brands ORDER BY id').all().map(({ id: brand }) => { const status = statusOf(b, ids, brand), old = oldTalk(b, ids, brand); return [brand, { status, emailsStopped: emailsStopped(b, ids, brand),
      talked: old.talked || ['replied', 'interested', 'client'].includes(status) || said(b, ids, brand, `(what IN ('reply','interested','quote_yes','quote_no','paid','client') OR said IS NOT NULL OR ${REACHED})`), wrote: old.wrote || said(b, ids, brand, `what='email_sent'`) }]; })) };
}
const said = (b, ids, brand, what) => !!ask(b, `SELECT 1 FROM history WHERE customer_id IN ${IN} AND brand_id=? AND test=0 AND undone_at IS NULL AND ${what} LIMIT 1`).get(json(ids), brand);

// Everyone who is a client now, once for each brand, and since when. since is null for a client from before the history
// The first day they were a client without having left since, also when two entries were joined. lostAt: when they last left.
// A status that was put right within a week was a mistake: it neither starts nor ends anything
const WEEK = 7 * 86_400_000;
function clientSince(b, ids, brand) {
  const all = ask(b, `SELECT customer_id who, what, at, undone_at FROM history WHERE customer_id IN ${IN} AND brand_id=? AND what IN ('client','lost') ORDER BY at, id`).all(json(ids), brand);
  const over = (l) => l.undone_at ?? all.find(x => x.what === 'client' && x.at >= l.at)?.at; // a loss ends when it is taken back, or when they are a client again
  const lines = all.filter(l => (l.what === 'lost' ? !(over(l) - l.at <= WEEK) : l.undone_at == null || all.some(x => x.what === 'client' && x.at >= l.undone_at && x.at - l.undone_at < WEEK))), yes = lines.filter(l => l.what === 'client');
  const stayed = yes.filter(l => !lines.slice(lines.indexOf(l) + 1).some(x => x.what === 'lost' && (x.who === l.who || x.who === ids[0]))); // the main entry speaks for all of them
  return { since: (stayed[0] ?? yes.at(-1))?.at ?? null, lostAt: lines.findLast(l => l.what === 'lost')?.at ?? null };
}
export function clients(b, user) {
  const out = new Map();
  for (const l of ask(b, `SELECT customer_id id, brand_id brand FROM customer_brands WHERE status='client'`).all()) {
    const rows = visible(b, l.id, user), main = rows[0], ids = idsOf(rows), key = `${main?.id} ${l.brand}`; if (!main || out.has(key) || rows.some(r => r.never_at) || statusOf(b, ids, l.brand) !== 'client') continue;
    out.set(key, { id: main.id, name: main.name, brandId: l.brand, ...clientSince(b, ids, l.brand) });
  }
  return [...out.values()].sort((x, y) => x.name.localeCompare(y.name) || x.brandId - y.brandId);
}

// For Search, and for choosing a customer
export function find(b, text, user, limit = 20) {
  const q = tidy(text, 100), closed = json(closedTo(b.db, user)); if (q.length < 2) return [];
  const like = '%' + q.replace(/[\\%_]/g, '\\$&') + '%', digits = samePhone(q), out = new Map();
  const rows = ask(b, `SELECT c.* FROM customers c WHERE c.tool NOT IN (SELECT value FROM json_each(?1)) AND (c.name LIKE ?2 ESCAPE '\\' OR c.area LIKE ?2 ESCAPE '\\' OR c.site LIKE ?2 ESCAPE '\\'
    OR EXISTS (SELECT 1 FROM customer_contacts x WHERE x.customer_id=c.id AND x.tool NOT IN (SELECT value FROM json_each(?1)) AND (x.person LIKE ?2 ESCAPE '\\' OR (x.kind='email' AND x.same LIKE ?2 ESCAPE '\\') OR (?3<>'' AND x.kind<>'email' AND instr(x.same,?3)>0))))
    ORDER BY c.name LIKE ?4 ESCAPE '\\' DESC, c.name COLLATE NOCASE, c.id LIMIT 200`).all(closed, like, digits.length >= 4 && /^[\d+() .०-९-]+$/.test(q) ? digits : '', like.slice(1));
  for (const c of rows) { const main = visible(b, c.id, user)[0]; if (!out.has(main.id)) out.set(main.id, { id: main.id, name: main.name, kind: main.kind, area: main.area, city: main.city, never: !!main.never_at }); if (out.size === limit) break; }
  return [...out.values()];
}

// ---------- adding ----------
// Contacts in the shape they are saved in. Throws nothing: { error } in words a person can act on
export function readContacts({ phone, whatsapp, email, person }) {
  const out = [], who = tidy(person, 80) || null;
  for (const [kind, v] of [['phone', phone], ['whatsapp', whatsapp]]) if (tidy(v)) { const same = samePhone(v); if (same.length < 7 || !/^[\d\s+().\/०-९-]+$/.test(tidy(v))) return { error: "This phone number can't be used." }; out.push({ kind, value: tidy(v, 40), same, person: who }); }
  if (tidy(email)) { if (!isUsableEmail(sameEmail(email))) return { error: "This email address can't be used." }; out.push({ kind: 'email', value: sameEmail(email), same: sameEmail(email), person: who }); }
  return { contacts: out };
}
export function saveContacts(b, id, contacts, tool) {
  const put = ask(b, 'INSERT INTO customer_contacts (customer_id,kind,value,same,person,tool,added_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT DO NOTHING'); let n = 0;
  for (const c of contacts) n += Number(put.run(id, c.kind, c.value, c.same, c.person ?? null, tool, b.now()).changes);
  if (contacts.some(c => scrambled(b, c.same))) ask(b, 'UPDATE customers SET never_at=? WHERE id=? AND never_at IS NULL').run(b.now(), id); // the database can't recognise these by itself
  return n;
}
const siteOf = (website) => websiteOf(website).website ?? null; // null for a page on Facebook and the like: many share those
export function insert(b, d, contacts, { tool, userId = null }) {
  const cols = Object.keys(DETAILS), website = tidy(d.website, 300) || null;
  const id = Number(ask(b, `INSERT INTO customers (${cols},website,site,place_key,tool,added_at,added_by) VALUES (${cols.map(() => '?')},?,?,?,?,?,?)`).run(...cols.map(k => tidy(d[k], DETAILS[k]) || null), website, siteOf(website), d.placeKey ?? null, tool, b.now(), userId).lastInsertRowid);
  note(b, [id], true); saveContacts(b, id, contacts, tool); return id;
}
export const addSource = (b, id, tool, ref, seen = null) => ask(b, 'INSERT INTO customer_sources (tool,ref,customer_id,seen) VALUES (?,?,?,?) ON CONFLICT DO NOTHING').run(tool, String(ref), id, seen);
export const bySource = (b, tool, ref) => ask(b, 'SELECT customer_id AS id FROM customer_sources WHERE tool=? AND ref=?').get(tool, String(ref))?.id ?? null;

// Open main entries with the same website, email or phone. Two different Google places are never the same by themselves: that is how branches look
export function matches(b, { site, contacts, placeKey }) {
  const phones = contacts.filter(c => c.kind !== 'email').map(c => c.same).filter(s => s.length === 10), emails = contacts.filter(c => c.kind === 'email').map(c => c.same);
  const roots = ask(b, `SELECT DISTINCT COALESCE(c.joined_to,c.id) id FROM customers c WHERE c.tool NOT IN ${IN} AND c.id IN (SELECT id FROM customers WHERE site=?
    UNION SELECT customer_id FROM customer_contacts WHERE wrong_at IS NULL AND kind='email' AND same IN ${IN} UNION SELECT customer_id FROM customer_contacts WHERE wrong_at IS NULL AND kind<>'email' AND same IN ${IN})`)
    .all(json([...NAMED]), site || null, json(emails), json(phones)).map(r => one(b, r.id));
  return roots.filter(c => !placeKey || !c.place_key || c.place_key === placeKey);
}
// Joins each private entry to the one open entry it matches. A person's "these are different" is kept
export function link(b) {
  let n = 0;
  for (const p of ask(b, `SELECT * FROM customers WHERE joined_to IS NULL AND tool IN ${IN}`).all(json([...NAMED]))) {
    const m = matches(b, { site: p.site, contacts: contactsOf(b, [p.id]) }).filter(c => !isApart(b, c.id, p.id));
    if (m.length === 1) { note(b, idsOf(group(b, m[0].id)).concat(p.id)); ask(b, 'UPDATE customers SET joined_to=? WHERE id=?').run(m[0].id, p.id); n++; }
  }
  return n;
}

// { id, existed }, or { error, matches } when a person must choose. Then customerId: the one they chose, or asNew: "none of these"
export function add(b, d) {
  const { tool, user, brandId = null, asNew = false } = d; if (!tool) throw new Error('add() needs the tool it is for'); const closed = closedTo(b.db, user);
  if (closed.includes(tool)) return { error: 'You may not add people there.' };
  if (brandId != null && !ask(b, 'SELECT 1 FROM brands WHERE id=?').get(brandId)) throw new Error('no such brand');
  const read = readContacts(d); if (read.error) return read; const { contacts } = read, site = siteOf(d.website), name = tidy(d.name) || site; if (!name) return { error: 'Enter a name.' };
  if (tidy(d.website) && websiteOf(d.website).skip === 'invalid') return { error: "This website address can't be used." };
  if (contacts.some(c => has(b, { [c.kind === 'email' ? 'email' : 'phone']: c.value })) || (site && has(b, { website: d.website }))) return NEVER;
  const own = d.placeKey && ask(b, 'SELECT * FROM customers WHERE place_key=?').get(d.placeKey);
  if (own && closed.includes(own.tool)) return { error: "Can't add this one." }; // can't happen today: only open entries have a place
  const chosen = d.customerId ? visible(b, d.customerId, user)[0] : null; if (d.customerId && (!chosen || (isPrivate(chosen) && !NAMED.has(d.tool)))) return { error: "Can't find that customer." };
  const found = own ? [own] : chosen ? [chosen] : asNew ? [] : matches(b, { site, contacts, placeKey: d.placeKey });
  if (found.length > 1) return { error: 'More than one customer matches. Choose the right one.', matches: found.map(c => ({ id: c.id, name: c.name, area: c.area })) };
  const secret = NAMED.has(tool);
  return together(b, () => {
    let id = found[0] ? rootOf(found[0]) : null, existed = !!id;
    if (existed && one(b, id).never_at) return NEVER;
    if (secret) { // its own entry, joined to the open one. Someone who is there already is found by the same details
      const mine = ask(b, `SELECT c.id FROM customers c WHERE c.tool=? AND ((?<>'' AND c.site=?) OR c.id IN (SELECT customer_id FROM customer_contacts WHERE same IN ${IN})) ORDER BY c.id`).get(tool, site ?? '', site ?? '', json(contacts.map(c => c.same)));
      existed = !!mine; const to = id; id = mine?.id ?? insert(b, { ...d, name, placeKey: null }, contacts, { tool, userId: user?.id });
      if (!mine && to && !asNew) { note(b, [to]); ask(b, 'UPDATE customers SET joined_to=? WHERE id=?').run(to, id); }
    } else if (!existed) id = insert(b, { ...d, name, billing_address: d.billing_address ?? d.billingAddress }, contacts, { tool, userId: user?.id });
    note(b, idsOf(group(b, id)));
    if (existed) { saveContacts(b, id, contacts, tool); fillIn(b, id, d); }
    if (brandId != null) ask(b, `INSERT INTO customer_brands (customer_id,brand_id,changed_at) VALUES (?,?,?) ON CONFLICT DO NOTHING`).run(id, brandId, b.now());
    if (!secret) { link(b); if (brandId === RAJMUDRA || (brandId == null && !existed)) leaderRow(b, id, d.placeKey); }
    return one(b, id).never_at ? { ...NEVER, id } : { id, existed };
  });
}
// Only what isn't known yet. What a person wrote stays
function fillIn(b, id, d) {
  const c = one(b, id); for (const k of Object.keys(DETAILS)) if (!c[k] && tidy(d[k], DETAILS[k])) ask(b, `UPDATE customers SET ${k}=? WHERE id=?`).run(tidy(d[k], DETAILS[k]), id);
  if (!c.website && tidy(d.website)) ask(b, 'UPDATE customers SET website=?, site=? WHERE id=?').run(tidy(d.website, 300), siteOf(d.website), id);
  if (!c.place_key && d.placeKey && !ask(b, 'SELECT 1 FROM customers WHERE place_key=?').get(d.placeKey)) ask(b, 'UPDATE customers SET place_key=? WHERE id=?').run(d.placeKey, id);
}

// ---------- changing ----------
export function change(b, id, details, user, tool = 'base') {
  const rows = visible(b, id, user), c = rows[0]; if (!c) return GONE; const d = {}, read = readContacts(details); if (read.error) return read;
  for (const [k, v] of Object.entries(details)) { const col = OTHER[k] ?? k; if (Object.hasOwn(DETAILS, col)) d[col] = tidy(v, DETAILS[col]) || null; else if (!['website', 'phone', 'whatsapp', 'email', 'person'].includes(k)) throw new Error(`"${k}" is not a detail of a customer`); }
  if ('name' in d && !d.name) return { error: 'Enter a name.' };
  if (tidy(details.person) && !read.contacts.length && !ask(b, 'SELECT 1 FROM customer_contacts WHERE customer_id=?').get(c.id)) return { error: 'Add a phone number or an email for this person too.' };
  if (d.gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(d.gstin = d.gstin.toUpperCase())) return { error: 'A GST number has 15 letters and digits. Check it.' };
  if ('website' in details) { if (tidy(details.website) && websiteOf(details.website).skip === 'invalid') return { error: "This website address can't be used." }; d.website = tidy(details.website, 300) || null; d.site = siteOf(d.website); if (d.site && !c.never_at && has(b, { website: d.site })) return { ...NEVER, field: 'website' }; }
  const no = !c.never_at && read.contacts.find(x => has(b, { [x.kind === 'email' ? 'email' : 'phone']: x.value })); if (no) return { ...NEVER, field: no.kind };
  const known = contactsOf(b, idsOf(rows), closedTo(b.db, user)), alikeTo = (x) => known.filter(k => k.same === x.same && (k.kind === 'email') === (x.kind === 'email'));
  if (read.contacts.some(x => x.kind === 'email' && alikeTo(x).some(k => k.wrong_at))) return { error: 'This email address was marked as wrong. Use another one.', field: 'email' };
  return together(b, () => {
    note(b, idsOf(group(b, id))); const cols = Object.keys(d);
    if (cols.length) ask(b, `UPDATE customers SET ${cols.map(k => `${k}=?`)} WHERE id=?`).run(...cols.map(k => d[k]), c.id);
    // emptied: a customer joined to this one may hold it too, and it would come back
    for (const k of cols.filter(x => Object.hasOwn(DETAILS, x) && d[x] === null)) for (const r of rows.slice(1)) ask(b, `UPDATE customers SET ${k}=NULL WHERE id=?`).run(r.id);
    saveContacts(b, c.id, read.contacts, NAMED.has(c.tool) ? c.tool : tool);
    // typed again: the number is right after all, and the person typed with it belongs to it
    for (const x of read.contacts) for (const k of alikeTo(x)) ask(b, 'UPDATE customer_contacts SET wrong_at=NULL, person=COALESCE(?,person) WHERE id=?').run(x.person, k.id);
    if ('person' in details && !read.contacts.length) { // the one that was shown gets the new name, others keep theirs
      const shown = known.find(k => !k.wrong_at && k.person)?.person ?? null; for (const k of known.filter(y => (y.person || null) === shown)) ask(b, 'UPDATE customer_contacts SET person=? WHERE id=?').run(tidy(details.person, 80) || null, k.id);
    }
    mirror(b, c.id); return { ok: true, said: 'Saved' };
  });
}

// lost: from any but client. After lost, only a new talk moves on
const forward = (from, to) => (to === 'lost' ? from !== 'client' : from === 'lost' ? ['replied', 'interested', 'client'].includes(to) : STEPS.indexOf(to) > STEPS.indexOf(from));

// Whether this customer has something to do with a brand. Everyone else is "new" there
export const isOf = (b, id, brandId) => !!ask(b, 'SELECT 1 FROM customer_brands WHERE brand_id=? AND customer_id IN (SELECT value FROM json_each(?))').get(brandId, JSON.stringify(group(b, id).map(c => c.id)));
export function setStatus(b, id, brandId, status, user, { tool = 'base' } = {}) {
  if (!STATUSES.includes(status)) throw new Error(`"${status}" is not a status`); if (!ask(b, 'SELECT 1 FROM brands WHERE id=?').get(brandId)) throw new Error('no such brand');
  return visible(b, id, user).length ? moveStatus(b, id, brandId, status, { user, tool }) : GONE;
}
// The one place that changes a status. fix: a person puts a mistake right in the old Leads screen, in any direction.
// quiet: it happened before or elsewhere, so there is no line for the history
// Whoever acts on the open entry hears and changes only what the open entries say. A private one that is further keeps its status
export function moveStatus(b, id, brandId, status, { user = null, tool = 'base', at = b.now(), fix = false, quiet = false } = {}) {
  const c = one(b, id), mine = isPrivate(c), rows = group(b, id), all = idsOf(rows), own = mine ? all : side(b, id), lines = linesOf(b, own, brandId), from = lines[0]?.status ?? 'new', hidden = (l) => isPrivate(rows.find(r => r.id === l.customer_id));
  if (status !== from && !fix && !forward(from, status)) return { ok: true, changed: false, status: from };
  return together(b, () => {
    note(b, all);
    if (status !== from || !lines.length || lines.some(l => hidden(l) === mine && l.status !== status)) {
      const every = linesOf(b, all, brandId), home = mine ? c.id : rootOf(c), when = Math.max(b.now(), (every[0]?.changed_at ?? 0) + 1); // so the newest is never in doubt
      ask(b, 'INSERT INTO customer_brands (customer_id,brand_id,status,changed_at) VALUES (?,?,?,?) ON CONFLICT DO UPDATE SET status=excluded.status, changed_at=excluded.changed_at').run(home, brandId, status, when);
      for (const l of every) if (l.customer_id !== home && (!mine || hidden(l))) { // a private change doesn't show on the open entry
        const further = !mine && hidden(l) && l.status !== status && !(fix && !quiet) && !forward(l.status, status);
        ask(b, 'UPDATE customer_brands SET status=?, changed_at=? WHERE customer_id=? AND brand_id=?').run(further ? l.status : status, further ? when + 1 : when, l.customer_id, brandId);
      }
      if (fix && TOLD.includes(from)) ask(b, `UPDATE history SET undone_at=? WHERE id=(SELECT MAX(id) FROM history WHERE customer_id IN ${IN} AND brand_id=? AND what=? AND undone_at IS NULL)`).run(b.now(), json(own), brandId, from);
      if (status !== from && !quiet && TOLD.includes(status)) line(b, { customerId: home, brandId, tool: mine ? c.tool : tool, what: status, user, at });
      if (status === 'client' && status !== from) first(b, home, mine ? [c.id] : idsOf(rows.filter(r => !isPrivate(r))));
    }
    // Whoever said no isn't called or written to again. If they come back, a person changes the status and adds a new step. Also when the status stays: joining two entries can bring an open call along.
    // A sample goes too when it was to answer their email
    if (status === 'lost') for (const s of ask(b, `SELECT id, tool, type FROM next_actions WHERE done_at IS NULL AND (type IN ('call','email') OR (type='sample' AND json_extract(fill_json,'$.answers') IS NOT NULL)) AND brand_id=? AND customer_id IN ${IN}`).all(brandId, json(own))) { ask(b, `UPDATE next_actions SET done_at=?, done_how='lost', done_by=? WHERE id=?`).run(b.now(), user?.id ?? null, s.id); ended(b, s); }
    if (brandId === RAJMUDRA && !mine) writeOld(b, all, status, at);
    return { ok: true, changed: status !== from, status };
  });
}

// No tool offers this number or address again. The customer isn't blocked by it
export function wrongContact(b, contactId, user) {
  const c = ask(b, 'SELECT * FROM customer_contacts WHERE id=?').get(Number(contactId) || 0), rows = c ? visible(b, c.customer_id, user) : []; if (!rows.length || closedTo(b.db, user).includes(c.tool)) return { error: "Can't find that number or address." };
  return together(b, () => {
    const ids = idsOf(group(b, c.customer_id)), open = contactsOf(b, ids, [...NAMED]).some(x => x.kind === 'email' && x.same === c.same); note(b, ids); if (c.kind === 'email') note(b, alike(b, [c.customer_id]));
    ask(b, `UPDATE customer_contacts SET wrong_at=? WHERE wrong_at IS NULL AND same=? AND kind${c.kind === 'email' ? '=' : '<>'}'email' AND customer_id IN ${IN}`).run(b.now(), c.same, json(ids));
    if (c.kind === 'email') { if (open) addDnc(b, { email: c.same, reason: 'Email bounced', userId: user?.id ?? null, now: b.now() }); prospectBounced(b, ids, c.same); } // so today's Mailer and Prospector don't use it either. The whole team reads that list, so a private address isn't written there
    return { ok: true, said: 'Marked as wrong' };
  });
}

// Mailer suggests and sends nothing more by itself, first emails included. A person may still write one
export function stopEmails(b, id, brandId, why, user) {
  const rows = visible(b, id, user); if (!rows.length) return GONE; const c = one(b, id), home = isPrivate(c) ? c.id : rootOf(c), all = idsOf(group(b, id)); // sees one, so sees its main one
  return together(b, () => {
    note(b, all);
    ask(b, `INSERT INTO customer_brands (customer_id,brand_id,status,changed_at,emails_stopped_at,emails_stopped_why) VALUES (?1,?2,?3,?4,?4,?5) ON CONFLICT DO UPDATE SET emails_stopped_at=COALESCE(emails_stopped_at,?4), emails_stopped_why=COALESCE(emails_stopped_why,?5)`).run(home, brandId, statusOf(b, isPrivate(c) ? all : side(b, id), brandId), b.now(), tidy(why) || null);
    return { ok: true, skipped: brandId === RAJMUDRA ? skipWaiting(b, all, tidy(why) || 'emails stopped') : 0 };
  });
}

// ---------- the same customer twice ----------
const isApart = (b, x, y) => !!ask(b, 'SELECT 1 FROM customer_apart WHERE a=? AND b=?').get(Math.min(x, y), Math.max(x, y));
const mainOnes = (b, ids, user) => { const rows = ids.map(id => visible(b, id, user)[0]); return rows.every(Boolean) && rows[0].id !== rows[1].id && !rows.some(isPrivate) && !rows.some(r => r.joined_to) ? rows : null; };

// Pairs that share a phone, an email or a website, and nobody has decided about yet
export function same(b, user, limit = 100) {
  const closed = json(closedTo(b.db, user)), names = json([...NAMED]);
  return ask(b, `WITH mine AS (SELECT id, COALESCE(joined_to,id) root, site FROM customers WHERE tool NOT IN (SELECT value FROM json_each(?1)) AND never_at IS NULL),
      sign AS (SELECT root, 'website' why, site v FROM mine WHERE site IS NOT NULL UNION SELECT root, CASE kind WHEN 'email' THEN 'email' ELSE 'phone' END, same FROM mine JOIN customer_contacts x ON x.customer_id=mine.id WHERE x.wrong_at IS NULL AND x.tool NOT IN (SELECT value FROM json_each(?2)) AND (x.kind='email' OR length(same)=10))
    SELECT p.root a, q.root b, group_concat(DISTINCT p.why) why, x.name a_name, x.area a_area, y.name b_name, y.area b_area FROM sign p JOIN sign q ON q.why=p.why AND q.v=p.v AND q.root>p.root JOIN customers x ON x.id=p.root JOIN customers y ON y.id=q.root
    WHERE NOT EXISTS (SELECT 1 FROM customer_apart z WHERE z.a=p.root AND z.b=q.root) GROUP BY p.root, q.root ORDER BY p.root, q.root LIMIT ?3`).all(names, closed, limit)
    .map(r => ({ why: r.why.split(','), customers: [{ id: r.a, name: r.a_name, area: r.a_area }, { id: r.b, name: r.b_name, area: r.b_area }] }));
}
const CANT_JOIN = { error: "These two can't be joined." };
export function join(b, keep, other, user) {
  const two = mainOnes(b, [keep, other], user); if (!two) return CANT_JOIN; const [k, o] = two;
  return together(b, () => {
    const all = idsOf([...group(b, k.id), ...group(b, o.id)]); note(b, all);
    const status = brandsOf(b).map(({ id }) => { const s = [k, o].map(r => statusOf(b, side(b, r.id), id)); return [id, s.includes('client') || !s.includes('lost') ? s.sort((x, y) => STEPS.indexOf(y) - STEPS.indexOf(x))[0] : 'lost']; });
    const [ks, os] = [k, o].map(r => emailsStopped(b, idsOf(group(b, r.id)), RAJMUDRA)); if (ks !== os) skipWaiting(b, idsOf(group(b, ks ? o.id : k.id)), 'emails stopped'); // it now counts for both
    ask(b, 'UPDATE customers SET joined_to=? WHERE joined_to=?').run(k.id, o.id); // first those that hang on it
    ask(b, 'UPDATE customers SET joined_to=? WHERE id=?').run(k.id, o.id);
    for (const s of ask(b, 'SELECT * FROM next_actions WHERE customer_id=? AND done_at IS NULL').all(o.id)) { // one open step of each kind
      const had = openLike(b, side(b, k.id).filter(x => x !== o.id), { tool: s.tool, type: s.type, ref: s.ref, brandId: s.brand_id }); if (!had) continue;
      merge(b, had, { note: s.note, line: s.line, fill: JSON.parse(s.fill_json), dueAt: s.due_at, when: s.when }); ask(b, `UPDATE next_actions SET done_at=?, done_how='joined' WHERE id=?`).run(b.now(), s.id); ended(b, s);
    }
    for (const [brand, s] of status) if (linesOf(b, side(b, k.id), brand).length) moveStatus(b, k.id, brand, s, { user, fix: true, quiet: true });
    return { ok: true, said: 'Joined' };
  });
}
export function apart(b, x, y, user) {
  if (!mainOnes(b, [x, y], user)) return GONE; note(b, [Number(x), Number(y)]);
  ask(b, 'INSERT INTO customer_apart (a,b,at,user_id) VALUES (?,?,?,?) ON CONFLICT DO NOTHING').run(Math.min(x, y), Math.max(x, y), b.now(), user?.id ?? null); return { ok: true };
}
// Takes a joining back, also long after Undo
export function separate(b, id, user) {
  const c = one(b, id); if (!c?.joined_to || !visible(b, id, user).length) return GONE;
  return together(b, () => { note(b, idsOf(group(b, id))); const to = c.joined_to; ask(b, 'UPDATE customers SET joined_to=NULL WHERE id=?').run(c.id); ask(b, 'INSERT INTO customer_apart (a,b,at,user_id) VALUES (?,?,?,?) ON CONFLICT DO NOTHING').run(Math.min(c.id, to), Math.max(c.id, to), b.now(), user?.id ?? null); return { ok: true, said: 'Separated' }; });
}
