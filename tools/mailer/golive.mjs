// tools/mailer/golive.mjs — the switch between test mode and real sending. Only the owner can turn it.
import { allBack, isLeaving } from '../../base/email/out.mjs';
import { together } from '../../base/together.mjs';
import { INBOX_FRESH, sendingState, setSending } from './queue.mjs';

const LEAVING = { error: 'An email is leaving right now. Try again in a minute.' };
const NOT_OWNER = { error: 'Only the owner can change this.' };

// Everything that must be right first. Asks Gmail and the domain again each time.
export async function checklist(O, { mailer, now = O.now }) {
  const c = await mailer.check(), who = O.getSetting('identity', {}), inbox = O.getSetting('inbox') ?? {}, s = sendingState(O);
  const domain = ['spf', 'dkim', 'dmarc'].filter(k => !c[k].ok);
  const fresh = !inbox.error && Math.abs(now() - (inbox.lastOkAt ?? 0)) <= INBOX_FRESH;
  const tried = O.db.prepare(`SELECT 1 FROM messages WHERE kind='first' AND status='sent' AND test=1`).get();
  return [
    { name: 'The mailbox can send', ok: c.smtp.ok, detail: c.smtp.detail },
    { name: 'The mailbox can be read', ok: c.imap.ok, detail: c.imap.detail },
    { name: 'Your domain vouches for your emails (SPF, DKIM, DMARC)', ok: !domain.length, detail: domain.length ? [...new Set(domain.map(k => c[k].detail))].join(' ') : 'All three are in place.' },
    { name: 'Your name, business and postal address are filled in', ok: [who.senderName, who.legalName, who.address].every(x => x?.trim()), detail: 'They are added to every email.' },
    { name: 'Replies are being read', ok: fresh, detail: fresh ? 'So a "stop" is noticed at once.' : inbox.error || 'Replies have not been checked in the last 15 minutes. Wait a few minutes.' },
    { name: 'You have sent yourself a test', ok: !!tried, detail: tried ? 'Done.' : 'Approve one draft first. It comes to you.' },
    { name: 'Sending is not paused', ok: !s.paused, detail: s.paused ? s.pausedReason || 'Resume sending first.' : 'Ready.' },
  ];
}

// An email approved in one mode must never go out in the other, so all of them need a new approval.
const turn = (O, change) => together(O, () => {
  if (isLeaving(O, 'mailer') || O.db.prepare(`SELECT 1 FROM messages WHERE status='sending'`).get()) return LEAVING;
  O.db.prepare(`UPDATE replies SET handled_at=NULL WHERE message_id IN (SELECT in_reply_to FROM messages WHERE status='approved' AND kind='reply')`).run();
  const mine = O.db.prepare(`UPDATE messages SET status='draft', approved_by=NULL, approved_at=NULL, attempts=0, next_try_at=NULL, error=NULL WHERE status='approved'`).run().changes;
  const returned = Number(mine) + allBack(O, 'Real sending was switched, so it needs a new yes.', 'mailer');
  setSending(O, change); return { ok: true, returned };
});

export async function goLive(O, user, { understood, rules } = {}, { mailer, now = O.now }) {
  if (user?.role !== 'owner') return NOT_OWNER;
  if (sendingState(O).live) return { error: 'Real sending is already on.' };
  if (understood !== true || rules !== true) return { error: 'Tick both boxes first.' };
  const items = await checklist(O, { mailer, now });
  if (items.some(i => !i.ok)) return { error: 'Not turned on. Fix what is marked first.', items };
  const r = turn(O, { live: true, liveSince: now() }); // the daily limit starts again at its lowest
  if (r.ok) O.log({ userId: user.id, action: 'real sending on', detail: { understood, rules, returned: r.returned } });
  return r;
}

export function goTest(O, user) {
  if (user?.role !== 'owner') return NOT_OWNER;
  if (!sendingState(O).live) return { error: 'Test mode is already on.' };
  const r = turn(O, { live: false });
  if (r.ok) O.log({ userId: user.id, action: 'real sending off', detail: { returned: r.returned } });
  return r;
}
