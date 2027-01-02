// One email or one reply as the screen shows it, and what a person can do with it. An email has a ref: m12 is one of
// Mailer's own list, d5 one to somebody we know (for a step another tool or a person left), o7 one that left through the base.
import { get as brandOf, RAJMUDRA } from '../../base/brands.mjs';
import { bySource, openEmail, openEmails, secret } from '../../base/customers.mjs';
import { alike } from '../../base/dnc.mjs';
import { UNDO } from '../../base/email/out.mjs';
import { findKey, findKeys, findOf, leaderRow, meetLead, ofLead } from '../../base/old-work.mjs';
import { note } from '../../base/undo.mjs';
import { startOfIndiaDay } from '../../base/policy.mjs';
import { inScript } from '../../base/words.mjs';
import { AGAIN } from './again.mjs';
import { dayFrom, isLater, noSunday } from './day.mjs';
import { neverContact, openDraft, readEmail, saveDraft, skipDraft } from './drafts.mjs';
import { earlier, numberOf } from './followups.mjs';
import { approve, canSend, settleUnsure, undoApprove } from './queue.mjs';
import { printOf } from '../../base/agents/checks.mjs';
import { brandOfReply, labelReply, readThread, sendReply, suggestionOf } from './replies.mjs';
import { decisionOf, factsOf, isAgents, secretIn, TOOL, wordsOf } from './written.mjs';

const GONE = { error: "Can't find that email." }, NO_REPLY = { error: "Can't find that reply." };
const START = 'Hello,\n\n[Write your message here.]'; // it can't be approved like this
export const STATE = { draft: 'draft', manual: 'draft', approved: 'waiting' }; // the other words are the same in the database and on the screen
const one = (b, table, id) => b.db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(Number(id) || 0);
export const message = (b, id) => one(b, 'messages', id);
const parts = (ref) => String(ref ?? '').match(/^([mdo])(\d{1,15})$/)?.slice(1) ?? [];
const typeOf = (kind) => (kind === 'first' ? 'first' : kind === 'reply' ? 'reply' : 'followup');

// ---------- undo ----------
// Work a person can undo. rows: Mailer's own lines it changes, as [table, id]. They are put back as they were, unless
// somebody or the sender changed them since. The base does the same for the customer
const KEPT = { messages: ['status', 'approved_by', 'approved_at', 'warnings_ack', 'attempts', 'next_try_at', 'error', 'skip_reason', 'sent_at', 'message_id'], replies: ['label', 'label_source', 'handled_at'], mailer_drafts: ['state', 'email_id', 'contact_id', 'subject', 'body'] };
// The lock comes first, so what is read here is still so when it is changed: Claude's connection is another program
export const undoable = (b, ...a) => b.together(() => undoing(b, ...a));
function undoing(b, user, said, rows, work, back = () => null) {
  const read = () => rows.map(([t, id]) => one(b, t, id)); let after; const before = read();
  const r = b.undo.around(user, () => { const x = work(); after = read(); return x; }, () => {
    const now = read();
    for (const [i, [t]] of rows.entries()) if (!now[i] || KEPT[t].some(c => now[i][c] !== after[i][c] && now[i][c] !== before[i][c])) return { error: 'Too late to undo. This was changed again since, or the email has already left.' };
    const no = back(r); if (no?.error) return no; // after the check: it can change the same lines
    for (const [i, [t, id]] of rows.entries()) b.db.prepare(`UPDATE ${t} SET ${KEPT[t].map(c => `${c}=?`)} WHERE id=?`).run(...KEPT[t].map(c => before[i][c]), id);
  });
  return r.error ? r : { ok: true, said, undo: r.undo };
}

// ---------- the agent ----------
const open = (m) => ['draft', 'manual'].includes(m?.status), ofAgent = (m) => m.kind === 'first' || m.kind.startsWith('followup'); // the emails an agent writes, and may write again
// A person has this email in front of them. r: what read() gave
export function wasOpened(b, r, user) { const m = r.kind === 'email' && r.ref[0] === 'm' && message(b, r.ref.slice(1)); if (open(m) && ofAgent(m)) b.agents.opened(decisionOf(b, m), user); return r; }
// What a person decided about a draft, inside undoable(). It also closes what was asked about it. One that came back by itself after its approval, such as an email that may not have left, was decided then, and only that counts. back() opens it again
function decide(b, m, d, user) {
  if (!ofAgent(m)) return { ok: true }; b.db.prepare('UPDATE messages SET back_why=NULL WHERE id=?').run(m.id); // it never goes back to the agent after that, also not after Undo
  const x = decisionOf(b, m), r = b.agents.decided({ ...x, ...d }, user); if (r.error !== 'This draft was decided already.') return r;
  for (const ref of [x.draft, x.ref]) b.agents.close({ tool: TOOL, ref }); return { ok: true };
}
// What the screen shows of the agents: who wrote it, what the checker said about exactly these words, and what a person asked to be different
// undefined: a person's words, which nobody checks. null: not checked yet
function checkOf(b, m) { const v = isAgents(m, factsOf(b, m)) ? b.agents.verdict({ tool: TOOL, draft: `m${m.id}`, words: wordsOf(m) }) : undefined; return v && { holds: v.holds, why: v.wrong.map(w => `"${w.quote}". ${w.why}`).join(' ') }; }
function agentsPart(b, m) {
  const words = wordsOf(m), draft = `m${m.id}`, comments = b.agents.comments(TOOL, draft);
  const waits = comments[0]?.state === 'waits', never = 'a phone number or an email address, which the agent never gets.';
  const no = waits && secretIn(comments[0].text) ? `Your comment names ${never} Take it back and ask without it.` : secretIn(words.subject, words.body) ? `This text holds ${never} Change it by hand.` : null;
  return { version: versionOf(m), agent: m.agent, check: checkOf(b, m), asked: { comments, why: waits ? no ?? b.agents.waits(TOOL, draft) : null, no } };
}
const BUSY = { error: 'It is being written again now. Stop that first, or wait a moment.' }, NEWER = { error: 'This email was changed meanwhile. Choose which text you want.', newer: true };
// version: a print of the words and the address that the person had in front of them. So an old page never goes over what Claude or a colleague wrote since. The same words are no conflict
const versionOf = (m) => printOf({ ...wordsOf(m), to: m.to_email ?? '' });
// sent: texts of this page whose answer never came. One of them may be what stands here
const text = (s) => String(s ?? '').replace(/\r\n?/g, '\n'), stands = (m, x) => !!x && typeof x === 'object' && line(x.subject) === line(m.subject) && text(x.body) === text(m.body) && (x.to == null || line(x.to) === line(m.to_email));
const isOld = (m, x) => x.version != null && ofAgent(m) && x.version !== versionOf(m) && ![x, ...(Array.isArray(x.sent) ? x.sent.slice(-5) : [])].some(w => stands(m, w));
const busy = (b, m) => ofAgent(m) && b.agents.comments(TOOL, `m${m.id}`)[0]?.state === 'working';

// ---------- the customer ----------
// What our own check saw on a website, in words
const SEEN = { no_website: 'no website', dead_site: 'website not working', no_ssl: 'website not secure', not_mobile: 'not mobile-friendly', weak_seo: 'weak search basics', thin: 'very little website text', no_schema: 'no details for search engines',
  ai_crawlers_blocked: 'AI search blocked', no_llms_txt: 'no guide file for AI', no_answer_content: 'no common questions answered', no_sitemap: 'no sitemap', no_social: 'no social media' };
const seen = (l) => { try { return JSON.parse(l?.tw_gap_json || '[]').map(g => SEEN[g]).filter(Boolean).join(', '); } catch { return ''; } };
export const ofKey = (b, key, user) => { const id = bySource(b, 'leader', String(key ?? '')); return id ? b.customers.get(id, user) : null; };
// c: the customer, or null for a find nobody has worked on. l: the find
function person(c, l) {
  const fact = (k) => c?.facts?.[k]?.value ?? null, phone = c?.contacts.find(x => x.kind !== 'email' && !x.wrong)?.value;
  return { id: c?.id ?? null, name: c?.name ?? l?.name ?? null, kind: c?.kind ?? (l?.category || null), area: c?.area ?? (l?.locality || null), phone: phone ?? (l?.phone || null), website: c?.website ?? (l?.website || null), mapsUrl: l?.maps_url || null, rating: fact('rating') ?? l?.rating ?? null, reviews: fact('reviews') ?? l?.review_count ?? null, seen: seen(l) };
}
const emailsOf = (b, c) => openEmails(b, c).filter(x => !x.wrong_at).map(({ id, value, person }) => ({ id, value, person }));
const usable = (b, c, id) => { const x = openEmail(b, c, id); return x && !x.wrong_at ? x : null; };
const inFinds = 'lead_key IN (SELECT value FROM json_each(?))', findsIn = (b, id) => JSON.stringify(findKeys(b, id));

// ---------- reading ----------
// wrong: why it did not go. "error" is only for a refusal
function fromList(b, id, user) {
  const r = readEmail(b, id); if (!r) return null; const m = r.email, c = ofKey(b, m.lead_key, user);
  if (m.kind === 'whatsapp') return null;
  return { kind: 'email', ref: `m${m.id}`, type: typeOf(m.kind), number: numberOf(m.kind), state: STATE[m.status] ?? m.status, test: !!m.test, customer: person(c, r.lead), to: m.to_email ?? '', contacts: null, contactId: null, subject: m.subject ?? '', body: m.body ?? '', wrong: m.error || null,
    holds: m.status === 'approved' ? canSend(b, m).reason ?? null : null, sentAt: m.status === 'sent' ? m.sent_at : null, dueAt: m.due_at ?? null, line: null, note: null,
    earlier: r.earlier.map(e => ({ number: numberOf(e.kind), subject: e.subject, body: e.body, at: e.sent_at })), claude: r.claude, ...(open(m) && ofAgent(m) && agentsPart(b, m)) };
}
export const draftOf = (b, id) => one(b, 'mailer_drafts', id);
// Where a draft is: as long as it hasn't really left, a person can still change it. A test went to the owner
export function whereIs(b, d) {
  if (d.state === 'skipped') return { state: 'skipped' };
  const out = d.email_id ? b.email.read(d.email_id) : null;
  return !out || out.state === 'back' || (out.state === 'sent' && out.test) ? { state: 'draft', error: out?.error ?? null } : { state: out.state, error: out.error ?? null, out };
}
const before = (b, c) => b.db.prepare(`SELECT kind, subject, body, sent_at FROM messages WHERE ${inFinds} AND status='sent' AND test=0 AND kind<>'whatsapp' ORDER BY sent_at`).all(findsIn(b, c.id)).map((e, i) => ({ number: i + 1, subject: e.subject, body: e.body, at: e.sent_at }));
function fromOut(b, o, c, more = {}) {
  return { kind: 'email', ref: `o${o.id}`, type: 'mail', number: 1, state: o.state === 'back' ? 'cancelled' : o.state, test: !!o.test, customer: person(c, findOf(b, findKey(b, c.id))), to: o.to_email, contacts: null, contactId: null, subject: o.subject, body: o.body, wrong: o.error ?? null,
    holds: o.state === 'waiting' ? b.email.may(o, b.now()).reason ?? null : null, sentAt: o.state === 'sent' ? o.sent_at : null, dueAt: null, line: null, note: null, earlier: [], claude: null, ...more };
}
function fromDraft(b, d, user) {
  const c = b.customers.get(d.customer_id, user); if (!c) return null;
  const step = b.next.get(d.action_id, user), at = whereIs(b, d), own = { ref: `d${d.id}`, line: step?.line ?? null, note: step?.note ?? null, earlier: before(b, c), due: step?.dueAt ?? null }; // due: the day that the page shows. An approval is for that day
  if (at.out) return fromOut(b, at.out, c, own);
  const contacts = emailsOf(b, c), to = usable(b, c, d.contact_id);
  return { ...own, kind: 'email', type: 'mail', number: 1, state: at.state, test: false, customer: person(c, findOf(b, findKey(b, c.id))), to: to?.value ?? '', contacts, contactId: to?.id ?? null, subject: d.subject, body: d.body, wrong: at.error ?? null, holds: null, sentAt: null, dueAt: null, claude: null };
}
const brandOfMail = (b, ref) => { const [list, id] = parts(ref); return (list === 'd' ? draftOf(b, id) : list === 'o' ? b.email.read(id) : null)?.brand_id ?? RAJMUDRA; };
// another brand's mailbox has its own test mode, so the screen names both
const ofBrand = (b, id) => (id === RAJMUDRA ? {} : { brand: brandOf(b, id)?.name ?? null, live: b.email.live(id) });
export const preview = (b, ref, body) => ({ html: b.email.preview(body, brandOfMail(b, ref)) }); // in the design of its brand
export function read(b, ref, user) {
  const [list, id] = parts(ref); let r = null;
  if (list === 'm') r = fromList(b, id, user);
  if (list === 'd') { const d = draftOf(b, id); r = d && fromDraft(b, d, user); }
  if (list === 'o') { // one that didn't go opens as its draft, which a person can change and approve again
    const o = b.email.read(id), c = o?.customer_id && b.customers.get(o.customer_id, user), d = ['back', 'failed'].includes(o?.state) && b.db.prepare('SELECT * FROM mailer_drafts WHERE email_id=?').get(o.id); r = !c ? null : d ? fromDraft(b, d, user) : fromOut(b, o, c);
  }
  return r ? { ...r, ...ofBrand(b, brandOfMail(b, ref)) } : GONE;
}

// A reply is about the brand whose email it answers. Another brand's answers leave from that brand's mailbox, through the base
const subjectOf = (r) => 'Re: ' + (r.subject || '').replace(/^((re|fwd?|aw):\s*)+/i, '').trim();
const sameBox = (b, c, r) => emailsOf(b, c).find(x => x.value.toLowerCase() === r.from_email)?.id;
// What Maker needs to send a sample as the answer to this reply: in the same talk, to the address they wrote from. contactId is null when that address isn't on their page.
// Mail programs add "[EXTERNAL]" and the like to a subject. An email with [words] to fill in never leaves, and nobody could take them out there
const sampleSubject = (r) => subjectOf({ subject: (r.subject ?? '').replace(/\[[^\][]*\]/g, ' ').replace(/[\][]/g, ' ').replace(/\s+/g, ' ').trim() }).slice(0, 300).trim();
export const sampleFill = (b, r, c, why) => ({ why, answers: r.message_id, subject: sampleSubject(r), contactId: sameBox(b, c, r) ?? null });
const answersTo = (b, r, ...states) => b.email.rows(states, 1000).filter(o => o.tool === 'mailer' && o.ref.startsWith(`reply-${r.id}-`));
export function readReply(b, id, user) {
  const t = readThread(b, id); if (!t) return NO_REPLY; const r = t.reply, c = ofKey(b, r.lead_key, user), own = brandOfReply(b, r), brand = brandOf(b, own);
  // what we wrote to them from a step is part of the talk
  const hint = suggestionOf(b, r), step = hint && added(b, r.id, user);
  const more = [...(c && !r.test ? b.email.rows(['sent', 'unsure'], 1000) : []).filter(o => c.ids.includes(o.customer_id) && o.brand_id === own && !o.test), ...answersTo(b, r, 'waiting', 'sending', 'failed')].map(o => ({ from: 'us', id: `o${o.id}`, at: o.sent_at ?? o.approved_at, subject: o.subject, body: o.body, status: o.state === 'waiting' ? 'approved' : o.state, error: o.error })); // the words the screen knows
  return { ...ofBrand(b, own), kind: 'reply', id: r.id, from: r.from_email, test: !!r.test, label: r.label, at: r.received_at, customer: { ...person(c, t.lead), status: c?.brands[own]?.status ?? null }, brandId: own, said: r.body ?? '', subject: r.subject ?? '', handled: !!r.handled_at,
    items: [...t.items.filter(x => (x.from === 'us' ? RAJMUDRA : brandOfReply(b, one(b, 'replies', x.id))) === own), ...more].sort((x, y) => x.at - y.at).map(({ from, id, at, subject, body, status = null, error = null }) => ({ from, id, at, subject, body, status, error })), draft: t.draft || (answersTo(b, r, 'back', 'failed')[0]?.body ?? ''), booking: t.booking, notes: t.notes, ending: t.ending, invite: t.invite, suggestion: step ? { ...hint, step: step.type, ...(step.fixed && { fixed: true }) } : hint,
    ...comesBack(b, r, c, own, hint, user),
    next: r.test || r.label === 'stop' || c?.never ? [] : [brand.calls && 'call', step?.type !== 'sample' && 'sample', brand.quotes && 'quote'].filter(Boolean) };
}

// Their words about a later time, and the day in them. The ones Claude chose for "later" count when they name a day. Else the whole reply does, so no day in it is overlooked
function timeIn(b, r, hint) {
  const find = (words) => ({ words, ...dayFrom(words, { at: r.received_at, now: b.now() }) }), own = hint?.meaning === 'later' && hint.meaningWords ? find(hint.meaningWords) : null, all = own?.found ? null : find(r.body);
  return own && !all?.found ? own : all;
}
// "Later": the day for the box on the page, and the promised call that stays where it is
function comesBack(b, r, c, brandId, hint, user) {
  const steps = c ? b.next.open({ user }).filter(s => s.type === 'call' && s.when === 'at' && s.brandId === brandId && c.ids.includes(s.customerId)) : [];
  const { dueAt, found } = timeIn(b, r, hint);
  return { later: r.test || r.label === 'stop' || !c || c.never ? null : { dueAt, found }, call: steps[0]?.dueAt ?? null };
}

// ---------- a step: somebody we know is to get an email ----------
export const brandOfStep = (s) => s.brandId ?? RAJMUDRA;
const sendsFor = (b, s) => !!brandOf(b, brandOfStep(s))?.mailbox;
// Why Mailer can't write the email of a step, or null. It is a plain reminder then
export const notOurs = (b, s) => (!sendsFor(b, s) ? `${brandOf(b, brandOfStep(s))?.name ?? 'This brand'} has no mailbox to send from` : secret(b, s.customerId) ? 'Only Prospector may write to this customer' : null);
// The email that belongs to a step, or null: { ref, state, error }
export function mailOf(b, s) {
  const d = b.db.prepare('SELECT * FROM mailer_drafts WHERE action_id=?').get(s.id); if (d) return { ref: `d${d.id}`, ...whereIs(b, d) };
  // a first email is for somebody we never talked to. After a talk, an old one is not what was promised
  const c = b.customers.get(s.customerId, null), known = c?.brands[brandOfStep(s)]; if (brandOfStep(s) !== RAJMUDRA || !known || known.talked) return null; // the list of first emails is Rajmudra's
  const m = b.db.prepare(`SELECT id, status, sent_at, test, error FROM messages WHERE ${inFinds} AND kind='first' ORDER BY id DESC`).get(findsIn(b, c.id));
  if (!m || ['skipped', 'cancelled'].includes(m.status) || (m.status === 'sent' && (m.test || m.sent_at < s.madeAt)) || (known.wrote && ['draft', 'manual'].includes(m.status))) return null; // a first email can't follow another one
  return { ref: `m${m.id}`, state: STATE[m.status] ?? m.status, error: m.error };
}
// Opens the email of a step. Somebody nobody wrote to or talked to gets a first email, like every other new business
export function openStep(b, id, user) {
  const s = b.next.get(id, user); if (!s || s.tool !== 'mailer' || s.doneAt) return { error: 'This was already done.' }; const no = notOurs(b, s); if (no) return { error: `${no}.` };
  const had = mailOf(b, s); if (had) return { ...read(b, had.ref, user), line: s.line, note: s.note };
  const c = b.customers.get(s.customerId, user); if (!c) return { error: "Can't find that customer." }; if (c.never) return { error: 'This customer is on the Never contact list.' };
  const to = emailsOf(b, c), { subject, body } = s.fill, known = c.brands[brandOfStep(s)]; if (!to.length) return { error: 'This customer has no email address. Add one on their page first.' };
  if (brandOfStep(s) === RAJMUDRA && !known.wrote && !known.talked && known.status === 'new') {
    const r = b.together(() => {
      leaderRow(b, c.id); const x = openDraft(b, findKey(b, c.id), user, { to: to[0].value }); if (x.error || !(typeof body === 'string' && body)) return x;
      const m = message(b, x.id); if (m.status === 'manual') saveDraft(b, m.id, { to: m.to_email, subject: typeof subject === 'string' && subject ? subject.slice(0, 300) : m.subject, body: body.slice(0, 10_000) }, user); return x; // not over words that somebody wrote
    }); if (r.error) return r;
    return { ...read(b, `m${r.id}`, user), line: s.line, note: s.note };
  }
  const d = b.db.prepare('INSERT INTO mailer_drafts (action_id,customer_id,brand_id,contact_id,subject,body) VALUES (?,?,?,?,?,?)').run(s.id, c.id, brandOfStep(s), to[0].id, typeof subject === 'string' ? subject.slice(0, 300) : '', typeof body === 'string' && body ? body.slice(0, 10_000) : START);
  return read(b, `d${d.lastInsertRowid}`, user);
}
// Once its email really left, a step is done
export function closeSteps(b) {
  for (const s of b.next.open({ tool: 'mailer', user: null })) if (s.type === 'email') { const m = mailOf(b, s); if (m?.state === 'sent') b.next.done(s.id, 'email sent', null); }
}
// An answer that came back to a person, or was refused, leaves its reply open again. Once: a person may put it away after that
export function reopenReplies(b) {
  for (const o of b.email.rows(['back', 'failed'], 1000)) if (o.tool === 'mailer' && o.ref.startsWith('reply-')) b.db.prepare('UPDATE replies SET handled_at=NULL WHERE id=? AND handled_at=?').run(Number(o.ref.split('-')[1]), o.approved_at);
}
const stepOf = (b, ref, user) => b.next.open({ tool: 'mailer', user }).find(s => s.type === 'email' && mailOf(b, s)?.ref === ref);

// ---------- what a person does ----------
const line = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
// Both take the lock before they look, so nothing Claude saves can come between the look and the approval
export const save = (b, ref, x, user) => b.together(() => { const r = keep(b, ref, x, user); return r.error ? r : withVersion(b, ref, r); });
export const yes = (b, ref, x, user) => b.together(() => approving(b, ref, x, user));
// The words stand there from now on, also when the approval is refused after that
function withVersion(b, ref, r) { const [list, id] = parts(ref), m = list === 'm' && message(b, id); return m && ofAgent(m) ? { ...r, version: versionOf(m), check: checkOf(b, m) } : r; }
function keep(b, ref, x, user) {
  if ([x.to, x.subject, x.body].some(v => v != null && typeof v !== 'string')) return { error: 'Write the email as text.' };
  const [list, id] = parts(ref); if (list === 'm') { const m = message(b, id); return m ? busy(b, m) ? BUSY : open(m) && isOld(m, x) ? NEWER : saveDraft(b, id, { to: x.to ?? m.to_email, subject: x.subject ?? m.subject, body: x.body ?? m.body }, user) : GONE; }
  const d = list === 'd' && draftOf(b, id), c = d && b.customers.get(d.customer_id, user); if (!c) return GONE; if (whereIs(b, d).state !== 'draft') return { error: 'This email is no longer a draft.' };
  const subject = line(x.subject ?? d.subject), body = String(x.body ?? d.body).replace(/\r\n?/g, '\n'), contact = usable(b, c, x.contactId ?? d.contact_id)?.id;
  if (subject.length > 300 || body.length > 10_000) return { error: 'This is too long.' }; if (!contact) return { error: 'Choose an email address first.' };
  b.db.prepare('UPDATE mailer_drafts SET subject=?, body=?, contact_id=? WHERE id=?').run(subject, body, contact, d.id); return { ok: true };
}
const LEAVES = 'Approved. It leaves soon';
function approving(b, ref, x, user) {
  const [list, id] = parts(ref), seen = list === 'd' ? [x.subject, x.body] : [x.to, x.subject, x.body]; if (((list === 'm' && message(b, id)) || (list === 'd' && draftOf(b, id))) && (seen.some(v => typeof v !== 'string') || (list === 'd' && x.contactId === undefined))) return { error: 'Load this page again. An approval needs the text and the address that you see.' }; // another one may stand there by now
  if (list === 'd' && x.contactId === null) return { error: 'Choose an email address first.' };
  if (list === 'd' && draftOf(b, id)) { // another person may have closed or moved the step since this page was opened: after a no, or to the day they asked for
    const s = b.next.get(draftOf(b, id).action_id, user); if (!s || s.doneAt) return { error: 'This was already done, so nothing was sent.' };
    if (x.due !== undefined && x.due !== s.dueAt) return { error: 'This email was moved to another day. Open it again to see which.' };
  }
  const kept = keep(b, ref, x, user); if (kept.error) return kept;
  if (list === 'm') meetLead(b, message(b, id).lead_key); // before, so Undo knows how the customer was
  if (list === 'm') return withVersion(b, ref, undoable(b, user, LEAVES, [['messages', id]], () => { const r = approve(b, id, user, { warningsAck: x.warningsAck === true, wait: UNDO }); return r.error ? r : decide(b, message(b, id), { result: 'approved' }, user); }));
  const d = draftOf(b, id); let sent;
  return undoable(b, user, LEAVES, [['mailer_drafts', d.id]], () => {
    sent = b.email.queue({ tool: 'mailer', ref: String(d.id), customerId: d.customer_id, contactId: d.contact_id, brandId: d.brand_id, subject: d.subject, body: d.body, approvedBy: user }); if (sent.error) return sent;
    b.db.prepare(`UPDATE mailer_drafts SET state='approved', email_id=? WHERE id=?`).run(sent.id, d.id); return { ok: true };
  }, () => b.email.takeBack(sent.id));
}
// Back to a draft: an approved one before it leaves, or one that didn't go
export function back(b, ref, user) {
  const [list, id] = parts(ref), m = list === 'm' && message(b, id), OK = { ok: true, said: 'Back in your drafts' };
  if (m) {
    if (m.status === 'approved') return b.together(() => { const r = undoApprove(b, id, user); if (r.error) return r; b.agents.reopen({ tool: TOOL, draft: ref }); return OK; }); // the next decision counts
    if (!['failed', 'cancelled'].includes(m.status)) return { error: 'Too late to undo. This email has already left the queue.' };
    if (m.kind !== 'reply' && b.db.prepare(`SELECT 1 FROM messages WHERE lead_key=? AND kind=? AND id>? AND status NOT IN ('failed','cancelled')`).get(m.lead_key, m.kind, m.id)) return { error: 'There is a newer email to them already.' };
    b.together(() => {
      b.db.prepare(`UPDATE messages SET status='draft', approved_by=NULL, approved_at=NULL, sent_at=NULL, message_id=NULL, attempts=0, next_try_at=NULL, error=NULL WHERE id=?`).run(m.id);
      if (m.kind === 'reply') b.db.prepare('UPDATE replies SET handled_at=NULL WHERE message_id=?').run(m.in_reply_to);
      b.log({ userId: user.id, action: 'back to drafts', leadKey: m.lead_key, detail: { message: m.id } });
    }); return OK;
  }
  const d = list === 'd' ? draftOf(b, id) : list === 'o' ? b.db.prepare('SELECT * FROM mailer_drafts WHERE email_id=?').get(Number(id)) : null, o = list === 'o' ? b.email.read(id) : d && whereIs(b, d).out;
  if (!o || !b.customers.get(o.customer_id, user)) return GONE;
  if (o.state === 'waiting') { const r = b.email.takeBack(o.id); if (!r.error) reopenReplies(b); return r.error ? r : OK; }
  if (o.state !== 'failed' || !d) return { error: 'Too late to undo. This email has already left the queue.' };
  b.db.prepare(`UPDATE mailer_drafts SET state='draft', email_id=NULL WHERE id=?`).run(d.id); return OK;
}
export function skip(b, ref, reason, user) {
  const why = line(reason).slice(0, 200) || 'other', [list, id] = parts(ref), m = list === 'm' && message(b, id), step = stepOf(b, ref, user), end = () => (step ? b.next.done(step.id, `skipped: ${why}`, user) : { ok: true });
  if (m) return undoable(b, user, 'Skipped', [['messages', m.id]], () => {
    if (['failed', 'cancelled'].includes(m.status)) b.db.prepare(`UPDATE messages SET status='skipped', skip_reason=? WHERE id=?`).run(why, m.id); else { const r = skipDraft(b, m.id, why, user), d = r.error ? r : decide(b, m, { result: 'skipped', reason: why === 'bad draft' ? 'draft' : 'customer' }, user); if (d.error) return d; }
    return end();
  });
  const d = list === 'd' ? draftOf(b, id) : list === 'o' ? b.db.prepare('SELECT * FROM mailer_drafts WHERE email_id=?').get(Number(id)) : null; if (!d || !b.customers.get(d.customer_id, user)) return GONE;
  if (!['draft', 'failed'].includes(whereIs(b, d).state)) return { error: 'This email is no longer a draft.' };
  return undoable(b, user, 'Skipped', [['mailer_drafts', d.id]], () => { b.db.prepare(`UPDATE mailer_drafts SET state='skipped' WHERE id=?`).run(d.id); const s = b.next.get(d.action_id, user); return s && !s.doneAt ? b.next.done(s.id, `skipped: ${why}`, user) : { ok: true }; });
}
const NEVER = 'Never contact saved for every tool';
export function never(b, ref, user) {
  const [list, id] = parts(ref), m = list === 'm' && message(b, id), d = list === 'd' && draftOf(b, id);
  if (d) return b.customers.get(d.customer_id, user) ? undoable(b, user, NEVER, [['mailer_drafts', d.id]], () => b.dnc.block(d.customer_id, 'Never contact', user)) : GONE;
  if (!m) return GONE; const c = bySource(b, 'leader', m.lead_key);
  return undoable(b, user, NEVER, [['messages', m.id]], () => { if (c) note(b, alike(b, [c])); const r = neverContact(b, m.id, user, b.now()), d = r.error ? r : decide(b, m, { result: 'skipped', reason: 'customer' }, user); return d.error || !c ? d : b.dnc.block(c, 'Never contact', user); });
}
export function settle(b, ref, wasSent, user) {
  if (typeof wasSent !== 'boolean') return { error: 'Say whether it was sent.' }; const [list, id] = parts(ref), o = list === 'o' ? b.email.read(id) : list === 'd' && draftOf(b, id) && whereIs(b, draftOf(b, id)).out;
  if (list !== 'm' && !(o && b.customers.get(o.customer_id, user))) return GONE;
  const r = list === 'm' ? settleUnsure(b, id, user, wasSent) : b.email.settle(o.id, wasSent, user); if (r.error) return r;
  closeSteps(b); return { ok: true, said: wasSent ? 'Saved as sent' : o && o.tool !== 'mailer' ? 'Saved as not sent' : 'Back in your drafts' };
}

// ---------- replies ----------
const theirs = (b, r) => b.db.prepare('SELECT id FROM replies WHERE lead_key IS ? AND test=?').all(r.lead_key, r.test).map(x => ['replies', x.id]);
const LEAVING = 'Your answer leaves soon';
// back: the day they come back on, when they said "later" and get an answer too
export function answer(b, id, { body, back: dueAt }, user) {
  const r = one(b, 'replies', id); if (!r) return NO_REPLY; let sent; if (dueAt !== undefined && !isLater(dueAt, b.now())) return { error: NO_DAY };
  const day = dueAt === undefined || r.test ? null : dayOf(dueAt), said = day ? `${LEAVING}. ${backOn(day)}` : LEAVING, too = (x) => (x.error || !day ? x : comeBack(b, r, day, user));
  if (brandOfReply(b, r) !== RAJMUDRA) return answerFor(b, r, body, user, { said, too, day });
  return undoable(b, user, said, [...theirs(b, r), ...(day ? opened(b, r, user) : [])], () => { const x = sendReply(b, r.id, body, user, b.now(), UNDO); sent = x.id; return too(x); }, () => undoApprove(b, sent, user));
}
function answerFor(b, r, body, user, { said, too, day }) {
  const asked = b.email.answers(r), live = b.email.live(asked.brand_id), c = b.customers.get(asked.customer_id, user); let sent; if (!c) return NO_REPLY;
  if (!!r.test === live) return { error: live ? 'This is a test, and real sending is on. Switch back to test mode to answer it.' : 'This is a real person, but test mode is on, so your answer would never reach them. Turn on real sending, or answer from Gmail.' };
  if (answersTo(b, r, 'waiting', 'sending').length) return { error: 'Your last answer is still leaving. Wait a minute, or take it back to change it.' };
  const to = sameBox(b, c, r) ?? asked.contact_id, now = b.now(), subject = subjectOf(r);
  return undoable(b, user, said, [['replies', r.id], ...(day ? opened(b, r, user) : [])], () => {
    sent = b.email.queue({ tool: 'mailer', ref: `reply-${r.id}-${now}`, customerId: c.id, contactId: to, brandId: asked.brand_id, subject, body, inReplyTo: r.message_id, approvedBy: user }); if (sent.error) return sent;
    b.db.prepare('UPDATE replies SET handled_at=? WHERE id=?').run(now, r.id); return too({ ok: true });
  }, () => b.email.takeBack(sent.id));
}
const SAID = { interested: 'Interested saved', later: 'Saved for later', no: 'Not interested saved', stop: 'Nobody will contact them again', done: 'Moved to Answered' };
export function label(b, id, word, user) {
  const r = one(b, 'replies', id); if (!r) return NO_REPLY; if (!Object.hasOwn(SAID, word)) return { error: 'No such label.' };
  if (word === 'later') { const day = readReply(b, r.id, user).later; if (day) return later(b, r.id, day, user); } // an old page sends no day
  const c = r.test ? null : ofLead(b, r.lead_key); // before, so Undo knows how the customer was
  return undoable(b, user, SAID[word], [['replies', r.id]], () => { if (c && word === 'stop') note(b, alike(b, [c])); return labelReply(b, r.id, word, user, b.now()); });
}
// Not now: the reply is put away, and the customer comes back on a day with a text ready. One email is planned at most, so one that is there already moves, sooner or later
const LATER_IN = (b, r, c, hint) => hint?.language ?? (!inScript(r.body, 'mr') ? 'en' : ['mr', 'hi'].includes(c.language) ? c.language : 'mr');
const SHOWN = [{ weekday: 'long' }, { day: 'numeric', month: 'long' }].map(x => new Intl.DateTimeFormat('en-GB', { ...x, timeZone: 'Asia/Kolkata' }));
export function later(b, id, { dueAt }, user) {
  const r = one(b, 'replies', id); if (!r) return NO_REPLY; if (r.label === 'later' && r.handled_at) return { error: 'This was saved for later already.' };
  if (!isLater(dueAt, b.now())) return { error: NO_DAY }; const day = dayOf(dueAt);
  if (r.test) return undoable(b, user, SAID.later, [['replies', r.id]], () => labelReply(b, r.id, 'later', user, b.now()));
  return undoable(b, user, backOn(day), [['replies', r.id], ...opened(b, r, user)], () => comeBack(b, r, day, user));
}
const NO_DAY = 'Choose a day from tomorrow on, at most a year away.', dayOf = (ts) => noSunday(startOfIndiaDay(ts)), backOn = (day) => `Back on ${SHOWN.map(f => f.format(day)).join(' ')}`;
const plannedFor = (b, r, c, user) => b.next.open({ tool: 'mailer', user }).find(s => s.type === 'email' && !s.ref && s.brandId === brandOfReply(b, r) && c.ids.includes(s.customerId));
// The draft of that email, when somebody opened it. Undo needs it
function opened(b, r, user) { const id = ofLead(b, r.lead_key), c = id && b.customers.get(id, user), s = c && plannedFor(b, r, c, user), d = s && b.db.prepare('SELECT id FROM mailer_drafts WHERE action_id=?').get(s.id); return d ? [['mailer_drafts', d.id]] : []; }
function comeBack(b, r, day, user) {
  const customerId = ofLead(b, r.lead_key), c = customerId && b.customers.get(customerId, user), brandId = brandOfReply(b, r), hint = suggestionOf(b, r); if (!c) return NO_REPLY;
  const planned = plannedFor(b, r, c, user), mail = planned && mailOf(b, planned), text = AGAIN[LATER_IN(b, r, c, hint)];
  if (['failed', 'unsure'].includes(mail?.state)) return { error: 'An email to them may not have left. Look at it in Today first.' };
  if (mail && mail.state !== 'draft') return { error: 'An email to them is on its way. Take it back first, or wait until it has left.' };
  const x = b.next.add({ type: 'email', customerId: c.id, brandId, dueAt: day, when: 'day', line: 'Write to them again', note: `They wrote: "${line(timeIn(b, r, hint).words).slice(0, 200)}"`, fill: text, user }); if (x.error) return x;
  if (x.existed) { const m = b.next.move(x.id, day, 'day', user); if (m.error) return m; } // adding alone keeps the sooner day
  if (planned) b.db.prepare('UPDATE mailer_drafts SET subject=?, body=? WHERE action_id=? AND body=?').run(text.subject, text.body, planned.id, START); // opened, but nobody wrote in it
  return labelReply(b, r.id, 'later', user, b.now());
}
// The step that the agent added from this reply, as long as it is on the list and nobody has changed it: one with another time, note or line is a person's by now.
// A sample still shows then, because the reply waits for it. fixed: there is nothing to take back, also when its email is leaving
function added(b, id, user) {
  const a = b.db.prepare('SELECT action_id a FROM mailer_suggestions WHERE reply_id=?').get(Number(id) || 0)?.a, s = a && b.next.get(a, user); if (!s || s.doneAt) return null;
  if (s.type === 'sample') return { ...s, fixed: !untouched(s) || b.email.rows(['waiting', 'sending', 'unsure'], 1000).some(o => o.tool === 'maker' && o.in_reply_to === s.fill.answers) };
  return untouched(s) ? s : null;
}
function untouched(s) {
  return s.line === 'Added by Mailer' && s.when === 'day' && Math.abs(s.dueAt - s.madeAt) < 1000 && /^They wrote: "[^\n]*"$/.test(s.note ?? '') && Object.keys(s.fill).join() === (s.type === 'sample' ? 'why,answers,subject,contactId' : 'why');
}
// A yes is answered once the sample has left, and nobody can undo that any more. Each once: a person may open the reply again. Skipped or taken back, it waits for them
export function closeAnswered(b) {
  b.together(() => {
    for (const { id, step } of b.db.prepare('SELECT reply_id id, action_id step FROM mailer_suggestions WHERE action_id IS NOT NULL').all()) {
      const s = b.next.get(step, null); if (s?.type !== 'sample' || s.how !== 'sample sent' || s.doneAt > b.now() - UNDO) continue;
      b.db.prepare('UPDATE replies SET handled_at=COALESCE(handled_at,?) WHERE id=?').run(b.now(), id); b.db.prepare('UPDATE mailer_suggestions SET action_id=NULL WHERE reply_id=?').run(id);
    }
  });
}
export function stepBack(b, id, user) {
  const step = added(b, id, user); if (!step) return { error: 'This step is not on the list any more.' };
  if (step.fixed) return { error: 'The sample is leaving, or somebody changed it. Open it in Maker.' };
  return undoable(b, user, 'Taken back', [], () => b.next.done(step.id, 'taken back', user));
}
const DONE = { call: 'On the call list', sample: 'Sample asked for', quote: 'Quote asked for' };
export function next(b, id, { type, dueAt, when, note: words }, user) {
  const r = one(b, 'replies', id), now = b.now(); if (!r) return NO_REPLY; if (!readReply(b, id, user).next.includes(type)) return { error: "This can't follow from this reply." };
  if (type === 'call' && (!Number.isFinite(dueAt) || !['at', 'day'].includes(when) || dueAt < now - 86_400_000 || dueAt > now + 366 * 86_400_000)) return { error: 'Choose a day and a time.' };
  const c = ofLead(b, r.lead_key), why = 'They answered our email';
  return undoable(b, user, DONE[type], [['replies', r.id]], () => {
    const x = b.next.add({ type, customerId: c, brandId: brandOfReply(b, r), dueAt: type === 'call' ? dueAt : now, when: type === 'call' ? when : 'day', line: 'Answered your email', note: line(words).slice(0, 1000) || null, fill: type === 'sample' ? sampleFill(b, r, b.customers.get(c, user), why) : { why }, user }); if (x.error) return x;
    b.db.prepare('UPDATE replies SET handled_at=COALESCE(handled_at,?) WHERE id=?').run(now, r.id); return { ok: true };
  });
}
