// An agent that doesn't know something asks a person. The thing waits until then. If it asks about the same thing again, a person does it.
import { hidePeople, tidy } from '../text.mjs';
import { ask as sql } from '../together.mjs';
import { closedTo } from '../access.mjs';
import { noteRow } from '../undo.mjs';
import { about, BLOCKED, findFree, isBlocked, long, MAY_REACH, noPerson, words } from './about.mjs';
import { isRunning } from './runs.mjs';

const MOST = 1000, AWAY = 'put away', WAITS = 'q.closed_at IS NULL AND q.answered_at IS NULL';
// Only about a thing that this run holds. { ok, person, said } or { error }. person: it is theirs now, and the agent is done with it
export function ask(b, runId, { ref, question, customerId, leadKey }) {
  const text = hidePeople(tidy(typeof question === 'string' ? question : '', 300)); if (!text) return { error: 'Write your question.' };
  return b.together(() => {
    const held = isRunning(b, runId) && sql(b, `SELECT tool FROM agent_work WHERE run_id=? AND ref=? AND state='taken'`).get(runId, ref); if (!held) return { error: 'This is not your work, or it is done already.' };
    const before = sql(b, 'SELECT answered_at FROM agent_questions WHERE tool=? AND ref=? AND closed_at IS NULL').all(held.tool, ref), who = about(b, { customerId, leadKey }); if (isBlocked(b, who)) return BLOCKED; if (before.some(q => !q.answered_at)) return { error: 'A person was asked about this already.' };
    sql(b, 'INSERT INTO agent_questions (tool,ref,customer_id,lead_key,question,run_id,at,for_person) VALUES (?,?,?,?,?,?,?,?)').run(held.tool, ref, who.customerId, who.leadKey, text, runId, b.now(), before.length ? 1 : 0);
    return { ok: true, person: before.length > 0, said: before.length ? 'A person does this one. Go on with the next.' : 'A person was asked. Go on with the next.' };
  });
}
// An empty answer is none. { ok, said, undo } or { error }
export function answer(b, id, text, user) {
  const q = sql(b, 'SELECT * FROM agent_questions WHERE id=?').get(Number(id) || 0), said = words(text); if (!q) return { error: "Can't find that question." }; const no = noPerson(b, user, q.tool); if (no) return no;
  if (q.answered_at || q.closed_at) return { error: 'This was answered already.' }; if (q.for_person) return { error: 'The agent asked twice about this, so a person does it.' }; if (!said) return { error: 'Write your answer.' }; if (long(said) > MOST) return { error: `Use at most ${MOST} letters.` };
  return b.undo.around(user, () => { noteRow(b, 'agent_questions', q.id); sql(b, 'UPDATE agent_questions SET answer=?, answered_by=?, answered_at=? WHERE id=?').run(said, user.id, b.now(), q.id); return { ok: true, said: 'Answered' }; });
}
// For the briefing, oldest first, without the tools this person may not open: [{ id, tool, ref, question, forPerson, at, customerId, leadKey }]
export const waiting = (b, user) => { const closed = closedTo(b.db, user); return sql(b, `SELECT q.* FROM agent_questions q WHERE ${WAITS} AND ${MAY_REACH('q')} ORDER BY q.id`).all().filter(findFree(b)).filter(q => !closed.includes(q.tool)).map(q => ({ id: q.id, tool: q.tool, ref: q.ref, question: q.question, forPerson: !!q.for_person, at: q.at, customerId: q.customer_id, leadKey: q.lead_key })); };
// The agent asked twice, so a person does it, and this one has seen that. The agent goes on leaving the thing alone. { ok, said, undo } or { error }
export function putAway(b, id, user) {
  const q = sql(b, 'SELECT * FROM agent_questions WHERE id=?').get(Number(id) || 0); if (!q) return { error: "Can't find that question." }; const no = noPerson(b, user, q.tool); if (no) return no;
  if (q.closed_at) return { error: 'This was put away already.' }; if (!q.for_person) return { error: 'The agent waits for an answer to this.' };
  return b.undo.around(user, () => { noteRow(b, 'agent_questions', q.id); sql(b, 'UPDATE agent_questions SET closed_at=?, closed_why=? WHERE id=?').run(b.now(), AWAY, q.id); return { ok: true, said: 'Put away' }; });
}
// The things of a tool that its agent leaves alone: a question is open, or a person does them
export const refsWaiting = (b, tool) => new Set(sql(b, `SELECT q.ref FROM agent_questions q WHERE q.tool=? AND (${WAITS} OR q.closed_why='${AWAY}')`).all(tool).map(q => q.ref));
// For the run that takes it up again: { question, a_person_says }, or null
export function answerFor(b, tool, ref) { const q = sql(b, 'SELECT question, answer FROM agent_questions WHERE tool=? AND ref=? AND closed_at IS NULL AND answered_at IS NOT NULL ORDER BY id DESC LIMIT 1').get(tool, ref); return q ? { question: q.question, a_person_says: hidePeople(q.answer) } : null; }
// The thing is done, by the agent or by a person, so the next question about it is a first one again. Inside a tool's undo.around its Undo opens them again
export function close(b, { tool, ref }, why = 'done') { const list = sql(b, `SELECT id FROM agent_questions WHERE tool=? AND ref=? AND (closed_at IS NULL OR closed_why='${AWAY}')`).all(tool, ref); for (const { id } of list) { noteRow(b, 'agent_questions', id); sql(b, 'UPDATE agent_questions SET closed_at=?, closed_why=? WHERE id=?').run(b.now(), why, id); } return list.length > 0; }
