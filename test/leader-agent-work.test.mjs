// Leader's agent at work, with the real base around it: the plan in force, its switch, Pause all and its hours. Google is a stand-in, and every business is invented.
import assert from 'node:assert/strict';
import test from 'node:test';
import { allTools, makeTools } from '../base/tools.mjs';
import { stateOf } from '../tools/leader/db.mjs';
import { planState, work } from '../tools/leader/plan.mjs';
import { carryOn, list, read, running, start, stop } from '../tools/leader/searches.mjs';
import { numbers } from '../tools/manager/numbers.mjs';
import { makeOffice, RAJ } from './helpers/base.mjs';

const DAY = 86400_000, MIN = 60_000, { found } = await allTools(), GYM = 'Fitness / Sports', DENTAL = 'Dental / Ortho';
const MONDAY = Date.parse('2026-12-21T00:00+05:30'), good = (r) => { assert.equal(r.error, undefined, r.error); return r; };
const line = (d = {}) => ({ group: GYM, city: 'Sample City', areas: ['Sample Nagar', 'Demo Park'], searches: 2, emails: 5, ...d });
const biz = (n, d = {}) => ({ key: 'ChIJ' + n, place_id: 'ChIJ' + n, cid: '', maps_url: '', name: 'Demo ' + n, address: '', locality: 'Sample Nagar', lat: null, lng: null, phone: '', website: '', category: 'Gym', rating: 4, review_count: 10, hours_json: '{}', description: '', services_json: '[]', doctor_name: '', socials_json: '{}', email: '', booking_link: '', whatsapp: '', branch_count: 1, areas_json: '{}', queries_json: '{}', found_count: 1, first_seen: 1, last_seen: 1, ts: 1, ...d });

function office({ up = true, on = true } = {}) {
  const w = makeOffice(); w.clock.t = MONDAY + 11 * 60 * MIN; const docker = { up, asked: 0 }, asked = [], open = [];
  const outside = { web: { fetchText: async () => null, fetchStatus: async () => 0 }, google: { ready: async () => { docker.asked++; return docker.up; }, runCell: (cell) => new Promise((ok, no) => { asked.push(`${cell.query} in ${cell.area}`); open.push({ ok, no }); }) } };
  const tools = makeTools({ O: w.O, found: found.filter(f => ['leader', 'manager', 'prospector'].includes(f.id)), now: w.clock.now, outside, log() {} });
  const until = async (fn) => { for (let i = 0; i < 500; i++) { if (fn()) return; await new Promise(r => setTimeout(r, 2)); } throw new Error('timed out'); };
  const tick = async (n = 1) => { for (let i = 0; i < n; i++) { w.clock.add(MIN); await work(tools.base); await carryOn(tools.base); } }, answer = async (leads = []) => { await until(() => open.length); open.shift().ok(leads); await new Promise(r => setTimeout(r, 5)); };
  const idle = () => until(() => !stateOf(tools.base).running.size), finish = async () => { while (stateOf(tools.base).running.size) { await until(() => open.length || !stateOf(tools.base).running.size); if (open.length) await answer(); } };
  const plan = (lines = [line()], d = {}) => good(tools.base.agents.putPlan({ brandId: RAJ, from: MONDAY, to: MONDAY + 7 * DAY, lowestScore: 50, lines, calls: 0, samples: 0, quotes: 0, ...d }, w.owner));
  const turn = (to, tool = 'leader') => good(tools.agents.turn(tool, { on: to, paidOff: true }, w.owner)), rows = async () => (await list(tools.base)).rows.sort((x, y) => x.id - y.id);
  const ask = async (p, as = w.owner, method = 'GET', body = {}) => { const r = await tools.answer(as, method, new URL('http://localhost/api' + p), async () => JSON.stringify(body)); return { code: r.code, ...r.data }; };
  if (on) turn(true); return { ...w, b: tools.base, tools, docker, asked, open, until, tick, answer, idle, finish, plan, turn, rows, ask };
}
const jobs = (w) => w.count('jobs');

test('it is an agent without Claude: off at first, no kind of work, nothing may leave, and it makes no customers', async () => {
  const w = office({ on: false }), a = w.tools.agents.list(w.owner).agents.find(x => x.tool === 'leader'); assert.equal(a.state, 'off'); assert.match(a.job, /You decide/);
  w.plan(); await w.tick(3); assert.equal(jobs(w), 0, 'off'); w.turn(true); const before = [w.count('customers'), w.count('next_actions'), w.count('agent_runs')];
  await w.tick(); await w.answer([biz(1, { email: 'hello@demo1.example' })]); await w.finish(); assert.deepEqual((await w.rows()).map(x => [x.state, x.plan, x.places]), [['done', true, ['Sample Nagar']]]);
  assert.deepEqual([w.count('customers'), w.count('next_actions'), w.count('agent_runs')], before); assert.deepEqual(w.tools.today(w.owner).filter(j => j.tool === 'leader'), []);
});
test('a plan counts from the second look on, so Undo leaves no search behind', async () => {
  const w = office(), r = w.plan(); await work(w.b); assert.equal(jobs(w), 0); good(w.b.undo.back(r.undo, w.owner)); await w.tick(2); assert.equal(jobs(w), 0);
  w.plan(); await w.tick(); assert.equal(jobs(w), 0); await w.tick(); assert.equal(jobs(w), 1); await w.tick(3); assert.equal(jobs(w), 1, 'one at a time'); await w.finish(); await w.tick(); assert.equal(jobs(w), 2); await w.finish(); await w.tick(3); assert.equal(jobs(w), 2, 'two a day');
});
test('off, paused, Pause all and its hours: nothing starts, and what runs stops after its step and goes on later', async () => {
  const holds = { off: [w => w.turn(false), w => w.turn(true)], paused: [w => good(w.tools.agents.pause('leader', w.owner)), w => good(w.tools.agents.resume('leader', w.owner))], 'Pause all': [w => good(w.tools.agents.pauseAll(w.owner)), w => good(w.tools.agents.resume('leader', w.owner))],
    hours: [w => { w.clock.t = MONDAY + 18.5 * 60 * MIN; }, w => { w.clock.t = MONDAY + DAY + 9 * 60 * MIN; }] };
  for (const [name, [hold, free]] of Object.entries(holds)) {
    const w = office(); w.plan(); await w.tick(); hold(w); await w.tick(2); assert.equal(jobs(w), 0, name); free(w); await w.tick(2); assert.equal(jobs(w), 1, name); await w.until(() => w.asked.length === 1);
    hold(w); await w.answer(); await w.idle(); const [x] = await w.rows(); assert.deepEqual([x.state, x.done], ['held', 1], name); await carryOn(w.b); assert.equal(stateOf(w.b).running.size, 0, name); assert.match(running(w.b)[0].line, /^From the plan\. Waits for the plan/);
    free(w); await carryOn(w.b); await w.until(() => w.asked.length === 2); await w.finish(); assert.deepEqual([w.asked, (await w.rows()).map(r => r.state)], [['Gym in Sample Nagar', 'Yoga in Sample Nagar'], ['done']], name);
  }
});
test('held back, it does not ask for Docker either', async () => {
  const w = office(); w.plan(); await w.tick(2); await w.until(() => w.asked.length === 1); w.turn(false); await w.answer(); await w.idle(); const n = w.docker.asked; w.clock.add(MIN); await carryOn(w.b); await w.tick(2); assert.equal(w.docker.asked, n);
});
test('a plan that ends in the middle: its search stops after the step, nothing is stuck, and a person can carry it on', async () => {
  const w = office(); w.plan(); await w.tick(2); await w.until(() => w.asked.length === 1); good(w.b.agents.endPlan(RAJ, '', w.owner)); await w.answer(); await w.idle(); await w.tick(2); assert.deepEqual(w.b.getSetting('resumeJobs'), []);
  const [x] = await w.rows(); assert.deepEqual([x.state, x.done], ['stopped', 1]); good(await start(w.b, x.id)); await w.until(() => w.asked.length === 2); await w.finish(); assert.equal(read(w.b, x.id).state, 'done');
});
test('the end of a plan is undone: the same search goes on', async () => {
  const w = office(); w.plan(); await w.tick(2); await w.until(() => w.asked.length === 1); const r = good(w.b.agents.endPlan(RAJ, '', w.owner)); await w.answer(); await w.idle(); await work(w.b); good(w.b.undo.back(r.undo, w.owner)); await w.tick(); await carryOn(w.b); await w.until(() => w.asked.length === 2); await w.finish(); await w.tick(0);
  assert.deepEqual([jobs(w), read(w.b, 1).state, w.asked], [1, 'done', ['Gym in Sample Nagar', 'Yoga in Sample Nagar']]);
});
test('another plan in the middle: the old search makes room, and no step is done twice', async () => {
  const w = office(); w.plan(); await w.tick(2); await w.until(() => w.asked.length === 1); w.plan([line({ areas: ['Sample Nagar'] })]); await w.answer(); await w.idle(); await w.tick(2); await w.until(() => w.asked.length === 2); await w.finish();
  assert.deepEqual(w.asked, ['Gym in Sample Nagar', 'Yoga in Sample Nagar']); assert.deepEqual((await w.rows()).map(x => x.state), ['stopped', 'done']);
});
test('the Manager is switched off and on again: nothing goes on meanwhile', async () => {
  const w = office(); w.plan(); await w.tick(2); await w.until(() => w.asked.length === 1); w.tools.switchTool(w.owner, 'manager', false); await w.answer(); await w.idle(); await w.tick(3); assert.equal(stateOf(w.b).running.size, 0); w.tools.switchTool(w.owner, 'manager', true); await w.tick(2); await w.until(() => w.asked.length === 2); await w.finish(); assert.deepEqual(w.asked, ['Gym in Sample Nagar', 'Yoga in Sample Nagar']);
});
test('a person who starts a search of the plan again has it, also when the agent is off', async () => {
  const w = office(); w.plan(); await w.tick(2); stop(w.b, 1); await w.answer(); await w.idle(); w.turn(false); good(await start(w.b, 1)); await w.finish(); assert.equal(read(w.b, 1).state, 'done');
});
test('the app is closed in the middle: it goes on once, and only when the agent may', async () => {
  const w = office(); w.plan(); await w.tick(2); await w.until(() => w.asked.length === 1); w.db.exec(`UPDATE jobs SET status='running'`); const { b } = w; Object.assign(stateOf(b), { looked: false, plan: null }).running.clear(); w.turn(false); // nothing of the memory is left
  await carryOn(b); assert.equal(stateOf(b).running.size, 0); w.turn(true); await w.tick(); await carryOn(b); await w.tick(2); assert.deepEqual([jobs(w), w.count('leader_plan_searches')], [1, 1]);
});
test('a crash right after a search was saved does not lose it', async () => {
  const w = office(); w.plan(); await w.tick(2); w.db.exec(`UPDATE jobs SET status='queued'`); w.b.setSetting('resumeJobs', []); Object.assign(stateOf(w.b), { plan: null }).running.clear(); w.open.length = 0; assert.equal(read(w.b, 1).state, 'stopped'); await w.tick(2); assert.equal(read(w.b, 1).state, 'running'); assert.equal(jobs(w), 1);
});

test('what a person carried on goes on after a restart too, with the agent off', async () => {
  const w = office(); w.plan(); await w.tick(2); await w.until(() => w.asked.length === 1); w.turn(false); await w.answer(); await w.idle(); good(await start(w.b, 1)); await w.until(() => w.asked.length === 2);
  w.open.length = 0; w.db.exec(`UPDATE jobs SET status='running'`); Object.assign(stateOf(w.b), { looked: false, plan: null }).running.clear(); await carryOn(w.b); await w.until(() => w.asked.length === 3); await w.finish(); assert.equal(read(w.b, 1).state, 'done');
});
test('a search that waited passes over what somebody searched meanwhile, and may have nothing left', async () => {
  for (const kinds of [['yoga'], ['Gym', 'Yoga']]) {
    const w = office(); w.plan([line({ areas: ['Sample Nagar'] })]); await w.tick(2); await w.until(() => w.asked.length === 1); good(w.tools.agents.pause('leader', w.owner)); await w.answer(); await w.idle(); await w.ask('/leader/searches', w.gita, 'POST', { city: 'sample  CITY', areas: ['SAMPLE nagar'], kinds, most: 5 }); await w.finish(); const n = w.asked.length;
    good(w.tools.agents.resume('leader', w.owner)); await w.tick(2); await w.finish(); assert.equal(w.asked.length, n, 'Google is not asked again'); const x = read(w.b, 1); assert.deepEqual([x.state, x.done, x.total, x.failed], ['done', 2, 2, []]);
  }
});
test('the practice app never searches by itself, also with Docker open, and says so', async (t) => {
  process.env.PRACTICE = '1'; t.after(() => { delete process.env.PRACTICE; }); const w = office(); w.plan(); await w.tick(4); assert.deepEqual([jobs(w), w.asked], [0, []]); const x = planState(w.b); assert.equal(x.why, 'practice'); assert.match(x.said, /never searches by itself/);
});

// ---------- what the owner sees ----------
test('the owner sees what comes next and why nothing goes on, in words. A team member does not', async () => {
  const w = office({ up: false }), why = async () => { const r = await w.ask('/leader/plan'); assert.equal(r.code, 200); return r; }; let r = await why(); assert.deepEqual([r.why, r.next], ['plan', undefined]); assert.match(r.said, /No plan/); assert.equal((await w.ask('/leader/plan', w.gita)).code, 403);
  w.plan(); r = await why(); assert.equal(r.why, 'docker'); assert.match(r.said, /^Docker is closed.*Gym and Yoga in Sample Nagar, Sample City\.$/); assert.deepEqual([r.started, r.of], [0, 2]); await w.tick(2); assert.equal(jobs(w), 0, 'it never opens Docker'); assert.equal(running(w.b).at(-1).name, 'Docker');
  w.turn(false); assert.equal((await why()).why, 'held'); w.turn(true); w.docker.up = true; w.clock.add(MIN); assert.equal((await why()).why, 'soon'); await w.tick(); r = await why(); assert.equal(r.why, 'working'); assert.match(r.said, /Searching for the plan: Gym and Yoga/); assert.match(running(w.b)[0].line, /^From the plan\. 0 of 2/);
  await w.finish(); await w.tick(); await w.finish(); assert.equal((await why()).why, 'done'); w.plan([line({ areas: ['Sample Nagar'] })]); r = await why(); assert.equal(r.why, 'left'); assert.match(r.said, /No area is left/); w.plan([line({ group: DENTAL })]); r = await why(); assert.deepEqual([r.why, r.next.area], ['day', 'Sample Nagar']); assert.match(r.said, /tomorrow.*Next: Dentist/);
  await w.ask('/leader/searches', w.gita, 'POST', { city: 'Demo City', areas: ['A'], kinds: ['Spa'], most: 5 }); w.clock.add(DAY); assert.equal((await why()).why, 'busy'); await w.finish();
});

// ---------- the numbers ----------
test('the Manager counts what Leader found: every new find of these days, also from a search of a person', async () => {
  const w = office(); w.plan([line({ searches: 1 })]); await w.tick(2); const at = w.clock.t; await w.answer([biz(1, { first_seen: at, email: 'hello@demo1.example' }), biz(2, { first_seen: at })]); await w.answer([biz(2, { first_seen: at })]); await w.idle(); w.lead({ category: 'Dentist', locality: 'Demo Park', first_seen: at }); w.lead({ category: 'Gym', first_seen: MONDAY - DAY }); w.b.customers.add({ name: 'Sample Shop', phone: '90000 20001', brandId: RAJ, tool: 'base', user: w.owner });
  good(await w.ask('/manager/goal', w.owner, 'POST', { brandId: RAJ, what: 'clients', n: 2, from: MONDAY, by: MONDAY + 30 * DAY, guesses: {} })); const x = numbers(w.b), finds = x.steps.find(s => s.id === 'finds'); assert.deepEqual([finds.n, finds.note, x.failed], [3, null, []]);
  const rows = w.b.agents.results({ from: MONDAY, to: w.clock.t + 1 }).rows; assert.deepEqual(rows.map(r => [r.tool, r.group, r.area, r.n.found, r.n.withEmail, r.n.fits]).sort(), [['leader', DENTAL, 'Demo Park', 1, 1, null], ['leader', GYM, 'Sample Nagar', 2, 1, null]]); assert.doesNotMatch(JSON.stringify(rows), /Demo 1|@|90000/);
});
test('with 3,000 finds and 400 searches a look takes a moment only', async () => {
  const w = office(); w.db.exec(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<3000) INSERT INTO gmaps_leads (key,name,category,locality,first_seen,email) SELECT 'k'||i,'Demo '||i,'Gym','Area '||(i%40),${MONDAY},'' FROM n; WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<400) INSERT INTO jobs (city,params_json,status) SELECT 'Sample City','{}','done' FROM n; INSERT INTO searches (job_id,area,query,status,ts) SELECT j.id,'Area '||j.id||' '||g.rowid,'Gym','ok',${MONDAY} FROM jobs j, gmaps_leads g WHERE g.rowid<=20`);
  w.plan(); const best = (fn) => Math.min(...[1, 2, 3, 4, 5].map(() => { const t = performance.now(); fn(); return performance.now() - t; })), one = best(() => planState(w.b)), two = best(() => w.b.agents.results({ from: 0, to: w.clock.t })); assert.ok(one < 150 && two < 150, `${one} ${two}`); // the best of five: the PC may be busy
});
