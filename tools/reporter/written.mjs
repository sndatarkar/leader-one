// Who wrote the words that are offered for a report, and what people decided about them. Only bookkeeping: no words and no numbers are made here.
// ref: a piece of work, report:<step>. draft: r<id of the report>. Its words are only an offer beside the person's own, in claude_json: { did, next, notes }.
export const TOOL = 'reporter', reportRef = (stepId) => `report:${stepId}`, draftOf = (s) => `r${s.id}`;
// In a run only its own things. Otherwise all but those an agent holds now
export const isMine = (task, ref) => (task?.refs ? task.refs.has(ref) : !task?.taken?.has(ref));
export const isAsked = (b, s) => b.agents.comments(TOOL, draftOf(s)).some(c => ['waits', 'working'].includes(c.state)); // a person asked for something different, and the agent has not answered yet
export const offerOf = (s) => (s.claude_json ? JSON.parse(s.claude_json) : null), fieldsOf = ({ did, next }) => ({ did, next }), same = (x, y) => x.did === y.did && x.next === y.next;
// The offer that still waits beside the person's words, or null: they took it, or there is none
export const waiting = (s) => { const o = offerOf(s); return o && !same(o, s) ? o : null; };

// written_json. first: the agent that began these words, if one did. original: the words as they were written last. before: the offer from before a comment, and whose it was. again: the checker sent it back once. taken: a person uses them
const kept = (s) => JSON.parse(s.written_json ?? '{}'), now = (s) => ({ offer: offerOf(s), agent: s.agent, run: s.agent_run, original: kept(s).original ?? null });
export const sentBack = (s) => !!kept(s).again, isTaken = (s) => !!kept(s).taken, before = (s) => kept(s).before ?? null, taken = (s) => JSON.stringify({ ...kept(s), taken: true });
// was: the row until now. offer: { did, next, notes }
export function byClaude(was, offer, task, comment) {
  const { first, again } = kept(was), by = { agent: task?.agent ?? null, run: task?.runId ?? null };
  return { claude_json: JSON.stringify(offer), agent: by.agent, agent_run: by.run, back_why: null, version: was.version + 1, written_json: JSON.stringify({ first: comment ? first : by.agent ? by : undefined, original: fieldsOf(offer), before: comment ? now(was) : undefined, again: again || !!was.back_why || undefined }) };
}
// A person put the earlier offer back, or took that back. Each comes with its own writer
export const earlier = (was) => { const { before: old, ...rest } = kept(was); return { claude_json: JSON.stringify(old.offer), agent: old.agent, agent_run: old.run, version: was.version + 1, written_json: JSON.stringify({ ...rest, original: old.original ?? undefined, before: now(was) }) }; };

// ---------- what people decide ----------
const one = (f) => [f.did, f.next].filter(Boolean).join('\n\n');
// What was offered beside what stands in the report. agent: empty when Claude wrote it in its own app, or nobody knows
export function decisionOf(b, s) { const { first, original } = kept(s); return { tool: TOOL, draft: draftOf(s), ref: reportRef(s.action_id), kind: 'words', brandId: s.brand_id, customerId: s.customer_id, test: !b.email.live(s.brand_id), agent: first?.agent ?? null, runId: first?.run ?? null, before: one(original ?? s), after: one(s) }; }
// Inside undoable(). It also closes what was asked about it. One that came back after its approval was decided then, and only the first time counts
export function decide(b, d, how, user) {
  const r = b.agents.decided({ ...d, ...how }, user); if (r.error !== 'This draft was decided already.') return r;
  for (const ref of [d.draft, d.ref]) b.agents.close({ tool: TOOL, ref }); return { ok: true };
}

// ---------- looking for work ----------
// Opening one customer takes a millisecond or two, and the app stands still meanwhile. So one look opens at most LOOKS of them. When more wait, what it found is remembered for ten minutes and the next look goes on with the others,
// until MOST are found: more than an agent can take and give up in a day. What was saved meanwhile is never answered from memory: mark() gives what is written about one now, in a few letters, and another mark is a new look. The list and the save in a run look at everything anew too, so what is remembered here never lets something through
const LOOKS = 20, MOST = 80, KEPT = 600_000;
export function finder(b) {
  let known = new Map(); return (list, look, mark) => {
    const at = b.now(), many = list.length > LOOKS, next = new Map(), found = []; let looks = 0;
    for (const s of list) {
      if (found.length === MOST) break; const is = JSON.stringify([s.line, s.note, mark(s)]); let k = many ? known.get(s.id) : null; if (!(k?.at <= at && at - k.at < KEPT && k.is === is)) k = looks++ < LOOKS ? { at, is, ref: look(s) } : null; if (!k) continue; next.set(s.id, k); if (k.ref) found.push(k.ref);
    }
    known = next; return found;
  };
}
