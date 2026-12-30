// What waits for a person today: one line for each reply, and one for all emails of a kind, so fifty drafts never bury one promise.
import { MEETICULOUS } from '../../base/brands.mjs';
import { bySource, visible } from '../../base/customers.mjs';
import { CAP, emailsWaiting, newToday } from './emails.mjs';

const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
export const countLine = (b) => { const n = newToday(b, b.now()); return n ? `${n} of ${CAP} new people today` : ''; };
export function jobs(b, user) {
  const now = b.now(), jobs = [];
  for (const r of b.db.prepare(`SELECT r.id, r.prospect_id, r.body, r.received_at, p.website FROM prospect_replies r JOIN prospects p ON p.id=r.prospect_id WHERE r.test=0 AND r.handled_at IS NULL AND r.label NOT IN ('auto','stop') ORDER BY r.received_at`).all()) {
    const id = bySource(b, 'prospector', r.prospect_id), rows = id ? visible(b, id, user) : []; if (rows.some(c => c.never_at)) continue;
    jobs.push({ id: `reply-${r.prospect_id}-${r.id}`, type: 'reply', customerId: rows[0]?.id ?? null, brandId: MEETICULOUS, title: rows[0]?.name ?? r.website, line: 'They replied', mark: 'Reply', said: String(r.body ?? '').slice(0, 2000), dueAt: r.received_at, when: 'day' });
  }
  const states = emailsWaiting(b, now), count = (state) => states.filter(s => s === state).length, drafts = count('draft'), wrong = count('unsure'), all = { type: 'email', customerId: null, brandId: MEETICULOUS, dueAt: now, when: 'day' };
  if (drafts) jobs.push({ ...all, id: 'drafts', mark: 'Read', count: drafts, title: many(drafts, 'email to read', 'emails to read'), line: 'They go out only if you approve', approve: true });
  if (wrong) jobs.push({ ...all, id: 'problems', mark: 'Check', count: wrong, title: many(wrong, 'email needs a look', 'emails need a look'), line: "It isn't sure that they arrived" });
  return jobs;
}
