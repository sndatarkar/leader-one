// The permissions to send without a person: reading and ending. Nothing here gives one: that comes with its own step.
import { ask } from '../together.mjs';
import { notOwner } from './about.mjs';

const show = (r) => ({ id: r.id, tool: r.tool, agent: r.agent, kind: r.kind, brandId: r.brand_id, givenBy: r.given_by, from: r.from_at });
export const open = (b) => ask(b, 'SELECT * FROM agent_grants WHERE ended_at IS NULL ORDER BY id').all().map(show);
// The one in force, or null. One that begins later than now is from before the clock was put back
export function now(b, { agent, kind, brandId }) { const r = ask(b, 'SELECT * FROM agent_grants WHERE agent=? AND kind=? AND brand_id=? AND ended_at IS NULL AND from_at<=?').get(agent, kind, brandId, b.now()); return r ? show(r) : null; }
// user: the owner, or null when code takes it away. Always with a reason. There is no Undo: a permission that has ended is given anew
export function end(b, id, why, user) {
  const no = user === null ? null : notOwner(b, user), reason = String(why ?? '').trim().slice(0, 300); if (no) return no; if (!reason) throw new Error('a permission ends with a reason');
  return b.together(() => {
    if (!Number(ask(b, 'UPDATE agent_grants SET ended_at=?, ended_by=?, why=? WHERE id=? AND ended_at IS NULL').run(b.now(), user?.id ?? null, reason, Number(id) || 0).changes)) return { error: 'This permission has ended already.' };
    b.log({ userId: user?.id ?? null, action: 'permission ended', detail: { id: Number(id), why: reason } }); return { ok: true, said: 'The permission has ended' };
  });
}
