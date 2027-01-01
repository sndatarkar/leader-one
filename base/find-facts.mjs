// What we know of one find, for the agents: its group, where it is, where we searched and its score. Looks only, and makes nothing up
import { kindOf } from './business-kinds.mjs';
import { RAJMUDRA } from './brands.mjs';
import { SCORE, scoresOn } from './lead-scores.mjs';
import { ask } from './together.mjs';

// One way to write a place, so the same one is known again
export const samePlace = (text) => String(text ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
// Whole words only. A vowel sign of Devanagari belongs to its word, which \b does not know
const names = (text, place) => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${place.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{M}\\p{N}])`, 'u').test(text);
const json = (text) => { try { return JSON.parse(text); } catch { return null; } };

export function findFacts(b, key) {
  const r = ask(b, `SELECT l.locality, l.address, l.category, l.areas_json, j.city, j.params_json, ${SCORE(RAJMUDRA)} score FROM gmaps_leads l LEFT JOIN jobs j ON j.id=l.job_id WHERE l.key=?`).get(key); if (!r) return null;
  const asked = json(r.params_json)?.areas, found = json(r.areas_json), areas = new Map();
  for (const area of [...(Array.isArray(asked) ? asked : []), ...(found && !Array.isArray(found) ? Object.keys(found) : [])]) { const same = typeof area === 'string' ? samePlace(area) : ''; if (same && !areas.has(same)) areas.set(same, area.trim()); }
  const locality = r.locality?.trim(); // the area that was searched, so it is given only when the address names it too
  return { group: kindOf(r.category).group, city: r.city?.trim() || null, locality: locality && names(samePlace(r.address), samePlace(locality)) ? locality : null, searchedAreas: [...areas.values()], score: scoresOn(b) ? r.score ?? null : null };
}
