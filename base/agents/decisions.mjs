// What people did with the agents' drafts: approved as they were, changed or skipped. Freedom is earned from this, so when in
// doubt a decision doesn't count, and a bad one always does.
import { ask } from '../together.mjs';
import { noteRow } from '../undo.mjs';
import { about, noPerson } from './about.mjs';

export const QUICK = 5, FEW = 0.1; const WHY = ['draft', 'customer']; // QUICK: seconds. Approved faster than that wasn't read. FEW: 1 word in 10
const listOf = (s) => String(s ?? '').normalize('NFC').split(/\s+/).filter(Boolean);
// The share of its words that a person changed, 0 to 1. A word that was added, taken out or replaced counts once. Capitals and commas count too
export function shareChanged(before, after) {
  let a = listOf(before), c = listOf(after); const of = a.length; if (!of) return c.length ? 1 : 0;
  let from = 0; while (from < a.length && from < c.length && a[from] === c[from]) from++; a = a.slice(from); c = c.slice(from);
  while (a.length && c.length && a.at(-1) === c.at(-1)) { a.pop(); c.pop(); }
  let row = new Uint32Array(c.length + 1); // the longest list of words that both have in the same order
  for (const w of a) { const next = new Uint32Array(c.length + 1); for (let j = 1; j <= c.length; j++) next[j] = w === c[j - 1] ? row[j - 1] + 1 : Math.max(row[j], next[j - 1]); row = next; }
  return Math.min(1, (Math.max(a.length, c.length) - row[c.length]) / of);
}

// d: { tool, draft, kind, brandId, agent, runId, customerId, leadKey, test }. agent: who wrote it. Without one a person did, and nothing is kept
const rowOf = (b, d) => ask(b, 'SELECT * FROM agent_decisions WHERE tool=? AND draft=?').get(d.tool, d.draft);
function begin(b, d) {
  const who = about(b, d), id = Number(ask(b, 'INSERT INTO agent_decisions (tool,draft,kind,brand_id,agent,run_id,customer_id,lead_key,test) VALUES (?,?,?,?,?,?,?,?,?)').run(d.tool, d.draft, d.kind, d.brandId, d.agent, d.runId ?? null, who.customerId, who.leadKey, d.test ? 1 : 0).lastInsertRowid);
  return ask(b, 'SELECT * FROM agent_decisions WHERE id=?').get(id);
}
// A person has it in front of them. The last opening counts
export function opened(b, d, user) {
  const no = noPerson(b, user, d.tool); if (no) return no; if (!d.agent) return { ok: true };
  return b.together(() => { const r = rowOf(b, d) ?? begin(b, d); if (!r.result) ask(b, 'UPDATE agent_decisions SET opened_at=?, opened_by=? WHERE id=?').run(b.now(), user.id, r.id); return { ok: true }; });
}
// result: 'approved', with before (the words as the agent wrote them) and after (as they were approved), or 'skipped', with reason: 'draft' or 'customer'.
// Inside the tool's undo.around its Undo takes the decision back too. { ok, result, share, seconds } or { error }
export function decided(b, { result, before, after, reason = null, ...d }, user) {
  const no = noPerson(b, user, d.tool); if (no) return no; if (!d.agent) return { ok: true };
  if (!['approved', 'skipped'].includes(result)) throw new Error('a draft is approved or skipped'); if (result === 'skipped' ? !WHY.includes(reason) : typeof before !== 'string' || typeof after !== 'string') throw new Error(result === 'skipped' ? 'say whether it was the draft or the customer' : 'say what it was before and after');
  return b.together(() => {
    const was = rowOf(b, d); if (was?.result) return { error: 'This draft was decided already.' }; if (was) noteRow(b, 'agent_decisions', was.id);
    const r = was ?? begin(b, d), now = b.now(), share = result === 'approved' ? shareChanged(before, after) : null, seconds = r.opened_by === user.id && now >= r.opened_at ? Math.floor((now - r.opened_at) / 1000) : null, is = share ? 'changed' : result;
    const commented = ask(b, 'SELECT 1 FROM agent_comments WHERE tool=? AND ref=?').get(d.tool, d.draft) ? 1 : 0;
    ask(b, 'UPDATE agent_decisions SET result=?, reason=?, share=?, seconds=?, commented=?, test=MAX(test,?), decided_at=?, decided_by=? WHERE id=?').run(is, result === 'skipped' ? reason : null, share, seconds, commented, d.test ? 1 : 0, now, user.id, r.id);
    if (!was) noteRow(b, 'agent_decisions', r.id, null); return { ok: true, result: is, share, seconds };
  });
}
// A person approved it and took it back before it left, so it waits again and the next decision counts. Inside undo.around its Undo brings the old one back
export function reopen(b, { tool, draft }) {
  const r = rowOf(b, { tool, draft }); if (!r?.result) return; noteRow(b, 'agent_decisions', r.id);
  ask(b, 'UPDATE agent_decisions SET result=NULL, reason=NULL, share=NULL, seconds=NULL, commented=0, decided_at=NULL, decided_by=NULL WHERE id=?').run(r.id);
}
// The last n that count, newest first: [{ draft, result, reason, share, seconds, commented, good, at, by, runId }]. good: approved with at most 1 word in 10 changed, and never sent back.
// Not counted: tests, skipped because of the customer, and approved without reading. One that was sent back always counts, however it ended
export const last = (b, { agent, kind, brandId }, n = 50) => ask(b, `SELECT * FROM agent_decisions WHERE agent=? AND kind=? AND brand_id=? AND test=0 AND result IS NOT NULL
    AND (commented=1 OR CASE WHEN result='skipped' THEN reason<>'customer' ELSE share>${FEW} OR COALESCE(seconds,0)>=${QUICK} END) ORDER BY decided_at DESC, id DESC LIMIT ?`).all(agent, kind, brandId, n)
  .map(r => ({ draft: r.draft, result: r.result, reason: r.reason, share: r.share, seconds: r.seconds, commented: !!r.commented, good: r.result !== 'skipped' && r.share <= FEW && !r.commented, at: r.decided_at, by: r.decided_by, runId: r.run_id }));
