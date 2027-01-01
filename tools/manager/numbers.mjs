// What the Manager counts, and what it makes of it. Every number comes from the base: the results of the tools, the history, and the list of customers.
// It asks as a team member would, so nothing that only named people may see is ever in a number, not even for an owner who may see it.
import { callDays } from '../../base/agents/plans.mjs';
import { SEARCH_WORDS } from '../../base/business-kinds.mjs';
import { reached } from '../../base/history.mjs';
import { scoresOn } from '../../base/lead-scores.mjs';
import { list } from '../../base/list.mjs';
import { workBack } from '../../base/plan.mjs';
import { compare, WAIT } from '../../base/proof.mjs';
import { goalBrand, goalNow } from './db.mjs';
import { before, dayStart, isOver, lookDue, offOf, STEPS } from './rules.mjs';

export const TEAM = { id: -1, role: 'gtm_engineer', active: 1 };
const DAY = 86_400_000, WAY = 60 * DAY; // WAY: what happened longer ago is no longer under way
const COUNTED = { calls: 'call', samples: 'sample_sent', quotes: 'quote_sent' };
const nameOf = (tool) => tool[0].toUpperCase() + tool.slice(1);

// The sum of one number over all rows, or null when no tool gives it. One null among them means that it isn't known
function sum(rows, k) { const has = rows.filter(r => Object.hasOwn(r.n, k)); return !has.length || has.some(r => r.n[k] === null) ? null : has.reduce((n, r) => n + r.n[k], 0); }
// Every customer once, also one that was joined from two: { status, never, lines }, with what happened for this brand. Without tests
function customers(b, brandId) {
  const all = list(b, TEAM), lines = b.history.latest(all.map(c => c.id), 0, TEAM);
  return all.map(c => ({ status: c.brands[brandId] ?? null, never: c.never, lines: lines.get(c.id).filter(h => !h.test && h.brandId === brandId) }));
}
// From one moment up to another. A customer is a new client once, and a business answered once: the first time
function counts(b, brandId, from, to, people) {
  const c = b.history.count({ from, to, brandId, user: TEAM }), n = (what) => c[what]?.n ?? 0, began = people.map(p => Math.min(...p.lines.filter(h => h.what === 'client').map(h => h.at)));
  return { ...Object.fromEntries(Object.entries(COUNTED).map(([k, what]) => [k, n(what)])), clients: began.filter(t => t >= from && t < to).length, answers: b.history.replies(from, TEAM, { brandId, to, first: true }).size, mails: n('email_sent') };
}
// A goal is counted up to the end of its last day, and then it stands still
const endOf = (b, goal) => Math.min(b.now() + 1, goal.by + DAY);
export const haveOf = (b, goal) => counts(b, goal.brandId, goal.from, endOf(b, goal), customers(b, goal.brandId))[goal.what];

// Who answers, by kind of business: each kind against all others together, never against each of them
export function kindsOf(rows) {
  const own = rows.filter(r => Number.isInteger(r.n.wrote) && Number.isInteger(r.n.answered) && r.n.answered <= r.n.wrote), by = new Map(), all = { answered: sum(own, 'answered') ?? 0, of: sum(own, 'wrote') ?? 0 };
  for (const r of own) { const k = by.get(r.group) ?? { group: r.group, answered: 0, of: 0 }; k.answered += r.n.answered; k.of += r.n.wrote; by.set(r.group, k); }
  return [...by.values()].filter(k => k.group && k.of).map(k => { const others = { answered: all.answered - k.answered, of: all.of - k.of }, c = compare(k, others); return { ...k, others, fact: c.fact, better: c.better === 'first', more: c.more, canPlan: Object.hasOwn(SEARCH_WORDS, k.group) }; }) // an unclear kind is never in a plan
    .sort((x, y) => y.of - x.of || (x.group < y.group ? -1 : 1));
}

// Our own rates: of the same businesses, how many came to the next step too. Null: not known, and then the owner's guess is used.
// A step that nobody came to, while later ones were reached, was skipped and didn't fail. Found and written to are never counted for the same businesses
const WAS = { answers: (h) => h.what === 'reply', calls: (h) => h.what === 'call', samples: (h) => h.what === 'sample_sent', quotes: (h) => h.what === 'quote_sent', clients: (h) => h.what === 'client' }, ORDER = Object.keys(WAS);
function ownRates(people, rows) {
  const had = people.map(p => new Set(ORDER.filter(k => p.lines.some(WAS[k])))), n = (...ks) => had.filter(s => ks.every(k => s.has(k))).length, [wrote, answered] = ['wrote', 'answered'].map(k => sum(rows, k));
  const rate = (k, i) => { const of = n(k), got = n(k, ORDER[i + 1]); return !of || (!got && ORDER.slice(i + 2).some(x => n(x))) ? null : { got, of }; };
  return { ...Object.fromEntries(ORDER.slice(0, -1).map((k, i) => [k, rate(k, i)])), emails: wrote && answered !== null && answered <= wrote ? { got: answered, of: wrote } : null, finds: null };
}

// What is under way and hasn't become the next step: each customer once, where they stand now. An email counts for the days in which an answer may still come.
// Who said no to the last quote is not under way
function underWay(people, now) {
  const open = { quotes: 0, samples: 0, calls: 0, answers: 0, emails: 0 }, at = { quotes: WAS.quotes, samples: WAS.samples, calls: reached, answers: WAS.answers, emails: (h) => h.what === 'email_sent' && h.at > now - WAIT * DAY };
  for (const p of people) {
    if (p.never || !p.status || ['client', 'lost'].includes(p.status)) continue; const mine = p.lines.filter(h => h.at >= now - WAY), last = mine.find(h => ['quote_sent', 'quote_no'].includes(h.what)); if (last?.what === 'quote_no') continue; // newest first
    const k = Object.keys(at).find(x => mine.some(at[x])); if (k) open[k]++;
  } return open;
}

// So far, and what each week needs from now on, for every step up to the goal. n: null is "not known", and note says why
function stepsOf(b, { goal, now, c, back }) {
  const mine = b.agents.results({ from: goal.from, to: endOf(b, goal) }), found = sum(mine.rows, 'found'), wrote = sum(mine.rows, 'wrote'), settled = now - goal.from > WAIT * DAY;
  const not = (tool) => `${nameOf(tool)} ${mine.failed.some(f => f.tool === tool) ? "couldn't count this now" : "doesn't count this for the Manager yet"}.`, later = `A business counts ${WAIT} days after its first email.`;
  const n = { ...c, finds: found, emails: settled ? wrote : null }, notes = { finds: found === null ? not('leader') : null, answers: 'Who answered for the first time, also with a no.', calls: 'Every call, also when nobody answered.',
    emails: `${wrote === null ? not('mailer') : settled ? later : `Too early. ${later}`} ${c.mails.toLocaleString('en-IN')} ${c.mails === 1 ? 'email has' : 'emails have'} left in this time, follow-ups and answers included.` };
  return [...before(goal.what).reverse(), goal.what].map(k => ({ id: k, name: STEPS[k].name, tool: STEPS[k].tool, n: n[k], note: notes[k] ?? null, week: back?.week?.[k]?.n ?? null, guess: !!back?.week?.[k]?.guess }));
}

// Everything the pages, the look and Claude need, all from the same moment
export function numbers(b) {
  const now = b.now(), today = dayStart(now), brand = goalBrand(b); if (!brand) return { now, brand: null };
  const since = b.history.since(TEAM), goal = goalNow(b, brand.id), plan = b.agents.planNow(brand.id), all = b.agents.results({ from: 0, to: now + 1 }), kinds = kindsOf(all.rows), people = customers(b, brand.id), own = ownRates(people, all.rows);
  const limits = b.agents.planLimits({ brandId: brand.id, from: today, to: today + 7 * DAY }), c = goal && counts(b, brand.id, goal.from, endOf(b, goal), people), d = plan && counts(b, brand.id, plan.from, now + 1, people), have = goal ? c[goal.what] : null, done = plan && { calls: d.calls, samples: d.samples, quotes: d.quotes }; let back = null;
  if (goal && goal.by > today) {
    const need = before(goal.what), way = underWay(people, now);
    back = workBack({ goal: { [goal.what]: goal.n, have }, from: today, by: goal.by, rates: Object.fromEntries(need.map(k => [k, { ...own[k], guess: goal.guesses[k] ?? null }])), limits: { emails: limits.emails, calls: limits.calls }, open: Object.fromEntries(need.filter(k => k in way).map(k => [k, way[k]])) });
  }
  const reached = !!goal && have >= goal.n;
  return { now, brand: { id: brand.id, name: brand.name, city: brand.city ?? '', labelFrom: brand.labelFrom ?? null }, since, goal, over: !!goal && isOver(goal, now), reached, have, plan, done, limits, back, steps: goal ? stepsOf(b, { goal, now, c, back }) : [], own, kinds, off: offOf({ plan, done, back, kinds, now, days: callDays(b), reached }), failed: all.failed, scores: scoresOn(b), last: lastPlan(b, brand.id) };
}

// ---------- three times a day ----------
const LOOK = 'manager.look', LAST = 'manager.lastPlan';
// What the last look at this goal and this plan saw, or null
export function lastLook(b) {
  const l = b.getSetting(LOOK, null), brand = goalBrand(b); if (!l || !brand || l.at > b.now()) return null; // later than now: the clock was put back
  return l.goal === (goalNow(b, brand.id)?.id ?? null) && l.plan === (b.agents.planNow(brand.id)?.id ?? null) ? l : null;
}
// Runs often, and looks when it is time or when the goal or the plan is another one. So a PC that slept looks as soon as it wakes up
export function look(b) {
  const brand = goalBrand(b); if (!brand) return; const goal = goalNow(b, brand.id), plan = b.agents.planNow(brand.id); if (plan && b.getSetting(LOOK, null)?.plan === plan.id) keepPlan(b, plan); // seen by a look before, so its Undo is over
  if (!goal && !plan) return; const was = lastLook(b); if (was && was.at >= lookDue(b.now()).last) return;
  const x = numbers(b); b.setSetting(LOOK, { at: x.now, goal: x.goal?.id ?? null, plan: x.plan?.id ?? null, off: x.off });
}
// The last plan is kept, so that the next one begins filled in
export function keepPlan(b, plan) { if (b.getSetting(LAST, null)?.id !== plan.id) b.setSetting(LAST, plan); }
export const lastPlan = (b, brandId) => { const p = b.getSetting(LAST, null); return p?.brandId === brandId ? p : null; };
