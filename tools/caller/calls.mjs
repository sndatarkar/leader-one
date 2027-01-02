// What the work side shows, what each result does, and the counts. A result is saved all or nothing, and can be undone for 10 seconds.
import { reached } from '../../base/history.mjs';
import { isMobile } from '../../base/policy.mjs';
import { samePhone } from '../../base/text.mjs';
import { settings } from './db.mjs';
import { held, isPromised, press, quiet, stopFor, used } from './pace.mjs';
import { callingDay, DAY, daysLeft, fillIn, LANGUAGES, LIMITS, openNow, RESULTS, sayWhen, shortTime, startOfDay, startsAgain, telOf, TRIES, UNANSWERED, weekStart } from './rules.mjs';
import { decisionOf, refOf, TOOL } from './written.mjs';

const byId = new Map(RESULTS.map(r => [r.id, r])), STEP = { call: 'Call', email: 'Write email', sample: 'Make sample', quote: 'Write quote' };
const calls = (b, where, ...a) => b.db.prepare(`SELECT * FROM calls WHERE undone_at IS NULL AND ${where}`).all(...a);
const between = (b, from, to) => b.db.prepare(`SELECT COUNT(*) calls, COALESCE(SUM(result NOT IN (${UNANSWERED.map(() => '?')})),0) answered, COALESCE(SUM(result='interested'),0) interested FROM calls WHERE undone_at IS NULL AND at>=? AND at<?`).get(...UNANSWERED, from, to);

// ---------- the list ----------
export function countLine(b, user) { const n = used(b, user), { target, most } = settings(b); return `${n} of ${n > target ? most : target} calls today`; }
export function jobs(b, user) {
  const now = b.now(), s = settings(b), tomorrow = startOfDay(now) + DAY, stop = stopFor(b, user, false), shut = openNow(now, s) ? '' : startsAgain(now, s), wrote = b.history.replies(now - LIMITS.window + 1, user);
  return b.next.open({ tool: 'caller', user }).filter(x => x.type === 'call').map(x => {
    const tries = x.fill.tries ?? 0, free = x.when === 'day', day = callingDay(x.dueAt, s), due = (free ? day : x.dueAt) < tomorrow, old = free && day < tomorrow - DAY; // without a time, a Sunday means Monday
    return { id: `step-${x.id}`, type: 'call', customerId: x.customerId, brandId: x.brandId, title: x.name ?? '', ...(!free && { mark: shortTime(x.dueAt) }), line: [x.line ?? x.fill.why, tries && `Try ${tries + 1}`].filter(Boolean).join('. '), note: x.note, when: x.when, promised: isPromised(x),
      dueAt: free ? (old ? tomorrow : day + DAY) - 1 : x.dueAt, // behind that day's calls with a time. One left from before stands with today's, or it would come before a promise
      // Promises, then who wrote lately with the newest first, then the rest. A written question allows a business call for 7 days
      rank: free && due ? (wrote.has(x.customerId) ? 1 + (now - wrote.get(x.customerId)) / LIMITS.window : old ? 2.5 : 3) : 0,
      order: tries ? 0 : 1, folded: !due || isPromised(x) ? '' : (free && shut) || (x.when === 'at' || free ? stop : '') };
  });
}

// ---------- one call ----------
const phones = (c) => c.contacts.filter(x => !x.wrong && x.kind !== 'email').sort((x, y) => isMobile(y.value) - isMobile(x.value)).filter((x, i, all) => all.findIndex(y => samePhone(y.value) === samePhone(x.value)) === i);
const mobileOf = (c) => { const x = c.contacts.filter(y => !y.wrong && y.kind !== 'email' && isMobile(y.value)).sort((p, q) => (q.kind === 'whatsapp') - (p.kind === 'whatsapp'))[0]; return x ? '91' + samePhone(x.value) : null; };
const hasEmail = (c) => c.contacts.some(x => !x.wrong && x.kind === 'email');
const NEXT = (c, brand) => ['call', ...(hasEmail(c) ? ['email'] : []), ...(brand.quotes ? ['sample', 'quote'] : [])];

const NONE = 'none on Google', siteOf = (c) => c.website || (c.facts.website?.value !== NONE && c.facts.website?.value) || null;
export function facts(c) {
  const { rating, reviews, website } = c.facts, none = website?.value === NONE, site = siteOf(c);
  return [site ? `Website: ${site}.` : none ? 'No website found on Google.' : 'Website not checked yet.',
    rating ? `Rated ${rating.value}${reviews ? ` by ${reviews.value} people` : ''} on Google.` : 'Google rating not checked yet.', ...(hasEmail(c) ? [] : ['No email address saved.'])];
}
export const lastSaid = (history) => history.find(h => h.said && !h.test) ?? null;
export const lastTalk = (history) => history.find(h => reached(h) && !h.test) ?? null;
// Claude's lines, unless we talked or they wrote since. Then they may say something that is no longer so
export function prepared(b, c, brandId, history) {
  const n = b.db.prepare(`SELECT * FROM call_notes WHERE brand_id=? AND customer_id IN (SELECT value FROM json_each(?)) ORDER BY written_at DESC LIMIT 1`).get(brandId, JSON.stringify(c.ids)); if (!n) return null;
  const since = Math.max(lastSaid(history)?.at ?? 0, lastTalk(history)?.at ?? 0); return n.written_at >= since ? n : null;
}

// Which of the open calls wait for lines: nobody in the customer's group is blocked, and prepared() would say null. Asked for all at once, because opening hundreds of customers holds up the app
export function unprepared(b, steps, user) {
  const who = b.customers.many(steps.map(s => s.customerId), user), brands = new Set(b.brands.all().map(x => x.id)), open = steps.filter(s => who.has(s.customerId) && !who.get(s.customerId).never && brands.has(s.brandId)), idsOf = (s) => who.get(s.customerId).ids;
  const notes = new Map(b.db.prepare('SELECT customer_id id, brand_id brand, written_at at FROM call_notes WHERE customer_id IN (SELECT value FROM json_each(?))').all(JSON.stringify(open.flatMap(idsOf))).map(n => [`${n.id} ${n.brand}`, n.at]));
  const written = new Map(); for (const s of open) { const all = idsOf(s).map(id => notes.get(`${id} ${s.brandId}`)).filter(at => at !== undefined); if (all.length) written.set(s.id, Math.max(...all)); } if (!written.size) return open;
  const from = Math.min(...written.values()), since = b.history.latest(open.filter(s => written.has(s.id)).map(s => s.customerId), from, user), wrote = b.history.replies(from, user); // also to the older tools, whose lines aren't in the history. It may count an empty one, so those few are opened
  return open.filter(s => {
    const at = written.get(s.id), id = s.customerId; if (at === undefined) return true; const after = since.get(id)?.filter(h => h.at > at) ?? [];
    return !!(lastSaid(after) || lastTalk(after)) || (wrote.get(id) > at && !prepared(b, b.customers.get(id, user), s.brandId, b.history.of(id, user)));
  });
}

const GONE = { error: "Can't find that call." };
// The step, its customer and brand, or why not. A call that is done says what was saved
function find(b, id, user) {
  const s = b.next.get(id, user); if (!s || s.type !== 'call' || s.tool !== 'caller') return GONE;
  if (s.doneAt) { const saved = calls(b, 'action_id=?', s.id)[0]; return { error: saved ? `${byId.get(saved.result)?.name ?? 'A result'} was saved for this call already.` : 'This call was already done.' }; }
  const c = b.customers.get(s.customerId, user), brand = b.brands.own(s.brandId); return c && brand ? { s, c, brand } : GONE;
}
// What a person asked to be different in the lines of this call
function saidOf(b, s) { const comments = b.agents.comments(TOOL, refOf(s)); return { asked: { comments, why: comments[0]?.state === 'waits' ? b.agents.waits(TOOL, refOf(s)) : null, no: null } }; }
export function job(b, id, user) {
  const f = find(b, id, user); if (f.error) return f; const { s, c, brand } = f, history = b.history.of(c.id, user), said = lastSaid(history), talk = lastTalk(history), note = prepared(b, c, brand.id, history), st = settings(b), words = st.words(brand.id), wrote = history.find(h => h.what === 'reply' && !h.test && daysLeft(h.at, b.now())), of = (kind) => c.contacts.filter(x => !x.wrong && x.kind === kind).map(x => x.value);
  const filled = (texts) => Object.fromEntries(LANGUAGES.map(l => [l, fillIn(texts[l], { name: c.name, brand: brand.name })])), message = filled(words.message); if (note) message[note.language] = note.whatsapp; if (note) b.agents.opened(decisionOf(s, note), user); // a person has them in front of them
  return { id: s.id, why: s.fill.why ?? null, line: s.line, note: s.note, tries: s.fill.tries ?? 0, promised: isPromised(s), customer: { id: c.id, name: c.name, kind: c.kind, area: c.area }, brand: { id: brand.id, name: brand.name },
    numbers: phones(c).map(x => ({ id: x.id, value: x.value, person: x.person, mobile: isMobile(x.value) })), whatsapp: mobileOf(c), email: hasEmail(c),
    said: said && { at: said.at, text: said.said, language: said.language }, talk: talk && { at: talk.at, text: talk.text }, language: [c.language, said?.language].find(l => LANGUAGES.includes(l)) ?? null,
    say: note ? { mr: note.say_mr, hi: note.say_hi, en: note.say_en } : filled(words.say), message, from: note ? 'claude' : 'standard', lines: note ? { agent: note.agent, ...saidOf(b, s) } : null, facts: facts(c), next: NEXT(c, brand),
    wrote: wrote ? { at: wrote.at, left: daysLeft(wrote.at, b.now()) } : null, client: c.brands[brand.id].status === 'client', triedAt: s.fill.triedAt ?? null, pace: { used: used(b, user), most: st.most, stop: stopFor(b, user, isPromised(s)), held: held(b) && used(b, user) < st.most, quiet: quiet(b, user) },
    answers: st.answers(brand.id), hours: { days: st.days, start: st.start, end: st.end }, about: { person: c.contacts.find(x => !x.wrong && x.person)?.person ?? null, emails: of('email'), website: siteOf(c) }, sofar: history.filter(h => !h.test).slice(0, 5) };
}

// One press of Call, by a person: the link for their phone, or why not. Without a link they dial the number by hand
export const dial = (b, id, d, user) => b.together(() => {
  const f = find(b, id, user); if (f.error) return f; const all = phones(f.c), number = d.contactId == null ? all[0] : all.find(x => x.id === Number(d.contactId));
  if (!all.length) return { error: 'There is no number to call. Add one to the customer first.' }; if (!number) return { error: 'That number was changed. Load this page again.' };
  const r = press(b, f.s, user); if (!r.ok || r.again) return r;
  if (process.env.PRACTICE === '1') return { ...r, link: null, practice: true }; // an invented number could be somebody's
  return { ...r, link: telOf(number.value), number: number.value };
});

// ---------- a result ----------
const YEAR = 366 * DAY;
// When they want the call: a time is theirs and is kept. A day alone moves to a day we call on
function asked(b, { dueAt, when }, hours) {
  const now = b.now(); if (!Number.isFinite(dueAt) || !['at', 'day'].includes(when) || dueAt > now + YEAR) return { error: 'Choose a day and a time.' };
  if (when === 'at') return dueAt < now - 60_000 ? { error: 'Choose a time later than now.' } : { dueAt, when };
  return dueAt < startOfDay(now) ? { error: 'Choose today or a later day.' } : { dueAt: callingDay(dueAt, hours), when };
}
export function saveResult(b, id, d, user) {
  const r = byId.get(d.result); if (!r) return { error: 'Choose how the call went.' }; if (d.note != null && typeof d.note !== 'string') return { error: 'Write the note as words.' };
  if (d.seconds != null && !(Number.isInteger(d.seconds) && d.seconds >= 0 && d.seconds <= 14_400)) return { error: "The time of this call isn't right. Load this page again." };
  const now = b.now(), hours = settings(b), words = (d.note ?? '').trim().slice(0, 2000); let callId;
  // What the base refuses in the middle takes everything back, and is said in the base's words
  const must = (x) => { if (x?.error) throw Object.assign(new Error(x.error), { said: x.error }); return x; };
  const work = () => {
    const f = find(b, id, user); if (f.error) return f; const { s, c, brand } = f, numbers = phones(c), number = d.contactId == null || r.id === 'never' ? numbers[0] : numbers.find(x => x.id === Number(d.contactId));
    if (r.id !== 'never' && !numbers.length) return { error: 'There is no number to call. Add one to the customer first.' }; if (r.id !== 'never' && !number) return { error: 'That number was changed. Load this page again.' };
    if (r.id === 'wrong' && d.contactId == null && numbers.length > 1) return { error: 'Choose which number was wrong.' };
    const next = r.id === 'interested' || r.id === 'details' ? d.next : undefined; if (r.id === 'interested' && !NEXT(c, brand).includes(next)) return { error: 'Choose what happens next.' };
    if (r.id === 'details' && next !== 'email' && !mobileOf(c)) return { error: 'WhatsApp needs a mobile number. Write an email instead.' }; if (r.id === 'details' && next === 'email' && !hasEmail(c)) return { error: 'There is no email address. Add one to the customer first.' };

    // Before the customer is marked: afterwards the database refuses a call to someone who said never
    callId = Number(b.db.prepare('INSERT INTO calls (action_id,customer_id,brand_id,user_id,contact_id,result,note,at,seconds) VALUES (?,?,?,?,?,?,?,?,?)').run(s.id, s.customerId, brand.id, user.id, number?.id ?? null, r.id, words || null, now, d.seconds ?? null).lastInsertRowid);
    // The lines were said, or nobody heard them. Asked first: after this talk they count as old
    const lines = prepared(b, c, brand.id, b.history.of(c.id, user)); if (lines) must(b.agents.decided({ ...decisionOf(s, lines), ...(number && !UNANSWERED.includes(r.id) ? { result: 'approved' } : { result: 'skipped', reason: 'customer' }) }, user));
    must(b.next.done(s.id, r.name, user)); must(b.history.add({ customerId: c.id, brandId: brand.id, tool: 'caller', what: 'call', text: [r.name, words].filter(Boolean).join('. '), user }));
    if (r.status) must(b.customers.setStatus(c.id, brand.id, r.status, user, { tool: 'caller' })); if (r.stop) must(b.customers.stopEmails(c.id, brand.id, `Phone call: ${r.name}`, user));
    const fill = { why: s.fill.why ?? 'We talked on the phone' }, again = (dueAt, when, more = {}) => must(b.next.add({ type: 'call', customerId: c.id, brandId: brand.id, dueAt, when, line: r.name, note: [s.note, words].filter(Boolean).join('\n') || null, fill, user, ...more }));
    const hand = (type) => must(b.next.add({ type, customerId: c.id, brandId: brand.id, dueAt: now, when: 'day', line: r.id === 'details' ? 'Asked for details on the phone' : 'Interested on the phone', note: words || null, fill: { why: `Phone call: ${r.name}` }, user }));
    const back = (dueAt, when) => `Back on the list ${sayWhen(dueAt, when, now).replace(/^(?=\d)/, 'on ')}`;

    if (r.id === 'interested' && next !== 'call') { hand(next); return { said: `Interested saved. ${STEP[next]} is next` }; }
    if (r.id === 'interested' || r.id === 'back') { const t = asked(b, d, hours); if (t.error) return t; again(t.dueAt, t.when, { line: r.id === 'back' ? 'You promised to call' : 'Interested' }); return { said: `${r.name} saved. ${back(t.dueAt, t.when)}` }; }
    if (r.days) { const day = callingDay(now + r.days * DAY, hours); if (next) hand(next); again(day, 'day', { line: r.id === 'details' ? 'Ask if they saw the details' : 'Said: not now' }); return { said: `${r.name} saved. ${next ? `${STEP[next]} is next. ` : ''}${back(day, 'day')}` }; }
    if (r.id === 'no_answer') {
      const tries = (s.fill.tries ?? 0) + 1; if (tries >= TRIES) return { said: `No answer saved. That was ${TRIES} times, so the calls stop` };
      const promised = s.dueAt >= startOfDay(now) + DAY, [day, when] = promised ? [s.dueAt, s.when] : [callingDay(now + DAY, hours), 'day']; // called too early: the day they were promised stays
      again(day, when, { line: s.line, note: s.note, fill: { ...s.fill, tries, triedAt: now } }); return { said: `No answer saved. ${back(day, when)}` };
    }
    if (r.id === 'wrong') { must(b.customers.wrongContact(number.id, user)); if (numbers.length < 2) return { said: 'Wrong number saved. There is no other number, so the calls stop' }; again(s.dueAt, s.when, { line: s.line, note: s.note, fill: s.fill }); return { said: 'Wrong number saved. Their other number is next' }; }
    if (r.id === 'never') { must(b.dnc.block(c.id, words || 'Said so on the phone', user)); return { said: 'Never contact saved for every tool' }; }
    return { said: `${r.name} saved` };
  };
  return b.undo.around(user, () => { try { const x = work(); return x.error ? x : { ok: true, ...x }; } catch (e) { if (e.said) return { error: e.said }; throw e; } }, () => { b.db.prepare('UPDATE calls SET undone_at=? WHERE id=?').run(b.now(), callId); });
}

// ---------- the counts ----------
export function numbers(b, user) {
  const now = b.now(), d = startOfDay(now), w = weekStart(now), all = between(b, 0, now + 1), { target } = settings(b);
  const lately = calls(b, '1=1 ORDER BY at DESC, id DESC LIMIT 60').map(x => ({ x, c: b.customers.get(x.customer_id, user) })).filter(({ c }) => c).slice(0, 20).map(({ x, c }) => ({ id: x.id, at: x.at, result: x.result, name: c.name, customerId: c.id, note: x.note, seconds: x.seconds }));
  return { target, today: between(b, d, d + DAY), week: between(b, w, w + 7 * DAY), lastWeek: between(b, w - 7 * DAY, w), early: all.calls < 50, lately };
}
