// Maker's one table, what the database itself refuses, its settings, and what happens when an old backup is put back.
import { addColumns, refuseBlocked } from '../../base/changes.mjs';
import { BODY, DAYS, EMAIL, LANGUAGES, LOOKS, SUBJECT } from './rules.mjs';

const refuse = (name, when, why, event = 'UPDATE') => `CREATE TRIGGER samples_${name} BEFORE ${event} ON samples WHEN ${when} BEGIN SELECT RAISE(ABORT, '${why}'); END;`;
export const changes = [{ n: 1, name: 'samples', up(db) {
  // made_from: a fingerprint of the page the pictures show. approved_for: the one a person said yes to. email_id: the last time it was approved to go by email
  db.exec(`CREATE TABLE samples (id INTEGER PRIMARY KEY AUTOINCREMENT, action_id INTEGER NOT NULL, customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE, brand_id INTEGER NOT NULL,
      look TEXT NOT NULL CHECK (look IN (${LOOKS.map(l => `'${l.id}'`)})), words_json TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL, made_from TEXT, files_json TEXT NOT NULL DEFAULT '{}',
      state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','approved','sent','skipped')), approved_by INTEGER, approved_at INTEGER, approved_for TEXT, email_id INTEGER, sent_at INTEGER, how TEXT CHECK (how IN ('email','by hand')), user_id INTEGER, created_at INTEGER NOT NULL);
    CREATE UNIQUE INDEX one_sample_for_a_step ON samples(action_id); -- two people, or a double click: one sample
    CREATE INDEX idx_samples_customer ON samples(customer_id); CREATE INDEX idx_samples_state ON samples(state);
    ${refuse('new', `NEW.state<>'draft'`, 'a sample starts as a draft', 'INSERT')}
    ${refuse('yes', `NEW.state IN ('approved','sent') AND (NEW.approved_by IS NULL OR NEW.approved_at IS NULL OR NEW.made_from IS NULL OR NEW.approved_for IS NOT NEW.made_from)`, 'nobody approved these pictures')}
    ${refuse('sent', `NEW.state='sent' AND OLD.state NOT IN ('approved','sent')`, 'nobody approved this sample')}
    ${refuse('words', `(NEW.look IS NOT OLD.look OR NEW.words_json IS NOT OLD.words_json) AND NEW.made_from IS NOT NULL AND NEW.made_from IS OLD.made_from`, 'the pictures show other words')}
    ${refuse('stays', `NEW.state IN ('approved','sent') AND OLD.state=NEW.state AND (NEW.look IS NOT OLD.look OR NEW.words_json IS NOT OLD.words_json OR NEW.subject IS NOT OLD.subject OR NEW.body IS NOT OLD.body)`, 'this was approved with other words')}
    ${refuse('never', `NEW.state<>OLD.state AND (NEW.state='approved' OR (NEW.state='sent' AND NEW.how IS NOT 'email')) AND EXISTS (SELECT 1 FROM customers WHERE id=NEW.customer_id AND never_at IS NOT NULL)`, 'this customer is on the never contact list')}`); // an email that left before they said no is still written down
  refuseBlocked(db, 'samples');
} }, { n: 2, name: 'who wrote it', up(db) {
  // agent, agent_run: who wrote the words that stand there now. Empty in older rows: nobody knows. version: one higher each time Claude or a person wrote, or a person put the earlier words back
  // touched_at: when a person first changed, approved or commented on what an agent wrote. back_why: what the checker found wrong, until it is written again. written_json: see written.mjs
  addColumns(db, 'samples', [['agent', 'TEXT'], ['agent_run', 'INTEGER'], ['touched_at', 'INTEGER'], ['back_why', 'TEXT'], ['version', 'INTEGER NOT NULL DEFAULT 0'], ['written_json', 'TEXT']]);
} }];

// An old copy doesn't know what was sent by hand since, so a person looks again. The base does the same for the emails
export const restored = (db) => Number(db.prepare(`UPDATE samples SET state='draft', approved_by=NULL, approved_at=NULL, approved_for=NULL, how=NULL WHERE state='approved' AND email_id IS NULL`).run().changes);

// ---------- settings ----------
const KEY = 'maker', LONGEST = 60;
export function settings(b) {
  const s = b.getSetting(KEY, {}), words = (id, k) => Object.fromEntries(LANGUAGES.map(l => [l, s.words?.[id]?.[k]?.[l] || EMAIL[l][k]]));
  return { days: s.days ?? DAYS, words: (id) => ({ subject: words(id, 'subject'), body: words(id, 'body') }) };
}
export function showSettings(b) { const { days, words } = settings(b); return { days, brands: b.brands.all().map(x => ({ id: x.id, name: x.name, ...words(x.id) })) }; }
export function saveSettings(b, d, user) {
  if (!Number.isInteger(d.days) || d.days < 1 || d.days > LONGEST) return { error: `The number of days is from 1 to ${LONGEST}.` };
  const words = {}, MISSING = { error: 'Something is missing. Load this page again.' }; if (!Array.isArray(d.brands)) return MISSING;
  for (const x of b.brands.all()) {
    const given = d.brands.find(y => y?.id === x.id); if (!given) return MISSING;
    for (const [k, name, max] of [['subject', 'a subject', SUBJECT], ['body', 'an email', BODY]]) for (const l of LANGUAGES) {
      const v = typeof given[k]?.[l] === 'string' ? given[k][l].replace(/\r\n?/g, '\n').trim() : ''; if (!v) return { error: `Write ${name} in every language.` }; if (v.length > max) return { error: `One of these is too long. Use at most ${max} letters.` };
      ((words[x.id] ??= {})[k] ??= {})[l] = k === 'subject' ? v.replace(/\s+/g, ' ') : v;
    }
  }
  b.setSetting(KEY, { ...b.getSetting(KEY, {}), days: d.days, words }); b.log({ userId: user.id, action: 'maker settings saved' }); return { ok: true, said: 'Saved' };
}
