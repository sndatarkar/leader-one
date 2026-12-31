// Approving emails, and the checks each one must pass at the moment it leaves. The pause and the limits belong to the mailbox, in the base.
import { isUsableEmail } from '../../base/policy.mjs';
import { RAJMUDRA } from '../../base/brands.mjs';
import { findCheck } from '../../base/dnc.mjs';
import { knownDomain } from '../../base/email/domains.mjs';
import { bounced, notReady, overLimit, sendingState } from '../../base/email/limits.mjs';
import { firstLeft } from '../../base/email/out.mjs';
import { listIn, outgoing } from '../../base/email/sender.mjs';
import { findOf, haltedLeads, leadStatus, meetLead, noFirst, oldSend, stoppedAt, TO_RAJMUDRA } from '../../base/old-work.mjs';
import { together } from '../../base/together.mjs';
import { notNow, otherBrand } from '../../base/two-brands.mjs';
import { checkText } from './compose.mjs';

export { INBOX_FRESH, isHeld, pause, resume, sendingState, sentToday, setSending, todaysCap } from '../../base/email/limits.mjs';
const PREVIOUS = { followup1: 'first', followup2: 'followup1', followup3: 'followup2' };

// One brand at a time: why this first email may not go now
const otherFirst = (O, m, lead, now) => (m.kind === 'first' ? notNow(otherBrand(O, RAJMUDRA, now)(lead, m.to_email), !!m.analysis_id && !m.edited) : null);
const message = (O, id) => O.db.prepare('SELECT * FROM messages WHERE id=?').get(Number(id) || 0);
const blocked = (O, m, lead) => findCheck(O)({ ...lead, email: m.to_email }) || haltedLeads(O, m.lead_key).get(m.lead_key) === 'never';

// ---------- people ----------
// wait: how long it stays here first, so that Undo still works
export function approve(O, id, user, { warningsAck = false, now = O.now(), wait = 0 } = {}) {
  if (!user?.id) return { error: 'Sign in first.' };
  const m = message(O, id);
  if (!m || !['draft', 'manual'].includes(m.status)) return { error: 'This email is no longer waiting for approval.' };
  if (m.kind === 'whatsapp') return { error: 'WhatsApp messages are sent by hand.' };
  if (!m.subject?.trim() || !m.body?.trim()) return { error: 'Add a subject and a message first.' };
  if (!isUsableEmail(m.to_email)) return { error: "This email address can't be used." };
  meetLead({ ...O, now: () => now }, m.lead_key);
  if (blocked(O, m, findOf(O, m.lead_key))) return { error: 'This business is on the do-not-contact list.' };
  if (haltedLeads(O, m.lead_key).get(m.lead_key) === 'notfit') return { error: 'Someone marked this business as not a fit.' };
  const other = otherFirst(O, m, findOf(O, m.lead_key), now); if (other) return { error: other };
  if (m.kind !== 'reply') {
    const read = m.analysis_id && O.db.prepare('SELECT facts_json FROM analyses WHERE id=?').get(m.analysis_id)?.facts_json;
    const { missing, warnings } = checkText(m, findOf(O, m.lead_key), read ? JSON.parse(read).site : '', O.getSetting('booking', ''));
    if (missing) return { error: `Fill in or remove ${missing} first.` };
    if (warnings.length && !warningsAck) return { error: 'Check the points shown, then tick the box.', warnings };
  }
  O.db.prepare(`UPDATE messages SET status='approved', approved_by=?, approved_at=?, warnings_ack=?, attempts=0, next_try_at=?, error=NULL WHERE id=?`).run(user.id, now, warningsAck ? 1 : 0, wait ? now + wait : null, m.id);
  O.log({ userId: user.id, action: 'approved', leadKey: m.lead_key, detail: { message: m.id, kind: m.kind } });
  return { ok: true };
}

export function undoApprove(O, id, user) {
  const m = message(O, id);
  const done = m && O.db.prepare(`UPDATE messages SET status='draft', approved_by=NULL, approved_at=NULL WHERE id=? AND status='approved'`).run(m.id).changes;
  if (!done) return { error: 'Too late to undo. This email has already left the queue.' };
  if (m.kind === 'reply') O.db.prepare('UPDATE replies SET handled_at=NULL WHERE message_id=?').run(m.in_reply_to); // it needs an answer again
  O.log({ userId: user?.id, action: 'approval undone', leadKey: m.lead_key, detail: { message: m.id } });
  return { ok: true };
}

// after a crash we may not know if an email left, so a person looks in Gmail and says
export function settleUnsure(O, id, user, wasSent) {
  const m = message(O, id); if (m?.status !== 'unsure') return { error: "This email doesn't need checking." };
  if (wasSent) markSent(O, m, m.sent_at);
  else O.db.prepare(`UPDATE messages SET status='draft', approved_by=NULL, approved_at=NULL, sent_at=NULL, message_id=NULL, error=NULL WHERE id=?`).run(m.id);
  if (!wasSent && m.kind === 'reply') O.db.prepare('UPDATE replies SET handled_at=NULL WHERE message_id=?').run(m.in_reply_to); // it needs an answer again
  O.log({ userId: user?.id, action: wasSent ? 'confirmed sent' : 'confirmed not sent', leadKey: m.lead_key, detail: { message: m.id } });
  return { ok: true };
}

// ---------- limits ----------
const ok = { ok: true };
const wait = (reason, more) => ({ ok: false, final: false, reason, ...more });
const never = (reason) => ({ ok: false, final: true, reason });

// The last word before an email leaves. final: cancel it. Otherwise it stays in the queue.
export function canSend(O, m, { now = O.now() } = {}) {
  const { db } = O, s = sendingState(O), reply = m.kind === 'reply', first = m.kind === 'first';
  if (m.kind === 'whatsapp') return never('sent by hand');
  if (m.status !== 'approved' || !m.approved_by) return wait('not approved');
  const why = notReady(O, now); if (why) return wait(why);

  if (!isUsableEmail(m.to_email)) return never('unusable email address');
  const lead = findOf(O, m.lead_key); if (!lead) return never('lead no longer exists');
  if (blocked(O, m, lead)) return never('on the do-not-contact list');
  const status = lead.outreach_status || 'new';
  if (status === 'lost' || (status === 'won' && !reply)) return never(`lead is marked ${status}`);

  if (!reply && stoppedAt(O, m.lead_key) > m.approved_at) return never('emails to them were stopped');

  if (first) {
    if (!['new', 'drafted'].includes(status)) return never('lead was already contacted');
    if (db.prepare(`SELECT 1 FROM messages WHERE to_email=? AND kind='first' AND test=0 AND status IN ('sending','sent','unsure') AND id<>?`).get(m.to_email, m.id)
      || oldSend(O, m.to_email) || firstLeft(O, m.to_email)) return never('address already emailed');
    if (noFirst(O, m.to_email, m.lead_key)) return never('someone at this address gets no more emails');
    const other = otherFirst(O, m, lead, now); if (other) return never(other.replace(/\.$/, '').replace(/^./, c => c.toLowerCase()));
  }
  if (PREVIOUS[m.kind]) {
    if (db.prepare(`SELECT 1 FROM replies WHERE lead_key=? AND label IS NOT 'auto' AND test<=? AND ${TO_RAJMUDRA}`).get(m.lead_key, s.live ? 0 : 1) || ['replied', 'interested'].includes(status)) return never('they replied');
    if (s.live && m.due_at && now < m.due_at) return wait('not due yet'); // a test need not wait days
    if (!db.prepare(`SELECT 1 FROM messages WHERE lead_key=? AND kind=? AND status='sent' AND test=?`).get(m.lead_key, PREVIOUS[m.kind], s.live ? 0 : 1)) return wait('the email before it has not been sent');
  }
  const over = !reply && overLimit(O, now); if (over) return wait(over);
  const domain = knownDomain(O, m.to_email, now);
  if (domain === 'no') return never("the address's domain can't receive mail");
  if (domain !== 'yes') return wait("the address's domain has not been checked", { needsDomain: true });
  return ok;
}

// ---------- results ----------
export function markSent(O, m, at) {
  together(O, () => {
    O.db.prepare(`UPDATE messages SET status='sent', sent_at=?, error=NULL WHERE id=?`).run(at, m.id);
    if (!m.test && m.kind === 'first') leadStatus({ ...O, now: () => at }, m.lead_key, 'contacted', { tool: 'mailer', at });
  });
}

export const recordBounce = (O, id, how) => bounced(O, 'messages', message(O, id), how);

// Mailer's list for the base's sender. Answers first, then follow-ups, then new people
const RANK = { reply: 0, first: 3 };
export const sendList = (O) => ({ ...listIn(O, { table: 'messages', state: 'status', waiting: 'approved', dropped: 'cancelled' }), tool: 'mailer',
  next: (now) => O.db.prepare(`SELECT * FROM messages WHERE status='approved' AND approved_by IS NOT NULL AND kind<>'whatsapp' AND (next_try_at IS NULL OR next_try_at<=?)`).all(now).map(m => ({ ...m, rank: RANK[m.kind] ?? 2 })),
  may: (m, now) => canSend(O, m, { now }), spaced: (m) => m.kind !== 'reply', mail: (m) => outgoing(O, m), sent: (m) => markSent(O, m, m.sent_at),
});
