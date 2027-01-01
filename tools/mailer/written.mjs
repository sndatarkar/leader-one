// Who wrote the words of a draft, and how the work of Mailer's agent is called. ref: a piece of work, such as first:<find>. draft: an email of the list, such as m12.
import { bySource } from '../../base/customers.mjs';
import { RAJMUDRA } from '../../base/brands.mjs';
import { findsOf, haltedLeads, TO_RAJMUDRA } from '../../base/old-work.mjs';
import { flat } from '../../base/writing.mjs';
import { numberOf } from './followups.mjs';
import { bare, hide } from './hide.mjs';
import { sendingState } from './queue.mjs';
import { reachable } from './replies.mjs';

export const TOOL = 'mailer', DRAFTS = `kind IN ('first','followup1','followup2','followup3')`;
export const firstRef = (key) => `first:${key}`, followRef = (key, number) => `f:${key}:${number}`, replyRef = (id) => `reply:${id}`;
// { kind, key, number } or { kind, id }. A find's key may hold any sign, also a colon
export function readRef(ref) {
  const [, first] = /^first:(.+)$/s.exec(ref) ?? [], [, key, number] = /^f:(.+):([234])$/s.exec(ref) ?? [], [, id] = /^reply:(\d+)$/.exec(ref) ?? [];
  return first ? { kind: 'first', key: first } : key ? { kind: 'followup', key, number: Number(number) } : id ? { kind: 'answer', id: Number(id) } : null;
}
// In a run only its own things. Otherwise all but those an agent holds now
export const isMine = (task, ref) => (task?.refs ? task.refs.has(ref) : !task?.taken?.has(ref));

export const factsOf = (b, m) => JSON.parse((m?.analysis_id && b.db.prepare('SELECT facts_json f FROM analyses WHERE id=?').get(m.analysis_id)?.f) || '{}');
export const wordsOf = ({ subject, body }) => ({ subject: subject ?? '', body: body ?? '' });
const same = (x, y) => x.subject === y.subject && x.body === y.body;
// Kept with what a draft rests on: which agent wrote this draft first. It stays when the draft is written again, so what was sent back always counts for that agent
export const byOf = (draft, task) => (task?.agent ? { by: { draft, agent: task.agent, run: task.runId } } : {});
// Which agent wrote these words, and in which run. Kept beside them, so it is known again when a person puts them back
export const writerOf = (facts) => facts.rewrite?.agent ? { agent: facts.rewrite.agent, runId: facts.rewrite.run } : { agent: facts.by?.agent ?? null, runId: facts.by?.run ?? null };
// Does a text hold a phone number or an address, in any spelling?
export const secretIn = (...texts) => texts.some(t => hide(t ?? '') !== bare(t ?? ''));
// Are these still the words of an agent, and not of a person?
export const isAgents = (m, facts) => !!m.agent && !!facts.original && same(wordsOf(facts.original), wordsOf(m));

const kindOf = (m) => (m.kind === 'first' ? 'first' : 'followup'), one = ({ subject, body }) => `${subject}\n\n${body}`;
// How the record of decisions calls a draft. agent: empty for what a person began, Claude wrote in its own app, or nobody knows about
export function decisionOf(b, m) {
  const facts = factsOf(b, m), by = facts.by?.draft === m.id ? facts.by : null;
  return { tool: TOOL, draft: `m${m.id}`, ref: m.kind === 'first' ? firstRef(m.lead_key) : followRef(m.lead_key, numberOf(m.kind)), kind: kindOf(m), brandId: RAJMUDRA, agent: by?.agent ?? null, runId: by?.run ?? null,
    customerId: bySource(b, 'leader', m.lead_key), leadKey: m.lead_key, test: !sendingState(b).live, before: one(wordsOf(facts.original ?? m)), after: one(wordsOf(m)) };
}

// A person asked for something different, and the agent has not answered yet
export const isAsked = (b, id) => !!b.agents?.comments(TOOL, `m${id}`).some(c => ['waits', 'working'].includes(c.state));
// What the checker sent back to its writer, and no person has touched or commented on. Nor has the customer written, or said no
export function backWith(b, kind) {
  const rows = b.db.prepare(`SELECT * FROM messages m WHERE back_why IS NOT NULL AND status='draft' AND agent IS NOT NULL AND edited=0 AND touched_at IS NULL AND ${DRAFTS}
    AND NOT EXISTS (SELECT 1 FROM replies r WHERE r.lead_key=m.lead_key AND r.label IS NOT 'auto' AND r.test=0 AND ${TO_RAJMUDRA}) ORDER BY id`).all().filter(m => kindOf(m) === kind && !isAsked(b, m.id)); if (!rows.length) return [];
  const may = reachable(b, null), halted = haltedLeads(b), finds = findsOf(b, rows.map(m => m.lead_key)), open = ['new', 'drafted', ...(kind === 'followup' ? ['contacted'] : [])];
  return rows.filter(m => { const l = finds.get(m.lead_key); return l && open.includes(l.outreach_status || 'new') && !halted.has(l.key) && may(l.key, m.to_email, l); });
}

// The reason of a refusal is kept with the run, and a run knows nobody's name. So what Claude wrote itself is said to Claude beside the reason, and not in it
export function quiet(r, args) {
  const mine = flat(JSON.stringify(args ?? {}).replace(/\\n/g, ' ').replace(/\\"/g, '"')), words = [], out = (w) => { words.push(w); return `(${words.length})`; };
  const error = String(r.error).replace(/"([^"]+)"/g, (all, w) => (mine.includes(flat(w)) ? out(w) : all)).replace(/The link (\S+)/g, (_, w) => `The link ${out(w)}`);
  return words.length ? { ...r, error, the_words: words } : r;
}
