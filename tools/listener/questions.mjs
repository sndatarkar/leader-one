// What people asked, our reply to it, and what came of it. Nothing here reads a website or posts anything: a person does both.
import { hidePeople, tidy } from '../../base/text.mjs';
import { keep, ourNames, settings } from './db.mjs';
import { checkReply, dayStart, ENOUGH, isSunday, KEEP, HAS_LINK, LIMITS, mayCopy, MAY, monthStart, NAMED, readLink, RESULTS, SKIPS, titleOf } from './rules.mjs';

const DAY = 86_400_000, HOUR = 3_600_000, GONE = { error: "Can't find that question." }, LATER = { error: "This can't be undone, because it was changed again since." };
const one = (b, table, id) => b.db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(Number(id) || 0) ?? null, replyOf = (b, id) => b.db.prepare('SELECT * FROM listener_replies WHERE question_id=?').get(id) ?? null;
const set = (b, table, id, d) => b.db.prepare(`UPDATE ${table} SET ${Object.keys(d).map(k => `${k}=?`)} WHERE id=?`).run(...Object.values(d), id);
const insert = (b, table, d) => Number(b.db.prepare(`INSERT INTO ${table} (${Object.keys(d)}) VALUES (${Object.keys(d).map(() => '?')})`).run(...Object.values(d)).lastInsertRowid);
const countOf = (b, problemId) => b.db.prepare('SELECT COUNT(*) n FROM listener_questions WHERE problem_id=?').get(problemId).n;
const postedSince = (b, t) => b.db.prepare('SELECT COUNT(*) n FROM listener_replies WHERE posted_at>=?').get(t).n;
const line = (v, max) => tidy(v, max + 1), words = (v) => String(v ?? '').replace(/\r\n?/g, '\n').trim();
// Who asked is not kept, and neither is a number or an address
const personal = (s) => (hidePeople(s) !== s ? 'Leave out phone numbers and email addresses.' : NAMED.test(s) ? 'Leave out account names. We don\'t keep who asked.' : HAS_LINK.test(s) ? 'Leave links out here. The question has its own box for it.' : null);

// Everything a person changes can be undone for 10 seconds. Only the rows of Listener are put back here, the base does its own
const TABLES = ['listener_places', 'listener_problems', 'listener_questions', 'listener_replies'], same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
function change(b, user, said, touch, act) {
  const was = [], add = (t, row) => row && was.push({ t, id: row.id, was: row }); let rows;
  const r = b.undo.around(user, () => {
    for (const [t, id] of touch) add(t, one(b, t, id)); const newest = Object.fromEntries(TABLES.map(t => [t, b.db.prepare(`SELECT COALESCE(MAX(id),0) n FROM ${t}`).get().n]));
    const x = act(); if (x?.error) return x;
    for (const t of TABLES) for (const { id } of b.db.prepare(`SELECT id FROM ${t} WHERE id>?`).all(newest[t])) was.push({ t, id, was: null });
    rows = was.map(c => ({ ...c, is: one(b, c.t, c.id) })).filter(c => !same(c.was, c.is)); return { ok: true, said, ...x };
  }, () => {
    if (rows.some(c => !same(one(b, c.t, c.id), c.is))) return LATER;
    // New rows go last first: the reply before its question. The old ones come back before a new place or problem goes, and one that someone used meanwhile stays
    const made = rows.filter(c => !c.was).reverse(), kind = (c) => ({ listener_places: 'place_id', listener_problems: 'problem_id' })[c.t], drop = (c) => b.db.prepare(`DELETE FROM ${c.t} WHERE id=?`).run(c.id);
    made.filter(c => !kind(c)).forEach(drop);
    for (const c of rows.filter(x => x.was)) set(b, c.t, c.id, Object.fromEntries(Object.entries(c.was).filter(([k, v]) => v !== c.is[k])));
    for (const c of made.filter(kind)) if (!b.db.prepare(`SELECT 1 FROM listener_questions WHERE ${kind(c)}=?`).get(c.id)) drop(c);
  });
  return r;
}
const both = (b, q) => [['listener_questions', q.id], ['listener_replies', replyOf(b, q.id)?.id]];

// ---------- the parts of a question ----------
const stateOf = (q, r) => (r?.posted_at ? 'posted' : q.closed_at ? 'closed' : r?.copied_at ? 'copied' : r?.text ? 'ready' : 'write');
const openRows = (b) => b.db.prepare(`SELECT q.*, p.name place, r.text, r.copied_at, r.posted_at, r.from_backup, r.claude_text FROM listener_questions q JOIN listener_places p ON p.id=q.place_id LEFT JOIN listener_replies r ON r.question_id=q.id WHERE q.closed_at IS NULL ORDER BY q.due_at, q.id`).all();
const tooLate = (b, q) => !q.copied_at && q.late_at <= b.now(); // one that was copied may be posted already, so it stays until someone says
const problemOf = (b, id) => { const p = id && one(b, 'listener_problems', id); return p ? { id: p.id, name: p.name, count: countOf(b, p.id), ideaAt: p.idea_at } : null; };

export function show(b, id, user) {
  const q = one(b, 'listener_questions', id); if (!q) return GONE; const r = replyOf(b, q.id), place = one(b, 'listener_places', q.place_id), brand = b.brands.get(q.brand_id), s = settings(b), owner = user.role === 'owner';
  return { id: q.id, state: stateOf(q, r), link: q.link, title: titleOf(q.asked) || `A question in ${place.name}`, asked: q.asked, askedGone: !!q.asked_deleted_at, at: q.added_at, place: { id: place.id, name: place.name, may: place.may_name }, brand: { id: brand.id, name: brand.name }, problem: problemOf(b, q.problem_id), ideaAt: q.idea_at,
    text: r?.text ?? '', claude: r?.claude_text && r.claude_text !== r.text ? r.claude_text : null, linkOk: !!r?.link_ok, copiedAt: r?.copied_at ?? null, postedAt: r?.posted_at ?? null, result: r?.result ?? null, fromBackup: !!r?.from_backup, why: q.why_closed, skipReason: q.skip_reason, closedAt: q.closed_at,
    names: ourNames(b, s), today: postedSince(b, dayStart(b.now())), perDay: s.perDay, problems: problemNames(b, q.brand_id), may: { copy: owner, place: owner } };
}
const problemNames = (b, brandId) => b.db.prepare('SELECT name FROM listener_problems WHERE brand_id=? ORDER BY name').all(brandId).map(p => p.name);
// What the form to add one needs
export const forAdding = (b) => ({ brands: b.brands.all().map(x => ({ id: x.id, name: x.name, problems: problemNames(b, x.id) })), places: b.db.prepare('SELECT name, may_name may FROM listener_places ORDER BY name').all() });

// ---------- finding and adding ----------
function problemFor(b, brandId, given) {
  const name = line(given, LIMITS.problem); if (!name) return { id: null }; if (name.length > LIMITS.problem) return { error: `Name the problem in at most ${LIMITS.problem} letters.`, box: 'problem' }; const wrong = personal(name); if (wrong) return { error: wrong, box: 'problem' };
  return { id: b.db.prepare('SELECT id FROM listener_problems WHERE brand_id=? AND name=?').get(brandId, name)?.id ?? insert(b, 'listener_problems', { brand_id: brandId, name }) };
}
const BEFORE = { posted: 'You already replied to this', late: 'This was here before, and it was too late', skipped: 'This was here before, and it was skipped', counted: 'This was counted already' };
export function add(b, d, user) {
  closeLate(b); const link = readLink(d.link); if (link.error) return { ...link, box: 'link' };
  const had = b.db.prepare('SELECT * FROM listener_questions WHERE link_key=?').get(link.key); if (had) { const r = replyOf(b, had.id); return { error: `${had.closed_at ? BEFORE[had.why_closed] : 'This is on your list already'}.`, box: 'link', id: had.id, again: !!had.closed_at && !r?.posted_at }; }
  const asked = words(d.asked), brand = b.brands.get(d.brandId), place = line(d.place, LIMITS.place) || link.place; let wrong;
  if (!asked) return { error: 'Write what they asked, in your own words.', box: 'asked' }; if (asked.length > LIMITS.asked) return { error: `Use at most ${LIMITS.asked} letters.`, box: 'asked' }; if ((wrong = personal(asked))) return { error: wrong, box: 'asked' };
  if (!brand) return { error: 'Choose which brand can help.', box: 'brand' }; if (place.length > LIMITS.place) return { error: `Use at most ${LIMITS.place} letters for the place.`, box: 'place' }; if (place !== link.place && (wrong = personal(place))) return { error: wrong, box: 'place' };
  if (!d.wantsReply && !line(d.problem, 1)) return { error: 'Choose what should come of it: a reply, or a problem to count.', box: 'reply' }; if (d.idea && !line(d.problem, 1)) return { error: 'Name the problem. That is what Poster gets.', box: 'problem' };
  const now = b.now(), s = settings(b);
  const known = b.db.prepare('SELECT id FROM listener_problems WHERE brand_id=? AND name=?').get(brand.id, line(d.problem, LIMITS.problem))?.id; return change(b, user, d.wantsReply ? 'Added' : 'Counted', [['listener_problems', known]], () => {
    const p = problemFor(b, brand.id, d.problem); if (p.error) return p; const placeId = b.db.prepare('SELECT id FROM listener_places WHERE name=?').get(place)?.id ?? insert(b, 'listener_places', { name: place });
    const id = insert(b, 'listener_questions', { link: link.link, link_key: link.key, place_id: placeId, brand_id: brand.id, asked, wants_reply: d.wantsReply ? 1 : 0, problem_id: p.id, added_by: user.id, added_at: now, due_at: dayStart(now), late_at: now + s.days * DAY, ...(!d.wantsReply && { closed_at: now, why_closed: 'counted' }) });
    if (d.wantsReply) insert(b, 'listener_replies', { question_id: id }); if (d.idea) { const r = ideaFor(b, one(b, 'listener_questions', id), user); if (r.error) return r; }
    return { id, job: d.wantsReply ? `q-${id}` : null };
  });
}
// One that was skipped, too late or only counted is wanted after all. Never one we replied to
export function again(b, id, { asked, brandId, problem, idea: wanted }, user) {
  closeLate(b); const q = one(b, 'listener_questions', id); if (!q) return GONE; const r = replyOf(b, q.id); if (r?.posted_at) return { error: 'You already replied to this question.' }; if (!q.closed_at) return { error: 'This is on your list already.' };
  const text = words(asked) || q.asked; if (!text) return { error: 'Write again what they asked. The old words were deleted.', box: 'asked' }; if (text.length > LIMITS.asked) return { error: `Use at most ${LIMITS.asked} letters.`, box: 'asked' }; const wrong = personal(text); if (wrong) return { error: wrong, box: 'asked' };
  const now = b.now(), brand = b.brands.get(brandId)?.id ?? q.brand_id, name = line(problem, LIMITS.problem), known = b.db.prepare('SELECT id FROM listener_problems WHERE brand_id=? AND name=?').get(brand, name)?.id;
  return change(b, user, 'On your list again', [...both(b, q), ['listener_problems', known]], () => {
    const p = name ? problemFor(b, brand, problem) : { id: brand === q.brand_id ? q.problem_id : null }; if (p.error) return p;
    set(b, 'listener_questions', q.id, { brand_id: brand, problem_id: p.id, asked: text, asked_deleted_at: null, wants_reply: 1, closed_at: null, why_closed: null, skip_reason: null, due_at: dayStart(now), late_at: now + settings(b).days * DAY }); if (!r) insert(b, 'listener_replies', { question_id: q.id }); else if (r.from_backup) set(b, 'listener_replies', r.id, { copied_text: r.copied_text ?? r.text, copied_at: now });
    if (name && wanted && !q.idea_at) { const x = ideaFor(b, one(b, 'listener_questions', q.id), user); if (x.error) return x; } return { job: `q-${q.id}` };
  });
}
export function setPlace(b, id, { may }, user) {
  const p = one(b, 'listener_places', id); if (!p) return { error: "Can't find that place." }; if (!Object.hasOwn(MAY, may)) return { error: 'Choose yes, only if they ask, or no.' };
  return change(b, user, 'Saved', [['listener_places', p.id]], () => set(b, 'listener_places', p.id, { may_name: may, read_at: b.now(), user_id: user.id }) && null);
}
export function setProblem(b, id, { name }, user) {
  const q = one(b, 'listener_questions', id); if (!q) return GONE; if (!line(name, 1) && q.why_closed === 'counted') return { error: 'This question is here to be counted, so it needs a problem.', box: 'problem' };
  return change(b, user, line(name, 1) ? 'Counted' : 'Not counted any more', [['listener_questions', q.id]], () => { const p = problemFor(b, q.brand_id, name); if (p.error) return p; set(b, 'listener_questions', q.id, { problem_id: p.id }); });
}

// ---------- the reply ----------
const ASK_FIRST = { error: 'Say first whether you posted the reply.' };
export function saveReply(b, id, { text, linkOk }, user) {
  const q = one(b, 'listener_questions', id), r = q && replyOf(b, q.id); if (!r) return GONE; const state = stateOf(q, r), t = words(text); if (state === 'posted' || state === 'closed') return { error: 'This question is closed.' }; if (state === 'copied') return ASK_FIRST;
  if (t.length > LIMITS.reply) return { error: `Use at most ${LIMITS.reply} letters.`, box: 'text' };
  set(b, 'listener_replies', r.id, { text: t, link_ok: linkOk ? 1 : 0, user_id: user.id }); return { ...show(b, id, user), ok: true, said: 'Saved' };
}
// From the Claude app. The words of a person stay, and Claude's are shown beside them
export const offer = (b, id, text) => b.together(() => { const r = replyOf(b, id); if (!r || r.copied_at) return { error: 'This question is not on the list any more. Leave it out.' }; set(b, 'listener_replies', r.id, { claude_text: text, ...(!r.text && { text }) }); return { ok: true }; });
export const checksOf = (b, q, text, linkOk) => checkReply({ text, linkOk, may: one(b, 'listener_places', q.place_id).may_name, names: ourNames(b), today: postedSince(b, dayStart(b.now())), perDay: settings(b).perDay });
// The person takes exactly these words along. Only the owner, because it is posted from the owner's own account
export function copied(b, id, { text, linkOk }, user) {
  const q = one(b, 'listener_questions', id), r = q && replyOf(b, q.id); if (!r) return GONE; const state = stateOf(q, r); if (state === 'posted') return { error: 'You already replied to this question.' }; if (state === 'closed') return { error: 'This question is closed.' }; if (r.from_backup) return ASK_FIRST;
  const t = words(text), stop = checksOf(b, q, t, !!linkOk).find(c => c.kind === 'stop'); if (stop) return { error: stop.text };
  set(b, 'listener_replies', r.id, { text: t, link_ok: linkOk ? 1 : 0, copied_text: t, copied_at: r.copied_at ?? b.now(), user_id: user.id }); return { ...show(b, id, user), ok: true, said: 'Copied' };
}
export function posted(b, id, { yes }, user) {
  const q = one(b, 'listener_questions', id), r = q && replyOf(b, q.id); if (!r) return GONE; const state = stateOf(q, r); if (state === 'posted') return { error: 'You said so already.' }; if (state !== 'copied') return { error: 'Copy the reply first.' }; if (typeof yes !== 'boolean') return { error: 'Choose yes or not yet.' };
  if (!yes) return change(b, user, 'Not posted yet', both(b, q), () => { set(b, 'listener_replies', r.id, { copied_text: null, copied_at: null, from_backup: 0 }); set(b, 'listener_questions', q.id, { late_at: Math.max(q.late_at, b.now() + DAY) }); }); // the person is at it now
  const now = b.now(), place = one(b, 'listener_places', q.place_id).name;
  return change(b, user, 'Posted', both(b, q), () => {
    set(b, 'listener_replies', r.id, { posted_at: now, user_id: user.id }); set(b, 'listener_questions', q.id, { closed_at: now, why_closed: 'posted' });
    const h = b.history.add({ what: 'online_reply', tool: 'listener', brandId: q.brand_id, text: `Replied in ${place}`, user }); if (h.error) return h; // never what they asked: a line of the history can't be deleted
  });
}
export function result(b, id, { result: what }, user) {
  const q = one(b, 'listener_questions', id), r = q && replyOf(b, q.id); if (!r?.posted_at) return { error: 'Nothing was posted for this question.' }; if (!Object.hasOwn(RESULTS, what)) return { error: 'Choose what happened.' }; if (r.result) return { error: 'You answered this already.' };
  const place = one(b, 'listener_places', q.place_id).name;
  return change(b, user, `Saved: ${RESULTS[what].toLowerCase()}`, both(b, q), () => { set(b, 'listener_replies', r.id, { result: what, result_at: b.now() }); if (what === 'none') return null; const h = b.history.add({ what, tool: 'listener', brandId: q.brand_id, text: what === 'signup' ? `Signed up after our reply in ${place}` : `Talked after our reply in ${place}`, user }); return h.error ? h : { talked: what === 'talk' }; });
}
export function skip(b, id, { reason }, user) {
  const q = one(b, 'listener_questions', id); if (!q) return GONE; if (q.closed_at) return { error: 'This question is closed already.' }; if (replyOf(b, q.id)?.copied_at) return ASK_FIRST; if (!Object.hasOwn(SKIPS, reason)) return { error: 'Choose why.' };
  return change(b, user, 'Skipped', both(b, q), () => { set(b, 'listener_questions', q.id, { closed_at: b.now(), why_closed: 'skipped', skip_reason: reason }); });
}
export function later(b, id, { dueAt }, user) {
  const q = one(b, 'listener_questions', id); if (!q || q.closed_at) return GONE; if (replyOf(b, q.id)?.copied_at) return ASK_FIRST; const now = b.now(); if (!Number.isFinite(dueAt) || dayStart(dueAt) <= dayStart(now) || dueAt > now + KEEP * DAY) return { error: `Choose a day after today, at most ${KEEP} days from now.` };
  return change(b, user, 'Moved', both(b, q), () => { const day = dayStart(dueAt); set(b, 'listener_questions', q.id, { due_at: day, late_at: Math.max(q.late_at, day + DAY) }); });
}

// ---------- ideas for Poster ----------
// Only the problem's name and a link go along, never what someone asked
const hasIdea = (b, p) => p.idea_at != null && b.now() - p.idea_at < KEEP * DAY; // the same idea twice in a month helps nobody
function giveIdea(b, p, link, user) { const r = b.next.add({ type: 'idea', ref: `problem-${p.id}`, brandId: p.brand_id, line: p.name, fill: { link }, user }); if (!r.error) set(b, 'listener_problems', p.id, { idea_at: b.now() }); return r; }
function ideaFor(b, q, user) {
  const p = one(b, 'listener_problems', q.problem_id); if (!p) return { error: 'Name the problem first. That is what Poster gets.', box: 'problem' }; if (q.idea_at) return { error: 'Poster has this idea already.' };
  if (!hasIdea(b, p)) { const r = giveIdea(b, p, q.link, user); if (r.error) return r; } set(b, 'listener_questions', q.id, { idea_at: b.now() }); return { ok: true };
}
export function idea(b, id, user) { const q = one(b, 'listener_questions', id); return q ? change(b, user, 'Poster has the idea', [...both(b, q), ['listener_problems', q.problem_id]], () => { const r = ideaFor(b, q, user); return r.error ? r : null; }) : GONE; }

// ---------- problems ----------
const quietOf = (p, s) => p.quiet_until_count ?? s.times;
export function problem(b, id) {
  const p = one(b, 'listener_problems', id); if (!p) return { error: "Can't find that problem." }; const all = b.db.prepare('SELECT q.id, q.link, q.added_at, l.name place FROM listener_questions q JOIN listener_places l ON l.id=q.place_id WHERE q.problem_id=? ORDER BY q.added_at DESC, q.id DESC').all(p.id), places = new Map(); for (const q of all) places.set(q.place, (places.get(q.place) ?? 0) + 1);
  return { id: p.id, name: p.name, brand: b.brands.get(p.brand_id).name, count: all.length, first: all.at(-1)?.added_at ?? null, last: all[0]?.added_at ?? null, ideaAt: p.idea_at, places: [...places].map(([name, n]) => ({ name, n })).sort((x, y) => y.n - x.n), links: all.slice(0, 10).map(q => ({ link: q.link, place: q.place, at: q.added_at })) };
}
// idea, todo or not now: all three keep it quiet until it was asked a few more times
export function problemDone(b, id, how, user) {
  const p = one(b, 'listener_problems', id); if (!p) return { error: "Can't find that problem." }; const said = { idea: 'Poster has the idea', todo: 'Copied', not: 'Not now' }[how]; if (!said) return { error: 'Choose what should come of it.' };
  return change(b, user, said, [['listener_problems', p.id]], () => {
    const n = countOf(b, p.id), link = b.db.prepare('SELECT link FROM listener_questions WHERE problem_id=? ORDER BY added_at DESC, id DESC LIMIT 1').get(p.id)?.link ?? null;
    if (how === 'idea' && !hasIdea(b, p)) { const r = giveIdea(b, p, link, user); if (r.error) return r; } set(b, 'listener_problems', p.id, { quiet_until_count: n + settings(b).more });
  });
}
// Which problems come back, and which places answer us. A few replies say nothing about a place
export function problems(b) {
  const rows = b.db.prepare(`SELECT p.id, p.name, p.brand_id, COUNT(q.id) n, MAX(q.added_at) last FROM listener_problems p JOIN listener_questions q ON q.problem_id=p.id GROUP BY p.id ORDER BY n DESC, last DESC`).all(), places = b.db.prepare(`SELECT l.id, l.name, l.may_name may, COUNT(q.id) questions, COUNT(r.posted_at) replies, COALESCE(SUM(r.result='talk'),0) talks, COALESCE(SUM(r.result='signup'),0) signups
    FROM listener_places l LEFT JOIN listener_questions q ON q.place_id=l.id LEFT JOIN listener_replies r ON r.question_id=q.id GROUP BY l.id ORDER BY signups DESC, talks DESC, replies DESC, l.name`).all(), names = new Map(b.brands.all().map(x => [x.id, x.name]));
  return { problems: rows.map(p => ({ id: p.id, name: p.name, brand: names.get(p.brand_id), count: p.n, last: p.last })), places, early: places.reduce((n, p) => n + p.replies, 0) < ENOUGH, enough: ENOUGH };
}
export function list(b) {
  return { rows: b.db.prepare(`SELECT q.*, l.name place, r.text, r.copied_at, r.posted_at, r.result FROM listener_questions q JOIN listener_places l ON l.id=q.place_id LEFT JOIN listener_replies r ON r.question_id=q.id ORDER BY q.added_at DESC, q.id DESC LIMIT 200`).all()
    .map(q => ({ id: q.id, title: titleOf(q.asked) || `A question in ${q.place}`, place: q.place, at: q.added_at, link: q.link, state: stateOf(q, q), why: q.why_closed, result: q.result })) };
}

// ---------- looking ----------
export function look(b, user) { const s = settings(b), names = new Map(b.brands.all().map(x => [x.id, x.name])); return { searches: s.searches.map((x, i) => ({ id: i, name: x.name, link: x.link, brand: names.get(x.brandId), openedAt: x.openedAt })), owner: user.role === 'owner' }; }
export function opened(b, id, { link }) { const s = settings(b), x = s.searches[Number(id)]; if (!x || x.link !== link) return { error: 'The searches were changed. Load this page again.' }; keep(b, { searches: s.searches.map(y => (y === x ? { ...x, openedAt: b.now() } : y)) }); return { ok: true }; }
export function looked(b, user) { const was = settings(b).lookedAt, now = b.now(); return b.undo.around(user, () => { keep(b, { lookedAt: now }); return { ok: true, said: 'Finished for today' }; }, () => (settings(b).lookedAt === now ? keep(b, { lookedAt: was }) : LATER)); }

// ---------- Today ----------
export function jobs(b, user) {
  const now = b.now(), today = dayStart(now), s = settings(b), owner = user.role === 'owner', out = [];
  if (!isSunday(now) && now >= today + s.hour * HOUR && (s.lookedAt ?? 0) < today && (owner || s.searches.length)) out.push({ id: 'look', type: 'look', mark: 'Look', title: 'Look for new questions', line: s.searches.length ? `${s.searches.length} ${s.searches.length === 1 ? 'search' : 'searches'}, about 10 minutes` : 'Add your first search', dueAt: today + s.hour * HOUR, when: 'day' });
  for (const q of openRows(b)) {
    if (tooLate(b, q)) continue; const state = stateOf(q, q), title = titleOf(q.asked), base = { id: `q-${q.id}`, type: 'question', title, brandId: q.brand_id, dueAt: q.due_at, when: 'day' };
    if (state === 'write') out.push({ ...base, mark: 'Reply', line: `${q.place}. Needs a reply` }); else if (state === 'ready') out.push({ ...base, mark: 'Ready', line: `${q.place}. ${owner ? 'Your reply is ready' : 'The reply waits for the owner'}`, ...(owner && q.due_at <= now && { approve: true }) }); else if (owner) out.push({ ...base, title: 'Did you post it?', mark: 'Check', line: title, dueAt: Math.min(q.due_at, today) });
  }
  if (!owner) return out;
  for (const p of b.db.prepare('SELECT p.*, COUNT(q.id) n, MAX(q.added_at) last FROM listener_problems p JOIN listener_questions q ON q.problem_id=p.id GROUP BY p.id').all()) if (p.n >= quietOf(p, s)) out.push({ id: `problem-${p.id}`, type: 'problem', title: `The same problem, ${p.n} times`, mark: String(p.n), line: p.name, brandId: p.brand_id, dueAt: dayStart(p.last), when: 'day' });
  for (const r of b.db.prepare(`SELECT r.question_id id, r.posted_at, q.brand_id, l.name place FROM listener_replies r JOIN listener_questions q ON q.id=r.question_id JOIN listener_places l ON l.id=q.place_id WHERE r.posted_at>? AND r.result IS NULL`).all(now - (KEEP + s.result) * DAY)) out.push({ id: `result-${r.id}`, type: 'result', title: 'Did they answer you?', mark: 'Answer', line: `Your reply in ${r.place}`, brandId: r.brand_id, dueAt: dayStart(r.posted_at) + s.result * DAY, when: 'day' });
  return out;
}
export function job(b, id, user) {
  const [, kind, n] = String(id).match(/^(look|q|problem|result)(?:-(\d+))?$/) ?? []; if (kind === 'look') return { kind, ...look(b, user) }; if ((kind === 'problem' || kind === 'result') && user.role !== 'owner') return { error: 'Only the owner can do this.' };
  const r = kind === 'problem' ? problem(b, n) : kind ? show(b, n, user) : GONE; return r.error ? r : { kind: kind === 'q' ? 'question' : kind, ...r };
}
export function note(b) {
  const s = settings(b), now = b.now(), m = b.db.prepare(`SELECT COALESCE(SUM(posted_at>=?1),0) n, COALESCE(SUM(result='talk' AND result_at>=?1),0) t, COALESCE(SUM(result='signup' AND result_at>=?1),0) u FROM listener_replies`).get(monthStart(now)), few = (n, x, y) => `${n} ${n === 1 ? x : y}`;
  return `${postedSince(b, dayStart(now))} of ${s.perDay} replies today. This month: ${few(m.n, 'reply', 'replies')}, ${few(m.t, 'talk', 'talks')}, ${few(m.u, 'signup', 'signups')}.`;
}

// ---------- by itself ----------
export const closeLate = (b) => b.together(() => { for (const q of openRows(b)) if (tooLate(b, q)) set(b, 'listener_questions', q.id, { closed_at: b.now(), why_closed: 'late' }); });
// The words of a question go 30 days after it closed, and Claude's words about it. The link, our reply and the count stay
export const forget = (b) => b.together(() => {
  const old = b.now() - KEEP * DAY; b.db.prepare(`UPDATE listener_replies SET claude_text=NULL WHERE claude_text IS NOT NULL AND question_id IN (SELECT id FROM listener_questions WHERE closed_at<=?)`).run(old);
  b.db.prepare(`UPDATE listener_questions SET asked='', asked_deleted_at=? WHERE closed_at<=? AND asked<>''`).run(b.now(), old);
});
export const waiting = (b) => openRows(b).filter(q => !tooLate(b, q) && !q.copied_at && !q.text && !q.claude_text);
// For Claude. A place without a rule yet is as strict as one that says no: the person chooses the rule before they copy
export const checkedMayCopy = (b, q, text) => { const c = checkReply({ text, may: one(b, 'listener_places', q.place_id).may_name ?? 'no', names: ourNames(b) }); return mayCopy(c) ? null : c.filter(x => x.kind === 'stop').map(x => x.text); };
