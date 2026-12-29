// What belongs to the mailbox and not to one tool: the pause, test mode, and how much may leave. All lists count together.
import { DEFAULT_HOURS, HOURLY_CAP, dailyCap, inSendingHours, isUsableEmail, startOfIndiaDay } from '../policy.mjs';
import { addDnc, BOUNCED } from '../dnc.mjs';

const MIN = 60_000, HOUR = 60 * MIN;
export const INBOX_FRESH = 15 * MIN;
const BOUNCES = 5, BOUNCE_WINDOW = 50;
// Real emails that left, or may have left. Answers, tests and what goes to the owner don't count towards limits
const LEFT = `(SELECT sent_at, bounced_at FROM messages WHERE test=0 AND sent_at IS NOT NULL AND kind IN ('first','followup1','followup2','followup3')
  UNION ALL SELECT sent_at, bounced_at FROM emails_out WHERE test=0 AND sent_at IS NOT NULL AND tool<>'reminder')`;

export const sendingState = (O) => ({ paused: false, live: false, ...O.getSetting('sending', {}) });
export const setSending = (O, change) => O.setSetting('sending', { ...O.getSetting('sending', {}), ...change });

export function pause(O, { userId = null, reason = 'Paused by hand.', now = O.now() } = {}) {
  setSending(O, { paused: true, pausedReason: reason, pausedAt: now }); O.log({ userId, action: 'sending paused', detail: { reason } });
  return { ok: true };
}
export function resume(O, user, now = O.now()) {
  if (user?.role !== 'owner') return { error: 'Only the owner can resume sending.' };
  setSending(O, { paused: false, pausedReason: null, resumedAt: now }); O.log({ userId: user.id, action: 'sending resumed' });
  return { ok: true };
}

export function sentToday(O, now) { return O.db.prepare(`SELECT COUNT(*) n FROM ${LEFT} WHERE sent_at>=?`).get(startOfIndiaDay(now)).n; }
export function todaysCap(O, now) {
  const from = sendingState(O).liveSince ?? now;
  return dailyCap(O.db.prepare(`SELECT COUNT(DISTINCT CAST((sent_at+19800000)/86400000 AS INTEGER)) n FROM ${LEFT} WHERE sent_at>=? AND sent_at<?`).get(from, startOfIndiaDay(now)).n);
}

// The checks every list shares. Each gives the reason to wait, or null
export function notReady(O, now) {
  const s = sendingState(O), who = O.getSetting('identity', {});
  if (s.paused) return 'sending is paused';
  if (Math.abs(now - (O.getSetting('inbox')?.lastOkAt ?? 0)) > INBOX_FRESH) return 'replies have not been checked in the last 15 minutes';
  if (!who.senderName?.trim() || !who.legalName?.trim() || !who.address?.trim()) return 'the sender name and postal address are missing';
  return !s.live && !isUsableEmail(s.testAddress) ? "test mode needs the owner's email address" : null;
}
// For people who never talked to us. A test need not wait
export function overLimit(O, now) {
  if (!sendingState(O).live) return null;
  if (!inSendingHours(now, O.getSetting('hours', DEFAULT_HOURS))) return 'outside sending hours';
  if (sentToday(O, now) >= todaysCap(O, now)) return 'daily limit reached';
  return O.db.prepare(`SELECT COUNT(*) n FROM ${LEFT} WHERE sent_at>?`).get(now - HOUR).n >= HOURLY_CAP ? 'hourly limit reached' : null;
}

// An email came back. table: the list it was in. hard: the address doesn't exist, rather than a full mailbox
export function bounced(O, table, m, { now = O.now(), hard = true } = {}) {
  if (!m || m.test) return; // a test went to the owner
  O.db.prepare(`UPDATE ${table} SET bounced_at=COALESCE(bounced_at,?) WHERE id=?`).run(now, m.id);
  if (hard && m.to_email) addDnc(O, { email: m.to_email, reason: BOUNCED, now });
  const s = sendingState(O); if (s.paused) return;
  const recent = O.db.prepare(`SELECT COUNT(bounced_at) n FROM (SELECT bounced_at FROM ${LEFT} ORDER BY sent_at DESC LIMIT ${BOUNCE_WINDOW}) WHERE bounced_at>?`).get(s.resumedAt ?? 0).n;
  if (recent >= BOUNCES) pause(O, { reason: `${recent} of the last ${BOUNCE_WINDOW} emails bounced. Check the addresses before sending more.`, now });
}
