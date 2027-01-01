// Who Prospector's agent would write to. Only reads.
// Not the Claude app's list: that one also offers Claude's own untouched drafts, which an agent running by itself would write again all day.
import { contactOf } from '../../base/prospects.mjs';
import { sequence, stopped } from './emails.mjs';

// Only the person's id and the email number, so nothing about them leaves. Follow-ups first, the longest due first.
export const dueToWrite = (b) => b.db.prepare(`SELECT * FROM prospects WHERE decision='fits' ORDER BY id`).all()
  .filter(p => !stopped(b, p, b.now()) && contactOf(b, p.id).first_name?.trim())
  .map(p => ({ id: p.id, ...sequence(b, p, b.now()) })).filter(s => s.state === 'write')
  .sort((x, y) => (x.due_at ?? Infinity) - (y.due_at ?? Infinity) || x.id - y.id)
  .map(s => ({ ref: `p:${s.id}:${s.number}` }));
