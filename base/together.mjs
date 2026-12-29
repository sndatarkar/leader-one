// All of it is saved, or nothing. A call inside another one joins it. O: anything that holds the open database as "db"
export function together(O, work) {
  const run = () => { const r = work(); if (typeof r?.then === 'function') { r.then(null, () => {}); throw new Error('together() is only for work that finishes at once'); } return r; };
  if (O.db.isTransaction) return run();
  O.db.exec('BEGIN IMMEDIATE');
  try {
    const r = run(); O.db.exec('COMMIT'); return r;
  } catch (e) { if (O.db.isTransaction) O.db.exec('ROLLBACK'); throw e; }
}

// A statement that is used often, made ready once. With the guards in the database, making one ready takes longer than running it
const ready = new WeakMap();
export function ask(b, sql) { let m = ready.get(b.db); if (!m) ready.set(b.db, m = new Map()); let s = m.get(sql); if (!s) m.set(sql, s = b.db.prepare(sql)); return s; }
