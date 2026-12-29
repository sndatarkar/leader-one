// Caller's two tables and its settings. The list itself is the base's next steps: nothing about who is on it is kept here.
import { refuseBlocked } from '../../base/changes.mjs';
import { HOURS, LANGUAGES, STANDARD } from './rules.mjs';

export const changes = [{ n: 1, name: 'calls, and what to say', up(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS calls (id INTEGER PRIMARY KEY AUTOINCREMENT, action_id INTEGER NOT NULL, customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      brand_id INTEGER NOT NULL, user_id INTEGER, contact_id INTEGER, result TEXT NOT NULL, note TEXT, at INTEGER NOT NULL, undone_at INTEGER);
    CREATE UNIQUE INDEX IF NOT EXISTS one_result_for_a_call ON calls(action_id) WHERE undone_at IS NULL; -- two people, or a double click: one result
    CREATE INDEX IF NOT EXISTS idx_calls_at ON calls(at);
    CREATE INDEX IF NOT EXISTS idx_calls_customer ON calls(customer_id);
    CREATE TABLE IF NOT EXISTS call_notes (customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE, brand_id INTEGER NOT NULL,
      say_mr TEXT NOT NULL, say_hi TEXT NOT NULL, say_en TEXT NOT NULL, whatsapp TEXT NOT NULL, language TEXT NOT NULL, facts_used TEXT NOT NULL DEFAULT '[]', written_at INTEGER NOT NULL, PRIMARY KEY (customer_id, brand_id));
  `);
  for (const table of ['calls', 'call_notes']) refuseBlocked(db, table);
} }];

// ---------- settings ----------
const TARGET = 30, KEY = 'caller', lines = (v) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim() : '');
export function settings(b) {
  const s = b.getSetting(KEY, {}), words = (id, k) => Object.fromEntries(LANGUAGES.map(l => [l, s.words?.[id]?.[k]?.[l] || STANDARD[k][l]]));
  return { target: s.target ?? TARGET, ...HOURS, ...s.hours, words: (id) => ({ say: words(id, 'say'), message: words(id, 'message') }) };
}
const callers = (b) => b.brands.all().filter(x => x.calls);
export function showSettings(b) { const { words, ...s } = settings(b); return { ...s, brands: callers(b).map(x => ({ id: x.id, name: x.name, ...words(x.id) })) }; }
export function saveSettings(b, d, user) {
  const whole = (n, min, max) => Number.isInteger(n) && n >= min && n <= max, days = Array.isArray(d.days) ? [...new Set(d.days)] : [];
  if (!whole(d.target, 1, 200)) return { error: 'The number of calls a day is from 1 to 200.' };
  if (!whole(d.start, 0, 23) || !whole(d.end, 1, 24) || d.start >= d.end) return { error: 'The calling hours must end after they start.' };
  if (!days.length || days.some(x => !whole(x, 0, 6))) return { error: 'Choose at least one day.' };
  const words = {}; if (!Array.isArray(d.brands)) return { error: 'Something is missing. Load this page again.' };
  for (const x of callers(b)) {
    const given = d.brands.find(y => y?.id === x.id); if (!given) return { error: 'Something is missing. Load this page again.' };
    for (const k of ['say', 'message']) for (const l of LANGUAGES) {
      const v = lines(given[k]?.[l]); if (!v) return { error: `Write ${k === 'say' ? 'an opening' : 'a WhatsApp message'} in every language.` }; if (v.length > 1000) return { error: 'One of these is too long. Use at most 1,000 letters.' };
      ((words[x.id] ??= {})[k] ??= {})[l] = v;
    }
  }
  b.setSetting(KEY, { ...b.getSetting(KEY, {}), target: d.target, hours: { days: days.sort(), start: d.start, end: d.end }, words });
  b.log({ userId: user.id, action: 'caller settings saved' }); return { ok: true, said: 'Saved' };
}
