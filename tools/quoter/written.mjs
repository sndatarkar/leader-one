// Who wrote the email that asks about a quote, who chose what is in one, and what people decided about it. Only bookkeeping: no words and no price are made here.
// ref: a piece of work, such as ask:<quote>:<which time we ask>. draft: m<id> for an email, q<id> for the items of a quote.
export const TOOL = 'quoter', fillRef = (stepId) => `quote:${stepId}`, askRef = (id, time) => `ask:${id}:${time}`;
// In a run only its own things. Otherwise all but those an agent holds now
export const isMine = (task, ref) => (task?.refs ? task.refs.has(ref) : !task?.taken?.has(ref));
// Which time we ask with this email
export const timeOf = (b, m) => b.db.prepare(`SELECT COUNT(*) n FROM quote_mails WHERE quote_id=? AND state='sent' AND id<?`).get(m.quote_id, m.id).n + 1;
// A person asked for something different, and the agent has not answered yet
export const isAsked = (b, m) => !!m.id && b.agents.comments(TOOL, `m${m.id}`).some(c => ['waits', 'working'].includes(c.state));

// written_json. first: the agent that began this email, if one did. original: the words as they were written last. before: what stood there before a comment, and whose it was. again: the checker sent it back once
const kept = (m) => JSON.parse(m.written_json ?? '{}'), wordsOf = ({ subject, body }) => ({ subject, body }), same = (x, y) => x.subject === y.subject && x.body === y.body;
const now = (m) => ({ ...wordsOf(m), by: m.by, agent: m.agent, run: m.agent_run, original: kept(m).original ?? null });
export const sentBack = (m) => !!kept(m).again;
// The columns after Claude wrote these words. comment: because a person asked for something different
export function byClaude(m, words, task, comment) {
  const { first, again } = kept(m), by = { agent: task?.agent ?? null, run: task?.runId ?? null };
  return { ...words, by: 'claude', agent: by.agent, agent_run: by.run, back_why: null, version: m.version + 1, written_json: JSON.stringify({ first: comment ? first : by.agent ? by : undefined, original: words, before: comment ? now(m) : undefined, again: again || !!m.back_why || undefined }) };
}
// The columns after a person put the earlier text back, or took that back. Each text comes with its own writer
export function earlier(m, words) {
  const { before, ...rest } = kept(m); if (!before || !same(before, words)) return { ...words, by: 'person', version: m.version + 1 };
  return { ...words, by: before.by, agent: before.agent, agent_run: before.run, version: m.version + 1, written_json: JSON.stringify({ ...rest, original: before.original ?? undefined, before: now(m) }) };
}

// ---------- what people decide ----------
const one = (w) => `${w.subject}\n\n${w.body}`, about = (b, q) => ({ tool: TOOL, brandId: q.brand_id, customerId: q.customer_id, test: !b.email.live(q.brand_id) });
// agent: empty for what a person began, Claude wrote in its own app, or nobody knows about
export function ofMail(b, q, m) { const { first, original } = kept(m); return { ...about(b, q), draft: `m${m.id}`, ref: askRef(q.id, timeOf(b, m)), kind: 'ask', agent: first?.agent ?? null, runId: first?.run ?? null, before: one(original ?? m), after: one(m) }; }
// The items are compared by name and number. items: as they are in the quote now
export const ofFill = (b, q, items) => ({ ...about(b, q), draft: `q${q.id}`, ref: fillRef(q.action_id), kind: 'fill', agent: q.agent, runId: q.agent_run, before: q.filled_text ?? '', after: items });
// Inside undoable(). It also closes what was asked about it. One that came back after its approval was decided then, and only the first time counts
export function decide(b, d, how, user) {
  const r = b.agents.decided({ ...d, ...how }, user); if (r.error !== 'This draft was decided already.') return r;
  for (const ref of [d.draft, d.ref]) b.agents.close({ tool: TOOL, ref }); return { ok: true };
}

// ---------- looking for work ----------
// Opening one quote takes some milliseconds, and the app stands still meanwhile. So one look opens at most LOOKS of them. When more wait, what it found is remembered for ten minutes and the next look goes on with the others,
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
