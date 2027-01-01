// The searches of a plan, for Leader's agent, which is code without Claude. The plan: { id, lines: [{ group, city, areas, searches }] }, or null.
// Whether it is in force is the business of who calls. Nothing here presses Keep
import { RAJMUDRA } from '../../base/brands.mjs';
import { kindOf, SEARCH_WORDS } from '../../base/business-kinds.mjs';
import { samePlace } from '../../base/find-facts.mjs';
import { FITS, scoresOn } from '../../base/lead-scores.mjs';
import { startOfIndiaDay } from '../../base/policy.mjs';
import { tidy } from '../../base/text.mjs';
import { ask } from '../../base/together.mjs';
import { stateOf } from './db.mjs';
import { dockerUp, find } from './searches.mjs';

const DAY = 86400_000, KNOWN = 60 * DAY, A_DAY = 2, MOST = 30;
const no = (why, said) => ({ why, said }), same = (...words) => words.map(samePlace).join('\n');

// The next search: { line, group, city, area, kinds }, or { why, said }. Looks only, and waits for nothing
export function nextSearch(b, plan) {
  if (!plan) return no('plan', 'There is no plan to search for.');
  const now = b.now(), tried = ask(b, 'SELECT p.line, p.area, j.status FROM leader_plan_searches p LEFT JOIN jobs j ON j.id=p.job_id WHERE p.plan_id=?').all(plan.id ?? null);
  // the names are cut as a search saves them, so they are known again
  const lines = (Array.isArray(plan.lines) ? plan.lines : []).map((l, line) => ({ line, group: tidy(l.group), city: tidy(l.city, 80), areas: (Array.isArray(l.areas) ? l.areas : []).map(a => tidy(a, 120)).filter(Boolean), searches: Number(l.searches) || 0, mine: tried.filter(t => t.line === line) }));
  const todo = lines.filter(l => l.mine.length < l.searches).sort((x, y) => x.mine.length - y.mine.length); if (!todo.length) return no('done', 'Every line of the plan had its searches.');
  // each step counts by itself, whoever started it. Compared here, because small letters in SQLite are only A to Z
  const had = new Set(ask(b, `SELECT DISTINCT j.city, s.area, s.query FROM searches s JOIN jobs j ON j.id=s.job_id WHERE s.status='ok' AND s.ts>?`).all(now - KNOWN).map(s => same(s.city, s.area, s.query)));
  const next = todo.map(l => areaFor(l, had)).find(Boolean); if (!next) return no('left', todo.map(nothing).join(' '));
  const today = startOfIndiaDay(now);
  if (ask(b, 'SELECT COUNT(*) n FROM leader_plan_searches WHERE at>=? AND at<?').get(today, today + DAY).n >= A_DAY) return no('day', `${A_DAY} searches for the plan started today. The next one can start tomorrow.`);
  return isBusy(b) ? no('busy', 'Another search runs or waits. The plan goes on after it.') : next;
}
const wordsOf = (group) => (Object.hasOwn(SEARCH_WORDS, group) ? SEARCH_WORDS[group] : []); // a group that is unknown or never searched has none
// The first area with words we did not have, and last the ones this plan tried already, whose search failed. What a person stopped is not started again
function areaFor({ line, group, city, areas, mine }, had) {
  if (!city) return null; const before = new Map(); for (const t of mine) { const a = samePlace(t.area); before.set(a, before.get(a) === 'stopped' ? 'stopped' : t.status); }
  const open = areas.filter(a => before.get(samePlace(a)) !== 'stopped').map(area => ({ line, group, city, area, kinds: wordsOf(group).filter(k => !had.has(same(city, area, k))) })).filter(x => x.kinds.length);
  return open.find(x => !before.has(samePlace(x.area))) ?? open[0] ?? null;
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
// From there to the saved search nothing waits, so two calls at once can't both start one
export async function searchForPlan(b, plan) {
  const first = nextSearch(b, plan); if (first.why) return first; if (!await dockerUp(b)) return no('docker', "Docker isn't open. Open it, and the plan can go on.");
  const next = nextSearch(b, plan), owner = b.owner.person(); if (next.why) return next; if (!owner) return no('owner', 'A search needs an active owner, and there is none.');
  const { line, group, city, area, kinds } = next;
  const r = await find(b, { city, areas: [area], kinds, most: MOST }, owner, { why: 'From the plan', saved: (id) => ask(b, 'INSERT INTO leader_plan_searches (job_id,plan_id,line,grp,city,area,at) VALUES (?,?,?,?,?,?,?)').run(id, plan.id, line, group, city, area, b.now()) });
  return { ok: true, id: r.id, line, area, kinds };
}

// What was found from..to, for each group and area searched. fits: for Mailer's brand, and null while the new scores are off. Only numbers, nothing about a business
export function results(b, { from, to }) {
  const scores = scoresOn(b), names = new Map(ask(b, 'SELECT area FROM leader_plan_searches ORDER BY job_id').all().map(r => [samePlace(r.area), r.area])), out = new Map();
  for (const l of ask(b, `SELECT l.category, l.locality, COALESCE(l.email,'')<>'' mail, ${scores ? `l.not_fit_at IS NULL AND ${FITS(RAJMUDRA)}` : 'NULL'} fits FROM gmaps_leads l WHERE l.key NOT LIKE 'customer:%' AND l.first_seen>=? AND l.first_seen<?`).all(from, to)) {
    const group = kindOf(l.category).group, at = samePlace(l.locality); if (at && !names.has(at)) names.set(at, tidy(l.locality));
    const k = `${group}\n${at}`, { n } = out.get(k) ?? out.set(k, { group, area: names.get(at) ?? null, n: { found: 0, withEmail: 0, fits: scores ? 0 : null } }).get(k); n.found++; n.withEmail += l.mail; if (scores) n.fits += l.fits;
  }
  return [...out.values()];
}
