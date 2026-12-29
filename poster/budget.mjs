// poster/budget.mjs — what posting to X has cost, and how many posts a day the rest pays for.
import { settings } from './db.mjs';
import { isDay, istDay } from './rules.mjs';

// posts sent today are part of today's share, so sending one doesn't shrink it
const SENT = `SELECT COUNT(*) n FROM poster_posts WHERE (status='posted' AND posted_by IS NULL AND held=0 AND posted_at>=?1) OR (status='approved' AND posting_at>=?1)`;

// X's prices in dollars, from its price list in December 2026. Its console has the real balance
export const PRICE = { post: 0.015, read: 0.005, user: 0.01 }, EACH = PRICE.post + PRICE.read; // a post, and reading its results once
const DAY = 86_400_000;

export const money = (O) => ({ budget: 22, until: '2027-03-31', used: 0, ...O.getSetting('poster_money', {}) });
export const broke = (O) => money(O).used >= money(O).budget;
export const spend = (O, usd) => { if (usd) O.setSetting('poster_money', { ...money(O), used: Math.round((money(O).used + usd) * 1000) / 1000 }); };

export function saveMoney(O, { budget, until }, user, now) {
  const m = money(O), b = Number(budget ?? m.budget), d = until ?? m.until;
  if (!(b >= 1 && b <= 1000)) return { error: 'The budget is a number from 1 to 1000.' }; if (!isDay(d) || d < istDay(now)) return { error: 'Choose an end date that is still to come.' };
  O.setSetting('poster_money', { ...m, budget: Math.round(b * 100) / 100, until: d }); O.log({ userId: user.id, action: 'poster budget saved' }); return { ok: true };
}

// what is left, spread over the days left. The founder gets the odd one
export function limitFor(O, voice, now) {
  const { budget, until, used } = money(O), days = Math.max(1, (Date.parse(until) - Date.parse(istDay(now))) / DAY + 1), left = budget - used; if (left < PRICE.post) return 0;
  const sent = O.db.prepare(SENT).get(Date.parse(`${istDay(now)}T00:00:00+05:30`)).n, both = Math.max(0, Math.floor((left + sent * PRICE.post) / EACH / days + 1e-9));
  return Math.min(settings(O).limits[voice], voice === 'founder' ? Math.ceil(both / 2) : Math.floor(both / 2));
}
