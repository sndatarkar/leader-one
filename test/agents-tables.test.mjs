// Base change 9: what the database itself refuses, whoever writes the line, and what goes when someone is deleted.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb, pending, runChanges } from '../base/changes.mjs';
import { block, forget } from '../base/prospects.mjs';
import { allTools } from '../base/tools.mjs';
import { backupNow } from '../outreach/backup.mjs';
import { initOutreach } from '../outreach/db.mjs';
import { restoreBackup } from '../outreach/restore.mjs';
import { makeOffice, RAJ } from './helpers/base.mjs';

const { all: TOOLS } = await allTools(), NOW = Date.parse('2027-01-04T06:30:00Z'), DAY = 86400_000;
const rows = (db, sql, ...a) => db.prepare(sql).all(...a).map(r => ({ ...r }));
// one line in each table, with what it must have. Users: 1 is the owner, 2 a team member
const LINES = {
  agent_comments: { tool: 'mailer', ref: 'm1', text: 'Shorter', user_id: 2, at: 1 },
  agent_decisions: { tool: 'mailer', draft: 'm1', kind: 'followup', brand_id: 1, agent: 'mailer', result: 'approved', share: 0, seconds: 9, decided_at: 1, decided_by: 2 },
  agent_checks: { tool: 'mailer', draft: 'm1', print: 'p', holds: 1, run_id: 1, at: 1 },
  agent_proposals: { kind: 'freedom', tool: 'mailer', brand_id: 1, topic: 't', content_json: '{}', proof_json: '{}', made_at: 1 },
  agent_grants: { tool: 'mailer', agent: 'mailer', kind: 'followup', brand_id: 1, given_by: 1, from_at: 1 },
  agent_tests: { id: 1, tool: 'mailer', agent: 'mailer', kind: 'first', brand_id: 1, question: 'q', first_json: '{}', second_json: '{}', size: 100, approved_by: 1, started_at: 1 },
  agent_test_sides: { test_id: 1, side: 'first', at: 1 },
  agent_rehearsals: { round: 'r', tool: 'mailer', agent: 'mailer', old: 'a', new: 'b', new_first: 1, at: 1 },
  agent_rules: { rule: 1, version: 1, tool: 'mailer', agent: 'mailer', text: 'Be short', why: 'w', proof_json: '{}', at: 1 },
  agent_plans: { brand_id: 1, plan_json: '{}', from_at: 1, to_at: 2, put_by: 1, put_at: 1 },
  agent_questions: { tool: 'quoter', ref: 'quote:1', question: 'How many?', run_id: 1, at: 1 },
  agent_notes: { brand_id: 1, text: 'Be kind', at: 1, user_id: 1 },
}, WHO = ['agent_comments', 'agent_decisions', 'agent_checks', 'agent_proposals', 'agent_test_sides', 'agent_rehearsals', 'agent_questions'];
const put = (db, t, more = {}, how = 'INSERT') => { const r = { ...LINES[t], ...more }, k = Object.keys(r); return Number(db.prepare(`${how} INTO ${t} (${k.map(x => `"${x}"`)}) VALUES (${k.map(() => '?')})`).run(...Object.values(r)).lastInsertRowid); };
const world = () => { const w = makeOffice(); return { ...w, put: (t, more, how) => put(w.db, t, more, how), no: (re, sql) => assert.throws(() => (typeof sql === 'function' ? sql() : w.db.exec(sql)), re) }; };
const changeUser = (db, id, active) => db.prepare('UPDATE users SET active=? WHERE id=?').run(active, id);

test('one open comment on a draft, and only from a person', () => {
  const { db, put, no } = world(), id = put('agent_comments'); no(/UNIQUE/, () => put('agent_comments')); put('agent_comments', { tool: 'caller' });
  db.exec(`UPDATE agent_comments SET done_at=2, done_how='closed' WHERE id=${id}`); put('agent_comments'); no(/UNIQUE/, `UPDATE agent_comments SET done_at=NULL, done_how=NULL WHERE id=${id}`);
  no(/only a person/, () => put('agent_comments', { ref: 'm2', user_id: 99 })); changeUser(db, 2, 0); no(/only a person/, () => put('agent_comments', { ref: 'm2' })); no(/only a person/, () => put('agent_comments', { ref: 'm3', user_id: null }));
});
test('a draft is decided once, by a person, and a "replace" is no way around', () => {
  const { db, put, no } = world(); put('agent_decisions'); no(/already/, () => put('agent_decisions')); no(/already/, () => put('agent_decisions', { result: 'skipped' }, 'INSERT OR REPLACE'));
  no(/decided already/, `UPDATE agent_decisions SET result='skipped'`); no(/decided already/, 'UPDATE agent_decisions SET share=0.5'); no(/stays with/, `UPDATE agent_decisions SET result=NULL, decided_at=NULL, decided_by=NULL, agent='other'`);
  no(/only a person/, () => put('agent_decisions', { draft: 'm2', decided_by: 99 })); no(/CHECK|only a person/, () => put('agent_decisions', { draft: 'm2', decided_by: null })); assert.equal(rows(db, 'SELECT * FROM agent_decisions').length, 1);
});
test('a check is never changed, and says why when it fails', () => {
  const { put, no } = world(); put('agent_checks'); no(/never changed/, 'UPDATE agent_checks SET holds=0'); no(/never changed/, `UPDATE agent_checks SET print='other'`); no(/already/, () => put('agent_checks', { holds: 0, wrong_json: '[1]' }, 'INSERT OR REPLACE'));
  put('agent_checks', { print: 'other', holds: 0, wrong_json: '[1]' }); no(/says why/, () => put('agent_checks', { print: 'x', holds: 0 })); no(/says why/, () => put('agent_checks', { print: 'x', wrong_json: '[1]' }));
});
test('the words of a rule stay, and only the owner switches one version on', () => {
  const { db, put, no } = world(), id = put('agent_rules'); for (const c of ['text', 'why', 'proof_json', 'agent']) no(/never rewritten/, `UPDATE agent_rules SET ${c}='other'`); no(/never rewritten/, 'UPDATE agent_rules SET version=9'); no(/never deleted/, 'DELETE FROM agent_rules');
  no(/only the owner/, 'UPDATE agent_rules SET "on"=1'); no(/only the owner/, 'UPDATE agent_rules SET "on"=1, switched_by=2'); no(/only the owner/, () => put('agent_rules', { version: 2, on: 1 })); db.exec(`UPDATE agent_rules SET "on"=1, switched_by=1 WHERE id=${id}`);
  no(/UNIQUE/, () => put('agent_rules', { version: 2, on: 1, switched_by: 1 })); no(/already/, () => put('agent_rules', { text: 'x' }, 'INSERT OR REPLACE')); db.exec('UPDATE agent_rules SET "on"=0'); put('agent_rules', { version: 2, on: 1, switched_by: 1 });
});
test('a proposal is answered once, by the owner, and its words stay', () => {
  const { db, put, no } = world(), id = put('agent_proposals'); no(/UNIQUE/, () => put('agent_proposals')); no(/never rewritten/, `UPDATE agent_proposals SET content_json='{"a":1}'`);
  for (const by of ['NULL', '2', '99']) no(/only the owner/, `UPDATE agent_proposals SET state='yes', answered_at=2, answered_by=${by}`); db.exec(`UPDATE agent_proposals SET state='no', answered_at=2, answered_by=1`);
  for (const s of ['yes', 'open', 'closed']) no(/answered already/, `UPDATE agent_proposals SET state='${s}', answered_at=${s === 'open' ? 'NULL' : 3}, answered_by=1`); no(/already/, () => put('agent_proposals', { id }, 'INSERT OR REPLACE'));
  no(/without an answer/, () => put('agent_proposals', { topic: 'b', state: 'yes', answered_at: 1, answered_by: 1 })); no(/of this kind/, () => put('agent_proposals', { topic: 'b', kind: 'send' })); no(/needs a customer/, () => put('agent_proposals', { topic: 'b', kind: 'step' })); put('agent_proposals');
});
test('a permission comes from an active owner, one of a kind, and never comes back', () => {
  const { db, put, no } = world(); no(/NOT NULL|only the owner/, () => put('agent_grants', { given_by: null })); for (const by of [2, 99]) no(/only the owner/, () => put('agent_grants', { given_by: by })); changeUser(db, 1, 0); no(/only the owner/, () => put('agent_grants')); changeUser(db, 1, 1);
  const id = put('agent_grants'); no(/UNIQUE/, () => put('agent_grants')); put('agent_grants', { kind: 'first' }); put('agent_grants', { brand_id: 2 }); no(/needs a person/, () => put('agent_grants', { kind: 'answer' })); no(/needs a person/, () => put('agent_grants', { tool: 'prospector', agent: 'prospector' }));
  no(/never changed/, `UPDATE agent_grants SET kind='first' WHERE id=${id}`); no(/never changed/, `UPDATE agent_grants SET from_at=0 WHERE id=${id}`); no(/CHECK/, `UPDATE agent_grants SET ended_at=5 WHERE id=${id}`);
  db.exec(`UPDATE agent_grants SET ended_at=5, why='x' WHERE id=${id}`); no(/has ended/, `UPDATE agent_grants SET ended_at=NULL, why=NULL WHERE id=${id}`); no(/already/, () => put('agent_grants', { id }, 'INSERT OR REPLACE')); put('agent_grants');
});
test('a fair test: one for each agent, nothing changes while it runs, and everyone stays on one side', () => {
  const { db, put, no, lead } = world(), a = lead(), c = lead(); no(/only the owner/, () => put('agent_tests', { approved_by: 2 })); put('agent_tests'); no(/UNIQUE/, () => put('agent_tests', { id: 2 })); no(/not changed/, 'UPDATE agent_tests SET size=5'); no(/not changed/, `UPDATE agent_tests SET first_json='x'`);
  put('agent_test_sides', { lead_key: a }); no(/already/, () => put('agent_test_sides', { lead_key: a, side: 'second' })); no(/already/, () => put('agent_test_sides', { lead_key: a, side: 'second' }, 'INSERT OR REPLACE')); no(/stays on the side/, `UPDATE agent_test_sides SET side='second'`); no(/CHECK/, () => put('agent_test_sides'));
  db.exec(`UPDATE agent_tests SET ended_at=5, result='none'`); no(/is over/, () => put('agent_test_sides', { lead_key: c })); no(/is over/, 'UPDATE agent_tests SET ended_at=NULL, result=NULL'); put('agent_tests', { id: 2 });
});
test('a pair is picked once, and not before both are there', () => {
  const { db, put, no, lead } = world(), key = lead(); put('agent_rehearsals', { lead_key: key, new: null }); no(/CHECK/, `UPDATE agent_rehearsals SET picked='new', picked_by=1, picked_at=2`); db.exec(`UPDATE agent_rehearsals SET new='b'`);
  no(/not changed/, `UPDATE agent_rehearsals SET new='c'`); no(/not changed/, 'UPDATE agent_rehearsals SET new_first=0'); db.exec(`UPDATE agent_rehearsals SET picked='new', picked_by=1, picked_at=2`); no(/picked already/, `UPDATE agent_rehearsals SET picked='old'`); no(/already/, () => put('agent_rehearsals', { lead_key: key }));
});
test('one plan in force for a brand, put there by the owner', () => {
  const { db, put, no } = world(); no(/only the owner/, () => put('agent_plans', { put_by: 2 })); const id = put('agent_plans'); no(/UNIQUE/, () => put('agent_plans')); put('agent_plans', { brand_id: 2 }); no(/never rewritten/, `UPDATE agent_plans SET plan_json='[]'`);
  db.exec(`UPDATE agent_plans SET ended_at=5, ended_why='x' WHERE id=${id}`); put('agent_plans'); no(/UNIQUE/, `UPDATE agent_plans SET ended_at=NULL, ended_why=NULL WHERE id=${id}`);
});
test('one open question about a thing, answered once by a person', () => {
  const { db, put, no } = world(); put('agent_questions'); no(/UNIQUE/, () => put('agent_questions')); no(/only a person/, `UPDATE agent_questions SET answer='3', answered_at=2, answered_by=99`); no(/once/, `UPDATE agent_questions SET question='x'`);
  db.exec(`UPDATE agent_questions SET answer='3', answered_at=2, answered_by=2`); no(/once/, `UPDATE agent_questions SET answer='4'`); changeUser(db, 2, 0); db.exec(`UPDATE agent_questions SET closed_at=3, closed_why='done'`);
});
test('the notebook holds 2,000 letters a page, and only the owner writes', () => {
  const { put, no } = world(); put('agent_notes', { text: 'अ'.repeat(2000) }); no(/CHECK/, () => put('agent_notes', { agent: 'mailer', text: 'a'.repeat(2001) })); no(/CHECK/, () => put('agent_notes', { agent: 'mailer', text: `a\0${'a'.repeat(3000)}` }));
  no(/only the owner/, () => put('agent_notes', { agent: 'mailer', user_id: 2 })); no(/only the owner/, `UPDATE agent_notes SET text='x', user_id=2`); no(/UNIQUE/, () => put('agent_notes'));
});

// A line about this customer or find in each of the seven tables
const everywhere = (w, who, more = {}) => { if (!w.count('agent_tests')) w.put('agent_tests'); for (const t of WHO) w.put(t, { ...who, ...(t === 'agent_test_sides' ? {} : more) }); }, left = (w) => WHO.map(t => w.count(t));
const NONE = WHO.map(() => 0), ONE = WHO.map(() => 1);
test('a customer or a find that is deleted takes its lines along', () => {
  const a = world(), id = a.add(); everywhere(a, { customer_id: id.id }); assert.deepEqual(left(a), ONE); a.db.exec(`DELETE FROM customers WHERE id=${id.id}`); assert.deepEqual(left(a), NONE); assert.equal(a.count('agent_tests'), 1);
  const b = world(), key = b.lead(); everywhere(b, { lead_key: key }); b.db.prepare('DELETE FROM gmaps_leads WHERE key=?').run(key); assert.deepEqual(left(b), NONE);
});
for (const [name, gone] of [['deleted', forget], ['blocked', block]]) test(`a person of Prospector who is ${name} takes their lines along`, () => {
  const w = world(), p = w.prospect('coach.example'); w.b.customers.fill(); const id = w.of('prospector', p); assert.ok(id); w.put('agent_tests');
  const mine = WHO.filter(t => t !== 'agent_test_sides'); for (const t of mine) { w.no(/Prospector made/, () => w.put(t, { tool: 'prospector' })); w.put(t, { tool: 'prospector', customer_id: id }); } w.put('agent_test_sides', { customer_id: id });
  assert.deepEqual(left(w), ONE); gone(w.O, p, w.owner); assert.deepEqual(left(w), NONE);
});
test("what is Prospector's can't stand with a customer who outlives it", () => { const w = world(), { id } = w.add(); w.no(/Prospector made/, () => w.put('agent_comments', { tool: 'prospector', customer_id: id })); w.put('agent_comments', { customer_id: id }); w.no(/Prospector made/, `UPDATE agent_comments SET tool='prospector'`); });
test('nothing new leads to someone who may never be contacted. Decisions and checks may still name them', () => {
  const w = world(), { id } = w.add(); w.put('agent_tests'); w.b.dnc.block(id, 'Asked us to stop', w.owner); for (const t of WHO) { const go = () => w.put(t, { customer_id: id }); if (['agent_decisions', 'agent_checks'].includes(t)) go(); else w.no(/never contact/, go); }
});

const without9 = TOOLS.map(t => (t.id === 'base' ? { ...t, changes: t.changes.filter(c => c.n < 9) } : t));
test('a database with agents at work gets the new tables and keeps what was in it', () => {
  const db = openDb(':memory:'); db.exec(fs.readFileSync(new URL('./fixtures/databases/2026-12-29-before-numbers.sql', import.meta.url), 'utf8')); db.exec(`INSERT INTO gmaps_leads (key,name,phone) VALUES ('a','Sample Clinic','90000 10001')`); runChanges(db, without9);
  db.exec(`INSERT INTO customers (name,tool,added_at) VALUES ('Sample Shop','caller',1); INSERT INTO agents (tool,on_at,runs_a_day,rules) VALUES ('caller',5,25,'Be short'); INSERT INTO agent_runs (id,lane,tool,kind,started_at) VALUES (1,'work','caller','call',1); INSERT INTO agent_work (run_id,tool,ref,at) VALUES (1,'caller','call:1',1)`);
  const look = () => ['customers', 'agent_runs', 'agent_work', 'gmaps_leads'].map(t => rows(db, `SELECT * FROM ${t}`)), before = look(), agent = rows(db, 'SELECT * FROM agents')[0];
  assert.deepEqual(pending(db, TOOLS).map(c => [c.tool, c.n]), [['base', 9]]); runChanges(db, TOOLS); assert.deepEqual(pending(db, TOOLS), []); assert.deepEqual(look(), before); assert.deepEqual(rows(db, 'SELECT * FROM agents'), [{ ...agent, drafts_a_day: 20, hours_json: null }]);
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok'); assert.deepEqual(rows(db, 'PRAGMA foreign_key_check'), []);
  db.exec(`INSERT INTO agent_checks (tool,draft,print,holds,run_id,lead_key,at) VALUES ('mailer','m1','p',1,1,'a',1)`); db.exec(`DELETE FROM gmaps_leads WHERE key='a'`); assert.equal(rows(db, 'SELECT * FROM agent_checks').length, 0);
});
test('a restored backup allows nothing, asks nothing and has no plan, and keeps what was decided', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agents-tables-')), file = path.join(dir, 'leads.db'), open = []; t.after(() => { for (const d of open) if (d.isOpen) d.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });
  const at = () => { const d = openDb(file); open.push(d); return d; }, db = at(); runChanges(db, TOOLS); initOutreach(db); db.exec(`INSERT INTO users (id,username,name,pass_hash,role) VALUES (1,'owner','Sample Owner','x','owner'),(2,'gita','Sample Two','x','gtm_engineer')`);
  for (const x of Object.keys(LINES)) if (!['agent_test_sides', 'agent_rehearsals'].includes(x)) put(db, x); put(db, 'agent_grants', { kind: 'first', ended_at: 3, why: 'Too many changes' }); put(db, 'agent_proposals', { topic: 'b' }); db.exec(`UPDATE agent_proposals SET state='no', answered_by=1, answered_at=4 WHERE topic='b'`);
  const backup = backupNow(db, path.join(dir, 'backups'), NOW - DAY); db.close(); const r = restoreBackup({ tools: TOOLS, file, backup, now: NOW }); assert.equal(r.error, undefined); const d = at(), all = (sql) => rows(d, sql);
  assert.deepEqual(all('SELECT kind, ended_at FROM agent_grants ORDER BY id'), [{ kind: 'followup', ended_at: NOW }, { kind: 'first', ended_at: 3 }]); assert.deepEqual(all('SELECT result, ended_at FROM agent_tests'), [{ result: 'stopped', ended_at: NOW }]); assert.equal(all('SELECT * FROM agent_plans WHERE ended_at IS NULL').length, 0);
  assert.deepEqual(all('SELECT state, answered_by FROM agent_proposals ORDER BY id'), [{ state: 'closed', answered_by: null }, { state: 'no', answered_by: 1 }]); assert.deepEqual(all('SELECT done_how FROM agent_comments'), [{ done_how: 'restored' }]); assert.equal(all('SELECT * FROM agent_questions WHERE closed_at IS NULL').length, 0);
  assert.equal(all('SELECT * FROM agent_decisions').length, 1); assert.equal(all('SELECT * FROM agent_notes').length, 1); assert.match(all('SELECT why FROM agent_grants WHERE id=1')[0].why, /backup from 3 January was restored/);
});
