// The plan in force for each brand. It stands in the database, because Claude's connection is another program.
import { SEARCH_WORDS } from '../business-kinds.mjs';
import { planWrong } from '../plan.mjs';
import { ask } from '../together.mjs';
import { noteRow } from '../undo.mjs';
import { notOwner } from './about.mjs';

const GROUPS = Object.keys(SEARCH_WORDS); // a public place or an unclear kind is never in a plan
const inForce = (b, brandId) => ask(b, 'SELECT * FROM agent_plans WHERE brand_id=? AND ended_at IS NULL').get(Number(brandId) || 0);
const endRow = (b, r, why, user) => { noteRow(b, 'agent_plans', r.id); ask(b, 'UPDATE agent_plans SET ended_at=?, ended_by=?, ended_why=? WHERE id=?').run(b.now(), user.id, why, r.id); };
// { id, brandId, from, to, lowestScore, lines, calls, samples, quotes }, or null: none, not begun yet, or over
export function planNow(b, brandId) { const r = inForce(b, brandId), now = b.now(); return r && r.from_at <= now && now < r.to_at ? { id: r.id, ...JSON.parse(r.plan_json) } : null; }

// Takes the place of the one before. limits: the most in the plan's days, as planWrong reads them. { ok, id, said, undo } or { error }
export function putInForce(b, plan, user, { limits, proposalId = null } = {}) {
  const no = notOwner(b, user); if (no) return no; const wrong = planWrong(plan, { groups: GROUPS, limits }); if (wrong) return { error: wrong };
  if (!b.brands.own(plan.brandId)) return { error: "Can't find that brand." }; const now = b.now(); if (plan.to <= now) return { error: 'The days of this plan are over.' };
  const { brandId, from, to, lowestScore, lines, calls, samples, quotes } = plan, kept = { brandId, from, to, lowestScore, lines: lines.map(({ group, city, areas, searches, emails }) => ({ group, city, areas, searches, emails })), calls, samples, quotes };
  return b.undo.around(user, () => {
    const had = inForce(b, brandId); if (had && from > now && had.to_at > now) return { error: 'Another plan is still in force. End it first, or wait until its days are over.' }; // else there would be days without one
    if (had) endRow(b, had, 'A new plan', user);
    const id = Number(ask(b, 'INSERT INTO agent_plans (brand_id,plan_json,from_at,to_at,put_by,put_at,proposal_id) VALUES (?,?,?,?,?,?,?)').run(brandId, JSON.stringify(kept), from, to, user.id, now, proposalId).lastInsertRowid);
    noteRow(b, 'agent_plans', id, null); b.log({ userId: user.id, action: 'plan in force', detail: { id, brand: brandId } }); return { ok: true, id, said: 'The plan is in force' };
  });
}
export function end(b, brandId, why, user) {
  const no = notOwner(b, user); if (no) return no; const r = inForce(b, brandId); if (!r) return { error: 'There is no plan in force.' };
  return b.undo.around(user, () => { endRow(b, r, String(why ?? '').trim().slice(0, 300) || 'Ended by the owner', user); b.log({ userId: user.id, action: 'plan ended', detail: { id: r.id, brand: r.brand_id } }); return { ok: true, said: 'The plan has ended' }; });
}
