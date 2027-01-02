// Who wrote the words of an email, and how the work of Prospector's agent is called. ref: a piece of work, p:<person>:<email number>. draft: an email that stands there, e<its id>.
import { hideAll } from '../../base/agents/actions.mjs';
import { printOf } from '../../base/agents/checks.mjs';
import { MEETICULOUS } from '../../base/brands.mjs';
import { bySource } from '../../base/customers.mjs';
import { hideDetails } from '../../base/details.mjs';
import { contactOf } from '../../base/prospects.mjs';
import { one } from '../../base/prospector-tables.mjs';
import { approveEmail, draftEmail, mail, saveEmail, sequence } from './emails.mjs';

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
const tidy = (v) => String(v ?? '').replace(/\s+/g, ' ').trim(), nameOf = (b, id) => tidy(contactOf(b, id)?.first_name);
export const named = (b, id, text) => String(text).replaceAll(NAME, () => nameOf(b, id));
// The limit of all this: surnames that nobody saved, a name in another script or spelling, and the website's own address can still say who somebody is
const INVISIBLE = '[\\u00ad\\u200b-\\u200f\\u2060-\\u2064\\ufeff]', bare = (v) => tidy(v.normalize('NFC').replace(new RegExp(INVISIBLE, 'g'), '')), size = (v) => v.match(/\p{L}/gu)?.length ?? 0;
const TITLE = /^(?:dr|mr|ms|mrs|shri|smt|श्री|सौ)\.?$/iu;
// First names that are words too. Written small they are only the word. ponytail: a list, so one that is missing is hidden too often and never too seldom
const WORDS = new Set('amber an angel art autumn bill bliss bob brook charity chase cliff crystal daisy dawn dev drew duke earl eve faith frank gene glen grace grant guy harmony hazel heath heaven honey hope iris ivy jack jade jasmine jay jewel joy june king lance lily lotus man mark may meet melody mercy mike miles misty nick olive page pat patience pearl penny peace piper prince ray reed rich rob robin rose ruby rusty sage sandy sky star storm sue summer sunny trinity trust violet wade will win winter'.split(' '));
// A whole word, in any case and with letters in it that nobody can see, and with a ji or जी behind it, which stays
const find = (name, flags = 'giu') => new RegExp(`(?<![\\p{L}\\p{M}])(${[...name].map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(`${INVISIBLE}*`)})(?=(?:-?(?:ji|जी))?(?![\\p{L}\\p{M}]))`, flags);
const isName = (found, name) => { const c = found[0]; return !WORDS.has(name.toLowerCase()) || c !== c.toLowerCase(); };
// What a saved name is looked for as: all of it, and each of its words from three letters on, the longest first. A single letter is no name
function spellings(names) {
  const all = names.flatMap(n => { const w = bare(n).split(' ').filter(x => x && !TITLE.test(x)); return [w.join(' '), ...w.filter(x => size(x) > 2)]; }); return [...new Set(all)].filter(n => size(n) > 1).sort((x, y) => y.length - x.length);
}
const has = (text, name) => { const t = String(text).replaceAll(NAME, ' ').normalize('NFC'); return spellings([name]).some(n => [...t.matchAll(find(n))].some(m => isName(m[0], n))); };

// Does a text say exactly this name, as a word and in the same capitals? now: the name that is right. Where that one stands, a part of it is no mistake
const says = (text, old, now) => { const word = (n) => find(bare(n), 'gu'), t = String(text).normalize('NFC'); return word(old).test(now && word(old).test(bare(now)) ? t.replace(word(now), ' ') : t); };
const textOf = (m) => `${m.subject ?? ''}\n${m.body ?? ''}`, notLeft = (b, id) => b.db.prepare(`SELECT * FROM prospect_emails WHERE prospect_id=? AND status<>'sent'`).all(id);
// Names that were corrected, as long as an email that hasn't left still says one
const olderNames = (b, id) => { const now = nameOf(b, id), old = JSON.parse(contactOf(b, id)?.old_names || '[]'); if (!old.length) return []; const all = notLeft(b, id); return old.filter(n => n !== now && all.some(m => says(textOf(m), n, now))); };
// After every change of the name or of an email. before: the name until now. One of a single letter was half typed, and a surname that was added behind it ("Asha" to "Asha Rao") corrects nothing
export function keepOldNames(b, id, before = '') {
  const c = contactOf(b, id); if (!c || (!before && !c.old_names)) return; const now = nameOf(b, id), was = tidy(before), had = JSON.parse(c.old_names || '[]'), more = was && size(was) > 1 && was !== now && !now.startsWith(`${was} `) && !had.includes(was) ? [was] : [];
  if (more.length) b.db.prepare('UPDATE prospect_contacts SET old_names=? WHERE prospect_id=?').run(JSON.stringify([...had, ...more]), id);
  const left = olderNames(b, id); b.db.prepare('UPDATE prospect_contacts SET old_names=? WHERE prospect_id=?').run(left.length ? JSON.stringify(left) : null, id);
}
// The corrected name that this email still says, in words that say what to do, or null
export const stillSays = (b, m) => { const now = nameOf(b, m.prospect_id), old = olderNames(b, m.prospect_id).find(n => says(textOf(m), n, now)); return old ? `This email still says "${old}", and their first name is ${now || 'taken out'} now. Change that word in the email.` : null; };

// The one way to a text about a person that Claude reads: {{first_name}} where a name of theirs stands
export const unnamed = (b, id, text) => spellings([nameOf(b, id), ...olderNames(b, id)]).reduce((t, n) => t.split(NAME).map(x => x.replace(find(n), m => (isName(m, n) ? NAME : m))).join(NAME), String(text).normalize('NFC'));
// The same for everything inside a list or an object, and once more through hidePeople
const deep = (v, fn) => (typeof v === 'string' ? fn(v) : Array.isArray(v) ? v.map(x => deep(x, fn)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x, fn)])) : v);
export const forClaude = (b, id, v) => hideAll(deep(v, t => unnamed(b, id, t)));
const HAND = 'Change it by hand.', NOT = "The agent doesn't get the first name you saved.";
// The email with {{first_name}} where the name stands: { fields }, or { no: why the agent can't have it }
export function fieldsOf(b, m) {
  const name = nameOf(b, m.prospect_id), whole = { subject: m.subject ?? '', body: m.body ?? '' }; if (!name) return { no: `Save their first name first, so that the app knows what to leave out. ${NOT}` };
  if (secret(textOf(m))) return { no: `This email holds a phone number, an address or an account number, which the agent never gets. ${HAND}` };
  const old = stillSays(b, m); if (old) return { no: `${old} ${NOT}` };
  const fields = Object.fromEntries(Object.entries(whole).map(([k, v]) => [k, size(name) > 1 ? v.replace(find(name, 'gu'), () => NAME) : v]));
  return Object.entries(fields).some(([k, v]) => named(b, m.prospect_id, v) !== whole[k] || has(v, name)) ? { no: `This email holds their name, or a part of it, in another way than you saved it. Write it as "${name}", or take it out. ${NOT}` } : { fields };
}
// What a person asks for goes to Claude as it is, so it may not name them either
export function wrongComment(b, m) {
  const c = commentsOf(b, m)[0]; if (!['waits', 'working'].includes(c?.state)) return null;
  return secret(c.text) || [nameOf(b, m.prospect_id), ...olderNames(b, m.prospect_id)].some(n => n && has(c.text, n)) ? "Your comment holds their name, a phone number or an address, which the agent doesn't get. Take it back and ask without it." : null;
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
const keep = (b, id, x, user) => { const no = words(x) ? notSeen(b, id, x) : BLIND; if (no) return no; const r = saveEmail(b, id, x, user); if (r.ok) keepOldNames(b, mail(b, id).prospect_id); return withVersion(b, id, r); };
export const save = (b, id, x, user) => b.together(() => keep(b, id, x, user));
// around(work): for Undo
export const approve = (b, id, x, user, around = (work) => work()) => b.together(() => {
  const kept = keep(b, id, x, user); if (kept.error) return kept; const m = mail(b, id), old = stillSays(b, m); if (old) return { ...kept, ok: false, error: old };
  return withVersion(b, id, around(() => { const r = approveEmail(b, id, user); return r.error ? r : decide(b, m, { result: 'approved' }, user); }));
});
// A template in place of what stands there, or in place of nothing. x: { template, version: of the draft that the person saw }
export const startAgain = (b, id, x, user) => b.together(() => {
  const p = one(b, id), had = p && mail(b, sequence(b, p).open_id), no = had?.status === 'draft' && notSeen(b, had.id, x); if (no) return no;
  const r = draftEmail(b, id, x.template, user); if (r.ok) keepOldNames(b, p.id); const d = had && r.ok ? decide(b, had, { result: 'skipped', reason: 'draft' }, user) : r; return d.error ? d : r;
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
