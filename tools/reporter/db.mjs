// Reporter's two tables, what the database itself refuses, its settings, and what happens when an old backup is put back.
import { addColumns, refuseBlocked } from '../../base/changes.mjs';
import { HOUR } from './rules.mjs';

const refuse = (name, when, why, event = 'UPDATE') => `CREATE TRIGGER reports_${name} BEFORE ${event} ON reports WHEN ${when} BEGIN SELECT RAISE(ABORT, '${why}'); END;`;
export const changes = [{ n: 1, name: 'reports', up(db) {
  // started_at: no report for a day before it. since: the first day in the page
  // numbers_json: empty until someone or the app looked. made_from: a fingerprint of the page in the PDF. approved_for: the page a person said yes to. claude_json: Claude's words, only offered
  db.exec(`CREATE TABLE reports (id INTEGER PRIMARY KEY AUTOINCREMENT, action_id INTEGER NOT NULL, customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE, brand_id INTEGER NOT NULL, month TEXT NOT NULL,
      did TEXT NOT NULL DEFAULT '', next TEXT NOT NULL DEFAULT '', extra_json TEXT NOT NULL DEFAULT '[]', numbers_json TEXT, subject TEXT, body TEXT, claude_json TEXT, made_from TEXT, file TEXT,
      state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','approved','sent','skipped')), approved_by INTEGER, approved_at INTEGER, approved_for TEXT, email_id INTEGER, sent_at INTEGER, how TEXT CHECK (how IN ('email','by hand')), user_id INTEGER, created_at INTEGER NOT NULL);
    CREATE TABLE report_clients (customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE, brand_id INTEGER NOT NULL, since INTEGER NOT NULL, started_at INTEGER NOT NULL, stopped_at INTEGER, looked_at INTEGER, PRIMARY KEY (customer_id, brand_id));
    CREATE UNIQUE INDEX one_report_for_a_month ON reports(customer_id, brand_id, month) WHERE state<>'skipped';
    CREATE UNIQUE INDEX one_report_for_a_step ON reports(action_id);
    CREATE INDEX idx_reports_state ON reports(state);
    ${refuse('new', `NEW.state<>'draft'`, 'a report starts as a draft', 'INSERT')}
    ${refuse('yes', `NEW.state IN ('approved','sent') AND (NEW.approved_by IS NULL OR NEW.approved_at IS NULL OR NEW.made_from IS NULL OR NEW.approved_for IS NOT NEW.made_from)`, 'nobody approved this page')}
    ${refuse('sent', `NEW.state='sent' AND OLD.state NOT IN ('approved','sent')`, 'nobody approved this report')}
    ${refuse('stays', `NEW.state IN ('approved','sent') AND OLD.state=NEW.state AND (NEW.did IS NOT OLD.did OR NEW.next IS NOT OLD.next OR NEW.extra_json IS NOT OLD.extra_json OR NEW.numbers_json IS NOT OLD.numbers_json OR NEW.made_from IS NOT OLD.made_from)`, 'this was approved with other words')}
    ${refuse('never', `NEW.state<>OLD.state AND (NEW.state='approved' OR (NEW.state='sent' AND NEW.how IS NOT 'email')) AND EXISTS (SELECT 1 FROM customers WHERE id=NEW.customer_id AND never_at IS NOT NULL)`, 'this customer is on the never contact list')}`); // an email that left before they said no is still written down
  refuseBlocked(db, 'reports');
} }, { n: 2, name: 'who wrote it', up(db) {
  // agent, agent_run: who wrote the words in claude_json. Empty in older rows: nobody knows. version: one higher each time Claude wrote, or a person put the earlier words back
  // touched_at: when a person first used the words of an agent, or asked for others. back_why: what the checker found wrong, until it is written again. written_json: see written.mjs
  addColumns(db, 'reports', [['agent', 'TEXT'], ['agent_run', 'INTEGER'], ['touched_at', 'INTEGER'], ['back_why', 'TEXT'], ['version', 'INTEGER NOT NULL DEFAULT 0'], ['written_json', 'TEXT']]);
} }];

// An old copy doesn't know what was sent by hand since, so a person looks again. The base does the same for the emails
export const restored = (db) => Number(db.prepare(`UPDATE reports SET state='draft', approved_by=NULL, approved_at=NULL, approved_for=NULL, made_from=NULL, file=NULL, how=NULL WHERE state='approved' AND email_id IS NULL`).run().changes);

// ---------- settings ----------
const KEY = 'reporter';
export const settings = (b) => ({ hour: HOUR, teamWrites: true, weekSeen: null, ...b.getSetting(KEY, {}) });
export const keep = (b, what) => b.setSetting(KEY, { ...b.getSetting(KEY, {}), ...what });
export function saveSettings(b, { hour, teamWrites }, user) {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return { error: 'Choose an hour of the day.' }; if (typeof teamWrites !== 'boolean') return { error: 'Say whether team members may write.' };
  keep(b, { hour, teamWrites }); b.log({ userId: user.id, action: 'reporter settings saved' }); return { ok: true, said: 'Saved' };
}
