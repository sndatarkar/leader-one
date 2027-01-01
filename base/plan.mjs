// The week's plan: which find fits it, what is wrong with it, and how a goal becomes the numbers of a week.
// Plain rules: no database, no clock. Times are in ms, at midnight in India.
// plan: { brandId, from, to, lowestScore, lines: [{ group, city, areas, searches, emails }], calls, samples, quotes }. from: its first day. to: the midnight after its last
import { NAME } from './name.mjs';
import { EACH, WAIT } from './proof.mjs';
import { tidy } from './text.mjs';

const DAY = 86_400_000, IST = 19_800_000, LETTERS = 80, FURTHEST = 730; // FURTHEST: days ahead. A later day is no plan
// Names are compared without capitals, double spaces and letters nobody can see
const same = (v) => (typeof v === 'string' ? tidy(v.normalize('NFC').replace(/\p{Cf}/gu, '')).toLowerCase() : ''), whole = (n) => Number.isSafeInteger(n) && n >= 0;
// A limit with a wrong name would protect nothing, so it is never passed over
const wrongIn = (what, o, keys, good) => { if (!o || typeof o !== 'object') return `the ${what}s can't be read`; for (const [k, v] of Object.entries(o)) if (!keys.includes(k) || !good(v)) return `${k} is not a ${what} that can be used`; return null; };
const wrongLimit = (o, keys) => wrongIn('limit', o, keys, whole);

// facts: { group, city, locality, searchedAreas, score } from findFacts. When in doubt it doesn't fit
export function fitsPlan(facts, plan) {
  const group = same(facts?.group), city = same(facts?.city), lowest = plan?.lowestScore;
  if (!group || !city || !Number.isFinite(facts.score) || !Number.isFinite(lowest) || facts.score < lowest || facts.score > 100 || !Array.isArray(plan.lines)) return false;
  const areas = new Set(plan.lines.filter(l => same(l?.group) === group && same(l.city) === city && Array.isArray(l.areas)).flatMap(l => l.areas.map(same)).filter(Boolean));
  if (facts.locality != null && typeof facts.locality !== 'string') return false;
  const at = same(facts.locality); if (at) return areas.has(at);
  return Array.isArray(facts.searchedAreas) && facts.searchedAreas.length > 0 && facts.searchedAreas.every(a => areas.has(same(a)));
}

// What is wrong with a plan, in plain words, or null. groups: the kinds Socket knows. limits: the most in the plan's days, all lines together
export function planWrong(plan, { groups = null, limits = {} } = {}) {
  const off = wrongLimit(limits, ['searches', 'emails', 'calls', 'samples', 'quotes']); if (off) throw new Error(off);
  if (!plan || typeof plan !== 'object') return 'There is no plan.';
  if (!whole(plan.brandId) || !plan.brandId) return 'Choose a brand for the plan.';
  if (!Number.isFinite(plan.from) || !Number.isFinite(plan.to)) return 'The plan needs its first and its last day.';
  if ([plan.from, plan.to].some(t => (t + IST) % DAY)) return 'The days of the plan must begin at midnight in India.';
  if (plan.to <= plan.from) return 'The last day of the plan must come after its first.';
  if (plan.to - plan.from > 7 * DAY) return 'A plan is for one week at most.';
  if (!Number.isFinite(plan.lowestScore) || plan.lowestScore < 0 || plan.lowestScore > 100) return 'The lowest score must be a number from 0 to 100.';
  if (!Array.isArray(plan.lines)) return 'The plan needs a list of kinds of business.';
  const had = new Set(), sums = { searches: 0, emails: 0, calls: plan.calls, samples: plan.samples, quotes: plan.quotes };
  for (const [i, l] of plan.lines.entries()) {
    const at = `Line ${i + 1}: `, group = same(l?.group), city = same(l?.city);
    if (!group) return `${at}choose a kind of business.`;
    if (groups && !groups.includes(l.group)) return `${at}${NAME} doesn't know the kind "${tidy(l.group, LETTERS)}".`;
    if (!city) return `${at}write the city.`;
    if (!Array.isArray(l.areas) || !l.areas.length) return `${at}choose at least one area.`;
    const long = `${at}a name can have ${LETTERS} letters at most.`; if (l.group.length > LETTERS || l.city.length > LETTERS) return long;
    for (const a of l.areas) {
      if (!same(a)) return `${at}there is an empty area.`; if (a.length > LETTERS) return long;
      const key = JSON.stringify([group, city, same(a)]); if (had.has(key)) return `${at}"${tidy(a)}" is in the plan twice for ${tidy(l.group)} in ${tidy(l.city)}.`; had.add(key);
    }
    for (const k of ['searches', 'emails']) { if (!whole(l[k])) return `${at}${k} must be a whole number, 0 or more.`; sums[k] += l[k]; }
  }
  for (const k of ['calls', 'samples', 'quotes']) if (!whole(plan[k])) return `The plan's ${k} must be a whole number, 0 or more.`;
  if (!Object.values(sums).some(Boolean)) return 'The plan has nothing in it.';
  for (const [k, most] of Object.entries(limits)) if (sums[k] > most) return `The plan has ${sums[k]} ${k}. The most is ${most}.`;
  return null;
}

// ---------- from a goal back to a week ----------
const STEPS = ['quotes', 'samples', 'calls', 'answers', 'emails', 'finds'], GOALS = ['clients', 'answers', 'calls'], EARLY = ['emails', 'finds']; // EARLY: done before the days of waiting begin
const day = (t) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(t);
const many = (n, what) => `${n} ${n === 1 ? what.slice(0, -1) : what}`;

// What a rate is: our own once it rests on enough, otherwise the owner's guess. Null: nobody knows it. Undefined: it can't be read
function rateOf(r, step) {
  if (r == null) return null; if (typeof r !== 'object') return undefined; const { got = null, of = null, guess = null } = r;
  if ((got == null) !== (of == null) || (got != null && (!whole(got) || !whole(of) || (EARLY.includes(step) && got > of))) || (guess != null && !(typeof guess === 'number' && guess > 0 && guess <= 1))) return undefined;
  return of >= EACH ? { rate: got / of, guess: false } : guess == null ? null : { rate: guess, guess: true };
}

// goal: { clients: 5, have: 1 }, or answers or calls in place of clients. from: today. by: its day
// rates: for each step, how much of it becomes the next one: quotes that become clients, samples that become quotes, calls that become samples,
//   answers that become calls, emails (businesses written to) that are answered, finds that are written to. Each { got, of, guess }, guess from 0 to 1
// It says what the limits and the days allow. Only the wait for an answer is counted, not the days a call or a quote takes after it
// limits: the most in a week for a step, in whole numbers. One that isn't passed has no limit. open: what is already under way and hasn't become the next step
// Gives { can, week: { emails: { n, guess } }, rates, says }, or can: false with later (a day) and fewer (a number), each null if there is none,
//   or can: null with missing: the steps without a rate, or { error }
export function workBack({ goal, from, by, rates, limits = {}, open = {}, waits = WAIT }) {
  const aims = GOALS.filter(g => goal?.[g] !== undefined), what = aims[0], want = goal?.[what], have = goal?.have;
  if (aims.length !== 1 || !whole(want) || !want || !whole(have)) return { error: 'The goal must be one whole number, and how many of it there are already.' };
  const days = Math.round((by - from) / DAY); if (!whole(from) || !whole(by) || !(days >= 1 && days <= FURTHEST)) return { error: 'The day of the goal must be after today, and within two years.' };
  if (!whole(waits) || !rates || typeof rates !== 'object') return { error: 'The rates or the days of waiting can\'t be read.' };
  const off = wrongLimit(limits, STEPS) ?? wrongIn('number under way', open, STEPS, whole); if (off) return { error: `${off}.` };
  const steps = STEPS.slice(STEPS.indexOf(what) + 1), known = {};
  for (const s of steps) { known[s] = rateOf(rates[s], s); if (known[s] === undefined) return { error: `The rate of ${s} can't be read.` }; }
  const missing = []; let still = want - have; // only what the goal still needs is asked for
  for (const s of steps) { if (still <= 0) break; if (known[s]) still = still / known[s].rate - (open[s] ?? 0); else missing.push(s); }
  if (missing.length) return { can: null, missing, week: null, says: `We don't know yet ${missing.map(s => `how many of 100 ${s} become ${s === 'quotes' ? 'clients' : STEPS[STEPS.indexOf(s) - 1]}`).join(', or ')}. Give a guess.` };

  const counted = [...(STEPS.includes(what) ? [what] : []), ...steps]; // answers and calls have a number for each week themselves, and calls a limit. Clients have neither
  const lead = (s) => (EARLY.includes(s) ? waits : 0), most = (s) => limits[s] ?? Infinity;
  // What each step still needs for a goal of n, and the first day on which that can be done
  const look = (n) => {
    let need = Math.max(0, n - have), first = 0, stops = null, guess = false; const needs = {};
    for (const s of counted) {
      if (s !== what) { if (need) guess ||= known[s].guess; need = need && Math.max(0, need / known[s].rate - (open[s] ?? 0)); } needs[s] = { need, guess }; if (!need) continue;
      const on = need === Infinity ? Infinity : Math.ceil(lead(s) + Math.max(1, need / most(s) * 7) - 1e-9); if (on > first) { first = on; stops = s; }
    }
    return { needs, first, stops, guess };
  };
  const { needs, first, stops, guess } = look(want), aim = `${many(want, what)} by ${day(by)}`, shown = Object.fromEntries(steps.map(s => [s, known[s]]));
  if (first <= days) {
    const week = Object.fromEntries(counted.map(s => [s, { n: Math.ceil(Math.max(0, needs[s].need / Math.max(1, (days - lead(s)) / 7) - 1e-6)), guess: needs[s].guess }]));
    return { can: true, week, rates: shown, says: want <= have ? `${many(want, what)}: this is reached already.` : `${aim} can be reached.${guess ? ' This rests on a guess.' : ''}` };
  }
  let fewer = have, over = want; while (over - fewer > 1) { const n = Math.floor((fewer + over) / 2); if (look(n).first <= days) fewer = n; else over = n; } if (fewer === have) fewer = null; // the largest number that can
  const later = first <= FURTHEST ? from + first * DAY : null, left = days - lead(stops);
  const why = needs[stops].need === Infinity ? `Until now they never led any further than ${stops}.` : left < 1 ? `The last first email has to leave ${many(waits, 'days')} before.` : `That takes ${many(Math.ceil(needs[stops].need / left * 7), stops)} a week, and the most is ${most(stops)}.`;
  const offers = [later && `${many(want, what)} by ${day(later)}`, fewer && `${many(fewer, what)} by ${day(by)}`].filter(Boolean);
  return { can: false, week: null, rates: shown, stops, later, fewer, says: `${aim} can't be reached. ${why}${offers.length ? ` Possible: ${offers.join(', or ')}.` : ''}${guess ? ' This rests on a guess.' : ''}` };
}
