// Who wrote the words of a sample, and what people decided about them. Only bookkeeping: no words are made here.
// ref: a piece of work, sample:<step>. draft: s<id of the sample>.
export const TOOL = 'maker', sampleRef = (stepId) => `sample:${stepId}`, draftOf = (s) => `s${s.id}`;
// In a run only its own things. Otherwise all but those an agent holds now
export const isMine = (task, ref) => (task?.refs ? task.refs.has(ref) : !task?.taken?.has(ref));
export const isAsked = (b, s) => b.agents.comments(TOOL, draftOf(s)).some(c => ['waits', 'working'].includes(c.state)); // a person asked for something different, and the agent has not answered yet
// The words an agent writes, each by its name. Everything else on the page comes from the customer's details
export const fieldsOf = (s) => { const w = JSON.parse(s.words_json); return { heading: w.heading?.text ?? '', line: w.line?.text ?? '', services: w.services.map(x => x.text).join('\n'), subject: s.subject, email: s.body }; };
export const same = (x, y) => Object.keys(x).every(k => x[k] === y[k]);

// written_json. first: the agent that began these words, if one did. original: the words as they were written last. before: what stood there before a comment, and whose it was. again: the checker sent it back once
const kept = (s) => JSON.parse(s.written_json ?? '{}');
const now = (s) => { const { by, kept: own, lang, heading, line, services } = JSON.parse(s.words_json); return { fields: fieldsOf(s), words: { by, kept: own, lang, heading, line, services }, agent: s.agent, run: s.agent_run, original: kept(s).original ?? null }; };
export const sentBack = (s) => !!kept(s).again, before = (s) => kept(s).before ?? null;
// was: the row until now. fields: what stands there after this
export function byClaude(was, fields, task, comment) {
  const { first, again } = kept(was), by = { agent: task?.agent ?? null, run: task?.runId ?? null };
  return { agent: by.agent, agent_run: by.run, back_why: null, version: was.version + 1, written_json: JSON.stringify({ first: comment ? first : by.agent ? by : undefined, original: fields, before: comment ? now(was) : undefined, again: again || !!was.back_why || undefined }) };
}
// A person put the earlier words back, or took that back. Each text comes with its own writer
export const earlier = (was) => { const { before: old, ...rest } = kept(was); return { agent: old.agent, agent_run: old.run, version: was.version + 1, written_json: JSON.stringify({ ...rest, original: old.original ?? undefined, before: now(was) }) }; };

// ---------- what people decide ----------
const one = (f) => Object.values(f).filter(Boolean).join('\n\n');
// agent: empty for what a person began, Claude wrote in its own app, or nobody knows about
export function decisionOf(b, s) { const { first, original } = kept(s), f = fieldsOf(s); return { tool: TOOL, draft: draftOf(s), ref: sampleRef(s.action_id), kind: 'sample', brandId: s.brand_id, customerId: s.customer_id, test: !b.email.live(s.brand_id), agent: first?.agent ?? null, runId: first?.run ?? null, before: one(original ?? f), after: one(f) }; }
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
