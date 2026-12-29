// prospects/send.mjs — sends approved prospect emails and answers from the Meeticulous mailbox, one at a time.
// Works like Mailer's queue and worker, with its own tables, switch and pause, so neither can stop or start the other.
import crypto from 'node:crypto';
import { isDnc } from '../base/dnc.mjs';
import { prospectHalt } from '../base/old-work.mjs';
import { checkMailDomain, defaultResolver, knownDomain } from '../outreach/domains.mjs';
import { DEFAULT_HOURS, inSendingHours, isUsableEmail } from '../outreach/policy.mjs';
import { log, one, settings, together } from './db.mjs';
import { CAP, gapIn, going, letter, mail, newToday, senderReady, sequence, stopped } from './emails.mjs';
import { contactOf } from './remove.mjs';

const MIN = 60_000, RETRY = [5 * MIN, 30 * MIN, 120 * MIN], GAP = [2 * MIN, 9 * MIN], INBOX_FRESH = 15 * MIN, BOUNCES = 5, WINDOW = 50;
const state = (O) => ({ live: false, paused: false, pausedReason: null, ...O.getSetting('prospectSending', {}) });
const set = (O, change) => O.setSetting('prospectSending', { ...O.getSetting('prospectSending', {}), ...change });
const box = (O, id) => O.db.prepare('SELECT * FROM prospect_outbox WHERE id=?').get(Number(id) || 0);
const replyOf = (O, id) => O.db.prepare('SELECT * FROM prospect_replies WHERE id=?').get(Number(id) || 0);
// a test must never reach a prospect, or someone who said no
export const goodTest = (O, a) => isUsableEmail(a) && !O.db.prepare('SELECT 1 FROM prospect_contacts WHERE email=?').get(a) && !isDnc(O, { email: a });
const NOT_OWNER = { error: 'Only the owner can change this.' }, NO_SENDER = { error: 'Fill in who the emails come from in Settings first.' }, NO_TEST = { error: 'Test mode needs an address of your own for test emails. Check it in Settings.' };

export function mailState(O) { const { live, paused, pausedReason } = state(O), { lastOkAt = null, error = null } = O.getSetting('prospectInbox') ?? {}; return { live, paused, pausedReason, lastOkAt, problem: error, testAddress: settings(O).testAddress, open: O.db.prepare(`SELECT COUNT(DISTINCT prospect_id) n FROM prospect_replies WHERE handled_at IS NULL AND label<>'auto' AND test=0`).get().n }; }

// ---------- people ----------
const cantStart = (O, live) => !senderReady(O) ? NO_SENDER : !live && !goodTest(O, settings(O).testAddress) ? NO_TEST : null;
// shown: the mode the person saw when they clicked. A page opened before the switch must not send by surprise.
export function queueEmail(O, id, user, now = Date.now(), shown) {
  if (shown !== state(O).live) return { error: 'The mode was changed. Look at the page again, then click once more.', changed: true };
  const m = mail(O, id); if (m?.status !== 'approved') return { error: 'Approve the email first.' };
  const { live } = state(O), no = stopped(O, one(O, m.prospect_id), now) ?? cantStart(O, live); if (no) return no;
  if (going(O, m)) return { error: 'This email is already waiting to be sent.' };
  if (m.copied_at) return { error: 'This email was copied by hand, so the app does not send it as well. Mark it as sent.' };
  O.db.prepare(`INSERT INTO prospect_outbox (prospect_id,email_id,state,test,by_user,created_at) VALUES (?,?,'queued',?,?,?)`).run(m.prospect_id, m.id, live ? 0 : 1, user.id, now);
  log(O, user, live ? 'email queued' : 'test email queued', m.prospect_id, { number: m.number }); return { ok: true };
}

function cantAnswer(O, r) {
  const p = r && one(O, r.prospect_id), c = p && contactOf(O, p.id); if (!r) return { error: "Can't find that reply." };
  if (p.decision !== 'fits' || !c || prospectHalt(O, p.id) === 'never' || [c.email, r.from_email].some(email => isDnc(O, { email, domain: p.website }))) return { error: 'This person is not written to any more.' };
  if (['stop', 'auto'].includes(r.label)) return { error: 'This reply is not answered.' };
  const { live } = state(O); if (live && r.test) return { error: 'This was a reply to a test.' }; if (!live && !r.test) return { error: 'Real sending is off, so answer this one from your mailbox.' };
  return cantStart(O, live);
}
export function queueAnswer(O, replyId, text, user, now = Date.now()) {
  const r = replyOf(O, replyId), no = cantAnswer(O, r); if (no) return no; const body = String(text ?? '').replace(/\r\n?/g, '\n').trim();
  if (!body) return { error: 'Write an answer first.' }; if (body.length > 10_000) return { error: 'This is too long.' }; const gap = gapIn(body); if (gap) return { error: `Fill in or remove ${gap} first.` };
  if (O.db.prepare(`SELECT 1 FROM prospect_outbox WHERE reply_id=? AND state<>'failed'`).get(r.id)) return { error: 'This reply already has an answer.' };
  together(O, () => {
    O.db.prepare(`INSERT INTO prospect_outbox (prospect_id,reply_id,subject,body,state,test,by_user,created_at) VALUES (?,?,?,?,'queued',?,?,?)`)
      .run(r.prospect_id, r.id, 'Re: ' + String(r.subject || '').replace(/^((re|fwd?):\s*)+/i, ''), body, r.test, user.id, now);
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

export function pauseMail(O, user, now = Date.now(), reason = 'Paused by hand.') { set(O, { paused: true, pausedReason: reason, pausedAt: now }); log(O, user, 'sending paused', null, { reason }); return { ok: true }; }
export function resumeMail(O, user, now = Date.now()) { if (user?.role !== 'owner') return NOT_OWNER; set(O, { paused: false, pausedReason: null, resumedAt: now }); log(O, user, 'sending resumed'); return { ok: true }; }

// ---------- test mode and real sending ----------
export async function mailChecklist(O, { mailer, now = Date.now }) {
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
  if (O.db.prepare(`SELECT 1 FROM prospect_outbox WHERE state='sending'`).get()) return { error: 'An email is leaving right now. Try again in a minute.' };
  together(O, () => { for (const s of O.db.prepare(`SELECT * FROM prospect_outbox WHERE state='queued'`).all()) drop(O, s, 'The mode was changed before this left.'); set(O, live ? { live, liveSince: now } : { live }); log(O, user, live ? 'real sending on' : 'real sending off'); });
  return { ok: true };
}
export async function turnLive(O, user, { understood, allowed } = {}, { mailer, now = Date.now }) {
  if (user?.role !== 'owner') return NOT_OWNER; if (state(O).live) return { error: 'Real sending is already on.' }; if (understood !== true || allowed !== true) return { error: 'Tick both boxes first.' };
  const items = await mailChecklist(O, { mailer, now }); return items.some(i => !i.ok) ? { error: 'Not turned on. Fix what is marked first.', items } : turn(O, user, true, now());
}
export function turnTest(O, user, now = Date.now()) { return user?.role !== 'owner' ? NOT_OWNER : !state(O).live ? { error: 'Test mode is already on.' } : turn(O, user, false, now); }

// ---------- the last word before an email leaves ----------
function mayLeave(O, s, now) { // {} may go, { wait } stays, { drop } never goes
  const st = state(O), p = one(O, s.prospect_id), r = s.reply_id && replyOf(O, s.reply_id), m = s.email_id && mail(O, s.email_id); let to;
  if (!!s.test === st.live) return { drop: 'it was meant for the other mode' };
  if (Math.abs(now - (O.getSetting('prospectInbox')?.lastOkAt ?? 0)) > INBOX_FRESH) return { wait: 'replies have not been checked' };
  if (s.reply_id) { const no = cantAnswer(O, r); if (no) return no === NO_SENDER || no === NO_TEST ? { wait: no.error } : { drop: no.error }; to = r.from_email; }
  else {
    const no = m?.status !== 'approved' || m.copied_at ? { error: 'it is no longer approved' } : stopped(O, p, now); if (no) return { drop: no.error }; if (cantStart(O, st.live)) return { wait: 'settings are missing' }; to = contactOf(O, p.id).email;
    if (!s.test) {
      const q = sequence(O, p, now); if (q.due_at && now < q.due_at) return { wait: 'not due yet' }; if (!inSendingHours(now, DEFAULT_HOURS)) return { wait: 'outside sending hours' };
      if (m.number === 1 && newToday(O, now) >= CAP) return { wait: 'daily limit reached' };
    }
  }
  if (s.test) return { to: settings(O).testAddress, m };
  if (!isUsableEmail(to)) return { drop: 'the address cannot be used' };
  const domain = knownDomain(O, to, now); return domain === 'no' ? { drop: "the address's domain can't receive mail" } : domain !== 'yes' ? { ask: to } : { to, m };
}

function left(O, s, at = s.sent_at) {
  O.db.prepare(`UPDATE prospect_outbox SET state='sent', sent_at=?, error=NULL WHERE id=?`).run(at, s.id);
  if (s.email_id && !s.test) O.db.prepare(`UPDATE prospect_emails SET status='sent', sent_by=?, sent_at=? WHERE id=? AND status='approved'`).run(s.by_user, at, s.email_id);
}
export function bounced(O, prospectId, now = Date.now()) {
  O.db.prepare('UPDATE prospects SET bounced_at=COALESCE(bounced_at,?) WHERE id=?').run(now, prospectId); log(O, null, 'address does not work', prospectId);
  const n = O.db.prepare(`SELECT COUNT(DISTINCT p.id) n FROM (SELECT prospect_id FROM prospect_outbox WHERE test=0 AND email_id IS NOT NULL AND state IN ('sent','failed') ORDER BY id DESC LIMIT ${WINDOW}) o JOIN prospects p ON p.id=o.prospect_id WHERE p.bounced_at>?`).get(state(O).resumedAt ?? 0).n;
  if (n >= BOUNCES && !state(O).paused) pauseMail(O, null, now, `${n} of the last ${WINDOW} emails bounced. Check the addresses before sending more.`);
}

export function makeSender({ O, mailer, resolver = defaultResolver(), now = Date.now, random = Math.random }) {
  const { db } = O, mark = (id, st, error = null) => db.prepare('UPDATE prospect_outbox SET state=?, error=? WHERE id=?').run(st, error, id);
  const waiting = db.prepare(`SELECT * FROM prospect_outbox WHERE state='queued' AND (next_try_at IS NULL OR next_try_at<=?) ORDER BY reply_id IS NULL, created_at, id`);

  // Written before anything is sent, so a crash can never lead to a blind second try
  function claim(s, m) {
    const id = `<${crypto.randomUUID()}@${mailer.domain}>`, at = now(); let person = null;
    together(O, () => {
      db.prepare(`UPDATE prospect_outbox SET state='sending', message_id=?, sent_at=? WHERE id=?`).run(id, at, s.id);
      if (m && !s.test) { db.prepare('UPDATE prospect_emails SET copied_at=? WHERE id=?').run(at, m.id); if (m.number === 1) { O.log({ userId: s.by_user, action: 'prospect new person' }); person = db.prepare('SELECT last_insert_rowid() id').get().id; } }
    });
    return { ...s, message_id: id, sent_at: at, person };
  }
  // certain that nothing left: put everything back as it was
  const undo = (s, attempts, nextTry, error) => together(O, () => {
    db.prepare(`UPDATE prospect_outbox SET state='queued', message_id=NULL, sent_at=NULL, attempts=?, next_try_at=?, error=? WHERE id=?`).run(attempts, nextTry, String(error).slice(0, 200), s.id);
    if (s.email_id && !s.test) db.prepare(`UPDATE prospect_emails SET copied_at=NULL WHERE id=? AND status='approved'`).run(s.email_id); if (s.person) db.prepare('DELETE FROM activity WHERE id=?').run(s.person);
  });
  async function lookInSent(s) {
    let found; try { found = await mailer.findSent(s.message_id); } catch { return; } // offline: ask again next time
    if (found) together(O, () => left(O, s)); else mark(s.id, 'unsure', 'The app could not tell whether this was sent. Look in Gmail.');
  }
  async function deliver(s, to, m) {
    const r = s.reply_id && replyOf(O, s.reply_id), re = /^<[^<>\s]+>$/.test(r?.message_id || '') ? r.message_id : undefined, subject = (m ? m.subject : s.subject).replace(/\s+/g, ' ').trim();
    try { await mailer.send({ to, fromName: settings(O).senderName, subject: (s.test ? '[Test] ' : '') + subject, ...letter(O, m ? m.body : s.body), messageId: s.message_id, inReplyTo: re, references: re }); }
    catch (e) {
      if (e.kind === 'auth') { undo(s, s.attempts, null, e.message); pauseMail(O, null, now(), "Couldn't sign in to the mailbox. Check MEET_SMTP_PASS in the .env file."); }
      else if (e.kind === 'rejected') { undo(s, s.attempts, null, e.message); mark(s.id, 'failed', 'The address was refused.'); reopen(O, s); if (!s.test && s.email_id) bounced(O, s.prospect_id, now()); }
      else if (e.kind === 'temporary') { const more = s.attempts < RETRY.length; undo(s, s.attempts + 1, more ? now() + RETRY[s.attempts] : null, e.message); if (!more) { mark(s.id, 'failed', `Gave up after ${RETRY.length + 1} tries: ${String(e.message).slice(0, 150)}`); reopen(O, s); } }
      else await lookInSent(s); // the connection dropped part-way
      return;
    }
    together(O, () => { left(O, s); log(O, { id: s.by_user }, s.test ? 'test email sent' : m ? 'email sent' : 'answer sent', s.prospect_id); });
  }
  async function once() {
    for (const s of db.prepare(`SELECT * FROM prospect_outbox WHERE state='sending'`).all()) await lookInSent(s);
    if (state(O).paused) return;
    for (const { id } of waiting.all(now())) {
      let s = box(O, id); if (s?.state !== 'queued') continue; const spaced = s.email_id && !s.test; if (spaced && now() < O.getSetting('prospectNextSend', 0)) continue;
      let may = mayLeave(O, s, now());
      if (may.ask) { if (await checkMailDomain(O, may.ask, { resolver, now: now() }) === 'unknown') { db.prepare('UPDATE prospect_outbox SET next_try_at=? WHERE id=?').run(now() + 30 * MIN, id); continue; } s = box(O, id); if (s?.state !== 'queued' || state(O).paused) continue; may = mayLeave(O, s, now()); } // everything may have changed while we waited
      if (may.drop) { together(O, () => { reopen(O, s); mark(id, 'failed', 'Not sent: ' + may.drop); log(O, null, 'email not sent', s.prospect_id, { reason: may.drop }); }); continue; }
      if (!may.to) continue;
      const mine = claim(s, may.m || null); if (spaced) O.setSetting('prospectNextSend', now() + GAP[0] + Math.floor(random() * (GAP[1] - GAP[0])));
      await deliver(mine, may.to, may.m || null); return;
    }
  }
  let busy = null;
  return { tick() { busy ??= once().finally(() => { busy = null; }); return busy; } };
}
