// Numbered database changes: old databases end up like new ones, and a broken change leaves nothing behind.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { makeBase } from '../base/base.mjs';
import { addColumns, openDb, pending, runChanges } from '../base/changes.mjs';
import { allTools } from '../base/tools.mjs';
import { initOutreach } from '../outreach/db.mjs';

const { all: TOOLS } = await allTools();
const DIR = new URL('./fixtures/databases/', import.meta.url), VERSIONS = fs.readdirSync(DIR).sort(), LATEST = '2026-12-29-before-numbers.sql';
const old = (name) => { const db = openDb(':memory:'); db.exec(fs.readFileSync(new URL(name, DIR), 'utf8')); return db; };
const has = (db, table) => !!db.prepare(`SELECT 1 FROM sqlite_master WHERE type='table' AND name=?`).get(table);

const NEW = ['caller', 'creater', 'listener', 'maker', 'manager', 'quoter', 'reminder', 'reporter']; // tools that came after the last version without numbers
// what the tools added to their own tables after the changes had numbers
const since = (db) => { for (const t of TOOLS) if (t.id !== 'base') for (const c of NEW.includes(t.id) ? t.changes : t.changes.slice(1)) c.up(db); return db; };
// what the numbered changes of the base add: its own tables, and triggers that watch older ones
const ALL = new Set(TOOLS.flatMap(t => t.changes.map(c => `${t.id} ${c.n}`))).size, names = (db) => db.prepare('SELECT name FROM sqlite_master').all().map(r => r.name);
const OURS = (() => { const db = openDb(':memory:'); runChanges(db, TOOLS.filter(t => t.id !== 'base')); const before = new Set(names(db)); runChanges(db, TOOLS); return new Set(names(db).filter(n => !before.has(n))); })();
// Everything that decides what a database accepts, but for the base's own history_id and email_id in Mailer's tables. The order of columns is left out: a column added later is last
function layout(db) {
  const one = (s) => s.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').replace(/ ?([(),]) ?/g, '$1').trim(), out = {};
  const checks = (sql) => { const found = []; for (const m of sql.matchAll(/CHECK ?\(/g)) { let i = m.index + m[0].length, deep = 1; while (deep) { if (sql[i] === '(') deep++; if (sql[i] === ')') deep--; i++; } found.push(sql.slice(m.index, i)); } return found.sort(); };
  for (const { type, name, sql } of db.prepare(`SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name<>'changes_done' AND tbl_name NOT IN ('tool_access','job_runs')`).all().filter(x => !OURS.has(x.name))) {
    if (type !== 'table') { out[name] = one(sql).replaceAll('"', ''); continue; }
    const rows = (pragma) => db.prepare(`SELECT * FROM ${pragma}('${name}')`).all();
    out[name] = { checks: checks(one(sql)), again: /AUTOINCREMENT/.test(sql), nocase: (sql.match(/COLLATE NOCASE/g) || []).length,
      columns: rows('pragma_table_info').filter(c => !(c.name === 'history_id' || (name === 'replies' && c.name === 'email_id'))).map(c => [c.name, c.type, c.notnull, c.dflt_value, c.pk].join('|')).sort(),
      unique: rows('pragma_index_list').map(i => [i.origin, i.unique, i.partial, db.prepare(`SELECT group_concat(name) n FROM pragma_index_info('${i.name}')`).get().n].join('|')).sort(),
      links: rows('pragma_foreign_key_list').map(f => [f.from, f.table, f.to, f.on_delete].join('|')).sort() };
  }
  return out;
}

// one invented row in every table, with each column that must have a value
const VALUES = { kind: { messages: 'followup2', poster_ideas: null, poster_rounds: 'round', poster_posts: 'tip', prospect_findings: 'price' }, status: { messages: 'sent', poster_posts: 'approved', prospect_emails: 'draft' }, role: 'owner', source: 'changelog', state: { poster_ideas: 'new', prospect_outbox: 'failed' }, voice: 'brand', lane: 'planned', type: 'call', number: 1, website: 'coach.example', prospect_id: 1, decision: 'fits' };
const LINKED = ['prospects', 'prospect_contacts', 'prospect_findings', 'prospect_emails', 'prospect_replies', 'prospect_outbox'];
function fill(db) {
  const tables = db.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'`).all().map(r => r.name).sort((a, b) => LINKED.indexOf(a) - LINKED.indexOf(b));
  for (const t of tables) {
    const row = {}; for (const c of db.prepare(`SELECT * FROM pragma_table_info('${t}')`).all()) {
      const v = VALUES[c.name], given = v && typeof v === 'object' ? v[t] : v;
      if (given != null) row[c.name] = given; else if (c.pk && c.type === 'INTEGER') row[c.name] = 1; else if (c.dflt_value === null && (c.notnull || !/_id$/.test(c.name)) && !['grp', 'ended'].includes(c.name)) row[c.name] = /INT|REAL/.test(c.type) ? 7 : c.name === 'value_json' ? '"Sample"' : 'Sample';
    }
    db.prepare(`INSERT INTO ${t} (${Object.keys(row)}) VALUES (${Object.keys(row).map(() => '?')})`).run(...Object.values(row));
  }
  return Object.fromEntries(tables.map(t => [t, db.prepare(`SELECT * FROM ${t}`).get()]));
}

test('there is a layout of each older version, back to the one before Mailer', () => assert.equal(VERSIONS.length, 5));

for (const name of [null, ...VERSIONS]) test(`${name || 'an empty database'} ends up like the last version without numbers, and loses nothing`, () => {
  const db = name ? old(name) : openDb(':memory:'), before = name ? fill(db) : {};
  assert.equal(pending(db, TOOLS).length, ALL); assert.equal(runChanges(db, TOOLS, { now: () => 5 }).length, ALL); assert.equal(pending(db, TOOLS).length, 0);
  assert.deepEqual(layout(db), layout(since(old(LATEST))));
  for (const [t, row] of Object.entries(before)) { const now = db.prepare(`SELECT * FROM ${t} ORDER BY rowid LIMIT 1`).get(); assert.deepEqual(Object.fromEntries(Object.keys(row).map(k => [k, now[k]])), { ...row }, t); }
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok'); assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  db.exec(`INSERT INTO messages (lead_key,kind,status) VALUES ('k','followup3','draft'); INSERT INTO poster_ideas (source,title,state,created_at) VALUES ('news','Sample','new',1)`); // what the oldest ones refused
  assert.throws(() => { db.exec(`INSERT INTO dnc (domain) VALUES ('no.example')`); db.exec(`DELETE FROM dnc WHERE domain='no.example'`); }, /stays there/);
});

const change = (n, up, name = 'sample') => ({ n, name, up }), tool = (id, ...changes) => ({ id, changes });
const demo = () => { const db = openDb(':memory:'); db.exec(`CREATE TABLE kept (a); INSERT INTO kept VALUES (1)`); return db; };

test('a change that breaks halfway leaves nothing behind, nor do those before it', () => {
  const db = demo(), tools = [tool('demo', change(1, d => d.exec('CREATE TABLE one (a)')), change(2, d => { d.exec('CREATE TABLE two (a); DELETE FROM kept'); d.exec('NOT SQL'); }, 'two tables'))];
  assert.throws(() => runChanges(db, tools), /demo.*2.*two tables/);
  assert.equal(has(db, 'one'), false); assert.equal(has(db, 'two'), false); assert.equal(has(db, 'changes_done'), false); assert.equal(db.prepare('SELECT COUNT(*) n FROM kept').get().n, 1); assert.equal(db.isTransaction, false);
  tools[0].changes[1] = change(2, d => d.exec('CREATE TABLE two (a)')); assert.equal(runChanges(db, tools).length, 2); // and it can be tried again
});
test('each change runs once, in the order of the list, and is written down', () => {
  const db = demo(), ran = [], add = (x) => change(x, () => ran.push(x));
  runChanges(db, [tool('demo', add(1), add(2))], { now: () => 9 }); runChanges(db, [tool('demo', add(1), add(2), add(3)), tool('sample', add(1))], { now: () => 10 });
  assert.deepEqual(ran, [1, 2, 3, 1]); assert.deepEqual(db.prepare('SELECT tool, n, at FROM changes_done ORDER BY rowid').all().map(r => ({ ...r })), [{ tool: 'demo', n: 1, at: 9 }, { tool: 'demo', n: 2, at: 9 }, { tool: 'demo', n: 3, at: 10 }, { tool: 'sample', n: 1, at: 10 }]);
});
test('the backup comes first, once, and only when there is something to change. Without it nothing changes', () => {
  const db = demo(), tools = [tool('demo', change(1, d => d.exec('CREATE TABLE one (a)')), change(2, () => {}))]; let n = 0;
  assert.throws(() => runChanges(db, tools, { before() { throw new Error('disk full'); } }), /disk full/); assert.equal(has(db, 'one'), false);
  const before = () => { n++; assert.equal(has(db, 'one'), false); }; runChanges(db, tools, { before }); runChanges(db, tools, { before }); assert.equal(n, 1);
});
test('a change that ends the "all or nothing" itself is refused', () => assert.throws(() => runChanges(demo(), [tool('demo', change(1, d => d.exec('COMMIT')))]), /demo/));
test('a column is added once, and a real problem is not hidden', () => {
  const db = demo(); addColumns(db, 'kept', [['b', 'TEXT']]); addColumns(db, 'kept', [['b', 'TEXT'], ['c', 'INTEGER NOT NULL DEFAULT 3']]);
  assert.deepEqual({ ...db.prepare('SELECT * FROM kept').get() }, { a: 1, b: null, c: 3 }); assert.throws(() => addColumns(db, 'missing', [['b', 'TEXT']])); assert.throws(() => addColumns(db, 'kept', [['d', 'NOT NULL']]));
});
test('every program opens the file with the same three things switched on', () => {
  const db = openDb(':memory:'), on = (p) => Object.values(db.prepare(`PRAGMA ${p}`).get())[0];
  assert.equal(on('busy_timeout'), 3000); assert.equal(on('foreign_keys'), 1); assert.equal(on('secure_delete'), 1);
});
for (const name of VERSIONS) test(`${name} with data in it: the customers are found, blocked people stay blocked, and twice changes nothing`, () => {
  const db = old(name), col = (t, c) => db.prepare('SELECT 1 FROM pragma_table_info(?) WHERE name=?').get(t, c); db.exec(`INSERT INTO gmaps_leads (key,name,phone,outreach_status) VALUES ('a','Sample Clinic','90000 10001','contacted'),('b','Demo Gym','90000 10002','lost'),('c','Demo Find','90000 10003','new')`);
  if (has(db, 'dnc')) db.exec(`INSERT INTO dnc (phone,reason) VALUES ('9000010001','Asked us to stop')`); if (has(db, 'prospects') && col('prospects', 'decision')) db.exec(`INSERT INTO prospects (website,url,imported_at,decision) VALUES ('coach.example','https://coach.example',1,'fits')`);
  runChanges(db, TOOLS); const b = makeBase(initOutreach(db), () => 5), people = has(db, 'prospects') && db.prepare('SELECT COUNT(*) n FROM prospects').get().n; assert.equal(b.customers.fill(), 2 + people); assert.equal(b.customers.fill(), 0);
  const got = (ref) => b.customers.get(db.prepare(`SELECT customer_id id FROM customer_sources WHERE tool='leader' AND ref=?`).get(ref).id, null); assert.equal(got('b').brands[1].status, 'lost'); assert.equal(got('a').never, db.prepare('SELECT COUNT(*) n FROM dnc').get().n > 0); assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
});
test('the reviews Leader knew become the first line of the history, and go with their find', () => {
  const db = old(LATEST), add = db.prepare('INSERT INTO gmaps_leads (key,name,review_count,rating,last_seen) VALUES (?,?,?,?,?)'), seen = Date.UTC(2026, 9, 1, 20); // 1:30 at night on 2 October in India
  add.run('P1', 'Sample Clinic', 80, 4.6, seen); add.run('P2', 'Demo Gym', 0, 0, seen); add.run('P3', 'Demo Shop', 5, 0, seen); add.run('P4', 'Demo Cafe', 7, 4, null); add.run('customer:1', 'Demo Person', 9, 4, seen);
  runChanges(db, TOOLS); const lines = () => db.prepare('SELECT * FROM review_counts ORDER BY key').all().map(r => ({ ...r })), day = Date.UTC(2026, 9, 1, 18, 30);
  assert.deepEqual(lines(), [{ key: 'P1', day, count: 80, stars: 4.6, by_star: null, newest: null }, { key: 'P3', day, count: 5, stars: null, by_star: null, newest: null }]);
  db.exec(`DELETE FROM gmaps_leads WHERE key='P1'`); assert.deepEqual(lines().map(r => r.key), ['P3']);
});
