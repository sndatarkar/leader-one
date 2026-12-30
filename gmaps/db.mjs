// Moved to tools/leader/db.mjs. Older files still ask for it here, until /old goes.
import { initGmaps as open } from '../tools/leader/db.mjs';
export { changes } from '../tools/leader/db.mjs';
export const initGmaps = (db, now = Date.now) => open(db, now);
