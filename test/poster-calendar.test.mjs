// The calendar, the times posts get, the second check and hands-off mode.
import { test } from 'node:test';
import assert from 'node:assert';
import { makeWorld } from './helpers/outreach.mjs';
import { nextPost } from '../tools/poster/community.mjs';
import { finishPosting, startPosting } from '../tools/poster/posts.mjs';
import { money, saveMoney, spend } from '../base/x.mjs';
import { limitFor } from '../tools/poster/budget.mjs';
import { makePosterTools } from '../tools/poster/claude.mjs';
import { switchAuto } from '../tools/poster/db.mjs';
import { addDraft, approve, approveMany, backToDraft, calendar, due, editPost, hold, lessons, markPosted, plan, saveCheck, sensitive, setTime, skip, toCheck, VOICES } from '../tools/poster/posts.mjs';

const OWNER = { id: 1 }, MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, on = (day, hhmm) => Date.parse(`2026-12-${day}T${hhmm}:00+05:30`);
const NEWS = { lane: 'search', kind: 'news', source_name: 'Sample Times', source_url: 'https://a.in/b', source_date: '2026-12-24' };
let n = 0;
// Friday 25 December 2026, 7:00 in India: a draft can have the 9:30
function world({ auto = false, limits = { founder: 3, brand: 3 } } = {}) {
  const w = makeWorld({ now: on(25, '07:00') }), now = w.clock.now; w.O.setSetting('poster', { limits }); if (auto) switchAuto(w.O, true, OWNER, now());
  const draft = (o = {}) => { const r = addDraft(w.O, { voice: 'founder', lane: 'planned', kind: 'joke', text: `Line number ${++n}`, ...o }, { now: now() }); assert.equal(r.error, undefined, r.error); return r.id; };
  const row = (id) => w.db.prepare('SELECT * FROM poster_posts WHERE id=?').get(id), time = (id) => { plan(w.O, now()); const t = row(id).at; return t && new Date(t + 330 * MIN).toISOString().slice(8, 16).replace('T', ' '); };
  const ready = (o) => { const id = draft(o); assert.equal(approve(w.O, id, { confirmed: [0, 1, 2] }, OWNER, now()).ok, true); return id; };
  const cal = (q) => calendar(w.O, now(), q), shown = (id) => { const c = cal({ days: 42 }); return [...c.attention, ...c.unplaced, ...c.posts].find(p => p.id === id); };
  const check = (id, o = {}) => saveCheck(w.O, id, { seen: shown(id).version, facts: JSON.parse(row(id).confirm_json).map((_, i) => ({ number: i + 1, holds: true, proof: 'https://proof.in/x', note: 'It says so' })), wrong: '', sensitive: '', ...o }, now());
  const idea = (source, title, body = '') => Number(w.db.prepare(`INSERT INTO poster_ideas (source,title,body,happened_at,state,created_at) VALUES (?,?,?,?,'new',?)`).run(source, title, body, now(), now()).lastInsertRowid);
  return { ...w, now, draft, ready, row, time, cal, shown, check, idea, go: (day, hhmm) => { w.clock.t = on(day, hhmm); } };
}

// ---------- times ----------
test('each post gets a time that suits it, and a day takes no more than its limit', () => {
  const w = world(), a = w.draft(), news = w.draft(NEWS), b = w.draft(), c = w.draft(), brand = w.draft({ voice: 'brand' }); assert.deepEqual([a, news, b, c, brand].map(w.time), ['25 09:30', '25 12:30', '25 15:30', '26 09:30', '25 16:30']);
  assert.deepEqual(w.cal().free['2026-12-25'], { founder: 0, brand: 2 }); assert.deepEqual([a, news].map(w.time), ['25 09:30', '25 12:30'], 'a time never changes by itself');
});
test('the day Claude asked for is kept, and founder and brand never share a subject on one day', () => {
  const w = world(), later = w.draft({ day: '2026-12-27' }); assert.equal(w.time(later), '27 09:30'); const old = w.draft({ day: '2026-12-20' }); assert.equal(w.time(old), '25 09:30');
  const i = w.idea('pr', 'feat: a new card'), brand = w.draft({ voice: 'brand', lane: 'pr', kind: 'product', idea_ids: [i] }), founder = w.draft({ kind: 'story', idea_ids: [i] }); assert.deepEqual([w.time(brand), w.time(founder).slice(0, 2)], ['25 10:30', '26']);
});
test('a draft nobody approved moves on, an approved post goes out late the same day, and after midnight it moves too', () => {
  const w = world(), a = w.draft(); assert.equal(w.time(a), '25 09:30'); const b = w.ready(); assert.equal(w.time(b), '25 15:30'); w.go(25, '09:31'); assert.equal(w.time(a), '25 21:30'); w.go(25, '20:00'); assert.equal(w.time(b), '25 15:30'); assert.deepEqual(due(w.O, w.now()).map(p => p.id), [b]);
  w.go(26, '00:01'); assert.equal(w.time(b), '26 09:30');
});
test('news gets a time before it expires, or none', () => {
  const w = world({ limits: { founder: 1, brand: 1 } }), all = [1, 2, 3, 4].map(() => w.draft(NEWS)); w.db.exec(`UPDATE poster_posts SET at=NULL, source_url=source_url||id`); assert.deepEqual(all.map(w.time), ['25 12:30', '26 12:30', '27 12:30', null]); assert.deepEqual(w.cal().attention.map(p => p.id), all);
});
test('a person can move a post, but not into the past, next to another one or onto a full day', () => {
  const w = world(), a = w.draft(), b = w.draft(), news = w.draft(NEWS), move = (id, t) => setTime(w.O, id, t, OWNER, w.now()); w.cal(); assert.deepEqual(move(a, on(26, '11:07')), { ok: true }); assert.equal(w.time(a), '26 11:07');
  for (const [t, why] of [[on(25, '06:59'), /still to come/], [on(25, '15:45'), /30 minutes/], ['x', /day and a time/], [null, /day and a time/], [on(25, '09:30') + 90 * DAY, /day and a time/]]) assert.match(move(a, t).error, why); assert.match(move(news, on(29, '09:30')).error, /too old/);
  const c = w.draft({ day: '2026-12-26' }), d = w.draft({ day: '2026-12-26' }); assert.deepEqual([w.time(c), w.time(d)], ['26 09:30', '26 15:30']); assert.match(move(b, on(26, '21:30')).error, /full/); assert.ok(move(999, 1).error);
  markPosted(w.O, w.ready(), {}, OWNER, w.now()); assert.match(move(w.db.prepare(`SELECT id FROM poster_posts WHERE status='posted'`).get().id, on(27, '10:00')).error, /no longer/);
});
test('a post scheduled on X by hand keeps its time, uses up a place and never expires here', () => {
  const w = world({ limits: { founder: 1, brand: 1 } }), a = w.draft(NEWS); hold(w.O, a, true, OWNER); assert.equal(w.shown(a).at, null); assert.deepEqual(w.cal().attention.map(p => p.id), [a], 'its time is asked for'); setTime(w.O, a, on(25, '18:31'), OWNER, w.now()); assert.equal(w.time(w.draft()), '26 09:30');
  assert.deepEqual(hold(w.O, a, true, OWNER), { ok: true }); assert.equal(w.time(a), '25 18:31', 'pressing it twice keeps the time'); w.clock.add(4 * DAY); assert.equal(w.shown(a).state, 'missing'); assert.equal(w.row(a).status, 'draft');
});

// ---------- the calendar ----------
test('the calendar shows this week from Monday, with one state for each post', () => {
  const w = world(), posted = w.ready(), going = w.ready(), needs = w.draft(), gone = w.draft(), far = w.ready({ day: '2026-12-30' }); markPosted(w.O, posted, { url: 'https://x.com/sndatarkar/status/5' }, OWNER, w.now()); skip(w.O, gone, 'not us', OWNER);
  const c = w.cal(); assert.deepEqual([c.today, c.from, c.days, c.limits], ['2026-12-25', '2026-12-21', 7, { founder: 3, brand: 3 }]); assert.deepEqual(Object.keys(c.free), ['2026-12-25', '2026-12-26', '2026-12-27']); assert.ok(!c.posts.some(p => p.id === far));
  assert.deepEqual(Object.fromEntries(c.posts.map(p => [p.id, p.state])), { [posted]: 'posted', [going]: 'going', [needs]: 'needs', [gone]: 'dropped' }); assert.deepEqual(c.attention.map(p => p.id), [needs]); assert.equal(c.posts.find(p => p.id === gone).dropped, 'not us');
  assert.deepEqual(w.cal({ from: '2026-12-28' }).posts.map(p => p.id), [far]); for (const bad of [{ from: 'x' }, { days: 0 }, { days: 43 }, { days: 'x' }]) assert.ok(w.cal(bad).error);
  w.db.prepare(`UPDATE poster_posts SET x_error='No.' WHERE id=?`).run(going); assert.equal(w.shown(going).state, 'problem'); w.db.prepare('UPDATE poster_posts SET posting_at=? WHERE id=?').run(w.now(), far); assert.equal(w.shown(far).state, 'going'); w.clock.add(2 * MIN); assert.equal(w.shown(far).state, 'sent');
});
test('an approved post can be stopped, but not once it was sent', () => {
  const w = world(), a = w.ready(), b = w.ready(); assert.equal(skip(w.O, a, 'not us', OWNER).ok, true); assert.equal(w.row(a).status, 'skipped'); w.db.prepare('UPDATE poster_posts SET posting_at=1 WHERE id=?').run(b); assert.ok(skip(w.O, b, 'not us', OWNER).error); assert.equal(w.row(b).status, 'approved');
});

// ---------- the second check ----------
test('with hands-off mode on, a post whose facts hold goes out at its time with nobody approving it', () => {
  const w = world({ auto: true }), a = w.draft({ ...NEWS, confirm: ['UPI grew 9%'] }); assert.equal(w.shown(a).state, 'checking'); assert.equal(w.time(a), '25 12:30'); assert.deepEqual(w.cal().attention, []);
  assert.equal(w.check(a).ok, true); assert.deepEqual([w.row(a).status, w.row(a).approved_by, w.shown(a).state, w.time(a)], ['approved', null, 'going', '25 12:30']); w.go(25, '12:30'); assert.deepEqual(due(w.O, w.now()).map(p => p.id), [a]);
});
test('a fact that fails, or anything else wrong, drops the post and tells Claude why', () => {
  const w = world({ auto: true }), a = w.draft({ ...NEWS, confirm: ['One', 'Two'] }), b = w.draft();
  w.check(a, { facts: [{ number: 1, holds: true, proof: 'https://a.in' }, { number: 2, holds: false, note: 'The page says 8, not 9' }] }); w.check(b, { wrong: 'The joke needs explaining' });
  assert.deepEqual([a, b].map(i => [w.row(i).status, w.shown(i).dropped]), [['skipped', 'The check: The page says 8, not 9'], ['skipped', 'The check: The joke needs explaining']]); assert.deepEqual(lessons(w.O).skipped.map(s => s.reason).sort(), ['The check: The joke needs explaining', 'The check: The page says 8, not 9']);
});
test('sensitive posts wait for the owner whatever Claude says, and hold no time until then', () => {
  const w = world({ auto: true }), brand = (text, o = {}) => w.draft({ voice: 'brand', text, ...o });
  const his = [brand('We never charge a fee for that'), brand('New on Meeticulous: ₹199 for a month', { kind: 'tip' }), brand('Sorry. We broke the calendar page'), w.draft({ kind: 'numbers', text: 'December in numbers' }), brand('A calmer page', { lane: 'pr', kind: 'product', idea_ids: [w.idea('pr', 'fix(card): wrong name')], confirm: ['It is live'] }), brand('A calmer list', { lane: 'pr', kind: 'product', idea_ids: [w.idea('changelog', 'Refunds arrive sooner')], confirm: ['It is live'] }), w.draft({ text: 'I told @meeticulous users about 20% more' })];
  for (const id of his) { assert.equal(w.check(id).ok, true); assert.deepEqual([w.row(id).status, w.shown(id).state, w.row(id).at], ['draft', 'needs', null], w.row(id).text); assert.ok(w.shown(id).check.sensitive); }
  assert.deepEqual(w.cal().attention.map(p => p.id).sort((a, b) => a - b), his); assert.equal(w.cal().free['2026-12-25'].brand, 3);
  const fine = [w.draft({ text: 'UPI payments in the US cost ₹0 to you' }), brand('A free hour is worth more than a meeting'), brand('Hosts can now copy a page', { lane: 'pr', kind: 'product', idea_ids: [w.idea('pr', 'feat: copy a page')] })]; for (const id of fine) assert.equal(sensitive(w.O, w.row(id)), null, w.row(id).text);
  const named = w.draft(); w.check(named, { sensitive: 'It names a person' }); assert.equal(w.shown(named).check.sensitive, 'It names a person'); assert.equal(approve(w.O, named, {}, OWNER, w.now()).ok, true); assert.equal(w.shown(named).state, 'going'); assert.ok(w.row(named).at);
});
test('the owner ticks only the facts that were not proven', () => {
  for (const auto of [true, false]) {
    const w = world({ auto }), a = w.draft({ kind: 'numbers', text: `Our numbers ${++n}`, confirm: ['One', 'Two'] }); assert.ok(approve(w.O, a, {}, OWNER, w.now()).error); w.check(a, { facts: [{ number: 1, holds: true, proof: 'https://a.in' }, { number: 2, holds: false, note: 'Only the owner knows' }] });
    assert.equal(w.row(a).status, 'draft', 'never dropped'); assert.match(approve(w.O, a, {}, OWNER, w.now()).error, /tick/i); assert.equal(approve(w.O, a, { confirmed: [1] }, OWNER, w.now()).ok, true);
  }
});
test('with hands-off mode off, a check approves and drops nothing', () => {
  const w = world(), a = w.draft(), b = w.draft(); w.check(a); w.check(b, { wrong: 'Bad' }); assert.deepEqual([a, b].map(i => [w.row(i).status, w.shown(i).state]), [['draft', 'needs'], ['draft', 'needs']]); assert.equal(w.shown(b).check.wrong, 'Bad'); assert.ok(w.row(a).at);
});
test('a check that skips a fact, has no proof or read other words is refused', () => {
  const w = world({ auto: true }), a = w.draft({ ...NEWS, confirm: ['One', 'Two'] }), ok = { number: 1, holds: true, proof: 'https://a.in' };
  for (const facts of [[], undefined, [ok], [ok, ok], [ok, { ...ok, number: 3 }], [ok, { number: 2, holds: 'yes', proof: 'https://a.in' }], [ok, { number: 2, holds: true }], [ok, { number: 2, holds: true, proof: 'javascript:1' }], [ok, { number: 2, holds: false }]]) assert.ok(w.check(a, { facts }).error, JSON.stringify(facts));
  for (const bad of [{ seen: 'old' }, { wrong: undefined }, { sensitive: null }]) assert.ok(w.check(a, bad).error, JSON.stringify(bad)); assert.equal(w.row(a).status, 'draft'); assert.equal(w.row(a).check_json, null);
  hold(w.O, a, true, OWNER); assert.ok(w.check(a).error, 'already scheduled on X'); assert.ok(saveCheck(w.O, 999, {}, w.now()).error);
});
test('changed words need a new check, and a post put back to draft waits for the owner', () => {
  const w = world({ auto: true }), a = w.draft(); w.check(a); backToDraft(w.O, a, OWNER, w.now()); assert.equal(w.shown(a).state, 'needs'); assert.ok(w.check(a).error, 'the same words are not checked twice'); editPost(w.O, a, { text: 'Other words' }, OWNER, w.now()); assert.equal(w.shown(a).state, 'needs'); assert.deepEqual(toCheck(w.O, w.now()).map(p => p.id), [a]); w.check(a); assert.equal(w.row(a).status, 'draft', 'only the owner approves words a person wrote'); assert.equal(w.shown(a).state, 'needs');
});
test('news that became too old while it waited is dropped, not posted', () => { const w = world({ auto: true }), a = w.draft({ ...NEWS, source_date: '2026-12-18' }); w.clock.add(DAY); w.check(a); assert.equal(w.row(a).status, 'skipped'); });
test('the owner is told when posts wait too long for the check', () => {
  const w = world({ auto: true }), a = w.draft(); w.go(25, '11:59'); assert.equal(w.cal().auto.late, false); w.go(25, '13:01'); assert.deepEqual(w.cal().auto, { on: true, late: true }); w.check(a); assert.equal(w.cal().auto.late, false);
});

// ---------- Claude's tools ----------
const tools = (w) => { const t = makePosterTools({ O: w.O, now: w.now, get: async () => { throw new Error('offline'); } }); return (name, a) => t.call(name, a); };
test('the session that wrote a post cannot check it, and a later one can', async () => {
  const w = world({ auto: true }); w.go(25, '09:00'); const call = tools(w), { round, rules } = await call('poster_round', { kind: 'round' }); assert.match(rules, /nobody reading them first/); assert.match(rules, /confirm line to every outside fact/);
  assert.match((await call('save_post', { round, voice: 'founder', lane: 'search', kind: 'joke', text: 'See wa.me for more' })).error, /link/); const { id } = await call('save_post', { round, voice: 'founder', lane: 'search', kind: 'news', text: 'Call me on 98765 43210', confirm: ['It is so'], ...NEWS, source_url: 'https://a.in/z' });
  assert.match((await call('posts_to_check', {})).nothing_to_do, /Stop/); assert.match((await call('save_check', { id, seen: w.shown(id).version, facts: [], wrong: '', sensitive: '' })).error, /still open/); await call('finish_round', { round, reason: 'Done' });
  const r = await call('posts_to_check', {}); assert.match(r.rules, /prove each one wrong/); const [p] = r.posts; assert.deepEqual([p.id, p.account, p.facts], [id, '@sndatarkar', [{ number: 1, fact: 'It is so' }]]); assert.doesNotMatch(JSON.stringify(r), /43210/);
  assert.match((await call('save_check', { id, seen: p.seen, facts: [{ number: 1, holds: true, proof: 'https://a.in/z' }], wrong: '', sensitive: '' })).result, /goes out/); assert.equal(w.row(id).status, 'approved'); assert.ok((await call('posts_to_check', {})).nothing_to_do);
});
test('drafting stops when three days are full, and posts that are out of Claude\'s hands do not stop it', async () => {
  const w = world({ auto: true, limits: { founder: 1, brand: 1 } }); w.go(25, '09:00'); const call = tools(w), first = await call('poster_round', { kind: 'round' }); assert.deepEqual([first.open_times.founder.length, first.open_times.brand.length], [3, 3]); await call('finish_round', { round: first.round, reason: 'x' });
  for (let i = 0; i < 16; i++) { const id = w.draft({ kind: 'numbers', text: `Sum number ${i}` }); w.db.prepare('UPDATE poster_posts SET round_id=1 WHERE id=?').run(id); w.check(id); } w.clock.add(2 * HOUR); const again = await call('poster_round', { kind: 'round' }); assert.ok(again.rules, again.nothing_to_do); await call('finish_round', { round: again.round, reason: 'x' });
  for (const voice of ['founder', 'brand']) for (let i = 0; i < 3; i++) w.ready({ voice }); w.clock.add(2 * HOUR); assert.match((await call('poster_round', { kind: 'round' })).nothing_to_do, /full/);
});

// ---------- money ----------
test('the budget is spread over the days left, and a smaller one means fewer posts', () => {
  const w = world({ limits: { founder: 5, brand: 5 } }), day = () => [limitFor(w.O, 'founder', w.now()), limitFor(w.O, 'brand', w.now())], until = (d) => saveMoney(w.O, { until: d }, OWNER, w.now()); assert.deepEqual(day(), [5, 5], '$22 over 97 days pays for 11 a day');
  saveMoney(w.O, { budget: 14 }, OWNER, w.now()); assert.deepEqual(day(), [4, 3]); until('2026-12-25'); assert.deepEqual(day(), [5, 5]); spend(w.O, 13.98, { at: w.now() }); assert.deepEqual(day(), [1, 0]); spend(w.O, 0.02, { at: w.now() }); assert.deepEqual(day(), [0, 0]); assert.equal(money(w.O).used, 14); assert.equal(w.time(w.draft()), null);
});

// ---------- what a review found ----------
test('a post the owner moved back to draft never goes out by itself, checked before or not', () => {
  const w = world({ auto: true }), a = w.ready(); w.go(25, '09:30'); const [p] = due(w.O, w.now()); assert.equal(p.id, a); startPosting(w.O, a, p.seen, w.now()); w.go(25, '09:40'); assert.equal(w.shown(a).state, 'sent'); assert.equal(backToDraft(w.O, a, OWNER, w.now()).ok, true);
  assert.equal(w.shown(a).state, 'needs'); w.check(a); assert.equal(w.row(a).status, 'draft'); assert.equal(w.shown(a).state, 'needs'); editPost(w.O, a, { text: w.row(a).text, firstReply: 'More' }, OWNER, w.now()); w.check(a); assert.equal(w.row(a).status, 'draft'); assert.deepEqual(due(w.O, w.now() + DAY), []);
  assert.equal(approve(w.O, a, {}, OWNER, w.now()).ok, true); assert.equal(w.shown(a).state, 'going');
});
test('a changed first reply waits for the owner too, and the check gets to read it', async () => {
  const w = world({ auto: true }), a = w.draft({ first_reply: 'Read more' }), call = tools(w); assert.equal((await call('posts_to_check', {})).posts[0].first_reply, 'Read more'); editPost(w.O, a, { text: w.row(a).text, firstReply: 'Buy this' }, { id: 2 }, w.now()); w.check(a); assert.equal(w.row(a).status, 'draft'); assert.ok(w.shown(a).check.sensitive);
});
test('the community gets no sensitive, failed or unchecked post without the owner', () => {
  const w = world(), on = () => { w.O.setSetting('poster_community', { on: true, since: 0 }); w.go(25, '09:31'); return nextPost(w.O, w.now())?.id ?? null; };
  const fault = w.draft({ text: 'We broke the booking page' }); assert.equal(on(), null); const wrong = w.draft(); w.check(wrong, { wrong: 'False' }); const named = w.draft(); w.check(named, { sensitive: 'It names a person' }); assert.equal(on(), null);
  const fine = w.draft(); assert.equal(on(), fine); switchAuto(w.O, true, OWNER, w.now()); assert.equal(on(), null, 'not checked yet'); w.check(fine); assert.equal(on(), fine); assert.equal(w.row(fault).status, 'draft');
});
test('Leader-One itself sees faults, money and numbers of ours', () => {
  const w = world(), why = (text, o = {}) => sensitive(w.O, w.row(w.draft({ text, ...o })));
  for (const t of ['Our booking page crashed for an hour yesterday', 'We lost some bookings last night. It was our error', 'We leaked the addresses of some hosts', 'We were hacked last night', 'I shipped a wrong date to every host last night', 'Meeticulous now costs 1,199 rupees a year', 'Rs199 a month on Meeticulous', 'A discount for hosts on Meeticulous this week', 'We crossed 500 hosts this month', '500 hosts now use @meeticulous every week', 'Hosts on Meeticulous earned four lakh last month']) assert.ok(why(t), t);
  for (const t of ['You made a mistake: you said "anytime works"', 'India has 19.7 lakh salons', 'Your client is wrong about the price', 'We all know that one client']) assert.equal(why(t), null, t);
});
test('a time typed for a post on X moves the app\'s own posts out of its way', () => {
  const w = world(), a = w.draft(), b = w.draft(), c = w.draft(), h = w.draft({ day: '2026-12-26' }); hold(w.O, h, true, OWNER); assert.deepEqual([a, b, c].map(w.time), ['25 09:30', '25 15:30', '25 21:30']);
  assert.equal(setTime(w.O, h, on(25, '15:45'), OWNER, w.now()).ok, true); assert.equal(w.time(h), '25 15:45'); assert.deepEqual([a, b, c].map(w.time), ['25 09:30', '26 09:30', '25 21:30']);
  const k = w.draft({ day: '2026-12-29' }); hold(w.O, k, true, OWNER); setTime(w.O, k, on(25, '12:30'), OWNER, w.now()); assert.deepEqual([a, c].map(w.time), ['25 09:30', '26 15:30'], 'the last one of a full day moves');
});
test('approving all leaves out what was flagged', () => {
  const w = world(), wrong = w.draft(), named = w.draft(), ours = w.draft({ text: 'We fixed a bug' }), fine = w.draft(); w.check(wrong, { wrong: 'False' }); w.check(named, { sensitive: 'It names a person' }); assert.deepEqual(approveMany(w.O, [wrong, named, ours, fine].map(id => ({ id, seen: w.shown(id).version })), OWNER, w.now()), { approved: 1, left: 3 }); assert.equal(w.row(fine).status, 'approved');
});
test('news with no fact to check waits for the owner', () => { const w = world({ auto: true }), a = w.draft({ ...NEWS, text: 'UPI crossed 20 billion payments' }); w.check(a); assert.equal(w.row(a).status, 'draft'); assert.match(w.shown(a).check.sensitive, /no fact/); });
test('a time the owner chose survives a check that finds the post sensitive', () => { const w = world({ auto: true }), a = w.draft(); setTime(w.O, a, on(26, '11:07'), OWNER, w.now()); w.check(a, { sensitive: 'It names a person' }); approve(w.O, a, {}, OWNER, w.now()); assert.equal(w.time(a), '26 11:07'); });
test('posts sent today do not shrink the same day\'s limit', () => {
  const w = world({ limits: { founder: 5, brand: 5 } }); saveMoney(w.O, { budget: 1, until: '2026-12-25' }, OWNER, w.now()); spend(w.O, 0.88, { at: w.now() }); const day = () => VOICES.map(v => limitFor(w.O, v, w.now())); assert.deepEqual(day(), [3, 3]);
  const a = w.ready(); w.go(25, '09:30'); startPosting(w.O, a, due(w.O, w.now())[0].seen, w.now()); spend(w.O, 0.015, { at: w.now() }); assert.deepEqual(day(), [3, 3]); finishPosting(w.O, a, { url: 'https://x.com/sndatarkar/status/5' }, w.now()); assert.deepEqual(day(), [3, 3]); spend(w.O, 0.1, { at: w.now() }); assert.deepEqual(day(), [0, 0]);
});
