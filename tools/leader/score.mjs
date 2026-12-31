// The score of a find for one brand, part by part. Pure: no database, no internet and no clock. The steps are first guesses, and stand only here.
// A part nobody could check has of: 0. It is left out, and never counts as 0 points.
import { detectBooking, socialsOf } from '../../base/contacts.mjs';
import { isMobile, isUsableEmail } from '../../base/policy.mjs';
import { classifyWeb } from '../../base/web-kind.mjs';
import { CATEGORY_RULES } from './grade.mjs';

const DAY = 86400_000, LEAST = 60, FEW = 10; // under 60 checked points there is no score. Under 10 reviews the stars say little
const json = (text) => { try { return JSON.parse(text || '{}') ?? {}; } catch { return {}; } };
const step = (n, steps) => steps.find(([from]) => n >= from)?.[1] ?? 0; // [[from, points], ...], the highest first
const got = (id, points, of, why) => ({ id, got: points, of, why }), unknown = (id, why) => ({ id, got: 0, of: 0, why });

// ---------- the kind of business ----------
// The words of grade.mjs, but a word has to begin with them: "spare parts" is no spa. Short ones are whole words
const starts = (w) => { const t = w.trim(); return `\\b${t}${t.length < 5 && (w !== t || t.length < 4) ? 's?\\b' : ''}`; };
const RULES = CATEGORY_RULES.map(r => ({ group: r.group, tier: r.tier, re: new RegExp(r.kws.map(starts).join('|')) }));
// Google's names that those words miss or get wrong
const MORE = [
  { group: 'Other / Unclear', tier: 'UNCLEAR', re: /\blaser (cut|engrav|mark)|\bauditorium/ },
  { group: 'Doctor / Clinic', tier: 'HIGH', re: /massage|optometr|\boptician|counsell?or|otolaryng|patholog|sonolog|x-ray|\bmri\b|blood test|dialysis|diabet|nursing home/ },
  { group: 'Personal appointments', tier: 'HIGH', re: /pet groom|astrolog|numerolog|mehndi|henna|meditation|gymnast/ },
  { group: 'Photography / Events', tier: 'HIGH', re: /\bcaterer/ },
];
const PUBLIC = /\b(playground|(?<!\b(water|amusement|theme|business|technology|software|industrial|it) )park|temple|church|mosque|gurudwara|monument|museum|library|bus (stop|station)|police|post office|government|atm|cemetery)\b|^garden$/;
const SHOP = /\b(stores?|shops?|supplier|wholesaler|dealer|showroom|pharmacy|mart|supermarket|equipment|supplies|dental laborator(y|ies))\b/, SERVICE = /barber|tattoo|piercing|repair|service|salon(?! equipment)/;
export function kindOf(category) {
  const c = String(category ?? '').toLowerCase().trim();
  if (PUBLIC.test(c)) return { group: 'Public place', tier: 'PUBLIC' };
  if (SHOP.test(c) && !SERVICE.test(c)) return { group: 'Retail / Store', tier: 'LOW' };
  return [...MORE, ...RULES].find(r => r.re.test(c)) ?? { group: 'Other / Unclear', tier: 'UNCLEAR' };
}
const BOOKS = { VERY_HIGH: 10, HIGH: 7, MEDIUM: 5, UNCLEAR: 3, LOW: 1, PUBLIC: 0 };
const isRepair = (k) => k.group.startsWith('Repair'), usuallyBooks = (k) => ['VERY_HIGH', 'HIGH'].includes(k.tier) || (k.tier === 'MEDIUM' && !isRepair(k));
const pointsOfKind = (k, sells, named) => (sells === 'booking' ? (isRepair(k) ? BOOKS.UNCLEAR : BOOKS[k.tier]) : k.tier === 'PUBLIC' ? 0 : named ? 10 : 5); // people look up any business that has a name for what it does

// ---------- what the brand sells ----------
const PROBLEMS = [['web', 'not_mobile', 5, 'not made for phones'], ['web', 'no_seo', 4, 'weak Google basics'], ['web', 'no_ssl', 3, 'not secure'], ['web', 'thin', 2, 'very little text'], ['geo', 'no_schema', 1, 'no details for search engines']];
function needsWebsite(l, check) {
  const web = classifyWeb(l.website), audit = json(l.audit_json), yes = (points, why) => got('need', points, 25, why);
  if (web.kind === 'none') return yes(25, 'No website on Google');
  if (web.group === 'free_builder') return yes(15, 'A page on a free website builder');
  if (web.group) return yes(22, web.group === 'social' ? 'Only a social media page' : 'Only a page in a directory');
  if (['none', 'nomail'].includes(check) || audit.web?.dead === true) return yes(22, 'Their website is gone');
  if (typeof audit.web?.not_mobile !== 'boolean') return unknown('need', 'Their website could not be read');
  const has = PROBLEMS.filter(([where, what]) => audit[where]?.[what] === true);
  return yes(has.reduce((n, p) => n + p[2], 0), has.length ? `Their own website: ${has.map(p => p[3]).join(', ')}` : 'Their own website, without a problem we check');
}
const googleSaysBooks = (l) => { const about = json(l.services_json); return (Array.isArray(about) ? about : []).some(g => (Array.isArray(g?.options) ? g.options : []).some(o => o?.enabled === true && /^(online )?appointments?( (required|recommended))?$/i.test(String(o.name ?? '').trim()))); };
function needsBooking(l, kind) {
  const yes = (points, why) => got('need', points, 25, why), says = googleSaysBooks(l);
  if (l.booking_link || l.has_booking === 'YES' || detectBooking(l.website)) return yes(10, 'They use another booking tool');
  if (!says && !usuallyBooks(kind)) return yes(0, 'No sign of appointments');
  if (l.website && classifyWeb(l.website).group !== 'social' && l.has_booking !== 'NO') return unknown('need', 'Their website could not be read');
  return says ? yes(25, 'Google says they take appointments. We know of no online booking') : yes(18, 'This kind usually takes appointments. We know of no online booking');
}

// ---------- the same for every brand ----------
function demand(l, near) {
  if (!l.review_count) return unknown('demand', 'Google shows no reviews'); if (!near) return unknown('demand', 'Too few similar businesses to compare');
  const x = l.review_count / near.middle, where = near.where === 'area' ? 'nearby' : 'in the city';
  return got('demand', step(x, [[3, 20], [2, 15], [0.8, 10], [0.5, 5]]), 20, x >= 2 ? `${Math.floor(x)} times the reviews of others ${where}` : x >= 0.8 ? `As many reviews as others ${where}` : `Fewer reviews than others ${where}`);
}
// New reviews in 90 days, from the count nearest to 90 days ago. A count that fell may come from another branch
function growthOf(lines, now) {
  const last = lines.at(-1); if (!last || now - last.day > 90 * DAY) return null;
  const old = lines.filter(x => last.day - x.day >= 30 * DAY).sort((a, b) => Math.abs(last.day - a.day - 90 * DAY) - Math.abs(last.day - b.day - 90 * DAY))[0];
  return old && last.count >= old.count ? { more: last.count - old.count, days: Math.round((last.day - old.day) / DAY) } : null;
}
function activity(lines, now) {
  const g = growthOf(lines, now), newest = Math.max(0, ...lines.map(x => x.newest ?? 0)), age = Math.floor((now - newest) / DAY), points = step(-age, [[-30, 5], [-90, 3], [-180, 1]]);
  const seen = newest && (points === 5 || (g?.more === 0 && now - lines.at(-1).day <= 30 * DAY)); // Google shows only a few, so an old one may not be the newest
  return [g ? got('growth', step(Math.round(g.more * 90 / g.days), [[10, 10], [4, 7], [1, 4]]), 10, g.more ? `${g.more} new ${g.more === 1 ? 'review' : 'reviews'} in ${g.days} days` : `No new reviews in ${g.days} days`) : unknown('growth', 'We have not watched their reviews long enough'),
    seen ? got('latest', points, 5, age < 1 ? 'Latest review today' : `Latest review ${age} ${age === 1 ? 'day' : 'days'} ago`) : unknown('latest', 'The date of the latest review is not known')];
}
function reputation(l, lines) {
  if (!(l.review_count >= FEW)) return [unknown('stars', 'Fewer than 10 reviews'), unknown('bad', 'Fewer than 10 reviews')];
  const by = lines.findLast(x => x.by_star)?.by_star ?? {}, all = [1, 2, 3, 4, 5].reduce((n, s) => n + (by[s] ?? 0), 0), bad = all ? ((by[1] ?? 0) + (by[2] ?? 0)) / all : null;
  return [l.rating ? got('stars', step(l.rating, [[4.5, 8], [4, 6], [3.5, 3]]), 8, `${l.rating} stars`) : unknown('stars', 'Google shows no stars'),
    all >= FEW ? got('bad', bad < 0.05 ? 7 : bad < 0.1 ? 5 : bad <= 0.2 ? 2 : 0, 7, `${Math.floor(bad * 100)}% bad reviews`) : unknown('bad', 'The number for each star is not known')];
}
const ACCOUNTS = [[4, ['instagram']], [2, ['facebook']], [1, ['youtube', 'linkedin', 'twitter']]]; // 3 more for a post in the last 30 days, which nobody can check yet
function social(l) {
  const { socials, hasSocial } = socialsOf(l), names = new Set(socials.map(s => s.name)), points = ACCOUNTS.reduce((n, [p, any]) => n + (any.some(x => names.has(x)) ? p : 0), 0);
  if (hasSocial === 'UNKNOWN') return unknown('social', 'We saw no website of theirs');
  return got('social', points, classifyWeb(l.website).group === 'social' ? points : 7, socials.length ? `${socials.length} ${socials.length === 1 ? 'account' : 'accounts'} found` : 'None on their website');
}
function reach(l) {
  const ways = [l.whatsapp ? [2, 'WhatsApp'] : isMobile(l.phone) ? [1, 'WhatsApp likely'] : null, l.phone ? [1.5, 'phone'] : null, isUsableEmail(l.email) ? [1.5, 'email'] : null].filter(Boolean), words = ways.map(w => w[1]).join(', ');
  return got('reach', ways.reduce((n, w) => n + w[0], 0), 5, words ? words[0].toUpperCase() + words.slice(1) : 'No way to reach them yet');
}

// l: a find. know: { near: { middle, where } or null, lines: its review history from old to new, check: what a person found about its website, now }
// brand: { sells: 'websites' | 'booking' }. may: a score can give it the brand's label
export function scoreFind(l, { near, lines, check, now }, { sells }) {
  const kind = kindOf(l.category), parts = [sells === 'booking' ? needsBooking(l, kind) : needsWebsite(l, check), got('kind', pointsOfKind(kind, sells, !!String(l.category ?? '').trim()), 10, l.category || 'Kind not known'), demand(l, near), ...activity(lines, now), ...reputation(l, lines), social(l), reach(l)];
  const checked = parts.reduce((n, p) => n + p.of, 0), points = parts.reduce((n, p) => n + p.got, 0);
  return { score: checked >= LEAST ? Math.round(points / checked * 100) : null, checked, need: parts[0].got, may: sells !== 'booking' || !['LOW', 'PUBLIC'].includes(kind.tier), parts };
}
