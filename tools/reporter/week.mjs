// Our week: what the shared history counted. Never another tool's tables. For the owner only.
import { keep, settings } from './db.mjs';
import { judge, WEEK, weekStart } from './rules.mjs';

const DAY = 86_400_000, WEEKS = 7 * DAY;
export function week(b, user) {
  const now = b.now(), from = weekStart(now), began = b.history.since(), count = (a, z) => b.history.count({ from: a, to: z, user });
  const [now1, last, four] = [count(from, now + 1), count(from - WEEKS, from), count(from - 5 * WEEKS, from - WEEKS)], whole = began != null && began <= from - 5 * WEEKS; // part of those weeks is not in the history: they can't be compared
  return { from, began, whole, rows: WEEK.map(([what, name, money]) => { const at = (x) => ({ n: x[what]?.n ?? 0, ...(money && { paise: x[what]?.paise ?? 0 }) }), l = at(last), f = at(four); return { what, name, now: at(now1), last: l, four: f, says: judge(l.n, whole ? f.n : 0) }; }) };
}
// In Today from Saturday until someone looked, or the week is over
export function weekJob(b, user) {
  const from = weekStart(b.now()), saturday = from + 5 * DAY; if (user.role !== 'owner' || b.now() < saturday || settings(b).weekSeen === from) return [];
  return [{ id: 'week', type: 'week', title: 'Our week', line: 'What we did this week', dueAt: saturday, when: 'day' }];
}
export function weekSeen(b) { keep(b, { weekSeen: weekStart(b.now()) }); return { ok: true }; }
