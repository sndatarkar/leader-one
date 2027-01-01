// "Ask for changes": what a person wants to be different in a draft, and the text before the agent wrote it again.
// One open comment for each draft, and a second one adds to it. ref: the draft, such as m12 or call:12.
import { hidePeople } from '../text.mjs';
import { ask } from '../together.mjs';
import { noteRow } from '../undo.mjs';
import { about, BLOCKED, findFree, isBlocked, long, MAY_REACH, noPerson, words } from './about.mjs';
import { printOf } from './checks.mjs';
import { isRunning } from './runs.mjs';

const MOST = 1000, GONE = { error: "Can't find that comment. Load this page again." }, WRITING = { error: 'It is being written again now. Stop that first, or wait a moment.' };
const one = (b, id) => ask(b, 'SELECT * FROM agent_comments WHERE id=?').get(Number(id) || 0), openOn = (b, tool, ref) => ask(b, 'SELECT * FROM agent_comments WHERE tool=? AND ref=? AND done_at IS NULL').get(tool, ref);
const working = (b, c) => c.run_id != null && isRunning(b, c.run_id);
const finish = (b, id, how) => { noteRow(b, 'agent_comments', id); ask(b, 'UPDATE agent_comments SET done_at=?, done_how=? WHERE id=? AND done_at IS NULL').run(b.now(), how, id); };

// { ok, id, said, undo } or { error }. also({ tool, ref }): more to do in the same step
export function add(b, { tool, ref, text, customerId, leadKey }, user, also = () => {}) {
  const no = noPerson(b, user, tool), said = words(text); if (no) return no; if (!said) return { error: 'Write what should be different.' };
  return b.undo.around(user, () => {
    const had = openOn(b, tool, ref), who = had ? { customerId: had.customer_id, leadKey: had.lead_key } : about(b, { customerId, leadKey }); if (isBlocked(b, who)) return BLOCKED; if (had && working(b, had)) return WRITING;
    const all = !had ? said : had.text.split('\n\n').includes(said) ? had.text : `${had.text}\n\n${said}`; if (long(all) > MOST) return { error: `Use at most ${MOST} letters.` }; // the same words again: a double click
    if (all !== had?.text) also({ tool, ref });
    if (had) { noteRow(b, 'agent_comments', had.id); ask(b, 'UPDATE agent_comments SET text=?, run_id=NULL WHERE id=?').run(all, had.id); return { ok: true, id: had.id, said: 'Added' }; }
    const id = Number(ask(b, 'INSERT INTO agent_comments (tool,ref,customer_id,lead_key,text,user_id,at) VALUES (?,?,?,?,?,?,?)').run(tool, ref, who.customerId, who.leadKey, all, user.id, b.now()).lastInsertRowid);
    noteRow(b, 'agent_comments', id, null); return { ok: true, id, said: 'Sent back' };
  });
}
// Also while it is being written again: what that run saves afterwards is refused
// also(comment): more to do in the same step
export function takeBack(b, id, user, also = () => {}) {
  const c = one(b, id); if (!c) return GONE; const no = noPerson(b, user, c.tool); if (no) return no; if (c.done_at) return { error: 'This comment is done already.' };
  return b.undo.around(user, () => { also(c); finish(b, c.id, 'taken back'); return { ok: true, said: 'Taken back' }; });
}
// The draft was approved or skipped. Called inside the tool's own undo.around, whose Undo then brings the comment back too
export function close(b, { tool, ref }) { const c = openOn(b, tool, ref); if (c) finish(b, c.id, 'closed'); return !!c; }

// What waits for the agent of this tool, oldest first: [{ id, ref }]
export const waiting = (b, tool) => ask(b, `SELECT c.id, c.ref, c.run_id, c.customer_id, c.lead_key FROM agent_comments c WHERE c.tool=? AND c.done_at IS NULL AND ${MAY_REACH('c')} ORDER BY c.id`).all(tool).filter(c => !working(b, c)).filter(findFree(b)).map(({ id, ref }) => ({ id, ref }));
// For a run: the comments on these drafts, now held by it: [{ id, ref, text }]. One that another run holds is left out
export function take(b, runId, refs) {
  return b.together(() => {
    if (!isRunning(b, runId)) return []; const { tool } = ask(b, 'SELECT tool FROM agent_runs WHERE id=?').get(runId), free = new Set(waiting(b, tool).map(c => c.id));
    return [...new Set(refs)].map(ref => openOn(b, tool, ref)).filter(c => c && (c.run_id === runId || free.has(c.id))).map(c => { ask(b, 'UPDATE agent_comments SET run_id=? WHERE id=?').run(runId, c.id); return { id: c.id, ref: c.ref, text: hidePeople(c.text) }; });
  });
}
// The draft was written again. before: its text until now, such as { subject, body }. after: the new one, with the same names. In one step with the save of the new text.
// false: the run is over, the comment was never its work, or a person took it back or finished the draft. Then the new text must not be saved
export function done(b, runId, ref, before, after) {
  if (!after || typeof after !== 'object') throw new Error('done() needs the new text'); if (!before || typeof before !== 'object' || !Object.values(before).some(v => typeof v === 'string' && v)) throw new Error('done() needs the text until now');
  return b.together(() => isRunning(b, runId) && ask(b, 'SELECT customer_id, lead_key FROM agent_comments WHERE run_id=? AND ref=?').all(runId, ref).every(findFree(b)) && Number(ask(b, `UPDATE agent_comments SET done_at=?1, done_how='written', before_json=?2, after_print=?5 WHERE run_id=?3 AND ref=?4 AND done_at IS NULL AND tool=(SELECT tool FROM agent_runs WHERE id=?3) AND ${MAY_REACH('agent_comments')}`).run(b.now(), JSON.stringify(before), runId, ref, printOf(after)).changes) > 0);
}

// For the screen, newest first: [{ id, text, by, at, state, before, putBack }]. state: waits, working, written, closed, taken back, restored
export const of = (b, tool, ref) => ask(b, 'SELECT c.*, u.name FROM agent_comments c LEFT JOIN users u ON u.id=c.user_id WHERE c.tool=? AND c.ref=? ORDER BY c.id DESC').all(tool, ref)
  .map(c => ({ id: c.id, text: c.text, by: c.name, at: c.at, state: c.done_how ?? (working(b, c) ? 'working' : 'waits'), before: c.before_json && JSON.parse(c.before_json), putBack: !!c.put_back_at }));
// Puts the earlier text back. now: the fields of the draft as they stand. If a person changed them since, theirs stay. write(before) saves it in the draft and may answer { error }. undo() takes that away again.
// Only from the newest rewriting, because the one before it is not what stood there last
export function putBack(b, id, user, { now, write, undo }) {
  const c = one(b, id); if (!c?.before_json) return GONE; const no = noPerson(b, user, c.tool); if (no) return no; if (c.put_back_at) return { error: 'The earlier text is back already.' };
  if (openOn(b, c.tool, c.ref)) return { error: 'There is a newer comment on it. Take that back first.' };
  if (ask(b, 'SELECT 1 FROM agent_comments WHERE tool=? AND ref=? AND id>? AND before_json IS NOT NULL').get(c.tool, c.ref, c.id)) return { error: 'It was written again since. Only the last text can be put back.' };
  if (!now || printOf(now) !== c.after_print) return { error: 'Somebody changed this text after the agent wrote it, so the earlier one can\'t be put back.' };
  return b.undo.around(user, () => { noteRow(b, 'agent_comments', c.id); ask(b, 'UPDATE agent_comments SET put_back_at=? WHERE id=?').run(b.now(), c.id); const r = write(JSON.parse(c.before_json)); return r?.error || typeof r?.then === 'function' ? r : { ok: true, said: 'The earlier text is back' }; }, undo);
}
