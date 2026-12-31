// Who may get a first email, and which of them wait because their website could not be read. For Leader, where a person
// looks at those websites, and Mailer, where Claude leaves them alone until then.
import { RAJMUDRA } from './brands.mjs';
import { findCheck } from './dnc.mjs';
import { haltedLeads, newFinds } from './old-work.mjs';
import { isUsableEmail } from './policy.mjs';
import { otherBrand } from './two-brands.mjs';
import { classifyWeb } from './web-kind.mjs';

// A test email went to the owner, so the business can still be written to.
// One that was skipped because Leader hid its find says nothing about another find with that address
const TAKEN = `(m.status IN ('draft','approved','sending','unsure') OR (m.status='skipped' AND m.skip_reason IS NOT 'hidden in Leader') OR (m.status='sent' AND m.test=0))`;
// The businesses without a first email, best first, one for each address
export function* toWrite(O, search = '') {
  const halted = haltedLeads(O), isBlocked = findCheck(O), taken = O.db.prepare(`SELECT lead_key, lower(to_email) e FROM messages m WHERE ${TAKEN}`).all(), keys = new Set(taken.map(m => m.lead_key)), seen = new Set(taken.map(m => m.e));
  const other = otherBrand(O, RAJMUDRA, O.now()); // the list of first emails is Rajmudra's
  for (const l of newFinds(O, search)) {
    const e = l.email.toLowerCase(); if (keys.has(l.key) || seen.has(e) || !isUsableEmail(e) || halted.has(l.key) || isBlocked(l) || other(l)?.waits) continue;
    seen.add(e); yield l;
  }
}

// state: 'ok' it was read. 'again' it is tried once more. 'person' someone has to look. And what a person chose:
// 'works' with the lines they copied, 'none' no working website, 'nomail' that too, and its email address is on the same dead domain
const WAITS = { again: 'its website is looked at again first', person: 'a person has to look at its website first', nomail: 'its address takes no email' };
const isOwn = (l) => classifyWeb(l.website).kind === 'own';
const leaderIsOn = (O) => !O.getSetting('toolsOff', []).includes('leader'); // with Leader off nobody can look, so nobody waits

export const rawCheck = (O, key) => O.db.prepare('SELECT * FROM site_checks WHERE key=?').get(key) ?? null;
export const howMany = (O) => O.db.prepare(`SELECT COUNT(*) n FROM site_checks WHERE state='person'`).get().n; // also of those that need no email any more
export const whoChose = (O, c) => (c?.user_id && O.db.prepare('SELECT name FROM users WHERE id=?').get(c.user_id)?.name) || null;
// What is known about the website this find has now. Another address is another website
export function checkOf(O, l) {
  const c = rawCheck(O, l.key);
  return c && c.website === l.website && isOwn(l) ? { ...c } : null;
}
// Why Claude may not write to this one yet, or null
export const waitsFor = (O, l) => (leaderIsOn(O) && WAITS[checkOf(O, l)?.state]) || null;
// What a person found out about the website: { lines } or { reason }, or null
export function foundByHand(O, l) {
  const c = leaderIsOn(O) && checkOf(O, l); if (!c) return null;
  return c.state === 'works' ? { lines: c.lines } : c.state === 'none' ? { reason: c.reason } : null;
}
export function saveCheck(O, key, website, d) {
  const row = { state: 'ok', reason: null, tries: 0, first_at: null, last_at: null, next_at: null, person_at: null, lines: null, user_id: null, chosen_at: null, ...d }, names = Object.keys(row);
  O.db.prepare(`INSERT INTO site_checks (key,website,${names}) VALUES (?,?,${names.map(() => '?')}) ON CONFLICT(key) DO UPDATE SET website=excluded.website,${names.map(n => `${n}=excluded.${n}`)}`).run(key, website, ...Object.values(row));
}
// Claude could not open it just now: Leader's next look decides. Null when Claude goes on as before: Leader is off, or an email is written already
export function lookAgain(O, l, now) {
  if (!leaderIsOn(O) || !isOwn(l) || O.db.prepare(`SELECT 1 FROM messages WHERE lead_key=? AND kind='first' AND status IN ('draft','manual')`).get(l.key)) return null;
  saveCheck(O, l.key, l.website, { state: 'again', next_at: now }); return WAITS.again;
}
