// db.mjs — Poster's tables in leads.db, and its settings.
import { own } from '../../base/brands.mjs';
import { addColumns } from '../../base/changes.mjs';
import { together } from '../../base/together.mjs';
import { DEFAULTS, plainly } from './rules.mjs';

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

export const changes = [{ n: 1, name: 'tables up to December 2026', up: tablesOf2026 }, { n: 2, name: 'history, and when a post was approved', up(db) {
  const had = db.prepare(`SELECT 1 FROM pragma_table_info('poster_posts') WHERE name='history_id'`).get(); // looks first, because a test brings the older tools up to date twice
  addColumns(db, 'poster_posts', [['history_id', 'INTEGER'], ['approved_at', 'INTEGER']]); // history_id: its line in the history. 0: it was out before the history began. approved_at: only when a person approved it
  if (!had) db.exec(`UPDATE poster_posts SET history_id=0 WHERE status='posted'`);
} }, { n: 3, name: 'the agent, the shape of a post, and pictures', up(db) {
  // agent, agent_run: who wrote the words that stand there, and in which run. Empty: a person, or Claude in its own app. before_json: the words from before the agent wrote it again, with who wrote those
  // shape: what the post is like, in a few words. picture_json: what is drawn, picture_print: its fingerprint, picture_ok: the one a yes was given for, picture_seen: the one that a person's browser was given, picture_file: where it lies
  addColumns(db, 'poster_posts', [['agent', 'TEXT'], ['agent_run', 'INTEGER'], ['before_json', 'TEXT'], ['shape', 'TEXT'], ['shape_new', 'INTEGER NOT NULL DEFAULT 0'], ['picture_json', 'TEXT'], ['picture_print', 'TEXT'], ['picture_ok', 'TEXT'], ['picture_seen', 'TEXT'], ['picture_file', 'TEXT']]);
  addColumns(db, 'poster_rounds', [['agent', 'TEXT'], ['agent_run', 'INTEGER'], ['failed', 'INTEGER NOT NULL DEFAULT 0']]); // failed: its run ended early, so it doesn't count for the next one
  const refuse = (name, when, why) => `CREATE TRIGGER IF NOT EXISTS poster_${name} BEFORE UPDATE ON poster_posts WHEN ${when} BEGIN SELECT RAISE(ABORT, '${why}'); END;`;
  db.exec(`CREATE TABLE IF NOT EXISTS poster_photos (id INTEGER PRIMARY KEY, line TEXT NOT NULL, file TEXT NOT NULL, sha TEXT NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL, added_by INTEGER, created_at INTEGER NOT NULL, removed_at INTEGER);
    ${refuse('owner_first', `NEW.status='approved' AND OLD.status<>'approved' AND NEW.owner_only IS NOT NULL AND NEW.approved_by IS NULL`, 'only the owner approves this post')}
    ${refuse('picture_yes', `NEW.status='approved' AND NEW.picture_json IS NOT NULL AND (NEW.picture_print IS NULL OR NEW.picture_ok IS NOT NEW.picture_print OR (NEW.approved_by IS NULL AND NEW.picture_seen IS NOT NEW.picture_print))`, 'nobody approved this picture')}
    ${refuse('picture_print', `NEW.picture_json IS NOT OLD.picture_json AND NEW.picture_json IS NOT NULL AND NEW.picture_print IS OLD.picture_print`, 'the fingerprint is of another picture')}
    ${refuse('picture_stays', `NEW.status IN ('approved','posted') AND OLD.status=NEW.status AND (NEW.picture_json IS NOT OLD.picture_json OR NEW.picture_print IS NOT OLD.picture_print)`, 'this was approved with another picture')}
    ${refuse('picture_waits', `NEW.picture_json IS NOT NULL AND NEW.posting_at IS NOT NULL AND OLD.posting_at IS NULL`, 'a post never leaves without its picture')}`); // not for the community: its time is written down after sending, and refusing that would send the post twice
} }];

// Has shipped: never edit it or the SQL above, add change 2. It also brings every older database up to date, so it looks before it adds.
function tablesOf2026(db) {
  // SQLite can't change a CHECK, so a table from before business news is copied into a new one
  const old = db.prepare(`SELECT 1 FROM sqlite_master WHERE name='poster_ideas' AND sql NOT LIKE '%''news''%'`).get();
  if (old) db.exec('ALTER TABLE poster_ideas RENAME TO poster_ideas_old');
  db.exec(SCHEMA);
  if (old) db.exec('INSERT INTO poster_ideas SELECT * FROM poster_ideas_old; DROP TABLE poster_ideas_old');
  addColumns(db, 'poster_posts', [['posting_at', 'INTEGER'], ['community_at', 'INTEGER'], ['community_url', 'TEXT'], ['community_error', 'TEXT'], ['held', 'INTEGER NOT NULL DEFAULT 0'], ['x_error', 'TEXT'], ['at', 'INTEGER'], ['checked_version', 'TEXT'], ['check_json', 'TEXT'], ['owner_only', 'TEXT'], ['moved', 'INTEGER NOT NULL DEFAULT 0']]);
}
export const BRAND = 2; // ponytail: one brand posts today. A second one needs a choice of brand on each post
// The times, limits and dates are Poster's own. The rest belongs to the brand
export function settings(O) {
  const { times, limits, dates } = { ...DEFAULTS, ...O.getSetting('poster', {}) }, { name, facts, rules, posts: { accounts, searches, ...more } } = own(O, BRAND);
  return { accounts, times, limits, searches, brandRules: rules, facts, dates, brand: { name, ...more } };
}
// "Meeticulous" and "@meeticulous", as they may stand in a post
export const names = (O) => { const { accounts, brand } = settings(O); return `(?:@?(?:${[...new Set([brand.name, accounts.brand.slice(1)].map(plainly))].join('|')}))`; };
// hands-off mode: a post goes out once its check holds, unless it is sensitive
export const auto = (O) => ({ on: false, since: 0, ...O.getSetting('poster_auto', {}) });
export function switchAuto(O, on, user, now) {
  if (typeof on !== 'boolean') return { error: 'Choose on or off.' };
  if (on !== auto(O).on) { O.setSetting('poster_auto', { on, since: now }); O.log({ userId: user.id, action: `hands-off mode switched ${on ? 'on' : 'off'}` }); }
  return { ok: true };
}
// The agent: how the founder writes, known formats as sparks, and whether the owner has passed its trial. Off to start with
export const agentSettings = (O) => ({ how: '', sparks: '', passed: false, ...O.getSetting('poster_agent', {}) });
export const TRIAL = "Poster's agent wrote it, and its trial isn't over.";
// These posts need the owner, whatever became of them: one that was stopped can come back by Undo, one that is being sent can come back from X, and one that was put on X by hand can be given back.
// The mark also changes the row, so an Undo from before is refused and can't take it away. What was approved without a person's yes is a draft again
export function backToOwner(db, why, which) {
  db.prepare(`UPDATE poster_posts SET owner_only=? WHERE ${which}`).run(why);
  return Number(db.prepare(`UPDATE poster_posts SET status='draft', picture_ok=NULL, x_error=NULL WHERE approved_by IS NULL AND owner_only IS NOT NULL AND status='approved' AND posting_at IS NULL`).run().changes);
}
// For SQL: approved for the owner only, and the owner didn't say yes
export const NO_YES = `(status='approved' AND owner_only IS NOT NULL AND approved_by IS NULL)`;
// On X because a check let it, and the trial began again since: it doesn't go on to the community
export const UNREAD = `(status='posted' AND agent IS NOT NULL AND owner_only IS NOT NULL AND approved_by IS NULL AND posted_by IS NULL AND held=0)`;
// What is the owner's own and never belongs in a post: the words about the voice, the sparks, the lines of the photos, the notebook and the rules that a run hears
export const privateTexts = (O) => { const a = agentSettings(O), page = (agent) => O.agents?.notebook.read(BRAND, agent).text ?? ''; return [a.how, a.sparks.replaceAll('·', '\n'), ...O.db.prepare('SELECT line FROM poster_photos').all().map(p => p.line), page(''), page('poster'), ...(O.agents?.told('poster', BRAND) ?? [])].filter(Boolean); };
// Passed: its posts follow the same rules as all others. Taken back: what waits, and what only a check let through, is for the owner again
export function setPassed(O, passed, user) {
  if (typeof passed !== 'boolean') return { error: 'Say yes or no.' }; if (passed === agentSettings(O).passed) return { ok: true, said: 'Saved' };
  return together(O, () => {
    O.setSetting('poster_agent', { ...agentSettings(O), passed }); O.log({ userId: user.id, action: `trial of the agent of Poster ${passed ? 'passed' : 'begun again'}` });
    if (!passed) backToOwner(O.db, TRIAL, 'agent IS NOT NULL'); // every one, also what the owner approved and what is out: those go on as they are
    return { ok: true, said: passed ? 'Its next posts follow the usual rules' : 'All its posts wait for you again' };
  });
}
// The owner's own words. They reach Claude without phone numbers and addresses
export function saveAgentWords(O, { how, sparks }, user) {
  const lines = (v) => String(v ?? '').replace(/\r\n?/g, '\n').trim(), h = lines(how), s = lines(sparks); if (typeof how !== 'string' || typeof sparks !== 'string') return { error: 'Something is missing. Load this page again.' };
  if (h.length > 12_000) return { error: `"How I write" has ${h.length} letters. Use at most 12,000.`, box: 'how' }; if (s.length > 8_000) return { error: `"Sparks" has ${s.length} letters. Use at most 8,000.`, box: 'sparks' };
  O.setSetting('poster_agent', { ...agentSettings(O), how: h, sparks: s }); O.log({ userId: user.id, action: 'words for the agent of Poster saved' }); return { ok: true, said: 'Saved' };
}
