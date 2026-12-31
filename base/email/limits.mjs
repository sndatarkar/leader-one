// What belongs to the mailbox and not to one tool: the pause, test mode, and how much may leave. All lists count together.
import { DEFAULT_HOURS, dailyCap, hourlyCap, inSendingHours, isUsableEmail, pauseBetween, startOfIndiaDay } from '../policy.mjs';
import { addDnc, BOUNCED } from '../dnc.mjs';
import { inBox } from './boxes.mjs';

const MIN = 60_000, HOUR = 60 * MIN;
export const INBOX_FRESH = 15 * MIN;
const BOUNCES = 5, HOLD = 3, BOUNCE_WINDOW = 50; // of the last 50: 3 stop the growth, 5 pause the sending
// Real emails that left this mailbox, or may have left. Answers, tests and what goes to the owner don't count towards limits.
// who: a person of Prospector counts once, however many emails they got
const LEFT = (O) => `(${O.box ? `SELECT COALESCE(o.sent_at,o.created_at) sent_at, p.bounced_at, 'p'||p.id who FROM prospect_outbox o JOIN prospects p ON p.id=o.prospect_id WHERE o.test=0 AND o.email_id IS NOT NULL AND o.state IN ('sent','failed')`
  : `SELECT sent_at, bounced_at, 'm'||id who FROM messages WHERE test=0 AND sent_at IS NOT NULL AND kind IN ('first','followup1','followup2','followup3')`}
  UNION ALL SELECT sent_at, bounced_at, 'o'||id FROM emails_out WHERE test=0 AND sent_at IS NOT NULL AND tool<>'reminder' AND ${inBox(O.box)})`;

export const sendingState = (O) => ({ paused: false, live: false, ...O.getSetting('sending', {}) });
export const setSending = (O, change) => O.setSetting('sending', { ...O.getSetting('sending', {}), ...change });

const said = (O, what) => (O.box ? 'prospect ' : '') + what; // Prospector's own list of who did what looks for this word
export function pause(O, { userId = null, reason = 'Paused by hand.', now = O.now() } = {}) {
  setSending(O, { paused: true, pausedReason: reason, pausedAt: now }); O.log({ userId, action: said(O, 'sending paused'), detail: { reason } });
  return { ok: true };
}
export function resume(O, user, now = O.now()) {
  if (user?.role !== 'owner') return { error: 'Only the owner can resume sending.' };
  setSending(O, { paused: false, pausedReason: null, resumedAt: now }); O.log({ userId: user.id, action: said(O, 'sending resumed') });
  return { ok: true };
}

export function sentToday(O, now) { return O.db.prepare(`SELECT COUNT(*) n FROM ${LEFT(O)} WHERE sent_at>=?`).get(startOfIndiaDay(now)).n; }
// How far the mailbox has grown. A day counts when at no moment of it 3 of the last 50 had come back. A bounce that comes in
// later changes no day that is over, so the limit never falls. most: the most emails on a day that counts. held: too many came back now
function growth(O, now) {
  const rows = O.db.prepare(`SELECT sent_at, bounced_at FROM ${LEFT(O)} WHERE sent_at>=? ORDER BY sent_at`).all(sendingState(O).liveSince ?? now), today = startOfIndiaDay(now); let days = 0, most = 0, held = false;
  for (let first = 0, next; first < rows.length; first = next) {
    const day = startOfIndiaDay(rows[first].sent_at), end = day + 24 * HOUR, back = []; for (next = first; next < rows.length && rows[next].sent_at < end;) next++;
    for (let i = Math.max(0, first - BOUNCE_WINDOW + 1); i < next; i++) if (rows[i].bounced_at != null && rows[i].bounced_at < end) back.push(i);
    held = back.some((at, i) => i + HOLD <= back.length && Math.max(back[i + HOLD - 1], first) - at < BOUNCE_WINDOW);
    if (day < today && !held) { days++; most = Math.max(most, next - first); }
  }
  return { days, most, held: held || rows.slice(-BOUNCE_WINDOW).filter(r => r.bounced_at != null).length >= HOLD };
}
// Never more than double what really left on a day, so that many small days give no jump
const capOf = ({ days, most }) => Math.min(dailyCap(days), Math.max(dailyCap(0), 2 * most));
export const todaysCap = (O, now) => capOf(growth(O, now));
// Does the limit stand still now, because too many came back?
export const isHeld = (O, now) => { const g = growth(O, now); return g.held && capOf(g) < dailyCap(Infinity); };
const hours = (O) => O.getSetting('hours', DEFAULT_HOURS);
// The pause before the next email, from and to. The Meeticulous mailbox stays at 20 new people, so its pause stays too
export const pauseNow = (O, now) => pauseBetween(O.box ? CAP : todaysCap(O, now), hours(O));

// The Meeticulous mailbox has a limit of its own: so many new people a day, counted together with emails that a person copied.
// From the log, so deleting a person doesn't free up a place
export const CAP = 20;
// Prospector's first emails leave a line without the person, so they still count after the person is deleted
export const addNew = (O, user) => { O.log({ userId: user?.id, action: 'prospect new person' }); return O.db.prepare('SELECT last_insert_rowid() id').get().id; };
export const dropNew = (O, id) => O.db.prepare(`DELETE FROM activity WHERE id=? AND action='prospect new person'`).run(id);
export const newToday = (O, now) => O.db.prepare(`SELECT (SELECT COUNT(*) FROM activity WHERE action='prospect new person' AND ts>=?1) + (SELECT COUNT(*) FROM emails_out WHERE first=1 AND test=0 AND sent_at>=?1 AND ${inBox('prospector')}) n`).get(startOfIndiaDay(now)).n;

// The checks every list shares. Each gives the reason to wait, or null
export function notReady(O, now) {
  const s = sendingState(O), who = O.getSetting('identity', {});
  if (s.paused) return 'sending is paused';
  if (Math.abs(now - (O.getSetting('inbox')?.lastOkAt ?? 0)) > INBOX_FRESH) return 'replies have not been checked in the last 15 minutes';
  if (!who.senderName?.trim() || !who.legalName?.trim() || !who.address?.trim()) return 'the sender name and postal address are missing';
  return !s.live && !isUsableEmail(s.testAddress) ? "test mode needs the owner's email address" : null;
}
export const FULL = { day: 'daily limit reached', hour: 'hourly limit reached' };
// For people who never talked to us. A test need not wait
export function overLimit(O, now) {
  if (!sendingState(O).live) return null;
  if (!inSendingHours(now, hours(O))) return 'outside sending hours';
  if (O.box) return newToday(O, now) >= CAP ? FULL.day : null;
  const cap = todaysCap(O, now); if (sentToday(O, now) >= cap) return FULL.day;
  return O.db.prepare(`SELECT COUNT(*) n FROM ${LEFT(O)} WHERE sent_at>?`).get(now - HOUR).n >= hourlyCap(cap, hours(O)) ? FULL.hour : null;
}

// The mailbox on Today, under "Running now". Its button is the owner's. s: { live, paused, pausedReason, checked, problem }, count: such as "3 of 20 sent today"
const ago = (ms) => { const m = Math.max(0, Math.round(ms / MIN)), [n, what] = m < 60 ? [m, 'minute'] : m < 48 * 60 ? [Math.round(m / 60), 'hour'] : [Math.round(m / 1440), 'day']; return n ? `${n} ${what}${n === 1 ? '' : 's'} ago` : 'just now'; };
export function mailRows(s, { emails, replies, ready, count, now, owner, path = '' }) {
  if (!ready) return [{ name: emails, line: 'The mailbox is not connected' }];
  const button = owner && (s.paused ? { label: 'Resume', path: `${path}/resume` } : s.live ? { label: 'Pause', path: `${path}/pause` } : null);
  return [{ name: emails, line: s.paused ? s.pausedReason || 'Paused' : s.live ? count : 'Test mode: emails go to the owner only', ...(button && { button }) },
    { name: replies, line: s.problem ? 'Could not be read. The owner can look in Settings' : s.checked ? `Checked ${ago(now - s.checked)}` : 'Not checked yet' }];
}

// An email came back. table: the list it was in. hard: the address doesn't exist, rather than a full mailbox
export function bounced(O, table, m, { now = O.now(), hard = true } = {}) {
  if (!m || m.test) return; // a test went to the owner
  O.db.prepare(`UPDATE ${table} SET bounced_at=COALESCE(bounced_at,?) WHERE id=?`).run(now, m.id);
  if (hard && m.to_email) addDnc(O, { email: m.to_email, reason: BOUNCED, now });
  pauseIfMany(O, now);
}
// Too many addresses that don't work make other mail programs distrust the mailbox
export function pauseIfMany(O, now) {
  const s = sendingState(O); if (s.paused) return;
  const recent = O.db.prepare(`SELECT COUNT(DISTINCT who) n FROM (SELECT bounced_at, who FROM ${LEFT(O)} ORDER BY sent_at DESC LIMIT ${BOUNCE_WINDOW}) WHERE bounced_at>?`).get(s.resumedAt ?? 0).n;
  if (recent >= BOUNCES) pause(O, { reason: `${recent} of the last ${BOUNCE_WINDOW} emails bounced. Check the addresses before sending more.`, now });
}
