// tools/mailer/replies.mjs — reading and answering replies, and counting which emails get them.
import { addDnc, findCheck } from '../../base/dnc.mjs';
import { RAJMUDRA } from '../../base/brands.mjs';
import { bySource, moveStatus, visible } from '../../base/customers.mjs';
import { answers } from '../../base/email/out.mjs';
import { findOf, findsOf, haltedLeads, ofLead, TO_RAJMUDRA } from '../../base/old-work.mjs';
import { together } from '../../base/together.mjs';
import { approve, sendingState } from './queue.mjs';
import { withCheck } from './words.mjs';

const LIMIT = 100, ENOUGH = 100; // emails of each kind before the counts mean much
// automatic replies and opt-outs need no answer
export const OPEN = `r.handled_at IS NULL AND r.label NOT IN ('auto','stop')`;
const TABS = { open: OPEN, done: `NOT (${OPEN})` };
const LABELS = ['interested', 'later', 'no', 'stop', 'done'];

const reply = (O, id) => O.db.prepare('SELECT * FROM replies WHERE id=?').get(Number(id) || 0);
const GONE = { error: "Can't find that reply." };
export const brandOfReply = (O, r) => answers(O, r)?.brand_id ?? RAJMUDRA;
export const openReplies = (O) => O.db.prepare(`SELECT COUNT(*) n FROM replies r WHERE ${OPEN}`).get().n;

export function listReplies(O, tab) {
  if (!Object.hasOwn(TABS, tab)) return null;
  const rows = O.db.prepare(`SELECT r.id, r.lead_key, r.from_email, r.subject, substr(r.body,1,140) AS start, r.received_at, r.label, r.test FROM replies r WHERE ${TABS[tab]} ORDER BY r.received_at ${tab === 'open' ? 'ASC' : 'DESC'}, r.id LIMIT ${LIMIT}`).all();
  const finds = findsOf(O, rows.map(r => r.lead_key)), of = (r) => finds.get(r.lead_key);
  return { rows: rows.map(r => ({ ...r, name: of(r)?.name ?? null, outreach_status: of(r)?.outreach_status ?? null })), open: openReplies(O) };
}

// May they be contacted? Gives their entries in the shared list (none for a find nobody worked on), or null when they may not.
// Made once for many: it reads the lists one time. only: when it is about one find
export function reachable(O, user, only = null) {
  const halted = haltedLeads(O, only), isBlocked = findCheck(O);
  return (key, email, find) => {
    const id = bySource(O, 'leader', String(key)), rows = id ? visible(O, id, user) : [];
    return rows.some(c => c.never_at) || ['never', 'notfit'].includes(halted.get(key)) || isBlocked({ ...find, email }) ? null : rows;
  };
}
// What Claude suggests for a reply, or null. The sentence about checking is added here, so one the owner changes is right everywhere
export function suggestionOf(O, r) {
  if (r.handled_at || r.test || ['auto', 'stop'].includes(r.label)) return null;
  const s = O.db.prepare('SELECT * FROM mailer_suggestions WHERE reply_id=?').get(r.id); if (!s) return null;
  const may = reachable(O, null, r.lead_key); if (!may(r.lead_key, r.from_email, findOf(O, r.lead_key))) return null;
  const whole = (text, language) => (text && s.must_check ? withCheck(text, language) : text);
  const about = { ...(s.run && { agent: 'mailer' }), ...(s.meaning && { meaning: s.meaning, meaningWords: s.meaning_words, language: s.language }) };
  return s.none_why ? { none: s.none_why, ...about } : { ...about, text: whole(s.text, s.language), english: whole(s.english, 'en'), language: s.language, next: s.must_check && s.next === 'sample' ? null : s.next }; // first the answer they wait for
}

// Everything said between us and one business. Test conversations are kept apart from real ones.
export function readThread(O, id) {
  const r = reply(O, id); if (!r) return null;
  const ours = O.db.prepare(`SELECT * FROM messages WHERE lead_key=? AND test=? AND kind<>'whatsapp' AND (sent_at IS NOT NULL OR (kind='reply' AND status IN ('approved','failed','cancelled')))`).all(r.lead_key, r.test);
  // an answer has no test mark until it is sent, so find those still here by the reply they belong to
  const queued = O.db.prepare(`SELECT m.* FROM messages m JOIN replies x ON x.message_id=m.in_reply_to WHERE m.lead_key=? AND m.kind='reply' AND m.sent_at IS NULL AND x.test=?`).all(r.lead_key, r.test);
  const all = new Map([...ours.filter(m => m.sent_at), ...queued].map(m => [m.id, m]));
  const items = [
    ...[...all.values()].filter(m => m.status !== 'draft').map(m => ({ from: 'us', id: m.id, at: m.sent_at || m.approved_at, subject: m.subject, body: m.body, status: m.status, error: m.error })),
    ...O.db.prepare('SELECT * FROM replies WHERE lead_key=? AND test=?').all(r.lead_key, r.test).map(x => ({ from: 'them', id: x.id, at: x.received_at, subject: x.subject, body: x.body, email: x.from_email, label: x.label })),
  ].sort((a, b) => a.at - b.at || a.id - b.id);
  const facts = JSON.parse(O.db.prepare(`SELECT a.facts_json f FROM messages m JOIN analyses a ON a.id=m.analysis_id WHERE m.lead_key=? AND m.kind='first' AND m.sent_at IS NOT NULL ORDER BY m.id DESC`).get(r.lead_key)?.f || '{}');
  return { reply: r, items, booking: O.getSetting('booking', ''), notes: (facts.notes || []).map(n => n.note), ending: facts.ending || '', invite: facts.invite || '', draft: queued.find(m => m.status === 'draft')?.body || '',
    lead: findOf(O, r.lead_key) };
}

const leaving = (O, r) => O.db.prepare(`SELECT 1 FROM messages WHERE kind='reply' AND in_reply_to=? AND status IN ('approved','sending')`).get(r.message_id);

export function sendReply(O, id, text, user, now = O.now(), wait = 0) {
  const r = reply(O, id); if (!r) return GONE;
  if (brandOfReply(O, r) !== RAJMUDRA) return { error: 'This is an answer to another brand. Open it in Mailer, which sends from the right mailbox.' };
  const body = String(text ?? '').replace(/\r\n?/g, '\n').trim(), gap = body.match(/\[[^\][\n]*\](?!\(https:\/\/)/)?.[0];
  if (!body) return { error: 'Write your answer first.' };
  if (body.length > 10_000) return { error: 'This is too long.' };
  if (gap) return { error: `Fill in or remove ${gap} first.` };
  const { live } = sendingState(O);
  if (r.test && live) return { error: 'This is a test, and real sending is on. Switch back to test mode to answer it.' };
  if (!r.test && !live) return { error: 'This is a real person, but test mode is on, so your answer would never reach them. Turn on real sending, or answer from Gmail.' };
  if (leaving(O, r)) return { error: 'Your last answer is still leaving. Wait a minute, or take it back to change it.' };
  O.db.prepare(`DELETE FROM messages WHERE kind='reply' AND in_reply_to=? AND status='draft'`).run(r.message_id); // one that was taken back
  const subject = 'Re: ' + (r.subject || '').replace(/^((re|fwd?|aw):\s*)+/i, '').trim();
  const m = Number(O.db.prepare(`INSERT INTO messages (lead_key,kind,to_email,subject,body,status,in_reply_to,edited) VALUES (?,'reply',?,?,?,'draft',?,1)`).run(r.lead_key, r.from_email, subject, body, r.message_id).lastInsertRowid);
  const ok = approve(O, m, user, { now, wait });
  if (ok.error) { O.db.prepare('DELETE FROM messages WHERE id=?').run(m); return ok; }
  O.db.prepare(`UPDATE replies SET handled_at=? WHERE lead_key=? AND test=? AND handled_at IS NULL AND received_at<=? AND ${TO_RAJMUDRA}`).run(now, r.lead_key, r.test, r.received_at);
  return { ok: true, id: m };
}

export function labelReply(O, id, label, user, now = O.now()) {
  const r = reply(O, id); if (!r) return GONE; const brandId = brandOfReply(O, r);
  if (!LABELS.includes(label)) return { error: 'No such label.' };
  if (['no', 'stop'].includes(label) && leaving(O, r)) return { error: 'Your answer is still leaving. Do this again in a minute, or it will be cancelled.' };
  together(O, () => {
    O.db.prepare(`UPDATE replies SET label=CASE ?1 WHEN 'done' THEN label ELSE ?1 END, label_source='person', handled_at=CASE ?1 WHEN 'interested' THEN handled_at ELSE COALESCE(handled_at,?2) END WHERE id=?3`).run(label, now, r.id);
    if (!r.test) { // a test came from the owner, so the business must not change
      const lead = findOf(O, r.lead_key), status = { interested: 'interested', no: 'lost', stop: 'lost' }[label];
      if (label === 'stop') for (const who of [{ email: r.from_email, phone: lead?.phone }, { email: lead?.email }]) if (who.email) addDnc(O, { ...who, reason: 'Asked us to stop', userId: user?.id, now });
      const b = { ...O, now: () => now }, customer = status && ofLead(b, r.lead_key); if (customer) moveStatus(b, customer, brandId, status, { user, tool: 'mailer' });
    }
    O.log({ userId: user?.id, action: 'reply marked', leadKey: r.lead_key, detail: { reply: r.id, label } });
  });
  return { ok: true };
}

// Of the real first emails, how many businesses answered. Each business counts once.
export function results(O) {
  const rows = O.db.prepare(`WITH firsts AS (SELECT DISTINCT m.lead_key k, COALESCE(json_extract(a.facts_json,'$.ending'),'other') ending FROM messages m LEFT JOIN analyses a ON a.id=m.analysis_id WHERE m.kind='first' AND m.status='sent' AND m.test=0),
      said AS (SELECT lead_key k, MAX(label NOT IN ('auto','stop')) replied, MAX(label='interested') interested, MAX(label='stop') stopped FROM replies WHERE test=0 AND email_id IS NULL GROUP BY lead_key)
    SELECT ending, COUNT(*) sent, COALESCE(SUM(replied),0) replied, COALESCE(SUM(interested),0) interested, COALESCE(SUM(stopped),0) stopped FROM firsts LEFT JOIN said USING (k) GROUP BY ending`).all();
  const all = ['three_pointers', 'offer_notes', 'question', 'other'].map(ending => ({ ending, sent: 0, replied: 0, interested: 0, stopped: 0, ...rows.find(r => r.ending === ending) }));
  return { rows: all, tests: O.db.prepare(`SELECT COUNT(*) n FROM messages WHERE kind='first' AND status='sent' AND test=1`).get().n, enough: all[0].sent >= ENOUGH, need: ENOUGH };
}
