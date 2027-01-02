// What waits for a person, and Mailer's lists. A job's id: reply-9, email-12, follow-3 (3: the first email it follows, so the
// id stays when the follow-up is written), step-5, problem-m12, problem-o7.
import { RAJMUDRA } from '../../base/brands.mjs';
import { statusOf, STEPS, visible } from '../../base/customers.mjs';
import { findsOf } from '../../base/old-work.mjs';
import { startOfIndiaDay } from '../../base/policy.mjs';
import { listEmails } from './drafts.mjs';
import { followupsDue, nth, numberOf, openFollowup } from './followups.mjs';
import { draftOf, mailOf, message, notOurs, openStep, read, readReply, STATE } from './mails.mjs';
import { meaningOf } from './rules.mjs';
import { canSend, isHeld, sendingState, sentToday, todaysCap } from './queue.mjs';
import { listReplies, reachable } from './replies.mjs';

const DAY = 86_400_000, OPEN = 5, LIMIT = 100; // so many emails to approve have a line of their own
// For the briefing: how far this customer is, from 0 for somebody new. rows: their entries that this person may see
const far = (b, rows, brandId) => (rows.length ? Math.max(0, STEPS.indexOf(statusOf(b, rows.map(c => c.id), brandId))) : 0);
const ours = (kind) => kind === 'first' || kind.startsWith('followup');

// What the agent says a reply means. One that a person should read first stands first
const readsLike = (id) => { const m = meaningOf(id); return !m ? { line: 'They replied' } : m.id === 'careful' ? { line: 'Read this yourself', rank: -1, weight: 99 } : { line: `Reads like: ${m.name}` }; };

export function jobs(b, user) {
  const now = b.now(), may = reachable(b, user), { live } = sendingState(b), out = [];
  const steps = b.next.open({ tool: 'mailer', user }).filter(s => s.type === 'email'), taken = new Set();
  for (const s of steps) {
    const job = { id: `step-${s.id}`, type: 'email', customerId: s.customerId, brandId: s.brandId, title: s.name, line: s.line ?? 'Write an email', note: s.note, dueAt: s.dueAt, when: s.when, weight: s.customerId ? far(b, visible(b, s.customerId, user), s.brandId ?? RAJMUDRA) : 0 };
    const no = notOurs(b, s); if (no) { out.push({ ...job, reminder: true, why: `${no}, so this is a plain reminder.` }); continue; }
    const m = mailOf(b, s); if (m) taken.add(m.ref);
    if (!m || m.state === 'draft') out.push({ ...job, mark: m?.error ? 'Failed' : m?.ref.startsWith('m') ? '1st' : 'Write', ...(m?.error && { line: `It did not go: ${m.error}` }) }); // on its way: there is nothing to do. One that failed is a problem below
  }

  const mails = b.db.prepare(`SELECT id, lead_key, kind, to_email, subject, status, error, test FROM messages WHERE status='draft' AND kind IN ('first','followup1','followup2','followup3')
    OR (status IN ('failed','unsure') AND kind<>'whatsapp' AND (test=0 OR approved_at>?1)) OR (status='cancelled' AND kind<>'whatsapp' AND approved_at>?1) ORDER BY id`).all(now - 14 * DAY);
  const replies = b.db.prepare(`SELECT r.id, r.lead_key, r.from_email, r.body, r.received_at, r.test, r.email_id, CASE WHEN r.label='unsure' THEN s.meaning END meaning, s.action_id FROM replies r LEFT JOIN mailer_suggestions s ON s.reply_id=r.id WHERE r.handled_at IS NULL AND r.label NOT IN ('auto','stop') ORDER BY r.received_at`).all();
  const making = new Set(replies.length ? b.next.open({ tool: 'maker', user }).filter(s => s.type === 'sample').map(s => s.id) : []);
  const due = followupsDue(b, now).filter(f => !live || f.due_at < startOfIndiaDay(now) + DAY), finds = findsOf(b, [...mails, ...replies, ...due].map(x => x.lead_key));
  // the customer or the find, or null: someone who said no waits for nothing
  const who = (key, email, brandId = RAJMUDRA) => {
    const l = finds.get(key), rows = may(key, email, l);
    return rows && { customerId: rows[0]?.id ?? null, brandId, title: rows[0]?.name ?? l?.name ?? email, weight: far(b, rows, brandId) };
  };
  for (const r of replies) { const c = who(r.lead_key, r.from_email, b.email.answers(r)?.brand_id); if (c) out.push({ id: `reply-${r.id}`, type: 'reply', ...c, ...readsLike(r.meaning), mark: 'Reply', said: String(r.body ?? '').slice(0, 2000), dueAt: r.received_at, when: 'day', ...(making.has(r.action_id) && { line: 'Yes to the sample. Maker has it', folded: 'Waits for Maker', idle: true }), ...(r.test && { folded: 'Answers to your tests', idle: true }) }); }

  const first = b.db.prepare(`SELECT MAX(id) id FROM messages WHERE lead_key=? AND kind='first' AND status='sent' AND test=?`); let shown = 0;
  for (const m of mails) {
    if (taken.has(`m${m.id}`) && m.status === 'draft') continue; const c = who(m.lead_key, m.to_email); if (!c) continue; const job = { type: 'email', ...c, dueAt: now, when: 'day', order: out.length };
    if (m.status === 'draft') {
      const n = numberOf(m.kind), from = n > 1 && first.get(m.lead_key, live ? 0 : 1)?.id;
      out.push({ ...job, id: from ? `follow-${from}` : `email-${m.id}`, draft: `m${m.id}`, mark: nth(n), line: `${n > 1 ? `Email ${n} of 4` : 'First email'}. It goes out only if you approve`, ...(shown++ < OPEN ? { approve: true } : { approve: true, folded: 'More emails to approve' }) });
    } else out.push({ ...job, id: `problem-m${m.id}`, mark: m.status === 'unsure' ? 'Check' : 'Failed', line: m.status === 'unsure' ? "Was this email sent? Please check" : `${m.kind === 'reply' ? 'Your answer' : 'This email'} did not go: ${m.error ?? 'cancelled'}`, ...(m.test && live ? { folded: 'Old tests that did not go', idle: true } : m.status === 'cancelled' && { folded: 'Emails that did not go', idle: m.kind !== 'reply' }) });
  }
  for (const o of b.email.rows(['unsure', 'failed'])) {
    if (o.tool === 'maker' && !b.getSetting('toolsOff', []).includes('maker')) continue; // it asks about its own emails
    const rows = visible(b, o.customer_id, user), d = o.tool === 'mailer' && draftOf(b, o.ref); if (!rows.length || rows.some(c => c.never_at) || (o.state === 'failed' && !(d?.email_id === o.id && d.state === 'approved'))) continue; // what another tool sent and failed is that tool's
    out.push({ id: `problem-o${o.id}`, type: 'email', customerId: rows[0].id, brandId: o.brand_id, title: rows[0].name, mark: o.state === 'unsure' ? 'Check' : 'Failed', line: o.state === 'unsure' ? "Was this email sent? Please check" : `This email did not go: ${o.error}`, dueAt: now, when: 'day', order: out.length });
  }
  for (const f of due.slice(0, LIMIT)) { const c = who(f.lead_key, f.first.to_email); if (c) out.push({ id: `follow-${f.first.id}`, type: 'email', ...c, mark: nth(f.number), line: `Write email ${f.number} of 4. They have not answered`, dueAt: live ? f.due_at : now, when: 'day', order: out.length, folded: live ? 'Follow-ups to write' : 'Follow-ups to try, as a test', ...(!live && { idle: true }) }); }
  return out;
}

export function openJob(b, id, user) {
  const [, kind, ref] = String(id).match(/^(reply|email|follow|step|problem)-([mo]?\d+)$/) ?? [];
  if (kind === 'reply') return readReply(b, ref, user);
  if (kind === 'email') return read(b, `m${ref}`, user);
  if (kind === 'problem') return read(b, ref, user);
  if (kind === 'step') return openStep(b, ref, user);
  if (kind !== 'follow') return { error: "Can't find that job." };
  const m = message(b, ref), r = m ? openFollowup(b, m.lead_key, user, b.now()) : { error: 'This follow-up is no longer due.' }; return r.error ? r : read(b, `m${r.id}`, user);
}

// ---------- lists ----------
export function status(b) {
  const s = sendingState(b), now = b.now(), box = b.getSetting('inbox') ?? {};
  return { live: s.live, paused: s.paused, pausedReason: s.pausedReason ?? null, sent: sentToday(b, now), cap: todaysCap(b, now), held: s.live && isHeld(b, now), checked: box.lastOkAt ?? null, problem: box.error ?? null, ready: !!b.email.ready() };
}
export function countLine(b) {
  const s = status(b); return s.paused ? 'Sending is paused' : s.problem ? 'The mailbox has a problem. The owner can look in Settings' : s.live ? `${s.sent} of ${s.cap} sent today` : 'Test mode: emails go to the owner only';
}
const sentRows = (b, states) => b.db.prepare(`SELECT id, lead_key, kind, to_email, subject, status, test, sent_at, approved_at, due_at FROM messages WHERE kind<>'whatsapp' AND status IN (SELECT value FROM json_each(?)) ORDER BY id DESC`).all(JSON.stringify(states));
// ponytail: reads every email that left, each time. A search in the database when that gets slow
function mixed(b, user, states, outStates, max) {
  const mine = sentRows(b, states), finds = findsOf(b, mine.map(m => m.lead_key));
  return [
    ...mine.map(m => ({ ref: `m${m.id}`, name: finds.get(m.lead_key)?.name ?? null, area: finds.get(m.lead_key)?.locality ?? null, to: m.to_email, subject: m.subject, number: numberOf(m.kind), type: m.kind === 'reply' ? 'reply' : ours(m.kind) && m.kind !== 'first' ? 'followup' : 'first', state: STATE[m.status] ?? m.status, test: !!m.test, sentAt: m.sent_at, approvedAt: m.approved_at, dueAt: m.due_at })),
    ...b.email.rows(outStates, max).flatMap(o => { const c = visible(b, o.customer_id, user)[0]; return c ? [{ ref: `o${o.id}`, name: c.name, area: c.area, to: o.to_email, subject: o.subject, number: 1, type: 'mail', state: o.state, test: !!o.test, sentAt: o.sent_at, approvedAt: o.approved_at }] : []; }),
  ];
}
export function list(b, name, q, user) {
  const now = b.now(), about = status(b); q = String(q ?? '').trim();
  if (name === 'write') return { status: about, rows: listEmails(b, 'write', q, now).rows.map(l => ({ key: l.key, name: l.name, kind: l.category, area: l.locality, email: l.email, rating: l.rating, reviews: l.review_count, website: l.website || null })) };
  if (name === 'done') return { status: about, rows: listReplies(b, 'done').rows.map(r => ({ id: r.id, name: r.name, from: r.from_email, subject: r.subject, start: r.start, at: r.received_at, label: r.label, test: !!r.test })) };
  if (name === 'waiting') return { status: about, rows: mixed(b, user, ['approved', 'sending', 'unsure'], ['waiting', 'sending', 'unsure'], LIMIT).sort((x, y) => x.approvedAt - y.approvedAt).slice(0, LIMIT)
    .map(r => ({ ...r, holds: r.state !== 'waiting' ? null : (r.ref[0] === 'm' ? canSend(b, message(b, r.ref.slice(1)), { now }) : b.email.may(b.email.read(r.ref.slice(1)), now)).reason ?? null })) };
  const has = (v) => String(v ?? '').toLowerCase().includes(q.toLowerCase());
  if (name === 'sent') return { status: about, rows: mixed(b, user, ['sent'], ['sent'], 10_000).filter(r => has(r.name) || has(r.to) || has(r.area)).sort((x, y) => y.sentAt - x.sentAt).slice(0, LIMIT) };
  return { error: 'No such list.' };
}
