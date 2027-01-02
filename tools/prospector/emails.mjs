// Templates, one draft at a time, and the limits. Nothing here sends: a person copies the
// approved email, sends it from their own mailbox and marks it as sent.
import { isDnc } from '../../base/dnc.mjs';
import { prospectHalt } from '../../base/old-work.mjs';
import { addWorkingDays } from '../../base/policy.mjs';
import { log, one, settings, together } from '../../base/prospector-tables.mjs';
import { composeLetter } from '../../base/email/meeticulous.mjs';
import { firstLeft } from '../../base/email/out.mjs';
import { answered, block, contactOf } from '../../base/prospects.mjs';
import { addNew, CAP, newToday } from '../../base/email/limits.mjs';
import { ask } from '../../base/together.mjs';
import { stillSays } from './written.mjs';

export { CAP, newToday };
export const FIELDS = ['first_name', 'service', 'price', 'payment_step', 'website', 'city'];
export const WAITS = [3, 7], MOST = { A: 3, B: 3, C: 2, D: 2 }; // working days before emails 2 and 3; emails for one person
const FIELD = /\{\{\s*(\w+)\s*\}\}/g, GAP = /\{\{[^\n]{0,60}|\}\}|\{[^{}\n]*\}|\[[^\][\n]*\]/;
const tidy = (v) => String(v ?? '').replace(/\r\n?/g, '\n').trim(), oneLine = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const BLOCKED = { error: 'This person is on the do-not-contact list.' }, GONE = { error: "Can't find that email." };

// ---------- templates ----------
export const templates = (O) => O.db.prepare('SELECT * FROM prospect_templates ORDER BY number, name').all();
function readTemplate(b) {
  const t = { name: oneLine(b?.name), number: Number(b?.number), subject: oneLine(b?.subject), body: tidy(b?.body) };
  if (!t.name || !t.subject || !t.body) return { error: 'Fill in the name, subject and message.' }; if (![1, 2, 3].includes(t.number)) return { error: 'Choose email 1, 2 or 3.' };
  if (t.name.length > 80 || t.subject.length > 200 || t.body.length > 5000) return { error: 'One of these is too long.' };
  const all = `${t.subject}\n${t.body}`, unknown = [...all.matchAll(FIELD)].map(m => m[1]).filter(f => !FIELDS.includes(f));
  if (unknown.length) return { error: `There is no field called ${unknown[0]}. Use ${FIELDS.join(', ')}.` }; if (/\{\{|\}\}/.test(all.replace(FIELD, ''))) return { error: 'A field looks like {{first_name}}, with two brackets on each side.' };
  return t;
}
export function createTemplate(O, b, user) {
  const t = readTemplate(b); if (t.error) return t;
  const id = Number(O.db.prepare('INSERT INTO prospect_templates (name,number,subject,body) VALUES (?,?,?,?)').run(t.name, t.number, t.subject, t.body).lastInsertRowid); log(O, user, 'template added', null, { name: t.name }); return { ok: true, id };
}
export function saveTemplate(O, id, b, user) {
  const t = readTemplate(b); if (t.error) return t;
  if (!O.db.prepare('UPDATE prospect_templates SET name=?, number=?, subject=?, body=? WHERE id=?').run(t.name, t.number, t.subject, t.body, Number(id) || 0).changes) return { error: "Can't find that template." }; log(O, user, 'template changed', null, { name: t.name }); return { ok: true };
}
export function deleteTemplate(O, id, user) { if (!O.db.prepare('DELETE FROM prospect_templates WHERE id=?').run(Number(id) || 0).changes) return { error: "Can't find that template." }; log(O, user, 'template deleted'); return { ok: true }; }

// ---------- where a person stands ----------
export const emailsOf = (O, id) => ask(O, 'SELECT * FROM prospect_emails WHERE prospect_id=? ORDER BY number').all(id);
// state: none (no address yet), write, draft, approved, queued, unsure, wait, done, answer (a reply waits), replied, bounced, expired
export function sequence(O, p, now = O.now()) {
  const all = emailsOf(O, p.id), sent = all.filter(e => e.status === 'sent'), open = all.find(e => e.status !== 'sent') ?? null, max = MOST[p.grp] ?? 3, number = sent.length + 1;
  const due_at = sent.length && number <= max ? addWorkingDays(sent.at(-1).sent_at, WAITS[sent.length - 1]) : null, early = due_at !== null && now < due_at;
  const asks = ask(O, `SELECT 1 FROM prospect_replies WHERE prospect_id=? AND handled_at IS NULL AND label<>'auto' AND test=0`).get(p.id), going = open && ask(O, 'SELECT state FROM prospect_outbox WHERE email_id=? AND test=0 ORDER BY id DESC').get(open.id)?.state;
  // someone blocked, lost, or already talked to elsewhere gets no more emails, whatever is written here
  const halt = prospectHalt(O, p.id), over = halt && ['wait', 'write', 'draft', 'approved'];
  const here = asks ? 'answer' : p.ended ?? (p.bounced_at ? 'bounced' : going === 'unsure' ? 'unsure' : ['queued', 'sending'].includes(going) ? 'queued' : number > max ? 'done' : !contactOf(O, p.id) ? 'none' : early ? 'wait' : open ? open.status : 'write');
  const twice = !halt && !open?.copied_at && written(O, p, number) && ['write', 'draft', 'approved'].includes(here), state = halt === 'never' ? 'blocked' : twice || (over && over.includes(here)) ? 'halted' : here;
  return { state, why: state === 'halted' ? HALT[halt ?? 'written'].error : null, sent: sent.length, max, number, due_at, open_id: open?.id ?? null };
}

// One first email for each address, whichever list it is in
const written = (O, p, number) => { const c = number === 1 && contactOf(O, p.id); return !!c && firstLeft(O, c.email); };
const HALT = { never: BLOCKED, written: { error: 'This address already got a first email from another tool.' }, stopped: { error: 'Emails to this customer were stopped.' }, lost: { error: 'This customer is marked Lost.' }, talked: { error: 'You are already talking with this customer, so no more emails go out.' } };
export function stopped(O, p, now) { // why no more emails may go to this person
  const c = p && contactOf(O, p.id); if (!p) return { error: "Can't find that website." };
  if (isDnc(O, { email: c?.email, domain: p.website })) return BLOCKED;
  if (p.decision !== 'fits' || !c) return { error: 'Choose "Fits" and save an email address first.' };
  if (p.ended) return { error: p.ended === 'replied' ? 'This person replied, so no more emails go out.' : 'The details of this person were deleted after six months.' };
  const halt = prospectHalt(O, p.id); if (halt) return HALT[halt];
  if (p.bounced_at) return { error: 'The email address does not work: a message to it came back.' };
  if (!p.grp) return { error: 'Choose a group first. It sets how many emails this person may get.' };
  const s = sequence(O, p, now); return s.number > s.max ? { error: `At most ${s.max} emails for someone in group ${p.grp}.` } : written(O, p, s.number) ? HALT.written : null;
}

// ---------- one email ----------
export const gapIn = (text) => String(text).match(GAP)?.[0];
export const senderReady = (O) => { const s = settings(O); return [s.senderName, s.business, s.address].every(x => !!oneLine(x)); };
export const going = (O, m) => !!O.db.prepare(`SELECT 1 FROM prospect_outbox WHERE email_id=? AND state IN ('queued','sending','unsure')`).get(m.id);
const GOING = { error: 'This email is waiting to be sent by the app. Take it back first.' };
export const mail = (O, id) => O.db.prepare('SELECT * FROM prospect_emails WHERE id=?').get(Number(id) || 0);
export function draftEmail(O, id, templateId, user, now = O.now()) {
  const p = one(O, id), no = stopped(O, p, now); if (no) return no;
  const s = sequence(O, p, now), t = O.db.prepare('SELECT * FROM prospect_templates WHERE id=?').get(Number(templateId) || 0); if (!t) return { error: 'Choose a template.' };
  if (t.number !== s.number) return { error: `This template is for email ${t.number}. The next one for this person is email ${s.number}.` };
  if (s.open_id && mail(O, s.open_id).status === 'approved') return { error: 'The next email is already approved. Take it back to drafts first.' };
  const values = { ...contactOf(O, p.id), website: p.website, city: p.city }, used = [...new Set([...`${t.subject}\n${t.body}`.matchAll(FIELD)].map(m => m[1]))], empty = used.filter(f => !oneLine(values[f]));
  if (empty.length) return { error: `Fill in ${empty.map(f => f.replace('_', ' ')).join(', ')} first.`, empty };
  const fill = (text) => text.replace(FIELD, (_, f) => values[f]);
  const row = O.db.prepare(`INSERT INTO prospect_emails (prospect_id,number,subject,body,status,created_by) VALUES (?,?,?,?,'draft',?)
    ON CONFLICT(prospect_id,number) DO UPDATE SET subject=excluded.subject, body=excluded.body, created_by=excluded.created_by, claude_json=NULL, edited=0, agent=NULL, agent_run=NULL RETURNING id`).get(p.id, s.number, fill(t.subject), fill(t.body), user.id);
  log(O, user, 'email drafted', p.id, { number: s.number }); return { ok: true, id: row.id };
}
// Claude writes {{first_name}}, because it is never told the name
const named = (O, id, text) => String(text).replaceAll('{{first_name}}', oneLine(contactOf(O, id)?.first_name));
// task: in a run of the agent, which one writes
export function saveClaudeDraft(O, p, number, { subject, body }, claude, task = null) {
  const had = O.db.prepare('SELECT * FROM prospect_emails WHERE prospect_id=? AND number=?').get(p.id, number); if (had && (had.status !== 'draft' || had.edited || !had.claude_json)) return { error: 'A person has already worked on this one. Leave it.' };
  const by = task?.agent ? { agent: task.agent, run: task.runId } : null;
  O.db.prepare(`INSERT INTO prospect_emails (prospect_id,number,subject,body,status,claude_json,agent,agent_run) VALUES (?,?,?,?,'draft',?,?,?)
    ON CONFLICT(prospect_id,number) DO UPDATE SET subject=excluded.subject, body=excluded.body, claude_json=excluded.claude_json, agent=excluded.agent, agent_run=excluded.agent_run`).run(p.id, number, named(O, p.id, subject), named(O, p.id, body), JSON.stringify({ ...claude, ...(by && { by }) }), by?.agent ?? null, by?.run ?? null);
  log(O, null, 'draft written by Claude', p.id, { number, pitch: claude.pitch }); return { ok: true };
}
export function claudeOf(O, m) { // for the person approving
  if (!m.claude_json) return null; const { pitch, insight, quotes, why, critique, versions } = JSON.parse(m.claude_json); if (!insight && !why) return null; // a person's own email, written again: it rests on nothing
  const say = (v) => named(O, m.prospect_id, v ?? ''); return { pitch, insight: say(insight), quotes: quotes?.map(say), why: say(why), critique: say(critique), versions: versions.map(v => ({ subject: named(O, m.prospect_id, v.subject), body: named(O, m.prospect_id, v.body) })) };
}
export function saveEmail(O, id, b, user) {
  const m = mail(O, id); if (!m) return GONE; if (m.status !== 'draft') return { error: 'Take the email back to drafts to change it.' };
  const subject = oneLine(b?.subject), body = tidy(b?.body); if (subject.length > 300 || body.length > 10_000) return { error: 'This is too long.' };
  if (subject !== m.subject || body !== m.body) O.db.prepare('UPDATE prospect_emails SET subject=?, body=?, edited=1 WHERE id=?').run(subject, body, m.id); if (subject !== m.subject || body !== m.body) log(O, user, 'email edited', m.prospect_id, { number: m.number }); return { ok: true };
}
export function approveEmail(O, id, user, now = O.now()) {
  const m = mail(O, id); if (m?.status !== 'draft') return GONE; const no = stopped(O, one(O, m.prospect_id), now); if (no) return no;
  if (!m.subject || !m.body) return { error: 'Add a subject and a message first.' }; const gap = gapIn(`${m.subject}\n${m.body}`); if (gap) return { error: `Fill in or remove ${gap} first.` };
  O.db.prepare(`UPDATE prospect_emails SET status='approved', approved_by=?, approved_at=? WHERE id=?`).run(user.id, now, m.id); log(O, user, 'email approved', m.prospect_id, { number: m.number }); return { ok: true };
}
export function backToDraft(O, id, user) {
  const m = mail(O, id); if (m?.status !== 'approved') return { error: 'This email is not waiting to be sent.' }; if (going(O, m)) return GOING; if (m.copied_at) return { error: 'This email was already copied, so it counts as written. Make small changes in your mailbox.' };
  O.db.prepare(`UPDATE prospect_emails SET status='draft', approved_by=NULL, approved_at=NULL WHERE id=?`).run(m.id); log(O, user, 'email back to draft', m.prospect_id, { number: m.number }); return { ok: true };
}
// The last look before an approved email leaves, by Copy or by Send: the name may be another one than when it was approved
export const wrongName = (O, m) => { const old = stillSays(O, m); return old && { error: `${old} Take it back to draft first.` }; };
// The only way an email leaves the app by hand, so the limits are checked here
export function copyEmail(O, id, user, now = O.now()) {
  const m = mail(O, id); if (!m || m.status === 'sent') return { error: 'This email was already sent.' }; if (m.status !== 'approved') return { error: 'Approve the email first.' }; if (going(O, m)) return GOING;
  const p = one(O, m.prospect_id), no = stopped(O, p, now) ?? (m.copied_at ? null : wrongName(O, m)); if (no) return no; const s = sequence(O, p, now);
  if (s.due_at && now < s.due_at) return { error: `Not due yet. The next email is due on ${new Date(s.due_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' })}.` };
  if (!senderReady(O)) return { error: 'Fill in who the emails come from in Settings first.' };
  const fresh = m.number === 1 && !m.copied_at; if (fresh && newToday(O, now) >= CAP) return { error: `You have written to ${CAP} new people today. Carry on tomorrow.` };
  together(O, () => { O.db.prepare('UPDATE prospect_emails SET copied_at=COALESCE(copied_at,?) WHERE id=?').run(now, m.id); if (fresh) addNew(O, user); log(O, user, 'email copied', p.id, { number: m.number }); });
  return { to: contactOf(O, p.id).email, subject: m.subject, ...letter(O, m.body) };
}
export function letter(O, body) { const s = settings(O); return composeLetter(String(body ?? '').slice(0, 10_000), { senderName: s.senderName, legalName: s.business, address: s.address, signature: s.signature }); }
export function markSent(O, id, user, now = O.now()) {
  const m = mail(O, id); if (m?.status !== 'approved') return { error: 'This email is not waiting to be sent.' }; if (going(O, m)) return GOING; if (!m.copied_at) return { error: 'Copy the email first, then send it.' };
  O.db.prepare(`UPDATE prospect_emails SET status='sent', sent_by=?, sent_at=? WHERE id=?`).run(user.id, now, m.id); log(O, user, 'email marked as sent', m.prospect_id, { number: m.number }); return { ok: true };
}

export function reply(O, id, said, user, now = O.now()) {
  const p = one(O, id); if (!p) return { error: "Can't find that website." }; if (!['replied', 'no', 'undo'].includes(said)) return { error: 'Say what they answered.' };
  if (said === 'undo') { if (!O.db.prepare(`UPDATE prospects SET ended=NULL, ended_at=NULL WHERE id=? AND ended='replied'`).run(p.id).changes) return { error: 'There is no reply to take back.' }; log(O, user, 'reply taken back', p.id); return { ok: true }; }
  if (said === 'no') return block(O, p.id, user, now, 'Said no');
  return answered(O, p.id, user, now);
}

// What a reply in the mailbox means, said by a person
export function labelReply(O, id, label, user, now = O.now()) {
  const r = O.db.prepare('SELECT * FROM prospect_replies WHERE id=?').get(Number(id) || 0); if (!r) return { error: "Can't find that reply." };
  if (!['interested', 'later', 'no'].includes(label)) return { error: 'Say what they meant.' };
  if (label === 'no' && !r.test) return block(O, r.prospect_id, user, now, 'Said no');
  O.db.prepare('UPDATE prospect_replies SET label=?, handled_at=? WHERE id=?').run(label, now, r.id); log(O, user, 'reply marked', r.prospect_id, { label }); return { ok: true };
}

// ---------- the list ----------
const TABS = { now: ['answer', 'unsure', 'write', 'draft', 'approved'], later: ['wait', 'queued'], done: ['replied', 'halted', 'done', 'bounced', 'expired'] };
// For Today: the people whose email waits for a yes, or may not have arrived. Without those who said no
export const emailsWaiting = (O, now = O.now()) => O.db.prepare(`SELECT * FROM prospects WHERE decision='fits' AND id IN (SELECT prospect_id FROM prospect_emails WHERE status='draft'
  UNION SELECT e.prospect_id FROM prospect_outbox o JOIN prospect_emails e ON e.id=o.email_id WHERE o.state='unsure' AND o.test=0)`).all().map(p => sequence(O, p, now).state);
export function emailList(O, tab, now = O.now()) {
  if (!Object.hasOwn(TABS, tab)) return null;
  const all = O.db.prepare(`SELECT * FROM prospects WHERE decision='fits' ORDER BY id`).all().map(p => ({ id: p.id, website: p.website, group: p.grp, ...sequence(O, p, now) }));
  const counts = Object.fromEntries(Object.entries(TABS).map(([t, states]) => [t, all.filter(r => states.includes(r.state)).length]));
  return { rows: all.filter(r => TABS[tab].includes(r.state)).sort((a, b) => (b.state === 'answer') - (a.state === 'answer') || (a.due_at ?? 0) - (b.due_at ?? 0) || a.id - b.id), counts, today: newToday(O, now), cap: CAP };
}
