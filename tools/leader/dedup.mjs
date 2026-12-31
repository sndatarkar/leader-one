// one business = one lead. Match order:
// place_id/cid/maps_url (the PK key) -> phone -> website host -> name+locality fuzzy.
// A match merges discovery attribution (area/query counts, found_count, last_seen) and
// backfills missing fields instead of inserting a new row.
import { hostOf } from '../../base/google.mjs';
import { startOfIndiaDay } from '../../base/policy.mjs';

// Levenshtein ratio in [0,1]; 1 = identical.
export function nameRatio(a, b) {
  a = String(a || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  b = String(b || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (!a || !b) return 0;
  if (a === b) return 1;
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
    d[i][j] = Math.min(d[i-1][j] + 1, d[i][j-1] + 1, d[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
  return 1 - d[m][n] / Math.max(m, n);
}

const bump = (json, k) => { let o = {}; try { o = JSON.parse(json || '{}'); } catch {} if (k) o[k] = (o[k] || 0) + 1; return JSON.stringify(o); };
const objKeys = (json) => { try { return Object.keys(JSON.parse(json || '{}')); } catch { return []; } };

// find an existing lead for `lead` (already-mapped). Returns the matched row or null.
export function findExisting(q, lead, { fuzzy = 0.9 } = {}) {
  if (lead.key) { const byKey = q.getLead.get(lead.key); if (byKey) return byKey; }
  const hit = q.getLeadBy.get({
    v: lead.place_id || lead.cid || lead.maps_url || '\u0000',
    phone: lead.phone || '\u0000',
    website: lead.website || '\u0000',
  });
  if (hit) return hit;
  // website host match (getLeadBy is exact-string; also try host-normalized)
  const host = hostOf(lead.website);
  if (host) {
    for (const cand of q.leadsByLocality.all(lead.locality || '')) {
      const full = q.getLead.get(cand.key);
      if (full && hostOf(full.website) === host) return full;
    }
  }
  // fuzzy name within same locality (last resort). ponytail: O(n) per insert scoped to
  // one locality; fine at job scale, add a name index if a locality ever gets huge.
  if (lead.name && lead.locality) {
    for (const cand of q.leadsByLocality.all(lead.locality)) {
      if (nameRatio(cand.name, lead.name) >= fuzzy) return q.getLead.get(cand.key);
    }
  }
  return null;
}

// Another branch joins a find by its phone, website or name. Its reviews are not theirs
const samePlace = (a, b) => ['key', 'place_id', 'cid', 'maps_url'].some(k => a[k] && a[k] === b[k]);
const saveReviews = (q, key, f) => { if (f) q.saveReviews.run({ key, day: startOfIndiaDay(q.now()), count: f.count, stars: f.stars, by_star: f.by_star && JSON.stringify(f.by_star), newest: f.newest }); };

// insert new or merge into existing. Returns { inserted, merged, key }.
export function ingestLead(q, { review_facts, ...lead }, opts = {}) {
  const existing = findExisting(q, lead, opts);
  const now = q.now();
  if (!existing) {
    q.insertLead.run(lead); saveReviews(q, lead.key, review_facts);
    return { inserted: true, merged: false, key: lead.key };
  }
  const areaKey = objKeys(lead.areas_json)[0] || '';
  const queryKey = objKeys(lead.queries_json)[0] || '';
  const merged = {
    key: existing.key,
    areas_json: bump(existing.areas_json, areaKey),
    queries_json: bump(existing.queries_json, queryKey),
    found_count: (existing.found_count || 0) + 1,
    // backfill / prefer richer values
    name: existing.name || lead.name,
    phone: existing.phone || lead.phone,
    website: existing.website || lead.website,
    category: existing.category || lead.category,
    rating: lead.rating || existing.rating,
    review_count: Math.max(existing.review_count || 0, lead.review_count || 0),
    address: existing.address || lead.address,
    locality: existing.locality || lead.locality,
    last_seen: now,
  };
  q.updateLeadMerge.run(merged); if (samePlace(existing, lead)) saveReviews(q, existing.key, review_facts);
  return { inserted: false, merged: true, key: existing.key };
}
