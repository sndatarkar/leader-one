// Searches on Google Maps, and repeats. At most two run at once. The rest wait, also for Docker, and start by themselves.
// Which ones wait is in the setting "resumeJobs", so a restart loses nothing.
import { RAJMUDRA } from '../../base/brands.mjs';
import { SHARE } from '../../base/busy.mjs';
import { scoresOn } from '../../base/lead-scores.mjs';
import { samePlace } from '../../base/find-facts.mjs';
import { googleOf, webOf } from '../../base/look.mjs';
import { tidy } from '../../base/text.mjs';
import { ask } from '../../base/together.mjs';
import { isOff, stateOf, tell } from './db.mjs';
import { busyState, searchLine, stateWord } from './rules.mjs';
import { coverageReport, createJob, runJob } from './runner.mjs';
import { scoreSome } from './scores.mjs';

export const AT_ONCE = SHARE.search;
const HOUR = 3600_000, STEPS = 2000, GONE = { error: "Can't find that search." };
const params = (row) => { try { return JSON.parse(row.params_json || '{}'); } catch { return {}; } };
const lines = (v) => [...new Set((Array.isArray(v) ? v : []).map(x => tidy(x, 120)).filter(Boolean))];

const waiting = (b) => b.getSetting('resumeJobs', []);
const wait = (b, id) => { if (!waiting(b).includes(id)) b.setSetting('resumeJobs', [...waiting(b), id]); };
const unwait = (b, id) => { if (waiting(b).includes(id)) b.setSetting('resumeJobs', waiting(b).filter(x => x !== id)); };

// A search of a plan runs only when nothing else does, and steps aside after its current step when a person's search finds no place.
// One that a person started again is that person's from then on. Which ones is in a setting, like the list of those that wait, so a restart forgets nothing
const byHand = (b) => b.getSetting('planByHand', []), planOf = (b, id) => (byHand(b).includes(id) ? null : ask(b, 'SELECT plan_id FROM leader_plan_searches WHERE job_id=?').get(id)?.plan_id ?? null), ofPlan = (b, id) => planOf(b, id) !== null;
// It goes on only while its plan is in force and Leader's agent is on, not paused and in its hours. Otherwise it stops after its current step, and waits
const held = (b, id) => { const plan = planOf(b, id); return plan !== null && !(b.agents.mayWork('leader') && b.agents.planNow(RAJMUDRA)?.id === plan); };
// What still waits for another plan is let go, or it would hold up this one for ever. A person can carry it on. What was let go, or lost in a crash, waits again once its plan is in force
export function onlyFor(b, planId) {
  for (const id of waiting(b)) if (!stateOf(b).running.has(id) && ofPlan(b, id) && planOf(b, id) !== planId) unwait(b, id);
  for (const { id } of ask(b, `SELECT p.job_id id FROM leader_plan_searches p JOIN jobs j ON j.id=p.job_id WHERE p.plan_id=? AND j.status='queued'`).all(planId)) if (!stateOf(b).running.has(id)) wait(b, id);
}
// The search of this plan that runs or waits now: { id, running }, or null
export function goingFor(b, planId) { const s = stateOf(b), id = [...s.running.keys(), ...waiting(b)].find(x => planOf(b, x) === planId); return id === undefined ? null : { id, running: s.running.has(id) }; }
// What was searched in the last 60 days, each step by itself and whoever started it, as same(city, area, kind). Compared here, because small letters in SQLite are only A to Z
export const KNOWN = 60 * 24 * HOUR, same = (...words) => words.map(samePlace).join('\n');
export const hadSteps = (b) => new Set(ask(b, `SELECT DISTINCT j.city, s.area, s.query FROM searches s JOIN jobs j ON j.id=s.job_id WHERE s.status='ok' AND s.ts>?`).all(b.now() - KNOWN).map(s => same(s.city, s.area, s.query)));
// A search of a plan may have waited for days. What somebody searched meanwhile is not searched again
function passOver(b, id) {
  const { q } = stateOf(b), job = q.getJob.get(id), had = hadSteps(b), done = q.pendingSearches.all(id).filter(s => had.has(same(job.city, s.area, s.query))); if (!done.length) return;
  b.together(() => { for (const s of done) q.setSearch.run({ id: s.id, status: 'skipped', result_count: 0, error: '', ts: b.now() }); ask(b, 'UPDATE jobs SET done_cells=done_cells+? WHERE id=?').run(done.length, id); });
}
const makeRoom = (b) => { const s = stateOf(b); for (const id of s.running.keys()) if (ofPlan(b, id)) s.aside.add(id); };

// Asking takes a moment, and an open page asks every few seconds
export async function dockerUp(b) {
  const s = stateOf(b); if (s.docker && Math.abs(b.now() - s.docker.at) < 10_000) return s.docker.up;
  s.asking ??= googleOf(b).ready().then(up => { s.docker = { up, at: b.now() }; return up; }).finally(() => { s.asking = null; });
  return s.asking;
}

function run(b, id) {
  if (ofPlan(b, id)) passOver(b, id);
  const s = stateOf(b), { q } = s, job = q.getJob.get(id); q.setJobStatus.run({ id, status: 'running', completed_at: null }); unwait(b, id); // in this order: if the app stops now, the search is carried on
  s.running.set(id, { at: b.now(), from: job.done_cells }); s.stop.delete(id); s.aside.delete(id);
  const end = b.busy('search', () => runJob(q, id, { runCell: googleOf(b).runCell, enrichDeps: webOf(b), broadcast: (x) => tell(b, x), shouldStop: () => s.stop.has(id) || s.aside.has(id) || isOff(b) || held(b, id), scored: (keys) => scoreSome(b, keys),
    ready: async () => { const up = await googleOf(b).ready(); s.docker = { up, at: b.now() }; return up; }, wait: () => wait(b, id) })) // busy: waits if other heavy work is going on
    .then(() => { if (!s.stop.has(id) && ofPlan(b, id) && q.getJob.get(id).status === 'stopped') b.together(() => { q.setJobStatus.run({ id, status: 'queued', completed_at: null }); wait(b, id); }); }) // no person stopped this one of a plan: it stepped aside, or Leader or its agent was held back. It goes on later
    .catch((e) => { console.error('Search:', e.message); q.setJobStatus.run({ id, status: 'error', completed_at: b.now() }); tell(b, { type: 'gmaps_error', job_id: id, error: String(e).slice(0, 200) }); })
    .finally(() => { s.running.delete(id); s.stop.delete(id); s.aside.delete(id); });
  if (!ofPlan(b, id) && b.busy.running().waiting.includes('search')) makeRoom(b); // other heavy work is before it, and that waits for the plan's
  s.end = end; // for tests
}

// Starts it now, or lets it wait: { started, why }
export async function launch(b, id) {
  const s = stateOf(b); if (s.running.has(id)) { s.stop.delete(id); s.aside.delete(id); return { started: true }; } // also takes back a stop
  s.q.setJobStatus.run({ id, status: 'queued', completed_at: null }); wait(b, id);
  if (s.running.size >= AT_ONCE && !ofPlan(b, id)) makeRoom(b);
  if (s.running.size >= AT_ONCE) return { started: false, why: `${AT_ONCE} searches are running. This one starts by itself when one is done.` };
  if (!await dockerUp(b)) return { started: false, why: "Docker isn't open. The search starts by itself once it is." };
  carryOn(b, true); return s.running.has(id) ? { started: true } : { started: false, why: 'It starts by itself when another search is done.' };
}

// Every 15 seconds, people's searches first. The first time after a start it also picks up what the last stop cut short
export async function carryOn(b, up = null) {
  const s = stateOf(b), { q } = s;
  if (!s.looked) { s.looked = true; for (const j of q.listJobs.all()) if (j.status === 'running' && !s.running.has(j.id)) { q.setJobStatus.run({ id: j.id, status: 'queued', completed_at: null }); wait(b, j.id); } }
  const next = () => waiting(b).filter(id => !s.running.has(id) && !held(b, id)); if (!next().length) return;
  if (!(up ?? await dockerUp(b))) { if (!s.told) console.error('Waiting for Docker before carrying on with searches.'); s.told = true; return; }
  s.told = false;
  const plans = new Set(next().filter(id => ofPlan(b, id)));
  for (const id of [...next().filter(x => !plans.has(x)), ...plans]) { if (q.getJob.get(id)?.status !== 'queued') unwait(b, id); else if (s.running.size < (plans.has(id) ? 1 : AT_ONCE)) run(b, id); else if (!plans.has(id)) makeRoom(b); }
}

export function create(b, { city, areas, kinds, most }) {
  const where = tidy(city, 80), A = lines(areas), K = lines(kinds), cap = Number(most);
  if (!where) return { error: 'Write the city.' }; if (!A.length) return { error: 'Write at least one area.' }; if (!K.length) return { error: 'Write at least one kind of business.' };
  if (!Number.isInteger(cap) || cap < 1 || cap > 500) return { error: 'Write a number of results from 1 to 500.' };
  if (A.length * K.length > STEPS) return { error: `That is more than ${STEPS} searches. Make it smaller, or split it.` };
  return { id: b.together(() => createJob(stateOf(b).q, { city: where, areas: A, queries: K, cap })) };
}
// plan: { why, saved(id) }, when it is for a plan. What saved() writes is saved with the search, or neither is
export async function find(b, body, user, plan = null) {
  const r = b.together(() => { const r = create(b, body); if (r.error) return r; b.log({ userId: user.id, action: 'search started', detail: { search: r.id, ...(plan && { why: plan.why }) } }); plan?.saved(r.id); return r; }); if (r.error) return r;
  const { started, why } = await launch(b, r.id); return { ok: true, id: r.id, said: started ? 'Search started' : why };
}
export async function start(b, id) {
  const job = stateOf(b).q.getJob.get(Number(id) || 0); if (!job) return GONE;
  if (!stateOf(b).q.pendingSearches.all(job.id).length) return { error: 'Every step of this search was done. Start a new one.' };
  if (ofPlan(b, job.id)) b.setSetting('planByHand', [...byHand(b), job.id].slice(-50));
  const { started, why } = await launch(b, job.id); return { ok: true, said: started ? 'Search started' : why };
}
export function stop(b, id) {
  const s = stateOf(b), job = s.q.getJob.get(Number(id) || 0); if (!job) return GONE;
  if (s.running.has(job.id)) { s.stop.add(job.id); return { ok: true, said: 'Stopping after the current step' }; }
  if (!['queued', 'running'].includes(job.status)) return { error: 'This search is not running.' };
  unwait(b, job.id); s.q.setJobStatus.run({ id: job.id, status: 'stopped', completed_at: b.now() }); return { ok: true, said: 'Search stopped' };
}

// ---------- reading ----------
function shape(b, j) {
  const s = stateOf(b), on = s.running.get(j.id), p = params(j), now = b.now(), state = on ? (s.stop.has(j.id) ? 'stopping' : 'running')
    : j.status === 'running' || (j.status === 'queued' && waiting(b).includes(j.id)) ? (held(b, j.id) ? 'held' : s.docker?.up === false ? 'docker' : 'waiting') : { done: 'done', error: 'failed' }[j.status] ?? 'stopped';
  const did = on ? j.done_cells - on.from : 0, step = on && s.q.pendingSearches.get(j.id);
  return { id: j.id, name: p.queries?.[0] ?? 'Search', city: j.city, state, done: j.done_cells, total: j.total_cells, found: j.raw_results, fresh: j.unique_leads, twice: j.duplicates, errors: j.errors, startedAt: j.started_at, endedAt: j.completed_at,
    left: did ? Math.round((now - on.at) / did * (j.total_cells - j.done_cells)) : null, now: step ? `${step.query} in ${step.area}` : null, most: p.cap ?? null, kinds: p.queries ?? [], places: p.areas ?? [], plan: !!ask(b, 'SELECT 1 FROM leader_plan_searches WHERE job_id=?').get(j.id) };
}
export async function list(b) { const docker = await dockerUp(b); return { rows: stateOf(b).q.listJobs.all().slice(0, 200).map(j => shape(b, j)), docker }; }
// For "Running now" on Today: what goes on, and the last three that were cut short and have steps left. It never asks for Docker: what waits asks every 15 seconds
export function running(b) {
  const s = stateOf(b), all = s.q.listJobs.all().slice(0, 200).map(j => shape(b, j)), on = all.filter(x => busyState(x.state)), due = s.docker?.up === false && !!s.q.dueSchedules.get({ now: b.now() });
  const cut = all.filter(x => ['stopped', 'failed'].includes(x.state) && b.now() - (x.endedAt ?? x.startedAt ?? 0) < 48 * HOUR && s.q.pendingSearches.get(x.id)).slice(0, 3), WAITS = { waiting: 'Waits for its turn', docker: 'Waits for Docker', held: "Waits for the plan and Leader's agent" };
  const first = (list) => list[0] + (list.length > 1 ? ` and ${list.length - 1} more` : ''), name = (x) => `${x.kinds.length ? first(x.kinds) : x.name} in ${x.places.length ? first(x.places) + ', ' : ''}${x.city}`; // one city is often searched area by area
  const row = (x, line, button) => ({ name: name(x), line: x.plan ? `From the plan. ${line}` : line, ...(button && { button: { label: button === 'stop' ? 'Stop' : 'Carry on', path: `/searches/${x.id}/${button}` } }) });
  return [...on.map(x => (x.state === 'stopping' ? row(x, stateWord(x.state)) : row(x, WAITS[x.state] ?? searchLine({ ...x, now: null }), 'stop'))), ...cut.map(x => row(x, `${stateWord(x.state)}. ${searchLine(x)}`, 'start')),
    ...(due || s.plan?.why === 'docker' || on.some(x => x.state === 'docker') ? [{ name: 'Docker', line: 'Not open. Open it, and the searches start by themselves' }] : [])];
}
export function read(b, id) {
  const { q } = stateOf(b), job = q.getJob.get(Number(id) || 0); if (!job) return GONE;
  const steps = q.allSearches.all(job.id), areas = new Map(), c = coverageReport(q, job.id);
  for (const x of steps) { const a = areas.get(x.area) ?? areas.set(x.area, { name: x.area, found: 0, done: 0, total: 0 }).get(x.area); a.total++; if (x.status !== 'pending') a.done++; a.found += x.result_count || 0; }
  return { ...shape(b, job), areas: [...areas.values()], failed: steps.filter(x => x.status === 'error').slice(0, 100).map(x => ({ area: x.area, kind: x.query, error: x.error })),
    cover: { areas: c.areas_searched, kinds: c.queries, businesses: c.unique_businesses, phone: c.with_phone, website: c.with_website, email: c.with_email, booking: c.with_booking, whatsapp: c.with_whatsapp, social: c.with_social } };
}
export function form(b) {
  const { q } = stateOf(b), jobs = q.listJobs.all(), last = jobs.find(j => !ofPlan(b, j.id)), p = last ? params(last) : {}; // the last search of a person
  // how long a step took lately: the middle one of the pauses between steps that were done
  const at = (jobs.map(j => q.allSearches.all(j.id).filter(x => x.status === 'ok').map(x => x.ts).sort((x, y) => x - y)).find(x => x.length > 3) ?? []).slice(-30), gaps = at.slice(1).map((t, i) => t - at[i]).sort((x, y) => x - y);
  return { ...(scoresOn(b) && { scores: true }), city: last?.city || b.brands.get(RAJMUDRA)?.city || '', areas: p.areas ?? [], kinds: p.queries ?? [], most: p.cap ?? 30, seconds: gaps.length ? Math.max(1, Math.round(gaps[gaps.length >> 1] / 1000)) : null };
}

// ---------- repeats ----------
const repeat = (r) => { const p = params(r); return { id: r.id, name: r.name, city: r.city, areas: p.areas ?? [], kinds: p.queries ?? [], most: p.cap ?? 30, hours: r.interval_h, on: !!r.enabled, lastAt: r.last_run_at ?? null, nextAt: r.next_run_at }; };
export const repeats = (b) => ({ rows: stateOf(b).q.listSchedules.all().map(repeat) });
export function addRepeat(b, { name, city, areas, kinds, most, hours }) {
  const A = lines(areas), K = lines(kinds), cap = Number(most), h = Number(hours), now = b.now();
  if (!tidy(city)) return { error: 'Write the city.' }; if (!A.length) return { error: 'Write at least one area.' }; if (!K.length) return { error: 'Write at least one kind of business.' };
  if (!Number.isInteger(cap) || cap < 1 || cap > 500) return { error: 'Write a number of results from 1 to 500.' }; if (A.length * K.length > STEPS) return { error: `That is more than ${STEPS} searches. Make it smaller, or split it.` };
  if (!Number.isInteger(h) || h < 1 || h > 720) return { error: 'Write a number of hours from 1 to 720.' };
  const { lastInsertRowid } = stateOf(b).q.createSchedule.run({ name: tidy(name, 80) || K[0], city: tidy(city, 80), params_json: JSON.stringify({ areas: A, queries: K, cap }), interval_h: h, next_run_at: now + h * HOUR, created_at: now });
  return { ok: true, said: 'Repeat added', id: Number(lastInsertRowid) };
}
const oneRepeat = (b, id) => stateOf(b).q.getSchedule.get(Number(id) || 0), NOREPEAT = { error: "Can't find that repeat." };
export function switchRepeat(b, id, on) { const r = oneRepeat(b, id); if (!r) return NOREPEAT; stateOf(b).q.toggleSchedule.run({ id: r.id, enabled: on ? 1 : 0 }); return { ok: true, said: on ? 'Repeat is on' : 'Repeat is paused' }; }
export function deleteRepeat(b, id, user) {
  const r = oneRepeat(b, id); if (!r) return NOREPEAT; const cols = Object.keys(r);
  return b.undo.around(user, () => { stateOf(b).q.deleteSchedule.run(r.id); return { ok: true, said: 'Repeat deleted' }; }, () => { b.db.prepare(`INSERT INTO schedules (${cols}) VALUES (${cols.map(() => '?')})`).run(...Object.values(r)); });
}
// Every minute. One that is due stays due until Docker is open and nothing else waits, so they never pile up. A plan's search that waits doesn't hold it up
export async function runDue(b) {
  const { q, running } = stateOf(b); if (!q.dueSchedules.get({ now: b.now() }) || waiting(b).some(id => !running.has(id) && !ofPlan(b, id)) || !await dockerUp(b)) return;
  for (const r of q.dueSchedules.all({ now: b.now() })) {
    const p = params(r), now = b.now(); q.updateScheduleRun.run({ id: r.id, now, next: now + r.interval_h * HOUR }); if (!p.areas?.length || !p.queries?.length) continue;
    await launch(b, createJob(q, { city: r.city, areas: p.areas, queries: p.queries, cap: p.cap || 30 }));
  }
}
