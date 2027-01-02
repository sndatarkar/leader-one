// Listener's tables, what the database itself refuses, its settings, and what happens when an old backup is put back.
import { addColumns } from '../../base/changes.mjs';
import { MEETICULOUS } from '../../base/brands.mjs';
import { tidy } from '../../base/text.mjs';
import { LIMITS, monthStart, searchFor, START, X } from './rules.mjs';
import { VOICE } from './voice.mjs';

const KEY = 'listener';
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
} }, { n: 2, name: 'posts found on X, and who is left alone', up(db) {
  // found_by: 'person' or 'x'. there_at: when it was posted on X. author_key: who wrote it, scrambled, for 7 days. look_id: the look that found it. times_again: how often it came back on the list
  addColumns(db, 'listener_questions', [['found_by', `TEXT NOT NULL DEFAULT 'person'`], ['found_in', 'TEXT'], ['there_at', 'INTEGER'], ['author_key', 'TEXT'], ['look_id', 'INTEGER'], ['times_again', 'INTEGER NOT NULL DEFAULT 0']]);
  // claude_no: Claude has nothing useful to say. agent, agent_run: who wrote claude_text, empty for the Claude app. tool_ok: they asked for a tool
  addColumns(db, 'listener_replies', [['claude_no', 'INTEGER NOT NULL DEFAULT 0'], ['agent', 'TEXT'], ['agent_run', 'INTEGER'], ['tool_ok', 'INTEGER NOT NULL DEFAULT 0']]);
  // until: empty means always. A look is saved before X is asked, so the same one is never paid twice
  db.exec(`CREATE TABLE listener_quiet (id INTEGER PRIMARY KEY AUTOINCREMENT, author_key TEXT NOT NULL UNIQUE, until INTEGER);
    CREATE TABLE listener_looks (id INTEGER PRIMARY KEY AUTOINCREMENT, day INTEGER NOT NULL, part TEXT NOT NULL, started_at INTEGER NOT NULL, ended_at INTEGER, usd REAL NOT NULL DEFAULT 0, found INTEGER NOT NULL DEFAULT 0, error TEXT, UNIQUE (day, part));
    CREATE INDEX idx_listener_look ON listener_questions(look_id); CREATE INDEX idx_listener_author ON listener_questions(author_key) WHERE author_key IS NOT NULL;
    ${refuse('never_found', 'listener_questions', 'NEW.author_key IN (SELECT author_key FROM listener_quiet WHERE until IS NULL)', 'this person is never offered again', 'INSERT')}
    ${refuse('never_answered', 'listener_replies', 'NEW.posted_at IS NOT NULL AND OLD.posted_at IS NULL AND (SELECT author_key FROM listener_questions WHERE id=NEW.question_id) IN (SELECT author_key FROM listener_quiet WHERE until IS NULL)', 'this person is never answered again')}`);
} }];

// An old copy doesn't know what was posted since, so it asks before anyone answers a question again. A closed one asks when someone puts it back on the list
export function restored(db, { now = 0, getSetting = () => ({}), setSetting = () => {} } = {}) {
  const s = getSetting(KEY, {}); setSetting(KEY, { ...s, x: { ...s.x, on: false } }); // nothing is read, and paid for, until the owner says so again
  db.prepare(`UPDATE listener_questions SET asked='', asked_deleted_at=? WHERE found_by='x' AND asked<>'' AND added_at<=?`).run(now, now - X.words); // X's words stay one day

  db.prepare(`UPDATE listener_questions SET closed_at=?, why_closed='late' WHERE found_by='x' AND closed_at IS NULL AND id IN (SELECT question_id FROM listener_replies WHERE text='' AND copied_at IS NULL)`).run(now); // nobody had written a reply, so there is nothing to ask about
  db.prepare('UPDATE listener_replies SET from_backup=1 WHERE posted_at IS NULL').run();
  db.prepare('INSERT INTO listener_replies (question_id,from_backup) SELECT id, 1 FROM listener_questions WHERE closed_at IS NOT NULL AND id NOT IN (SELECT question_id FROM listener_replies)').run(); // one that was only counted may have been answered since
  return Number(db.prepare(`UPDATE listener_replies SET copied_text=COALESCE(copied_text,text), copied_at=COALESCE(copied_at, CAST(strftime('%s','now') AS INTEGER)*1000)
    WHERE posted_at IS NULL AND question_id IN (SELECT id FROM listener_questions WHERE closed_at IS NULL)`).run().changes);
}

// ---------- settings ----------
const kept = (b) => b.getSetting(KEY, {});
export const keep = (b, more) => b.setSetting(KEY, { ...kept(b), ...more });
// "Rajmudra" is ours as much as "Rajmudra Media". A short first word is mostly an ordinary one, so the owner adds that one
const IN_HINDI = { 'Rajmudra Media': ['राजमुद्रा'], Meeticulous: ['मीटिक्युलस', 'मीटिक्यूलस', 'मेटिक्युलस', 'मेटिक्यूलस'] };
const startNames = (name) => { const first = name.split(/\s+/)[0]; return [...(first !== name && first.length >= 8 ? [first] : []), ...(IN_HINDI[name] ?? [])]; };
export function settings(b) {
  const s = kept(b); return { ...START, ...s.numbers, searches: s.searches ?? [], lookedAt: s.lookedAt ?? null, x: { on: false, morning: 10, evening: 18, accounts: [], topics: [], rivals: [], voice: VOICE, ...s.x }, names: Object.fromEntries(b.brands.all().map(x => [x.id, s.names?.[x.id] ?? startNames(x.name)])) };
}
export const ourNames = (b, s = settings(b)) => b.brands.all().map(x => [x.name, ...s.names[x.id]]); // for each brand, all its names
export function showSettings(b) { const s = settings(b); return { ...s, x: { ...s.x, now: reading(b, s) }, brands: b.brands.all().map(x => ({ id: x.id, name: x.name, names: s.names[x.id].join(', ') })) }; }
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

// ---------- reading X ----------
export const ON_X = MEETICULOUS; // ponytail: the one brand with an account of its own that replies
const ours = (b) => Object.values(b.brands.own(ON_X).posts.accounts), isOwn = (b, name) => ours(b).some(n => n.replace(/^@/, '').toLowerCase() === name.toLowerCase());
export const searchOf = (b, list, s = settings(b).x) => searchFor(list, s, ours(b));
// What the owner sees about it: why it can't read now, the last look, and what this month cost
export function reading(b, s = settings(b)) {
  const last = b.db.prepare('SELECT started_at at, found, error FROM listener_looks ORDER BY started_at DESC LIMIT 1').get() ?? null, { n } = b.db.prepare('SELECT COALESCE(SUM(usd),0) n FROM listener_looks WHERE started_at>=?').get(monthStart(b.now())), { rate } = b.x.money();
  return { on: s.x.on, account: b.x.name(ON_X), unknown: b.x.unknownOurs(), why: b.x.whyNot(ON_X, { tool: KEY, atMost: 10 }), last: last && { ...last }, rupees: n * rate };
}
const NAME = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .&'-]{1,29}$/u, TOPIC = /^(?:"[\p{L}\p{M}\p{N} ']+"|[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}'%]*)(?: (?:"[\p{L}\p{M}\p{N} ']+"|[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}'%]*))*$/u;
const account = (v) => /^(?:https?:\/\/(?:www\.)?(?:x|twitter)\.com\/|@)?(\w{1,15})\/?$/i.exec(v)?.[1], lines = (v, by = /\n/) => String(v ?? '').replace(/\r\n?/g, '\n').split(by).map(x => x.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim()).filter(Boolean), once = (list, key) => [...new Map(list.map(x => [key(x).toLowerCase(), x])).values()];
// d: { accounts, topics, rivals, voice }, each a text with one on each line, and { morning, evening }. A word such as OR or -from: has a meaning in a search, so topics are written in small letters, and signs are refused
export function saveReading(b, d, user) {
  const no = (box, error) => ({ error, box }), typed = { accounts: lines(d.accounts, /[\n,]/), topics: lines(d.topics), rivals: lines(d.rivals) }, { most } = X, voice = String(d.voice ?? '').replace(/\r\n?/g, '\n').trim();
  const bad = typed.accounts.find(x => !account(x)); if (bad) return no('accounts', `"${bad.slice(0, 40)}" is not the name of an account, such as @sample.`);
  const own = typed.accounts.map(account).find(a => isOwn(b, a)); if (own) return no('accounts', `@${own} is your own account.`);
  const odd = typed.topics.find(x => x.length < 3 || x.length > 60 || !TOPIC.test(x)); if (odd) return no('topics', `Write "${odd.slice(0, 40)}" as a few plain words, 3 to 60 letters.`);
  const rivals = typed.rivals.map(x => { const [, name, at] = /^(.*?)[,\s]*(?:@(\w{1,15}))?$/.exec(x); return { typed: x, name: name.trim(), account: at ?? null }; }), wrong = rivals.find(r => !NAME.test(r.name)); if (wrong) return no('rivals', `Write "${wrong.typed.slice(0, 40)}" as a name, and their account after it, such as: Sample Tool @sampletool`);
  const x = { accounts: once(typed.accounts.map(account), v => v), topics: once(typed.topics.map(t => t.toLowerCase()), v => v), rivals: once(rivals.map(({ name, account: at }) => ({ name, account: at })), r => r.name) };
  for (const [k, what] of [['accounts', 'accounts'], ['topics', 'topics'], ['rivals', 'competitors']]) if (x[k].length > most[k]) return no(k, `Keep to ${most[k]} ${what}.`);
  for (const [k, list] of [['accounts', 'accounts'], ['topics', 'topics'], ['rivals', 'competitors']]) if ((searchOf(b, list, x)?.length ?? 0) > X.search) return no(k, 'This is too long for one search on X. Take one out.');
  for (const [k, name] of [['morning', 'The first look'], ['evening', 'The second look']]) if (!Number.isInteger(d[k]) || d[k] < 6 || d[k] >= X.until) return no(k, `${name}: choose an hour from 6 to ${X.until - 1}.`); if (d.evening <= d.morning) return no('evening', 'The second look comes after the first.');
  if (!voice) return no('voice', 'Say how the brand answers.'); if (voice.length > X.voice) return no('voice', `Use at most ${X.voice} letters.`);
  keep(b, { x: { ...kept(b).x, ...x, morning: d.morning, evening: d.evening, voice } }); b.log({ userId: user.id, action: 'listener: what to read on X saved' }); return { ok: true, said: 'Saved' };
}
export function switchReading(b, on, user) {
  if (typeof on !== 'boolean') return { error: 'Choose on or off.' }; const { x } = settings(b);
  if (on) { const why = b.x.whyNot(ON_X, { tool: KEY, atMost: 10 }); if (why) return { error: why }; if (!x.accounts.length && !x.topics.length && !x.rivals.length) return { error: 'Save an account, a topic or a competitor first.' }; }
  if (on !== x.on) { keep(b, { x: { ...kept(b).x, on } }); b.log({ userId: user.id, action: `listener: reading X switched ${on ? 'on' : 'off'}` }); } return { ok: true, said: on ? 'Reading X is on' : 'Reading X is off' };
}

// Listener is switched off, so none of its jobs runs and nothing would be forgotten on time. The base calls it then, and when the app starts with Listener off. So X's words and
// who wrote them go at once. What nobody answered is over. One that was copied stays, and its writer is left alone for 7 days, as after a reply
export function switchedOff(db, { now }) {
  const run = (sql, ...a) => db.prepare(sql).run(...a);
  run(`INSERT INTO listener_quiet (author_key,until) SELECT q.author_key, MAX(r.copied_at)+? FROM listener_questions q JOIN listener_replies r ON r.question_id=q.id WHERE q.closed_at IS NULL AND q.author_key IS NOT NULL AND r.copied_at IS NOT NULL GROUP BY q.author_key
    ON CONFLICT(author_key) DO UPDATE SET until=MAX(until,excluded.until) WHERE until IS NOT NULL`, X.person);
  run(`UPDATE listener_questions SET closed_at=?, why_closed='late' WHERE found_by='x' AND closed_at IS NULL AND id IN (SELECT question_id FROM listener_replies WHERE copied_at IS NULL)`, now);
  run(`UPDATE listener_questions SET asked='', asked_deleted_at=? WHERE found_by='x' AND asked<>''`, now); run('UPDATE listener_questions SET author_key=NULL WHERE author_key IS NOT NULL'); run('DELETE FROM listener_quiet WHERE until<=?', now);
}
