// Listener's tables, what the database itself refuses, its settings, and what happens when an old backup is put back.
import { tidy } from '../../base/text.mjs';
import { LIMITS, START } from './rules.mjs';

const refuse = (name, table, when, why, event = 'UPDATE') => `CREATE TRIGGER listener_${name} BEFORE ${event} ON ${table} WHEN ${when} BEGIN SELECT RAISE(ABORT, '${why}'); END;`;
export const changes = [{ n: 1, name: 'questions', up(db) {
  // may_name: empty until someone read the rules of that place. quiet_until_count: a problem is a job again from this count on
  // late_at: nobody answered until then. from_backup: this reply came back with an old copy, so it may have been posted since
  db.exec(`CREATE TABLE listener_places (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL COLLATE NOCASE UNIQUE, may_name TEXT CHECK (may_name IN ('yes','ask','no')), read_at INTEGER, user_id INTEGER);
    CREATE TABLE listener_problems (id INTEGER PRIMARY KEY AUTOINCREMENT, brand_id INTEGER NOT NULL, name TEXT NOT NULL COLLATE NOCASE, quiet_until_count INTEGER, idea_at INTEGER, UNIQUE (brand_id, name));
    CREATE TABLE listener_questions (id INTEGER PRIMARY KEY AUTOINCREMENT, link TEXT NOT NULL, link_key TEXT NOT NULL UNIQUE, place_id INTEGER NOT NULL REFERENCES listener_places(id), brand_id INTEGER NOT NULL,
      asked TEXT NOT NULL, asked_deleted_at INTEGER, wants_reply INTEGER NOT NULL, problem_id INTEGER REFERENCES listener_problems(id), idea_at INTEGER, added_by INTEGER, added_at INTEGER NOT NULL, due_at INTEGER NOT NULL, late_at INTEGER NOT NULL,
      closed_at INTEGER, why_closed TEXT CHECK (why_closed IN ('posted','skipped','late','counted')), skip_reason TEXT, CHECK ((closed_at IS NULL) = (why_closed IS NULL)));
    CREATE INDEX idx_listener_open ON listener_questions(closed_at); CREATE INDEX idx_listener_problem ON listener_questions(problem_id);
    CREATE TABLE listener_replies (id INTEGER PRIMARY KEY AUTOINCREMENT, question_id INTEGER NOT NULL UNIQUE REFERENCES listener_questions(id), text TEXT NOT NULL DEFAULT '', claude_text TEXT, link_ok INTEGER NOT NULL DEFAULT 0,
      copied_text TEXT, copied_at INTEGER, posted_at INTEGER, user_id INTEGER, result TEXT CHECK (result IN ('signup','talk','none')), result_at INTEGER, from_backup INTEGER NOT NULL DEFAULT 0); -- one for each question, so it can't be answered twice
    CREATE INDEX idx_listener_posted ON listener_replies(posted_at);
    ${refuse('reply_new', 'listener_replies', 'NEW.posted_at IS NOT NULL OR NEW.copied_at IS NOT NULL', 'a reply starts unposted', 'INSERT')}
    ${refuse('reply_posted', 'listener_replies', 'NEW.posted_at IS NOT NULL AND (NEW.copied_at IS NULL OR NEW.copied_text IS NULL)', 'this reply was never copied')}
    ${refuse('reply_again', 'listener_replies', 'OLD.posted_at IS NOT NULL AND NEW.posted_at IS NOT NULL AND (NEW.posted_at IS NOT OLD.posted_at OR NEW.text IS NOT OLD.text OR NEW.copied_text IS NOT OLD.copied_text)', 'this question was answered already')}
    ${refuse('reply_result', 'listener_replies', 'NEW.result IS NOT NULL AND NEW.posted_at IS NULL', 'nothing was posted yet')}
    ${refuse('reply_gone', 'listener_replies', 'OLD.posted_at IS NOT NULL', 'a posted reply stays', 'DELETE')}`);
} }];

// An old copy doesn't know what was posted since, so it asks before anyone answers a question again. A closed one asks when someone puts it back on the list
export function restored(db) {
  db.prepare('UPDATE listener_replies SET from_backup=1 WHERE posted_at IS NULL').run();
  db.prepare('INSERT INTO listener_replies (question_id,from_backup) SELECT id, 1 FROM listener_questions WHERE closed_at IS NOT NULL AND id NOT IN (SELECT question_id FROM listener_replies)').run(); // one that was only counted may have been answered since
  return Number(db.prepare(`UPDATE listener_replies SET copied_text=COALESCE(copied_text,text), copied_at=COALESCE(copied_at, CAST(strftime('%s','now') AS INTEGER)*1000)
    WHERE posted_at IS NULL AND question_id IN (SELECT id FROM listener_questions WHERE closed_at IS NULL)`).run().changes);
}

// ---------- settings ----------
const KEY = 'listener', kept = (b) => b.getSetting(KEY, {});
export const keep = (b, more) => b.setSetting(KEY, { ...kept(b), ...more });
// "Rajmudra" is ours as much as "Rajmudra Media". A short first word is mostly an ordinary one, so the owner adds that one
const IN_HINDI = { 'Rajmudra Media': ['राजमुद्रा'], Meeticulous: ['मीटिक्युलस', 'मीटिक्यूलस', 'मेटिक्युलस', 'मेटिक्यूलस'] };
const startNames = (name) => { const first = name.split(/\s+/)[0]; return [...(first !== name && first.length >= 8 ? [first] : []), ...(IN_HINDI[name] ?? [])]; };
export function settings(b) {
  const s = kept(b); return { ...START, ...s.numbers, searches: s.searches ?? [], lookedAt: s.lookedAt ?? null, names: Object.fromEntries(b.brands.all().map(x => [x.id, s.names?.[x.id] ?? startNames(x.name)])) };
}
export const ourNames = (b, s = settings(b)) => b.brands.all().map(x => [x.name, ...s.names[x.id]]); // for each brand, all its names
export function showSettings(b) { const s = settings(b); return { ...s, brands: b.brands.all().map(x => ({ id: x.id, name: x.name, names: s.names[x.id].join(', ') })) }; }
const NUMBERS = { hour: [6, 20, 'The time to look'], days: [1, 30, 'The days until a question is too late'], result: [1, 30, 'The days until "Did they answer you?"'], times: [2, 50, 'How often a problem is asked before it is a job'], perDay: [1, 20, 'The replies in a day'] };
export function saveSettings(b, d, user) {
  const numbers = {}; for (const [k, [from, to, name]] of Object.entries(NUMBERS)) { if (!Number.isInteger(d[k]) || d[k] < from || d[k] > to) return { error: `${name}: choose a number from ${from} to ${to}.`, box: k }; numbers[k] = d[k]; }
  if (!Array.isArray(d.searches) || !Array.isArray(d.brands)) return { error: 'Something is missing. Load this page again.' }; if (d.searches.length > LIMITS.searches) return { error: `Keep to ${LIMITS.searches} searches.` };
  const old = settings(b), searches = [], names = {};
  for (const [i, x] of d.searches.entries()) {
    const name = tidy(x?.name, LIMITS.search + 1), brand = b.brands.get(x?.brandId); let link; try { link = new URL(String(x?.link ?? '').trim()); } catch { link = null; }
    if (!name || name.length > LIMITS.search) return { error: `Give every search a name of at most ${LIMITS.search} letters.`, box: `search-${i}-name` }; if (!link || !/^https?:$/.test(link.protocol) || link.username || link.href.length > 1000) return { error: `"${name}" needs the whole link of the search, from https on.`, box: `search-${i}-link` }; if (!brand) return { error: `Choose a brand for "${name}".`, box: `search-${i}-brand` };
    searches.push({ name, link: link.href, brandId: brand.id, openedAt: old.searches.find(y => y.link === link.href)?.openedAt ?? null });
  }
  for (const x of b.brands.all()) names[x.id] = [...new Set(tidy(d.brands.find(y => y?.id === x.id)?.names, 300).split(',').map(n => n.trim()).filter(n => n.length > 1))];
  keep(b, { numbers, searches, names }); b.log({ userId: user.id, action: 'listener settings saved' }); return { ok: true, said: 'Saved' };
}
