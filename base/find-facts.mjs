// What we know of one find, for the agents: its group, where it is, where we searched and its score. Looks only, and makes nothing up
import { kindOf } from './business-kinds.mjs';
import { RAJMUDRA } from './brands.mjs';
import { SCORE, scoresOn } from './lead-scores.mjs';
import { ask } from './together.mjs';

// One way to write a place, so the same one is known again. Letters nobody can see are left out, as base/plan.mjs does
export const samePlace = (text) => String(text ?? '').normalize('NFC').replace(/\p{Cf}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
const json = (text) => { try { return JSON.parse(text); } catch { return null; } };

// city: the one that was searched. It is not checked against the address
export function findFacts(b, key) {
  const r = ask(b, `SELECT l.locality, l.address, l.category, l.areas_json, j.city, j.params_json, ${SCORE(RAJMUDRA)} score FROM gmaps_leads l LEFT JOIN jobs j ON j.id=l.job_id WHERE l.key=?`).get(key); if (!r) return null;
  const asked = json(r.params_json)?.areas, found = json(r.areas_json), areas = new Map();
  for (const area of [...(Array.isArray(asked) ? asked : []), ...(found && !Array.isArray(found) ? Object.keys(found) : [])]) { const same = typeof area === 'string' ? samePlace(area) : ''; if (same && !areas.has(same)) areas.set(same, area.trim()); }
  // locality is the area that was searched, so it is given only when a whole part of the address names it. A road named after the next area does not
  const locality = r.locality?.trim(), at = samePlace(locality), named = at && String(r.address ?? '').split(',').some(x => samePlace(x) === at);
  return { group: kindOf(r.category).group, city: r.city?.trim() || null, locality: named ? locality : null, searchedAreas: [...areas.values()], score: scoresOn(b) ? r.score ?? null : null };
}
