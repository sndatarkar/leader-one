// The runs of the agents and the work they hold. The app and the connector both use this, and they are two programs,
// so each change says in its own SQL what must still be true: a run that is over saves nothing, and is not ended again.
import { startOfIndiaDay } from '../policy.mjs';

const MINUTE = 60_000, DAY = 86400_000, LONGEST = 15 * MINUTE, KEPT = 90 * DAY;
export const OFFLINE = 'No connection'; // the error of a run that couldn't reach Claude. Such a run counts for nothing
// Too old counts as over, before anyone wrote that down: when the PC wakes up, the connector may be quicker than the app
const YOUNG = `state='running' AND started_at>=?`, GOING = `EXISTS (SELECT 1 FROM agent_runs WHERE id=run_id AND ${YOUNG})`, oldest = (b) => b.now() - LONGEST;
const list = JSON.stringify, all = (b, sql, ...a) => b.db.prepare(sql).all(...a), run = (b, sql, ...a) => Number(b.db.prepare(sql).run(...a).changes), setOf = (rows) => new Set(rows.map(r => r.ref));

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

export const isRunning = (b, runId) => all(b, `SELECT 1 FROM agent_runs WHERE id=? AND ${YOUNG}`, runId, oldest(b)).length > 0;
export const refsOf = (b, runId) => setOf(all(b, 'SELECT ref FROM agent_work WHERE run_id=?', runId));
export const takenRefs = (b, tool) => setOf(all(b, `SELECT ref FROM agent_work WHERE tool=? AND state='taken' AND ${GOING}`, tool, oldest(b)));

// false: the run is over, or this was never its work, or it was saved already
export const saved = (b, runId, ref) => run(b, `UPDATE agent_work SET state='saved', at=? WHERE run_id=? AND ref=? AND state='taken' AND ${GOING}`, b.now(), runId, ref, oldest(b)) > 0;
export function refused(b, runId, ref, why) { run(b, `UPDATE agent_work SET note=? WHERE run_id=? AND ref=? AND state='taken' AND ${GOING}`, why, runId, ref, oldest(b)); }

// false: it was over already, such as stopped by a person. What it became then stays.
// back: the run failed, or a person or the closing app ended it. That says nothing about the work, so it doesn't count as left
export function end(b, runId, { state, error = null, said = null, turns = null, tokens = null, back = false }) {
  return b.together(() => {
    const now = b.now();
    if (!run(b, `UPDATE agent_runs SET state=?, ended_at=?, error=?, said=?, turns=?, tokens=? WHERE id=? AND state='running'`, state, now, error, said, turns, tokens, runId)) return false;
    run(b, `UPDATE agent_work SET state=?, at=? WHERE run_id=? AND state='taken'`, back ? 'back' : 'left', now, runId); return true; // at: when it was left, which leftToday counts by
  });
}
// all: when the app starts, because no run outlives it
export function stopLost(b, { all: every = false } = {}) {
  b.together(() => { for (const { id } of all(b, `SELECT id FROM agent_runs WHERE state='running' AND (? OR started_at<?)`, every ? 1 : 0, oldest(b))) end(b, id, { state: 'stopped' }); });
}

const today = (b) => { const day = startOfIndiaDay(b.now()); return [day, day + DAY]; }; // with an end, for when the clock was put back
// What isn't taken again today. Left twice, by runs that were done, took too long or were lost: it waits for a person.
// Saved twice: something makes it wait again after each good save, such as a reply dated later than this PC's clock, and it would use up all runs
export const leftToday = (b, tool) => setOf(all(b, `SELECT ref FROM agent_work WHERE tool=? AND state IN ('left','saved') AND at>=? AND at<? GROUP BY ref, state HAVING COUNT(*)>=2`, tool, ...today(b)));
// The number of the run decides between two that ended in the same moment. Stopped runs say nothing about the agent, so they don't count and don't reset.
// What is later than now is from before the clock was put back. It would hide failures until then, so it doesn't count
// only, except: count just these kinds of the tool, or all but these. Checks, comments and talk have numbers of their own
export function counts(b, tool, { only = null, except = [] } = {}) {
  const REAL = `NOT (state='stopped' AND COALESCE(error,'')='${OFFLINE}')`, now = b.now(), [day, next] = today(b), good = b.db.prepare(`SELECT ended_at at, id FROM agent_runs WHERE tool=? AND state='done' AND ended_at<=? ORDER BY ended_at DESC, id DESC LIMIT 1`).get(tool, now) ?? { at: 0, id: 0 };
  return { ...b.db.prepare(`SELECT (SELECT COUNT(*) FROM agent_runs WHERE started_at>=:day AND started_at<:next AND tool=:tool AND (:only IS NULL OR kind IN (SELECT value FROM json_each(:only))) AND kind NOT IN (SELECT value FROM json_each(:except)) AND ${REAL}) agent, (SELECT COUNT(*) FROM agent_runs WHERE started_at>=:day AND started_at<:next AND lane='work' AND ${REAL}) "all",
    (SELECT COUNT(*) FROM agent_runs WHERE tool=:tool AND state='failed' AND ended_at<=:now AND ended_at>COALESCE((SELECT resumed_at FROM agents WHERE tool=:tool AND resumed_at<=:now),0) AND (ended_at,id)>(:at,:id)) failedInARow`).get({ day, next, now, tool, only: only && list(only), except: list(except), ...good }) };
}
// What an agent used from a moment on, and before another: { kinds: { its kind: runs }, runs, tokens }. A run without a connection used nothing
export function usedBetween(b, tool, from, to) {
  const rows = all(b, `SELECT kind, COUNT(*) n, SUM(COALESCE(tokens,0)) tokens FROM agent_runs WHERE tool=? AND started_at>=? AND started_at<? AND NOT (state='stopped' AND COALESCE(error,'')=?) GROUP BY kind`, tool, from, to, OFFLINE), sum = (key) => rows.reduce((n, r) => n + r[key], 0);
  return { kinds: Object.fromEntries(rows.map(r => [r.kind, r.n])), runs: sum('n'), tokens: sum('tokens') };
}
// The drafts of today: what these kinds of work saved, and what they hold now
export const draftsToday = (b, tool, kinds) => b.db.prepare(`SELECT COUNT(DISTINCT w.ref) n FROM agent_work w JOIN agent_runs r ON r.id=w.run_id WHERE w.tool=? AND r.kind IN (SELECT value FROM json_each(?)) AND w.state IN ('saved','taken') AND w.at>=? AND w.at<?`).get(tool, list(kinds), ...today(b)).n;
// A person was asked about it, so the run is done with it. It doesn't count as left
export const handed = (b, runId, ref, why) => run(b, `UPDATE agent_work SET state='back', note=?, at=? WHERE run_id=? AND ref=? AND state='taken' AND ${GOING}`, why, b.now(), runId, ref, oldest(b)) > 0;
// What a run holds or held, in order. So "the second one" is the same for Claude's list and for its save
export const inOrder = (b, runId) => all(b, 'SELECT ref FROM agent_work WHERE run_id=? ORDER BY rowid', runId).map(r => r.ref);
export function forget(b) { run(b, `DELETE FROM agent_runs WHERE started_at<? AND state<>'running'`, b.now() - KEPT); } // its work goes with it
