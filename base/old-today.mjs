// What the tools from before Socket want done today. It stands here and not in tools/, because a folder there may not load
// their files. Each leaves this file on the day it moves. One line for each person who waits for an answer, and one for
// all emails of a kind, so fifty drafts never bury one promise.
import { emailsWaiting } from '../prospects/emails.mjs';
import { bySource, visible } from './customers.mjs';
import { ask } from './together.mjs';

const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
// a customer this person may see and who may be contacted, or null
const who = (b, tool, ref, user) => { const id = bySource(b, tool, ref), rows = id ? visible(b, id, user) : []; return rows.length ? { id: rows[0].id, name: rows[0].name, never: rows.some(c => c.never_at) } : null; };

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

// Leader has none: new finds never fill Today. Mailer's stand in tools/mailer/today.mjs
export const OLD_TODAY = { prospector };
