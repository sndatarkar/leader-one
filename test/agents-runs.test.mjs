// The runs of the agents and what they hold: one run in a lane, one claim on a thing, and nothing is saved late.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { claim, counts, end, forget, isRunning, leftToday, refsOf, refused, saved, stopLost, takenRefs, OFFLINE } from '../base/agents/runs.mjs';
import { openDb, pending, runChanges } from '../base/changes.mjs';
import { together } from '../base/together.mjs';
import { allTools } from '../base/tools.mjs';
import { backupNow } from '../outreach/backup.mjs';
import { initOutreach } from '../outreach/db.mjs';
import { restoreBackup } from '../outreach/restore.mjs';
import { makeOffice } from './helpers/base.mjs';

const { all: TOOLS } = await allTools(), MINUTE = 60_000, DAY = 86400_000, NOON = Date.parse('2027-01-04T06:30:00Z'); // a Monday, 12:00 in India
const rows = (db, sql, ...a) => db.prepare(sql).all(...a).map(r => ({ ...r }));
function office() {
  const w = makeOffice(); w.clock.t = NOON;
  const take = (refs = ['call:1'], more = {}) => claim(w.b, { tool: 'caller', kind: 'call', why: 'Sample reason', refs, ...more });
  const run = (id) => ({ ...w.db.prepare('SELECT * FROM agent_runs WHERE id=?').get(id) }), work = (id) => rows(w.db, 'SELECT ref, state, note FROM agent_work WHERE run_id=? ORDER BY ref', id);
  // one whole run that ends like this
  const ended = (state, more) => { const r = take(['call:9'], more); w.clock.t += MINUTE; assert.equal(end(w.b, r.id, { state }), true); return r.id; };
  return { ...w, take, run, work, ended };
}
// a folder for files. What was opened in it is closed first, because Windows keeps an open file
function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agents-runs-')), opened = []; t.after(() => { for (const db of opened) if (db.isOpen) db.close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });
  return { dir, file: path.join(dir, 'leads.db'), open: () => { const db = openDb(path.join(dir, 'leads.db')); opened.push(db); return db; } };
}
const nothingKept = (db) => assert.deepEqual([rows(db, 'SELECT * FROM agent_runs'), rows(db, 'SELECT * FROM agent_work')], [[], []]);

test('one run in a lane, and one claim on a thing, also in SQL', () => {
  const { b, db, take, run } = office(), r = take(['call:1', 'call:2']);
  assert.deepEqual(r.refs, ['call:1', 'call:2']); assert.equal(isRunning(b, r.id), true); assert.equal(run(r.id).started_at, NOON); assert.equal(run(r.id).why, 'Sample reason');
  assert.equal(take(['call:3']), null);
  assert.throws(() => db.prepare(`INSERT INTO agent_runs (lane,tool,kind,started_at) VALUES ('work','mailer','x',1)`).run(), /UNIQUE/);
  db.exec(`INSERT INTO agent_runs (id,lane,tool,kind,started_at) VALUES (99,'other','caller','x',1)`);
  assert.throws(() => db.prepare(`INSERT INTO agent_work (run_id,tool,ref,at) VALUES (99,'caller','call:1',1)`).run(), /UNIQUE/);
  assert.throws(() => db.prepare(`INSERT INTO agent_work (run_id,tool,ref,at) VALUES (98,'caller','call:7',1)`).run(), /FOREIGN KEY/);
  assert.deepEqual([refsOf(b, r.id), takenRefs(b, 'caller'), takenRefs(b, 'mailer')], [new Set(['call:1', 'call:2']), new Set(['call:1', 'call:2']), new Set()]);
});
test('a claim skips what another lane holds and keeps the order, and with nothing left no run stays behind', () => {
  const { db, take } = office(); take(['call:2']);
  assert.equal(take(['call:2'], { lane: 'other' }), null); assert.equal(take([], { lane: 'other' }), null);
  assert.equal(rows(db, 'SELECT * FROM agent_runs').length, 1); assert.equal(rows(db, 'SELECT * FROM agent_work').length, 1);
  assert.deepEqual(take(['call:3', 'call:2', 'call:1', 'call:3'], { lane: 'other' }).refs, ['call:3', 'call:1']);
  assert.deepEqual(take(['call:2'], { lane: 'third', tool: 'mailer' }).refs, ['call:2'], 'the same words of another tool are another thing');
});
test('inside other work a refused claim leaves nothing, and that work goes on', () => {
  const { b, db, take } = office(); take(['call:1']);
  b.together(() => { b.setSetting('sample', 1); assert.equal(take(['call:1'], { lane: 'other' }), null); assert.equal(take(['call:2']), null); });
  assert.equal(b.getSetting('sample'), 1); assert.equal(rows(db, 'SELECT * FROM agent_runs').length, 1); assert.equal(rows(db, 'SELECT * FROM agent_work').length, 1);
});
test('a fault that is not "already taken" is thrown, and nothing stays', () => {
  const { db, take } = office();
  assert.throws(() => take(['call:1', null]), /NOT NULL/); assert.throws(() => take(['call:1'], { kind: null }), /NOT NULL/); nothingKept(db);
});
test('two programs on one file: the second gets nothing until the first is done, and sees what it holds', (t) => {
  const f = folder(t), open = () => { const db = f.open(), b = { db, now: () => NOON }; b.together = (work) => together(b, work); return b; };
  const app = open(), other = open(); runChanges(app.db, TOOLS); const ask = { tool: 'caller', kind: 'call', why: 'x', refs: ['call:1'] };
  const r = claim(app, ask); assert.equal(claim(other, ask), null); assert.equal(isRunning(other, r.id), true); assert.equal(saved(other, r.id, 'call:1'), true); assert.equal(saved(app, r.id, 'call:1'), false);
  end(app, r.id, { state: 'done' }); assert.equal(isRunning(other, r.id), false); assert.ok(claim(other, ask));
});

test('what was not saved is left with the last reason, and twice in a day is enough', () => {
  const { b, clock, take, run, work } = office(), r = take(['call:1', 'call:2']);
  refused(b, r.id, 'call:2', 'Too long'); refused(b, r.id, 'call:2', 'Still too long'); assert.deepEqual(work(r.id)[1], { ref: 'call:2', state: 'taken', note: 'Still too long' });
  assert.equal(saved(b, r.id, 'call:1'), true); assert.equal(saved(b, r.id, 'call:1'), false, 'once'); assert.equal(saved(b, r.id, 'call:8'), false, 'not its own'); refused(b, r.id, 'call:1', 'Too late');
  clock.t += MINUTE; assert.equal(end(b, r.id, { state: 'done', said: 'One is ready', turns: 4, tokens: 900 }), true);
  assert.deepEqual(work(r.id), [{ ref: 'call:1', state: 'saved', note: null }, { ref: 'call:2', state: 'left', note: 'Still too long' }]);
  const { state, ended_at, said, turns, tokens, error } = run(r.id); assert.deepEqual({ state, ended_at, said, turns, tokens, error }, { state: 'done', ended_at: NOON + MINUTE, said: 'One is ready', turns: 4, tokens: 900, error: null });
  assert.deepEqual(leftToday(b, 'caller'), new Set()); assert.deepEqual(takenRefs(b, 'caller'), new Set()); assert.deepEqual(refsOf(b, r.id), new Set(['call:1', 'call:2']));
  end(b, take(['call:2']).id, { state: 'failed', error: 'Sample fault' }); assert.deepEqual(leftToday(b, 'caller'), new Set(['call:2'])); assert.deepEqual(leftToday(b, 'mailer'), new Set());
  clock.t = Date.parse('2027-01-04T18:29:59Z'); assert.equal(leftToday(b, 'caller').size, 1); clock.t += 1000; assert.equal(leftToday(b, 'caller').size, 0, 'midnight in India');
});
test('what was saved twice on one day waits until tomorrow too, in two runs', () => {
  const { b, clock, take } = office(), go = () => { const r = take(); saved(b, r.id, 'call:1'); end(b, r.id, { state: 'done' }); };
  go(); assert.equal(leftToday(b, 'caller').size, 0); go(); assert.deepEqual(leftToday(b, 'caller'), new Set(['call:1'])); clock.t += DAY; assert.equal(leftToday(b, 'caller').size, 0);
  go(); end(b, take().id, { state: 'done' }); assert.equal(leftToday(b, 'caller').size, 0, 'once saved and once left is neither twice');
});
test('a lost run is stopped and its work is free', () => {
  const { b, clock, take, run, work } = office(), r = take(); refused(b, r.id, 'call:1', 'Too long');
  clock.t += 15 * MINUTE; stopLost(b); assert.equal(isRunning(b, r.id), true, 'it still has its last moment');
  clock.t += MINUTE; stopLost(b); assert.equal(run(r.id).state, 'stopped'); assert.equal(run(r.id).ended_at, clock.t); assert.deepEqual(work(r.id), [{ ref: 'call:1', state: 'left', note: 'Too long' }]);
  const again = take(); assert.deepEqual(again.refs, ['call:1']); stopLost(b); assert.equal(isRunning(b, again.id), true);
  stopLost(b, { all: true }); assert.equal(run(again.id).state, 'stopped'); assert.deepEqual(leftToday(b, 'caller'), new Set(['call:1']), 'stopped twice counts as left twice');
});
test('a run older than 15 minutes saves nothing, also before anyone stopped it', () => {
  const { b, clock, take, work } = office(), r = take(); clock.t += 15 * MINUTE; assert.equal(isRunning(b, r.id), true); clock.t += 1; // the PC slept, and the connector woke up first
  assert.equal(isRunning(b, r.id), false); assert.deepEqual(takenRefs(b, 'caller'), new Set()); assert.equal(saved(b, r.id, 'call:1'), false); refused(b, r.id, 'call:1', 'Late'); assert.deepEqual(work(r.id), [{ ref: 'call:1', state: 'taken', note: null }]);
});
test('work that Claude never got to is given back, and does not count as left', () => {
  const { b, take, work } = office(); for (let i = 0; i < 3; i++) { const r = take(['call:1', 'call:2']); saved(b, r.id, 'call:2'); end(b, r.id, { state: 'stopped', back: true }); assert.deepEqual(work(r.id).map(x => x.state), ['back', 'saved']); }
  const left = () => leftToday(b, 'caller').has('call:1'); assert.equal(left(), false); end(b, take().id, { state: 'failed' }); assert.equal(left(), false); end(b, take().id, { state: 'failed' }); assert.equal(left(), true);
});
test('saved stays saved when the run is stopped', () => {
  const { b, take, work } = office(), r = take(['call:1', 'call:2']); saved(b, r.id, 'call:1'); stopLost(b, { all: true });
  assert.deepEqual(work(r.id).map(x => x.state), ['saved', 'left']);
});
test('after a stop nothing is saved or noted, and a late end changes nothing', () => {
  const { b, clock, take, run, work } = office(), r = take(); end(b, r.id, { state: 'stopped' }); const was = [run(r.id), work(r.id)]; clock.t += MINUTE;
  assert.equal(saved(b, r.id, 'call:1'), false); refused(b, r.id, 'call:1', 'Late'); assert.equal(end(b, r.id, { state: 'done', said: 'Late', turns: 9 }), false); stopLost(b, { all: true });
  assert.deepEqual([run(r.id), work(r.id)], was);
  const next = take(); assert.equal(end(b, r.id, { state: 'done' }), false); assert.equal(saved(b, r.id, 'call:1'), false); assert.deepEqual(takenRefs(b, 'caller'), new Set(['call:1']), 'the next run keeps its claim'); assert.equal(isRunning(b, next.id), true);
});

test('the day counts every run, and failures count since the last good one or Resume', () => {
  const { b, db, clock, ended, take } = office(), failed = () => counts(b, 'caller').failedInARow;
  assert.deepEqual(counts(b, 'caller'), { agent: 0, all: 0, failedInARow: 0 });
  ended('failed'); ended('done'); ended('failed'); ended('stopped'); ended('failed'); ended('failed', { tool: 'mailer' });
  assert.deepEqual(counts(b, 'caller'), { agent: 5, all: 6, failedInARow: 2 }); take(['call:5']); assert.deepEqual(counts(b, 'caller'), { agent: 6, all: 7, failedInARow: 2 }, 'one that is going counts too'); stopLost(b, { all: true });
  db.prepare(`INSERT INTO agents (tool,resumed_at) VALUES ('caller',?)`).run(clock.t); assert.equal(failed(), 0); ended('failed'); assert.equal(failed(), 1); assert.equal(counts(b, 'mailer').failedInARow, 1, "another agent's Resume");
  ended('done'); assert.equal(failed(), 0); ended('failed'); assert.equal(failed(), 1);
  clock.t = Date.parse('2027-01-04T18:30:00Z'); assert.deepEqual(counts(b, 'caller'), { agent: 0, all: 0, failedInARow: 1 }, 'a new day in India, and the failures stay');
});
test('a run without a connection counts for nothing', () => {
  const { b, db } = office(), { id } = claim(b, { tool: 'caller', kind: 'call', refs: ['call:1'] }); end(b, id, { state: 'stopped', error: OFFLINE, back: true }); assert.deepEqual({ ...counts(b, 'caller') }, { agent: 0, all: 0, failedInARow: 0 }); assert.equal(db.prepare('SELECT state FROM agent_work').get().state, 'back');
});
test('a failure and a good run in the same moment are kept in their order', () => {
  const { b, take } = office(); end(b, take().id, { state: 'failed' }); end(b, take().id, { state: 'done' }); assert.equal(counts(b, 'caller').failedInARow, 0);
  end(b, take().id, { state: 'failed' }); assert.equal(counts(b, 'caller').failedInARow, 1);
});
test('the clock is put back: what is in the future does not count', () => {
  const { b, db, clock, ended } = office(); ended('done'); for (let i = 0; i < 2; i++) ended('failed'); db.prepare(`INSERT INTO agents (tool,resumed_at) VALUES ('caller',?)`).run(clock.t); assert.equal(leftToday(b, 'caller').size, 1);
  clock.t = NOON - 2 * DAY; assert.deepEqual(counts(b, 'caller'), { agent: 0, all: 0, failedInARow: 0 }); assert.equal(leftToday(b, 'caller').size, 0); ended('failed'); assert.deepEqual(counts(b, 'caller'), { agent: 1, all: 1, failedInARow: 1 });
});
test('runs older than 90 days are deleted with their work', () => {
  const { b, db, clock, ended, take } = office(); assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
  const old = ended('done'); clock.t += MINUTE; const kept = ended('done'); clock.t = NOON + 90 * DAY + MINUTE; const now = take(); forget(b);
  assert.deepEqual(rows(db, 'SELECT id FROM agent_runs ORDER BY id').map(r => r.id), [kept, now.id]); assert.deepEqual(rows(db, 'SELECT run_id id FROM agent_work ORDER BY run_id').map(r => r.id), [kept, now.id]); assert.ok(old < kept);
});

const without8 = TOOLS.map(t => (t.id === 'base' ? { ...t, changes: t.changes.filter(c => c.n < 8) } : t));
test('a database from before the agents gets the tables, and keeps what was in it', () => {
  const db = openDb(':memory:'); db.exec(fs.readFileSync(new URL('./fixtures/databases/2026-12-29-before-numbers.sql', import.meta.url), 'utf8')); db.exec(`INSERT INTO gmaps_leads (key,name,phone) VALUES ('a','Sample Clinic','90000 10001')`);
  runChanges(db, without8); db.exec(`INSERT INTO customers (name,tool,added_at) VALUES ('Sample Shop','caller',1)`); const before = rows(db, 'SELECT * FROM customers');
  assert.deepEqual(pending(db, TOOLS).map(c => [c.tool, c.n]), [['base', 8], ['base', 9]]); runChanges(db, TOOLS); assert.equal(pending(db, TOOLS).length, 0);
  assert.deepEqual(rows(db, 'SELECT * FROM customers'), before); assert.equal(rows(db, 'SELECT name FROM gmaps_leads')[0].name, 'Sample Clinic'); nothingKept(db);
  db.exec(`INSERT INTO agents (tool) VALUES ('caller')`); assert.deepEqual(rows(db, 'SELECT * FROM agents'), [{ tool: 'caller', on_at: null, paid_off_at: null, paused_at: null, paused_why: null, resumed_at: null, runs_a_day: 12, model: 'sonnet', rules: '', drafts_a_day: 20, hours_json: null }], 'off until the owner turns it on');
});

// A backup made with these tools, put back at NOON
function restored(t, tools, fill) {
  const { dir, file, open } = folder(t), db = open(); runChanges(db, tools); const O = initOutreach(db); fill(O); const backup = backupNow(db, path.join(dir, 'backups'), NOON - DAY); db.close();
  const r = restoreBackup({ tools: TOOLS, file, backup, now: NOON }); assert.equal(r.error, undefined); return open();
}
test('a restored backup: every agent off, no run going', (t) => {
  const db = restored(t, TOOLS, ({ db }) => db.exec(`INSERT INTO agents (tool,on_at,paid_off_at,paused_at,paused_why,rules) VALUES ('caller',5,4,6,'Sample pause','Be short'),('mailer',7,7,NULL,NULL,'');
    INSERT INTO agent_runs (id,lane,tool,kind,state,started_at,ended_at) VALUES (1,'work','caller','call','done',1,2),(2,'work','caller','call','running',3,NULL),(3,'other','mailer','x','running',3,NULL);
    INSERT INTO agent_work (run_id,tool,ref,state,note,at) VALUES (1,'caller','call:1','saved',NULL,1),(2,'caller','call:2','saved',NULL,1),(2,'caller','call:3','taken','Too long',1),(3,'mailer','m:1','taken',NULL,1)`));
  assert.deepEqual(rows(db, 'SELECT tool,on_at,paid_off_at,paused_why,rules FROM agents ORDER BY tool'), [{ tool: 'caller', on_at: null, paid_off_at: 4, paused_why: 'Sample pause', rules: 'Be short' }, { tool: 'mailer', on_at: null, paid_off_at: 7, paused_why: null, rules: '' }]);
  assert.deepEqual(rows(db, 'SELECT id,state,ended_at FROM agent_runs ORDER BY id'), [{ id: 1, state: 'done', ended_at: 2 }, { id: 2, state: 'stopped', ended_at: NOON }, { id: 3, state: 'stopped', ended_at: NOON }]);
  assert.deepEqual(rows(db, 'SELECT ref,state,note FROM agent_work ORDER BY ref'), [{ ref: 'call:1', state: 'saved', note: null }, { ref: 'call:2', state: 'saved', note: null }, { ref: 'call:3', state: 'left', note: 'Too long' }, { ref: 'm:1', state: 'left', note: null }]);
});
test('a backup from before the agents can be put back, and gets their tables', (t) => nothingKept(restored(t, without8, () => {})));
