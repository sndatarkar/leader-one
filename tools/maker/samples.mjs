// One sample from start to end: its words, its two pictures, the yes, how it leaves, and what comes after.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { RAJMUDRA } from '../../base/brands.mjs';
import { openEmails, secret } from '../../base/customers.mjs';
import { dataDir, readFiles } from '../../base/email/files.mjs';
import { tidy } from '../../base/text.mjs';
import { settings } from './db.mjs';
import { page } from './looks/looks.mjs';
import { ASK, BODY, FIELDS, fillIn, HEADING, kindLine, LANGUAGES, LIMITS, lookFor, LOOKS, ratingLine, SERVICES, SUBJECT } from './rules.mjs';
import { before, byClaude, decide, decisionOf, draftOf, earlier, fieldsOf, same, TOOL } from './written.mjs';

const CHANGED = { error: 'This was changed meanwhile. Look at it again first.' }, GONE = { error: "Can't find that sample." }, LEFT = { error: 'Too late. This sample has already left.' }, NEVER = { error: 'This customer is on the Never contact list.' };
export const TEAM = { id: -1, role: 'gtm_engineer', active: 1 }; // the whole team sees a sample, so it rests only on what all of them may see
const SIZES = { laptop: { width: 1440, height: 900 }, phone: { width: 390, height: 844, scale: 2 } }, DAY = 86_400_000;
const hash = (s) => crypto.createHash('sha256').update(s).digest('hex'), rowOf = (b, id) => b.db.prepare('SELECT * FROM samples WHERE id=?').get(Number(id) || 0);
export const ofStep = (b, stepId) => b.db.prepare('SELECT * FROM samples WHERE action_id=?').get(stepId);
export const wordsOf = (s) => JSON.parse(s.words_json);
const brandOfStep = (s) => s.brandId ?? RAJMUDRA;
// A sample that answers an email of theirs leaves in that talk: with its subject, and to the address they wrote from. From the step, or null
const talkOf = (step) => (step?.fill.answers ? { answers: step.fill.answers, subject: step.fill.subject, contactId: step.fill.contactId ?? null } : null);
const mine = (b, id, user) => { const s = rowOf(b, id); return s && b.customers.get(s.customer_id, user) && !secret(b, s.customer_id) ? s : null; };
const day = (at) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(at);
// Why Maker can't make this one, or null. It is a plain reminder then
export const notOurs = (b, step) => (secret(b, step.customerId) ? 'Only Prospector may write to this customer' : null);

// ---------- the words ----------
// kept: what Claude or a person wrote. Everything else follows the customer's details and the standard words
function wordsFor(b, { customerId, brandId, look, old = null, subject = '', body = '' }) {
  const c = b.customers.get(customerId, TEAM), kept = old?.kept ?? [], lang = kept.length ? old.lang : LANGUAGES.includes(c.language) ? c.language : 'en', standard = settings(b).words(brandId);
  const saved = (text, max) => (text && text.length <= max ? { text, source: 'Customer details' } : null), phone = c.contacts.find(x => x.kind !== 'email' && !x.wrong)?.value, { rating } = c.facts, rated = rating?.source === 'Google' && ratingLine(lang, rating.value, rating.at);
  const fresh = { heading: { text: HEADING[look][lang], source: 'Standard words' }, line: saved(kindLine(lang, c.kind, c.area), LIMITS.line) ?? saved(c.kind, LIMITS.line), services: [], hours: null, area: saved([...new Set([c.area, c.city].filter(Boolean))].join(', '), LIMITS.area) ?? saved(c.area, LIMITS.area), phone: saved(phone, LIMITS.phone) };
  return { words: { lang, by: old?.by ?? 'standard', kept, name: { text: c.name, source: 'Customer details' }, ...Object.fromEntries(Object.keys(FIELDS).map(k => [k, kept.includes(k) ? old[k] : fresh[k]])), rating: rated ? { text: rated, source: `Google, ${day(rating.at)}` } : null },
    subject: kept.includes('subject') ? subject : tidy(fillIn(standard.subject[lang], c.name), 300), body: kept.includes('body') ? body : fillIn(standard.body[lang], c.name) };
}
// A draft follows what we know now. Other words need other pictures
function sync(b, s) {
  if (whereIs(b, s).state !== 'draft') return s;
  const x = wordsFor(b, { customerId: s.customer_id, brandId: s.brand_id, look: s.look, old: wordsOf(s), subject: s.subject, body: s.body }), json = JSON.stringify(x.words);
  if (json === s.words_json && x.subject === s.subject && x.body === s.body) return s;
  b.db.prepare(`UPDATE samples SET ${CLEAR}, words_json=?, subject=?, body=?, made_from=? WHERE id=?`).run(json, x.subject, x.body, json === s.words_json ? s.made_from : null, s.id); return rowOf(b, s.id);
}
const pageOf = (b, s, sample = true) => page({ look: s.look, words: wordsOf(s), brand: b.brands.own(s.brand_id).name, sample });

// Closed elsewhere, by Done or by joining two customers, but a person still has to say whether it was sent
const loose = (b, s) => !!s && ['approved', 'unsure'].includes(whereIs(b, s).state);

// The sample of a step. The first time it is made here
export function open(b, stepId, user) {
  const step = b.next.get(stepId, user); if (!step || step.tool !== 'maker' || step.type !== 'sample') return { error: "Can't find that job." }; const has = ofStep(b, step.id); if (step.doneAt && !loose(b, has)) return { error: 'This was already done.' };
  const no = notOurs(b, step); if (no) return { error: `${no}.` }; const c = b.customers.get(step.customerId, TEAM); if (!c) return { error: "Can't find that customer." }; if (c.never) return NEVER;
  if (!has) {
    const look = lookFor(c.kind), brandId = brandOfStep(step), x = wordsFor(b, { customerId: c.id, brandId, look });
    b.db.prepare('INSERT INTO samples (action_id,customer_id,brand_id,look,words_json,subject,body,user_id,created_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING').run(step.id, step.customerId, brandId, look, JSON.stringify(x.words), x.subject, x.body, user?.id > 0 ? user.id : null, b.now());
  }
  return { step, s: sync(b, ofStep(b, step.id)) };
}

// ---------- reading ----------
// Where it is. As long as it hasn't really left, a person can change it. A test went to the owner only
export function whereIs(b, s) {
  if (s.state !== 'approved' || !s.email_id) return { state: s.state, error: null };
  const o = b.email.read(s.email_id); return !o || ['back', 'failed'].includes(o.state) || (o.state === 'sent' && o.test) ? { state: 'draft', error: o?.error ?? null } : { state: o.state, error: o.error ?? null, out: o };
}
export function show(b, s, user) {
  const c = b.customers.get(s.customer_id, user), step = b.next.get(s.action_id, user), talk = talkOf(step), brand = b.brands.own(s.brand_id), at = whereIs(b, s), words = wordsOf(s), contacts = openEmails(b, c).filter(x => !x.wrong_at).map(({ id, value, person }) => ({ id, value, person }));
  const why = !brand.mailbox ? `${brand.name} has no mailbox here, so you send the pictures yourself.` : !contacts.length ? 'There is no email address, so you send the pictures yourself.' : null;
  return { id: s.id, state: at.state, how: s.how, error: at.error, look: s.look, words, subject: talk?.subject ?? s.subject, body: s.body, answer: talk && { contactId: contacts.some(x => x.id === talk.contactId) ? talk.contactId : null }, by: words.by, made: s.made_from, step: { id: s.action_id, line: step?.line ?? null, note: step?.note ?? null }, customer: { id: c.id, name: c.name, kind: c.kind, area: c.area }, brand: { id: brand.id, name: brand.name },
    contacts, byHand: !!why, why, test: !b.email.live(s.brand_id), ...(at.state === 'draft' && agentsPart(b, s, words)) };
}
// What the page shows of the agents: who wrote it, what the checker said about exactly these words, and what a person asked to be different
function agentsPart(b, s, words) {
  const comments = b.agents.comments(TOOL, draftOf(s)), ours = words.by === 'claude' && s.agent, all = Object.values(fieldsOf(s)).join('\n'), v = ours ? b.agents.verdict({ tool: TOOL, draft: draftOf(s), words: fieldsOf(s) }) : undefined; // undefined: nobody checks it
  const no = b.hidePeople(all) === all ? null : 'These words hold a phone number or an email address, which the agent never gets. Change them by hand.';
  return { version: s.version, agent: ours ? s.agent : null, check: v && { holds: v.holds, why: v.wrong.map(w => `"${w.quote}". ${w.why}`).join(' ') }, asked: { comments, why: comments[0]?.state === 'waits' ? no ?? b.agents.waits(TOOL, draftOf(s)) : null, no } };
}
export function job(b, stepId, user) { const r = open(b, stepId, user); if (r.error) return r; if (whereIs(b, r.s).state === 'draft') b.agents.opened(decisionOf(b, r.s), user); return show(b, r.s, user); } // a person has it in front of them

// What waits for a person
export function jobs(b, user) {
  const out = [], open = b.next.open({ tool: 'maker', user }).filter(s => s.type === 'sample');
  for (const s of b.db.prepare(`SELECT * FROM samples WHERE state='approved'`).all()) {
    const step = !open.some(o => o.id === s.action_id) && loose(b, s) && b.next.get(s.action_id, user), c = step && b.customers.get(s.customer_id, user); if (c && !c.never) open.push({ ...step, name: c.name });
  }
  for (const step of open) {
    const x = { id: `step-${step.id}`, type: 'sample', customerId: step.customerId, brandId: step.brandId, title: step.name ?? '', line: step.line ?? 'Make a sample', note: step.note, dueAt: step.dueAt, when: step.when }, no = notOurs(b, step), s = !no && ofStep(b, step.id), at = s && whereIs(b, s);
    if (no) out.push({ ...x, reminder: true, why: `${no}, so this is a plain reminder.` });
    else if (!s) out.push({ ...x, mark: 'Make' });
    else if (at.state === 'unsure') out.push({ ...x, mark: 'Check', line: 'Was this email sent? Please check' });
    else if (at.state === 'approved') out.push({ ...x, mark: 'Send', line: 'Approved. Send the two pictures' });
    else if (['draft', 'skipped'].includes(at.state)) out.push({ ...x, mark: at.error ? 'Failed' : wordsOf(s).by === 'claude' ? 'Look' : 'Make', ...(at.error && { line: `It did not go: ${at.error}` }), ...(wordsOf(s).by === 'claude' && { approve: true }) }); // on its way: there is nothing to do
  }
  return out;
}
export function list(b, user) {
  return { rows: b.db.prepare(`SELECT * FROM samples WHERE state<>'skipped' ORDER BY COALESCE(sent_at,created_at) DESC, id DESC LIMIT 200`).all().flatMap(s => { const c = b.customers.get(s.customer_id, user), at = whereIs(b, s); const step = b.next.get(s.action_id, user), over = at.state === 'draft' && (!step || !!step.doneAt); return c && !over && !secret(b, s.customer_id) ? [{ id: s.id, stepId: s.action_id, customerId: c.id, name: c.name, look: s.look, state: at.state, how: s.how, at: s.sent_at ?? s.created_at, client: !c.never && c.brands[s.brand_id]?.status === 'client' }] : []; }) };
}

// ---------- the pictures ----------
const making = new Map(); // two pictures are asked for at once and made once
const fileOf = (b, s, which) => { try { return readFiles(dataDir(b), [JSON.parse(s.files_json)[which]])[0].content; } catch { return null; } }; // missing or changed: made again from the words
export async function picture(b, id, which, user, again = true) {
  let s = Object.hasOwn(SIZES, which) && mine(b, id, user); if (!s) return GONE; s = sync(b, s);
  const LOST = { error: 'This picture is no longer on this PC.' }, fixed = (x) => !['draft', 'approved'].includes(whereIs(b, x).state); // on its way or done: never made again
  const html = pageOf(b, s), mark = hash(html), give = (x) => { const png = fileOf(b, x, which); return png && { src: `data:image/png;base64,${png.toString('base64')}`, made: x.made_from }; };
  if (s.made_from && (whereIs(b, s).state !== 'draft' || s.made_from === mark)) { const had = give(s); if (had) return had; }
  if (fixed(s)) return LOST;
  if (Object.values(b.busy.running()).flat().includes('search')) return { waits: 'Waits for the search' };
  const key = `${b.db.location()} ${s.id} ${mark}`;
  if (!making.has(key)) making.set(key, b.browser.pictures(html, Object.values(SIZES)).finally(() => making.delete(key)));
  let pngs; try { pngs = await making.get(key); } catch (e) { console.error('Maker, pictures:', e); return { error: e.message }; }
  s = mine(b, id, user); if (!s) return GONE; s = sync(b, s); if (fixed(s)) return give(s) ?? LOST;
  if (hash(pageOf(b, s)) !== mark) return again ? picture(b, id, which, user, false) : { error: 'The words were changed meanwhile. Try again.' };
  if (s.made_from !== mark || !fileOf(b, s, which)) store(b, s, mark, pngs);
  return give(rowOf(b, s.id)) ?? { error: 'The pictures could not be saved on this PC. Try again.' };
}
function store(b, s, mark, pngs) {
  const dir = dataDir(b), old = JSON.parse(s.files_json), files = {}; fs.mkdirSync(path.join(dir, 'samples'), { recursive: true });
  for (const [i, which] of Object.keys(SIZES).entries()) { files[which] = { name: `samples/${crypto.randomUUID()}.png`, sha: hash(pngs[i]) }; fs.writeFileSync(path.join(dir, files[which].name), pngs[i]); }
  const other = s.state === 'approved' && s.made_from !== mark; // an update drew it differently: a person looks again
  b.db.prepare(`UPDATE samples SET made_from=?, files_json=?${other ? `, ${CLEAR}` : ''} WHERE id=?`).run(mark, JSON.stringify(files), s.id);
  for (const f of Object.values(old)) fs.rmSync(path.join(dir, f.name), { force: true });
}
// Once a day: pictures that no sample shows any more
export function tidyUp(b) {
  const dir = path.join(dataDir(b), 'samples'); if (!fs.existsSync(dir)) return;
  const used = new Set(b.db.prepare(`SELECT files_json f FROM samples WHERE state<>'skipped'`).all().flatMap(r => Object.values(JSON.parse(r.f)).map(f => path.basename(f.name))));
  for (const f of fs.readdirSync(dir)) if (/^[0-9a-f-]{36}\.png$/.test(f) && !used.has(f)) fs.rmSync(path.join(dir, f), { force: true });
}

// ---------- changing ----------
const CLEAR = `state='draft', approved_by=NULL, approved_at=NULL, approved_for=NULL, email_id=NULL, how=NULL, sent_at=NULL`, no = (error, box) => ({ error, ...(box && { box }) });
// source: where a changed line comes from. Gives the new row's words, or what is wrong and in which box
function changedWords(s, x, by, source) {
  const old = wordsOf(s), words = { ...old, kept: [...old.kept] }, keep = (k) => { words.by = by; if (!words.kept.includes(k)) words.kept.push(k); }, more = {};
  if (x.look !== undefined && !LOOKS.some(l => l.id === x.look)) return no('Choose one of the looks.');
  if (x.words !== undefined && (typeof x.words !== 'object' || !x.words || Array.isArray(x.words))) return no('Write the words as text.');
  for (const [k, name] of Object.entries(FIELDS)) if (x.words?.[k] !== undefined) {
    const given = x.words[k]; if (k === 'services' ? !Array.isArray(given) || given.some(v => typeof v !== 'string') : given !== null && typeof given !== 'string') return no(`${name}: write it as text.`, k);
    if (k === 'services') {
      const all = given.map(v => tidy(v, 500)).filter(Boolean); if (all.length > SERVICES) return no(`Use at most ${SERVICES} services.`, k); if (all.some(v => v.length > LIMITS.service)) return no(`Each service can have ${LIMITS.service} letters.`, k);
      if (JSON.stringify(all) !== JSON.stringify(old.services.map(v => v.text))) { words.services = all.map(text => old.services.find(v => v.text === text) ?? { text, source: source(k, text) }); keep(k); }
    } else {
      const text = tidy(given, 1000); if (text.length > LIMITS[k]) return no(`${name}: use at most ${LIMITS[k]} letters.`, k); if (k === 'heading' && !text) return no('Write a heading.', k);
      if (text !== (old[k]?.text ?? '')) { words[k] = text ? { text, source: source(k, text) } : null; keep(k); }
    }
  }
  for (const [k, name, max] of [['subject', 'Subject', SUBJECT], ['body', 'Email', BODY]]) if (x[k] !== undefined) {
    if (typeof x[k] !== 'string') return no(`${name}: write it as text.`, k); const text = k === 'subject' ? tidy(x[k], 1000) : x[k].replace(/\r\n?/g, '\n').trim();
    if (text === s[k]) continue; if (!text) return no(`${name}: write something first.`, k); if (text.length > max) return no(`${name}: use at most ${max} letters.`, k); more[k] = text; keep(k);
  }
  return { words, look: x.look ?? s.look, subject: more.subject ?? s.subject, body: more.body ?? s.body };
}
function put(b, s, x) {
  const w = wordsFor(b, { customerId: s.customer_id, brandId: s.brand_id, look: x.look, old: x.words, subject: x.subject, body: x.body }), json = JSON.stringify(w.words), same = json === s.words_json && x.look === s.look;
  b.db.prepare(`UPDATE samples SET ${CLEAR}, look=?, words_json=?, subject=?, body=?, made_from=? WHERE id=?`).run(x.look, json, w.subject, w.body, same ? s.made_from : null, s.id); return rowOf(b, s.id);
}
// Any change clears the approval. One that waits to leave is taken back first
// x.version: of the words that the person had in front of them. So words typed into an old text never go over a new one
const BUSY = { error: 'It is being written again now. Stop that first, or wait a moment.' }, NEWER = { error: 'These words were changed meanwhile. Choose which ones you want.', newer: true }, busy = (b, s) => b.agents.comments(TOOL, draftOf(s))[0]?.state === 'working';
// A person has worked on what an agent wrote: from now on it never goes back to the agent by itself
const touch = (b, s) => { if (s.agent) b.db.prepare('UPDATE samples SET touched_at=COALESCE(touched_at,?), back_why=NULL WHERE id=?').run(b.now(), s.id); };
// A person's words raise it too, so the second of two people chooses as well
export const save = (b, ...a) => b.together(() => saveIn(b, ...a)); // read and written in one lock, so nobody comes in between
function saveIn(b, id, x, user) {
  const s = mine(b, id, user); if (!s) return GONE; const at = whereIs(b, s); if (at.state === 'skipped') return { error: 'This sample was skipped.' }; if (!['draft', 'approved', 'waiting'].includes(at.state)) return LEFT;
  if (b.next.get(s.action_id, user)?.doneAt) return { error: 'This job was closed meanwhile. Say whether you sent the pictures, or skip it.' }; if (busy(b, s)) return BUSY; if (x.version != null && x.version !== s.version) return NEWER;
  const w = changedWords(s, x, 'person', () => `Typed by ${user.name ?? 'a person'}, ${day(b.now())}`); if (w.error) return w;
  if (at.out) { const r = b.email.takeBack(at.out.id); if (r.error) return LEFT; }
  const n = put(b, s, w); if (['words_json', 'subject', 'body'].some(k => n[k] !== s[k])) mark(b, s.id, { version: s.version + 1 }); touch(b, s); return show(b, rowOf(b, s.id), user);
}
const OWN = ['heading', 'line', 'services', 'subject', 'body'], mark = (b, id, d) => b.db.prepare(`UPDATE samples SET ${Object.keys(d).map(k => `${k}=?`)} WHERE id=?`).run(...Object.values(d), id);
// What Claude wrote. Never over a person's words, and never over a yes
export function write(b, stepId, x, task) {
  const r = open(b, stepId, TEAM); if (r.error) return r; if (whereIs(b, r.s).state !== 'draft' || wordsOf(r.s).by === 'person') return { error: 'A person is working on this sample already. Leave it out.' };
  const w = changedWords(r.s, x, 'claude', x.source); if (w.error) return w; w.words.by = 'claude'; w.words.kept = OWN; mark(b, r.s.id, byClaude(r.s, fieldsOf(put(b, r.s, w)), task, false)); return { ok: true };
}
// Written again because a person asked for something different, also over their own words. f: the fields by name
export function writeAgain(b, s, f, task) {
  const w = changedWords(s, { words: { heading: f.heading, line: f.line, services: f.services.split('\n') }, subject: f.subject, body: f.email }, 'claude', () => 'Claude, after a comment'); if (w.error) return w;
  w.words.by = 'claude'; w.words.kept = [...new Set([...w.words.kept, ...OWN])]; mark(b, s.id, { ...byClaude(s, fieldsOf(put(b, s, w)), task, true), touched_at: s.touched_at ?? b.now() }); return { ok: true };
}
// The words from before come back with their sources and their writer. Taken back, the new ones do
export function earlierWords(b, s, f) {
  const old = before(s); if (!old || !same(old.fields, f)) return { error: 'The earlier words are not there any more.' };
  put(b, s, { words: { ...wordsOf(s), ...old.words }, look: s.look, subject: f.subject, body: f.email }); mark(b, s.id, { ...earlier(s), touched_at: s.touched_at ?? b.now(), back_why: null }); return { ok: true };
}
// A sample that a person may still change, by its id: { s, c, step }, or null. It only reads
export function openSample(b, id) {
  const s = mine(b, id, TEAM), step = s && b.next.get(s.action_id, TEAM), c = s && b.customers.get(s.customer_id, TEAM); return c && !c.never && step && !step.doneAt && whereIs(b, s).state === 'draft' ? { s, c, step } : null;
}

// ---------- the yes, and leaving ----------
const KEPT = ['state', 'approved_by', 'approved_at', 'approved_for', 'email_id', 'sent_at', 'how'];
// Undo puts Maker's own row back as it was, unless someone or the sender changed it since. The base does the same for the customer
function undoable(b, user, id, work, back = () => null) {
  const before = rowOf(b, id); let after;
  const r = b.undo.around(user, () => { try { const x = work(); after = rowOf(b, id); return x; } catch (e) { if ((e.errcode & 255) === 19 && /never contact/.test(e.message)) return NEVER; throw e; } }, () => {
    const now = rowOf(b, id); if (!now || KEPT.some(k => now[k] !== after[k])) return { error: 'Too late to undo. This was changed again since.' };
    const late = back(); if (late?.error) return late;
    b.db.prepare(`UPDATE samples SET ${KEPT.map(k => `${k}=?`)} WHERE id=?`).run(...KEPT.map(k => before[k]), id);
  });
  return r.error ? r : { ok: true, said: r.said, undo: r.undo };
}
// made, subject, body: what the person saw. Anything else is looked at again first
export function approve(b, id, { made, contactId, byHand, subject, body }, user) {
  let s = mine(b, id, user); if (!s) return GONE; const { state } = whereIs(b, s); if (state !== 'draft') return { error: `This sample was ${state === 'skipped' ? 'skipped' : 'approved'} already.` }; if (busy(b, s)) return BUSY; s = sync(b, s);
  const c = b.customers.get(s.customer_id, user); if (c.never) return NEVER;
  const step = b.next.get(s.action_id, user); if (!step || step.doneAt) return { error: 'This was already done.' };
  // the same customer can have two jobs, after two entries were joined
  for (const o of b.db.prepare(`SELECT * FROM samples WHERE id<>? AND brand_id=? AND state IN ('approved','sent') AND customer_id IN (SELECT value FROM json_each(?))`).all(s.id, s.brand_id, JSON.stringify(c.ids))) {
    if (o.state === 'sent' ? o.sent_at >= step.madeAt : whereIs(b, o).state !== 'draft') return { error: o.state === 'sent' ? 'They got another sample since this was planned. Skip this one.' : 'Another sample for them is approved already. Skip this one.' };
  }
  if (!s.made_from || made !== s.made_from || hash(pageOf(b, s)) !== made) return { error: 'Something was changed since these pictures were made. Look at the new ones first.' };
  const talk = talkOf(step), head = talk?.subject ?? s.subject;
  if (!byHand && (subject !== head || body !== s.body)) return { error: 'The email was changed since. Read it again first.' };
  const files = JSON.parse(s.files_json); if (Object.keys(SIZES).some(k => !fileOf(b, s, k))) return { error: 'A picture is missing. Load this page again.' }; let sent;
  // Still what the person looked at. Asked inside the lock: the agent, or the app in Claude, may have been quicker
  const still = () => { const n = rowOf(b, s.id); return !!n && ['state', 'version', 'look', 'words_json', 'subject', 'body', 'made_from', 'files_json', 'email_id'].every(k => n[k] === s[k]); };
  if (!b.together(() => still() && (touch(b, s), true))) return CHANGED; // also after Undo: a person has read it
  return undoable(b, user, s.id, () => {
    if (!still()) return CHANGED; if (!byHand) { sent = b.email.queue({ tool: 'maker', ref: `sample-${s.id}`, customerId: s.customer_id, contactId, brandId: s.brand_id, subject: head, body: s.body, inReplyTo: talk?.answers ?? null, files: Object.keys(SIZES).map(k => ({ name: files[k].name, as: `Sample, ${k}.png` })), approvedBy: user }); if (sent.error) return sent; }
    b.db.prepare(`UPDATE samples SET state='approved', approved_by=?, approved_at=?, approved_for=made_from, email_id=?, how=? WHERE id=?`).run(user.id, b.now(), sent?.id ?? null, byHand ? 'by hand' : 'email', s.id);
    if (byHand) b.log({ userId: user.id, action: 'approved', detail: { list: 'samples', sample: s.id } }); // the email writes its own line
    const d = decide(b, decisionOf(b, s), { result: 'approved' }, user); if (d.error) return d;
    return { said: byHand ? 'Approved. Now send the two pictures' : 'Approved. It leaves soon' };
  }, () => (sent ? b.email.takeBack(sent.id) : null));
}
export function skip(b, id, reason, user) {
  const s = mine(b, id, user); if (!s) return GONE; const why = tidy(reason) || 'other'; if (!['draft', 'approved'].includes(whereIs(b, s).state)) return LEFT;
  return undoable(b, user, s.id, () => { const d = decide(b, decisionOf(b, s), { result: 'skipped', reason: 'customer' }, user); if (d.error) return d; b.db.prepare(`UPDATE samples SET state='skipped' WHERE id=?`).run(s.id); const step = b.next.get(s.action_id, user); if (step && !step.doneAt) b.next.done(step.id, `skipped: ${why}`, user); return { said: 'Skipped' }; });
}
export function sentByHand(b, id, user) {
  const s = mine(b, id, user); if (!s) return GONE; if (s.state !== 'approved' || s.email_id) return { error: s.state === 'sent' ? 'This was saved as sent already.' : 'Approve the pictures first.' };
  return undoable(b, user, s.id, () => {
    b.db.prepare(`UPDATE samples SET state='sent', sent_at=? WHERE id=?`).run(b.now(), s.id);
    if (b.customers.get(s.customer_id, user).brands[s.brand_id].status === 'new') { const r = b.customers.setStatus(s.customer_id, s.brand_id, 'contacted', user, { tool: 'maker' }); if (r.error) return r; } // an email does this by itself
    after(b, s, user); return { said: 'Saved as sent' };
  });
}
// The step is done, the history says so, and some days later someone asks whether they saw it
function after(b, s, user) {
  const step = b.next.get(s.action_id, user); if (step && !step.doneAt) b.next.done(step.id, 'sample sent', user);
  b.history.add({ customerId: s.customer_id, brandId: s.brand_id, tool: 'maker', what: 'sample_sent', text: `Two pictures. ${LOOKS.find(l => l.id === s.look).name}`, user: { id: s.approved_by } });
  const c = b.customers.get(s.customer_id, TEAM), known = c.brands[s.brand_id], brand = b.brands.own(s.brand_id), { lang } = wordsOf(s), LINE = 'Ask if they saw the sample'; if (c.never || known.status === 'lost') return;
  const type = known.talked && brand.calls && c.contacts.some(x => x.kind !== 'email' && !x.wrong) ? 'call' : 'email'; if (type === 'email' && known.emailsStopped) return;
  const had = b.next.open({ user: TEAM }).find(x => x.type === type && !x.ref && x.brandId === s.brand_id && c.ids.includes(x.customerId)); // open already: only the note is added
  b.next.add({ type, customerId: c.id, brandId: s.brand_id, note: had ? LINE : null, line: LINE, user, ...(had ? { dueAt: had.dueAt, when: had.when } : { dueAt: b.now() + settings(b).days * DAY, when: 'day', fill: type === 'call' ? { why: 'We sent them a sample' } : { subject: ASK[lang].subject, body: fillIn(ASK[lang].body, c.name) } }) });
}
// Once its email really left
export function closeSent(b) {
  for (const s of b.db.prepare(`SELECT * FROM samples WHERE state='approved' AND email_id IS NOT NULL`).all()) {
    try {
      const at = whereIs(b, s); if (at.state === 'sent') b.together(() => { b.db.prepare(`UPDATE samples SET state='sent', sent_at=? WHERE id=?`).run(at.out.sent_at, s.id); after(b, s, null); });
    } catch (e) { console.error(`Maker, sample ${s.id}:`, e); } // the others go on
  }
}
export function settle(b, id, wasSent, user) {
  if (typeof wasSent !== 'boolean') return { error: 'Say whether it was sent.' }; const s = mine(b, id, user), at = s && whereIs(b, s); if (!s) return GONE; if (at.state !== 'unsure') return { error: "This email doesn't need checking." };
  const r = b.email.settle(at.out.id, wasSent, user); if (r.error) return r; closeSent(b); return { ok: true, said: wasSent ? 'Saved as sent' : 'Saved as not sent. You can approve it again' };
}
// The page itself, without the "Sample" line, to start the real website from
export function exportPage(b, id, user) {
  const s = mine(b, id, user); if (!s) return GONE; const c = b.customers.get(s.customer_id, user); if (c.never) return NEVER; if (c.brands[s.brand_id].status !== 'client') return { error: 'Only for a client. Until then a page without the "Sample" line could pass for theirs.' };
  const folder = path.resolve(dataDir(b), 'websites', crypto.randomUUID()); fs.mkdirSync(folder, { recursive: true }); fs.writeFileSync(path.join(folder, 'index.html'), pageOf(b, s, false)); return { ok: true, said: 'Page saved', folder };
}
