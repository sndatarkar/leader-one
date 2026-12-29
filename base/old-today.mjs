// What the tools from before Socket want done today. It stands here and not in tools/, because a folder there may not load
// their files. Each leaves this file on the day it moves. One line for each person who waits for an answer, and one for
// all emails or posts of a kind, so fifty drafts never bury one promise.
import { followupsDue } from '../outreach/followups.mjs';
import { startOfIndiaDay } from '../outreach/policy.mjs';
import { sendingState } from '../outreach/queue.mjs';
import { waiting as postsWaiting } from '../poster/posts.mjs';
import { emailsWaiting } from '../prospects/emails.mjs';
import { dncCheck } from './dnc.mjs';
import { bySource, visible } from './customers.mjs';
import { haltedLeads } from './old-work.mjs';
import { ask } from './together.mjs';

const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
// a customer this person may see and who may be contacted, or null
const who = (b, tool, ref, user) => { const id = bySource(b, tool, ref), rows = id ? visible(b, id, user) : []; return rows.length ? { id: rows[0].id, name: rows[0].name, never: rows.some(c => c.never_at) } : null; };

function mailer(b, user) {
  const now = b.now(), halted = haltedLeads(b), isDnc = dncCheck(b), jobs = [];
  for (const r of ask(b, `SELECT r.id, r.lead_key, r.from_email, r.body, r.received_at, l.name FROM replies r LEFT JOIN gmaps_leads l ON l.key=r.lead_key WHERE r.test=0 AND r.handled_at IS NULL AND r.label NOT IN ('auto','stop') ORDER BY r.received_at`).all()) {
    const c = who(b, 'leader', r.lead_key, user); if (c?.never) continue;
    jobs.push({ id: `reply-${r.id}`, type: 'reply', customerId: c?.id ?? null, brandId: 1, title: c?.name ?? r.name ?? r.from_email, line: 'They replied', said: String(r.body ?? '').slice(0, 2000), dueAt: r.received_at, when: 'day', href: '/old#replies' });
  }
  const count = (where) => ask(b, `SELECT m.lead_key, m.to_email email, l.phone, l.website domain FROM messages m LEFT JOIN gmaps_leads l ON l.key=m.lead_key WHERE ${where}`).all().filter(m => halted.get(m.lead_key) !== 'never' && !isDnc(m)).length; // emails to someone who said no don't wait for anything
  const drafts = count(`m.status='draft' AND m.kind IN ('first','followup1','followup2','followup3')`), wrong = count(`m.status IN ('failed','unsure') AND m.test=0 AND m.kind<>'whatsapp'`);
  if (drafts) jobs.push({ id: 'drafts', type: 'email', brandId: 1, title: many(drafts, 'email to read', 'emails to read'), line: 'They go out only if you approve', dueAt: now, when: 'day', approve: true, href: '/old#emails' });
  if (wrong) jobs.push({ id: 'problems', type: 'email', brandId: 1, title: many(wrong, 'email needs a look', 'emails need a look'), line: "It isn't sure that they arrived", dueAt: now, when: 'day', href: '/old#emails' });
  const due = sendingState(b).live ? followupsDue(b, now).filter(f => f.due_at < startOfIndiaDay(now) + 86_400_000).length : 0; // in test mode all of them are shown there, due or not
  if (due) jobs.push({ id: 'followups', type: 'email', brandId: 1, title: many(due, 'follow-up to write', 'follow-ups to write'), line: 'They had an email and did not answer', dueAt: now, when: 'day', href: '/old#emails' });
  return jobs;
}

function poster(b, user) {
  if (user.role !== 'owner') return []; // only the owner approves posts
  const { check, wrong } = postsWaiting(b, b.now()), now = b.now(), jobs = [];
  if (check) jobs.push({ id: 'posts', type: 'post', title: many(check, 'post to read', 'posts to read'), line: 'They go out only if you approve', dueAt: now, when: 'day', approve: true, href: '/old#poster' });
  if (wrong) jobs.push({ id: 'problems', type: 'post', title: many(wrong, 'post needs a look', 'posts need a look'), line: "It didn't go out as planned", dueAt: now, when: 'day', href: '/old#poster' });
  return jobs;
}

function prospector(b, user) {
  const now = b.now(), jobs = [];
  for (const r of ask(b, `SELECT r.id, r.prospect_id, r.body, r.received_at, p.website FROM prospect_replies r JOIN prospects p ON p.id=r.prospect_id WHERE r.test=0 AND r.handled_at IS NULL AND r.label NOT IN ('auto','stop') ORDER BY r.received_at`).all()) {
    const c = who(b, 'prospector', r.prospect_id, user); if (c?.never) continue;
    jobs.push({ id: `reply-${r.id}`, type: 'reply', customerId: c?.id ?? null, brandId: 2, title: c?.name ?? r.website, line: 'They replied', said: String(r.body ?? '').slice(0, 2000), dueAt: r.received_at, when: 'day', href: '/old#prospects-emails' });
  }
  const states = emailsWaiting(b, now), count = (state) => states.filter(s => s === state).length, drafts = count('draft'), wrong = count('unsure');
  if (drafts) jobs.push({ id: 'drafts', type: 'email', brandId: 2, title: many(drafts, 'email to read', 'emails to read'), line: 'They go out only if you approve', dueAt: now, when: 'day', approve: true, href: '/old#prospects-emails' });
  if (wrong) jobs.push({ id: 'problems', type: 'email', brandId: 2, title: many(wrong, 'email needs a look', 'emails need a look'), line: "It isn't sure that they arrived", dueAt: now, when: 'day', href: '/old#prospects-emails' });
  return jobs;
}

// Leader has none: new finds never fill Today
export const OLD_TODAY = { mailer, poster, prospector };
