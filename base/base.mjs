// What every tool gets when it starts. It begins with today's O, so older code keeps working. The rest of the list in
// ARCHITECTURE.md is added by the step that first needs it.
export function makeBase(O, now = Date.now) {
  return { ...O, now,
    // All of it is saved, or nothing. A call inside another one joins it
    together(work) {
      const run = () => { const r = work(); if (typeof r?.then === 'function') { r.then(null, () => {}); throw new Error('together() is only for work that finishes at once'); } return r; };
      if (O.db.isTransaction) return run();
      O.db.exec('BEGIN IMMEDIATE');
      try {
        const r = run(); O.db.exec('COMMIT'); return r;
      } catch (e) { if (O.db.isTransaction) O.db.exec('ROLLBACK'); throw e; }
    } };
}
