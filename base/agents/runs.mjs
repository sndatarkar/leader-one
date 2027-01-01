// The runs of the agents and the work they hold. The app and the connector both use this, and they are two programs,
// so each change says in its own SQL what must still be true: a run that is over saves nothing, and is not ended again.
import { startOfIndiaDay } from '../policy.mjs';

const MINUTE = 60_000, DAY = 86400_000, LONGEST = 15 * MINUTE, KEPT = 90 * DAY;
const GOING = `EXISTS (SELECT 1 FROM agent_runs WHERE id=run_id AND state='running')`;
const ask = (b, sql, ...a) => b.db.prepare(sql).all(...a), run = (b, sql, ...a) => Number(b.db.prepare(sql).run(...a).changes), refs = (rows) => new Set(rows.map(r => r.ref));

// ON CONFLICT DO NOTHING passes over what the two indexes refuse, and nothing else: any other fault is thrown.
// So no refusal has to be caught, which inside other work would leave half a claim behind
export function claim(b, { tool, kind, lane = 'work', why, userId = null, refs }) {
  return b.together(() => {
    const now = b.now(), id = b.db.prepare('INSERT INTO agent_runs (lane,tool,kind,why,user_id,started_at) VALUES (?,?,?,?,?,?) ON CONFLICT DO NOTHING RETURNING id').get(lane, tool, kind, why ?? null, userId, now)?.id;
    if (!id) return null; // a run is going in this lane
    const mine = refs.filter(ref => run(b, 'INSERT INTO agent_work (run_id,tool,ref,at) VALUES (?,?,?,?) ON CONFLICT DO NOTHING', id, tool, ref, now));
    if (!mine.length) { run(b, 'DELETE FROM agent_runs WHERE id=?', id); return null; }
    return { id, refs: mine };
  });
}

export const isRunning = (b, runId) => ask(b, `SELECT 1 FROM agent_runs WHERE id=? AND state='running'`, runId).length > 0;
export const refsOf = (b, runId) => refs(ask(b, 'SELECT ref FROM agent_work WHERE run_id=?', runId));
export const takenRefs = (b, tool) => refs(ask(b, `SELECT ref FROM agent_work WHERE tool=? AND state='taken' AND ${GOING}`, tool));

// false: the run is over, or this was never its work, or it was saved already
export const saved = (b, runId, ref) => run(b, `UPDATE agent_work SET state='saved', at=? WHERE run_id=? AND ref=? AND state='taken' AND ${GOING}`, b.now(), runId, ref) > 0;
export function refused(b, runId, ref, why) { run(b, `UPDATE agent_work SET note=? WHERE run_id=? AND ref=? AND state='taken' AND ${GOING}`, why, runId, ref); }

// false: it was over already, such as stopped by a person. What it became then stays
export function end(b, runId, { state, error = null, said = null, turns = null, tokens = null }) {
  return b.together(() => {
    const now = b.now(); if (!run(b, `UPDATE agent_runs SET state=?, ended_at=?, error=?, said=?, turns=?, tokens=? WHERE id=? AND state='running'`, state, now, error, said, turns, tokens, runId)) return false;
    run(b, `UPDATE agent_work SET state='left', at=? WHERE run_id=? AND state='taken'`, now, runId); return true; // at: when it was left, which leftToday counts by
  });
}
// all: when the app starts, because no run outlives it
export function stopLost(b, { all = false } = {}) {
  b.together(() => { for (const { id } of ask(b, `SELECT id FROM agent_runs WHERE state='running' AND (? OR started_at<?)`, all ? 1 : 0, b.now() - LONGEST)) end(b, id, { state: 'stopped' }); });
}

// However the run ended: a thing that was left twice today waits for a person
export const leftToday = (b, tool) => refs(ask(b, `SELECT ref FROM agent_work WHERE tool=? AND state='left' AND at>=? GROUP BY ref HAVING COUNT(*)>=2`, tool, startOfIndiaDay(b.now())));
// The number of the run decides between two that ended in the same moment. Stopped runs say nothing about the agent, so they don't count and don't reset
export function counts(b, tool) {
  const { agent, all, failedInARow } = b.db.prepare(`SELECT (SELECT COUNT(*) FROM agent_runs WHERE started_at>=:day AND tool=:tool) agent, (SELECT COUNT(*) FROM agent_runs WHERE started_at>=:day) "all",
    (SELECT COUNT(*) FROM agent_runs f WHERE f.tool=:tool AND f.state='failed' AND f.ended_at>COALESCE((SELECT resumed_at FROM agents WHERE tool=:tool),0)
      AND NOT EXISTS (SELECT 1 FROM agent_runs d WHERE d.tool=:tool AND d.state='done' AND (d.ended_at,d.id)>(f.ended_at,f.id))) failedInARow`).get({ day: startOfIndiaDay(b.now()), tool });
  return { agent, all, failedInARow };
}
export function forget(b) { run(b, `DELETE FROM agent_runs WHERE started_at<? AND state<>'running'`, b.now() - KEPT); } // its work goes with it
