// All of it is saved, or nothing. A call inside another one joins it. O: anything that holds the open database as "db"
export function together(O, work) {
  const run = () => { const r = work(); if (typeof r?.then === 'function') { r.then(null, () => {}); throw new Error('together() is only for work that finishes at once'); } return r; };
  if (O.db.isTransaction) return run();
  O.db.exec('BEGIN IMMEDIATE');
  try {
    const r = run(); O.db.exec('COMMIT'); return r;
  } catch (e) { if (O.db.isTransaction) O.db.exec('ROLLBACK'); throw e; }
}
