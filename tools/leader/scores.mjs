// Scores the finds for each brand and keeps the result. Also the labels a person gives, and the owner's comparison with the grades from before.
import { setImmediate as breathe } from 'node:timers/promises';
import { BEST, FITS, SCORE, labelsOf, scoresOn, scoring } from '../../base/lead-scores.mjs';
import { startOfIndiaDay } from '../../base/policy.mjs';
import { checkOf } from '../../base/site-checks.mjs';
import { isOff } from './db.mjs';
import { scoreFind } from './score.mjs';

const FINDS = `l.key NOT LIKE 'customer:%'`, SHOWN = `${FINDS} AND l.not_fit_at IS NULL`, ENOUGH = 5, AT_ONCE = 250;
const same = (s) => String(s ?? '').trim().toLowerCase();

// How many reviews the others of a kind have: in the area, or in the city when there are too few
function neighbours(b) {
  const groups = new Map(), add = (k, n) => { const g = groups.get(k); if (g) g.push(n); else groups.set(k, [n]); };
  const keysOf = (l) => [['area', `${same(l.category)}|${same(l.city)}|${same(l.locality)}`, l.locality], ['city', `${same(l.category)}|${same(l.city)}`, true]].filter(x => same(l.category) && x[2]);
  for (const l of b.db.prepare(`SELECT l.category, l.locality, l.review_count n, j.city FROM gmaps_leads l LEFT JOIN jobs j ON j.id=l.job_id WHERE ${FINDS} AND l.review_count>0`).iterate()) for (const [where, k] of keysOf(l)) add(`${where} ${k}`, l.n);
  for (const g of groups.values()) g.sort((x, y) => x - y);
  return (l) => {
    for (const [where, k] of keysOf(l)) {
      const g = groups.get(`${where} ${k}`) ?? [], me = l.review_count > 0 ? g.indexOf(l.review_count) : -1, n = g.length - (me >= 0 ? 1 : 0); if (n < ENOUGH) continue;
      const at = (i) => g[me >= 0 && i >= me ? i + 1 : i], mid = Math.floor(n / 2); return { where, middle: n % 2 ? at(mid) : (at(mid - 1) + at(mid)) / 2 };
    }
    return null;
  };
}

// near: neighbours(b), worked out once for many
function save(b, keys, near) {
  const brands = scoring(b), now = b.now(), list = JSON.stringify(keys), lines = new Map(), put = b.db.prepare('INSERT OR REPLACE INTO lead_scores (key,brand_id,score,checked,need,may,parts_json,at) VALUES (?,?,?,?,?,?,?,?)');
  for (const { key, by_star, ...x } of b.db.prepare('SELECT key, day, count, by_star, newest FROM review_counts WHERE key IN (SELECT value FROM json_each(?)) ORDER BY key, day').all(list)) { const l = lines.get(key) ?? []; l.push({ ...x, by_star: by_star && JSON.parse(by_star) }); lines.set(key, l); }
  const rows = b.db.prepare(`SELECT l.*, j.city FROM gmaps_leads l LEFT JOIN jobs j ON j.id=l.job_id WHERE l.key IN (SELECT value FROM json_each(?)) AND ${FINDS}`).all(list);
  b.together(() => { for (const l of rows) { const know = { near: near(l), lines: lines.get(l.key) ?? [], check: checkOf(b, l)?.state ?? null, now }; for (const brand of brands) { const r = scoreFind(l, know, brand); put.run(l.key, brand.id, r.score, r.checked, r.need, r.may ? 1 : 0, JSON.stringify(r.parts), now); } } });
}
export const scoreSome = (b, keys) => { if (keys.length) save(b, keys, neighbours(b)); };
// All of them, a few at a time, so the app goes on answering
export async function scoreAll(b) {
  const near = neighbours(b), keys = b.db.prepare(`SELECT l.key FROM gmaps_leads l WHERE ${FINDS}`).all().map(r => r.key);
  for (let i = 0; i < keys.length; i += AT_ONCE) { if (isOff(b)) return; save(b, keys.slice(i, i + AT_ONCE), near); await breathe(); }
  b.setSetting('scoredDay', startOfIndiaDay(b.now()));
}
// Once a day, because time passes and neighbours change
export const nightly = async (b) => { if (b.getSetting('scoredDay', 0) !== startOfIndiaDay(b.now())) await scoreAll(b); };

// ---------- the label ----------
export function setLabel(b, key, { brands } = {}, user) {
  const known = scoring(b).map(x => x.id), at = () => b.db.prepare('SELECT * FROM lead_labels WHERE key=?').get(String(key)) ?? null;
  if (!b.db.prepare(`SELECT 1 FROM gmaps_leads l WHERE l.key=? AND ${FINDS}`).get(String(key))) return { error: "Can't find that business." };
  if (brands !== null && !(Array.isArray(brands) && brands.every(x => known.includes(x)))) return { error: 'Choose one of the brands.' };
  const was = at(); let is;
  const put = (r) => { b.db.prepare('DELETE FROM lead_labels WHERE key=?').run(String(key)); if (r) b.db.prepare('INSERT INTO lead_labels (key,brands,user_id,at) VALUES (?,?,?,?)').run(r.key, r.brands, r.user_id, r.at); };
  return b.undo.around(user, () => { put(brands && { key: String(key), brands: JSON.stringify([...new Set(brands)].sort((x, y) => x - y)), user_id: user.id, at: b.now() }); is = at(); b.log({ userId: user.id, action: 'find labelled', leadKey: String(key), detail: { brands } }); return { ok: true, said: brands ? 'Label saved' : 'The scores decide again' }; },
    () => { if (JSON.stringify(at()) !== JSON.stringify(is)) return { error: "This can't be undone, because it was changed again since." }; put(was); });
}

// ---------- for the owner ----------
export const setLimit = (b, { brandId, from } = {}, user) => b.brands.setLabelFrom(brandId, from, user);
export function use(b, { on } = {}, user) {
  if (typeof on !== 'boolean') return { error: 'Say whether to use them.' }; if (on && !b.db.prepare('SELECT 1 FROM lead_scores').get()) return { error: 'Leader has not scored the finds yet. Try again in a few minutes.' };
  b.setSetting('newScores', on); b.log({ userId: user.id, action: on ? 'new scores on' : 'new scores off' }); return { ok: true, said: on ? 'The lists use the new scores' : 'The lists use the old grades' };
}
// The condition of one filter: a brand, 'both', 'none', or null when it is no such filter
export function labelled(b, which) {
  const fits = scoring(b).map(x => FITS(x.id)); if (which === 'both') return fits.length > 1 ? `(${fits.join(' AND ')})` : '0'; if (which === 'none') return `NOT (${fits.join(' OR ') || '0'})`;
  const brand = scoring(b).find(x => String(x.id) === String(which)); return brand ? FITS(brand.id) : '0';
}
export const orderBy = (b, which) => { const brand = scoring(b).find(x => String(x.id) === String(which)); return brand ? `COALESCE(${SCORE(brand.id)},-1) DESC` : `${BEST} DESC`; };
export const labelCounts = (b) => {
  const brands = scoring(b), out = Object.fromEntries([...brands.map(x => [x.id, 0]), ['both', 0], ['none', 0]]), cols = brands.map(x => `${FITS(x.id)} f${x.id}`).join(', '); if (!brands.length) return out;
  for (const r of b.db.prepare(`SELECT ${brands.map(x => `f${x.id}`)}, COUNT(*) n FROM (SELECT ${cols} FROM gmaps_leads l WHERE ${SHOWN}) GROUP BY ${brands.map(x => `f${x.id}`)}`).all()) { const mine = brands.filter(x => r[`f${x.id}`]); out[mine.length > 1 ? 'both' : mine[0]?.id ?? 'none'] += r.n; }
  return out;
};
export function compare(b) {
  const TOP = 25, brands = scoring(b), lists = Object.fromEntries([...brands.map(x => x.id), 'both', 'none', 'unknown'].map(k => [k, { all: 0, email: 0 }])); let total = 0;
  for (const r of b.db.prepare(`SELECT ${[...brands.map(x => `${FITS(x.id)} f${x.id}`), `EXISTS (SELECT 1 FROM lead_scores s WHERE s.key=l.key AND s.score IS NOT NULL) known`, `COALESCE(l.email,'')<>'' email`]} FROM gmaps_leads l WHERE ${SHOWN}`).iterate()) {
    const mine = brands.filter(x => r[`f${x.id}`]), to = lists[mine.length > 1 ? 'both' : mine[0]?.id ?? (r.known ? 'none' : 'unknown')]; total++; to.all++; if (r.email) to.email++;
  }
  const order = (sql) => b.db.prepare(`SELECT l.key FROM gmaps_leads l WHERE ${SHOWN} ORDER BY ${sql}, l.review_count DESC, l.key`).all().map(r => r.key), now = order('l.tw_score DESC'), next = order(`${BEST} DESC`), places = (keys) => new Map(keys.map((k, i) => [k, i + 1])), wasAt = places(now), isAt = places(next);
  const labels = labelsOf(b, [...now.slice(0, TOP), ...next.slice(0, TOP)]), one = (key) => { const l = b.db.prepare('SELECT name, category kind, locality area, tw_score old FROM gmaps_leads WHERE key=?').get(key), x = labels.get(key); return { key, ...l, was: wasAt.get(key), place: isAt.get(key), label: x.label, scores: Object.fromEntries(x.scores.map(s => [s.brandId, s.score])) }; };
  return { on: scoresOn(b), at: b.db.prepare('SELECT MAX(at) at FROM lead_scores').get().at, total, brands: brands.map(({ id, name, from }) => ({ id, name, from })), lists, now: now.slice(0, TOP).map(one), next: next.slice(0, TOP).map(one) };
}
