// poster/budget.mjs — what posting to X has cost, and how many posts a day the rest pays for.
import { settings } from './db.mjs';
import { isDay, istDay } from './rules.mjs';

// posts sent today are part of today's share, so sending one doesn't shrink it
const SENT = `SELECT COUNT(*) n FROM poster_posts WHERE (status='posted' AND posted_by IS NULL AND held=0 AND posted_at>=?1) OR (status='approved' AND posting_at>=?1)`;

// X's prices in dollars, from its price list in December 2026. Its console has the real balance
export const PRICE = { post: 0.015, read: 0.005, user: 0.01 }, EACH = PRICE.post + PRICE.read; // a post, and reading its results once
const DAY = 86_400_000;

const tidy = (n) => Math.round(n * 1000) / 1000;
// the saved "used" is what was spent before each cost was kept. rate: rupees for one dollar
const saved = (O) => ({ budget: 22, until: '2027-03-31', used: 0, rate: 93, ...O.getSetting('poster_money', {}) });
export const money = (O) => ({ ...saved(O), used: tidy(saved(O).used + O.db.prepare('SELECT ifnull(SUM(usd),0) n FROM poster_costs').get().n) });
export const broke = (O) => money(O).used >= money(O).budget;
export const spend = (O, usd, { voice = null, post = null, at = Date.now() } = {}) => { if (usd) O.db.prepare('INSERT INTO poster_costs (at,voice,post_id,usd) VALUES (?,?,?,?)').run(at, voice, post, usd); };
// what one post cost, or null when nothing was charged for it
export const costOf = (O, id) => { const { n } = O.db.prepare('SELECT SUM(usd) n FROM poster_costs WHERE post_id=?').get(id); return n === null ? null : tidy(n); };
export function costs(O, now) {
  const day = istDay(now), since = (d) => Date.parse(`${d}T00:00:00+05:30`), sum = O.db.prepare('SELECT ifnull(SUM(usd),0) n FROM poster_costs WHERE voice=? AND at>=?'), of = (v) => (from) => tidy(sum.get(v, from).n);
  return { ...Object.fromEntries(['founder', 'brand'].map(v => [v, { today: of(v)(since(day)), month: of(v)(since(`${day.slice(0, 7)}-01`)), all: of(v)(0) }])), earlier: saved(O).used };
}

export function saveMoney(O, { budget, until, rate }, user, now) {
  const m = saved(O), b = Number(budget ?? m.budget), d = until ?? m.until, r = Number(rate ?? m.rate);
  if (!(b >= 1 && b <= 1000)) return { error: 'The budget is a number from 1 to 1000.' }; if (!isDay(d) || d < istDay(now)) return { error: 'Choose an end date that is still to come.' };
  if (!(r >= 10 && r <= 1000)) return { error: 'One dollar in rupees is a number from 10 to 1000.' };
  O.setSetting('poster_money', { ...m, budget: Math.round(b * 100) / 100, until: d, rate: Math.round(r * 100) / 100 }); O.log({ userId: user.id, action: 'poster budget saved' }); return { ok: true };
}

// what is left, spread over the days left. The founder gets the odd one
export function limitFor(O, voice, now) {
  const { budget, until, used } = money(O), days = Math.max(1, (Date.parse(until) - Date.parse(istDay(now))) / DAY + 1), left = budget - used; if (left < PRICE.post) return 0;
  const sent = O.db.prepare(SENT).get(Date.parse(`${istDay(now)}T00:00:00+05:30`)).n, both = Math.max(0, Math.floor((left + sent * PRICE.post) / EACH / days + 1e-9));
  return Math.min(settings(O).limits[voice], voice === 'founder' ? Math.ceil(both / 2) : Math.floor(both / 2));
}
