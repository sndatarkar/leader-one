// Sends approved emails and answers to the people of Prospector. The sending itself is the base's, base/email/: this is
// Prospector's list for it, with what a person can do, and the last word before an email leaves.
import { allBack, isLeaving } from '../../base/email/out.mjs';
import { boxOf } from '../../base/email/boxes.mjs';
import { knownDomain } from '../../base/email/domains.mjs';
import { outgoing } from '../../base/email/sender.mjs';
import { addNew, dropNew, INBOX_FRESH, notReady, overLimit, pause, resume, sendingState, setSending } from '../../base/email/limits.mjs';
import { isDnc } from '../../base/dnc.mjs';
import { prospectHalt } from '../../base/old-work.mjs';
import { isUsableEmail } from '../../base/policy.mjs';
import { log, one, settings, together } from '../../base/prospector-tables.mjs';
import { bounced, contactOf } from '../../base/prospects.mjs';
import { gapIn, going, mail, senderReady, sequence, stopped, wrongName } from './emails.mjs';

const mine = (O) => boxOf(O, 'prospector'); // the Meeticulous mailbox
const state = (O) => ({ pausedReason: null, ...sendingState(mine(O)) });
const box = (O, id) => O.db.prepare('SELECT * FROM prospect_outbox WHERE id=?').get(Number(id) || 0);
const replyOf = (O, id) => O.db.prepare('SELECT * FROM prospect_replies WHERE id=?').get(Number(id) || 0);
// a test must never reach a prospect, or someone who said no
export const goodTest = (O, a) => isUsableEmail(a) && !O.db.prepare('SELECT 1 FROM prospect_contacts WHERE email=?').get(a) && !isDnc(O, { email: a });
const NOT_OWNER = { error: 'Only the owner can change this.' }, NO_SENDER = { error: 'Fill in who the emails come from in Settings first.' }, NO_TEST = { error: 'Test mode needs an address of your own for test emails. Check it in Settings.' };

export function mailState(O) { const { live, paused, pausedReason } = state(O), { lastOkAt = null, error = null } = O.getSetting('prospectInbox') ?? {}; return { live, paused, pausedReason, lastOkAt, problem: error, testAddress: settings(O).testAddress, open: O.db.prepare(`SELECT COUNT(DISTINCT prospect_id) n FROM prospect_replies WHERE handled_at IS NULL AND label<>'auto' AND test=0`).get().n }; }

// ---------- people ----------
const cantStart = (O, live) => !senderReady(O) ? NO_SENDER : !live && !goodTest(O, settings(O).testAddress) ? NO_TEST : null;
// shown: the mode the person saw when they clicked. A page opened before the switch must not send by surprise.
// wait: so long it stays here at least, so Undo has time
export function queueEmail(O, id, user, now = O.now(), shown, wait = 0) {
  if (shown !== state(O).live) return { error: 'The mode was changed. Look at the page again, then click once more.', changed: true };
  const m = mail(O, id); if (m?.status !== 'approved') return { error: 'Approve the email first.' };
  const { live } = state(O), no = stopped(O, one(O, m.prospect_id), now) ?? wrongName(O, m) ?? cantStart(O, live); if (no) return no;
  if (going(O, m)) return { error: 'This email is already waiting to be sent.' };
  if (m.copied_at) return { error: 'This email was copied by hand, so the app does not send it as well. Mark it as sent.' };
  O.db.prepare(`INSERT INTO prospect_outbox (prospect_id,email_id,state,test,by_user,created_at,next_try_at) VALUES (?,?,'queued',?,?,?,?)`).run(m.prospect_id, m.id, live ? 0 : 1, user.id, now, now + wait);
  log(O, user, live ? 'email queued' : 'test email queued', m.prospect_id, { number: m.number }); return { ok: true };
}

function cantAnswer(O, r) {
  const p = r && one(O, r.prospect_id), c = p && contactOf(O, p.id); if (!r) return { error: "Can't find that reply." };
  if (p.decision !== 'fits' || !c || prospectHalt(O, p.id) === 'never' || [c.email, r.from_email].some(email => isDnc(O, { email, domain: p.website }))) return { error: 'This person is not written to any more.' };
  if (['stop', 'auto'].includes(r.label)) return { error: 'This reply is not answered.' };
  const { live } = state(O); if (live && r.test) return { error: 'This was a reply to a test.' }; if (!live && !r.test) return { error: 'Real sending is off, so answer this one from your mailbox.' };
  return cantStart(O, live);
}
export function queueAnswer(O, replyId, text, user, now = O.now(), wait = 0) {
  const r = replyOf(O, replyId), no = cantAnswer(O, r); if (no) return no; if (typeof text !== 'string') return { error: 'Write the answer as text.' }; const body = text.replace(/\r\n?/g, '\n').trim();
  if (!body) return { error: 'Write an answer first.' }; if (body.length > 10_000) return { error: 'This is too long.' }; const gap = gapIn(body); if (gap) return { error: `Fill in or remove ${gap} first.` };
  if (O.db.prepare(`SELECT 1 FROM prospect_outbox WHERE reply_id=? AND state<>'failed'`).get(r.id)) return { error: 'This reply already has an answer.' };
  together(O, () => {
    O.db.prepare(`INSERT INTO prospect_outbox (prospect_id,reply_id,subject,body,state,test,by_user,created_at,next_try_at) VALUES (?,?,?,?,'queued',?,?,?,?)`)
      .run(r.prospect_id, r.id, 'Re: ' + String(r.subject || '').replace(/^((re|fwd?):\s*)+/i, ''), body, r.test, user.id, now, now + wait);
    O.db.prepare('UPDATE prospect_replies SET handled_at=? WHERE id=?').run(now, r.id); log(O, user, 'answer queued', r.prospect_id);
  }); return { ok: true };
}

const reopen = (O, s) => { if (s.reply_id) O.db.prepare('UPDATE prospect_replies SET handled_at=NULL WHERE id=?').run(s.reply_id); };
// a waiting email is still in its draft, but an answer is written nowhere else, so its words stay
function drop(O, s, why = 'Taken back.') { reopen(O, s); if (s.reply_id) O.db.prepare(`UPDATE prospect_outbox SET state='failed', error=? WHERE id=?`).run(why, s.id); else O.db.prepare('DELETE FROM prospect_outbox WHERE id=?').run(s.id); }
export function takeBack(O, id, user) {
  const s = box(O, id); if (s?.state !== 'queued') return { error: 'Too late. This email is no longer waiting.' };
  together(O, () => { drop(O, s); log(O, user, 'sending taken back', s.prospect_id); }); return { ok: true };
}
// after a crash we may not know whether an email left, so a person looks in Gmail and says
export function settleSend(O, id, wasSent, user) {
  const s = box(O, id); if (s?.state !== 'unsure') return { error: "This email doesn't need checking." };
  together(O, () => { if (wasSent) left(O, s); else { if (s.email_id) O.db.prepare(`UPDATE prospect_emails SET copied_at=NULL WHERE id=? AND status='approved'`).run(s.email_id); reopen(O, s); O.db.prepare(`UPDATE prospect_outbox SET state='failed', error='Not in the Sent folder.' WHERE id=?`).run(s.id); } log(O, user, wasSent ? 'confirmed sent' : 'confirmed not sent', s.prospect_id); }); return { ok: true };
}

export const pauseMail = (O, user, now = O.now()) => pause(mine(O), { userId: user?.id ?? null, now });
export function resumeMail(O, user, now = O.now()) { return user?.role !== 'owner' ? NOT_OWNER : resume(mine(O), user, now); }

// ---------- test mode and real sending ----------
export async function mailChecklist(O, { mailer, now = O.now }) {
  const c = await mailer.check(), m = mailState(O), bad = ['spf', 'dkim', 'dmarc'].filter(k => !c[k].ok), fresh = !m.problem && Math.abs(now() - (m.lastOkAt ?? 0)) <= INBOX_FRESH, tried = !!O.db.prepare(`SELECT 1 FROM prospect_outbox WHERE test=1 AND state='sent'`).get();
  return [
    { name: 'The mailbox can send', ok: c.smtp.ok, detail: c.smtp.detail }, { name: 'The mailbox can be read', ok: c.imap.ok, detail: c.imap.detail },
    { name: 'Your domain vouches for your emails (SPF, DKIM, DMARC)', ok: !bad.length, detail: bad.length ? [...new Set(bad.map(k => c[k].detail))].join(' ') : 'All three are in place.' },
    { name: 'The sender name, business and address are filled in', ok: senderReady(O), detail: 'They are added to every email.' },
    { name: 'Replies are being read', ok: fresh, detail: fresh ? 'So a "stop" is noticed.' : m.problem || 'Replies have not been checked in the last 15 minutes. Wait a few minutes.' },
    { name: 'You have sent yourself a test', ok: tried, detail: tried ? 'Done.' : 'Approve one email and click "Send me a test".' },
    { name: 'Sending is not paused', ok: !m.paused, detail: m.paused ? m.pausedReason || 'Resume sending first.' : 'Ready.' },
  ];
}
// Whatever is still waiting was meant for the other mode, so it goes back to the person who approved it
function turn(O, user, live, now) {
  if (isLeaving(O, 'prospector') || O.db.prepare(`SELECT 1 FROM prospect_outbox WHERE state='sending'`).get()) return { error: 'An email is leaving right now. Try again in a minute.' };
  together(O, () => { for (const s of O.db.prepare(`SELECT * FROM prospect_outbox WHERE state='queued'`).all()) drop(O, s, 'The mode was changed before this left.'); allBack(O, 'Real sending was switched, so it needs a new yes.', 'prospector'); setSending(mine(O), live ? { live, liveSince: now } : { live }); log(O, user, live ? 'real sending on' : 'real sending off'); });
  return { ok: true };
}
export async function turnLive(O, user, { understood, allowed } = {}, { mailer, now = O.now }) {
  if (user?.role !== 'owner') return NOT_OWNER; if (state(O).live) return { error: 'Real sending is already on.' }; if (understood !== true || allowed !== true) return { error: 'Tick both boxes first.' };
  const items = await mailChecklist(O, { mailer, now }); return items.some(i => !i.ok) ? { error: 'Not turned on. Fix what is marked first.', items } : turn(O, user, true, now());
}
export function turnTest(O, user, now = O.now()) { return user?.role !== 'owner' ? NOT_OWNER : !state(O).live ? { error: 'Test mode is already on.' } : turn(O, user, false, now); }

// ---------- the last word before an email leaves ----------
const ok = { ok: true }, wait = (reason, more) => ({ ok: false, final: false, reason, ...more }), never = (reason) => ({ ok: false, final: true, reason });
// Who it goes to. In test mode the owner
const toOf = (O, s) => (s.test ? settings(O).testAddress : s.reply_id ? replyOf(O, s.reply_id)?.from_email : contactOf(O, s.prospect_id)?.email);
export function mayLeave(O, s, now) {
  const { live } = state(O), r = s.reply_id && replyOf(O, s.reply_id), m = s.email_id && mail(O, s.email_id);
  if (!!s.test === live) return never('it was meant for the other mode');
  if (s.reply_id) { const no = cantAnswer(O, r); if (no && no !== NO_SENDER && no !== NO_TEST) return never(no.error); }
  else if (m?.status !== 'approved' || m.copied_at) return never('it is no longer approved');
  else { const no = stopped(O, one(O, s.prospect_id), now) ?? wrongName(O, m); if (no) return never(no.error); }
  const why = cantStart(O, live)?.error ?? notReady(mine(O), now); if (why) return wait(why);
  if (s.test) return ok;
  if (m) {
    const { due_at } = sequence(O, one(O, s.prospect_id), now); if (due_at && now < due_at) return wait('not due yet');
    const over = overLimit(mine(O), now); if (over && (m.number === 1 || over === 'outside sending hours')) return wait(over); // the daily limit is for new people
  }
  const to = toOf(O, s); if (!isUsableEmail(to)) return never('the address cannot be used');
  const domain = knownDomain(O, to, now); if (domain === 'no') return never("the address's domain can't receive mail");
  return domain === 'yes' ? ok : wait("the address's domain has not been checked", { needsDomain: true });
}

function left(O, s, at = s.sent_at) {
  O.db.prepare(`UPDATE prospect_outbox SET state='sent', sent_at=?, error=NULL WHERE id=?`).run(at, s.id);
  if (s.email_id && !s.test) O.db.prepare(`UPDATE prospect_emails SET status='sent', sent_by=?, sent_at=? WHERE id=? AND status='approved'`).run(s.by_user, at, s.email_id);
}

// Prospector's list for the base's sender. Answers first, then the next email to someone, then new people
export function sendList(O) {
  const { db } = O, mark = (s, st, error) => db.prepare('UPDATE prospect_outbox SET state=?, error=? WHERE id=?').run(st, error, s.id);
  // as the sender wants to see it: when it was approved, by whom, and who it goes to
  const row = (s) => { const m = s.email_id ? mail(O, s.email_id) : null, r = s.reply_id ? replyOf(O, s.reply_id) : null; return { ...s, approved_at: s.created_at, approved_by: s.by_user, to_email: toOf(O, s), rank: r ? 0 : m?.number === 1 ? 3 : 1, number: m?.number ?? null, subject: m?.subject ?? s.subject ?? '', body: m?.body ?? s.body ?? '', in_reply_to: /^<[^<>\s]+>$/.test(r?.message_id || '') ? r.message_id : null }; };
  // certain that nothing left: everything is as it was
  const undone = (s, attempts, at, error) => together(O, () => {
    db.prepare(`UPDATE prospect_outbox SET state='queued', message_id=NULL, sent_at=NULL, attempts=?, next_try_at=?, error=? WHERE id=?`).run(attempts, at, String(error).slice(0, 200), s.id);
    if (s.email_id && !s.test) db.prepare(`UPDATE prospect_emails SET copied_at=NULL WHERE id=? AND status='approved'`).run(s.email_id); if (s.counted) dropNew(O, s.counted);
  });
  return {
    tool: 'prospector', table: 'prospect_outbox',
    next: (now) => db.prepare(`SELECT * FROM prospect_outbox WHERE state='queued' AND (next_try_at IS NULL OR next_try_at<=?)`).all(now).map(row),
    read: (id) => { const s = box(O, id); return s?.state === 'queued' ? row(s) : null; },
    stuck: () => db.prepare(`SELECT * FROM prospect_outbox WHERE state='sending'`).all().map(row),
    may: (s, now) => mayLeave(O, s, now),
    spaced: (s) => !!s.email_id && !s.test,
    mail: (s) => outgoing(mine(O), s),
    claim: (s, { messageId, at }) => together(O, () => {
      if (!db.prepare(`UPDATE prospect_outbox SET state='sending', message_id=?, sent_at=? WHERE id=? AND state='queued'`).run(messageId, at, s.id).changes) return false;
      if (s.email_id && !s.test) { db.prepare('UPDATE prospect_emails SET copied_at=? WHERE id=?').run(at, s.email_id); if (s.number === 1) s.counted = addNew(O, { id: s.by_user }); }
      return true;
    }),
    later: (s, at) => db.prepare('UPDATE prospect_outbox SET next_try_at=? WHERE id=?').run(at, s.id),
    again: (s, { at, tries, error }) => undone(s, tries, at, error),
    unsure: (s) => mark(s, 'unsure', 'The app could not tell whether this was sent. Look in Gmail.'),
    failed: (s, error) => together(O, () => { undone(s, s.attempts, null, error); mark(s, 'failed', error); reopen(O, s); }),
    drop: (s, why) => together(O, () => { reopen(O, s); mark(s, 'failed', 'Not sent: ' + why); log(O, null, 'email not sent', s.prospect_id, { reason: why }); }),
    bounced: (s) => { if (!s.test && s.email_id) bounced(O, s.prospect_id, O.now()); },
    sent: (s) => together(O, () => left(O, s)),
    log: (s) => log(O, { id: s.by_user }, s.test ? 'test email sent' : s.email_id ? 'email sent' : 'answer sent', s.prospect_id),
  };
}
