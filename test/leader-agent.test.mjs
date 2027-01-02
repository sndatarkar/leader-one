// The searches Leader does for a plan: one area at a time, two a day, never the same twice in 60 days, and a person's search comes first. Google is a stand-in.
import assert from 'node:assert/strict';
import test from 'node:test';
import { makeBase } from '../base/base.mjs';
import { SEARCH_WORDS } from '../base/business-kinds.mjs';
import { openDb, runChanges } from '../base/changes.mjs';
import { TOOLS } from '../base/old-tools.mjs';
import { startOfIndiaDay } from '../base/policy.mjs';
import { changes, stateOf } from '../tools/leader/db.mjs';
import { nextSearch, results, searchForPlan } from '../tools/leader/plan.mjs';
import { addRepeat, carryOn, find, form, list, read, runDue, start, stop } from '../tools/leader/searches.mjs';
import { makeOffice, MEET, RAJ } from './helpers/base.mjs';

const DAY = 86400_000, GYM = 'Fitness / Sports', DENTAL = 'Dental / Ortho';
const biz = (n, d = {}) => ({ key: 'ChIJ' + n, place_id: 'ChIJ' + n, cid: '', maps_url: '', name: 'Demo ' + n, address: '', locality: 'Sample Nagar', lat: null, lng: null, phone: '', website: '', category: 'Gym', rating: 4, review_count: 10, hours_json: '{}', description: '', services_json: '[]', doctor_name: '', socials_json: '{}', email: '', booking_link: '', whatsapp: '', branch_count: 1, areas_json: '{}', queries_json: '{}', found_count: 1, first_seen: 1, last_seen: 1, ts: 1, ...d });
const line = (d = {}) => ({ group: GYM, city: 'Sample City', areas: ['Sample Nagar', 'Demo Park'], searches: 2, emails: 5, ...d });
const planOf = (...lines) => ({ id: 7, brandId: RAJ, from: 0, to: 1, lowestScore: 50, lines: lines.length ? lines : [line()], calls: 0, samples: 0, quotes: 0 });
const office = ({ up = true } = {}) => {
  const w = makeOffice(), docker = { up }, asked = [], open = [];
  const b = makeBase(w.O, w.clock.now, { web: { fetchText: async () => null, fetchStatus: async () => 0 }, google: { ready: async () => docker.up, runCell: (cell) => new Promise((ok, no) => { asked.push(`${cell.query} in ${cell.area}`); open.push({ ok, no }); }) } });
  Object.assign(b.agents, { mayWork: () => true, planNow: () => ({ id: 7 }) }); // the plan of planOf() is in force, and the agent is on. test/leader-agent-work.test.mjs has the real ones
  const until = async (fn) => { for (let i = 0; i < 500; i++) { if (fn()) return; await new Promise(r => setTimeout(r, 2)); } throw new Error('timed out'); };
  const answer = async (leads = []) => { await until(() => open.length); const o = open.shift(); leads instanceof Error ? o.no(leads) : o.ok(leads); await new Promise(r => setTimeout(r, 5)); };
  const idle = () => until(() => !stateOf(b).running.size), finish = async () => { while (stateOf(b).running.size) { await until(() => open.length || !stateOf(b).running.size); if (open.length) await answer(); } };
  const go = (areas = ['Sadar'], kinds = ['Spa']) => find(b, { city: 'Sample City', areas, kinds, most: 20 }, w.gita), state = async (id) => (await list(b)).rows.find(r => r.id === id).state;
  const rows = () => w.db.prepare('SELECT * FROM leader_plan_searches ORDER BY job_id').all().map(r => ({ ...r })), saved = () => [w.count('jobs'), w.count('searches'), rows().length, b.getSetting('resumeJobs', []).length];
  // a step of an older search
  const had = (area, query, { days = 59, city = 'Sample City', status = 'ok' } = {}) => { const id = Number(w.db.prepare(`INSERT INTO jobs (city,params_json,status) VALUES (?,'{}','done')`).run(city).lastInsertRowid); w.db.prepare('INSERT INTO searches (job_id,area,query,status,ts) VALUES (?,?,?,?,?)').run(id, area, query, status, w.clock.t - days * DAY); };
  const plansRow = (d = {}) => w.db.prepare('INSERT INTO leader_plan_searches (job_id,plan_id,line,grp,city,area,at) VALUES (?,?,?,?,?,?,?)').run(...Object.values({ job: 900 + w.count('leader_plan_searches'), plan: 7, line: 0, grp: GYM, city: 'Sample City', area: 'Sample Nagar', at: w.clock.t, ...d }));
  return { ...w, b, docker, asked, open, until, answer, idle, finish, go, state, rows, saved, had, plansRow, wait: () => w.clock.add(20_000) };
};

test('change 7 gives an older database the table, and keeps what is there', () => {
  const db = openDb(':memory:'), leader = [{ id: 'leader', changes }]; runChanges(db, TOOLS); db.prepare(`INSERT INTO jobs (id,city) VALUES (5,'Sample City')`).run();
  assert.equal(db.prepare(`SELECT 1 FROM sqlite_master WHERE name='leader_plan_searches'`).get(), undefined);
  assert.deepEqual(runChanges(db, leader).map(c => [c.n, c.name]), [[7, 'searches of a plan']]); assert.equal(db.prepare('SELECT city FROM jobs WHERE id=5').get().city, 'Sample City');
  const all = () => JSON.stringify(db.prepare('SELECT * FROM sqlite_master').all()), before = all(); assert.match(before, /idx_leader_plan_searches/); assert.deepEqual(runChanges(db, leader), []); changes[6].up(db); assert.equal(all(), before);
});

test('a plan starts one search of one area, and writes down for which line it was', async () => {
  const w = office(), r = await searchForPlan(w.b, planOf()); assert.deepEqual(r, { ok: true, id: r.id, line: 0, area: 'Sample Nagar', kinds: ['Gym', 'Yoga'] }); assert.deepEqual(SEARCH_WORDS[GYM], ['Gym', 'Yoga']);
  const s = read(w.b, r.id); assert.deepEqual([s.state, s.city, s.places, s.kinds, s.most, s.total], ['running', 'Sample City', ['Sample Nagar'], ['Gym', 'Yoga'], 30, 2]);
  assert.deepEqual(w.rows(), [{ job_id: r.id, plan_id: 7, line: 0, grp: GYM, city: 'Sample City', area: 'Sample Nagar', at: w.clock.t }]);
  const log = w.db.prepare(`SELECT user_id u, detail_json d FROM activity WHERE action='search started'`).all(); assert.equal(log.length, 1); assert.equal(log[0].u, w.owner.id); assert.match(log[0].d, /From the plan/);
  const people = w.count('customers'), steps = w.count('next_actions'); await w.answer([biz(1, { email: 'hello@demo1.example' })]); await w.answer([biz(2)]); await w.idle(); assert.equal(await w.state(r.id), 'done');
  assert.equal(w.count('gmaps_leads', `key LIKE 'ChIJ%'`), 2); assert.deepEqual([w.count('customers'), w.count('next_actions')], [people, steps], 'it never presses Keep');
});

test('one at a time, two a day until midnight in India, also when the clock is put back', async () => {
  const w = office(), plan = planOf(line({ areas: ['Sample Nagar', 'Demo Park', 'Third Area'], searches: 9 })), go = () => searchForPlan(w.b, plan);
  assert.equal((await go()).area, 'Sample Nagar'); const busy = await go(); assert.equal(busy.why, 'busy'); assert.ok(busy.said); await w.finish();
  assert.equal((await go()).area, 'Demo Park'); await w.finish(); const day = await go(); assert.equal(day.why, 'day'); assert.ok(day.said);
  const midnight = startOfIndiaDay(w.clock.t) + DAY; w.clock.t = midnight - 1; assert.equal((await go()).why, 'day'); w.clock.t = midnight; assert.equal(nextSearch(w.b, plan).area, 'Third Area');
  w.clock.t = midnight - 3 * DAY; assert.equal(nextSearch(w.b, plan).area, 'Third Area', 'searches of a later day say nothing about this one');
  w.clock.t = midnight - 1; assert.equal(nextSearch(w.b, { ...plan, id: 8 }).why, 'day', 'a new plan on the same day gives no more');
});

test('asked twice at the same moment, one search starts', async () => {
  const w = office(), two = await Promise.all([searchForPlan(w.b, planOf()), searchForPlan(w.b, planOf())]); assert.deepEqual(two.map(r => r.ok ?? r.why).sort(), ['busy', true]); assert.deepEqual([w.count('jobs'), w.rows().length], [1, 1]);
});

test('the lines take turns', async () => {
  const w = office(), plan = planOf(line(), line({ group: DENTAL })); assert.equal((await searchForPlan(w.b, plan)).line, 0); await w.finish();
  const r = await searchForPlan(w.b, plan); assert.deepEqual([r.line, r.area, r.kinds], [1, 'Sample Nagar', ['Dentist', 'Dental clinic']]); assert.equal(w.rows()[1].grp, DENTAL);
});

test('what was searched in the last 60 days is not searched again, however it was written', () => {
  const next = (fill, plan = planOf()) => { const w = office(); fill(w); const r = nextSearch(w.b, plan); return r.why ?? `${r.area}: ${r.kinds}`; };
  assert.equal(next(w => w.had('SAMPLE nagar', 'GYM', { city: ' sample  CITY' })), 'Sample Nagar: Yoga');
  assert.equal(next(w => w.had('Sample\u200B Nagar', 'Gym')), 'Sample Nagar: Yoga', 'a letter nobody can see');
  assert.equal(next(w => { w.had('SAMPLE  nagar ', 'GYM'); w.had('sample nagar', 'yoga'); }), 'Demo Park: Gym,Yoga');
  assert.equal(next(w => w.had('Sample Nagar', 'Gym', { days: 60 })), 'Sample Nagar: Gym,Yoga'); assert.equal(next(w => w.had('Sample Nagar', 'Gym', { city: 'Demo City' })), 'Sample Nagar: Gym,Yoga');
  assert.equal(next(w => w.had('Sample Nagar', 'Gym', { status: 'error' })), 'Sample Nagar: Gym,Yoga'); assert.equal(next(w => w.had('Sample Nagar', 'Gym', { status: 'pending' })), 'Sample Nagar: Gym,Yoga');
  const marathi = planOf(line({ city: 'नमुना शहर', areas: ['ऩमुना  नगर', 'डेमो पार्क'] })); // the first letter as one sign, or as two
  assert.equal(next(w => { for (const k of ['Gym', 'Yoga']) w.had('ऩमुना नगर'.normalize('NFD'), k, { city: 'नमुना  शहर' }); }, marathi), 'डेमो पार्क: Gym,Yoga');
  const long = 'Sample '.repeat(30); assert.equal(next(w => { for (const k of ['Gym', 'Yoga']) w.had(long.slice(0, 120), k); }, planOf(line({ areas: [long] }))), 'left', 'a long name is saved shorter');
});

test('an area whose search failed comes again after the areas this plan has not tried', async () => {
  const w = office(), plan = planOf(line({ searches: 9 })); await searchForPlan(w.b, plan); await w.answer(new Error('Google is busy')); await w.answer(); await w.idle();
  const r = await searchForPlan(w.b, plan); assert.equal(r.area, 'Demo Park'); await w.finish(); w.clock.add(DAY); const again = nextSearch(w.b, plan); assert.deepEqual([again.area, again.kinds], ['Sample Nagar', ['Gym']]);
});
test('of the areas whose search failed, the one tried longest ago comes first', async () => {
  const w = office(), plan = planOf(line({ searches: 9 })), fail = async () => { const r = await searchForPlan(w.b, plan); await w.answer(new Error('Google is busy')); await w.answer(new Error('Google is busy')); await w.idle(); return r.area; };
  const areas = [await fail(), await fail()]; w.clock.add(DAY); areas.push(await fail(), await fail()); assert.deepEqual(areas, ['Sample Nagar', 'Demo Park', 'Sample Nagar', 'Demo Park']);
});

test('when nothing is left it says so, and saves nothing', async () => {
  const w = office(), before = () => JSON.stringify(w.saved()), empty = before();
  const no = async (plan, why) => { const r = await searchForPlan(w.b, plan); assert.equal(r.why, why); assert.ok(r.said && !r.ok); assert.deepEqual(nextSearch(w.b, plan), r); return r.said; };
  assert.ok(await no(null, 'plan')); await no(undefined, 'plan');
  for (const d of [{ group: 'Sample group' }, { group: 'constructor' }, { group: 'Public place' }, { areas: [] }, { areas: undefined }, { areas: 'Sample Nagar' }, { areas: [' ', null] }]) { const said = await no(planOf(line(d)), 'left'); assert.ok(said.includes(d.group ?? GYM) && said.includes('Sample City'), said); }
  for (const d of [{ city: '' }, { city: null }, { group: null }]) await no(planOf(line(d)), 'left'); await no(planOf(line({ searches: 0 })), 'done'); await no({ id: 7 }, 'done'); await no(planOf(null), 'done'); assert.equal(before(), empty);
  for (const a of ['Sample Nagar', 'Demo Park']) for (const k of ['Gym', 'Yoga']) w.had(a, k); const now = before(); assert.match(await no(planOf(), 'left'), /Fitness \/ Sports in Sample City.*60 days/); assert.equal(before(), now);
});
test('the number of searches of a line is reached', async () => {
  const w = office(), plan = planOf(line({ searches: 1 })); assert.equal((await searchForPlan(w.b, plan)).ok, true); const said = await searchForPlan(w.b, plan); assert.equal(said.why, 'done', 'also while it runs'); await w.finish(); assert.equal(nextSearch(w.b, plan).why, 'done'); assert.equal(w.count('jobs'), 1);
  assert.equal(nextSearch(w.b, planOf(line({ searches: 1 }), line({ group: DENTAL, areas: [] }))).why, 'left', 'one line is done, and the other has nothing');
});

test('a person comes first: running, waiting for a place or for Docker, or a repeat that is due', async () => {
  const busy = async (w) => { const before = w.saved(); assert.equal((await searchForPlan(w.b, planOf())).why, 'busy'); assert.deepEqual(w.saved(), before); };
  const w = office(); await w.go(); await busy(w); await w.go(['A']); await w.go(['B']); await busy(w);
  const d = office({ up: false }); await d.go(); await busy(d);
  const r = office(); addRepeat(r.b, { name: 'Weekly', city: 'Demo City', areas: ['Sadar'], kinds: ['Spa'], most: 10, hours: 2 }); assert.ok(nextSearch(r.b, planOf()).area); r.clock.add(2 * 3600_000); await busy(r);
  const cut = office(); cut.db.prepare(`INSERT INTO jobs (city,params_json,status) VALUES ('Demo City','{}','running')`).run(); await busy(cut);
  const lost = office(); lost.db.prepare(`INSERT INTO jobs (city,params_json,status) VALUES ('Demo City','{}','queued')`).run(); assert.ok(nextSearch(lost.b, planOf()).area, 'one that nobody waits for blocks nothing');
});

test('the search of a plan steps aside for two of a person, and goes on later', async () => {
  const w = office(), p = await searchForPlan(w.b, planOf()); await w.until(() => w.asked.length === 1); const one = await w.go(['A']), two = await w.go(['B']);
  assert.deepEqual([await w.state(one.id), await w.state(two.id)], ['running', 'waiting']); await w.until(() => w.asked.length === 2); await w.answer([biz(1)]); await w.until(() => stateOf(w.b).running.size === 1); assert.equal(await w.state(p.id), 'waiting');
  await carryOn(w.b); await w.until(() => w.asked.length === 3); assert.deepEqual([await w.state(one.id), await w.state(two.id), await w.state(p.id)], ['running', 'running', 'waiting']);
  await w.answer(); await w.until(() => stateOf(w.b).running.size === 1); await carryOn(w.b); assert.equal(await w.state(p.id), 'waiting', 'only when nothing else runs'); await w.answer(); await w.idle();
  await carryOn(w.b); await w.until(() => w.asked.length === 4); await w.answer(); await w.idle(); const s = read(w.b, p.id); assert.deepEqual([s.state, s.done, s.found], ['done', 2, 1]); assert.deepEqual(w.asked, ['Gym in Sample Nagar', 'Spa in A', 'Spa in B', 'Yoga in Sample Nagar']);
});
test('it steps aside also when the two of a person come at the same moment', async () => {
  const w = office(), p = await searchForPlan(w.b, planOf()); await w.until(() => w.asked.length === 1); const [one, two] = await Promise.all([w.go(['A']), w.go(['B'])]);
  await w.answer(); await w.until(() => !stateOf(w.b).running.has(p.id)); await carryOn(w.b); assert.deepEqual([await w.state(one.id), await w.state(two.id), await w.state(p.id)], ['running', 'running', 'waiting']);
});
test('Stop while it steps aside, or while it waits after that, is final. Starting it again takes that back', async () => {
  for (const late of [false, true]) {
    const w = office(), p = await searchForPlan(w.b, planOf()); await w.until(() => w.asked.length === 1); await w.go(['A']); await w.go(['B']); if (!late) stop(w.b, p.id);
    await w.answer(); await w.until(() => !stateOf(w.b).running.has(p.id)); if (late) stop(w.b, p.id); assert.equal(await w.state(p.id), 'stopped'); await carryOn(w.b); await w.finish(); await carryOn(w.b); assert.equal(await w.state(p.id), 'stopped'); assert.ok(!w.asked.includes('Yoga in Sample Nagar'));
  }
  const w = office(), p = await searchForPlan(w.b, planOf()); await w.until(() => w.asked.length === 1); await w.go(['A']); await w.go(['B']); await start(w.b, p.id); assert.equal(stateOf(w.b).aside.size, 0); await w.answer(); await w.until(() => w.asked.includes('Yoga in Sample Nagar'));
});
test('other heavy work that waits does not make a person wait for the whole search of a plan', async () => {
  const w = office(), p = await searchForPlan(w.b, planOf()); await w.until(() => w.asked.length === 1); w.b.busy('website', async () => {}); await w.go(['A']);
  await w.answer(); await w.until(() => w.asked.length === 2); assert.equal(w.asked[1], 'Spa in A'); assert.equal(await w.state(p.id), 'waiting'); await w.finish(); await carryOn(w.b); await w.finish(); assert.deepEqual(w.asked.slice(2), ['Yoga in Sample Nagar']); assert.equal(await w.state(p.id), 'done');
});
test('Leader switched off: nothing starts, and a search of the plan that was cut short goes on once it is on again', async () => {
  const off = office(), before = off.saved(), no = async () => { const r = await searchForPlan(off.b, planOf()); assert.equal(r.why, 'off'); assert.match(r.said, /switched off/); assert.deepEqual(off.saved(), before); };
  off.b.setSetting('toolsOff', ['leader']); await no(); off.b.setSetting('toolsOff', []); Object.defineProperty(off.docker, 'up', { get() { off.b.setSetting('toolsOff', ['leader']); return true; } }); await no(); // switched off while it asks for Docker
  for (const aside of [false, true]) {
    const w = office(), p = await searchForPlan(w.b, planOf()); await w.until(() => w.asked.length === 1); let person; if (aside) { person = await w.go(['A'], ['Spa', 'Salon']); await w.go(['B']); }
    w.b.setSetting('toolsOff', ['leader']); await w.answer(); if (aside) await w.answer(); await w.idle(); assert.equal(await w.state(p.id), 'waiting'); if (aside) assert.equal(await w.state(person.id), 'stopped', 'a search of a person stops, as before');
    w.b.setSetting('toolsOff', []); await carryOn(w.b); await w.finish(); await carryOn(w.b); await w.finish(); assert.deepEqual([read(w.b, p.id).state, read(w.b, p.id).done], ['done', 2]); assert.equal(w.asked.filter(x => x === 'Gym in Sample Nagar').length, 1);
  }
});
test('the app closes in the middle of the search of a plan: it goes on, after the one of a person, and no step is done twice', async () => {
  for (const both of [false, true]) {
    const w = office(), cut = (id, area, ...kinds) => { w.db.prepare(`INSERT INTO jobs (id,city,params_json,status,total_cells,done_cells) VALUES (?,'Sample City',?,'running',2,1)`).run(id, JSON.stringify({ areas: [area], queries: kinds, cap: 5 })); kinds.forEach((k, i) => w.db.prepare('INSERT INTO searches (job_id,area,query,status,ts) VALUES (?,?,?,?,?)').run(id, area, k, i ? 'pending' : 'ok', w.clock.t)); };
    if (both) cut(4, 'A', 'Spa', 'Salon'); cut(5, 'Sample Nagar', 'Gym', 'Yoga'); w.plansRow({ job: 5 }); assert.equal(nextSearch(w.b, planOf()).why, 'busy');
    await carryOn(w.b); await w.until(() => w.asked.length === 1); if (both) { assert.deepEqual([await w.state(4), await w.state(5)], ['running', 'waiting']); await w.finish(); await carryOn(w.b); }
    await w.finish(); assert.deepEqual(w.asked, [...(both ? ['Salon in A'] : []), 'Yoga in Sample Nagar']); assert.deepEqual([read(w.b, 5).state, read(w.b, 5).done], ['done', 2]); assert.deepEqual(w.b.getSetting('resumeJobs'), []);
  }
});
test('the form for a new search is filled from the last search of a person, not of a plan', async () => {
  const w = office(), filled = () => { const { city, areas, kinds, most } = form(w.b); return { city, areas, kinds, most }; }, empty = filled(); await searchForPlan(w.b, planOf()); await w.finish(); assert.deepEqual(filled(), empty);
  await find(w.b, { city: 'Demo City', areas: ['Sadar'], kinds: ['Spa'], most: 12 }, w.gita); await w.finish(); await searchForPlan(w.b, planOf()); await w.finish(); assert.deepEqual(filled(), { city: 'Demo City', areas: ['Sadar'], kinds: ['Spa'], most: 12 });
});

test('a person is first in the queue, and a repeat is not held up by a plan that waits', async () => {
  const w = office(), p = await searchForPlan(w.b, planOf()); await w.until(() => w.asked.length === 1); w.docker.up = false; await w.answer(new Error('no docker')); await w.idle(); w.wait(); const a = await w.go(['A']); assert.deepEqual(w.b.getSetting('resumeJobs'), [p.id, a.id]);
  w.docker.up = true; w.wait(); await carryOn(w.b); assert.deepEqual([await w.state(a.id), await w.state(p.id)], ['running', 'waiting']);
  addRepeat(w.b, { name: 'Weekly', city: 'Demo City', areas: ['Sadar'], kinds: ['Spa'], most: 10, hours: 1 }); w.clock.add(3600_000); const jobs = w.count('jobs'); await runDue(w.b); assert.equal(w.count('jobs'), jobs + 1); assert.equal(stateOf(w.b).running.size, 2); assert.equal(await w.state(p.id), 'waiting');
});

test('an area that a person stopped is not started again for this plan', async () => {
  const w = office(), plan = planOf(line({ searches: 9 })), p = await searchForPlan(w.b, plan); stop(w.b, p.id); await w.answer(); await w.idle(); assert.equal(await w.state(p.id), 'stopped');
  const r = await searchForPlan(w.b, plan); assert.equal(r.area, 'Demo Park'); await w.finish(); w.clock.add(DAY); assert.equal(nextSearch(w.b, plan).why, 'left'); assert.equal(nextSearch(w.b, { ...plan, id: 8 }).why, 'left', 'nor for the next plan'); w.clock.add(60 * DAY); assert.equal(nextSearch(w.b, { ...plan, id: 8 }).area, 'Sample Nagar', 'after 60 days it may');
});
test('nor through another line with the same group and city', async () => {
  const w = office(), plan = planOf(line({ areas: ['Sample Nagar'] }), line({ city: 'sample  CITY', areas: ['SAMPLE nagar', 'Demo Park'] })), p = await searchForPlan(w.b, plan); stop(w.b, p.id); await w.answer(); await w.idle();
  const r = nextSearch(w.b, plan); assert.deepEqual([r.line, r.area], [1, 'Demo Park']); assert.equal(nextSearch(w.b, planOf(line({ areas: ['Sample Nagar'] }), line({ group: DENTAL, areas: ['Sample Nagar'] }))).line, 1, 'another group may');
});

test('without Docker nothing starts and nothing waits. Closed in the middle: it waits and goes on', async () => {
  const w = office({ up: false }), before = w.saved(), no = await searchForPlan(w.b, planOf()); assert.equal(no.why, 'docker'); assert.match(no.said, /Docker/); assert.deepEqual(w.saved(), before);
  w.docker.up = true; w.wait(); const p = await searchForPlan(w.b, planOf()); await w.until(() => w.asked.length === 1); w.docker.up = false; await w.answer(new Error('no docker')); await w.idle(); assert.equal(await w.state(p.id), 'docker');
  w.docker.up = true; w.wait(); await carryOn(w.b); await w.until(() => w.asked.length === 2); await w.finish(); assert.deepEqual([read(w.b, p.id).state, read(w.b, p.id).errors], ['done', 0]);
});
test('without an active owner nothing starts', async () => {
  const w = office(); w.db.prepare(`UPDATE users SET active=0 WHERE role='owner'`).run(); const before = w.saved(), r = await searchForPlan(w.b, planOf()); assert.equal(r.why, 'owner'); assert.ok(r.said); assert.deepEqual(w.saved(), before);
});

const found = (w) => {
  const add = (d = {}) => w.lead({ category: 'Gym', locality: 'Sample Nagar', first_seen: 100, ...d }), score = (key, brand, n) => w.db.prepare(`INSERT INTO lead_scores (key,brand_id,score,checked,need,may,parts_json,at) VALUES (?,?,?,80,10,1,'[]',0)`).run(key, brand, n);
  w.plansRow(); score(add(), RAJ, 100); score(add({ locality: ' SAMPLE  nagar', email: '' }), MEET, 100); score(add({ not_fit_at: 5 }), RAJ, 100); add({ locality: null, category: null, email: null }); add({ category: 'Dentist', first_seen: 199 });
  for (const first_seen of [99, 200, null]) add({ first_seen }); add({ key: 'customer:1' });
};
test('the results: what was found, with an email address, and for the brand of Mailer', () => {
  const w = office(); found(w); const sorted = () => results(w.b, { from: 100, to: 200 }).sort((x, y) => x.group.localeCompare(y.group)), get = (fits) => [{ group: DENTAL, area: 'Sample Nagar', n: { found: 1, withEmail: 1, fits: fits && 0 } }, { group: GYM, area: 'Sample Nagar', n: { found: 3, withEmail: 2, fits } }, { group: 'Other / Unclear', area: null, n: { found: 1, withEmail: 0, fits: fits && 0 } }];
  assert.deepEqual(sorted(), get(null), 'not known is not 0'); w.b.setSetting('newScores', true); assert.deepEqual(sorted(), get(1)); assert.deepEqual(results(w.b, { from: 300, to: 400 }), []); assert.doesNotMatch(JSON.stringify(sorted()), /@|90000|Clinic|http/);
});

test('looking writes nothing', () => {
  const w = office(); found(w); w.had('Sample Nagar', 'Gym'); const look = (b) => [nextSearch(b, planOf()), nextSearch(b, null), nextSearch(b, planOf(line({ areas: [] }))), results(b, { from: 100, to: 200 })], before = look(w.b);
  const fresh = office(); fresh.db.exec('PRAGMA query_only=ON'); assert.equal(nextSearch(fresh.b, planOf()).area, 'Sample Nagar'); assert.deepEqual(results(fresh.b, { from: 0, to: 1 }), []);
  w.db.exec('PRAGMA query_only=ON'); assert.deepEqual(look(w.b), before);
});
