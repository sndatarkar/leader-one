// Leader's changes. They stand here and not in tools/leader/, because the base, Mailer and Prospector read these tables, and
// they run in their old place also when that folder can't be loaded.
import { addColumns } from './changes.mjs';

export const changes = [
  { n: 1, name: 'tables up to December 2026', up: tablesOf2026 },
  { n: 2, name: 'finds that are not a fit', up: (db) => addColumns(db, 'gmaps_leads', [['not_fit_at', 'INTEGER']]) }, // not a status: nobody talked to them
  // Whether a find's own website could be read, and what a person found when it couldn't. The states are in base/site-checks.mjs
  { n: 3, name: 'websites a person has to look at', up: (db) => db.exec(`CREATE TABLE IF NOT EXISTS site_checks (key TEXT PRIMARY KEY REFERENCES gmaps_leads(key) ON DELETE CASCADE, website TEXT NOT NULL, state TEXT NOT NULL, reason TEXT,
    tries INTEGER NOT NULL DEFAULT 0, first_at INTEGER, last_at INTEGER, next_at INTEGER, person_at INTEGER, lines TEXT, user_id INTEGER, chosen_at INTEGER)`) },
  { n: 4, name: 'review history', up: reviewHistory },
  { n: 5, name: 'when a website was read', up: (db) => addColumns(db, 'gmaps_leads', [['contacts_at', 'INTEGER']]) }, // the last time it answered. Empty: never, or before this change
  // One score for each find and brand, with its parts. need: decides between two equal ones. may: it can give the brand's label.
  // And the brands a person chose for a find, which stand above every score. [] means none
  { n: 6, name: 'scores for each brand, and labels', up: (db) => db.exec(`CREATE TABLE IF NOT EXISTS lead_scores (key TEXT NOT NULL REFERENCES gmaps_leads(key) ON DELETE CASCADE, brand_id INTEGER NOT NULL, score INTEGER, checked REAL NOT NULL,
    need REAL NOT NULL, may INTEGER NOT NULL, parts_json TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (key, brand_id)) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS lead_labels (key TEXT PRIMARY KEY REFERENCES gmaps_leads(key) ON DELETE CASCADE, brands TEXT NOT NULL, user_id INTEGER, at INTEGER NOT NULL)`) },
];

// One line a day for each find: what Google showed about its reviews. day: midnight in India. The count we knew is the first line,
// so growth can be seen at the next search. It may come from another branch that joined the find, so a count that falls says nothing
function reviewHistory(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS review_counts (key TEXT NOT NULL REFERENCES gmaps_leads(key) ON DELETE CASCADE, day INTEGER NOT NULL, count INTEGER NOT NULL, stars REAL, by_star TEXT, newest INTEGER, PRIMARY KEY (key, day));
    INSERT INTO review_counts (key,day,count,stars) SELECT key, CAST((last_seen+19800000)/86400000 AS INTEGER)*86400000-19800000, review_count, NULLIF(rating,0) FROM gmaps_leads WHERE review_count>0 AND last_seen>0 AND key NOT LIKE 'customer:%'`);
}

// Has shipped: never edit it, add another change. It also brings every older database up to date, so it looks before it adds.
function tablesOf2026(db) {
  // the backlinks list, from before Google Maps
  db.exec(`CREATE TABLE IF NOT EXISTS sources (
  key        TEXT PRIMARY KEY,   -- domain (website) or full url (social)
  source_url TEXT,               -- representative source page
  domain     TEXT,
  type       TEXT,
  links_to   TEXT,
  anchor     TEXT,
  ascore     INTEGER,
  name       TEXT,
  company    TEXT,
  title      TEXT,
  emails     TEXT,
  phones     TEXT,
  socials    TEXT,
  status     TEXT,               -- pending | ok | no_contact | error | skipped_social
  note       TEXT,
  ts         INTEGER
);`);

  db.exec(`CREATE TABLE IF NOT EXISTS jobs (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    source       TEXT,                 -- 'google_maps'
    city         TEXT,
    params_json  TEXT,                 -- {areas:[], queries:[], cap}
    status       TEXT,                 -- queued|running|done|error|stopped
    total_cells  INTEGER DEFAULT 0,
    done_cells   INTEGER DEFAULT 0,
    raw_results  INTEGER DEFAULT 0,    -- businesses returned across cells (pre-dedup)
    unique_leads INTEGER DEFAULT 0,
    duplicates   INTEGER DEFAULT 0,
    errors       INTEGER DEFAULT 0,
    started_at   INTEGER,
    completed_at INTEGER
  );`);

  db.exec(`CREATE TABLE IF NOT EXISTS searches (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id       INTEGER,
    area         TEXT,
    query        TEXT,
    status       TEXT,                 -- pending|ok|error
    result_count INTEGER DEFAULT 0,
    error        TEXT,
    ts           INTEGER
  );`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_searches_job ON searches(job_id, status);`);

  db.exec(`CREATE TABLE IF NOT EXISTS gmaps_leads (
    key           TEXT PRIMARY KEY,    -- place_id || cid || maps_url (stable id)
    job_id        INTEGER,
    name          TEXT,
    maps_url      TEXT,
    place_id      TEXT,
    cid           TEXT,
    address       TEXT,
    locality      TEXT,
    lat           REAL,
    lng           REAL,
    phone         TEXT,
    website       TEXT,
    category      TEXT,
    rating        REAL,
    review_count  INTEGER DEFAULT 0,
    hours_json    TEXT,
    description   TEXT,
    services_json TEXT,
    doctor_name   TEXT,
    socials_json  TEXT DEFAULT '{}',
    email         TEXT,
    booking_link  TEXT,
    whatsapp      TEXT,
    branch_count  INTEGER DEFAULT 1,
    -- discovery attribution (dedup keeps ONE row, records reach)
    areas_json    TEXT DEFAULT '{}',   -- {area: count}
    queries_json  TEXT DEFAULT '{}',   -- {query: count}
    found_count   INTEGER DEFAULT 0,   -- how many cells found it
    first_seen    INTEGER,
    last_seen     INTEGER,
    -- enrichment flags: YES | NO | UNKNOWN
    has_website   TEXT DEFAULT 'UNKNOWN',
    has_phone     TEXT DEFAULT 'UNKNOWN',
    has_email     TEXT DEFAULT 'UNKNOWN',
    has_social    TEXT DEFAULT 'UNKNOWN',
    has_booking   TEXT DEFAULT 'UNKNOWN',
    has_whatsapp  TEXT DEFAULT 'UNKNOWN',
    -- scoring
    score         INTEGER DEFAULT 0,
    score_reasons_json TEXT DEFAULT '[]',
    enrich_status TEXT DEFAULT 'pending', -- pending|ok|no_contact|error|skipped
    status        TEXT DEFAULT 'ok',
    note          TEXT,
    ts            INTEGER
  );`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_gmaps_job ON gmaps_leads(job_id);`);

  // columns added after the table first shipped
  addColumns(db, 'gmaps_leads', [
    ['grade', 'TEXT'], ['fit_score', 'INTEGER DEFAULT 0'], ['priority', 'TEXT'],
    ['marketing_eligible', 'TEXT'], ['opportunity', 'TEXT'],
    ['grade_confidence', 'INTEGER DEFAULT 0'], ['grade_json', "TEXT DEFAULT '{}'"],
    // outreach workflow (CRM-lite): pipeline state + notes per lead
    ['outreach_status', "TEXT DEFAULT 'new'"], ['notes', 'TEXT'], ['contacted_at', 'INTEGER'],
    // timewheel audit/grading (home audits, cloud consumes for pitch generation)
    ['audit_json', "TEXT DEFAULT '{}'"], ['psi_json', "TEXT DEFAULT '{}'"],
    ['geo_json', "TEXT DEFAULT '{}'"], ['audit_status', "TEXT DEFAULT 'pending'"],
    ['tw_score', 'INTEGER DEFAULT 0'], ['tw_grade', 'TEXT'], ['tw_priority', 'TEXT'],
    ['tw_gap_json', "TEXT DEFAULT '[]'"], ['tw_pitch', 'TEXT'],
    // website segment: own | free_site | none ; platform = service or real host ; group = social|free_builder|directory
    ['web_kind', 'TEXT'], ['web_platform', 'TEXT'], ['web_group', 'TEXT'],
  ]);

  // auto-schedule table
  db.exec(`CREATE TABLE IF NOT EXISTS schedules (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT,
    city        TEXT,
    params_json TEXT,           -- {areas:[], queries:[], cap}
    interval_h  INTEGER,        -- hours between runs
    enabled     INTEGER DEFAULT 1,
    last_run_at INTEGER,
    next_run_at INTEGER,
    created_at  INTEGER
  )`);

  // cold-email outreach send log — one row per attempted send (idempotency + daily cap + ramp)
  db.exec(`CREATE TABLE IF NOT EXISTS outreach_sends (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    key     TEXT,            -- gmaps_leads.key
    email   TEXT,
    subject TEXT,
    status  TEXT,            -- sent | error | dry_run
    error   TEXT,
    ts      INTEGER
  )`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_outreach_ts ON outreach_sends(ts)`);
}
