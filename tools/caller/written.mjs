// Who wrote the lines of a call, and what came of them. Only bookkeeping: no words are made here. ref and draft are the same here: call:<step>. n: a row of call_notes.
export const TOOL = 'caller', refOf = ({ id }) => `call:${id}`, FIELDS = ['say_mr', 'say_hi', 'say_en', 'whatsapp'];
export const fieldsOf = (n) => Object.fromEntries(FIELDS.map(k => [k, n[k]]));
// written_json. first: the agent that wrote these lines, if one did. original: the lines as they were written last. before: what stood there before a comment, and whose it was
const kept = (n) => JSON.parse(n?.written_json ?? '{}'), now = (n) => ({ fields: fieldsOf(n), agent: n.agent, run: n.agent_run, original: kept(n).original ?? null });
const row = (n, fields, { agent, run }, written) => ({ ...fields, agent: agent ?? null, agent_run: run ?? null, version: (n?.version ?? 0) + 1, written_json: JSON.stringify(written) });
// The columns after Claude wrote these lines. comment: because a person asked for something different
export function byClaude(n, fields, task, comment = false) { const by = { agent: task?.agent, run: task?.runId }; return row(n, fields, by, { first: comment ? kept(n).first : by.agent ? by : undefined, original: fields, before: comment ? now(n) : undefined }); }
// After a person put the earlier lines back, or took that back: each comes with its own writer. Null when they are not there any more
export function earlier(n, fields) { const { before: old, ...rest } = kept(n); return old && FIELDS.every(k => old.fields[k] === fields[k]) ? row(n, old.fields, old, { ...rest, original: old.original ?? undefined, before: now(n) }) : null; }

const one = (f) => FIELDS.map(k => f[k]).join('\n\n');
// How the record of decisions calls the lines of this step. agent: empty when Claude wrote them in its own app, or nobody knows
export function decisionOf(step, n) { const { first, original } = kept(n); return { tool: TOOL, draft: refOf(step), ref: refOf(step), kind: 'call', brandId: step.brandId, customerId: step.customerId, agent: first?.agent ?? null, runId: first?.run ?? null, before: one(original ?? n), after: one(n) }; }
