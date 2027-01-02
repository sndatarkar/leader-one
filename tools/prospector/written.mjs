// Who wrote the words of an email, and how the work of Prospector's agent is called. ref: a piece of work, p:<person>:<email number>. draft: an email that stands there, e<its id>.
import { printOf } from '../../base/agents/checks.mjs';
import { MEETICULOUS } from '../../base/brands.mjs';
import { bySource } from '../../base/customers.mjs';
import { hideDetails } from '../../base/details.mjs';
import { contactOf } from '../../base/prospects.mjs';
import { approveEmail, mail, saveEmail } from './emails.mjs';

export const TOOL = 'prospector', NAME = '{{first_name}}';
export const workRef = (id, number) => `p:${id}:${number}`, draftRef = (id) => `e${id}`;
export function readRef(ref) { const [, id, number] = /^p:(\d{1,15}):([123])$/.exec(ref) ?? []; return id ? { id: Number(id), number: Number(number) } : null; }
// In a run only its own things. Otherwise all but those an agent holds now
export const isMine = (task, ref) => (task?.refs ? task.refs.has(ref) : !task?.taken?.has(ref));

// What an email rests on, as Claude gave it. rewrite: who wrote it again, and what stood there before
export const basis = (m) => JSON.parse(m?.claude_json || '{}');
// A print of the words that a person had in front of them. So a yes is only for those, and an old page never goes over what Claude or a colleague wrote since
export const versionOf = (m) => printOf({ subject: m.subject ?? '', body: m.body ?? '' });
const commentsOf = (b, m) => b.agents?.comments(TOOL, draftRef(m.id)) ?? [];
// A person asked for something different, or the agent wrote it again after that. Then a person is at work on it
export const isAsked = (b, m) => !!basis(m).rewrite || commentsOf(b, m).length > 0;
// The entry that Prospector made for this person, or null. What is kept about an email goes with it, so without one nothing is kept
export const customerOf = (b, prospectId) => bySource(b, TOOL, prospectId);

// ---------- what Claude may see of it ----------
const HIDDEN = /\[(email|phone|number|payment address|PAN|GSTIN)\]/, secret = (text) => HIDDEN.test(hideDetails(text));
const nameOf = (b, id) => String(contactOf(b, id)?.first_name ?? '').replace(/\s+/g, ' ').trim();
const find = (name, flags) => new RegExp(`(?<![\\p{L}\\p{M}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{M}])`, flags);
const names = (text, name) => [...String(text).matchAll(find(name, 'giu'))].some(x => x[0][0] !== x[0][0].toLowerCase() || x[0] === name); // "Grace" and "GRACE", but not "a grace period"
export const named = (b, id, text) => String(text).replaceAll(NAME, () => nameOf(b, id));
const HAND = 'Change it by hand.';
// The email with {{first_name}} where the name stands: { fields }, or { no: why the agent can't have it }
export function fieldsOf(b, m) {
  const name = nameOf(b, m.prospect_id), whole = { subject: m.subject ?? '', body: m.body ?? '' }, all = Object.values(whole).join('\n'); if (!name) return { no: 'Save their first name first. The agent never gets a name, so the app has to know what to leave out.' };
  if (secret(all)) return { no: `This email holds a phone number, an address or an account number, which the agent never gets. ${HAND}` };
  const fields = Object.fromEntries(Object.entries(whole).map(([k, v]) => [k, v.replace(find(name, 'gu'), () => NAME)]));
  return Object.entries(fields).some(([k, v]) => named(b, m.prospect_id, v) !== whole[k] || names(v, name)) ? { no: `This email holds their name in a way that the app can't leave out. ${HAND}` } : { fields };
}
// What a person asks for goes to Claude as it is, so it may not name them either
export function wrongComment(b, m) {
  const c = commentsOf(b, m)[0], name = nameOf(b, m.prospect_id); if (!['waits', 'working'].includes(c?.state)) return null;
  return secret(c.text) || (name && names(c.text, name)) ? 'Your comment holds their name, a phone number or an address, which the agent never gets. Take it back and ask without it.' : null;
}

// ---------- for the screen, and what a person does ----------
// What the page shows of the agent: who wrote it, and what a person asked to be different
export function agentPart(b, m) {
  const comments = commentsOf(b, m), waits = comments[0]?.state === 'waits', no = wrongComment(b, m) ?? fieldsOf(b, m).no ?? null;
  return { agent: m.agent, asked: { comments, why: waits ? no ?? b.agents?.waits(TOOL, draftRef(m.id)) ?? null : null, no } };
}
const BUSY = { error: 'It is being written again now. Stop that first, or wait a moment.' }, NEWER = { error: 'This email was changed meanwhile. Choose which text you want.', newer: true }, BLIND = { error: 'Load this page again. This needs the text that you see.' };
// Why this email can't be changed or sent by someone who saw the version x.version, or null. Ask it inside together(), so the lock comes first: Claude's connection is another program
export function notSeen(b, id, x) {
  const m = mail(b, id); if (!m || m.status === 'sent') return null; if (commentsOf(b, m)[0]?.state === 'working') return BUSY;
  return x.version == null ? BLIND : x.version === versionOf(m) || (x.subject === m.subject && x.body === m.body) ? null : NEWER; // the same words are no conflict
}
// Every road by which a person saves or approves an email ends here: { subject, body, version }. Each answer says the version that stands there after it
const words = (x) => [x?.subject, x?.body].every(v => typeof v === 'string');
const withVersion = (b, id, r) => { const m = mail(b, id); return m ? { ...r, version: versionOf(m) } : r; };
const keep = (b, id, x, user) => (words(x) ? notSeen(b, id, x) ?? withVersion(b, id, saveEmail(b, id, x, user)) : BLIND);
export const save = (b, id, x, user) => b.together(() => keep(b, id, x, user));
// around(work): for Undo
export const approve = (b, id, x, user, around = (work) => work()) => b.together(() => {
  const kept = keep(b, id, x, user); if (kept.error) return kept; const m = mail(b, id);
  return withVersion(b, id, around(() => { const r = approveEmail(b, id, user); return r.error ? r : decide(b, m, { result: 'approved' }, user); }));
});
// How the record of decisions calls an email. agent: who wrote it first. Empty for what a person began, or Claude wrote in its own app
function decisionOf(b, m) {
  const { original, by } = basis(m), one = ({ subject, body }) => `${subject}\n\n${body}`, real = (w) => ({ subject: named(b, m.prospect_id, w.subject), body: named(b, m.prospect_id, w.body) });
  return { tool: TOOL, draft: draftRef(m.id), ref: workRef(m.prospect_id, m.number), kind: 'prospect', brandId: MEETICULOUS, agent: by?.agent ?? null, runId: by?.run ?? null, customerId: customerOf(b, m.prospect_id), leadKey: null, test: false, before: one(original ? real(original) : m), after: one(m) };
}
export const wasOpened = (b, id, user) => { const m = mail(b, id), d = m?.status === 'draft' && decisionOf(b, m); if (d?.customerId) b.agents.opened(d, user); };
// m: the email before a person's decision. Inside undoable(). It also closes what was asked about it. One that came back after its approval was decided then, and only the first time counts
export function decide(b, m, result, user) {
  const d = decisionOf(b, m), r = b.agents.decided({ ...d, ...(!d.customerId && { agent: null }), ...result }, user); if (r.error !== 'This draft was decided already.') return r;
  for (const ref of [d.draft, d.ref]) b.agents.close({ tool: TOOL, ref }); return { ok: true };
}

// The reason of a refusal is kept with the run, where no name, website or word about a person may stand. So what it quotes is said to Claude beside it
export function quiet(r) {
  const words = [], error = String(r.error).replace(/"[\s\S]*"|(?<=^Fill in or take out )[\s\S]*(?=\.$)|(?<=The number )\S+/g, (w) => `(${words.push(w.replace(/^"|"$/g, ''))})`);
  return words.length ? { ...r, error, the_words: words } : r;
}
