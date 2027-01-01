// budget.mjs — how many posts a day the budget for X pays for, and what one post cost. The budget itself is in base/x.mjs, because Listener uses it too.
import { daysLeft, money, PRICE, tidy } from '../../base/x.mjs';
import { settings } from './db.mjs';
import { istDay } from './rules.mjs';

const EACH = PRICE.post + PRICE.read, ASIDE = 0.25; // a post, and reading its results once. ASIDE: for results still to be read, and looking up people
// posts sent today are part of today's share, so sending one doesn't shrink it
const SENT = `SELECT COUNT(*) n FROM poster_posts WHERE (status='posted' AND posted_by IS NULL AND held=0 AND posted_at>=?1) OR (status='approved' AND posting_at>=?1)`;

// what one post cost, or null when nothing was charged for it
export const costOf = (O, id) => { const { n } = O.db.prepare('SELECT SUM(usd) n FROM poster_costs WHERE post_id=?').get(id); return n === null ? null : tidy(n); };
// what posts still need until the end date, at the most posts a day for both accounts. Nobody else may spend it
export const forPosts = (O, now) => { const { founder, brand } = settings(O).limits; return (founder + brand) * daysLeft(O, now) * EACH + ASIDE; };

// what is left, spread over the days left. The founder gets the odd one
export function limitFor(O, voice, now) {
  const { budget, used } = money(O), days = daysLeft(O, now), left = budget - used; if (left < PRICE.post) return 0;
  const sent = O.db.prepare(SENT).get(Date.parse(`${istDay(now)}T00:00:00+05:30`)).n, both = Math.max(0, Math.floor((left + sent * PRICE.post) / EACH / days + 1e-9));
  return Math.min(settings(O).limits[voice], voice === 'founder' ? Math.ceil(both / 2) : Math.floor(both / 2));
}
