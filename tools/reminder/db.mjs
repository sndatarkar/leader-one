// Reminder's tables and its settings.
import { dayKey, FROM, isTime, limitOf, minutes, START, UNTIL } from './rules.mjs';

export const changes = [{ n: 1, name: 'messages to the owner', up(db) {
  // One for each day and kind. "now" is one the owner asked for. until: after this it is of no use, so it no longer leaves. nothing: there was nothing to say
  db.exec(`CREATE TABLE reminder_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('evening','morning','now')), subject TEXT NOT NULL DEFAULT '', text TEXT NOT NULL DEFAULT '', state TEXT NOT NULL CHECK (state IN ('given','nothing')), email_id INTEGER, made_at INTEGER NOT NULL, until INTEGER NOT NULL,
      CHECK (state='nothing' OR email_id IS NOT NULL));
    CREATE UNIQUE INDEX one_message_a_day ON reminder_messages(day, kind) WHERE kind<>'now';
    CREATE TABLE reminder_faults (id TEXT PRIMARY KEY, name TEXT NOT NULL, told_on TEXT NOT NULL, fixed_told_on TEXT)`);
} }];

// The old copy may not know that today's message has left. One too few is better than the same one twice.
// ponytail: a copy with a later time in its settings can still send a second one that evening
export function restored(db, { getSetting, now }) {
  const s = { ...START, ...getSetting('reminder', {}) }; for (const kind of ['evening', 'morning']) if (isTime(s, kind, now)) db.prepare(`INSERT OR IGNORE INTO reminder_messages (day,kind,state,made_at,until) VALUES (?,?,'nothing',?,?)`).run(dayKey(now), kind, now, limitOf(kind, now)); return 0;
}

export const settings = (b) => ({ ...START, ...b.getSetting('reminder', {}) });
// What can't be saved, or null
export function wrong({ on, evening, morning, days, quiet }) {
  if (typeof on !== 'boolean') return { error: 'Something is missing. Load this page again.' };
  const fits = (kind, v) => { const m = minutes(v); return m !== null && m >= FROM[kind] && m <= UNTIL[kind] - 30; };
  if (!fits('evening', evening)) return { error: 'Choose a time from 12:00 to 22:30.', box: 'evening' }; if (morning !== '' && !fits('morning', morning)) return { error: 'Choose a time from 5:00 to 11:30, or leave it empty.', box: 'morning' };
  if (!Array.isArray(days) || !days.length || !days.every(d => Number.isInteger(d) && d >= 0 && d <= 6)) return { error: 'Choose at least one day.', box: 'days' }; if (!Array.isArray(quiet) || quiet.length > 50 || !quiet.every(q => typeof q === 'string' && q.length < 60)) return { error: 'Something is missing. Load this page again.' };
  return null;
}
export function saveSettings(b, { on, evening, morning, days, quiet }, user) {
  b.setSetting('reminder', { on, evening, morning, days: [...new Set(days)].sort(), quiet: [...new Set(quiet)] }); b.log({ userId: user.id, action: 'reminder settings saved' }); return { ok: true, said: 'Saved' };
}
