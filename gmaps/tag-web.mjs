// Run by hand: says again for every find what kind of website it has. The work itself is in tools/leader/regrade.mjs.
import { tagAll } from '../tools/leader/regrade.mjs';
export { tagAll };

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('tag-web.mjs')) {
  const { openDb, pending } = await import('../base/changes.mjs');
  const { TOOLS } = await import('../base/old-tools.mjs');
  const { initGmaps } = await import('./db.mjs');
  const db = openDb('leads.db');
  if (pending(db, TOOLS).length) { console.error('Start the app once first, so it can bring the database up to date.'); process.exit(1); }
  db.exec('PRAGMA busy_timeout=30000');
  const q = initGmaps(db);
  const out = tagAll(q);
  console.log('web tagging:', JSON.stringify(out, null, 2));
}
