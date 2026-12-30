// Leader's searches: at most two at once, the rest wait, also for Docker, and nothing is counted twice after a crash. Google is a stand-in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBase } from '../base/base.mjs';
import { stateOf } from '../tools/leader/db.mjs';
import { addRepeat, carryOn, deleteRepeat, find, form, list, read, repeats, runDue, start, stop, switchRepeat } from '../tools/leader/searches.mjs';
import { makeOffice } from './helpers/base.mjs';

const biz = (n, d = {}) => ({ key: 'ChIJ' + n, place_id: 'ChIJ' + n, cid: '', maps_url: '', name: 'Demo ' + n, address: '', locality: 'Sadar', lat: null, lng: null, phone: '', website: '', category: 'Dentist', rating: 4, review_count: 10, hours_json: '{}', description: '', services_json: '[]', doctor_name: '', socials_json: '{}', email: '', booking_link: '', whatsapp: '', branch_count: 1, areas_json: '{}', queries_json: '{}', found_count: 1, first_seen: 1, last_seen: 1, ts: 1, ...d });
const office = ({ up = true } = {}) => {
  const w = makeOffice(), docker = { up }, asked = [], open = [];
  const b = makeBase(w.O, w.clock.now, { web: { fetchText: async () => null, fetchStatus: async () => 0 }, google: { ready: async () => docker.up, runCell: (cell) => new Promise((ok, no) => { asked.push(`${cell.query} in ${cell.area}`); open.push({ ok, no }); }) } });
  const until = async (fn) => { for (let i = 0; i < 500; i++) { if (fn()) return; await new Promise(r => setTimeout(r, 2)); } throw new Error('timed out'); };
  const answer = async (leads) => { await until(() => open.length); const o = open.shift(); leads instanceof Error ? o.no(leads) : o.ok(leads); await new Promise(r => setTimeout(r, 5)); };
  const go = (kinds = ['Dentist'], areas = ['Sadar']) => find(b, { city: 'Demo City', areas, kinds, most: 20 }, w.gita), state = async (id) => (await list(b)).rows.find(r => r.id === id).state, wait = () => w.clock.add(20_000);
  return { ...w, b, docker, asked, open, until, answer, go, state, wait };
};

test('a search runs step by step, and says how far it is and what it covers', async () => {
  const w = office(), r = await w.go(['Dentist', 'Gym'], ['Sadar', 'Civil Lines']); assert.equal(r.said, 'Search started'); await w.until(() => w.asked.length === 1);
  let s = (await list(w.b)).rows[0]; assert.deepEqual([s.state, s.name, s.total, s.done, s.now, s.left], ['running', 'Dentist', 4, 0, 'Dentist in Sadar', null]);
  w.clock.add(60_000); await w.answer([biz(1), biz(2, { website: 'https://demo2.example' })]); await w.until(() => w.asked.length === 2); s = (await list(w.b)).rows[0]; assert.deepEqual([s.done, s.found, s.fresh, s.twice, s.left], [1, 2, 2, 0, 180_000]);
  await w.answer(new Error('Google is busy')); await w.answer([biz(1)]); await w.answer([]); await w.until(() => !stateOf(w.b).running.size);
  s = read(w.b, r.id); assert.deepEqual([s.state, s.done, s.found, s.fresh, s.twice, s.errors], ['done', 4, 3, 2, 1, 1]); assert.equal(s.failed.length, 1); assert.deepEqual(s.areas.map(a => [a.name, a.done, a.total]), [['Sadar', 2, 2], ['Civil Lines', 2, 2]]); assert.equal(s.cover.businesses, 2);
  assert.equal(w.db.prepare(`SELECT web_kind k FROM gmaps_leads WHERE key='ChIJ1'`).get().k, 'none', 'the filter knows new finds'); assert.equal(form(w.b).city, 'Demo City'); assert.deepEqual(form(w.b).kinds, ['Dentist', 'Gym']);
  assert.match((await start(w.b, r.id)).error, /Every step/);
});
test('a third search waits, says why, and starts by itself', async () => {
  const w = office(), a = await w.go(), b = await w.go(), c = await w.go(); assert.match(c.said, /2 searches are running/); assert.equal(await w.state(c.id), 'waiting'); await w.until(() => w.asked.length === 2);
  await carryOn(w.b); assert.equal(await w.state(c.id), 'waiting'); await w.answer([]); await w.until(() => stateOf(w.b).running.size === 1); await carryOn(w.b); await carryOn(w.b); await w.until(() => w.asked.length === 3); assert.equal(await w.state(c.id), 'running'); assert.equal(await w.state(a.id), 'done'); assert.equal(await w.state(b.id), 'running');
});
test('without Docker nothing fails: it waits, can be taken back, and starts once Docker is open', async () => {
  const w = office({ up: false }), a = await w.go(), b = await w.go(); assert.match(a.said, /Docker isn't open/); assert.equal(await w.state(a.id), 'docker'); assert.equal((await list(w.b)).docker, false); assert.equal(stop(w.b, b.id).said, 'Search stopped'); assert.equal(await w.state(b.id), 'stopped');
  await carryOn(w.b); assert.equal(w.asked.length, 0); w.docker.up = true; w.wait(); await carryOn(w.b); await w.until(() => w.asked.length === 1); assert.equal(await w.state(a.id), 'running'); assert.equal(await w.state(b.id), 'stopped');
});
test('the app closes in the middle: the search carries on, and no step is counted twice', async () => {
  const w = office(); w.db.prepare(`INSERT INTO jobs (id,city,params_json,status,total_cells,done_cells,raw_results,unique_leads,duplicates,errors,started_at) VALUES (5,'Demo City','{"cap":5,"areas":["Sadar"],"queries":["Dentist","Gym"]}','running',2,1,3,3,0,0,1)`).run();
  const put = w.db.prepare(`INSERT INTO searches (job_id,area,query,status,result_count) VALUES (5,'Sadar',?,?,?)`); put.run('Dentist', 'ok', 3); put.run('Gym', 'pending', null); assert.equal(await w.state(5), 'waiting');
  await carryOn(w.b); await w.until(() => w.asked.length === 1); assert.deepEqual(w.asked, ['Gym in Sadar']); await w.answer([biz(9)]); await w.until(() => !stateOf(w.b).running.size); const s = read(w.b, 5); assert.deepEqual([s.state, s.done, s.found, s.fresh], ['done', 2, 4, 4]); assert.deepEqual(w.b.getSetting('resumeJobs'), []);
});
test('Stop waits for the current step, Start goes on from there, and switching Leader off stops too', async () => {
  const w = office(), r = await w.go(['Dentist', 'Gym', 'Spa']); await w.until(() => w.asked.length === 1); assert.match(stop(w.b, r.id).said, /after the current step/); assert.equal(await w.state(r.id), 'stopping'); await w.answer([biz(1)]); await w.until(() => !stateOf(w.b).running.size); assert.equal(await w.state(r.id), 'stopped');
  assert.match(stop(w.b, r.id).error, /not running/); await start(w.b, r.id); await w.until(() => w.asked.length === 2); assert.equal(w.asked[1], 'Gym in Sadar'); w.b.setSetting('toolsOff', ['leader']); await w.answer([]); await w.until(() => !stateOf(w.b).running.size); assert.equal(read(w.b, r.id).state, 'stopped'); assert.equal(read(w.b, r.id).done, 2);
});
test('what is asked wrongly is refused, and saves nothing', async () => {
  const w = office(), ask = (d) => find(w.b, { city: 'Demo City', areas: ['Sadar'], kinds: ['Dentist'], most: 20, ...d }, w.gita);
  for (const [d, re] of [[{ city: ' ' }, /city/], [{ areas: [] }, /area/], [{ areas: 'Sadar' }, /area/], [{ kinds: [' '] }, /kind/], [{ most: 0 }, /1 to 500/], [{ most: 'x' }, /1 to 500/], [{ areas: Array.from({ length: 50 }, (_, i) => 'A' + i), kinds: Array.from({ length: 50 }, (_, i) => 'K' + i) }, /2000/]]) assert.match((await ask(d)).error, re);
  assert.equal(w.count('jobs'), 0); const r = await ask({ areas: ['Sadar\nrm -rf', 'Sadar\nrm -rf'] }); assert.deepEqual(read(w.b, r.id).places, ['Sadar rm -rf'], 'one line, once'); assert.match((await start(w.b, 99)).error, /find that search/);
});
test('repeats: first after their hours, one at a time, only with Docker, and Undo brings a deleted one back', async () => {
  const w = office({ up: false }), add = (d = {}) => addRepeat(w.b, { name: 'Weekly', city: 'Demo City', areas: ['Sadar'], kinds: ['Dentist'], most: 10, hours: 2, ...d }); assert.match(add({ hours: 0 }).error, /1 to 720/); const { id } = add();
  await runDue(w.b); assert.equal(w.count('jobs'), 0, 'not at once'); w.clock.add(2 * 3600_000); await runDue(w.b); assert.equal(w.count('jobs'), 0, 'it stays due until Docker is open'); w.docker.up = true; w.wait(); await runDue(w.b); await runDue(w.b); assert.equal(w.count('jobs'), 1); assert.ok(repeats(w.b).rows[0].nextAt > w.clock.t);
  switchRepeat(w.b, id, false); w.clock.add(9 * 3600_000); await runDue(w.b); assert.equal(w.count('jobs'), 1); const before = repeats(w.b).rows, r = deleteRepeat(w.b, id, w.gita); assert.equal(repeats(w.b).rows.length, 0); assert.equal(w.b.undo.back(r.undo, w.gita).ok, true); assert.deepEqual(repeats(w.b).rows, before);
});
test('Docker closes in the middle: the step waits instead of failing, and goes on once Docker is open', async () => {
  const w = office(), r = await w.go(['Dentist', 'Gym']); await w.until(() => w.asked.length === 1); w.docker.up = false; await w.answer(new Error('no docker')); await w.until(() => !stateOf(w.b).running.size);
  let s = read(w.b, r.id); assert.deepEqual([s.state, s.done, s.errors], ['docker', 0, 0]); w.docker.up = true; w.wait(); await carryOn(w.b); await w.until(() => w.asked.length === 2); assert.equal(w.asked[1], 'Dentist in Sadar'); await w.answer([biz(1)]); await w.answer([]); await w.until(() => !stateOf(w.b).running.size); s = read(w.b, r.id); assert.deepEqual([s.state, s.done, s.errors, s.found], ['done', 2, 0, 1]);
});
test('a clock that was put back does not hold a repeat for months', async () => {
  const w = office(); addRepeat(w.b, { name: 'Weekly', city: 'Demo City', areas: ['Sadar'], kinds: ['Dentist'], most: 10, hours: 2 }); await runDue(w.b); assert.equal(w.count('jobs'), 0); w.clock.add(-90 * 24 * 3600_000); await runDue(w.b); assert.equal(w.count('jobs'), 1); await runDue(w.b); assert.equal(w.count('jobs'), 1, 'once');
});
test('one business that cannot be read never stops the search', async () => {
  const w = office(), said = console.error, told = []; console.error = (...a) => told.push(a.join(' ')); w.b.outside.web.fetchText = async (u) => { if (u.includes('odd')) throw new Error('odd page'); return null; };
  try { const r = await w.go(); await w.answer([biz(1, { website: 'https://odd.example' }), biz(2, { website: 'https://demo2.example' })]); await w.until(() => !stateOf(w.b).running.size); assert.equal(await w.state(r.id), 'done'); assert.equal(w.db.prepare(`SELECT enrich_status s FROM gmaps_leads WHERE key='ChIJ2'`).get().s === 'pending', false); } finally { console.error = said; }
});
