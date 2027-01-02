// What the database itself refuses in Creater's tables, tried in plain SQL: two brands never mix, and nothing counts as approved that a person didn't approve.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb, runChanges } from '../base/changes.mjs';
import { allTools } from '../base/tools.mjs';
import { changes, restored, step } from '../tools/creater/db.mjs';
import { makeOffice } from './helpers/base.mjs';

const TABLES = ['brands', 'shifts', 'pages', 'problems', 'problem_pages', 'steps'], ALL = ['approved', 'looking', 'failed'];
// Each brand has one line in every table, with its own number. Problem 1 and page 1 are of brand 1, problem 2 and page 2 of brand 2. Page 3 and problem 3, a To do, are of brand 1 too
function studio() {
  const w = makeOffice(), { db } = w, run = (sql, ...a) => db.prepare(sql).run(...a), one = (sql, ...a) => { const r = db.prepare(sql).get(...a); return r && { ...r }; };
  for (const id of [1, 2]) {
    run('INSERT INTO creater_brands (brand_id,website,on_at) VALUES (?,?,1)', id, `https://${id === 1 ? 'one' : 'two'}.example`); run(`INSERT INTO creater_shifts (brand_id,start_at,end_at,opened_at,state) VALUES (?,1,2,1,'open')`, id);
    run('INSERT INTO creater_pages (id,brand_id,url,found_in,state,first_at) VALUES (?,?,?,?,?,1)', id, id, 'https://one.example/a', 'sitemap', 'new'); problem(id, id); run(`INSERT INTO creater_problem_pages (brand_id,problem_id,page_id,proof,new_text) VALUES (?,?,?,'x','Sample title')`, id, id, id);
    run(`INSERT INTO creater_steps (brand_id,problem_id,at,what) VALUES (?,?,1,'Found')`, id, id);
  }
  run(`INSERT INTO creater_pages (id,brand_id,url,found_in,state,first_at) VALUES (3,1,'https://one.example/b','link','ok',1)`); problem(3, 1, 'todo');
  function problem(id, brandId, form = 'words', state = 'ready') { run(`INSERT INTO creater_problems (id,brand_id,kind,key,form,level,rank,what,state,made_by,first_at,seen_at) VALUES (?,?,'title-missing',?,?,'mistake',2,'No title',?,'code',1,1)`, id, brandId, `/p${id}`, form, state); }
  const approve = (id = 1) => run(`UPDATE creater_problems SET state='approved', approved_by=1, approved_at=5, print='p' WHERE id=?`, id), to = (state, id = 1) => run('UPDATE creater_problems SET state=? WHERE id=?', state, id), is = (id = 1) => one('SELECT state, approved_by who, approved_at at, print FROM creater_problems WHERE id=?', id);
  // a problem that was approved and went on to this state
  const held = (state) => { approve(); if (state !== 'approved') to('looking'); if (!['approved', 'looking'].includes(state)) to(state); };
  return { ...w, run, one, problem, approve, to, is, held, no: (re, sql, ...a) => assert.throws(() => run(sql, ...a), re, sql) };
}

test('a line never belongs to two brands', () => {
  const w = studio(); // page 1 and problem 1 of brand 1, page 2 of brand 2
  for (const [brand, problem, page] of [[1, 1, 2], [2, 1, 2], [2, 1, 1], [1, 2, 1]]) w.no(/FOREIGN KEY/, 'INSERT OR REPLACE INTO creater_problem_pages (brand_id,problem_id,page_id,proof) VALUES (?,?,?,?)', brand, problem, page, 'x');
  w.no(/FOREIGN KEY/, `INSERT INTO creater_steps (brand_id,problem_id,at,what) VALUES (2,1,1,'x')`); w.no(/FOREIGN KEY/, `INSERT INTO creater_pages (brand_id,url,found_in,state,first_at) VALUES (99,'https://one.example/z','link','new',1)`);
  for (const t of TABLES) for (const or of ['', 'OR REPLACE ', 'OR IGNORE ']) w.no(/brand/, `UPDATE ${or}creater_${t} SET brand_id=2 WHERE brand_id=1`);
  w.no(/brand/, 'UPDATE creater_problem_pages SET brand_id=2, problem_id=2, page_id=2 WHERE problem_id=1');
  assert.doesNotThrow(() => w.run(`INSERT INTO creater_steps (brand_id,at,what) VALUES (1,1,'Switched on')`), 'a step of the brand itself has no problem');
});
test('a line is never replaced by another one with its number', () => {
  const w = studio(), count = () => TABLES.map(t => w.count(`creater_${t}`)), before = count();
  w.no(/number/, `INSERT OR REPLACE INTO creater_shifts (id,brand_id,start_at,end_at,state) VALUES (1,2,9,9,'open')`); w.no(/number/, `INSERT OR REPLACE INTO creater_pages (id,brand_id,url,first_at) VALUES (3,2,'https://two.example/b',1)`);
  w.no(/number/, `INSERT OR REPLACE INTO creater_pages (id,brand_id,url,first_at) VALUES (1,1,'https://one.example/other',1)`); w.no(/stay/, `INSERT OR REPLACE INTO creater_steps (id,brand_id,problem_id,at,what) VALUES (1,1,1,1,'x')`);
  for (const t of ['shifts', 'pages', 'problems', 'steps']) w.no(/stay/, `UPDATE OR REPLACE creater_${t} SET id=2 WHERE id=1`);
  w.no(/stay/, `UPDATE OR REPLACE creater_pages SET url='https://one.example/b' WHERE id=1`); // the words of problem 1 were written for the page at the old address
  assert.deepEqual(count(), before);
  w.run(`INSERT INTO creater_pages (brand_id,url,found_in,state,first_at) VALUES (1,'https://one.example/a','link','new',9) ON CONFLICT (brand_id,url) DO UPDATE SET code=200`); w.run(`INSERT OR IGNORE INTO creater_shifts (brand_id,start_at,end_at,state) VALUES (1,1,2,'open')`);
  w.run('INSERT INTO creater_brands (brand_id,runs) VALUES (1,4) ON CONFLICT (brand_id) DO UPDATE SET runs=excluded.runs, sitemap_at=7'); assert.deepEqual(count(), before); assert.equal(w.one('SELECT code FROM creater_pages WHERE id=1').code, 200); assert.equal(w.one('SELECT website FROM creater_brands WHERE brand_id=1').website, 'https://one.example');
});

test('a line without a brand is refused, and never gets the next free one', () => {
  const w = studio(); w.run(`DELETE FROM brands WHERE id>2`);
  for (const t of TABLES) for (const or of ['', 'OR REPLACE ']) {
    const row = w.one(`SELECT * FROM creater_${t} WHERE brand_id=1 LIMIT 1`); delete row.id; row.brand_id = null; if (t === 'pages') row.url += 'x'; if (t === 'problems') row.key += 'x';
    w.no(/NOT NULL/, `INSERT ${or}INTO creater_${t} (${Object.keys(row)}) VALUES (${Object.keys(row).map(() => '?')})`, ...Object.values(row)); delete row.brand_id;
    w.no(/NOT NULL/, `INSERT ${or}INTO creater_${t} (${Object.keys(row)}) VALUES (${Object.keys(row).map(() => '?')})`, ...Object.values(row)); w.no(/brand/, `UPDATE ${or}creater_${t} SET brand_id=NULL WHERE brand_id=1`);
  }
  w.no(/no such column/, 'UPDATE OR REPLACE creater_brands SET rowid=2');
});
test('no shift, brand or page vanishes', () => {
  const w = studio(); w.run(`INSERT INTO creater_shifts (brand_id,start_at,end_at,state) VALUES (1,5,6,'done')`); w.run(`INSERT INTO creater_pages (id,brand_id,url,found_in,state,first_at) VALUES (9,1,'https://one.example/c','link','new',1)`);
  for (const t of ['shifts', 'brands', 'pages']) w.no(/stays/, `DELETE FROM creater_${t}`); w.no(/stays/, 'DELETE FROM creater_pages WHERE id=9'); // nothing hangs on this one
  for (const or of ['', 'OR REPLACE ']) w.no(/stays/, `UPDATE ${or}creater_shifts SET start_at=1 WHERE start_at=5`);
  assert.deepEqual(['shifts', 'brands', 'pages'].map(t => w.count(`creater_${t}`)), [3, 2, 4]); w.run(`UPDATE creater_shifts SET state='done', end_at=3, closed_at=3 WHERE id=1`);
});
test('an empty word is refused, and never becomes another one behind the back of a guard', () => {
  for (const state of [...ALL, 'fixed', 'no']) { const w = studio(); state === 'no' ? w.to('no') : w.held(state); const was = w.is(); for (const or of ['', 'OR REPLACE ']) for (const c of ['state', 'made_by', 'form', 'level', 'what']) w.no(/NOT NULL|approved/, `UPDATE ${or}creater_problems SET ${c}=NULL WHERE id=1`); assert.deepEqual(w.is(), was); }
  const w = studio(); for (const c of ['state', 'found_in']) w.no(/NOT NULL/, `UPDATE OR REPLACE creater_pages SET ${c}=NULL`); w.no(/NOT NULL/, `INSERT OR REPLACE INTO creater_problems (brand_id,kind,key,form,level,rank,what,state,made_by,first_at,seen_at) VALUES (1,'a','b','words','mistake',1,'x',NULL,'code',1,1)`);
});
test('new words never become a To do on the way to the website', () => {
  for (const state of ['found', 'ready', 'later', 'no', 'failed', 'fixed']) { const w = studio(); w.to(state); for (const s of ALL) w.no(/approved/, `UPDATE creater_problems SET form='todo', state=? WHERE id=1`, s); }
  const w = studio(); for (const s of ['looking', 'failed']) { w.to(s, 3); w.no(/approved/, `UPDATE creater_problems SET form='words' WHERE id=3`); }
  for (const s of ['found', 'ready']) { w.to(s); w.run(`UPDATE creater_problems SET form='todo' WHERE id=1`); w.run(`UPDATE creater_problems SET form='words' WHERE id=1`); } // more or fewer pages have it now
});

test('approved only by a person, for exactly these words', () => {
  const w = studio(); w.no(/approved by a person/, `UPDATE creater_problems SET state='approved' WHERE id=1`);
  for (const [by, at, print] of [[null, 5, 'p'], [1, null, 'p'], [1, 5, null], [1, 5, '']]) for (const s of ['approved', 'looking']) w.no(/approved by a person/, 'UPDATE creater_problems SET state=?, approved_by=?, approved_at=?, print=? WHERE id=1', s, by, at, print);
  w.no(/FOREIGN KEY/, `UPDATE creater_problems SET state='approved', approved_by=99, approved_at=5, print='p' WHERE id=1`); w.approve(); assert.deepEqual(w.is(), { state: 'approved', who: 1, at: 5, print: 'p' });
  w.no(/approved/, `UPDATE creater_problem_pages SET new_text='other' WHERE problem_id=1`);
});
test('words are never looked for on the website without an approval. A To do needs none', () => {
  const w = studio(); for (const s of ['ready', 'found', 'failed', 'later', 'no', 'fixed']) { w.to(s); w.no(/approved by a person/, `UPDATE creater_problems SET state='looking' WHERE id=1`); }
  w.to('looking', 3); w.no(/approved/, `UPDATE creater_problems SET form='words' WHERE id=3`); w.to('failed', 3); w.to('looking', 3); w.to('fixed', 3); assert.equal(w.is(3).who, null);
  w.problem(4, 1, 'Todo'); w.no(/approved by a person/, `UPDATE creater_problems SET state='looking' WHERE id=4`);
});
test('a problem starts without an approval, and its number and name are never used again', () => {
  const w = studio(), add = (or, id, key, more = {}) => { const d = { kind: 'title-missing', key, form: 'words', level: 'mistake', rank: 2, what: 'x', state: 'ready', made_by: 'code', first_at: 1, seen_at: 1, brand_id: 1, ...(id && { id }), ...more }; return [`INSERT ${or}INTO creater_problems (${Object.keys(d)}) VALUES (${Object.keys(d).map(() => '?')})`, ...Object.values(d)]; };
  for (const more of [{ state: 'approved' }, { state: 'approved', approved_by: 1, approved_at: 5, print: 'p' }, { state: 'looking', form: 'todo' }, { state: 'looking', approved_by: 1, approved_at: 5, print: 'p' }, { approved_by: 1 }, { approved_at: 5 }]) for (const or of ['', 'OR REPLACE ']) w.no(/approved by a person/, ...add(or, null, '/new', more));
  w.to('no'); w.run(`DELETE FROM creater_problem_pages WHERE problem_id=1`); w.no(/stay/, ...add('OR REPLACE ', 1, '/p1')); w.no(/stay/, ...add('OR REPLACE ', 1, '/new')); w.no(/stay/, ...add('OR REPLACE ', null, '/p1'));
  w.problem(5, 1); w.to('no', 5); w.no(/stay/, ...add('OR REPLACE ', null, '/p5')); assert.equal(w.is(5).state, 'no', 'the No of a problem that nothing hangs on stays, too'); w.run(...add('', null, '/p1', { brand_id: 2 })); w.run(...add('', null, '/new'));
});
test('a problem is never deleted or moved', () => {
  const w = studio(); w.problem(5, 1); for (const id of [1, 5]) w.no(/stay/, 'DELETE FROM creater_problems WHERE id=?', id);
  for (const set of [`kind='other'`, `key='/p3'`, 'id=77', 'brand_id=2']) for (const or of ['', 'OR REPLACE ']) w.no(/stay/, `UPDATE ${or}creater_problems SET ${set} WHERE id=1`);
});

test('an approval stays as it was given', () => {
  for (const state of ALL) {
    const w = studio(); w.held(state); w.run('INSERT INTO creater_problem_pages (brand_id,problem_id,page_id,proof) VALUES (1,3,3,?)', 'x');
    for (const set of ['approved_by=2', 'approved_by=NULL', 'approved_at=6', 'approved_at=NULL', `print='q'`, 'print=NULL', `form='todo'`]) w.no(/approved/, `UPDATE creater_problems SET ${set} WHERE id=1`);
    for (const next of ALL) w.no(/approved/, `UPDATE creater_problems SET state=?, print='q', approved_at=6 WHERE id=1`, next);
    for (const next of ['found', 'ready', 'no', 'later']) w.no(/approved/, 'UPDATE creater_problems SET state=? WHERE id=1', next); // it would count again later, for other words
    assert.deepEqual(w.is(), { state, who: 1, at: 5, print: 'p' });
  }
});
test('the words and pages of an approved problem stay, also after it failed', () => {
  for (const state of ALL) {
    const w = studio(); w.run('INSERT INTO creater_problem_pages (brand_id,problem_id,page_id,proof) VALUES (1,3,3,?)', 'x'); w.held(state);
    for (const or of ['', 'OR REPLACE ']) {
      w.no(/approved/, `UPDATE ${or}creater_problem_pages SET new_text='other' WHERE problem_id=1`); w.no(/approved/, `UPDATE ${or}creater_problem_pages SET new_text=NULL WHERE problem_id=1`);
      for (const page of [1, 3]) w.no(/approved/, `INSERT ${or}INTO creater_problem_pages (brand_id,problem_id,page_id,proof,new_text) VALUES (1,1,?,'x','other')`, page);
      w.no(/stays with/, `UPDATE ${or}creater_problem_pages SET page_id=3 WHERE problem_id=1`); w.no(/stays with/, `UPDATE ${or}creater_problem_pages SET problem_id=3 WHERE problem_id=1`); w.no(/stays with/, `UPDATE ${or}creater_problem_pages SET problem_id=1 WHERE problem_id=3`);
    }
    w.no(/no such column/, 'UPDATE OR REPLACE creater_problem_pages SET rowid=1'); // a hidden number would be one more way to push a line out
    w.no(/approved/, 'DELETE FROM creater_problem_pages WHERE problem_id=1'); w.no(/stays/, 'DELETE FROM creater_pages WHERE id=1');
    w.run(`UPDATE creater_problem_pages SET proof='y', now_text='now', live_text='live', gone_at=9 WHERE problem_id=1`); assert.equal(w.one('SELECT new_text t FROM creater_problem_pages WHERE problem_id=1').t, 'Sample title');
  }
  const w = studio(); w.to('looking', 3); w.no(/approved/, `INSERT INTO creater_problem_pages (brand_id,problem_id,page_id,proof) VALUES (1,3,3,'x')`);
});
test('everything a problem has to go through is allowed', () => {
  const w = studio(), words = (t) => w.run('UPDATE creater_problem_pages SET new_text=? WHERE problem_id=1', t), back = (state) => w.run('UPDATE creater_problems SET state=?, approved_by=NULL, approved_at=NULL, print=NULL WHERE id=1', state);
  w.approve(); back('ready'); words('Another title'); w.run('INSERT INTO creater_problem_pages (brand_id,problem_id,page_id,proof) VALUES (1,1,3,?)', 'x'); w.run('DELETE FROM creater_problem_pages WHERE problem_id=1 AND page_id=3'); // the owner changes the words
  w.approve(); w.to('looking'); w.to('approved'); w.to('looking'); w.to('failed'); w.to('looking'); w.to('failed'); w.to('fixed'); assert.deepEqual(w.is(), { state: 'fixed', who: 1, at: 5, print: 'p' }); words('What stands there'); // That's fine
  for (const s of ['found', 'ready', 'later', 'failed']) { back(s); w.to('fixed'); assert.equal(w.is().who, null, 'gone by itself'); }
  w.to('failed'); words('Free again'); w.to('ready'); w.approve(); back('no'); w.approve(); w.to('looking'); w.to('fixed'); assert.equal(w.is().who, 1);
});
test('an old approval never counts again for words that changed after Fixed', () => {
  const w = studio(); w.held('fixed'); w.run(`UPDATE creater_problem_pages SET new_text='other' WHERE problem_id=1`);
  for (const s of ALL) { w.no(/approved/, 'UPDATE creater_problems SET state=? WHERE id=1', s); w.no(/approved/, `UPDATE creater_problems SET state=?, print='q' WHERE id=1`, s); }
  for (const s of ALL) w.no(/approved/, `UPDATE creater_problems SET state=?, approved_by=2, approved_at=8, print='q' WHERE id=1`, s); // not even with a new one: the way goes through an emptied approval
  for (const s of ['found', 'ready', 'no', 'later']) w.no(/approved/, 'UPDATE creater_problems SET state=? WHERE id=1', s);
  w.run(`UPDATE creater_problems SET state='ready', approved_by=NULL, approved_at=NULL, print=NULL WHERE id=1`); w.run(`UPDATE creater_problems SET state='looking', approved_by=1, approved_at=8, print='q' WHERE id=1`); assert.equal(w.is().at, 8);
  const half = studio(); half.held('fixed'); half.run('UPDATE creater_problems SET approved_by=NULL WHERE id=1'); half.no(/approved/, `UPDATE creater_problems SET state='looking', approved_by=1 WHERE id=1`);
});

test('steps are only added', () => {
  const w = studio(); w.no(/stay/, 'UPDATE creater_steps SET what=?', 'x'); w.no(/stay/, 'UPDATE creater_steps SET problem_id=NULL'); w.no(/stay/, 'DELETE FROM creater_steps'); assert.equal(w.count('creater_steps', `what='Found'`), 2);
  step(w.b, { brandId: 1, problemId: 1, what: 'Approved', detail: { words: 'नमस्ते' }, user: w.owner }); step(w.b, { brandId: 2, what: 'Switched on' });
  const [a, b] = w.db.prepare('SELECT * FROM creater_steps ORDER BY id DESC LIMIT 2').all().reverse().map(r => ({ ...r, id: 0 }));
  assert.deepEqual(a, { id: 0, brand_id: 1, problem_id: 1, at: w.clock.t, what: 'Approved', detail_json: '{"words":"नमस्ते"}', user_id: 1 }); assert.deepEqual(b, { id: 0, brand_id: 2, problem_id: null, at: w.clock.t, what: 'Switched on', detail_json: null, user_id: null });
  assert.throws(() => step(w.b, { brandId: 2, problemId: 1, what: 'Approved' }), /FOREIGN KEY/);
});
test('an old backup: nothing approved, nothing on, no shift open', () => {
  const w = studio(); w.approve(1); w.approve(2); w.to('looking', 2); w.run(`INSERT INTO creater_shifts (brand_id,start_at,end_at,closed_at,state) VALUES (1,5,6,6,'done')`);
  assert.equal(restored(w.db, { from: 'From a backup.', now: 9 }), 1); assert.deepEqual(w.is(1), { state: 'ready', who: null, at: null, print: null }); assert.equal(w.is(2).state, 'looking'); assert.equal(w.is(2).who, 1);
  assert.equal(w.one('SELECT next_look_at n FROM creater_problems WHERE id=2').n, 9); assert.equal(w.count('creater_brands', 'on_at IS NOT NULL'), 0); assert.deepEqual(w.db.prepare('SELECT state, closed_at c FROM creater_shifts ORDER BY id').all().map(r => ({ ...r })), [{ state: 'missed', c: 9 }, { state: 'missed', c: 9 }, { state: 'done', c: 6 }]);
  assert.deepEqual(w.one('SELECT brand_id b, problem_id p, at, detail_json d, user_id u FROM creater_steps ORDER BY id DESC LIMIT 1'), { b: 1, p: 1, at: 9, d: '"From a backup."', u: null }); assert.equal(w.count('creater_steps'), 3);
  assert.equal(restored(w.db, { from: 'From a backup.', now: 9 }), 0); assert.equal(restored(makeOffice().db, { from: 'From a backup.', now: 9 }), 0);
});
test('the change can run again on a database that has the tables, and loses nothing', () => {
  const w = studio(), look = () => JSON.stringify([w.db.prepare('SELECT * FROM sqlite_master').all(), TABLES.map(t => w.db.prepare(`SELECT * FROM creater_${t}`).all())]), before = look(); for (const c of changes) c.up(w.db); assert.equal(look(), before);
});
const DIR = new URL('./fixtures/databases/', import.meta.url), { all: tools } = await allTools();
for (const name of fs.readdirSync(DIR).sort()) test(`the tables are added to ${name} with data in it`, () => {
  const db = openDb(':memory:'), rows = (t) => db.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n; db.exec(fs.readFileSync(new URL(name, DIR), 'utf8')); db.exec(`INSERT INTO gmaps_leads (key,name,phone,outreach_status) VALUES ('a','Sample Clinic','90000 10001','new'),('b','Demo Gym','90000 10002','lost')`);
  const was = db.prepare('SELECT key, name, phone, outreach_status FROM gmaps_leads ORDER BY key').all(); runChanges(db, tools); assert.deepEqual(db.prepare('SELECT key, name, phone, outreach_status FROM gmaps_leads ORDER BY key').all(), was);
  for (const t of TABLES) assert.equal(rows(`creater_${t}`), 0); db.exec(`INSERT INTO creater_pages (brand_id,url,found_in,state,first_at) VALUES (1,'https://one.example/','link','new',1)`); assert.throws(() => db.exec('UPDATE creater_pages SET brand_id=2'), /brand/); assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});
