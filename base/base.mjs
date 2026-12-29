// What every tool gets when it starts. It begins with today's O, so older code keeps working. The rest of the list in
// ARCHITECTURE.md is added by the step that first needs it.
export function makeBase(O, now = Date.now) {
  return { ...O, now,
    // All of it is saved, or nothing. A call inside another one joins it
    together(work) {
      if (O.db.isTransaction) return work();
      O.db.exec('BEGIN IMMEDIATE');
      try {
        const r = work(); if (typeof r?.then === 'function') throw new Error('together() is only for work that finishes at once');
        O.db.exec('COMMIT'); return r;
      } catch (e) { if (O.db.isTransaction) O.db.exec('ROLLBACK'); throw e; }
    } };
}
