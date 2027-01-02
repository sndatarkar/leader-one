// Listener looks on X by itself, twice a day: what it asks for, which posts it keeps, and how many of them are offered.
// It only reads. Nothing here writes to X: a person presses Reply there.
import { hashOf } from '../../base/dnc.mjs';
import { ON_X, searchOf, settings } from './db.mjs';
import { dayStart, FEW, isSunday, LOOKS, X } from './rules.mjs';

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, TRY = 10 * MIN, BACK = 3 * DAY, UNDO = 15_000; // UNDO: Undo lasts 10 seconds
const all = (b, sql, ...a) => b.db.prepare(sql).all(...a), one = (b, sql, ...a) => b.db.prepare(sql).get(...a), run = (b, sql, ...a) => b.db.prepare(sql).run(...a);
const ANSWERED = `(r.text<>'' OR r.claude_text IS NOT NULL)`; // it has a reply, so it was offered, whatever came of it
const count = (b, where, ...a) => one(b, `SELECT COUNT(*) n FROM listener_questions q JOIN listener_replies r ON r.question_id=q.id WHERE ${where}`, ...a).n;

// ---------- how many are offered ----------
// What is left of the day's replies. The ones a person found count once they are posted
const leftOn = (b, day) => settings(b).perDay - count(b, `q.found_by='x' AND ${ANSWERED} AND q.added_at>=? AND q.added_at<?`, day, day + DAY) - count(b, `q.found_by='person' AND r.posted_at>=? AND r.posted_at<?`, day, day + DAY);
// How many more may be offered: that day, of this look, and about a competitor
export function room(b, q) {
  const day = dayStart(q.added_at); return { day: leftOn(b, day), look: X.look - count(b, `q.look_id=? AND ${ANSWERED}`, q.look_id), rivals: X.rivals - count(b, `q.found_in='competitors' AND ${ANSWERED} AND q.added_at>=? AND q.added_at<?`, day, day + DAY) };
}
export const mayOffer = (b, q, r = room(b, q)) => r.day > 0 && r.look > 0 && (q.found_in !== 'competitors' || r.rivals > 0);
// Once as many are offered as may be, the others that came with them are done
export function closeRest(b, lookId) {
  for (const q of all(b, `SELECT q.* FROM listener_questions q JOIN listener_replies r ON r.question_id=q.id WHERE q.look_id=? AND q.closed_at IS NULL AND r.copied_at IS NULL AND NOT ${ANSWERED}`, lookId)) if (!mayOffer(b, q)) notUseful(b, q.id);
}
export const notUseful = (b, id) => run(b, `UPDATE listener_questions SET closed_at=?, why_closed='skipped', skip_reason='not useful' WHERE id=? AND closed_at IS NULL`, b.now(), id);

// ---------- looking ----------
// The look that is due now. One that X never heard of, because there was no internet or no money, is tried again and costs nothing
function dueLook(b, x) {
  const now = b.now(), day = dayStart(now); if (isSunday(now) || now >= day + X.until * HOUR) return null;
  for (const part of Object.keys(LOOKS)) {
    if (now < day + x[part] * HOUR) continue; const had = one(b, 'SELECT * FROM listener_looks WHERE day=? AND part=?', day, part);
    if (!had) return { part, id: Number(run(b, 'INSERT INTO listener_looks (day,part,started_at) VALUES (?,?,?)', day, part, now).lastInsertRowid) };
    if (had.ended_at && had.error && !had.usd && !had.found && now - had.started_at >= TRY) { run(b, 'UPDATE listener_looks SET started_at=?, ended_at=NULL, error=NULL WHERE id=?', now, had.id); return { part, id: had.id }; }
  }
  return null;
}
// Only what is new since the same look before, and at most three days old, so nobody pays twice for old posts
function since(b, part, id) {
  const now = b.now(), { at } = one(b, 'SELECT MAX(started_at) at FROM listener_looks WHERE part=? AND id<>? AND started_at<? AND (error IS NULL OR usd>0) AND ended_at IS NOT NULL', part, id, now); // before now: the clock of the PC may have been wrong
  return Math.max(at ?? 0, now - BACK);
}
export async function lookOnX(b) {
  const { x } = settings(b); if (!x.on) return; const look = b.together(() => dueLook(b, x)); if (!look) return; // saved before X is asked
  const from = since(b, look.part, look.id), more = `&tweet.fields=author_id,created_at&start_time=${encodeURIComponent(new Date(from).toISOString().replace(/\.\d+Z$/, 'Z'))}`; let found = 0, error = null;
  if (leftOn(b, dayStart(b.now())) > 0) for (const [list, atMost] of LOOKS[look.part]) {
    if (list === 'topics' && found >= FEW) continue; if (!settings(b).x.on) break; // the owner may switch it off meanwhile
    if (list === 'mentions' && b.x.unknownOurs().length) continue; // X gives only a number for who wrote it, and one of our own accounts would be taken for somebody else
    const query = list === 'mentions' ? null : searchOf(b, list); if (list !== 'mentions' && !query) continue;
    const r = await b.x.read(ON_X, query ? `/2/tweets/search/recent?query=${encodeURIComponent(query)}&max_results=${atMost}${more}` : `/2/users/:me/mentions?max_results=${atMost}${more}`, { tool: 'listener', atMost });
    const gone = b.getSetting('toolsOff', []).includes('listener'); // switched off while X was answering: only what it cost is kept
    b.together(() => { const n = r.posts && !gone ? take(b, look.id, list, r.posts, from) : 0; found += n; run(b, 'UPDATE listener_looks SET usd=usd+?, found=found+? WHERE id=?', r.usd, n, look.id); });
    if (r.error) error = r.error; if (r.error || gone) break;
  }
  run(b, 'UPDATE listener_looks SET ended_at=?, error=? WHERE id=?', b.now(), error, look.id);
}
const clean = (s) => String(s ?? '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
// Keeps the posts that may be offered, and says how many: none we had before, also under its number before it was edited, none older than we asked for, one for each person, and nobody we answered in the last 7 days or never write to again
function take(b, lookId, list, posts, from) {
  const now = b.now(); let n = 0;
  for (const p of posts) {
    const asked = clean(p?.text).slice(0, 4000); if (!/^\d{1,25}$/.test(p?.id ?? '') || !/^\d{1,25}$/.test(p.author_id ?? '') || !asked || /^RT @/.test(asked) || b.x.isOurs(p.author_id)) continue;
    const key = `x:${p.id}`, author = hashOf(b, `x ${p.author_id}`, true), at = Date.parse(p.created_at), before = Array.isArray(p.edit_history_tweet_ids) ? p.edit_history_tweet_ids.map(id => `x:${id}`) : [];
    if (at < from || before.some(k => one(b, 'SELECT 1 FROM listener_questions WHERE link_key=?', k))) continue;
    if (one(b, 'SELECT 1 FROM listener_questions WHERE link_key=? OR (author_key=? AND closed_at IS NULL)', key, author) || isQuiet(b, author)) continue;
    const place = one(b, `SELECT id FROM listener_places WHERE name='X'`)?.id ?? Number(run(b, `INSERT INTO listener_places (name) VALUES ('X')`).lastInsertRowid);
    const id = Number(b.db.prepare(`INSERT INTO listener_questions (link,link_key,place_id,brand_id,asked,wants_reply,added_at,due_at,late_at,found_by,found_in,there_at,author_key,look_id) VALUES (?,?,?,?,?,1,?,?,?,'x',?,?,?,?)`).run(`https://x.com/i/status/${p.id}`, key, place, ON_X, asked, now, dayStart(now), now + X.life, list, Number.isFinite(at) ? at : null, author, lookId).lastInsertRowid);
    run(b, 'INSERT INTO listener_replies (question_id) VALUES (?)', id); n++;
  }
  return n;
}

// ---------- who is left alone ----------
export const isQuiet = (b, author) => !!author && !!one(b, 'SELECT 1 FROM listener_quiet WHERE author_key=? AND (until IS NULL OR until>?)', author, b.now());
export const quietRow = (b, author) => (author ? one(b, 'SELECT id FROM listener_quiet WHERE author_key=?', author)?.id : null);
// until: null means always, and that is never made shorter
export const leaveAlone = (b, author, until) => run(b, 'INSERT INTO listener_quiet (author_key,until) VALUES (?,?) ON CONFLICT(author_key) DO UPDATE SET until=excluded.until WHERE until IS NOT NULL', author, until);

// X's words go once a post is done and its Undo is over, and always a day after they were found. Who wrote it is forgotten after a week
export const forgetX = (b) => b.together(() => {
  const now = b.now(); run(b, `UPDATE listener_questions SET asked='', asked_deleted_at=? WHERE found_by='x' AND asked<>'' AND (closed_at<=? OR added_at<=?)`, now, now - UNDO, now - X.words);
  run(b, 'UPDATE listener_questions SET author_key=NULL WHERE author_key IS NOT NULL AND added_at<=?', now - X.person); run(b, 'DELETE FROM listener_quiet WHERE until<=?', now);
});

// A line for base.health(): only while reading is on
export function readingHealth(b) {
  const { x } = settings(b); if (!x.on) return []; const why = b.x.whyNot(ON_X, { tool: 'listener', atMost: 10 }), last = one(b, 'SELECT error, started_at at FROM listener_looks WHERE ended_at IS NOT NULL ORDER BY started_at DESC LIMIT 1'), wrong = why ?? last?.error ?? null;
  return [{ id: 'listener-x', name: 'Reading X for Listener', state: wrong ? 'broken' : last ? 'works' : 'not checked', since: last?.at ?? null, why: wrong ?? (last ? null : 'It has not looked yet.'), fix: wrong ? 'Look at "Posts on X" in the settings of Listener.' : null }];
}
