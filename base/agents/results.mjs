// What came of the work, as each tool counts it itself. Only numbers, by kind of business and area.
import { NAMED } from '../access.mjs';
import { hidePeople, tidy } from '../text.mjs';

const name = (v) => { if (v != null && typeof v !== 'string') throw new Error('a group or an area must be words'); return v == null ? null : hidePeople(tidy(v, 80)); };
function clean(r) {
  if (!r?.n || typeof r.n !== 'object') throw new Error('a row without its numbers'); const n = Object.entries(r.n);
  for (const [k, v] of n) if (!/^[a-zA-Z]{1,30}$/.test(k) || !(v === null || (Number.isSafeInteger(v) && v >= 0))) throw new Error('something that is not a number'); // null: not known, which is not 0
  return { group: name(r.group), area: name(r.area), n: Object.fromEntries(n) };
}
// b is not used yet: every function here takes it first. agents: [{ id, agent }] of the tools that are on. { rows: [{ tool, group, area, n }], failed: [{ tool, why }] }.
// A tool that fails gives no rows at all, and stands in failed, so nobody reads it as none. What only named people may see is never asked
export function results(b, agents, { from, to }) {
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) throw new Error('results() needs from and to'); const rows = [], failed = [];
  for (const { id, agent } of agents) {
    if (NAMED.has(id) || !agent?.results) continue;
    try { const r = agent.results({ from, to }); if (typeof r?.then === 'function') { r.then(null, () => {}); throw new Error('results() must finish at once'); } if (!Array.isArray(r)) throw new Error('results() must give a list'); rows.push(...r.map(x => ({ tool: id, ...clean(x) }))); }
    catch (e) { failed.push({ tool: id, why: hidePeople(String(e?.message ?? e)).slice(0, 300) }); }
  }
  return { rows, failed };
}
