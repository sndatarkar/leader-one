// Run by hand: gives the finds that have none a grade for their website. The work itself is in tools/leader/regrade.mjs.
import { regradeAll } from '../tools/leader/regrade.mjs';
export { regradeAll };

// CLI entry
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('regrade-timewheel.mjs')) {
  const { openDb, pending } = await import('../base/changes.mjs');
  const { TOOLS } = await import('../base/old-tools.mjs');
  const { fetchText, fetchStatus } = await import('./fetch.mjs');
  const { initGmaps } = await import('./db.mjs');
  const db = openDb('leads.db');
  if (pending(db, TOOLS).length) { console.error('Start the app once first, so it can bring the database up to date.'); process.exit(1); }
  db.exec('PRAGMA busy_timeout=30000'); // wait out the server's writes instead of crashing on SQLITE_BUSY
  const q = initGmaps(db);
  const out = await regradeAll(q, { fetchText, fetchStatus });
  console.log('Timewheel regrade:', out);
}
