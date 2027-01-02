// The searches of a plan, for Leader's agent, which is code without Claude. The plan: { id, lines: [{ group, city, areas, searches }] }, or null.
// Whether it is in force is the business of who calls. Nothing here presses Keep
import { RAJMUDRA } from '../../base/brands.mjs';
import { kindOf, SEARCH_WORDS } from '../../base/business-kinds.mjs';
import { samePlace } from '../../base/find-facts.mjs';
import { FITS, scoresOn } from '../../base/lead-scores.mjs';
import { startOfIndiaDay } from '../../base/policy.mjs';
import { tidy } from '../../base/text.mjs';
import { ask } from '../../base/together.mjs';
import { isOff, stateOf } from './db.mjs';
import { dockerUp, find, goingFor, hadSteps, KNOWN, onlyFor, same } from './searches.mjs';

const DAY = 86400_000, A_DAY = 2, MOST = 30;
const no = (why, said, next = null) => ({ why, said, ...(next && { next }) });

// The next search: { line, group, city, area, kinds }, or { why, said, next: the one that comes after that }. Looks only, and waits for nothing
export function nextSearch(b, plan) {
  if (!plan) return no('plan', 'There is no plan to search for.');
  const now = b.now(), tried = ask(b, 'SELECT p.line, p.grp, p.city, p.area, j.status FROM leader_plan_searches p LEFT JOIN jobs j ON j.id=p.job_id WHERE p.plan_id=? ORDER BY p.job_id').all(plan.id ?? null);
  // the names are cut as a search saves them, so they are known again
  const lines = (Array.isArray(plan.lines) ? plan.lines : []).map((l, line) => ({ line, group: tidy(l?.group), city: tidy(l?.city, 80), areas: (Array.isArray(l?.areas) ? l.areas : []).map(a => tidy(a, 120)).filter(Boolean), searches: Number(l?.searches) || 0, did: tried.filter(t => t.line === line).length }));
  const todo = lines.filter(l => l.did < l.searches).sort((x, y) => x.did - y.did); if (!todo.length) return no('done', 'Every line of the plan had its searches.');
  const had = hadSteps(b);
  const stopped = new Set(ask(b, `SELECT p.grp, p.city, p.area FROM leader_plan_searches p JOIN jobs j ON j.id=p.job_id WHERE j.status='stopped' AND COALESCE(j.completed_at,p.at)>?`).all(now - KNOWN).map(s => same(s.grp, s.city, s.area)));
  const next = todo.map(l => areaFor(l, had, tried, stopped)).find(Boolean); if (!next) return no('left', todo.map(nothing).join(' '));
  const today = startOfIndiaDay(now);
  if (ask(b, 'SELECT COUNT(*) n FROM leader_plan_searches WHERE at>=? AND at<?').get(today, today + DAY).n >= A_DAY) return no('day', `${A_DAY} searches for the plan started today. The next one can start tomorrow.`, next);
  return isBusy(b) ? no('busy', 'Another search runs or waits. The plan goes on after it.', next) : next;
}
const wordsOf = (group) => (Object.hasOwn(SEARCH_WORDS, group) ? SEARCH_WORDS[group] : []); // a group that is unknown or never searched has none
// The first area with words we did not have. Last come the ones this plan tried already, whose search failed, the one tried longest ago first.
// What a person stopped in the last 60 days is not started again, also not for another line or another plan
function areaFor({ line, group, city, areas }, had, tried, stopped) {
  if (!city) return null; const mine = tried.filter(t => same(t.grp, t.city) === same(group, city)), last = new Map(mine.map((t, i) => [samePlace(t.area), i + 1]));
  const open = areas.filter(a => !stopped.has(same(group, city, a))).map(area => ({ line, group, city, area, kinds: wordsOf(group).filter(k => !had.has(same(city, area, k))) })).filter(x => x.kinds.length);
  const when = (x) => last.get(samePlace(x.area)) ?? 0; return open.sort((x, y) => when(x) - when(y))[0] ?? null;
}
function nothing({ group, city, areas }) {
  const what = `${group || 'a group without a name'} in ${city || 'a city without a name'}`;
  return !wordsOf(group).length ? `We don't know what to search for: ${what}.` : !city || !areas.length ? `The plan names no place to search for ${what}.` : `No area is left for ${what}. We searched them in the last 60 days, or someone stopped the search.`;
}
// A search that was saved but that nobody waits for, after a crash, doesn't count: it would hold up the plan for ever
function isBusy(b) {
  const { q, running } = stateOf(b); return running.size > 0 || b.getSetting('resumeJobs', []).length > 0 || !!ask(b, `SELECT 1 FROM jobs WHERE status='running'`).get() || !!q.dueSchedules.get({ now: b.now() });
}

// Starts it: { ok, id, line, area, kinds }, or { why, said }. Asking for Docker takes a moment, so it looks again after that.
// From there to the saved search nothing waits, so two calls at once can't both start one. may(): is this still the plan in force, and may the agent work?
export async function searchForPlan(b, plan, may = () => true) {
  const look = () => (isOff(b) ? no('off', 'Leader is switched off. Switch it on, and the plan can go on.') : !may() ? no('held', HELD) : nextSearch(b, plan)), first = look(); if (first.why) return first; if (!await dockerUp(b)) return no('docker', "Docker isn't open. Open it, and the plan can go on.");
  const next = look(), owner = b.owner.person(); if (next.why) return next; if (!owner) return no('owner', 'A search needs an active owner, and there is none.');
  const { line, group, city, area, kinds } = next;
  const r = await find(b, { city, areas: [area], kinds, most: MOST }, owner, { why: 'From the plan', saved: (id) => ask(b, 'INSERT INTO leader_plan_searches (job_id,plan_id,line,grp,city,area,at) VALUES (?,?,?,?,?,?,?)').run(id, plan.id, line, group, city, area, b.now()) });
  return { ok: true, id: r.id, line, area, kinds };
}

// The practice app never goes to Google by itself: its plan is invented, and its agent can be turned on to look at it
const PRACTICE = () => process.env.PRACTICE === '1';
const HELD = "Leader's agent is off, paused or outside its hours.", mayFor = (b, id) => b.agents.mayWork('leader') && b.agents.planNow(RAJMUDRA)?.id === id;
// Leader's agent, once a minute. What was put in force, ended or changed can be undone for a moment, so a plan counts once it was there at the last look too
export async function work(b) {
  if (PRACTICE()) return; const s = stateOf(b), plan = b.agents.planNow(RAJMUDRA), id = plan?.id ?? null, known = s.plan?.id === id; s.plan = { id }; if (!known) return;
  onlyFor(b, id); if (plan && mayFor(b, id)) { const { why } = await searchForPlan(b, plan, () => mayFor(b, id)); s.plan = { id, why }; }
}

// For the owner: what goes on for the plan, or why nothing does, and what comes next: { why, said, next, started, of }. Goes by what Docker said last
export function planState(b) {
  const plan = b.agents.planNow(RAJMUDRA); if (!plan) return no('plan', 'No plan is in force. Leader searches by itself once there is one.');
  const mine = goingFor(b, plan.id), found = mine ? null : nextSearch(b, plan), of = plan.lines.reduce((n, l) => n + l.searches, 0), started = ask(b, 'SELECT COUNT(*) n FROM leader_plan_searches WHERE plan_id=?').get(plan.id).n;
  const next = mine ? ofJob(b, mine.id) : found.why ? found.next ?? null : found, it = next && `${next.kinds.join(' and ')} in ${next.area}, ${next.city}`, up = stateOf(b).docker?.up !== false, is = (why, said) => ({ why, said, next, started, of });
  return !next ? is(found.why, found.said) : mine?.running ? is('working', `Searching for the plan: ${it}.`) : !b.agents.mayWork('leader') ? is('held', `${HELD} Next: ${it}.`) : found?.why === 'day' ? is('day', `${found.said} Next: ${it}.`)
    : PRACTICE() ? is('practice', `The practice app never searches by itself. It would be: ${it}.`) : !up ? is('docker', `Docker is closed. Open it, and this starts by itself: ${it}.`) : mine || found.why ? is('busy', `Another search goes first. Next: ${it}.`) : is('soon', `Starts in a minute or two: ${it}.`);
}
const ofJob = (b, id) => { const p = ask(b, 'SELECT p.line, p.grp, p.city, p.area, j.params_json FROM leader_plan_searches p JOIN jobs j ON j.id=p.job_id WHERE p.job_id=?').get(id); return { line: p.line, group: p.grp, city: p.city, area: p.area, kinds: JSON.parse(p.params_json).queries }; };

// What was found from..to, for each group and area searched. fits: for Mailer's brand, and null while the new scores are off. Only numbers, nothing about a business.
// fits goes by the brand's own label limit and by the labels a person chose, not by the plan's lowest score
export function results(b, { from, to }) {
  const scores = scoresOn(b), names = new Map(ask(b, 'SELECT area FROM leader_plan_searches ORDER BY job_id').all().map(r => [samePlace(r.area), r.area])), out = new Map();
  for (const l of ask(b, `SELECT l.category, l.locality, COALESCE(l.email,'')<>'' mail, ${scores ? `l.not_fit_at IS NULL AND ${FITS(RAJMUDRA)}` : 'NULL'} fits FROM gmaps_leads l WHERE l.key NOT LIKE 'customer:%' AND l.first_seen>=? AND l.first_seen<?`).all(from, to)) {
    const group = kindOf(l.category).group, at = samePlace(l.locality); if (at && !names.has(at)) names.set(at, tidy(l.locality));
    const k = `${group}\n${at}`, { n } = out.get(k) ?? out.set(k, { group, area: names.get(at) ?? null, n: { found: 0, withEmail: 0, fits: scores ? 0 : null } }).get(k); n.found++; n.withEmail += l.mail; if (scores) n.fits += l.fits;
  }
  return [...out.values()];
}
