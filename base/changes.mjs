// Opening the database, and changing its structure. Two separate things: every program opens it, only the app changes it.
import { DatabaseSync } from 'node:sqlite';

// The file doesn't remember these three, so each program needs them every time
export function openDb(file) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA busy_timeout=3000; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON'); // the app and the Claude connector share the file. secure_delete: deleted details are overwritten, not only unlinked
  return db;
}

// tools: [{ id, changes: [{ n, name, up(db) }] }]. Once a change has shipped it is never edited: add the next number
export function pending(db, tools) {
  const known = db.prepare(`SELECT 1 FROM sqlite_master WHERE type='table' AND name='changes_done'`).get();
  const done = new Set(known ? db.prepare('SELECT tool, n FROM changes_done').all().map(r => `${r.tool} ${r.n}`) : []);
  return tools.flatMap(t => t.changes.map(c => ({ tool: t.id, ...c }))).filter(c => { const k = `${c.tool} ${c.n}`; return !done.has(k) && done.add(k); }); // a tool can be listed twice: Mailer's first change also runs in its old place
}

// All of them or none, so a failed start leaves the database as it was. before: runs first and is given what will be done (a backup).
// A trap: links between tables are on, and can't be switched off in here. Copying a table that others point to and dropping the old one deletes their rows without a word
export function runChanges(db, tools, { before = () => {}, now = Date.now } = {}) {
  const first = pending(db, tools); if (!first.length) return [];
  before(first);
  let at = null;
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec('CREATE TABLE IF NOT EXISTS changes_done (tool TEXT NOT NULL, n INTEGER NOT NULL, name TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (tool, n))');
    const todo = pending(db, tools), add = db.prepare('INSERT INTO changes_done (tool,n,name,at) VALUES (?,?,?,?)'); // asked again: another start may have been faster
    for (at of todo) {
      const r = at.up(db); if (typeof r?.then === 'function') { r.then(null, () => {}); throw new Error('a change must finish at once'); }
      if (!db.isTransaction) throw new Error('a change may not save or undo by itself');
      add.run(at.tool, at.n, at.name, now());
    }
    db.exec('COMMIT'); return todo;
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw new Error(`${at ? `${at.tool}, change ${at.n} (${at.name}): ` : ''}${e.message}`, { cause: e });
  }
}

// The database itself refuses a row about someone who may never be contacted. For every table of a tool that leads to reaching a customer.
// Marking them again as they were, such as an Undo, is allowed: only a new row or another customer is checked
export function refuseBlocked(db, table) {
  for (const [name, event] of [['new', 'INSERT'], ['moved', 'UPDATE OF customer_id']]) db.exec(`CREATE TRIGGER IF NOT EXISTS ${table}_never_${name} BEFORE ${event} ON ${table} WHEN EXISTS (SELECT 1 FROM customers WHERE id=NEW.customer_id AND never_at IS NOT NULL)
    BEGIN SELECT RAISE(ABORT, 'this customer is on the never contact list'); END`);
}

export function addColumns(db, table, columns) {
  const there = new Set(db.prepare('SELECT name FROM pragma_table_info(?)').all(table).map(c => c.name));
  for (const [name, type] of columns) if (!there.has(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
}
