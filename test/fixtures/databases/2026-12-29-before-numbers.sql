CREATE TABLE sources (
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
);
CREATE TABLE jobs (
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
  );
CREATE TABLE searches (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id       INTEGER,
    area         TEXT,
    query        TEXT,
    status       TEXT,                 -- pending|ok|error
    result_count INTEGER DEFAULT 0,
    error        TEXT,
    ts           INTEGER
  );
CREATE INDEX idx_searches_job ON searches(job_id, status);
CREATE TABLE gmaps_leads (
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
  , grade TEXT, fit_score INTEGER DEFAULT 0, priority TEXT, marketing_eligible TEXT, opportunity TEXT, grade_confidence INTEGER DEFAULT 0, grade_json TEXT DEFAULT '{}', outreach_status TEXT DEFAULT 'new', notes TEXT, contacted_at INTEGER, audit_json TEXT DEFAULT '{}', psi_json TEXT DEFAULT '{}', geo_json TEXT DEFAULT '{}', audit_status TEXT DEFAULT 'pending', tw_score INTEGER DEFAULT 0, tw_grade TEXT, tw_priority TEXT, tw_gap_json TEXT DEFAULT '[]', tw_pitch TEXT, web_kind TEXT, web_platform TEXT, web_group TEXT);
CREATE INDEX idx_gmaps_job ON gmaps_leads(job_id);
CREATE TABLE schedules (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT,
    city        TEXT,
    params_json TEXT,           -- {areas:[], queries:[], cap}
    interval_h  INTEGER,        -- hours between runs
    enabled     INTEGER DEFAULT 1,
    last_run_at INTEGER,
    next_run_at INTEGER,
    created_at  INTEGER
  );
CREATE TABLE outreach_sends (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    key     TEXT,            -- gmaps_leads.key
    email   TEXT,
    subject TEXT,
    status  TEXT,            -- sent | error | dry_run
    error   TEXT,
    ts      INTEGER
  );
CREATE INDEX idx_outreach_ts ON outreach_sends(ts);
CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT, pass_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','gtm_engineer')), active INTEGER NOT NULL DEFAULT 1, prospects INTEGER NOT NULL DEFAULT 0);
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL);
CREATE TABLE offers (id INTEGER PRIMARY KEY, name TEXT, brand TEXT, what TEXT, who TEXT, problems TEXT, claims TEXT,
  price TEXT, price_public INTEGER NOT NULL DEFAULT 0, link TEXT, cta TEXT, active INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1);
CREATE TABLE analyses (id INTEGER PRIMARY KEY, lead_key TEXT NOT NULL, offer_id INTEGER, second_offer_id INTEGER, strength TEXT, reason TEXT,
  missing_json TEXT, praise_json TEXT, complaints_json TEXT, facts_json TEXT, offer_version INTEGER, status TEXT, created_at INTEGER);
CREATE INDEX idx_analyses_lead ON analyses(lead_key);
CREATE TABLE messages (id INTEGER PRIMARY KEY, lead_key TEXT NOT NULL, analysis_id INTEGER, offer_id INTEGER,
  kind TEXT NOT NULL CHECK (kind IN ('first','followup1','followup2','followup3','reply','whatsapp')), to_email TEXT COLLATE NOCASE, subject TEXT, body TEXT,
  status TEXT NOT NULL CHECK (status IN ('draft','manual','approved','sending','sent','unsure','failed','cancelled','skipped')), test INTEGER NOT NULL DEFAULT 0, message_id TEXT, in_reply_to TEXT,
  due_at INTEGER, approved_by INTEGER, approved_at INTEGER, sent_at INTEGER, attempts INTEGER NOT NULL DEFAULT 0, next_try_at INTEGER, error TEXT,
  edited INTEGER NOT NULL DEFAULT 0, rewrites INTEGER NOT NULL DEFAULT 0, warnings_ack INTEGER NOT NULL DEFAULT 0, skip_reason TEXT, bounced_at INTEGER);
CREATE INDEX idx_messages_lead ON messages(lead_key);
CREATE INDEX idx_messages_status ON messages(status);
CREATE UNIQUE INDEX one_first_per_address ON messages(to_email) WHERE kind='first' AND test=0 AND status IN ('sending','sent','unsure');
CREATE TABLE replies (id INTEGER PRIMARY KEY, lead_key TEXT, message_id TEXT UNIQUE, in_reply_to TEXT, from_email TEXT, subject TEXT, body TEXT,
  received_at INTEGER, label TEXT, label_source TEXT, handled_at INTEGER, for_owner INTEGER NOT NULL DEFAULT 0, test INTEGER NOT NULL DEFAULT 0);
CREATE INDEX idx_replies_lead ON replies(lead_key);
CREATE TABLE dnc (id INTEGER PRIMARY KEY, email TEXT COLLATE NOCASE, phone TEXT, reason TEXT, added_by INTEGER, ts INTEGER, domain TEXT COLLATE NOCASE, email_hash TEXT);
CREATE INDEX idx_dnc_email ON dnc(email);
CREATE INDEX idx_dnc_phone ON dnc(phone);
CREATE TABLE next_steps (id INTEGER PRIMARY KEY, lead_key TEXT NOT NULL, type TEXT NOT NULL CHECK (type IN ('call','meeting','quote','other')),
  note TEXT, due_at INTEGER NOT NULL, user_id INTEGER, done_at INTEGER, created_by INTEGER);
CREATE TABLE mail_domains (domain TEXT PRIMARY KEY, result TEXT NOT NULL, checked_at INTEGER NOT NULL);
CREATE TABLE erased (key_hash TEXT PRIMARY KEY, ts INTEGER NOT NULL);
CREATE TABLE activity (id INTEGER PRIMARY KEY, user_id INTEGER, action TEXT NOT NULL, lead_key TEXT, detail_json TEXT, ts INTEGER NOT NULL);
CREATE TABLE api_usage (id INTEGER PRIMARY KEY, purpose TEXT, model TEXT, input_tokens INTEGER, output_tokens INTEGER, cost_usd REAL, ts INTEGER NOT NULL);
CREATE TRIGGER dnc_no_delete BEFORE DELETE ON dnc WHEN OLD.domain IS NOT NULL OR OLD.email_hash IS NOT NULL
  BEGIN SELECT RAISE(ABORT, 'an entry on the do-not-contact list stays there'); END;
CREATE TRIGGER dnc_no_update BEFORE UPDATE ON dnc WHEN OLD.domain IS NOT NULL OR OLD.email_hash IS NOT NULL
  BEGIN SELECT RAISE(ABORT, 'an entry on the do-not-contact list stays there'); END;
CREATE INDEX idx_gmaps_email ON gmaps_leads(email) WHERE email<>'';
CREATE TABLE poster_ideas (
  id INTEGER PRIMARY KEY, source TEXT NOT NULL CHECK (source IN ('box','changelog','pr','rbi','news')),
  ref TEXT UNIQUE,            -- where it came from, so it is saved once. Empty for the box
  title TEXT NOT NULL, body TEXT, link TEXT, happened_at INTEGER,
  state TEXT NOT NULL CHECK (state IN ('waiting','new','used','passed')), -- waiting: merged but not released
  note INTEGER NOT NULL DEFAULT 0, -- 1 when a PR carries a Community note
  added_by INTEGER, created_at INTEGER NOT NULL);
CREATE TABLE poster_rounds (
  id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('round','week')),
  started_at INTEGER NOT NULL, finished_at INTEGER, reason TEXT, failed_json TEXT);
CREATE TABLE poster_posts (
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
  owner_only TEXT, moved INTEGER NOT NULL DEFAULT 0);
CREATE TABLE poster_costs ( -- what X charged, at its list prices. No post: signing in, or looking at a profile
  id INTEGER PRIMARY KEY, at INTEGER NOT NULL, voice TEXT, post_id INTEGER, usd REAL NOT NULL);
CREATE INDEX idx_poster_costs_post ON poster_costs(post_id);
CREATE INDEX idx_poster_posts_status ON poster_posts(status);
CREATE TABLE prospects (
  id INTEGER PRIMARY KEY AUTOINCREMENT, -- never used twice, so a deleted person's log and late findings can't land on someone else
  website TEXT NOT NULL UNIQUE COLLATE NOCASE, -- the host, or host and name on a shared host
  url TEXT NOT NULL, source_url TEXT, target_url TEXT, anchor TEXT, country TEXT, last_seen TEXT, -- as Semrush gave them
  imported_by INTEGER, imported_at INTEGER NOT NULL,
  check_status TEXT NOT NULL DEFAULT 'waiting' CHECK (check_status IN ('waiting','done','by_hand')), check_code TEXT, check_note TEXT, checked_at INTEGER, pages_json TEXT,
  decision TEXT NOT NULL DEFAULT 'new' CHECK (decision IN ('new','fits','maybe','no','blocked')), grp TEXT CHECK (grp IN ('A','B','C','D')), city TEXT, note TEXT,
  reviewer INTEGER, decided_at INTEGER,
  ended TEXT CHECK (ended IN ('replied','expired')), ended_at INTEGER, bounced_at INTEGER, pitch TEXT, email_hash TEXT);
CREATE INDEX idx_prospects_decision ON prospects(decision);
CREATE TABLE prospect_findings (id INTEGER PRIMARY KEY, prospect_id INTEGER NOT NULL REFERENCES prospects(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('calendly','price','india','payment','people')), value TEXT NOT NULL, page_url TEXT NOT NULL, quote TEXT NOT NULL);
CREATE INDEX idx_prospect_findings ON prospect_findings(prospect_id);
CREATE TABLE prospect_contacts (prospect_id INTEGER PRIMARY KEY REFERENCES prospects(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE, source_url TEXT NOT NULL, found_at INTEGER NOT NULL, confirmed_by INTEGER NOT NULL,
  first_name TEXT, service TEXT, price TEXT, payment_step TEXT);
CREATE TABLE prospect_templates (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, number INTEGER NOT NULL CHECK (number IN (1,2,3)), subject TEXT NOT NULL, body TEXT NOT NULL);
CREATE TABLE prospect_emails (id INTEGER PRIMARY KEY AUTOINCREMENT, prospect_id INTEGER NOT NULL REFERENCES prospects(id) ON DELETE CASCADE,
  number INTEGER NOT NULL CHECK (number IN (1,2,3)), subject TEXT, body TEXT, -- emptied when the person's details are deleted
  status TEXT NOT NULL CHECK (status IN ('draft','approved','sent')), created_by INTEGER, approved_by INTEGER, approved_at INTEGER, copied_at INTEGER, sent_by INTEGER, sent_at INTEGER, claude_json TEXT, edited INTEGER NOT NULL DEFAULT 0,
  UNIQUE (prospect_id, number));
CREATE TABLE prospect_outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, prospect_id INTEGER NOT NULL REFERENCES prospects(id) ON DELETE CASCADE,
  email_id INTEGER REFERENCES prospect_emails(id) ON DELETE CASCADE, reply_id INTEGER REFERENCES prospect_replies(id) ON DELETE CASCADE, subject TEXT, body TEXT, -- subject and body: answers only
  state TEXT NOT NULL CHECK (state IN ('queued','sending','sent','unsure','failed')), test INTEGER NOT NULL, message_id TEXT, error TEXT, attempts INTEGER NOT NULL DEFAULT 0, next_try_at INTEGER,
  by_user INTEGER, created_at INTEGER NOT NULL, sent_at INTEGER);
CREATE UNIQUE INDEX one_real_email ON prospect_outbox(email_id) WHERE test=0 AND state<>'failed';
CREATE UNIQUE INDEX one_real_answer ON prospect_outbox(reply_id) WHERE test=0 AND state<>'failed';
CREATE UNIQUE INDEX one_test_email ON prospect_outbox(email_id) WHERE test=1 AND state IN ('queued','sending','unsure');
CREATE INDEX idx_prospect_outbox_message ON prospect_outbox(message_id);
CREATE TABLE prospect_replies (id INTEGER PRIMARY KEY AUTOINCREMENT, prospect_id INTEGER NOT NULL REFERENCES prospects(id) ON DELETE CASCADE,
  message_id TEXT NOT NULL UNIQUE, from_email TEXT NOT NULL, subject TEXT, body TEXT, received_at INTEGER NOT NULL, label TEXT NOT NULL, handled_at INTEGER, test INTEGER NOT NULL);
CREATE INDEX idx_prospect_replies ON prospect_replies(prospect_id);
CREATE INDEX idx_dnc_domain ON dnc(domain);
CREATE INDEX idx_dnc_hash ON dnc(email_hash);
CREATE TRIGGER prospects_not_blocked BEFORE INSERT ON prospects WHEN EXISTS (
  WITH RECURSIVE part(x) AS (SELECT lower(NEW.website) UNION ALL SELECT substr(x, instr(x,'.')+1) FROM part WHERE instr(x,'.')>0)
  SELECT 1 FROM part JOIN dnc ON dnc.domain=part.x)
  BEGIN SELECT RAISE(ABORT, 'on the do-not-contact list'); END;
CREATE TRIGGER prospect_contacts_insert BEFORE INSERT ON prospect_contacts
  WHEN (SELECT decision FROM prospects WHERE id=NEW.prospect_id) IS NOT 'fits' OR EXISTS (SELECT 1 FROM prospects p JOIN dnc ON dnc.domain=lower(p.website) WHERE p.id=NEW.prospect_id)
  BEGIN SELECT RAISE(ABORT, 'only after a person chose Fits, and never for someone on the do-not-contact list'); END;
CREATE TRIGGER prospect_contacts_update BEFORE UPDATE ON prospect_contacts
  WHEN (SELECT decision FROM prospects WHERE id=NEW.prospect_id) IS NOT 'fits' OR EXISTS (SELECT 1 FROM prospects p JOIN dnc ON dnc.domain=lower(p.website) WHERE p.id=NEW.prospect_id)
  BEGIN SELECT RAISE(ABORT, 'only after a person chose Fits, and never for someone on the do-not-contact list'); END;
CREATE TRIGGER prospect_emails_insert BEFORE INSERT ON prospect_emails
  WHEN (SELECT decision FROM prospects WHERE id=NEW.prospect_id) IS NOT 'fits' OR EXISTS (SELECT 1 FROM prospects p JOIN dnc ON dnc.domain=lower(p.website) WHERE p.id=NEW.prospect_id)
  BEGIN SELECT RAISE(ABORT, 'only after a person chose Fits, and never for someone on the do-not-contact list'); END;
CREATE TRIGGER prospect_emails_update BEFORE UPDATE ON prospect_emails
  WHEN NEW.body IS NOT NULL AND (SELECT decision FROM prospects WHERE id=NEW.prospect_id) IS NOT 'fits' OR NEW.body IS NOT NULL AND EXISTS (SELECT 1 FROM prospects p JOIN dnc ON dnc.domain=lower(p.website) WHERE p.id=NEW.prospect_id)
  BEGIN SELECT RAISE(ABORT, 'only after a person chose Fits, and never for someone on the do-not-contact list'); END;
CREATE TRIGGER prospects_keep_fits BEFORE UPDATE OF decision ON prospects WHEN NEW.decision<>'fits' AND EXISTS (SELECT 1 FROM prospect_contacts WHERE prospect_id=NEW.id)
  BEGIN SELECT RAISE(ABORT, 'delete the contact details first'); END;
