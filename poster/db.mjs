// poster/db.mjs — Poster's four tables in leads.db, and its settings.
import { DEFAULTS } from './rules.mjs';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS poster_ideas (
  id INTEGER PRIMARY KEY, source TEXT NOT NULL CHECK (source IN ('box','changelog','pr','rbi','news')),
  ref TEXT UNIQUE,            -- where it came from, so it is saved once. Empty for the box
  title TEXT NOT NULL, body TEXT, link TEXT, happened_at INTEGER,
  state TEXT NOT NULL CHECK (state IN ('waiting','new','used','passed')), -- waiting: merged but not released
  note INTEGER NOT NULL DEFAULT 0, -- 1 when a PR carries a Community note
  added_by INTEGER, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS poster_rounds (
  id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('round','week')),
  started_at INTEGER NOT NULL, finished_at INTEGER, reason TEXT, failed_json TEXT);
CREATE TABLE IF NOT EXISTS poster_posts (
  id INTEGER PRIMARY KEY, voice TEXT NOT NULL CHECK (voice IN ('founder','brand')),
  lane TEXT NOT NULL CHECK (lane IN ('planned','search','pr')),
  kind TEXT NOT NULL CHECK (kind IN ('story','joke','question','tip','numbers','product','news','research')),
  text TEXT NOT NULL, original TEXT NOT NULL, edited INTEGER NOT NULL DEFAULT 0, -- original: Claude's words
  source_name TEXT, source_url TEXT, source_date TEXT, confirm_json TEXT NOT NULL DEFAULT '[]',
  picture TEXT, first_reply TEXT, ideas_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL CHECK (status IN ('draft','approved','posted','skipped','expired')), skip_reason TEXT,
  for_day TEXT, round_id INTEGER, created_at INTEGER NOT NULL, expires_at INTEGER,
  approved_by INTEGER, posted_by INTEGER, posted_at INTEGER, place TEXT, post_url TEXT,
  views INTEGER, likes INTEGER, replies INTEGER, saves INTEGER, results_at INTEGER,
  posting_at INTEGER,         -- when the app began to send it to X. Never sent again until that is cleared
  community_at INTEGER, community_url TEXT, community_error TEXT, -- in the Meeticulous community, or why it was refused there
  held INTEGER NOT NULL DEFAULT 0, x_error TEXT, -- held: scheduled on X by hand. x_error: why it can't go to X
  at INTEGER,                 -- when it is meant to go out
  checked_version TEXT, check_json TEXT, -- what the second check found, and the words it read
  owner_only TEXT, moved INTEGER NOT NULL DEFAULT 0); -- owner_only: why nothing but the owner may approve it. moved: a person chose the time
CREATE TABLE IF NOT EXISTS poster_costs ( -- what X charged, at its list prices. No post: signing in, or looking at a profile
  id INTEGER PRIMARY KEY, at INTEGER NOT NULL, voice TEXT, post_id INTEGER, usd REAL NOT NULL);
CREATE INDEX IF NOT EXISTS idx_poster_costs_post ON poster_costs(post_id);
CREATE INDEX IF NOT EXISTS idx_poster_posts_status ON poster_posts(status);
`;

export function initPoster(O) {
  createTables(O);
  for (const [name, type] of [['posting_at', 'INTEGER'], ['community_at', 'INTEGER'], ['community_url', 'TEXT'], ['community_error', 'TEXT'], ['held', 'INTEGER NOT NULL DEFAULT 0'], ['x_error', 'TEXT'], ['at', 'INTEGER'], ['checked_version', 'TEXT'], ['check_json', 'TEXT'], ['owner_only', 'TEXT'], ['moved', 'INTEGER NOT NULL DEFAULT 0']]) {
    if (O.db.prepare(`SELECT 1 FROM pragma_table_info('poster_posts') WHERE name=?`).get(name)) continue;
    try { O.db.exec(`ALTER TABLE poster_posts ADD COLUMN ${name} ${type}`); } catch (e) { if (!/duplicate column/i.test(e.message)) throw e; } // the app and the connector can start together
  }
}
function createTables(O) {
  const { db } = O, old = () => db.prepare(`SELECT 1 FROM sqlite_master WHERE name='poster_ideas' AND sql NOT LIKE '%''news''%'`).get();
  if (!old()) return db.exec(SCHEMA);
  // SQLite can't change a CHECK, so a table from before business news is copied into a new one
  db.exec('BEGIN IMMEDIATE');
  try {
    if (old()) { db.exec('ALTER TABLE poster_ideas RENAME TO poster_ideas_old'); db.exec(SCHEMA); db.exec('INSERT INTO poster_ideas SELECT * FROM poster_ideas_old; DROP TABLE poster_ideas_old'); }
    db.exec('COMMIT');
  } catch (e) { if (db.isTransaction) db.exec('ROLLBACK'); throw e; }
}
export const settings = (O) => ({ ...DEFAULTS, ...O.getSetting('poster', {}) });
// hands-off mode: a post goes out once its check holds, unless it is sensitive
export const auto = (O) => ({ on: false, since: 0, ...O.getSetting('poster_auto', {}) });
export function switchAuto(O, on, user, now) {
  if (typeof on !== 'boolean') return { error: 'Choose on or off.' };
  if (on !== auto(O).on) { O.setSetting('poster_auto', { on, since: now }); O.log({ userId: user.id, action: `hands-off mode switched ${on ? 'on' : 'off'}` }); }
  return { ok: true };
}
