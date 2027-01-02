// Caller's tables and its settings. The list itself is the base's next steps: nothing about who is on it is kept here.
import { addColumns, refuseBlocked } from '../../base/changes.mjs';
import { ANSWERS, HOURS, LANGUAGES, LIMITS, STANDARD } from './rules.mjs';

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
} }, { n: 2, name: 'each press of Call, and how long it took', up(db) {
  addColumns(db, 'calls', [['seconds', 'INTEGER']]); // since Call was pressed. Nothing when it wasn't
  db.exec(`
    CREATE TABLE IF NOT EXISTS dials (id INTEGER PRIMARY KEY AUTOINCREMENT, action_id INTEGER NOT NULL, customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE, user_id INTEGER NOT NULL, at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS idx_dials_user ON dials(user_id, at);
    CREATE INDEX IF NOT EXISTS idx_dials_action ON dials(action_id);
    CREATE INDEX IF NOT EXISTS idx_dials_customer ON dials(customer_id);
  `);
  refuseBlocked(db, 'dials');
} }, { n: 3, name: 'who wrote the lines', up(db) {
  // agent, agent_run: who wrote the lines that stand there now. Empty in older rows: nobody knows. version: one higher each time Claude wrote, or a person put the earlier lines back. written_json: see written.mjs
  addColumns(db, 'call_notes', [['agent', 'TEXT'], ['agent_run', 'INTEGER'], ['version', 'INTEGER NOT NULL DEFAULT 0'], ['written_json', 'TEXT']]);
} }];

// ---------- settings ----------
const KEY = 'caller', PAIRS = 8, lines = (v) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim() : '');
export function settings(b) {
  const s = b.getSetting(KEY, {}), words = (id, k) => Object.fromEntries(LANGUAGES.map(l => [l, s.words?.[id]?.[k]?.[l] || STANDARD[k][l]]));
  return { target: Math.min(s.target ?? LIMITS.target, LIMITS.target), most: Math.min(s.most ?? LIMITS.most, LIMITS.most), carriedOnAt: s.carriedOnAt ?? 0, ...HOURS, ...s.hours, answers: (id) => s.answers?.[id] ?? ANSWERS, words: (id) => ({ say: words(id, 'say'), message: words(id, 'message') }) };
}
const callers = (b) => b.brands.all().filter(x => x.calls);
export function showSettings(b) { const { words, answers, carriedOnAt, ...s } = settings(b); return { ...s, brands: callers(b).map(x => ({ id: x.id, name: x.name, ...words(x.id), answers: answers(x.id) })) }; }
export function saveSettings(b, d, user) {
  const whole = (n, min, max) => Number.isInteger(n) && n >= min && n <= max, days = Array.isArray(d.days) ? [...new Set(d.days)] : [];
  if (!whole(d.target, 1, LIMITS.target)) return { error: `The number of ordinary calls a day is from 1 to ${LIMITS.target}.` };
  if (!whole(d.most, d.target, LIMITS.most)) return { error: `The number of calls in all is from the ordinary ones up to ${LIMITS.most}.` };
  if (!whole(d.start, 0, 23) || !whole(d.end, 1, 24) || d.start >= d.end) return { error: 'The calling hours must end after they start.' };
  if (!days.length || days.some(x => !whole(x, 0, 6))) return { error: 'Choose at least one day.' };
  const words = {}, answers = {}; if (!Array.isArray(d.brands)) return { error: 'Something is missing. Load this page again.' };
  for (const x of callers(b)) {
    const given = d.brands.find(y => y?.id === x.id); if (!given) return { error: 'Something is missing. Load this page again.' };
    for (const k of ['say', 'message']) for (const l of LANGUAGES) {
      const v = lines(given[k]?.[l]); if (!v) return { error: `Write ${k === 'say' ? 'an opening' : 'a WhatsApp message'} in every language.` }; if (v.length > 1000) return { error: 'One of these is too long. Use at most 1,000 letters.' };
      ((words[x.id] ??= {})[k] ??= {})[l] = v;
    }
    if (!Array.isArray(given.answers) || given.answers.some(a => !a || typeof a !== 'object')) return { error: 'Something is missing. Load this page again.' };
    const pairs = given.answers.map(a => ({ they: lines(a.they), say: lines(a.say) })).filter(a => a.they || a.say);
    if (pairs.some(a => !a.they || !a.say)) return { error: 'Write both what they say and your answer.' }; if (pairs.length > PAIRS) return { error: `Write at most ${PAIRS} answers.` };
    if (pairs.some(a => a.they.length > 120 || a.say.length > 600)) return { error: 'An answer is too long. What they say: at most 120 letters. Your answer: at most 600.' };
    answers[x.id] = pairs;
  }
  b.setSetting(KEY, { ...b.getSetting(KEY, {}), target: d.target, most: d.most, hours: { days: days.sort(), start: d.start, end: d.end }, words, answers });
  b.log({ userId: user.id, action: 'caller settings saved' }); return { ok: true, said: 'Saved' };
}
