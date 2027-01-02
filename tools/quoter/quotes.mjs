// One quote from start to end: its lines, the owner's yes, its number from Papertrail, how it leaves, and the answer.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { RAJMUDRA, TAXES } from '../../base/brands.mjs';
import { openEmails, secret } from '../../base/customers.mjs';
import { dataDir, readFiles, tidyPdfs } from '../../base/email/files.mjs';
import { tidy } from '../../base/text.mjs';
import { settings } from './db.mjs';
import { namesMoney } from './money.mjs';
import { amounts, ASK, asText, dayStart, fillIn, gstWrong, LANGUAGES, LIMITS, longDay, nextAsk, otherDay, QUOTE, ranOut, stateNamed, STATES, totalWrong } from './rules.mjs';
import { byClaude, decide, earlier, ofFill, ofMail, TOOL } from './written.mjs';

const GONE = { error: "Can't find that quote." }, NEVER = { error: 'This customer is on the Never contact list.' }, LATE = { error: 'Too late to undo. This was changed again since.' }, NUMBERED = { error: 'This quote has its number, so it can\'t change. Make a new version.' };
const CHANGED = { error: 'This was changed meanwhile. Read it again first.' };
export const TEAM = { id: -1, role: 'gtm_engineer', active: 1 }; // the whole team sees a quote, so it rests only on what all of them may see
const DAY = 86_400_000, no = (error, box) => ({ error, ...(box && { box }) }), hash = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const rowOf = (b, id) => b.db.prepare('SELECT * FROM quotes WHERE id=?').get(Number(id) || 0) ?? null;
export const ofStep = (b, stepId) => b.db.prepare('SELECT * FROM quotes WHERE action_id=?').get(stepId) ?? null;
export const itemsText = (b, id) => linesOf(b, id).map(l => `${l.qty} x ${l.name}`).join('\n'); // never a price
export const linesOf = (b, id) => b.db.prepare('SELECT * FROM quote_lines WHERE quote_id=? ORDER BY place').all(id);
const mine = (b, id, user) => { const q = rowOf(b, id); return q && b.customers.get(q.customer_id, user) && !secret(b, q.customer_id) ? q : null; };
const set = (b, table, id, d) => b.db.prepare(`UPDATE ${table} SET ${Object.keys(d).map(k => `${k}=?`)} WHERE id=?`).run(...Object.values(d), id);
export const notOurs = (b, step) => (secret(b, step.customerId) ? 'Only Prospector may write to this customer' : step.type !== 'quote' && !rowOf(b, step.ref) ? 'It belongs to no quote here' : null);
export const langOf = (c) => (LANGUAGES.includes(c?.language) ? c.language : 'en');
const sums = (lines, discount) => amounts(lines.map(l => ({ priceId: l.price_id, name: l.name, qty: l.qty, pricePaise: l.price_paise, taxRate: l.tax_rate, sac: l.sac })), discount);
// The step that asks about a quote, or about its invoice
export const stepFor = (b, q, type) => b.next.open({ tool: 'quoter', user: TEAM }).find(s => s.type === type && s.ref === String(q.id)) ?? null;

// ---------- where it is ----------
// An email that was refused or was only a test did not leave. The quote keeps its number and can be sent again
const mailState = (b, id) => { const o = id ? b.email.read(id) : null; return !o || ['back', 'failed'].includes(o.state) || (o.state === 'sent' && o.test) ? { state: null, error: o?.error ?? null } : { state: o.state, error: o.error ?? null, out: o }; };
export function whereIs(b, q) {
  if (q.state === 'issued') { const m = mailState(b, q.email_id); return m.state ? m : { state: 'issued', error: m.error }; }
  return { state: q.state === 'sent' && ranOut(q.valid_until, b.now()) ? 'ran out' : q.state, error: null };
}
const isDraft = (q) => ['draft', 'asking'].includes(q.state);

// ---------- a draft follows what we know now: the price list, the customer's details, the terms and the day ----------
const printOf = (q, lines) => hash(JSON.stringify([lines.map(l => [l.name, l.qty, l.price_paise, l.tax_rate, l.sac]), q.discount, q.state_name, q.gstin, q.address, q.valid_until, q.terms, q.subject, q.body]));
export const pricesOf = (b, brandId) => b.brands.own(brandId).prices ?? [];
// The agent filled it while two customers were joined, and they are apart again: what the other one wants may be in it
export const parted = (q, c) => { const ids = isDraft(q) && !q.begun_at && q.chosen_json && JSON.parse(q.chosen_json).ids; return !!ids && ids.some(id => !c.ids.includes(id)); };
export function sync(b, q) {
  if (!isDraft(q)) return q; const c = b.customers.get(q.customer_id, TEAM); if (parted(q, c)) b.together(() => { b.db.prepare('DELETE FROM quote_lines WHERE quote_id=?').run(q.id); set(b, 'quotes', q.id, { ...CLEAR, ...NOT_FILLED }); q = rowOf(b, q.id); });
  const s = settings(b), prices = pricesOf(b, q.brand_id), lang = langOf(c), valid_until = dayStart(b.now()) + s.days * DAY;
  return b.together(() => {
    for (const l of linesOf(b, q.id)) { const p = l.price_id && prices.find(x => x.id === l.price_id && x.on); if (p && (p.name !== l.name || p.pricePaise !== l.price_paise || p.taxRate !== l.tax_rate || p.sac !== l.sac)) b.db.prepare('UPDATE quote_lines SET name=?, price_paise=?, tax_rate=?, sac=? WHERE quote_id=? AND place=?').run(p.name, p.pricePaise, p.taxRate, p.sac, q.id, l.place); }
    const fill = (text) => fillIn(text, { name: c.name, validUntil: valid_until, lang });
    const now = { state_name: stateNamed(c.state) ?? '', gstin: c.gstin ?? '', address: c.billingAddress ?? c.address ?? '', terms: s.terms[q.brand_id] ?? '', valid_until, subject: q.own_words ? otherDay(q.subject, q.valid_until, valid_until, lang) : tidy(fill(QUOTE[lang].subject), LIMITS.subject), body: q.own_words ? otherDay(q.body, q.valid_until, valid_until, lang) : fill(QUOTE[lang].body) };
    now.print = printOf({ ...q, ...now }, linesOf(b, q.id)); if (Object.keys(now).some(k => now[k] !== q[k])) set(b, 'quotes', q.id, now); return rowOf(b, q.id);
  });
}
// Why this draft can't be approved yet, or null
function unready(b, q) {
  const lines = linesOf(b, q.id), prices = pricesOf(b, q.brand_id); if (!lines.length) return no('Choose at least one item.', 'items');
  const gone = lines.find(l => l.price_id && !prices.some(p => p.id === l.price_id && p.on)); if (gone) return no(`"${gone.name}" isn't in the price list any more. Take it out.`, 'items');
  if (!q.state_name) return no('Choose where the customer is. The GST depends on it.', 'state'); const wrong = gstWrong(q.gstin, q.state_name); if (wrong) return no(wrong, 'gstin');
  if (!q.address) return no('Write the billing address.', 'address'); if (!sums(lines, q.discount).netPaise) return no('This quote comes to nothing. Lower the discount.', 'discount'); return null;
}

// ---------- reading ----------
const loose = (q) => !!q && ['approved', 'issued'].includes(q.state); // its step was closed elsewhere, but the quote isn't finished
export function draftFor(b, step, user, more = {}) {
  const now = b.now(), brandId = step.brandId ?? RAJMUDRA;
  b.db.prepare('INSERT INTO quotes (ref,action_id,customer_id,brand_id,valid_until,user_id,created_at,discount,replaces_id) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING').run(crypto.randomUUID(), step.id, step.customerId, brandId, dayStart(now) + settings(b).days * DAY, user?.id > 0 ? user.id : null, now, more.discount ?? 0, more.replaces ?? null);
  return ofStep(b, step.id);
}
export function job(b, stepId, user) {
  const step = b.next.get(stepId, user); if (!step || step.tool !== 'quoter') return { error: "Can't find that job." }; const has = step.type === 'quote' ? ofStep(b, step.id) : rowOf(b, step.ref);
  if (step.doneAt && !(step.type === 'quote' && loose(has))) return { error: 'This was already done.' }; const why = notOurs(b, step); if (why) return { error: `${why}.` }; if (step.type === 'invoice' && user.role !== 'owner') return { error: 'Only the owner can do this.' };
  const c = b.customers.get(step.customerId, user); if (!c) return { error: "Can't find that customer." }; if (c.never) return NEVER; if (!b.brands.own(step.brandId ?? RAJMUDRA).quotes) return { error: "This brand doesn't use quotes." };
  const q = has ?? draftFor(b, step, user); const m = step.type === 'quote_answer' ? mailFor(b, q) : null, r = { kind: step.type, ...show(b, q.id, user, step) };
  if (r.mail?.asked) b.agents.opened(ofMail(b, q, m), user); else if (r.chosenBy) b.agents.opened(ofFill(b, q, ''), user); return r; // a person has it in front of them
}
export function show(b, id, user, step = null) {
  let q = mine(b, id, user); if (!q) return GONE; q = sync(b, q); const c = b.customers.get(q.customer_id, user), brand = b.brands.own(q.brand_id), at = whereIs(b, q), lines = linesOf(b, q.id), owner = user.role === 'owner', prices = pricesOf(b, q.brand_id), a = sums(lines, q.discount), m = lastMail(b, q), mat = m && mailState(b, m.email_id), changing = isDraft(q) || q.state === 'approved';
  const contacts = openEmails(b, c).filter(x => !x.wrong_at).map(({ id: contact, value, person }) => ({ id: contact, value, person })), why = !brand.mailbox ? `${brand.name} has no mailbox here, so you send the quote yourself.` : !contacts.length ? 'There is no email address, so you send the quote yourself.' : null, own = step ?? b.next.get(q.action_id, user);
  return { id: q.id, state: at.state, error: at.error, customer: { id: c.id, name: c.name }, brand: { id: brand.id, name: brand.name }, step: { id: own?.id ?? null, line: own?.line ?? null, note: own?.note ?? null, dueAt: own?.dueAt ?? null },
    lines: a.lines.map((l, i) => ({ ...l, own: !l.priceId, gone: !!l.priceId && isDraft(q) && !prices.some(p => p.id === l.priceId && p.on) })), fullPaise: a.fullPaise, discountPaise: a.discountPaise, netPaise: a.netPaise, discount: q.discount, prices: changing ? prices.filter(p => p.on).map(({ id: price, name, pricePaise }) => ({ id: price, name, pricePaise })) : [], noPrices: !prices.length, taxes: owner ? TAXES : [],
    stateName: q.state_name, gstin: q.gstin, address: q.address, validUntil: q.valid_until, terms: q.terms, subject: q.subject, body: q.body, seen: q.print, problem: isDraft(q) ? unready(b, q) : null, gstProblem: q.state === 'draft' && !lines.length ? gstWrong(q.gstin, q.state_name) : null, addressProblem: q.state === 'draft' && !lines.length ? addressWrong(q.address) : null, chosen: isDraft(q) && q.chosen_json ? JSON.parse(q.chosen_json) : null, chosenBy: isDraft(q) && q.chosen_json ? q.agent : null,
    contacts, byHand: !!why, why: at.state === 'ran out' ? 'It ran out, so no email about it goes out any more. Make a new version if they still want it.' : why, test: !b.email.live(q.brand_id), number: q.number, totalPaise: q.total_paise, file: !!q.file, lookFirst: !!q.look_first, sentAt: q.sent_at, answer: q.answer, answeredAt: q.answered_at, whyNot: q.why, replaces: q.replaces_id && (rowOf(b, q.replaces_id)?.number ?? null),
    text: ['approved', 'issued'].includes(q.state) && owner ? asText({ customer: c.name, state: q.state_name, gstin: q.gstin, address: q.address, lines: a.lines, discount: q.discount, validUntil: q.valid_until, terms: q.terms }) : null,
    mail: m && m.state !== 'sent' && (mat.state || at.state !== 'ran out') ? { id: m.id, subject: m.subject, body: m.body, by: m.by, state: mat.state ?? 'draft', error: mat.error, ...(!mat.state && at.state === 'sent' && agentsPart(b, q, m, c)) } : null, mailsSent: b.db.prepare(`SELECT sent_at at FROM quote_mails WHERE quote_id=? AND state='sent' ORDER BY id`).all(q.id).map(x => x.at),
    invoice: q.invoice_json ? JSON.parse(q.invoice_json) : null, may: { approve: owner, ownLine: owner, invoice: owner }, client: c.brands[q.brand_id].status === 'client' };
}
// What the page shows of the agents: who wrote the email, what the checker said about exactly these words, and what a person asked to be different
function agentsPart(b, q, m, c) {
  const draft = `m${m.id}`, comments = b.agents.comments(TOOL, draft), ours = m.by === 'claude' && m.agent, v = ours ? b.agents.verdict({ tool: TOOL, draft, words: { subject: m.subject, body: m.body } }) : undefined; // undefined: nobody checks it
  const all = `${m.subject}\n${m.body}`, never = b.hidePeople(all) !== all ? 'a phone number or an email address' : pricey(b, q, c, all) ? 'a price or a discount' : null, no = never && `This text holds ${never}, which the agent never gets. Change it by hand.`;
  return { version: m.version, agent: ours ? m.agent : null, check: v && { holds: v.holds, why: v.wrong.map(w => `"${w.quote}". ${w.why}`).join(' ') }, asked: { comments, why: comments[0]?.state === 'waits' ? no ?? b.agents.waits(TOOL, draft) : null, no } };
}
// Does a text about this quote name money? Their name and the names of the items may hold a number
export const pricey = (b, q, c, text) => namesMoney(text.replaceAll(c.name, ' '), linesOf(b, q.id).map(l => l.name));
export function jobs(b, user) {
  const out = [], owner = user.role === 'owner', open = b.next.open({ tool: 'quoter', user });
  for (const q of b.db.prepare(`SELECT * FROM quotes WHERE state IN ('approved','issued')`).all()) { const step = !open.some(o => o.id === q.action_id) && b.next.get(q.action_id, user), c = step && b.customers.get(q.customer_id, user); if (c && !c.never) open.push({ ...step, name: c.name }); }
  for (const step of open) {
    const x = { id: `step-${step.id}`, type: step.type, customerId: step.customerId, brandId: step.brandId, title: step.name ?? '', line: step.line, note: step.note, dueAt: step.dueAt, when: step.when }, why = notOurs(b, step); if (step.type === 'invoice' && !owner) continue;
    if (why) { out.push({ ...x, line: x.line ?? 'Quote', reminder: true, why: `${why}, so this is a plain reminder.` }); continue; }
    const q = step.type === 'quote' ? ofStep(b, step.id) : rowOf(b, step.ref), at = q && whereIs(b, q); if (q) x.weight = q.total_paise ?? sums(linesOf(b, q.id), q.discount).netPaise; // in the briefing the largest comes first
    if (step.type === 'invoice') { out.push({ ...x, mark: x.line ? 'Money' : 'Make', line: x.line ?? 'Make the invoice in Papertrail' }); continue; }
    if (step.type === 'quote_answer') {
      const m = lastMail(b, q), mail = m && m.state !== 'sent' ? mailState(b, m.email_id) : null; if (['waiting', 'sending'].includes(mail?.state)) continue; // on its way: there is nothing to do
      out.push({ ...x, mark: mail?.state === 'unsure' ? 'Check' : at.state !== 'ran out' && mail?.error ? 'Failed' : 'Ask', line: mail?.state === 'unsure' ? 'Was this email sent? Please check' : at.state === 'ran out' ? `Quote ${q.number} ran out. Ask, or make a new version` : mail?.error ? `It did not go: ${mail.error}` : x.line ?? 'Ask about the quote', ...(m?.by === 'claude' && m.state === 'draft' && at.state !== 'ran out' && { approve: true }) }); continue;
    }
    if (!q || at.state === 'draft') out.push({ ...x, mark: q?.look_first ? 'Check' : 'Write', line: q?.look_first ? 'It came back with an old copy. Look in Papertrail first' : x.line ?? 'Write the quote' });
    else if (at.state === 'asking') out.push({ ...x, mark: owner ? 'Look' : 'Wait', line: owner ? 'The quote is ready' : 'The quote waits for the owner', ...(owner && { approve: true }) });
    else if (at.state === 'unsure') out.push({ ...x, mark: 'Check', line: 'Was this email sent? Please check' });
    else if (['approved', 'issued'].includes(at.state)) out.push({ ...x, mark: at.error ? 'Failed' : at.state === 'approved' ? (owner ? 'Make' : 'Wait') : q.look_first ? 'Check' : 'Send', line: at.error ? `It did not go: ${at.error}` : at.state === 'approved' ? (owner ? 'Approved. Make it in Papertrail' : 'Approved. The owner makes it in Papertrail') : q.look_first ? `Quote ${q.number}: look in the Sent folder first` : `Send quote ${q.number}` });
  }
  return out;
}
export function list(b, user) {
  return { rows: b.db.prepare(`SELECT * FROM quotes WHERE state<>'skipped' ORDER BY COALESCE(sent_at,created_at) DESC, id DESC LIMIT 200`).all().flatMap(q => {
    const c = b.customers.get(q.customer_id, user), step = b.next.get(q.action_id, user); if (!c || secret(b, q.customer_id) || (isDraft(q) && (!step || step.doneAt))) return [];
    return [{ id: q.id, customerId: c.id, name: c.name, state: whereIs(b, q).state, number: q.number, totalPaise: q.total_paise, netPaise: sums(linesOf(b, q.id), q.discount).netPaise, at: q.sent_at ?? q.created_at, validUntil: q.valid_until, items: linesOf(b, q.id).map(l => l.name) }];
  }) };
}
export function pdf(b, id, user) {
  const q = mine(b, id, user); if (!q) return GONE; if (!q.file) return { error: 'There is no PDF of this quote here.' }; const f = JSON.parse(q.file);
  try { return { src: `data:application/pdf;base64,${readFiles(dataDir(b), [f])[0].content.toString('base64')}`, name: f.as }; } catch { return { error: 'This PDF is no longer on this PC. It is in Papertrail.' }; }
}

// ---------- changing ----------
const CLEAR = { state: 'draft', approved_by: null, approved_at: null, approved_for: null, asked_by: null }, NOT_FILLED = { chosen_json: null, agent: null, agent_run: null, filled_text: null };
const lineOf = (v, max) => tidy(v, max + 1);
export const addressWrong = (address) => (lineOf(address, LIMITS.address).length > LIMITS.address ? `Use at most ${LIMITS.address} letters for the address.` : null);
// chosen: what the agent chose and why. Without it a person saves: from then on the quote is theirs, and the agent's words go
export const save = (b, ...a) => b.together(() => saveIn(b, ...a)); // read and written in one lock, so nobody comes in between
function saveIn(b, id, { items, discount, state, gstin, address, subject, body }, user, chosen = null) {
  let q = mine(b, id, user); if (!q) return GONE; if (!isDraft(q) && q.state !== 'approved') return q.state === 'skipped' ? { error: 'This quote was skipped.' } : NUMBERED; const step = b.next.get(q.action_id, user); if (step?.doneAt) return { error: 'This job was closed meanwhile.' };
  const owner = user.role === 'owner', prices = pricesOf(b, q.brand_id), old = linesOf(b, q.id), had = old.find(l => !l.price_id), rows = [];
  if (chosen && (q.state !== 'draft' || q.begun_at || q.chosen_json || old.length)) return { error: 'Somebody began this quote already.' };
  if (!Array.isArray(items) || items.length > LIMITS.items) return no(`Use at most ${LIMITS.items} items.`, 'items'); if (!Number.isInteger(discount) || discount < 0 || discount > 100) return no('A discount is a whole number from 0 to 100.', 'discount');
  for (const x of items) {
    if (!Number.isInteger(x?.qty) || x.qty < 1 || x.qty > LIMITS.qty) return no(`How many? Use a number from 1 to ${LIMITS.qty}.`, x?.own ? 'own-qty' : `qty-${x?.priceId}`);
    if (!x.own) { const p = prices.find(y => y.id === x.priceId && y.on); if (!p) return no('One item isn\'t in the price list any more. Load this page again.', 'items'); if (rows.some(r => r.price_id === p.id)) return no('One item is in here twice.', 'items'); rows.push({ price_id: p.id, name: p.name, qty: x.qty, price_paise: p.pricePaise, tax_rate: p.taxRate, sac: p.sac }); continue; }
    if (rows.some(r => !r.price_id)) return no('Add one line of your own at most.', 'own-name'); if (!owner) { if (!had) return no('Only the owner can add a line with another price.', 'items'); rows.push({ ...had, qty: x.qty }); continue; }
    const name = lineOf(x.name, LIMITS.name), sac = lineOf(x.sac, 8); if (!name || name.length > LIMITS.name) return no(`Say what it is, in at most ${LIMITS.name} letters.`, 'own-name'); if (!Number.isSafeInteger(x.pricePaise) || x.pricePaise < 1 || x.pricePaise > LIMITS.price) return no('Type the price before GST, such as 5,000.', 'own-price');
    if (!TAXES.includes(x.taxRate)) return no('Choose the GST for this line.', 'own-tax'); if (sac && !/^\d{4,8}$/.test(sac)) return no('A SAC code has 4 to 8 digits.', 'own-sac'); rows.push({ price_id: null, name, qty: x.qty, price_paise: x.pricePaise, tax_rate: x.taxRate, sac });
  }
  const where = String(state ?? ''), gst = tidy(gstin, 30).toUpperCase().replace(/\s/g, ''), to = lineOf(address, LIMITS.address); if (where && !Object.values(STATES).includes(where)) return no('Choose a state from the list.', 'state'); const wrong = gstWrong(gst, where); if (wrong) return no(wrong, 'gstin'); if (addressWrong(to)) return no(addressWrong(to), 'address');
  const head = subject === undefined ? q.subject : lineOf(subject, LIMITS.subject), text = body === undefined ? q.body : String(body).replace(/\r\n?/g, '\n').trim(); if (!head || head.length > LIMITS.subject) return no(`Write a subject of at most ${LIMITS.subject} letters.`, 'subject'); if (!text || text.length > LIMITS.body) return no(`Write an email of at most ${LIMITS.body} letters.`, 'body');
  const r = b.together(() => {
    const c = b.customers.get(q.customer_id, user), details = {}; if (where !== (stateNamed(c.state) ?? '')) details.state = where; if (gst !== (c.gstin ?? '')) details.gstin = gst; if (to !== lineOf(c.billingAddress ?? c.address, LIMITS.address)) details.billingAddress = to; // kept with the customer, so nobody types them again
    if (Object.keys(details).length) { const x = b.customers.change(c.id, details, user, 'quoter'); if (x.error) return x; }
    const before = q.print, was = q.state; if (q.state === 'approved') set(b, 'quotes', q.id, CLEAR);
    b.db.prepare('DELETE FROM quote_lines WHERE quote_id=?').run(q.id); for (const [i, l] of rows.entries()) b.db.prepare('INSERT INTO quote_lines (quote_id,place,price_id,name,qty,price_paise,tax_rate,sac) VALUES (?,?,?,?,?,?,?,?)').run(q.id, i, l.price_id, l.name, l.qty, l.price_paise, l.tax_rate, l.sac);
    set(b, 'quotes', q.id, { discount, ...(chosen ? { chosen_json: JSON.stringify(chosen) } : { begun_at: q.begun_at ?? b.now(), chosen_json: null }), ...((head !== q.subject || text !== q.body) && { subject: head, body: text, own_words: 1 }) }); q = sync(b, rowOf(b, q.id)); if (was === 'asking' && q.print !== before && !owner) set(b, 'quotes', q.id, CLEAR); return null; // other than what they asked approval for
  });
  return r?.error ? r : { ...show(b, id, user), ok: true, said: 'Saved' };
}

// ---------- Undo for Quoter's own rows of one customer. The base does the same for the customer ----------
const IN = '(SELECT value FROM json_each(?))', OURS = { quotes: `customer_id IN ${IN}`, quote_lines: `quote_id IN (SELECT id FROM quotes WHERE customer_id IN ${IN})`, quote_mails: `quote_id IN (SELECT id FROM quotes WHERE customer_id IN ${IN})` };
const rowsNow = (b, ids) => new Map(Object.entries(OURS).flatMap(([t, where]) => b.db.prepare(`SELECT rowid AS r, * FROM ${t} WHERE ${where}`).all(ids).map(r => [`${t} ${r.r}`, { t, row: { ...r } }])));
function undoable(b, user, customerId, work, back = () => null) {
  const ids = JSON.stringify(b.customers.get(customerId, TEAM).ids), same = (x, y) => JSON.stringify(x?.row) === JSON.stringify(y?.row), before = rowsNow(b, ids); let after;
  const r = b.undo.around(user, () => { try { const x = work(); after = rowsNow(b, ids); return x; } catch (e) { if ((e.errcode & 255) === 19 && /never contact/.test(e.message)) return NEVER; if (/UNIQUE.*quotes\.(brand_id|number)/.test(e.message)) return no('Another quote has this number already.', 'number'); throw e; } }, () => {
    const now = rowsNow(b, ids), moved = [...new Set([...before.keys(), ...after.keys()])].filter(k => !same(before.get(k), after.get(k))); if (moved.some(k => !same(now.get(k), after.get(k)))) return LATE; const late = back(); if (late?.error) return late;
    for (const k of moved.filter(x => !before.get(x)).reverse()) { const { t, row } = after.get(k); if (t !== 'quote_lines') b.db.prepare(`DELETE FROM ${t} WHERE rowid=?`).run(row.r); } // the lines of a new quote go with it
    for (const k of moved.filter(x => before.get(x))) { const { t, row: { r: at, ...was } } = before.get(k), cols = Object.keys(was); const back = b.db.prepare(`UPDATE ${t} SET ${cols.map(c => `${c}=?`)} WHERE rowid=?`).run(...cols.map(c => was[c]), at); if (!back.changes) b.db.prepare(`INSERT INTO ${t} (${cols}) VALUES (${cols.map(() => '?')})`).run(...cols.map(c => was[c])); }
  });
  return r.error ? r : { ok: true, said: r.said, undo: r.undo, ...(r.job && { job: r.job }) };
}

// ---------- the yes ----------
export function ask(b, id, { seen }, user) {
  let q = mine(b, id, user); if (!q) return GONE; if (q.state !== 'draft') return { error: q.state === 'asking' ? 'The owner was asked already.' : 'This quote was approved already.' }; q = sync(b, q); const wrong = unready(b, q); if (wrong) return wrong; if (seen !== q.print) return { error: 'Something was changed since. Read the quote again first.' };
  return undoable(b, user, q.customer_id, () => { if (!still(b, q)) return CHANGED; set(b, 'quotes', q.id, { state: 'asking', asked_by: user.id }); return { said: 'The owner sees it in Today' }; });
}
// The quote is still what was looked at. Asked inside the lock: the agent, or the app in Claude, may have been quicker
const still = (b, q) => { const n = rowOf(b, q.id); return !!n && n.state === q.state && n.print === q.print && n.email_id === q.email_id; };
// seen: exactly the quote the owner looked at
export function approve(b, id, { seen }, user) {
  let q = mine(b, id, user); if (!q) return GONE; if (!isDraft(q)) return { error: q.state === 'skipped' ? 'This quote was skipped.' : 'This quote was approved already.' }; const c = b.customers.get(q.customer_id, user); if (c.never) return NEVER; const step = b.next.get(q.action_id, user); if (!step || step.doneAt) return { error: 'This was already done.' };
  q = sync(b, q); const wrong = unready(b, q); if (wrong) return wrong; if (seen !== q.print) return { error: 'Something was changed since: a price, their details or the day. Read the quote again first.' };
  return undoable(b, user, q.customer_id, () => { if (!still(b, q)) return CHANGED; set(b, 'quotes', q.id, { state: 'approved', approved_by: user.id, approved_at: b.now(), approved_for: q.print, look_first: 0 }); b.log({ userId: user.id, action: 'approved', detail: { list: 'quotes', quote: q.id } }); const d = decide(b, ofFill(b, q, itemsText(b, q.id)), { result: 'approved' }, user); return d.error ? d : { said: 'Approved. Now make it in Papertrail' }; });
}
function keepPdf(b, given) {
  const file = Buffer.from(String(given).replace(/^data:application\/pdf;base64,/, ''), 'base64'); if (file.subarray(0, 5).toString('latin1') !== '%PDF-') return no('Choose the PDF from Papertrail.', 'pdf'); if (file.length > 10 * 1024 * 1024) return no('This PDF is larger than 10 MB.', 'pdf');
  const name = `quotes/${crypto.randomUUID()}.pdf`, dir = dataDir(b); fs.mkdirSync(path.join(dir, 'quotes'), { recursive: true }); fs.writeFileSync(path.join(dir, name), file); return { name, sha: hash(file), drop: () => fs.rmSync(path.join(dir, name), { force: true }) };
}
const tooLate = (q) => ({ error: `This quote ran out on ${longDay(q.valid_until)}. Click "Change the quote" and approve it again.` });
const leave = (b, q, contactId, user) => b.email.queue({ tool: 'quoter', ref: `quote-${q.id}`, customerId: q.customer_id, contactId, brandId: q.brand_id, subject: q.subject, body: q.body, files: [JSON.parse(q.file)], approvedBy: user });
// Papertrail gave the number, the total and the PDF. The owner typed them here, and it leaves
// seen: the quote it was made from. After a change, the old number, total and PDF don't belong to it any more
export function numberIt(b, id, { seen, number, totalPaise, pdf: given, byHand, contactId }, user) {
  const q = mine(b, id, user); if (!q) return GONE; if (q.state !== 'approved') return { error: q.number ? 'This quote has its number already.' : 'Approve the quote first.' }; const n = lineOf(number, LIMITS.number), c = b.customers.get(q.customer_id, user); if (c.never) return NEVER;
  if (seen !== q.print) return { error: 'This quote was changed since. Make it in Papertrail again.' }; if (!byHand && ranOut(q.valid_until, b.now())) return tooLate(q);
  if (!n || n.length > LIMITS.number) return no('Type the number that Papertrail gave.', 'number'); const wrong = totalWrong(totalPaise, sums(linesOf(b, q.id), q.discount).netPaise); if (wrong) return no(wrong, 'total'); if (!given && !byHand) return no('Choose the PDF from Papertrail.', 'pdf');
  const kept = given ? keepPdf(b, given) : null; if (kept?.error) return kept; let sent;
  const done = undoable(b, user, q.customer_id, () => {
    if (!still(b, q)) return CHANGED;
    set(b, 'quotes', q.id, { state: 'issued', number: n, total_paise: totalPaise, how: 'by hand', file: kept && JSON.stringify({ name: kept.name, as: `Quote ${n}.pdf`.replace(/[\\/]/g, '-'), sha: kept.sha }) }); if (byHand) return gone(b, rowOf(b, q.id), user);
    sent = leave(b, rowOf(b, q.id), contactId, user); if (sent.error) return sent; set(b, 'quotes', q.id, { email_id: sent.id }); return { said: 'It leaves soon' };
  }, () => (sent ? b.email.takeBack(sent.id) : null));
  if (done.error) kept?.drop(); return done;
}
// It has its number, but the email didn't leave
export function sendAgain(b, id, { contactId, looked }, user) {
  const q = mine(b, id, user), at = q && whereIs(b, q); if (!q) return GONE; if (at.state !== 'issued') return { error: 'This quote is on its way, or left already.' }; if (!q.file) return { error: 'There is no PDF of this quote here. Send it yourself.' }; if (q.look_first && looked !== true) return { error: 'Look in the Sent folder of the mailbox first. It may have left already.' }; if (ranOut(q.valid_until, b.now())) return tooLate(q); let sent;
  return undoable(b, user, q.customer_id, () => { if (!still(b, q)) return CHANGED; sent = leave(b, q, contactId, user); if (sent.error) return sent; set(b, 'quotes', q.id, { email_id: sent.id, look_first: 0 }); return { said: 'It leaves soon' }; }, () => b.email.takeBack(sent.id));
}
export function sentByHand(b, id, user) {
  const q = mine(b, id, user); if (!q) return GONE; if (whereIs(b, q).state !== 'issued') return { error: q.state === 'approved' ? 'Type its number first.' : 'This is on its way, or was saved as sent already.' };
  return undoable(b, user, q.customer_id, () => gone(b, q, user));
}
function gone(b, q, user) {
  if (b.customers.get(q.customer_id, user).brands[q.brand_id].status === 'new') { const r = b.customers.setStatus(q.customer_id, q.brand_id, 'contacted', user, { tool: 'quoter' }); if (r.error) return r; } // an email does this by itself
  set(b, 'quotes', q.id, { state: 'sent', sent_at: b.now(), look_first: 0 }); after(b, rowOf(b, q.id), user); return { said: 'Saved as sent' };
}
// A quote that isn't finished has an open job. It can be closed somewhere else, for example when two customers are joined
function reopen(b, q) {
  const step = b.next.get(q.action_id, TEAM); if (step && !step.doneAt) return;
  const s = b.next.add({ type: 'quote', ref: `again-${q.id}`, customerId: q.customer_id, brandId: q.brand_id, line: step?.line ?? 'Write the quote', note: step?.note ?? null, user: null }); if (!s.error) set(b, 'quotes', q.id, { action_id: s.id });
}
// A mistake in the number, or something to change after all, as long as it didn't leave
export function takeBack(b, id, user) {
  const q = mine(b, id, user), at = q && whereIs(b, q); if (!q) return GONE; if (!['approved', 'issued', 'waiting'].includes(at.state)) return { error: 'Too late. This quote has already left.' }; if (q.look_first) return { error: 'Look in the Sent folder of the mailbox first. It may have left already.' };
  return undoable(b, user, q.customer_id, () => { if (at.out) { const r = b.email.takeBack(at.out.id); if (r.error) return { error: 'Too late. This quote has already left.' }; } set(b, 'quotes', q.id, { ...CLEAR, number: null, total_paise: null, file: null, how: null, email_id: null }); reopen(b, q); sync(b, rowOf(b, q.id)); return { said: 'You can change it now' }; }, () => (at.out ? { error: 'This can\'t be undone. Approve the quote again.' } : null));
}
export function skip(b, id, reason, user) {
  const q = mine(b, id, user); if (!q) return GONE; const why = tidy(reason, LIMITS.reason) || 'other'; if (!isDraft(q) && q.state !== 'approved') return NUMBERED;
  return undoable(b, user, q.customer_id, () => { const d = decide(b, ofFill(b, q, itemsText(b, q.id)), { result: 'skipped', reason: 'customer' }, user); if (d.error) return d; set(b, 'quotes', q.id, { state: 'skipped' }); const step = b.next.get(q.action_id, user); if (step && !step.doneAt) b.next.done(step.id, `skipped: ${why}`, user); return { said: 'Skipped' }; });
}
// It left: the step is done, the history says so with the amount, and one job asks for the answer
const askOn = (b, q) => nextAsk({ sentAt: q.sent_at, validUntil: q.valid_until, now: b.now() }, settings(b));
const askStep = (b, q, dueAt) => b.next.add({ type: 'quote_answer', ref: String(q.id), customerId: q.customer_id, brandId: q.brand_id, dueAt, when: 'day', line: `Ask about quote ${q.number}`, user: null });
function after(b, q, user) {
  const step = b.next.get(q.action_id, user ?? TEAM); if (step && !step.doneAt) b.next.done(step.id, 'quote sent', user);
  b.history.add({ customerId: q.customer_id, brandId: q.brand_id, tool: 'quoter', what: 'quote_sent', text: `Quote ${q.number}`, amountPaise: q.total_paise, user: { id: q.approved_by } }); askStep(b, q, askOn(b, q) ?? dayStart(b.now()) + DAY);
}
export function settle(b, id, wasSent, user) {
  if (typeof wasSent !== 'boolean') return { error: 'Say whether it was sent.' }; const q = mine(b, id, user); if (!q) return GONE; const m = lastMail(b, q), at = [whereIs(b, q), m ? mailState(b, m.email_id) : {}].find(x => x.state === 'unsure'); if (!at) return { error: "This email doesn't need checking." };
  const r = b.email.settle(at.out.id, wasSent, user); if (r.error) return r; closeSent(b); return { ok: true, said: wasSent ? 'Saved as sent' : 'Saved as not sent. You can send it again' };
}

// ---------- asking about it ----------
const lastMail = (b, q) => b.db.prepare('SELECT * FROM quote_mails WHERE quote_id=? ORDER BY id DESC LIMIT 1').get(q.id) ?? null;
// The next email about this quote, with the standard words until someone writes others. Null when it can't go by email. Only reads: one that isn't there yet has no id
export function nextMail(b, q) {
  const c = b.customers.get(q.customer_id, TEAM), had = lastMail(b, q), lang = langOf(c); if (whereIs(b, q).state !== 'sent') return null; if (had && had.state !== 'sent') return had;
  if (c.brands[q.brand_id].emailsStopped || !b.brands.own(q.brand_id).mailbox || !openEmails(b, c).some(x => !x.wrong_at)) return null; const fill = (t) => fillIn(t, { name: c.name, validUntil: q.valid_until, lang });
  return { id: null, quote_id: q.id, subject: tidy(q.email_id ? `Re: ${q.subject}` : fill(ASK[lang].subject), LIMITS.subject), body: fill(ASK[lang].body), by: 'standard', state: 'draft', email_id: null };
}
export function mailFor(b, q) {
  const m = nextMail(b, q); if (!m || m.id) return m;
  b.db.prepare('INSERT INTO quote_mails (quote_id,subject,body,created_at) VALUES (?,?,?,?)').run(q.id, m.subject, m.body, b.now()); return lastMail(b, q);
}
// What Claude may know about a quote: what is in it, and how often we asked. No price
export const textsOf = (b, q) => ({ items: linesOf(b, q.id).map(l => l.name), asked: b.db.prepare(`SELECT COUNT(*) n FROM quote_mails WHERE quote_id=? AND state='sent'`).get(q.id).n });
const mailWords = ({ subject, body }) => { const head = lineOf(subject, LIMITS.subject), text = String(body ?? '').replace(/\r\n?/g, '\n').trim(); return !head || head.length > LIMITS.subject ? no(`Write a subject of at most ${LIMITS.subject} letters.`, 'subject') : !text || text.length > LIMITS.body ? no(`Write an email of at most ${LIMITS.body} letters.`, 'body') : { subject: head, body: text }; };
const BUSY = { error: 'It is being written again now. Stop that first, or wait a moment.' }, NEWER = { error: 'This email was changed meanwhile. Choose which text you want.', newer: true };
const busy = (b, m) => b.agents.comments(TOOL, `m${m.id}`)[0]?.state === 'working';
// version: of the text that the person had in front of them. So words typed into an old text never go over a new one
// A person's words raise it too, so the second of two people chooses as well
export const saveMail = (b, ...a) => b.together(() => saveMailIn(b, ...a));
function saveMailIn(b, id, { version, ...x }, user) {
  const q = mine(b, id, user); if (!q) return GONE; const m = mailFor(b, q); if (!m) return { error: 'There is no email to write for this quote.' }; if (mailState(b, m.email_id).state) return { error: 'This email is on its way already.' }; if (busy(b, m)) return BUSY; if (version != null && version !== m.version) return NEWER; const w = mailWords(x); if (w.error) return w;
  if (w.subject !== m.subject || w.body !== m.body) set(b, 'quote_mails', m.id, { ...w, by: 'person', version: m.version + 1, state: 'draft', approved_by: null, approved_at: null, email_id: null, ...touch(b, m) }); return { ...show(b, id, user), ok: true, said: 'Saved' };
}
// A person has worked on what an agent wrote: from now on it never goes back to the agent by itself
const touch = (b, m) => (m.agent ? { touched_at: m.touched_at ?? b.now(), back_why: null } : {});
// What Claude wrote. comment: a person asked for something different
export function writeMail(b, id, x, task, comment = false) {
  const q = mine(b, id, TEAM); if (!q) return GONE; const m = mailFor(b, q); if (!m) return { error: 'There is no email to write for this quote.' }; if (mailState(b, m.email_id).state) return { error: 'This email is on its way already.' }; const w = mailWords(x); if (w.error) return w;
  set(b, 'quote_mails', m.id, { ...byClaude(m, w, task, comment), ...(comment && { touched_at: m.touched_at ?? b.now() }), state: 'draft', approved_by: null, approved_at: null, email_id: null }); return { ok: true };
}
export function earlierMail(b, m, words) { set(b, 'quote_mails', m.id, { ...earlier(m, words), touched_at: m.touched_at ?? b.now(), back_why: null }); return { ok: true }; }
// An email about a quote that a person may still change, by its own id: { m, q, c }, or null
export function openMail(b, id) {
  const m = b.db.prepare('SELECT * FROM quote_mails WHERE id=?').get(Number(id) || 0), q = m && m.state !== 'sent' && mine(b, m.quote_id, TEAM), c = q && b.customers.get(q.customer_id, TEAM);
  return c && !c.never && whereIs(b, q).state === 'sent' && lastMail(b, q).id === m.id && !mailState(b, m.email_id).state ? { m, q, c } : null;
}
export function approveMail(b, id, { subject, body, contactId }, user) {
  const q = mine(b, id, user), m = q && lastMail(b, q); if (!q) return GONE; if (whereIs(b, q).state !== 'sent' || !m || m.state === 'sent' || mailState(b, m.email_id).state) return { error: 'This email is on its way, or the quote was answered.' }; if (busy(b, m)) return BUSY; if (subject !== m.subject || body !== m.body) return { error: 'The email was changed since. Read it again first.' };
  const first = q.email_id ? b.email.read(q.email_id) : null, mark = touch(b, m), same = () => { const n = lastMail(b, q); return !!n && ['id', 'state', 'version', 'subject', 'body', 'email_id'].every(k => n[k] === m[k]) && rowOf(b, q.id)?.state === 'sent'; }; let sent;
  if (!b.together(() => same() && (Object.keys(mark).length && set(b, 'quote_mails', m.id, mark), true))) return CHANGED; // also after Undo: a person has read it
  return undoable(b, user, q.customer_id, () => {
    if (!same()) return CHANGED; sent = b.email.queue({ tool: 'quoter', ref: `quote-mail-${m.id}`, customerId: q.customer_id, contactId, brandId: q.brand_id, subject: m.subject, body: m.body, inReplyTo: first?.message_id ?? null, approvedBy: user }); if (sent.error) return sent;
    set(b, 'quote_mails', m.id, { state: 'approved', approved_by: user.id, approved_at: b.now(), email_id: sent.id }); set(b, 'quotes', q.id, { look_first: 0 }); const d = decide(b, ofMail(b, q, m), { result: 'approved' }, user); return d.error ? d : { said: 'Approved. It leaves soon' };
  }, () => b.email.takeBack(sent.id));
}
// A follow-up that waits to leave doesn't leave after an answer
function stopMail(b, q, user) {
  const m = lastMail(b, q), at = m && m.state === 'approved' ? mailState(b, m.email_id) : null; if (at?.state === 'waiting') b.email.takeBack(at.out.id); if (!m || m.state === 'sent' || ['sending', 'unsure'].includes(at?.state)) return;
  decide(b, ofMail(b, q, m), { result: 'skipped', reason: 'customer' }, user); b.db.prepare('DELETE FROM quote_mails WHERE id=?').run(m.id);
}
export function answer(b, id, { answer: what, why }, user) {
  const q = mine(b, id, user); if (!q) return GONE; if (!['yes', 'no'].includes(what)) return { error: 'Choose what they said.' }; if (!['sent', 'accepted', 'declined'].includes(q.state)) return { error: 'This quote was not sent yet.' }; if (q.answer === what || q.state === 'accepted') return { error: 'Their answer is saved already.' };
  const m = lastMail(b, q), waiting = m?.state === 'approved' && mailState(b, m.email_id).state === 'waiting';
  return undoable(b, user, q.customer_id, () => {
    stopMail(b, q, user); const step = stepFor(b, q, 'quote_answer'); if (step) b.next.done(step.id, what === 'yes' ? 'said yes' : 'said no', user); set(b, 'quotes', q.id, { state: what === 'yes' ? 'accepted' : 'declined', answer: what, answered_at: b.now(), why: what === 'no' ? tidy(why, LIMITS.reason) || null : null });
    b.history.add({ customerId: q.customer_id, brandId: q.brand_id, tool: 'quoter', what: `quote_${what}`, text: [`Quote ${q.number}`, what === 'no' && tidy(why, LIMITS.reason)].filter(Boolean).join('. '), amountPaise: q.total_paise, user });
    const r = b.customers.setStatus(q.customer_id, q.brand_id, what === 'yes' ? 'client' : 'lost', user, { tool: 'quoter' }); if (r.error) return r; if (what === 'no') return { said: 'Saved as no' }; // a client stays a client
    const next = b.next.add({ type: 'invoice', ref: String(q.id), customerId: q.customer_id, brandId: q.brand_id, line: 'Make the invoice in Papertrail', user }); return next.error ? next : { said: 'Saved. They are a client now' };
  }, () => (waiting ? { error: 'This can\'t be undone, because an email about the quote was stopped.' } : null));
}
// Another quote with its own number. The old one is closed, and its lines come along at today's prices
export function newVersion(b, id, user) {
  const q = mine(b, id, user), at = q && whereIs(b, q); if (!q) return GONE; if (!['issued', 'sent', 'ran out', 'declined'].includes(at.state)) return { error: at.state === 'accepted' ? 'They said yes to this one. Write another quote for them.' : 'Change this quote instead. It has not left yet.' }; const c = b.customers.get(q.customer_id, user); if (c.never) return NEVER;
  const m = lastMail(b, q), waiting = m?.state === 'approved' && ['waiting', 'sending', 'unsure'].includes(mailState(b, m.email_id).state); if (waiting) return { error: 'An email about this quote is on its way. Wait a minute.' };
  return undoable(b, user, q.customer_id, () => {
    const s = b.next.add({ type: 'quote', ref: `after-${q.id}`, customerId: q.customer_id, brandId: q.brand_id, line: `New version of quote ${q.number}`, user }); if (s.error) return s; if (ofStep(b, s.id)) return { said: 'It was there already', job: `step-${s.id}` };
    if (q.state !== 'declined') { stopMail(b, q, user); const step = stepFor(b, q, 'quote_answer') ?? b.next.get(q.action_id, user); if (step && !step.doneAt) b.next.done(step.id, 'new version', user); set(b, 'quotes', q.id, { state: 'replaced' }); }
    const n = draftFor(b, b.next.get(s.id, user), user, { discount: q.discount, replaces: q.id }); for (const l of linesOf(b, q.id)) b.db.prepare('INSERT INTO quote_lines (quote_id,place,price_id,name,qty,price_paise,tax_rate,sac) VALUES (?,?,?,?,?,?,?,?)').run(n.id, l.place, l.price_id, l.name, l.qty, l.price_paise, l.tax_rate, l.sac);
    sync(b, rowOf(b, n.id)); return { said: 'New version made', job: `step-${s.id}` };
  });
}

// ---------- the invoice, made in Papertrail by the owner ----------
export function invoice(b, id, { number, dueAt }, user) {
  const q = mine(b, id, user), step = q && stepFor(b, q, 'invoice'); if (!step) return GONE; if (q.invoice_json) return { error: 'The invoice is saved already.' }; const n = lineOf(number, LIMITS.number); if (!n || n.length > LIMITS.number) return no('Type the number of the invoice.', 'number'); const today = dayStart(b.now()); if (!Number.isFinite(dueAt) || dayStart(dueAt) < today || dueAt > today + 366 * DAY) return no('Choose the day it has to be paid by.', 'due');
  return undoable(b, user, q.customer_id, () => { set(b, 'quotes', q.id, { invoice_json: JSON.stringify({ number: n, dueAt: dayStart(dueAt), madeAt: b.now(), paidAt: null }) }); b.next.done(step.id, 'invoice made', user); const r = b.next.add({ type: 'invoice', ref: String(q.id), customerId: q.customer_id, brandId: q.brand_id, dueAt: dayStart(dueAt) + DAY, when: 'day', line: `Was invoice ${n} paid?`, user }); return r.error ? r : { said: `Saved. You see it again when it is late` }; });
}
export function paid(b, id, user) {
  const q = mine(b, id, user), i = q?.invoice_json && JSON.parse(q.invoice_json); if (!q) return GONE; if (!i) return { error: 'Save the invoice first.' }; if (i.paidAt) return { error: 'It is saved as paid already.' };
  return undoable(b, user, q.customer_id, () => { set(b, 'quotes', q.id, { invoice_json: JSON.stringify({ ...i, paidAt: b.now() }) }); const step = stepFor(b, q, 'invoice'); if (step) b.next.done(step.id, 'paid', user); b.history.add({ customerId: q.customer_id, brandId: q.brand_id, tool: 'quoter', what: 'paid', text: `Invoice ${i.number}`, amountPaise: q.total_paise, user }); return { said: 'Saved as paid' }; });
}

// ---------- by itself ----------
export function closeSent(b) {
  const each = (rows, work) => { for (const x of rows) try { b.together(() => work(x)); } catch (e) { console.error('Quoter:', e); } }; // the others go on
  each(b.db.prepare(`SELECT * FROM quotes WHERE state='issued' AND email_id IS NOT NULL`).all(), q => { const at = whereIs(b, q); if (at.state !== 'sent') return; set(b, 'quotes', q.id, { state: 'sent', sent_at: at.out.sent_at, look_first: 0 }); after(b, rowOf(b, q.id), null); });
  // Two customers were joined, and only one of their jobs stayed. Undo of that takes 10 seconds, so this waits
  each(b.db.prepare(`SELECT * FROM quotes q WHERE state='asking' OR (state='draft' AND EXISTS (SELECT 1 FROM quote_lines WHERE quote_id=q.id))`).all(), q => { const step = b.next.get(q.action_id, TEAM); if (step?.how === 'joined' && step.doneAt < b.now() - 15_000) reopen(b, q); });
  each(b.db.prepare(`SELECT * FROM quote_mails WHERE state='approved'`).all(), m => { const at = mailState(b, m.email_id), q = rowOf(b, m.quote_id); if (at.state !== 'sent') return; set(b, 'quote_mails', m.id, { state: 'sent', sent_at: at.out.sent_at }); const step = stepFor(b, q, 'quote_answer'); if (step) b.next.move(step.id, askOn(b, q) ?? dayStart(b.now()) + 7 * DAY, 'day', TEAM); });
}
// A quote without an answer is never forgotten, also when its job was closed somewhere else
export function keepAsking(b) {
  for (const q of b.db.prepare(`SELECT * FROM quotes WHERE state='sent'`).all()) { const c = b.customers.get(q.customer_id, TEAM); if (c && !c.never && c.brands[q.brand_id].status !== 'lost' && !stepFor(b, q, 'quote_answer')) askStep(b, q, askOn(b, q) ?? dayStart(b.now())); }
}
export const tidyUp = (b) => tidyPdfs(b, 'quoter', 'quotes', b.db.prepare('SELECT file f FROM quotes WHERE file IS NOT NULL').all().map(r => r.f));
export const note = (b) => { const open = b.db.prepare(`SELECT * FROM quotes WHERE state='sent'`).all().filter(q => !ranOut(q.valid_until, b.now())); return open.length ? `${open.length} ${open.length === 1 ? 'quote waits' : 'quotes wait'} for an answer.` : null; };
