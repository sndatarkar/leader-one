// One report from start to end: when it is due, its numbers, its words, the yes, and how it leaves.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { openEmails, secret } from '../../base/customers.mjs';
import { dataDir, readFiles, tidyPdfs } from '../../base/email/files.mjs';
import { tidy } from '../../base/text.mjs';
import { settings } from './db.mjs';
import { page, withFonts } from './page.mjs';
import { BODY, EMAIL, EXTRAS, fillIn, firstOf, LANGUAGES, latestDue, LIMITS, longDay, monthKey, newestOf, nextDue, NUMBERS, SUBJECT } from './rules.mjs';
import { before, byClaude, decide, decisionOf, draftOf, earlier, fieldsOf, same, taken, TOOL, waiting } from './written.mjs';

const GONE = { error: "Can't find that report." }, LEFT = { error: 'Too late. This report has already left.' }, NEVER = { error: 'This customer is on the Never contact list.' }, CHANGED = { error: 'Something was changed since you read it. Read the page again first.' };
const TWICE = { error: 'They have a report for this month already.' }, LATE = { error: 'Too late to undo. This was changed again since.' };
export const mayWrite = (b, user) => user.role === 'owner' || settings(b).teamWrites; // also who comments on what Claude offers
export const TEAM = { id: -1, role: 'gtm_engineer', active: 1 }; // the whole team sees a report, so it rests only on what all of them may see
const DAY = 86_400_000, TRY = 7 * DAY, hash = (s) => crypto.createHash('sha256').update(s).digest('hex'), IN = '(SELECT value FROM json_each(?))';
const CLEAR = `state='draft', approved_by=NULL, approved_at=NULL, approved_for=NULL, made_from=NULL, file=NULL, email_id=NULL, how=NULL, sent_at=NULL`;
export const rowOf = (b, id) => b.db.prepare('SELECT * FROM reports WHERE id=?').get(Number(id) || 0), ofStep = (b, stepId) => b.db.prepare('SELECT * FROM reports WHERE action_id=?').get(stepId);
const mine = (b, id, user) => { const s = rowOf(b, id); return s && b.customers.get(s.customer_id, user) && !secret(b, s.customer_id) ? s : null; };
const idsOf = (b, id) => JSON.stringify(b.customers.get(id, TEAM)?.ids ?? [id]); // two entries that were joined are one client
const clientRow = (b, id, brandId) => b.db.prepare(`SELECT * FROM report_clients WHERE brand_id=? AND customer_id IN ${IN} ORDER BY stopped_at IS NOT NULL, since`).get(brandId, idsOf(b, id));
const lastSent = (b, id, brandId) => b.db.prepare(`SELECT * FROM reports WHERE brand_id=? AND state='sent' AND customer_id IN ${IN} ORDER BY sent_at DESC, id DESC`).get(brandId, idsOf(b, id));
// A draft whose job was closed is dead: it doesn't use up its month. One closed after the day counts for the app, because a person said it is done
const dead = (b, s) => s.state === 'draft' && !!b.next.get(s.action_id, TEAM)?.doneAt;
const inMonth = (b, id, brandId, month, { skipped = false, due = Infinity } = {}) => b.db.prepare(`SELECT * FROM reports WHERE brand_id=? AND month=? AND customer_id IN ${IN}`).all(brandId, month, idsOf(b, id)).some(s => (skipped || s.state !== 'skipped') && (!dead(b, s) || s.created_at >= due));
// Why Reporter can't make this one, or null. It is a plain reminder then
export const notOurs = (b, step) => (secret(b, step.customerId) ? 'Only Prospector may write to this customer' : step.brandId == null ? 'No brand was chosen' : null);
export const langOf = (c) => (LANGUAGES.includes(c.language) ? c.language : 'en');

// ---------- a new one ----------
// The lines typed last month come back with last month's number, so only the new one is missing
function begin(b, step, user, month) {
  if (inMonth(b, step.customerId, step.brandId, month)) return TWICE;
  const last = lastSent(b, step.customerId, step.brandId), extras = last ? JSON.parse(last.extra_json).map(x => ({ name: x.name, last: x.now, now: '', from: x.from })) : [];
  for (const s of b.db.prepare(`SELECT * FROM reports WHERE brand_id=? AND month=? AND state='draft' AND customer_id IN ${IN}`).all(step.brandId, month, idsOf(b, step.customerId))) if (dead(b, s)) b.db.prepare(`UPDATE reports SET state='skipped' WHERE id=?`).run(s.id);
  b.db.prepare('INSERT INTO reports (action_id,customer_id,brand_id,month,extra_json,user_id,created_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT DO NOTHING').run(step.id, step.customerId, step.brandId, month, JSON.stringify(extras), user?.id > 0 ? user.id : null, b.now()); return ofStep(b, step.id) ?? TWICE;
}
const loose = (b, s) => !!s && ['approved', 'unsure'].includes(whereIs(b, s).state); // its step was closed elsewhere, but a person still has to say whether it was sent
export function open(b, stepId, user) {
  const step = b.next.get(stepId, user); if (!step || step.tool !== 'reporter' || step.type !== 'report') return { error: "Can't find that job." }; const has = ofStep(b, step.id); if (step.doneAt && !loose(b, has)) return { error: 'This was already done.' };
  const no = notOurs(b, step); if (no) return { error: `${no}.` }; const c = b.customers.get(step.customerId, TEAM); if (!c) return { error: "Can't find that customer." }; if (c.never) return NEVER;
  const s = has ?? begin(b, step, user, monthKey(b.now())); return s.error ? s : { step, s };
}
export function job(b, stepId, user) { const r = open(b, stepId, user); if (r.error) return r; if (whereIs(b, r.s).state === 'draft' && waiting(r.s)) b.agents.opened(decisionOf(b, r.s), user); return show(b, r.s, user); } // a person has it in front of them

// ---------- the numbers ----------
async function lookUp(b, customerId) {
  if (b.outside.checksOff) return { rating: 'Not checked: checks are switched off.', reviews: 'Not checked: checks are switched off.', website: 'Not checked: checks are switched off.' };
  const g = await b.look.google(customerId), w = await b.look.website(customerId); b.numbers.save(customerId, { ...(!g.error && { rating: g.rating, reviews: g.reviews }), ...(!w.error && { website: w.website }) });
  return { rating: g.error, reviews: g.error, website: w.error };
}
// first: on the first day. last: what the last report said. now: a look of today, what a person typed, or "not checked" with what was known before
function numbersFor(b, s, why = {}) {
  const now = b.now(), rc = clientRow(b, s.customer_id, s.brand_id), all = b.numbers.of(s.customer_id, TEAM), last = lastSent(b, s.customer_id, s.brand_id), sent = last && JSON.parse(last.numbers_json), old = s.numbers_json && JSON.parse(s.numbers_json), since = rc?.since ?? null, then = sent && sent.to >= (since ?? 0) ? sent : null; // a report from before they left and came back is not the last one
  return { from: then?.to ?? since, to: now, ...Object.fromEntries(NUMBERS.map(k => {
    const newest = newestOf(all, k), typed = old?.[k].now.typed ? old[k].now : null, fresh = !why[k] && newest && newest.at > now - DAY && newest.at >= (typed?.at ?? 0) ? newest : typed;
    return [k, { first: firstOf(all, k, since ?? s.created_at), last: then ? then[k].now : null, now: fresh ?? { value: null, at: now, known: newest, why: why[k] ?? null } }];
  })) };
}
const looking = new Map(); // asked for twice at once, looked once
export async function look(b, id, user) {
  const s = mine(b, id, user); if (!s) return GONE; if (whereIs(b, s).state !== 'draft') return LEFT; const key = `${b.db.location()} ${s.id}`;
  if (!looking.has(key)) looking.set(key, lookUp(b, s.customer_id).finally(() => looking.delete(key)));
  const why = await looking.get(key), x = rowOf(b, s.id); if (!x) return GONE; if (whereIs(b, x).state !== 'draft') return LEFT; // approved meanwhile, with the numbers that person saw
  b.db.prepare(`UPDATE reports SET ${CLEAR}, numbers_json=? WHERE id=?`).run(JSON.stringify(numbersFor(b, x, why)), x.id); return show(b, rowOf(b, x.id), user);
}

// ---------- every month ----------
// Once an hour. Starts who became a client, looks at the first numbers, and makes the report that is due. One at a time
export async function month(b) {
  const { hour } = settings(b), failed = (what, e) => console.error(`Reporter, ${what}:`, e); // the others go on
  for (const x of b.customers.clients(TEAM)) {
    try {
      const now = b.now(); let rc = clientRow(b, x.id, x.brandId); if (!rc && x.since == null) continue; // a client from before: someone presses Start reports
      if (!rc || ((x.since ?? 0) > rc.since && (x.lostAt ?? 0) > rc.since)) { // new, or they left and came back. A corrected status is neither
        if (rc && rc.customer_id !== x.id) b.db.prepare('DELETE FROM report_clients WHERE customer_id=? AND brand_id=?').run(rc.customer_id, x.brandId);
        b.db.prepare(`INSERT INTO report_clients (customer_id,brand_id,since,started_at) VALUES (?1,?2,?3,?3) ON CONFLICT DO UPDATE SET since=?3, started_at=?3, looked_at=NULL, stopped_at=CASE WHEN stopped_at>?3 THEN stopped_at END`).run(x.id, x.brandId, x.since); rc = clientRow(b, x.id, x.brandId);
      }
      if (rc.stopped_at) continue;
      if (now - rc.since < TRY && now - (rc.looked_at ?? 0) >= DAY && NUMBERS.some(k => !firstOf(b.numbers.of(x.id, TEAM), k, rc.since))) { b.db.prepare('UPDATE report_clients SET looked_at=? WHERE customer_id=? AND brand_id=?').run(now, rc.customer_id, rc.brand_id); await lookUp(b, x.id); }
      if (clientRow(b, x.id, x.brandId)?.stopped_at) continue; // while we looked
      const due = latestDue(rc.since, b.now(), hour), key = due && monthKey(due);
      if (!due || due <= rc.started_at || inMonth(b, x.id, x.brandId, key, { skipped: true, due })) continue;
      b.together(() => {
        const r = b.next.add({ type: 'report', customerId: x.id, brandId: x.brandId, dueAt: due, when: 'day', line: 'Monthly report', user: null }); if (r.error) return;
        const had = ofStep(b, r.id); if (!had) begin(b, b.next.get(r.id, TEAM), null, key);
        else if (whereIs(b, had).state === 'draft') b.db.prepare(`UPDATE reports SET ${CLEAR}, month=?, created_at=?, numbers_json=NULL, touched_at=NULL, written_json=json_remove(written_json,'$.taken') WHERE id=?`).run(key, b.now(), had.id); // nobody finished last month's: the words stay, the numbers are looked at again
      });
    } catch (e) { failed(`client ${x.id}`, e); }
  }
  for (const s of b.db.prepare(`SELECT id, action_id FROM reports WHERE state='draft' AND numbers_json IS NULL`).all()) try { const step = b.next.get(s.action_id, TEAM); if (step && !step.doneAt) await look(b, s.id, TEAM); } catch (e) { failed(`report ${s.id}`, e); }
}

// ---------- reading ----------
// Where it is. As long as it hasn't really left, a person can change it. A test went to the owner only
export function whereIs(b, s) {
  if (s.state !== 'approved' || !s.email_id) return { state: s.state, error: null };
  const o = b.email.read(s.email_id); return !o || ['back', 'failed'].includes(o.state) || (o.state === 'sent' && o.test) ? { state: 'draft', error: o?.error ?? null } : { state: o.state, error: o.error ?? null, out: o };
}
const pageOf = (b, s) => { const c = b.customers.get(s.customer_id, TEAM), brand = b.brands.own(s.brand_id); return page({ lang: langOf(c), brand, logo: b.brands.logo(s.brand_id), name: c.name, did: s.did, next: s.next, extras: JSON.parse(s.extra_json), numbers: JSON.parse(s.numbers_json) }); };
const letter = (s, lang, who, name = who.replace(/\[/g, '(').replace(/\]/g, ')')) => ({ // an email with [ ] in it looks unfinished, and is refused
  subject: s.subject ?? tidy(fillIn(EMAIL[lang].subject, name), SUBJECT), body: s.body ?? fillIn(EMAIL[lang].body, name) });
export function show(b, s, user) {
  const c = b.customers.get(s.customer_id, user), lang = langOf(b.customers.get(s.customer_id, TEAM)), step = b.next.get(s.action_id, user), brand = b.brands.own(s.brand_id), at = whereIs(b, s), contacts = openEmails(b, c).filter(x => !x.wrong_at).map(({ id, value, person }) => ({ id, value, person })), last = lastSent(b, s.customer_id, s.brand_id), html = s.numbers_json && pageOf(b, s);
  const why = !brand.mailbox ? `${brand.name} has no mailbox here, so you get a file to send yourself.` : !contacts.length ? 'No email address, so you get a file to send yourself.' : null, said = s.claude_json && JSON.parse(s.claude_json);
  return { id: s.id, state: at.state, how: s.how, sentAt: s.sent_at, error: at.error, did: s.did, next: s.next, extras: JSON.parse(s.extra_json), numbers: s.numbers_json && JSON.parse(s.numbers_json), html: html && withFonts(html), made: html && hash(html), ...letter(s, lang, c.name), lang, step: { id: s.action_id, line: step?.line ?? null, note: step?.note ?? null },
    customer: { id: c.id, name: c.name }, brand: { id: brand.id, name: brand.name }, contacts, byHand: !!why, why, test: !b.email.live(s.brand_id), claude: said && (said.did !== s.did || said.next !== s.next) ? { did: said.did, next: said.next, ...(at.state === 'draft' && agentsPart(b, s, said)) } : null, promised: last && last.id !== s.id && last.next ? last.next : null,
    may: { approve: user.role === 'owner', write: mayWrite(b, user) } };
}
// What the page shows of the agents: who wrote the words that are offered, what the checker said about exactly these, and what a person asked to be different
function agentsPart(b, s, said) {
  const comments = b.agents.comments(TOOL, draftOf(s)), v = s.agent ? b.agents.verdict({ tool: TOOL, draft: draftOf(s), words: fieldsOf(said) }) : undefined; // undefined: nobody checks it
  return { version: s.version, agent: s.agent, check: v && { holds: v.holds, why: v.wrong.map(w => `"${w.quote}". ${w.why}`).join(' ') }, asked: { comments, why: comments[0]?.state === 'waits' ? b.agents.waits(TOOL, draftOf(s)) : null, no: null } };
}
// What waits for a person
export function jobs(b, user) {
  const out = [], open = b.next.open({ tool: 'reporter', user }).filter(s => s.type === 'report'), owner = user.role === 'owner';
  for (const s of b.db.prepare(`SELECT * FROM reports WHERE state='approved'`).all()) { const step = !open.some(o => o.id === s.action_id) && loose(b, s) && b.next.get(s.action_id, user), c = step && b.customers.get(s.customer_id, user); if (c && !c.never) open.push({ ...step, name: c.name }); }
  for (const step of open) {
    const x = { id: `step-${step.id}`, type: 'report', customerId: step.customerId, brandId: step.brandId, title: step.name ?? '', line: step.line ?? 'Make a report', note: step.note, dueAt: step.dueAt, when: step.when }, no = notOurs(b, step), s = !no && ofStep(b, step.id), at = s && whereIs(b, s);
    if (no || (!s && inMonth(b, step.customerId, step.brandId, monthKey(b.now())))) out.push({ ...x, reminder: true, why: `${no ?? 'They have a report for this month already'}, so this is a plain reminder.` });
    else if (!s) out.push({ ...x, mark: 'Make' });
    else if (at.state === 'unsure') out.push({ ...x, mark: 'Check', line: 'Was this email sent? Please check' });
    else if (at.state === 'approved') out.push({ ...x, mark: 'Send', line: 'Approved. Send the PDF' });
    else if (['draft', 'skipped'].includes(at.state)) out.push({ ...x, mark: at.error ? 'Failed' : !s.did ? 'Make' : owner ? 'Look' : 'Wait', ...(at.error ? { line: `It did not go: ${at.error}` } : s.did && !owner && { line: 'Waits for the owner' }), ...(s.did && owner && { approve: true }) }); // on its way: there is nothing to do
  }
  return out;
}
export function clients(b, user) {
  const { hour } = settings(b), now = b.now();
  return { rows: b.customers.clients(TEAM).map(x => {
    const rc = clientRow(b, x.id, x.brandId), last = lastSent(b, x.id, x.brandId), since = rc?.since ?? x.since, on = rc ? !rc.stopped_at : x.since != null; let next = on ? nextDue(since, now, hour) : null; while (next && inMonth(b, x.id, x.brandId, monthKey(next), { skipped: true, due: next })) next = nextDue(since, next, hour);
    return { id: x.id, name: x.name, brandId: x.brandId, brand: b.brands.own(x.brandId).name, state: on ? 'on' : rc ? 'stopped' : 'off', since: on ? since : null, next, last: last ? { id: last.id, at: last.sent_at, how: last.how, file: !!last.file } : null };
  }) };
}
export function pdf(b, id, user) {
  const s = mine(b, id, user); if (!s) return GONE; if (!s.file || whereIs(b, s).state === 'draft') return { error: 'There is a PDF once the report is approved.' };
  try { return { src: `data:application/pdf;base64,${readFiles(dataDir(b), [JSON.parse(s.file)])[0].content.toString('base64')}`, name: `${b.customers.get(s.customer_id, user).name}, ${longDay(JSON.parse(s.numbers_json).to)}.pdf`.replace(/[\\/:*?"<>|\r\n]/g, ' ') }; } catch { return { error: 'This PDF is no longer on this PC.' }; }
}

// ---------- changing ----------
const no = (error, box) => ({ error, ...(box && { box }) }), long = (v) => v.replace(/\r\n?/g, '\n').trim(), DATE = /^\d{4}-\d{2}-\d{2}$/;
function changed(b, s, x, user) {
  const c = b.customers.get(s.customer_id, TEAM), was = letter(s, langOf(c), c.name), out = {};
  for (const [k, name, max] of [['did', 'What we did', LIMITS.did], ['next', 'What comes next', LIMITS.next], ['subject', 'Subject', SUBJECT], ['body', 'Email', BODY]]) if (x[k] !== undefined) {
    if (typeof x[k] !== 'string') return no(`${name}: write it as text.`, k); const v = k === 'subject' ? tidy(x[k], 1000) : long(x[k]); if (v.length > max) return no(`${name}: use at most ${max} letters.`, k);
    if (was[k] !== undefined) { if (!v) return no(`${name}: write something first.`, k); if (v !== was[k]) out[k] = v; } else out[k] = v;
  }
  if (x.extras !== undefined) {
    if (!Array.isArray(x.extras) || x.extras.length > EXTRAS) return no(`Use at most ${EXTRAS} other numbers.`, 'extras'); const all = [];
    for (const e of x.extras) {
      const line = Object.fromEntries(['name', 'last', 'now', 'from'].map(k => [k, tidy(typeof e?.[k] === 'string' ? e[k] : '', 200)])); if (!Object.values(line).some(Boolean)) continue;
      if (!line.name) return no('Give each of the other numbers a name.', 'extras'); const over = [['name', LIMITS.name], ['last', LIMITS.value], ['now', LIMITS.value], ['from', LIMITS.from]].find(([k, max]) => line[k].length > max); if (over) return no(`${line.name.slice(0, 40)}: use at most ${over[1]} letters.`, 'extras'); all.push(line);
    }
    out.extra_json = JSON.stringify(all);
  }
  if (x.typed !== undefined) {
    if (!s.numbers_json) return no('The numbers are still being checked. Try again in a minute.', 'typed'); const t = x.typed ?? {}, numbers = JSON.parse(s.numbers_json), now = b.now(), today = longDay(now), on = DATE.test(t.on) ? Date.parse(`${t.on}T12:00+05:30`) : NaN, at = longDay(on || 0) === today ? now : on;
    if (!Number.isFinite(at) || at > now || at < now - 31 * DAY) return no('Choose the day you looked, in the last month.', 'typed');
    const rating = String(t.rating ?? '').trim().replace(',', '.'), reviews = String(t.reviews ?? '').trim().replace(/,/g, ''); if (!rating && !reviews) return no('Type the rating or the number of reviews.', 'typed');
    if (rating && !(/^\d(\.\d)?$/.test(rating) && +rating >= 1 && +rating <= 5)) return no('A Google rating is from 1 to 5, such as 4.4.', 'typed'); if (reviews && !/^\d{1,7}$/.test(reviews)) return no('Type the number of reviews in digits.', 'typed');
    const all = b.numbers.of(s.customer_id, TEAM); for (const [k, v] of [['rating', rating], ['reviews', reviews]]) { const newest = v && newestOf(all, k); if (newest?.at > at) return no(`There is a newer number, from ${longDay(newest.at)}. Choose the day you looked, if that was later.`, 'typed'); }
    for (const [k, v] of [['rating', rating], ['reviews', reviews]]) if (v) numbers[k].now = { value: Number(v), at, typed: user.name ?? 'a person' };
    out.numbers_json = JSON.stringify(numbers);
  }
  return out;
}
// was: what stood in each box when the person began to type in it. So their words never go over another's that they haven't seen.
// Not the version of the row: that counts what Claude offers, and an offer never changes a person's words
const NEWER = { error: 'Somebody changed this meanwhile. Choose which words you want.', newer: true };
function overwrites(b, s, x) {
  if (!x.was || typeof x.was !== 'object') return false; const now = { did: s.did, next: s.next, ...letter(s, langOf(b.customers.get(s.customer_id, TEAM)), b.customers.get(s.customer_id, TEAM).name), extras: s.extra_json }, text = (k, v) => (k === 'extras' ? JSON.stringify(v) : v);
  return ['did', 'next', 'subject', 'body', 'extras'].some(k => x[k] !== undefined && x.was[k] !== undefined && text(k, x.was[k]) !== now[k] && text(k, x[k]) !== now[k]);
}
// Any change clears the approval. One that waits to leave is taken back first
export const save = (b, ...a) => b.together(() => saveIn(b, ...a)); // read and written in one lock, so nobody comes in between
function saveIn(b, id, x, user) {
  const s = mine(b, id, user); if (!s) return GONE; if (!mayWrite(b, user)) return { error: 'Only the owner writes the reports.' }; const at = whereIs(b, s); if (at.state === 'skipped') return { error: 'This report was skipped.' }; if (!['draft', 'approved', 'waiting'].includes(at.state)) return LEFT;
  if (b.next.get(s.action_id, user)?.doneAt) return { error: 'This job was closed meanwhile. Say whether you sent the PDF, or skip it.' }; if (overwrites(b, s, x)) return NEWER;
  const out = changed(b, s, x, user); if (out.error) return out; const keys = Object.keys(out).filter(k => out[k] !== s[k]); if (!keys.length) return show(b, s, user);
  if (at.out && b.email.takeBack(at.out.id).error) return LEFT;
  b.db.prepare(`UPDATE reports SET ${CLEAR}, ${keys.map(k => `${k}=?`)} WHERE id=?`).run(...keys.map(k => out[k]), s.id); const now = rowOf(b, s.id), had = s.claude_json && JSON.parse(s.claude_json);
  if (had && !same(had, s) && same(had, now)) { b.agents.close({ tool: TOOL, ref: draftOf(s) }); set(b, s.id, { touched_at: s.touched_at ?? b.now(), back_why: null, written_json: taken(s) }); } // a person uses them, so the agent is done with this report
  return show(b, rowOf(b, s.id), user);
}
const set = (b, id, d) => b.db.prepare(`UPDATE reports SET ${Object.keys(d).map(k => `${k}=?`)} WHERE id=?`).run(...Object.values(d), id);
// What Claude wrote is only offered next to the person's words, which it never changes. comment: a person asked for something different
export function offer(b, id, words, task, comment = false) {
  const s = rowOf(b, id); if (!s || whereIs(b, s).state !== 'draft') return { error: 'This report is not on the list any more. Leave it out.' };
  set(b, s.id, { ...byClaude(s, words, task, comment), ...(comment && { touched_at: s.touched_at ?? b.now() }) }); return { ok: true };
}
export function earlierOffer(b, s, f) { const old = before(s); if (!old?.offer || !same(old.offer, f)) return { error: 'The earlier words are not there any more.' }; set(b, s.id, { ...earlier(s), touched_at: s.touched_at ?? b.now(), back_why: null }); return { ok: true }; }
// A report with words of Claude that wait beside the person's, by its id: { s, c, step }, or null
export function openOffer(b, id) {
  const s = mine(b, id, TEAM), step = s && b.next.get(s.action_id, TEAM), c = s && b.customers.get(s.customer_id, TEAM); return c && !c.never && step && !step.doneAt && whereIs(b, s).state === 'draft' && waiting(s) ? { s, c, step } : null;
}

// ---------- the yes, and leaving ----------
// Undo puts Reporter's own rows of this customer back as they were, unless someone changed them since. The base does the same for the customer
const ROWS = { reports: ['id'], report_clients: ['customer_id', 'brand_id'] };
function rowsOf(b, id) { const ids = idsOf(b, id), out = new Map(); for (const [t, keys] of Object.entries(ROWS)) for (const r of b.db.prepare(`SELECT * FROM ${t} WHERE customer_id IN ${IN}`).all(ids)) out.set(`${t} ${keys.map(k => r[k])}`, { t, r: { ...r } }); return out; }
function undoable(b, user, customerId, work, back = () => null) {
  const same = (x, y) => JSON.stringify(x?.r) === JSON.stringify(y?.r), before = rowsOf(b, customerId); let after;
  const r = b.undo.around(user, () => { try { const x = work(); after = rowsOf(b, customerId); return x; } catch (e) { if ((e.errcode & 255) === 19 && /never contact/.test(e.message)) return NEVER; throw e; } }, () => {
    const now = rowsOf(b, customerId), moved = [...after.keys()].filter(k => !same(before.get(k), after.get(k))); if (moved.some(k => !same(now.get(k), after.get(k)))) return LATE;
    const late = back(); if (late?.error) return late;
    for (const k of moved) {
      const { t, r: is } = after.get(k), was = before.get(k)?.r, where = ROWS[t].map(c => `${c}=?`).join(' AND '), keys = ROWS[t].map(c => is[c]);
      if (was) { const cols = Object.keys(was); b.db.prepare(`UPDATE ${t} SET ${cols.map(c => `${c}=?`)} WHERE ${where}`).run(...cols.map(c => was[c]), ...keys); } else b.db.prepare(`DELETE FROM ${t} WHERE ${where}`).run(...keys);
    }
  });
  return r.error ? r : { ok: true, said: r.said, undo: r.undo };
}
// made, subject, body: what the person saw. Anything else is looked at again first
export async function approve(b, id, { made, contactId, byHand, subject, body }, user) {
  // asked before the PDF is made, and again after, because that takes seconds
  const ready = () => {
    const s = mine(b, id, user); if (!s) return GONE; const { state } = whereIs(b, s); if (state !== 'draft') return { error: `This report was ${state === 'skipped' ? 'skipped' : 'approved'} already.` };
    if (b.db.prepare(`SELECT * FROM reports WHERE brand_id=? AND month=? AND id<>? AND state IN ('approved','sent') AND customer_id IN ${IN}`).all(s.brand_id, s.month, s.id, idsOf(b, s.customer_id)).some(x => whereIs(b, x).state !== 'draft')) return TWICE; // two entries that were joined since
    const c = b.customers.get(s.customer_id, user); if (c.never) return NEVER; const step = b.next.get(s.action_id, user); if (!step || step.doneAt) return { error: 'This was already done.' };
    if (!s.did) return no('Write what we did first.', 'did'); if (!s.numbers_json) return { error: 'The numbers are still being checked. Try again in a minute.' }; const empty = JSON.parse(s.extra_json).find(x => !x.now); if (empty) return no(`Type the number for "${empty.name}", or take the line out.`, 'extras');
    const html = pageOf(b, s); if (hash(html) !== made) return CHANGED; const mail = letter(s, langOf(b.customers.get(s.customer_id, TEAM)), c.name); if (!byHand && (subject !== mail.subject || body !== mail.body)) return { error: 'The email was changed since. Read it again first.' };
    return { s, c, html, mail };
  };
  let r = ready(); if (r.error) return r; if (Object.values(b.busy.running()).flat().includes('search')) return { error: 'A search is running, and the PDF needs the PC to itself. Try again when it is done.' };
  let file; try { file = await b.browser.pdf(withFonts(r.html, true)); } catch (e) { console.error('Reporter, PDF:', e); return { error: e.message }; }
  r = ready(); if (r.error) return r; const { s, mail } = r, name = `reports/${crypto.randomUUID()}.pdf`, dir = dataDir(b), kept = { name, as: `Report, ${longDay(JSON.parse(s.numbers_json).to)}.pdf`, sha: hash(file) }; let sent;
  fs.mkdirSync(path.join(dir, 'reports'), { recursive: true }); fs.writeFileSync(path.join(dir, name), file); if (s.agent) set(b, s.id, { touched_at: s.touched_at ?? b.now(), back_why: null }); // also after Undo: a person has read it
  const done = undoable(b, user, s.customer_id, () => {
    const now = ready(); if (now.error) return now; // once more inside the lock: someone else, or another program, may have been quicker
    if (!byHand) { sent = b.email.queue({ tool: 'reporter', ref: `report-${s.id}`, customerId: s.customer_id, contactId, brandId: s.brand_id, ...mail, files: [kept], approvedBy: user }); if (sent.error) return sent; }
    b.db.prepare(`UPDATE reports SET ${CLEAR} WHERE id=?`).run(s.id);
    b.db.prepare(`UPDATE reports SET state='approved', approved_by=?, approved_at=?, approved_for=?, made_from=?, file=?, subject=?, body=?, email_id=?, how=? WHERE id=?`).run(user.id, b.now(), made, made, JSON.stringify(kept), mail.subject, mail.body, sent?.id ?? null, byHand ? 'by hand' : 'email', s.id);
    if (byHand) b.log({ userId: user.id, action: 'approved', detail: { list: 'reports', report: s.id } }); // the email writes its own line
    const d = decide(b, decisionOf(b, s), { result: 'approved' }, user); if (d.error) return d;
    return { said: byHand ? 'Approved. Now send the PDF' : 'Approved. It leaves soon' };
  }, () => (sent ? b.email.takeBack(sent.id) : null));
  if (done.error) fs.rmSync(path.join(dir, name), { force: true }); return done;
}
export function skip(b, id, reason, user) {
  const s = mine(b, id, user); if (!s) return GONE; const why = tidy(reason) || 'other'; if (!['draft', 'approved'].includes(whereIs(b, s).state)) return LEFT;
  return undoable(b, user, s.customer_id, () => { const d = decide(b, decisionOf(b, s), { result: 'skipped', reason: 'customer' }, user); if (d.error) return d; b.db.prepare(`UPDATE reports SET state='skipped' WHERE id=?`).run(s.id); const step = b.next.get(s.action_id, user); if (step && !step.doneAt) b.next.done(step.id, `skipped: ${why}`, user); return { said: 'Skipped' }; });
}
export function sentByHand(b, id, user) {
  const s = mine(b, id, user); if (!s) return GONE; if (s.state !== 'approved' || s.email_id) return { error: s.state === 'sent' ? 'This was saved as sent already.' : 'Approve the report first.' };
  return undoable(b, user, s.customer_id, () => { b.db.prepare(`UPDATE reports SET state='sent', sent_at=? WHERE id=?`).run(b.now(), s.id); after(b, s, user); return { said: 'Saved as sent' }; });
}
function after(b, s, user) {
  const n = JSON.parse(s.numbers_json); b.numbers.save(s.customer_id, Object.fromEntries(['rating', 'reviews'].filter(k => n[k].now.typed).map(k => [k, { value: n[k].now.value, at: n[k].now.at, source: `Typed by ${n[k].now.typed}` }]))); // what a person typed counts from now on. Not before: it can still be corrected
  const step = b.next.get(s.action_id, user); if (step && !step.doneAt) b.next.done(step.id, 'report sent', user);
  b.history.add({ customerId: s.customer_id, brandId: s.brand_id, tool: 'reporter', what: 'report_sent', text: `Report, ${longDay(JSON.parse(s.numbers_json).to)}`, user: { id: s.approved_by } });
}
// Once its email really left
export function closeSent(b) {
  for (const s of b.db.prepare(`SELECT * FROM reports WHERE state='approved' AND email_id IS NOT NULL`).all()) {
    try { const at = whereIs(b, s); if (at.state === 'sent') b.together(() => { b.db.prepare(`UPDATE reports SET state='sent', sent_at=? WHERE id=?`).run(at.out.sent_at, s.id); after(b, s, null); }); } catch (e) { console.error(`Reporter, report ${s.id}:`, e); } // the others go on
  }
}
export function settle(b, id, wasSent, user) {
  if (typeof wasSent !== 'boolean') return { error: 'Say whether it was sent.' }; const s = mine(b, id, user), at = s && whereIs(b, s); if (!s) return GONE; if (at.state !== 'unsure') return { error: "This email doesn't need checking." };
  const r = b.email.settle(at.out.id, wasSent, user); if (r.error) return r; closeSent(b); return { ok: true, said: wasSent ? 'Saved as sent' : 'Saved as not sent. You can approve it again' };
}

// ---------- start and stop ----------
const theClient = (b, id, brandId, user) => { const c = b.customers.get(id, user); return c && !secret(b, c.id) ? b.customers.clients(TEAM).find(x => c.ids.includes(x.id) && x.brandId === brandId) : null; }, NOT = { error: 'They are not a client of this brand.' };
export function startReports(b, id, brandId, user) {
  const x = theClient(b, id, brandId, user); if (!x) return NOT; const rc = clientRow(b, x.id, brandId); if (rc ? !rc.stopped_at : x.since != null) return { error: 'They get reports already.' };
  return undoable(b, user, x.id, () => {
    if (rc) b.db.prepare('UPDATE report_clients SET stopped_at=NULL, started_at=? WHERE customer_id=? AND brand_id=?').run(b.now(), rc.customer_id, brandId); else b.db.prepare('INSERT INTO report_clients (customer_id,brand_id,since,started_at) VALUES (?1,?2,?3,?3)').run(x.id, brandId, b.now());
    b.log({ userId: user.id, action: 'reports started', detail: { customer: x.id, brand: brandId } }); return { said: 'Reports started' };
  });
}
export function stopReports(b, id, brandId, user) {
  const x = theClient(b, id, brandId, user); if (!x) return NOT; const rc = clientRow(b, x.id, brandId); if (rc ? rc.stopped_at : x.since == null) return { error: 'They get no reports.' }; const ids = JSON.parse(idsOf(b, x.id));
  return undoable(b, user, x.id, () => {
    if (rc) b.db.prepare('UPDATE report_clients SET stopped_at=? WHERE customer_id=? AND brand_id=?').run(b.now(), rc.customer_id, brandId); else b.db.prepare('INSERT INTO report_clients (customer_id,brand_id,since,started_at,stopped_at) VALUES (?1,?2,?3,?3,?4)').run(x.id, brandId, x.since, b.now());
    for (const step of b.next.open({ tool: 'reporter', user }).filter(s => s.type === 'report' && s.brandId === brandId && ids.includes(s.customerId))) {
      const s = ofStep(b, step.id); if (s && !['draft', 'skipped'].includes(whereIs(b, s).state)) continue; // approved already: a person said yes to that one
      if (s) decide(b, decisionOf(b, s), { result: 'skipped', reason: 'customer' }, user); if (s) b.db.prepare(`UPDATE reports SET ${CLEAR.replace("state='draft'", "state='skipped'")} WHERE id=?`).run(s.id); b.next.done(step.id, 'reports stopped', user);
    }
    b.log({ userId: user.id, action: 'reports stopped', detail: { customer: x.id, brand: brandId } }); return { said: 'Reports stopped' };
  });
}
// Once a day: PDFs that no report shows any more
export const tidyUp = (b) => tidyPdfs(b, 'reporter', 'reports', b.db.prepare('SELECT file f FROM reports WHERE file IS NOT NULL').all().map(r => r.f));
