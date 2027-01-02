// The plan in force for each brand. It stands in the database, because Claude's connection is another program.
import { SEARCH_WORDS } from '../business-kinds.mjs';
import { boxOf, boxOfBrand } from '../email/boxes.mjs';
import { CAP, todaysCap } from '../email/limits.mjs';
import { planWrong } from '../plan.mjs';
import { DEFAULT_HOURS } from '../policy.mjs';
import { ask } from '../together.mjs';
import { noteRow } from '../undo.mjs';
import { notOwner } from './about.mjs';
import { dayOf } from './rules.mjs';

const GROUPS = Object.keys(SEARCH_WORDS); // a public place or an unclear kind is never in a plan
const stale = (now, later) => ({ error: later ? 'A plan that begins later stands already. Take that one back first, or wait until it begins.' : now ? 'Another plan is in force now than the one this was made for. Look at that one first.' : 'The plan this was made for is no longer in force.' });
const inForce = (b, brandId) => ask(b, 'SELECT * FROM agent_plans WHERE brand_id=? AND ended_at IS NULL').get(Number(brandId) || 0);
const endRow = (b, r, why, user) => { noteRow(b, 'agent_plans', r.id); ask(b, 'UPDATE agent_plans SET ended_at=?, ended_by=?, ended_why=? WHERE id=?').run(b.now(), user.id, why, r.id); };
// { id, brandId, from, to, lowestScore, lines, calls, samples, quotes }, or null: none, not begun yet, over, or the Manager is off. Its data stays, so it is back with the Manager
export function planNow(b, brandId) { if (managerOff(b)) return null; const r = inForce(b, brandId), now = b.now(); return r && r.from_at <= now && now < r.to_at ? { id: r.id, ...JSON.parse(r.plan_json) } : null; }

export const managerOff = (b) => b.getSetting('toolsOff', []).includes('manager');
// The days of the week on which people call
export const callDays = (b) => b.getSetting('caller', {}).hours?.days ?? CALLS.days;

// The most that the limits of today allow in these days: searches for the plan, emails of the brand's mailbox, and calls of everyone who may call.
// ponytail: as if the mailbox didn't grow meanwhile, and follow-ups need some of these emails too. Samples and quotes have no limit
const DAY = 86400_000, SEARCHES_A_DAY = 2, CALLS = { most: 40, days: [1, 2, 3, 4, 5, 6] }; // Leader and Caller hold themselves to the same numbers
export function limitsOf(b, { brandId, from, to }) {
  if (![from, to].every(Number.isFinite) || to <= from) return {}; // planWrong says what is wrong with them
  const days = []; for (let t = from; t < to && days.length < 8; t += DAY) days.push(dayOf(t)); const on = (list) => days.filter(d => list.includes(d)).length;
  const name = boxOfBrand(b, brandId), box = boxOf(b, name), caller = b.getSetting('caller', {}), people = ask(b, 'SELECT COUNT(*) n FROM users WHERE active=1').get().n;
  return { searches: days.length * SEARCHES_A_DAY, emails: on(box.getSetting('hours', DEFAULT_HOURS).days) * (name === 'prospector' ? CAP : todaysCap(box, b.now())), calls: on(callDays(b)) * (caller.most ?? CALLS.most) * people };
}

// plan.planId: the plan it was made for, or null for none. Refused when it is another one now, also one that hasn't begun yet. Without it that isn't asked
// Takes the place of the one before. limits: the most in the plan's days, as planWrong reads them. Without them, those of limitsOf. { ok, id, said, undo } or { error }
export function putInForce(b, plan, user, { limits = limitsOf(b, plan ?? {}), proposalId = null } = {}) {
  const no = notOwner(b, user); if (no) return no; const row = plan?.planId === undefined ? null : inForce(b, plan.brandId), was = row && b.now() < row.to_at ? row : null; if (plan?.planId !== undefined && plan.planId !== (was?.id ?? null)) return stale(was, was?.from_at > b.now()); const wrong = planWrong(plan, { groups: GROUPS, limits }); if (wrong) return { error: wrong };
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
