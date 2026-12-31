// The scores Leader gave its finds, one for each brand, and which brands a find is labelled for. For Leader, which writes them, and Mailer.
// The SQL is about a row l of gmaps_leads. A number comes only from brands.id, never from outside
export const scoresOn = (O) => O.getSetting('newScores', false) === true; // the owner decides when the lists use them

const id = (brand) => { if (!Number.isSafeInteger(brand)) throw new Error('not a brand'); return brand; };
export const SCORE = (brand) => `(SELECT s.score FROM lead_scores s WHERE s.key=l.key AND s.brand_id=${id(brand)})`;
// The higher score, of the brands a find can be for
export const BEST = `COALESCE((SELECT MAX(s.score) FROM lead_scores s WHERE s.key=l.key AND s.may=1),-1)`;
// Labelled for this brand: a person chose it, or nobody chose and its score reaches the limit of the brand
export const FITS = (brand) => `(CASE WHEN EXISTS (SELECT 1 FROM lead_labels x WHERE x.key=l.key) THEN EXISTS (SELECT 1 FROM lead_labels x, json_each(x.brands) j WHERE x.key=l.key AND j.value=${id(brand)})
  ELSE EXISTS (SELECT 1 FROM lead_scores s JOIN brands b ON b.id=s.brand_id WHERE s.key=l.key AND s.brand_id=${id(brand)} AND s.may=1 AND s.score>=json_extract(b.profile_json,'$.labelFrom')) END)`;

// The brands that score finds: { id, name, sells, from, firstEmails }
export const scoring = (O) => O.db.prepare(`SELECT id, name, json_extract(profile_json,'$.sells') sells, json_extract(profile_json,'$.labelFrom') "from", json_extract(profile_json,'$.firstEmails') first FROM brands ORDER BY id`).all().filter(b => b.sells).map(({ first, ...b }) => ({ ...b, firstEmails: !!first }));

// For each of these finds { scores: [{ brandId, score, checked }], label: [brand ids], by: 'person' | 'score' | null }, the better brand first:
// the higher score, then the one that is needed more, then the older brand
export function labelsOf(O, keys) {
  const brands = scoring(O), from = new Map(brands.map(b => [b.id, b.from])), list = JSON.stringify([...new Set(keys)]), out = new Map(JSON.parse(list).map(k => [k, { scores: [], label: [], by: null }]));
  for (const { key, brand_id, score, checked, need, may } of O.db.prepare('SELECT * FROM lead_scores WHERE key IN (SELECT value FROM json_each(?))').all(list)) if (from.has(brand_id)) out.get(key).scores.push({ brandId: brand_id, score, checked, need, may: !!may });
  const chosen = new Map(O.db.prepare('SELECT key, brands FROM lead_labels WHERE key IN (SELECT value FROM json_each(?))').all(list).map(r => [r.key, JSON.parse(r.brands)]));
  for (const [key, x] of out) {
    x.scores.sort((p, q) => (q.score ?? -1) - (p.score ?? -1) || q.need - p.need || p.brandId - q.brandId); const order = [...x.scores.map(s => s.brandId), ...from.keys()], mine = chosen.get(key);
    x.label = mine ? [...new Set(order)].filter(b => mine.includes(b)) : x.scores.filter(s => s.may && s.score != null && s.score >= from.get(s.brandId)).map(s => s.brandId); x.by = mine ? 'person' : x.label.length ? 'score' : null;
  }
  return out;
}
