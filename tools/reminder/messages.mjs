// The message: what is in it, when it goes, and that it goes once. It asks the base what waits and what works, never a tool.
import { closedTo } from '../../base/access.mjs';
import { secret } from '../../base/customers.mjs';
import { boxOf } from '../../base/email/boxes.mjs';
import { sendingState } from '../../base/email/limits.mjs';
import { NAME } from '../../base/name.mjs';
import { groupOf } from '../../base/today.mjs';
import { settings } from './db.mjs';
import { dayKey, evening, isTime, limitOf, morning, nextAt } from './rules.mjs';

const HOUR = 3_600_000, WAIT = 600_000, PRIVATE = /₹|\brs\.?\s?\d|\binr\b|https?:|www\.|\.(?:com|in|org|net|co)\b|\d{5,}/i, LONGEST = 40;
// The name of a business, or null when it can't be told: the job is then only counted
function nameOf(b, j, user) {
  if (j.count > 1) return null;
  if (j.tool === 'prospector') return 'a person in Prospector'; if (!j.customerId) return null; if (secret(b, j.customerId)) return 'a person in Prospector';
  const name = String(b.customers.get(j.customerId, user)?.name ?? '').replace(/\s+/g, ' ').trim(); if (!name || b.hidePeople(name) !== name || PRIVATE.test(name)) return null;
  return name.length > LONGEST ? `${name.slice(0, LONGEST).trim()}…` : name;
}
// Today folds calls away after calling hours, and long lists. They still wait, so here they stand where they belong
const waits = (b, user) => b.today(user).filter(j => !j.idle).map(j => ({ ...j, group: groupOf({ ...j, folded: '' }, b.now()) }));
const jobsNow = (b, user) => waits(b, user).map(j => ({ type: j.type, group: j.group, dueAt: j.dueAt, when: j.when, count: Number.isInteger(j.count) && j.count > 0 ? j.count : 1, name: nameOf(b, j, user) }));
// A tool, and its own sending, have a line only while they are broken. No line any more means that it works again, but not while sending is paused or the tool can't start
// closed: the tools that the reader may not open. Nothing is said about those
const mended = (b, rows, closed) => b.db.prepare(`SELECT id, name FROM reminder_faults WHERE fixed_told_on IS NULL AND (id LIKE 'tool-%' OR id LIKE 'sending-%')`).all().filter(f => { const tool = f.id.slice(f.id.indexOf('-') + 1); return !rows.some(h => [f.id, `tool-${tool}`, `${tool}-health`].includes(h.id)) && !(f.id.startsWith('sending-') && sendingState(boxOf(b, tool)).paused) && !b.getSetting('toolsOff', []).includes(tool) && !closed.includes(tool); }).map(f => ({ ...f, state: 'works', since: null, why: null, fix: null }));
const closedOf = (b, user) => (user ? closedTo(b.db, user) : []), watched = (b, rows, user = b.owner.person()) => { const { quiet } = settings(b); return [...rows, ...mended(b, rows, closedOf(b, user))].filter(h => !quiet.includes(h.id)); };
const toldOf = (b) => b.db.prepare('SELECT id FROM reminder_faults WHERE fixed_told_on IS NULL').all().map(r => r.id);
const build = (b, health, user = b.owner.person()) => evening({ jobs: jobsNow(b, user), health: watched(b, health, user), told: toldOf(b), now: b.now(), name: NAME, team: b.evening(user) });
const has = (b, day, kind) => !!b.db.prepare('SELECT 1 FROM reminder_messages WHERE day=? AND kind=?').get(day, kind);

// Written down together with the email, so it can't go twice. If the answer of the mailbox is lost, the base doesn't try again
function give(b, kind, m, until) {
  return b.together(() => {
    if (kind !== 'now' && has(b, dayKey(b.now()), kind)) return { error: 'It went already.' }; const r = m ? b.email.toOwner(m) : { id: null }; if (r.error) return r;
    b.db.prepare('INSERT INTO reminder_messages (day,kind,subject,text,state,email_id,made_at,until) VALUES (?,?,?,?,?,?,?,?)').run(dayKey(b.now()), kind, m?.subject ?? '', m?.text ?? '', m ? 'given' : 'nothing', r.id, b.now(), until); return { ok: true };
  });
}
function remember(b, rows) {
  const day = dayKey(b.now()); for (const h of watched(b, rows)) if (h.state === 'broken') b.db.prepare('INSERT INTO reminder_faults (id,name,told_on) VALUES (?,?,?) ON CONFLICT DO UPDATE SET name=excluded.name, told_on=excluded.told_on, fixed_told_on=NULL').run(h.id, h.name, day);
    else if (h.state === 'works') b.db.prepare('UPDATE reminder_faults SET fixed_told_on=? WHERE id=? AND fixed_told_on IS NULL').run(day, h.id);
}

const ready = (b) => b.email.box('mailer').ready() && !!b.owner.email() && !!b.owner.person();
export function makeMessages(b) {
  const looked = new Map(); let since = null; // looked: the last look of each owner, for the screen. since: when the evening message was first due and the mail had not been read yet
  const look = async (user = b.owner.person()) => { const rows = await b.health(user); looked.set(user?.id, { at: b.now(), rows }); return rows; };
  // Every minute
  async function run() {
    for (const m of b.db.prepare(`SELECT email_id id FROM reminder_messages WHERE email_id IS NOT NULL AND until<=? ORDER BY id DESC LIMIT 50`).all(b.now())) b.email.stopOwner(m.id);
    if (!ready(b)) return; const now = b.now(), s = settings(b), day = dayKey(now), due = (kind) => isTime(s, kind, now) && !has(b, day, kind);
    if (due('morning')) give(b, 'morning', morning({ jobs: jobsNow(b, b.owner.person()), now, name: NAME }), limitOf('morning', now));
    if (!due('evening')) { since = null; return; } const rows = await look();
    // The PC was just switched on, so the mail is being read at this moment. After ten minutes it goes as it is
    since ??= now; if (now - since < WAIT && watched(b, rows).some(h => h.id.startsWith('mailbox-') && h.state === 'not checked')) return;
    const m = build(b, rows); // before the transaction: Today closes one that is open
    b.together(() => { if (give(b, 'evening', m, limitOf('evening', now)).ok) remember(b, rows); }); since = null;
  }
  // user: the owner who looks. They see what the message would say to them, and the texts of those that went only if nothing in them can be closed to them
  async function show(fresh, user) {
    const old = looked.get(user.id); if (fresh || !old || Math.abs(b.now() - old.at) > 5 * 60_000) await look(user); const s = settings(b), { rows } = looked.get(user.id), may = user.id === b.owner.person()?.id || !closedOf(b, user).length;
    return { ...build(b, rows, user), next: nextAt(s, b.now(), has(b, dayKey(b.now()), 'evening')), on: s.on, address: b.owner.email(), ready: b.email.box('mailer').ready(), health: watched(b, rows, user),
      late: waits(b, user).filter(j => j.group === 'late').map(({ id, tool, title, line, dueAt, when }) => ({ id, tool, title, line, dueAt, when })),
      sent: b.db.prepare(`SELECT day, kind, subject, text, made_at at, email_id id FROM reminder_messages WHERE state='given' ORDER BY id DESC LIMIT 7`).all().map(({ id, ...m }) => ({ ...m, ...(!may && { subject: '', text: 'Only the owner it went to can read this here.' }), state: b.email.read(id)?.state ?? null })) };
  }
  async function sendNow() {
    if (!b.owner.email()) return { error: 'Save your email address in the settings of Reminder first.' }; if (!b.email.box('mailer').ready()) return { error: 'The mailbox is not connected, so nothing can be sent.' };
    const rows = await look(), last = b.db.prepare(`SELECT made_at at FROM reminder_messages WHERE kind='now' ORDER BY id DESC LIMIT 1`).get(); if (last && b.now() - last.at < 60_000) return { error: 'One is on its way. Wait a minute.' };
    const r = give(b, 'now', build(b, rows), b.now() + HOUR); return r.error ? r : { ok: true, said: 'It leaves in a minute' };
  }
  const forSettings = async (user) => { if (!looked.has(user.id)) await look(user); const s = settings(b); return { ...s, address: b.owner.email(), checks: looked.get(user.id).rows.map(({ id, name }) => ({ id, name })) }; };
  return { run, show, sendNow, forSettings };
}
