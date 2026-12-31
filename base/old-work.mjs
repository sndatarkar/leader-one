// Everything the base reads from or writes to the tables of Leader, Mailer and Prospector. It goes away with them, when each
// has moved to tools/. Until then the shared list follows what happens in the old screens: at every start, and every minute.
import { MEETICULOUS, RAJMUDRA } from './brands.mjs';
import { addSource, bySource, emailsStopped, group, insert, link, matches, moveStatus, saveContacts, side, statusOf } from './customers.mjs';
import { BEST, FITS, SCORE, scoresOn } from './lead-scores.mjs';
import { websiteOf } from './website.mjs';
import { sameEmail, samePhone, tidy } from './text.mjs';
import { ask, together } from './together.mjs';
import { note, noteRow } from './undo.mjs';

const json = JSON.stringify, IN = '(SELECT value FROM json_each(?))', all = (b, sql, ...a) => ask(b, sql).all(...a), row = (b, sql, ...a) => ask(b, sql).get(...a);
// the +: look up by customer, not through every line of the tool
const refs = (b, ids, tool) => all(b, `SELECT ref FROM customer_sources WHERE +tool=? AND customer_id IN ${IN} ORDER BY customer_id, ref`, tool, json(ids)).map(r => r.ref);
const idsAt = (b, id) => group(b, id).map(c => c.id);

// ---------- Leader's column: "drafted" is still new, "won" is a client ----------
const WORDS = { new: 'new', drafted: 'new', contacted: 'contacted', replied: 'replied', interested: 'interested', won: 'client', lost: 'lost' }, OLD_WORDS = Object.keys(WORDS);
export const isOldWord = (s) => OLD_WORDS.includes(s);
const wordOf = (column) => WORDS[column || 'new'] ?? 'new';
export function writeOld(b, ids, status, at) {
  for (const key of refs(b, ids, 'leader')) {
    const l = row(b, 'SELECT outreach_status s FROM gmaps_leads WHERE key=?', key); if (!l) continue;
    if (wordOf(l.s) !== status) ask(b, `UPDATE gmaps_leads SET outreach_status=?1, contacted_at=CASE ?1 WHEN 'new' THEN contacted_at ELSE COALESCE(contacted_at,?2) END WHERE key=?3`).run(status === 'client' ? 'won' : status, at, key);
    ask(b, `UPDATE customer_sources SET seen=? WHERE tool='leader' AND ref=?`).run(status, key);
  }
}

// ---------- which finds are customers: someone has worked on them ----------
const LEAD = `l.key, l.name, l.category, l.locality, l.address, l.phone, l.whatsapp, l.email, l.website, l.outreach_status, (SELECT city FROM jobs WHERE id=l.job_id) city`;
const WORKED = `(COALESCE(l.outreach_status,'new')<>'new' OR trim(COALESCE(l.notes,''))<>'' OR l.key IN (SELECT lead_key FROM messages WHERE test=0 AND status IN ('approved','sending','sent','unsure'))
  OR l.key IN (SELECT key FROM outreach_sends WHERE status='sent') OR l.key IN (SELECT lead_key FROM replies WHERE test=0 AND COALESCE(label,'')<>'auto'))`;
// Google's and Prospector's details as they are: a strange one is left out, and never stops the rest
const contactsIn = (d) => [['phone', d.phone, samePhone(d.phone)], ['whatsapp', d.whatsapp, samePhone(d.whatsapp)], ['email', d.email, sameEmail(d.email)]].filter(([kind, , same]) => (kind === 'email' ? /^[^\s@]+@[^\s@]+$/.test(same) : same.length >= 7)).map(([kind, v, same]) => ({ kind, value: tidy(v, 200), same, person: d.person ?? null }));

// Someone another tool or a person added, whom Google knows too
function known(b, l) { const at = row(b, 'SELECT * FROM customers WHERE place_key=?', l.key); if (at) return at; const m = matches(b, { site: websiteOf(l.website).website, contacts: contactsIn(l), placeKey: l.key }); return m.length === 1 && !m[0].place_key ? m[0] : null; }
function addLead(b, l) {
  const contacts = contactsIn(l), word = wordOf(l.outreach_status), hand = known(b, l);
  const id = hand?.id ?? insert(b, { name: tidy(l.name) || 'No name', kind: l.category, area: l.locality, address: l.address, city: l.city, website: l.website, placeKey: l.key }, contacts, { tool: 'leader' });
  if (hand) { note(b, idsAt(b, id)); ask(b, 'UPDATE customers SET place_key=? WHERE id=?').run(l.key, id); saveContacts(b, id, contacts, 'leader'); }
  addSource(b, id, 'leader', l.key, word); ask(b, 'UPDATE gmaps_leads SET not_fit_at=NULL WHERE key=? AND not_fit_at IS NOT NULL').run(l.key); // someone works on them after all
  moveStatus(b, id, RAJMUDRA, word, { quiet: true }); if (hand) writeOld(b, side(b, id), statusOf(b, side(b, id), RAJMUDRA), b.now());
  return id;
}
// The customer of a find, made now if there is none. Its old column wins if someone changed it since it was last read
export function ofLead(b, key, { user = null, quiet = true } = {}) {
  const l = row(b, `SELECT ${LEAD} FROM gmaps_leads l WHERE l.key=?`, String(key)); if (!l) return null;
  return together(b, () => {
    const s = row(b, `SELECT customer_id id, seen FROM customer_sources WHERE tool='leader' AND ref=?`, l.key), word = wordOf(l.outreach_status);
    if (!s) { const id = addLead(b, { ...l, outreach_status: quiet ? l.outreach_status : 'new' }); if (!quiet) moveStatus(b, id, RAJMUDRA, word, { user, tool: 'leader', fix: true }); link(b); return id; }
    if (s.seen !== word) moveStatus(b, s.id, RAJMUDRA, word, { user, tool: 'leader', fix: true, quiet }); return s.id;
  });
}
// Before Mailer writes to a find: is it someone we know already? Then what is said about them, such as Lost, counts for the find too
export function meetLead(b, key) { if (bySource(b, 'leader', key)) return; const l = row(b, `SELECT ${LEAD} FROM gmaps_leads l WHERE l.key=?`, String(key)); if (l && known(b, l)) together(b, () => { addLead(b, l); link(b); }); }
// The same for all finds. ponytail: reads every find each minute once someone was added by hand. Remember which were read if that gets slow
function meetAll(b) {
  const want = new Set(all(b, `SELECT x.same v FROM customer_contacts x JOIN customers c ON c.id=x.customer_id WHERE c.place_key IS NULL AND c.tool<>'prospector' AND x.wrong_at IS NULL UNION SELECT site FROM customers WHERE place_key IS NULL AND tool<>'prospector' AND site IS NOT NULL`).map(r => r.v));
  for (const l of all(b, `SELECT l.key, l.phone, l.whatsapp, l.email, l.website, l.key IN (SELECT place_key FROM customers WHERE place_key IS NOT NULL) here FROM gmaps_leads l WHERE l.key NOT IN (SELECT ref FROM customer_sources WHERE tool='leader') AND (?1 OR here)`, want.size ? 1 : 0))
    if (l.here || want.has(samePhone(l.phone)) || want.has(samePhone(l.whatsapp)) || want.has(sameEmail(l.email)) || (l.website && want.has(websiteOf(l.website).website))) meetLead(b, l.key);
}
// The old screens say what happened to a business
export function leadStatus(b, key, status, how = {}) { return together(b, () => { const id = ofLead(b, key); return id ? moveStatus(b, id, RAJMUDRA, status, how) : null; }); }
// After a person set a status or a note in the old Leads screen. A find nobody has worked on stays a find
export function followLead(b, key, user) { if (bySource(b, 'leader', key) || row(b, `SELECT 1 FROM gmaps_leads l WHERE l.key=? AND ${WORKED}`, String(key))) ofLead(b, key, { user, quiet: false }); }

// ---------- Prospector ----------
const PROSPECT = `SELECT p.id, p.website, p.city, p.bounced_at, c.email, c.first_name person, s.customer_id, s.seen, CASE WHEN EXISTS (SELECT 1 FROM prospect_replies r WHERE r.prospect_id=p.id AND r.test=0 AND r.label='interested') THEN 'interested'
    WHEN p.ended='replied' THEN 'replied' WHEN EXISTS (SELECT 1 FROM prospect_emails e WHERE e.prospect_id=p.id AND (e.copied_at IS NOT NULL OR e.status='sent')) THEN 'contacted' ELSE 'new' END word
  FROM prospects p LEFT JOIN prospect_contacts c ON c.prospect_id=p.id LEFT JOIN customer_sources s ON s.tool='prospector' AND s.ref=CAST(p.id AS TEXT) WHERE p.decision='fits' AND p.ended IS NOT 'expired'`;
function followProspect(b, p) {
  const contacts = contactsIn(p); let id = p.customer_id;
  if (!id) {
    // someone added by hand for Prospector, before it found them
    const hand = row(b, `SELECT id FROM customers WHERE tool='prospector' AND id NOT IN (SELECT customer_id FROM customer_sources WHERE tool='prospector') AND (site=? OR id IN (SELECT customer_id FROM customer_contacts WHERE kind='email' AND same=?)) ORDER BY id`, p.website, contacts[0]?.same ?? '')?.id; if (hand) saveContacts(b, hand, contacts, 'prospector');
    id = hand ?? insert(b, { name: p.website, city: p.city, website: p.website }, contacts, { tool: 'prospector' }); addSource(b, id, 'prospector', p.id, p.word); moveStatus(b, id, MEETICULOUS, p.word, { quiet: true });
  } else {
    if (contacts.length) { saveContacts(b, id, contacts, 'prospector'); if (p.person) ask(b, 'UPDATE customer_contacts SET person=? WHERE customer_id=? AND same=? AND person IS NOT ?').run(p.person, id, contacts[0].same, p.person); }
    if (p.seen !== p.word) { moveStatus(b, id, MEETICULOUS, p.word, { tool: 'prospector', fix: statusOf(b, idsAt(b, id), MEETICULOUS) === p.seen }); ask(b, `UPDATE customer_sources SET seen=? WHERE tool='prospector' AND ref=?`).run(p.word, String(p.id)); } // only forward, if someone moved it elsewhere meanwhile
  }
  if (p.bounced_at && contacts[0]) ask(b, 'UPDATE customer_contacts SET wrong_at=? WHERE customer_id=? AND same=? AND wrong_at IS NULL').run(p.bounced_at, id, contacts[0].same);
}
// An address a person marked as wrong. Prospector doesn't use it again
export function prospectBounced(b, ids, email) {
  for (const { id } of all(b, `SELECT p.id FROM prospects p JOIN prospect_contacts c ON c.prospect_id=p.id WHERE p.bounced_at IS NULL AND lower(c.email)=? AND p.id IN ${IN}`, email, json(refs(b, ids, 'prospector').map(Number)))) { noteRow(b, 'prospects', id); ask(b, 'UPDATE prospects SET bounced_at=? WHERE id=?').run(b.now(), id); }
}
// Why Prospector writes nothing more to someone: never, stopped, lost, or they are talking to us already. Not what Prospector itself knows
export function prospectHalt(b, id) {
  const s = row(b, `SELECT customer_id id, seen FROM customer_sources WHERE tool='prospector' AND ref=?`, String(id)); if (!s) return null;
  const rows = group(b, s.id), ids = rows.map(c => c.id), status = statusOf(b, ids, MEETICULOUS);
  return rows.some(c => c.never_at) ? 'never' : emailsStopped(b, ids, MEETICULOUS) ? 'stopped' : status === 'lost' ? 'lost' : ['replied', 'interested', 'client'].includes(status) && status !== s.seen ? 'talked' : null;
}

// Brings the shared list up to date with the old tools. Adds what is missing, and doing it twice changes nothing
export function fill(b) {
  return together(b, () => {
    let added = 0;
    for (const l of all(b, `SELECT ${LEAD} FROM gmaps_leads l WHERE l.key NOT IN (SELECT ref FROM customer_sources WHERE tool='leader') AND ${WORKED} ORDER BY l.key`)) { addLead(b, l); added++; }
    meetAll(b);
    const have = new Set(all(b, `SELECT customer_id||' '||kind||' '||same k FROM customer_contacts WHERE tool<>'prospector'`).map(r => r.k));
    for (const l of all(b, `SELECT s.customer_id, s.seen, ${LEAD} FROM customer_sources s JOIN gmaps_leads l ON l.key=s.ref WHERE s.tool='leader'`)) {
      const more = contactsIn(l).filter(c => !have.has(`${l.customer_id} ${c.kind} ${c.same}`)); if (more.length) saveContacts(b, l.customer_id, more, 'leader');
      if (l.seen !== wordOf(l.outreach_status)) ofLead(b, l.key);
    }
    for (const p of all(b, PROSPECT)) { if (!p.customer_id) added++; followProspect(b, p); }
    link(b); return added;
  });
}

// ---------- what the old tools already know ----------
const REAL_REPLY = `test=0 AND COALESCE(label,'')<>'auto'`;
// Of the replies in Mailer, those to Rajmudra's emails. The other brand's are another talk
export const TO_RAJMUDRA = `(email_id IS NULL OR email_id IN (SELECT id FROM emails_out WHERE brand_id=${RAJMUDRA}))`;
export function oldTalk(b, ids, brandId) {
  const yes = (sql, tool) => !!row(b, sql, json(refs(b, ids, tool)));
  if (brandId === RAJMUDRA) return { talked: yes(`SELECT 1 FROM replies WHERE ${REAL_REPLY} AND ${TO_RAJMUDRA} AND lead_key IN ${IN} LIMIT 1`, 'leader'),
    wrote: yes(`SELECT 1 FROM messages WHERE test=0 AND status IN ('sent','unsure') AND lead_key IN ${IN} LIMIT 1`, 'leader') || yes(`SELECT 1 FROM outreach_sends WHERE status='sent' AND key IN ${IN} LIMIT 1`, 'leader') };
  if (brandId === MEETICULOUS) return { talked: yes(`SELECT 1 FROM prospect_replies WHERE ${REAL_REPLY} AND prospect_id IN ${IN} LIMIT 1`, 'prospector') || yes(`SELECT 1 FROM prospects WHERE ended='replied' AND id IN ${IN}`, 'prospector'),
    wrote: yes(`SELECT 1 FROM prospect_emails WHERE (copied_at IS NOT NULL OR status='sent') AND prospect_id IN ${IN} LIMIT 1`, 'prospector') };
  return { talked: false, wrote: false };
}
// Emails and answers from before the shared history, read where they are. Never copied
export function oldHistory(b, ids) {
  const keys = json(refs(b, ids, 'leader')), people = json(refs(b, ids, 'prospector')), out = (rows, tool, brandId, what) => rows.map(r => ({ id: null, at: r.at, tool, brandId, what, text: r.text ?? null, said: r.said ?? null, language: null, amountPaise: null, by: null, test: false }));
  return [
    ...out(all(b, `SELECT sent_at at, subject text FROM messages WHERE COALESCE(history_id,0)=0 AND test=0 AND status='sent' AND sent_at IS NOT NULL AND lead_key IN ${IN}`, keys), 'mailer', RAJMUDRA, 'email_sent'),
    ...out(all(b, `SELECT ts at, subject text FROM outreach_sends WHERE status='sent' AND ts IS NOT NULL AND key IN ${IN}`, keys), 'mailer', RAJMUDRA, 'email_sent'),
    ...out(all(b, `SELECT received_at at, subject text, body said FROM replies WHERE COALESCE(history_id,0)=0 AND ${REAL_REPLY} AND received_at IS NOT NULL AND lead_key IN ${IN}`, keys), 'mailer', RAJMUDRA, 'reply'),
    ...out(all(b, `SELECT COALESCE(sent_at,copied_at) at, subject text FROM prospect_emails WHERE COALESCE(sent_at,copied_at) IS NOT NULL AND prospect_id IN ${IN}`, people), 'prospector', MEETICULOUS, 'email_sent'),
    ...out(all(b, `SELECT received_at at, subject text, body said FROM prospect_replies WHERE ${REAL_REPLY} AND prospect_id IN ${IN}`, people), 'prospector', MEETICULOUS, 'reply'),
  ];
}
// The newest of those for everyone at once: { id, what, at }
export const oldLast = (b) => all(b, `SELECT s.customer_id id, 'email_sent' what, MAX(m.sent_at) at FROM messages m JOIN customer_sources s ON s.tool='leader' AND s.ref=m.lead_key WHERE COALESCE(m.history_id,0)=0 AND m.test=0 AND m.status='sent' AND m.sent_at IS NOT NULL GROUP BY 1
  UNION ALL SELECT s.customer_id, 'email_sent', MAX(o.ts) FROM outreach_sends o JOIN customer_sources s ON s.tool='leader' AND s.ref=o.key WHERE o.status='sent' AND o.ts IS NOT NULL GROUP BY 1
  UNION ALL SELECT s.customer_id, 'reply', MAX(r.received_at) FROM replies r JOIN customer_sources s ON s.tool='leader' AND s.ref=r.lead_key WHERE COALESCE(r.history_id,0)=0 AND r.test=0 AND COALESCE(r.label,'')<>'auto' GROUP BY 1
  UNION ALL SELECT s.customer_id, 'email_sent', MAX(COALESCE(e.sent_at,e.copied_at)) FROM prospect_emails e JOIN customer_sources s ON s.tool='prospector' AND s.ref=CAST(e.prospect_id AS TEXT) WHERE COALESCE(e.sent_at,e.copied_at) IS NOT NULL GROUP BY 1
  UNION ALL SELECT s.customer_id, 'reply', MAX(r.received_at) FROM prospect_replies r JOIN customer_sources s ON s.tool='prospector' AND s.ref=CAST(r.prospect_id AS TEXT) WHERE r.test=0 AND COALESCE(r.label,'')<>'auto' GROUP BY 1`);
export const notesOf = (b, ids) => all(b, `SELECT notes FROM gmaps_leads WHERE trim(COALESCE(notes,''))<>'' AND key IN ${IN}`, json(refs(b, ids, 'leader'))).map(r => r.notes).join('\n') || null;
// The day the old tool found them. When they came into the shared list says nothing about that
export const foundAt = (b, ids) => row(b, `SELECT MIN(at) at FROM (SELECT first_seen at FROM gmaps_leads WHERE key IN ${IN} UNION ALL SELECT imported_at FROM prospects WHERE id IN ${IN})`, json(refs(b, ids, 'leader')), json(refs(b, ids, 'prospector').map(Number))).at;
// What Google showed, and on which day. Someone added by hand was never looked up, so nothing is known
export function oldFacts(b, ids) {
  const l = row(b, `SELECT rating, review_count, website, last_seen FROM gmaps_leads WHERE key NOT LIKE 'customer:%' AND last_seen IS NOT NULL AND key IN ${IN} ORDER BY last_seen DESC LIMIT 1`, json(refs(b, ids, 'leader'))); if (!l) return {};
  const fact = (value) => ({ value, source: 'Google', at: l.last_seen });
  return { ...(l.rating != null && { rating: fact(l.rating) }), ...(l.review_count != null && { reviews: fact(l.review_count) }), website: fact(l.website || 'none on Google') };
}
export const knownNumbers = oldFacts;

// ---------- Leader's finds, for Leader and Mailer. key: the find's ----------
const FIND = 'key,name,category,locality,address,phone,whatsapp,email,website,maps_url,rating,review_count,outreach_status,tw_gap_json';
export const findOf = (O, key) => row(O, `SELECT ${FIND} FROM gmaps_leads WHERE key=?`, String(key ?? '')) ?? null;
export const findsOf = (O, keys) => new Map(all(O, `SELECT ${FIND} FROM gmaps_leads WHERE key IN ${IN}`, json([...new Set(keys)])).map(l => [l.key, l]));
// With the new scores: those with Rajmudra's label, by its score, and those a person kept for it, while the first email is an open step. Those somebody added by hand have no score, and stand at the end
const OFFERED = `(${FITS(RAJMUDRA)} OR l.key IN (SELECT r.ref FROM next_actions n JOIN customers d ON d.id=n.customer_id JOIN customers c ON COALESCE(c.joined_to,c.id)=COALESCE(d.joined_to,d.id) JOIN customer_sources r ON r.customer_id=c.id WHERE r.tool='leader' AND n.type='email' AND n.brand_id=${RAJMUDRA} AND n.done_at IS NULL)
  OR (l.key LIKE 'customer:%' AND l.key IN (SELECT r.ref FROM customer_brands x JOIN customers d ON d.id=x.customer_id JOIN customers c ON COALESCE(c.joined_to,c.id)=COALESCE(d.joined_to,d.id) JOIN customer_sources r ON r.customer_id=c.id WHERE r.tool='leader' AND x.brand_id=${RAJMUDRA})))`;
// Those nobody wrote to, with an address, best first. One at a time, because the list is long and only the first ones are shown
// Whether an email to this find was started, so what it goes to can't be taken away any more
export const isWritten = (O, key) => !!row(O, `SELECT 1 FROM messages WHERE lead_key=? AND status NOT IN ('skipped','cancelled')`, String(key));
export function* newFinds(O, search = '') {
  const on = scoresOn(O); yield* O.db.prepare(`SELECT ${FIND} FROM gmaps_leads l WHERE ${on ? `${OFFERED} AND ` : ''}email<>'' AND not_fit_at IS NULL AND COALESCE(outreach_status,'new') IN ('new','drafted')
    AND (name LIKE ?1 ESCAPE '\\' OR locality LIKE ?1 ESCAPE '\\' OR category LIKE ?1 ESCAPE '\\' OR email LIKE ?1 ESCAPE '\\')
    AND lower(email) NOT IN (SELECT lower(email) FROM outreach_sends WHERE status='sent' AND email IS NOT NULL) AND lower(trim(email)) NOT IN (${HALTED}) ORDER BY ${on ? `COALESCE(${SCORE(RAJMUDRA)},-1)` : 'tw_score'} DESC, review_count DESC, key`).iterate('%' + search.replace(/[\\%_]/g, '\\$&') + '%');
}
// Addresses of customers who are lost, blocked or get no more emails. The same address on a second find of theirs gets no first email either
const HALTED = `SELECT x.same FROM customer_contacts x JOIN customers c ON c.id=x.customer_id JOIN customers g ON g.id=COALESCE(c.joined_to,c.id) OR g.joined_to=COALESCE(c.joined_to,c.id)
  LEFT JOIN customer_brands s ON s.customer_id=g.id AND s.brand_id=${RAJMUDRA} WHERE x.kind='email' AND (g.never_at IS NOT NULL OR s.status='lost' OR s.emails_stopped_at IS NOT NULL)`;
// Whether a first email must not go to an address, whichever find it is on. key: a stop at this find's own customer is judged by stoppedAt()
export function noFirst(O, email, key = '') {
  const same = sameEmail(email); if (!same) return false;
  return oldSend(O, same) || !!row(O, `SELECT 1 FROM messages WHERE lower(to_email)=? AND kind='first' AND test=0 AND status IN ('sending','sent','unsure')`, same)
    || !!row(O, `${HALTED} AND x.same=?1 AND COALESCE(c.joined_to,c.id) NOT IN (SELECT COALESCE(o.joined_to,o.id) FROM customer_sources r JOIN customers o ON o.id=r.customer_id WHERE r.tool='leader' AND r.ref=?2) LIMIT 1`, same, String(key ?? ''));
}
// Finds that nobody has kept, hidden or worked on, best first, with only what the Never contact check reads, because a whole find is long. key: is this one still like that?
const UNTOUCHED = `l.not_fit_at IS NULL AND l.key NOT LIKE 'customer:%' AND l.key NOT IN (SELECT ref FROM customer_sources WHERE tool='leader') AND NOT ${WORKED}`;
export const untouched = (O) => O.db.prepare(`SELECT l.key, l.email, l.phone, l.whatsapp, l.website FROM gmaps_leads l WHERE ${UNTOUCHED} ORDER BY ${scoresOn(O) ? `${BEST} DESC` : 'l.tw_score DESC'}, l.review_count DESC, l.key`).iterate();
export const isUntouched = (O, key) => !!row(O, `SELECT 1 FROM gmaps_leads l WHERE l.key=? AND ${UNTOUCHED}`, String(key));
// After a person kept a find: it belongs to that customer, also when they had another find already
export function linkFind(b, id, key) {
  if (bySource(b, 'leader', key)) return; addSource(b, id, 'leader', key, 'new');
  writeOld(b, side(b, id), statusOf(b, side(b, id), RAJMUDRA), b.now());
}
export const oldSend = (O, email) => !!row(O, `SELECT 1 FROM outreach_sends WHERE status='sent' AND lower(email)=lower(?)`, email); // the log from September
export const findKeys = (b, customerId) => refs(b, side(b, customerId), 'leader'); // the finds of a customer: more than one once two were joined
export const findKey = (b, customerId) => findKeys(b, customerId)[0] ?? null;

// ---------- what the old tools have to follow ----------
// Drafts for a find nobody wants to write to any more. Undo brings them back
export function skipDrafts(b, key, why) { for (const { id } of all(b, `SELECT id FROM messages WHERE lead_key=? AND status IN ('draft','manual')`, String(key))) { noteRow(b, 'messages', id); ask(b, `UPDATE messages SET status='skipped', skip_reason=? WHERE id=?`).run(why, id); } }
export const skipWaiting = (b, ids, why) => Number(ask(b, `UPDATE messages SET status='skipped', skip_reason=? WHERE kind IN ('first','followup1','followup2','followup3') AND status IN ('draft','manual','approved') AND lead_key IN ${IN}`).run(why.slice(0, 200), json(refs(b, ids, 'leader'))).changes);
// Finds Mailer leaves alone: key → 'never', 'stopped' or 'notfit'. With a key: only that one
export function haltedLeads(O, key = null) {
  return new Map(all(O, `WITH halted AS (SELECT COALESCE(g.joined_to,g.id) root, MAX(g.never_at IS NOT NULL) never FROM customers g LEFT JOIN customer_brands x ON x.customer_id=g.id AND x.brand_id=${RAJMUDRA} AND (x.emails_stopped_at IS NOT NULL OR x.status='lost')
      WHERE g.never_at IS NOT NULL OR x.customer_id IS NOT NULL GROUP BY 1)
    SELECT s.ref, h.never FROM customer_sources s JOIN customers c ON c.id=s.customer_id JOIN halted h ON h.root=COALESCE(c.joined_to,c.id) WHERE s.tool='leader' AND (?1 IS NULL OR s.ref=?1)
    UNION ALL SELECT key, 2 FROM gmaps_leads WHERE not_fit_at IS NOT NULL AND (?1 IS NULL OR key=?1)`, key).map(r => [r.ref, ['stopped', 'never', 'notfit'][r.never]]));
}
// When emails to the customer of a find were stopped, or they were lost on a side the old column doesn't show. Otherwise null. An email a person approved after that may still go
export const stoppedAt = (O, key) => row(O, `SELECT MAX(MAX(COALESCE(x.emails_stopped_at,0), CASE x.status WHEN 'lost' THEN x.changed_at ELSE 0 END)) at FROM customer_sources s JOIN customers c ON c.id=s.customer_id JOIN customers g ON g.id=COALESCE(c.joined_to,c.id) OR g.joined_to=COALESCE(c.joined_to,c.id)
  JOIN customer_brands x ON x.customer_id=g.id AND x.brand_id=${RAJMUDRA} WHERE s.tool='leader' AND s.ref=?`, String(key)).at;
// Someone added by hand also gets a row in Leader's table, because today's Mailer writes only to people in it
export function leaderRow(b, id, placeKey) {
  const ids = idsAt(b, id); if (refs(b, ids, 'leader').length) return;
  const known = placeKey && row(b, 'SELECT key, outreach_status s FROM gmaps_leads WHERE key=?', placeKey), key = known?.key ?? `customer:${id}`;
  if (!known) { ask(b, `INSERT INTO gmaps_leads (key,name,outreach_status,first_seen,last_seen,ts) VALUES (?,'','new',?,?,?)`).run(key, b.now(), b.now(), b.now()); }
  addSource(b, id, 'leader', key, known ? wordOf(known.s) : 'new'); if (known) moveStatus(b, id, RAJMUDRA, wordOf(known.s), { quiet: true });
  writeOld(b, ids, statusOf(b, side(b, id), RAJMUDRA), b.now()); mirror(b, id);
}
export function mirror(b, id) {
  const c = group(b, id)[0], key = refs(b, [id], 'leader').find(k => k.startsWith('customer:')); if (!key) return;
  const best = (kind) => row(b, 'SELECT value v FROM customer_contacts WHERE customer_id=? AND kind=? AND wrong_at IS NULL ORDER BY id DESC', id, kind)?.v ?? '', yes = (v) => (v ? 'YES' : 'NO'), phone = best('phone') || best('whatsapp'), email = best('email'), website = c.website ?? '';
  ask(b, `UPDATE gmaps_leads SET name=?, category=?, locality=?, address=?, phone=?, whatsapp=?, email=?, website=?, has_website=?, has_phone=?, has_email=? WHERE key=?`).run(c.name, c.kind ?? '', c.area ?? '', c.address ?? '', phone, best('whatsapp'), email, website, yes(website), yes(phone), yes(email), key);
}
