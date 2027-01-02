// Creater's tables, what the database itself refuses, and what happens when an old backup is put back.
// Every line has a brand and keeps it. A link between two lines carries the brand too, so the database refuses one between two brands.
const refuse = (name, table, when, why, event = 'UPDATE') => `CREATE TRIGGER IF NOT EXISTS creater_${name} BEFORE ${event} ON creater_${table} WHEN ${when} BEGIN SELECT RAISE(ABORT, '${why}'); END;`;
const moved = (...cols) => cols.map(c => `NEW.${c} IS NOT OLD.${c}`).join(' OR ');
// Never write OR REPLACE in this tool. It takes the old line away without a word to a guard that watches DELETE. A number that is there is refused before, but by its brand and address, or brand and
// start, a guard can't tell it from a wanted ON CONFLICT … DO UPDATE, which stays allowed for brands, shifts and pages
const again = (table) => refuse(`${table}_again`, table, `EXISTS (SELECT 1 FROM creater_${table} WHERE id=NEW.id)`, 'this number is in use, and its line has to stay', 'INSERT');
// A problem with one of these states may hold a person's yes that still counts
const HELD = `('approved','looking','failed')`, YES = moved('approved_by', 'approved_at', 'print');
const locked = (name, event, row, more = '') => refuse(`words_${name}`, 'problem_pages', `${more}EXISTS (SELECT 1 FROM creater_problems WHERE id=${row}.problem_id AND (state IN ('approved','looking') OR (state='failed' AND approved_by IS NOT NULL)))`, 'the words and pages of an approved problem are not changed', event);

// States are checked in code. The guards read them so that a word they don't know gets nothing: it may hold no approval, and only the form todo needs none
export const changes = [{ n: 1, name: 'websites', up(db) {
  // right_at: when the owner called "About the brand" right. on_at: empty is off. sitemap_at: when the sitemap was last read whole. from_min, to_min: minutes since midnight in India
  // facts_json: what code read on the page. print: a fingerprint of its text. judged_print: the one Claude last judged
  // problems.print: a fingerprint of all its new words, the ones the owner said yes to. said_at: when the owner said "It's on the website". page_print: the page's fingerprint when the problem was found there
  // WITHOUT ROWID: a brand without a number would get the next free one, so one brand's website would be the other's. And UPDATE OR REPLACE could use the hidden number to push out a line of an approved problem
  // No DEFAULT for a word that can't be empty: OR REPLACE would put it in place of an empty one after the guards looked
  db.exec(`CREATE TABLE IF NOT EXISTS creater_brands (brand_id INTEGER NOT NULL PRIMARY KEY REFERENCES brands(id), website TEXT, only_json TEXT, leave_json TEXT, about_json TEXT, right_at INTEGER, right_by INTEGER, on_at INTEGER, days_json TEXT, from_min INTEGER, to_min INTEGER, runs INTEGER, checks INTEGER, sitemap_at INTEGER) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS creater_shifts (id INTEGER PRIMARY KEY AUTOINCREMENT, brand_id INTEGER NOT NULL REFERENCES brands(id), start_at INTEGER NOT NULL, end_at INTEGER NOT NULL, opened_at INTEGER, closed_at INTEGER, state TEXT NOT NULL, report_json TEXT, UNIQUE (brand_id, start_at));
    CREATE TABLE IF NOT EXISTS creater_pages (id INTEGER PRIMARY KEY AUTOINCREMENT, brand_id INTEGER NOT NULL REFERENCES brands(id), url TEXT NOT NULL, found_in TEXT NOT NULL, state TEXT NOT NULL, code INTEGER, facts_json TEXT, print TEXT,
      first_at INTEGER NOT NULL, read_at INTEGER, judged_print TEXT, UNIQUE (brand_id, id), UNIQUE (brand_id, url));
    CREATE TABLE IF NOT EXISTS creater_problems (id INTEGER PRIMARY KEY AUTOINCREMENT, brand_id INTEGER NOT NULL REFERENCES brands(id), kind TEXT NOT NULL, key TEXT NOT NULL, form TEXT NOT NULL, level TEXT NOT NULL, rank INTEGER NOT NULL, what TEXT NOT NULL, todo TEXT, state TEXT NOT NULL, made_by TEXT NOT NULL,
      print TEXT, approved_by INTEGER REFERENCES users(id), approved_at INTEGER, said_at INTEGER, next_look_at INTEGER, later_until INTEGER, no_at INTEGER, first_at INTEGER NOT NULL, seen_at INTEGER NOT NULL, UNIQUE (brand_id, id), UNIQUE (brand_id, kind, key));
    CREATE TABLE IF NOT EXISTS creater_problem_pages (brand_id INTEGER NOT NULL, problem_id INTEGER NOT NULL, page_id INTEGER NOT NULL, proof TEXT, now_text TEXT, new_text TEXT, live_text TEXT, page_print TEXT, gone_at INTEGER, PRIMARY KEY (problem_id, page_id),
      FOREIGN KEY (brand_id, problem_id) REFERENCES creater_problems (brand_id, id), FOREIGN KEY (brand_id, page_id) REFERENCES creater_pages (brand_id, id)) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS creater_steps (id INTEGER PRIMARY KEY AUTOINCREMENT, brand_id INTEGER NOT NULL REFERENCES brands(id), problem_id INTEGER, at INTEGER NOT NULL, what TEXT NOT NULL, detail_json TEXT, user_id INTEGER, FOREIGN KEY (brand_id, problem_id) REFERENCES creater_problems (brand_id, id));
    CREATE INDEX IF NOT EXISTS idx_creater_steps ON creater_steps(brand_id, problem_id); CREATE INDEX IF NOT EXISTS idx_creater_page_problems ON creater_problem_pages(brand_id, page_id); CREATE INDEX IF NOT EXISTS idx_creater_pages_next ON creater_pages(brand_id, read_at);
    ${refuse('brands_stay', 'brands', moved('brand_id'), 'a line never changes its brand')}
    ${refuse('shifts_stay', 'shifts', moved('id', 'brand_id', 'start_at'), 'a shift stays with its brand and its start')} ${again('shifts')}
    ${refuse('pages_stay', 'pages', moved('id', 'brand_id', 'url'), 'a page stays with its brand and its address')} ${again('pages')}
    ${['brands', 'shifts', 'pages'].map(t => refuse(`${t}_gone`, t, '1', 'this line stays: nothing is deleted here', 'DELETE')).join(' ')}
    ${refuse('problems_stay', 'problems', moved('id', 'brand_id', 'kind', 'key'), 'a problem stays with its brand and is never moved')}
    ${refuse('problems_gone', 'problems', '1', 'a problem stays: it can only get another state', 'DELETE')}
    ${refuse('problems_again', 'problems', 'EXISTS (SELECT 1 FROM creater_problems WHERE id=NEW.id OR (brand_id=NEW.brand_id AND kind=NEW.kind AND key=NEW.key))', 'this problem is there already, and has to stay', 'INSERT')}
    ${refuse('problems_new', 'problems', `NEW.state IN ('approved','looking') OR NEW.approved_by IS NOT NULL OR NEW.approved_at IS NOT NULL`, 'a new problem was not approved by a person yet', 'INSERT')}
    ${refuse('approved', 'problems', `(NEW.state='approved' OR (NEW.state='looking' AND NEW.form<>'todo')) AND (NEW.approved_by IS NULL OR NEW.approved_at IS NULL OR COALESCE(NEW.print,'')='')`, 'these words were not approved by a person')}
    ${refuse('approval_stays', 'problems', `(OLD.state IN ('approved','looking') AND NEW.state IN ('approved','looking','failed','fixed') AND (${YES})) OR (OLD.state='failed' AND OLD.approved_by IS NOT NULL AND NEW.state IN ${HELD} AND (${YES}))`, 'what was approved stays as it is: take the approval away first')}
    ${refuse('approval_ends', 'problems', `NEW.state NOT IN ('approved','looking','failed','fixed') AND (NEW.approved_by IS NOT NULL OR NEW.approved_at IS NOT NULL)`, 'this state can not stay approved: empty the approval with it')}
    ${refuse('approval_old', 'problems', `OLD.state NOT IN ${HELD} AND NEW.state IN ${HELD} AND (OLD.approved_by IS NOT NULL OR OLD.approved_at IS NOT NULL)`, 'the words may have changed since they were approved: empty the old approval first')}
    ${refuse('form_stays', 'problems', `NEW.state IN ${HELD} AND (${moved('form')})`, 'new words or a To do: that is settled before it is approved or looked for')}
    ${refuse('problem_pages_stay', 'problem_pages', moved('brand_id', 'problem_id', 'page_id'), 'this line stays with its brand, its problem and its page')}
    ${locked('new', 'INSERT', 'NEW')} ${locked('stay', 'UPDATE', 'OLD', 'NEW.new_text IS NOT OLD.new_text AND ')} ${locked('gone', 'DELETE', 'OLD')}
    ${refuse('steps_stay', 'steps', '1', 'the steps of a brand stay as they were written')} ${refuse('steps_gone', 'steps', '1', 'steps stay', 'DELETE')} ${again('steps')}`);
} }];

const add = (db, { brandId, problemId = null, at, what, detail = null, userId = null }) => db.prepare('INSERT INTO creater_steps (brand_id,problem_id,at,what,detail_json,user_id) VALUES (?,?,?,?,?,?)').run(brandId, problemId, at, what, detail === null ? null : JSON.stringify(detail), userId);
// One step of a problem, or of the brand itself without problemId. Nobody can change it later
export const step = (b, { brandId, problemId, what, detail, user }) => void add(b.db, { brandId, problemId, at: b.now(), what, detail, userId: user?.id });

// An old copy doesn't know what was done since. So a person says yes again, the live pages are looked at now, and nothing starts by itself. Gives back how many approvals were taken away
export function restored(db, { from = null, now = 0 } = {}) {
  const approved = db.prepare(`SELECT id, brand_id FROM creater_problems WHERE state='approved'`).all();
  for (const p of approved) { db.prepare(`UPDATE creater_problems SET state='ready', approved_by=NULL, approved_at=NULL, print=NULL WHERE id=?`).run(p.id); add(db, { brandId: p.brand_id, problemId: p.id, at: now, what: 'Approval taken back', detail: from }); }
  db.prepare(`UPDATE creater_problems SET next_look_at=? WHERE state='looking'`).run(now); db.prepare('UPDATE creater_brands SET on_at=NULL').run();
  db.prepare(`UPDATE creater_shifts SET state='missed', closed_at=? WHERE state='open'`).run(now); return approved.length;
}
