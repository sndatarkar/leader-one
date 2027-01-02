// Shared set-up for the outreach tests: a throwaway in-memory database and a clock you can move.
import { openDb, runChanges } from '../../base/changes.mjs';
import { allTools } from '../../base/tools.mjs';
import { initGmaps } from '../../gmaps/db.mjs';
import { initOutreach } from '../../outreach/db.mjs';

const { all: TOOLS } = await allTools();

// a database with every table, and one from before the changes had numbers, whose old tools are changed again
export const makeDb = (file = ':memory:') => { const db = openDb(file); runChanges(db, TOOLS); return db; };
// (what came after Mailer's first change wasn't there then either)
export const upgrade = (db) => { db.exec(`DROP TRIGGER IF EXISTS messages_one_first; DROP TABLE manager_goals; DROP TABLE agent_test_sides; DROP TABLE agent_tests; DROP TABLE agent_comments; DROP TABLE agent_decisions; DROP TABLE agent_checks; DROP TABLE agent_rules; DROP TABLE agent_proposals; DROP TABLE agent_grants; DROP TABLE agent_rehearsals; DROP TABLE agent_plans; DROP TABLE agent_questions; DROP TABLE agent_notes; DROP TABLE agent_work; DROP TABLE agent_runs; DROP TABLE agents; DROP TABLE emails_out; DROP TABLE mailer_drafts; DROP TABLE samples; DROP TABLE reports; DROP TABLE report_clients; DROP TABLE quote_lines; DROP TABLE quote_mails; DROP TABLE quotes; DROP TABLE reminder_messages; DROP TABLE reminder_faults; DROP TABLE listener_quiet; DROP TABLE listener_looks; DROP TABLE listener_replies; DROP TABLE listener_questions; DROP TABLE listener_problems; DROP TABLE listener_places; DELETE FROM changes_done WHERE tool<>'base' OR n>=5`); return runChanges(db, TOOLS); };

export function makeWorld({ now = Date.parse('2026-12-23T06:00:00Z') } = {}) {
  const clock = { t: now, now: () => clock.t, add: (ms) => { clock.t += ms; } };
  const db = makeDb();
  const q = initGmaps(db);
  const O = initOutreach(db, clock.now);
  return { db, q, O, clock };
}

let n = 0;
export function seedLead({ db }, overrides = {}) {
  const lead = { key: 'lead' + (++n), name: 'Sample Clinic', email: `hello${n}@clinic.in`, outreach_status: 'new', ...overrides };
  const cols = Object.keys(lead);
  db.prepare(`INSERT INTO gmaps_leads (${cols}) VALUES (${cols.map(() => '?')})`).run(...Object.values(lead));
  return lead.key;
}
