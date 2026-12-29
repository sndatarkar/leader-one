// outreach/db.mjs — the settings and the log, for every part of the app. The tables are made by numbered changes, which only the app runs.
export { changes } from '../base/mailer-tables.mjs';

export function initOutreach(db, now = Date.now) {
  const get = db.prepare('SELECT value_json FROM settings WHERE key=?');
  const put = db.prepare('INSERT INTO settings (key,value_json) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json');
  const add = db.prepare('INSERT INTO activity (user_id,action,lead_key,detail_json,ts) VALUES (?,?,?,?,?)');
  return {
    db, now,
    getSetting(key, fallback) { const r = get.get(key); return r ? JSON.parse(r.value_json) : fallback; },
    setSetting(key, value) { put.run(key, JSON.stringify(value)); },
    log({ userId = null, action, leadKey = null, detail = null }) { add.run(userId, action, leadKey, detail && JSON.stringify(detail), now()); },
  };
}
