// The base's own tables. They come after Mailer's, which still holds the people, the settings and the do-not-contact list.
import { up as agentTables } from './agents/tables.mjs';
import { addColumns, refuseBlocked } from './changes.mjs';

export const changes = [{ n: 1, name: 'who may open a tool, and when its jobs ran', up(db) {
  db.exec(`
    CREATE TABLE tool_access (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, tool TEXT NOT NULL, PRIMARY KEY (user_id, tool));
    CREATE TABLE job_runs (tool TEXT NOT NULL, job TEXT NOT NULL, last_at INTEGER NOT NULL, ok INTEGER NOT NULL, error TEXT, PRIMARY KEY (tool, job));

    INSERT INTO tool_access (user_id, tool) SELECT id, 'prospector' FROM users WHERE prospects=1;
    -- Until step 16 the old column is what gets written, and the database copies it. So it also holds when the version
    -- before this one runs for a while: nobody whose access was taken away there gets it back here
    CREATE TRIGGER prospector_access_changed AFTER UPDATE OF prospects ON users BEGIN
      DELETE FROM tool_access WHERE user_id=new.id AND tool='prospector';
      INSERT INTO tool_access (user_id, tool) SELECT new.id, 'prospector' WHERE new.prospects=1;
    END;
    CREATE TRIGGER prospector_access_added AFTER INSERT ON users WHEN new.prospects=1 BEGIN
      INSERT INTO tool_access (user_id, tool) VALUES (new.id, 'prospector');
    END;
  `);
} }];

// The two brands as they are in the code today. What is still in a tool's settings is read from there: see brands.mjs
const BRANDS = [
  { id: 1, name: 'Rajmudra Media', city: 'Nagpur', languages: ['en', 'hi', 'mr'], mailbox: 'mailer', calls: true, quotes: true, prices: [],
    colours: { ink: '#1E120C', soft: '#5B4A41', main: '#FE5100', link: '#C23400', paper: '#FFF8EE', line: '#EADFD2', strip: ['#FE5100', '#FFB800', '#E8186D', '#008A7B'] }, logo: 'outreach/brand/logo.png', mark: 'outreach/brand/seal.png' },
  { id: 2, name: 'Meeticulous', city: 'Nagpur', languages: ['en'], mailbox: 'prospector', calls: false, quotes: false, prices: [],
    colours: { ink: '#2B0A14', soft: '#6B524F', main: '#960D32', link: '#960D32', paper: '#FBF5F3', line: '#EBDCD9', strip: ['#960D32', '#E0506F', '#FF9FB0', '#FFE4EA'] }, logo: 'https://meeticulous.com/images/email/meeticulous-wordmark-full-color.png', mark: 'https://meeticulous.com/brand/ds/06-favicon/android-chrome-512x512.png' },
];

// Two website names belong together when they are the same, or one is part of the other. part: a name, and all it is part of.
// me: what the end of a name inside it looks like, worked out once, because a list of thousands is compared with it
const PART = (site) => `WITH RECURSIVE part(x) AS (SELECT ${site} UNION ALL SELECT substr(x,instr(x,'.')+1) FROM part WHERE instr(x,'.')>0),
      me(n,inside,mail) AS MATERIALIZED (SELECT -length(${site})-1, '.'||${site}, '@'||${site})`;
// The customers a website belongs to, by their own website or an email address at it
const AT_SITE = (site) => `id IN (${PART(site)}
      SELECT id FROM me CROSS JOIN customers WHERE site IN (SELECT x FROM part) OR substr(site,n)=inside
      UNION ALL SELECT customer_id FROM me CROSS JOIN customer_contacts WHERE kind='email' AND (substr(same,n) IN (mail,inside) OR ${at('same')} IN (SELECT x FROM part)))`;
const at = (email) => `substr(${email},instr(${email},'@')+1)`, REAL = `reason IS NOT 'Email bounced'`; // a bounce stops an address, not a customer
// The site itself and what it is part of are looked up. Only the names inside it need a walk through the list
const SITE_BLOCKED = (site) => `EXISTS (${PART(site)}
  SELECT 1 FROM part WHERE EXISTS (SELECT 1 FROM dnc WHERE domain=x AND ${REAL}) OR EXISTS (SELECT 1 FROM never_sites WHERE website=x)
  UNION ALL SELECT 1 FROM me CROSS JOIN dnc WHERE domain IS NOT NULL AND substr(domain,n)=inside COLLATE NOCASE AND ${REAL} UNION ALL SELECT 1 FROM me CROSS JOIN never_sites WHERE substr(website,n)=inside)`;
const NOW = `CAST(strftime('%s','now') AS INTEGER)*1000`, group = (row) => `(id=COALESCE(${row}.joined_to,${row}.id) OR joined_to=COALESCE(${row}.joined_to,${row}.id))`;
const twice = (events, make) => events.map(make).join('\n');

const SHARED = `
ALTER TABLE tool_access ADD COLUMN "on" INTEGER NOT NULL DEFAULT 1;

CREATE TABLE brands (id INTEGER PRIMARY KEY, name TEXT NOT NULL, profile_json TEXT NOT NULL);

-- tool: where the entry came from. An entry from a tool that only some people may open is seen only by them
CREATE TABLE customers (id INTEGER PRIMARY KEY AUTOINCREMENT, -- never used twice, so nothing of an erased person lands on someone else
  name TEXT NOT NULL, kind TEXT, area TEXT, address TEXT, city TEXT, state TEXT, website TEXT, site TEXT, -- site: the website in the form it is compared in
  language TEXT, gstin TEXT, billing_address TEXT, place_key TEXT UNIQUE, facts_json TEXT NOT NULL DEFAULT '{}',
  joined_to INTEGER REFERENCES customers(id) ON DELETE SET NULL, never_at INTEGER, tool TEXT NOT NULL, added_at INTEGER NOT NULL, added_by INTEGER);
CREATE INDEX idx_customers_joined ON customers(joined_to); CREATE INDEX idx_customers_site ON customers(site);
CREATE TABLE customer_contacts (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, value TEXT NOT NULL, same TEXT NOT NULL, -- same: the last 10 digits, or small letters
  person TEXT, wrong_at INTEGER, tool TEXT NOT NULL, added_at INTEGER NOT NULL, UNIQUE (customer_id, kind, same));
CREATE INDEX idx_customer_contacts_same ON customer_contacts(same);
CREATE TABLE customer_brands (customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE, brand_id INTEGER NOT NULL REFERENCES brands(id),
  status TEXT NOT NULL DEFAULT 'new', changed_at INTEGER NOT NULL, emails_stopped_at INTEGER, emails_stopped_why TEXT, PRIMARY KEY (customer_id, brand_id));
-- seen: the status the old tool had when it was last read
CREATE TABLE customer_sources (tool TEXT NOT NULL, ref TEXT NOT NULL, customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE, seen TEXT, PRIMARY KEY (tool, ref));
CREATE INDEX idx_customer_sources ON customer_sources(customer_id);
CREATE TABLE customer_apart (a INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE, b INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE, at INTEGER NOT NULL, user_id INTEGER, PRIMARY KEY (a, b)); -- a person said: these two are different. The lower number first
CREATE INDEX idx_customer_apart ON customer_apart(b);
CREATE TABLE customer_numbers (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE, what TEXT NOT NULL, value NOT NULL, source TEXT, at INTEGER NOT NULL);
CREATE INDEX idx_customer_numbers ON customer_numbers(customer_id);
-- what a person blocked by hand and may allow again. website: a website, or a private number or address in its scrambled form
CREATE TABLE never_sites (website TEXT PRIMARY KEY, customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL, at INTEGER NOT NULL, user_id INTEGER);
CREATE INDEX idx_never_sites ON never_sites(customer_id);
CREATE TABLE history (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, tool TEXT NOT NULL, brand_id INTEGER, customer_id INTEGER REFERENCES customers(id) ON DELETE CASCADE, user_id INTEGER,
  what TEXT NOT NULL, text TEXT, said TEXT, language TEXT, amount_paise INTEGER, test INTEGER NOT NULL DEFAULT 0, undone_at INTEGER);
CREATE INDEX idx_history_customer ON history(customer_id); CREATE INDEX idx_history_at ON history(at);
CREATE TABLE next_actions (id INTEGER PRIMARY KEY AUTOINCREMENT, tool TEXT NOT NULL, type TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '', customer_id INTEGER REFERENCES customers(id) ON DELETE CASCADE, brand_id INTEGER,
  line TEXT, note TEXT, fill_json TEXT NOT NULL DEFAULT '{}', due_at INTEGER NOT NULL, "when" TEXT NOT NULL, user_id INTEGER, made_at INTEGER NOT NULL, done_at INTEGER, done_how TEXT, done_by INTEGER);
CREATE UNIQUE INDEX one_open_step ON next_actions(COALESCE(customer_id,0), COALESCE(brand_id,0), tool, type, ref) WHERE done_at IS NULL;

-- ---- people we must never contact: marked by the database, whoever writes the line ----
${twice(['INSERT', 'UPDATE'], e => `CREATE TRIGGER dnc_marks_customers_${e.toLowerCase()} AFTER ${e} ON dnc WHEN NEW.${REAL} BEGIN
  UPDATE customers SET never_at=COALESCE(NEW.ts,${NOW}) WHERE never_at IS NULL AND id IN (SELECT customer_id FROM customer_contacts WHERE (kind='email' AND same=lower(NEW.email)) OR (kind<>'email' AND same=NEW.phone AND length(same)=10 AND wrong_at IS NULL));
  UPDATE customers SET never_at=COALESCE(NEW.ts,${NOW}) WHERE never_at IS NULL AND NEW.domain IS NOT NULL AND ${AT_SITE('lower(NEW.domain)')};
END;`)}
CREATE TRIGGER dnc_marks_bounced AFTER INSERT ON dnc WHEN NEW.reason='Email bounced' BEGIN
  UPDATE customer_contacts SET wrong_at=COALESCE(NEW.ts,${NOW}) WHERE kind='email' AND same=lower(NEW.email) AND wrong_at IS NULL;
END;
CREATE TRIGGER never_sites_mark_customers AFTER INSERT ON never_sites BEGIN
  UPDATE customers SET never_at=NEW.at WHERE never_at IS NULL AND ${AT_SITE('NEW.website')};
END;
${twice([['added', 'INSERT'], ['changed', 'UPDATE OF kind, same, customer_id, wrong_at']], ([name, e]) => `CREATE TRIGGER contacts_${name} AFTER ${e} ON customer_contacts BEGIN
  UPDATE customers SET never_at=${NOW} WHERE id=NEW.customer_id AND never_at IS NULL AND CASE WHEN NEW.kind='email'
    THEN EXISTS (SELECT 1 FROM dnc WHERE email=NEW.same AND ${REAL}) OR (${SITE_BLOCKED(at('NEW.same'))}) ELSE NEW.wrong_at IS NULL AND length(NEW.same)=10 AND EXISTS (SELECT 1 FROM dnc WHERE phone=NEW.same AND ${REAL}) END;
END;`)}
-- an address that bounced before
CREATE TRIGGER contacts_bounced AFTER INSERT ON customer_contacts WHEN NEW.kind='email' AND NEW.wrong_at IS NULL AND EXISTS (SELECT 1 FROM dnc WHERE email=NEW.same AND reason='Email bounced') BEGIN
  UPDATE customer_contacts SET wrong_at=${NOW} WHERE id=NEW.id;
END;
${twice([['added', 'INSERT'], ['site_changed', 'UPDATE OF site']], ([name, e]) => `CREATE TRIGGER customers_${name} AFTER ${e} ON customers WHEN NEW.site IS NOT NULL AND NEW.never_at IS NULL BEGIN
  UPDATE customers SET never_at=${NOW} WHERE id=NEW.id AND (${SITE_BLOCKED('NEW.site')});
END;`)}
-- all entries of one customer are blocked together, and their open steps close
${twice([['added', 'INSERT', 'NEW.never_at IS NOT NULL'], ['changed', 'UPDATE OF never_at, joined_to', '(NEW.never_at IS NOT NULL AND OLD.never_at IS NULL) OR (NEW.joined_to IS NOT OLD.joined_to AND NEW.joined_to IS NOT NULL)']], ([name, e, when]) => `CREATE TRIGGER never_together_${name} AFTER ${e} ON customers WHEN ${when} BEGIN
  UPDATE customers SET never_at=(SELECT MIN(never_at) FROM customers WHERE ${group('NEW')}) WHERE never_at IS NULL AND ${group('NEW')};
  UPDATE next_actions SET done_at=${NOW}, done_how='never contact' WHERE done_at IS NULL AND customer_id IN (SELECT id FROM customers WHERE never_at IS NOT NULL AND ${group('NEW')});
END;`)}

-- ---- what the database refuses ----
${twice(['INSERT', 'UPDATE'], e => `CREATE TRIGGER next_actions_${e.toLowerCase()} BEFORE ${e} ON next_actions WHEN NEW.done_at IS NULL BEGIN
  SELECT RAISE(ABORT, 'a step needs a customer') WHERE NEW.customer_id IS NULL AND NEW.type<>'idea';
  SELECT RAISE(ABORT, 'this customer is on the never contact list') WHERE EXISTS (SELECT 1 FROM customers WHERE id=NEW.customer_id AND never_at IS NOT NULL);
END;`)}
CREATE TRIGGER customers_join BEFORE UPDATE OF joined_to ON customers WHEN NEW.joined_to IS NOT NULL AND (NEW.joined_to=NEW.id OR EXISTS (SELECT 1 FROM customers WHERE joined_to=NEW.id) OR (SELECT joined_to FROM customers WHERE id=NEW.joined_to) IS NOT NULL)
  BEGIN SELECT RAISE(ABORT, 'a customer is joined to one that is not joined itself'); END;
CREATE TRIGGER history_stays BEFORE UPDATE ON history WHEN ${['id', 'at', 'tool', 'brand_id', 'customer_id', 'user_id', 'what', 'text', 'said', 'language', 'amount_paise', 'test'].map(c => `NEW.${c} IS NOT OLD.${c}`).join(' OR ')}
  BEGIN SELECT RAISE(ABORT, 'history is not rewritten'); END;
-- only erasing the person takes lines away. Then the customer is already gone
CREATE TRIGGER history_kept BEFORE DELETE ON history WHEN OLD.customer_id IS NULL OR EXISTS (SELECT 1 FROM customers WHERE id=OLD.customer_id)
  BEGIN SELECT RAISE(ABORT, 'history is not deleted'); END;
CREATE TRIGGER customer_numbers_stay BEFORE UPDATE ON customer_numbers BEGIN SELECT RAISE(ABORT, 'numbers are added, never changed'); END;

-- ---- what Prospector deletes is deleted here in the same step, also by an older version ----
-- (someone who no longer fits stays, if anything was written about them here)
${twice([['contact_deleted', 'DELETE ON prospect_contacts', 'OLD.prospect_id'], ['deleted', 'DELETE ON prospects', 'OLD.id', '', ' OR site=OLD.website'], ['not_fit', `UPDATE OF decision ON prospects WHEN OLD.decision='fits' AND NEW.decision<>'fits'`, 'OLD.id', ` AND (NEW.decision='blocked' OR (id NOT IN (SELECT customer_id FROM history WHERE customer_id IS NOT NULL) AND id NOT IN (SELECT customer_id FROM next_actions WHERE customer_id IS NOT NULL)))`]], ([name, e, id, more = '', or = '']) => `CREATE TRIGGER prospector_${name} AFTER ${e} BEGIN
  DELETE FROM customers WHERE tool='prospector' AND (id IN (SELECT customer_id FROM customer_sources WHERE tool='prospector' AND ref=CAST(${id} AS TEXT))${or})${more};
END;`)}
CREATE TRIGGER prospector_new_address AFTER UPDATE OF email ON prospect_contacts WHEN NEW.email<>OLD.email BEGIN
  DELETE FROM customer_contacts WHERE tool='prospector' AND kind='email' AND same=lower(OLD.email) AND customer_id IN (SELECT customer_id FROM customer_sources WHERE tool='prospector' AND ref=CAST(OLD.prospect_id AS TEXT));
END;
`;

changes.push({ n: 2, name: 'customers, brands, history and next steps', up(db) {
  db.exec(SHARED);
  const add = db.prepare('INSERT INTO brands (id,name,profile_json) VALUES (?,?,?)');
  for (const { id, name, ...profile } of BRANDS) add.run(id, name, JSON.stringify(profile));
} });

// What Poster needs to know about its brand. It stood in Poster's code and in its settings until step 6
const BRAND_RULES = `Speak as Meeticulous, "we".
Short, plain and human, with dry wit. Mostly English. No forced Hinglish, buzzwords, hashtags or em dashes.
The humour is aimed at the situation, never at hosts or guests.
Never attack a competitor. Never claim results or customers without proof.`;
// Starter's fee changed on 25 December 2026. Settings saved before that still hold the old line, so it is swapped once
const OLD_FEES = 'Gateway charges and taxes are separate on appointments.';
const FEES = "On appointments, Starter's 9% covers the payment charge, GST, TDS and TCS, with a PAN on file. On Pro, the payment charge and any TDS and TCS come off the payout.";
const FACTS = `Meeticulous is paid appointment booking for independent professionals in India.
Starter is free and takes 9% of appointments.
Pro is ₹1,199 a year or ₹199 a month and takes 0% of appointments.
Products, courses and memberships are 12% on Starter and 6% on Pro.
${FEES}
Never write "0% commission" without "on appointments with Pro".
Correct in December 2026. Check meeticulous.com/pricing before using a price.`;
// three for each round of the day, in order: 9, 11, 13, 15, 17, 19, 21
const SEARCHES = `New UPI rules or charges
Freelancer tax or GST changes
WhatsApp Business new features
RBI rules on failed payments and refunds
Doctors and clinic appointment no-shows
Google Calendar or Meet changes
Fake payment screenshot scams
Private tutors and coaching fees
Zomato, Swiggy, Blinkit or Zepto odd data
Late payments to small businesses
Freelancer and side income surveys
Office meetings and working hours surveys
Bank SMS, holiday or fee changes
Astrologers and online consultations
IRCTC booking changes
GST Council decisions for services
Creators, courses and paid memberships
Calendly, Cal.com or booking software news
Indian spending and payment habits data
Salon, fitness and photography business news
Nagpur startups and small business`.split('\n');
const POSTS = { accounts: { founder: '@sndatarkar', brand: '@meeticulous' }, founder: 'Shubham', skill: 'shubham-ceo-on-twitter', site: 'meeticulous.com', changelog: 'https://meeticulous.com/changelog/rss.xml',
  pulls: 'https://api.github.com/repos/sndatarkar/meeticulous/pulls?state=closed', webhook: 'https://meeticulous-api.onrender.com/api/webhooks/founder-post' }; // webhook: its community takes the founder's posts there
changes.push({ n: 3, name: 'what Poster knows about its brand', up(db) {
  const saved = JSON.parse(db.prepare(`SELECT value_json v FROM settings WHERE key='poster'`).get()?.v ?? '{}'), brand = db.prepare('SELECT profile_json p FROM brands WHERE id=2').get(); // the owner's saved words win. They also stay where they are, for the version before this one
  const { accounts = POSTS.accounts, searches = SEARCHES, brandRules = BRAND_RULES, facts = FACTS } = saved;
  db.prepare('UPDATE brands SET profile_json=? WHERE id=2').run(JSON.stringify({ ...JSON.parse(brand.p), facts: facts.replace(OLD_FEES, FEES), rules: brandRules, posts: { ...POSTS, accounts, searches } }));
} });
// From this version nobody who said no has an open call. The newest status of a customer and everyone joined to them counts, as in the app
changes.push({ n: 4, name: 'no open calls to someone who said no', up(db) {
  db.exec(`UPDATE next_actions SET done_at=CAST(unixepoch('subsec')*1000 AS INTEGER), done_how='lost' WHERE done_at IS NULL AND type='call' AND 'lost'=(
    SELECT l.status FROM customers c JOIN customers x ON COALESCE(x.joined_to,x.id)=COALESCE(c.joined_to,c.id) AND (x.tool IS NOT 'prospector' OR c.tool IS 'prospector')
    JOIN customer_brands l ON l.customer_id=x.id AND l.brand_id=next_actions.brand_id WHERE c.id=next_actions.customer_id ORDER BY l.changed_at DESC LIMIT 1)`);
} });
// Email that every tool hands over. base/email/ sends it. What a person approved is what leaves: these words can't be changed any more
const ACTIVE = `state IN ('waiting','sending','sent','unsure')`, GONE = `state IN ('sending','sent','unsure')`;
const FIRST_ELSEWHERE = { emails_out: `SELECT 1 FROM messages WHERE to_email=NEW.to_email AND kind='first' AND test=0 AND status IN ('sending','sent','unsure')`, messages: `SELECT 1 FROM emails_out WHERE to_email=NEW.to_email AND first=1 AND test=0 AND ${GONE}` };
changes.push({ n: 5, name: 'one email sender for every tool', up(db) {
  db.exec(`CREATE TABLE emails_out (id INTEGER PRIMARY KEY AUTOINCREMENT, tool TEXT NOT NULL, ref TEXT NOT NULL, customer_id INTEGER REFERENCES customers(id) ON DELETE CASCADE, contact_id INTEGER, to_email TEXT COLLATE NOCASE, brand_id INTEGER,
      subject TEXT NOT NULL, body TEXT NOT NULL, files_json TEXT NOT NULL DEFAULT '[]', in_reply_to TEXT, approved_by INTEGER, approved_at INTEGER, leave_at INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'waiting',
      message_id TEXT, sent_at INTEGER, error TEXT, attempts INTEGER NOT NULL DEFAULT 0, next_try_at INTEGER, bounced_at INTEGER, first INTEGER NOT NULL DEFAULT 0, test INTEGER NOT NULL DEFAULT 0,
      CHECK (tool='reminder' OR (customer_id IS NOT NULL AND contact_id IS NOT NULL AND to_email IS NOT NULL AND brand_id IS NOT NULL AND approved_by IS NOT NULL AND approved_at IS NOT NULL)));
    CREATE UNIQUE INDEX emails_out_once ON emails_out(tool, ref) WHERE test=0 AND ${ACTIVE};
    CREATE UNIQUE INDEX emails_out_first ON emails_out(to_email) WHERE first=1 AND test=0 AND ${GONE};
    CREATE INDEX emails_out_customer ON emails_out(customer_id); CREATE INDEX emails_out_state ON emails_out(state); CREATE INDEX emails_out_message ON emails_out(message_id);
    CREATE TRIGGER emails_out_contact BEFORE INSERT ON emails_out WHEN NEW.tool<>'reminder' AND NOT EXISTS (SELECT 1 FROM customer_contacts x JOIN customers c ON c.id=x.customer_id JOIN customers d ON d.id=NEW.customer_id
      WHERE x.id=NEW.contact_id AND x.kind='email' AND x.same=lower(NEW.to_email) AND COALESCE(c.joined_to,c.id)=COALESCE(d.joined_to,d.id)) BEGIN SELECT RAISE(ABORT, 'this address does not belong to the customer'); END;
    CREATE TRIGGER emails_out_stays BEFORE UPDATE ON emails_out WHEN ${['tool', 'ref', 'customer_id', 'contact_id', 'to_email', 'brand_id', 'subject', 'body', 'files_json', 'in_reply_to', 'approved_by', 'approved_at'].map(c => `NEW.${c} IS NOT OLD.${c}`).join(' OR ')}
      OR (OLD.state IN ('sent','back','failed') AND NEW.state<>OLD.state) BEGIN SELECT RAISE(ABORT, 'an approved email is not changed'); END;
    CREATE TRIGGER emails_out_never BEFORE UPDATE OF state ON emails_out WHEN NEW.state='sending' AND OLD.state<>'sending' AND EXISTS (SELECT 1 FROM customers WHERE id=NEW.customer_id AND never_at IS NOT NULL)
      BEGIN SELECT RAISE(ABORT, 'this customer is on the never contact list'); END;
    CREATE TRIGGER emails_out_one_first BEFORE UPDATE ON emails_out WHEN NEW.first=1 AND NEW.test=0 AND NEW.state='sending' AND OLD.state<>'sending' AND EXISTS (${FIRST_ELSEWHERE.emails_out}) BEGIN SELECT RAISE(ABORT, 'address already emailed'); END;
    -- UNIQUE: the sender of the version before this one puts an email aside only for that word
    CREATE TRIGGER messages_one_first BEFORE UPDATE ON messages WHEN NEW.kind='first' AND NEW.test=0 AND NEW.status='sending' AND OLD.status<>'sending' AND EXISTS (${FIRST_ELSEWHERE.messages}) BEGIN SELECT RAISE(ABORT, 'UNIQUE: address already emailed'); END;`);
  refuseBlocked(db, 'emails_out');
  // history_id: the line in the shared history. 0: from before this day, and read where it is. Empty: not in there yet
  for (const [t, where] of [['messages', `status='sent'`], ['replies', '1=1']]) { addColumns(db, t, [['history_id', 'INTEGER']]); db.exec(`UPDATE ${t} SET history_id=0 WHERE ${where}`); }
} });
changes.push({ n: 6, name: 'which email a reply answers', up(db) {
  addColumns(db, 'replies', [['email_id', 'INTEGER']]); // the one in emails_out, which knows the brand. Empty: one of Mailer's own, from Rajmudra
} });
// What each brand sells decides how Leader scores a find for it. labelFrom: the score that gives its label. firstEmails: it has a list of first emails
changes.push({ n: 7, name: 'what each brand sells', up(db) {
  for (const [id, more] of [[1, { sells: 'websites', labelFrom: 60, firstEmails: true }], [2, { sells: 'booking', labelFrom: 60, firstEmails: false }]]) {
    const r = db.prepare('SELECT profile_json p FROM brands WHERE id=?').get(id); if (r) db.prepare('UPDATE brands SET profile_json=? WHERE id=?').run(JSON.stringify({ ...more, ...JSON.parse(r.p) }), id);
  }
} });
// The agents: their switches, each run of Claude, and what a run holds. The app and the connector are two programs, so the two indexes decide:
// one run at a time in a lane, and one claim on a thing
changes.push({ n: 8, name: 'the agents, their runs and what they hold', up(db) {
  db.exec(`CREATE TABLE agents (tool TEXT PRIMARY KEY, on_at INTEGER, paid_off_at INTEGER, paused_at INTEGER, paused_why TEXT, resumed_at INTEGER, runs_a_day INTEGER NOT NULL DEFAULT 12, model TEXT NOT NULL DEFAULT 'sonnet', rules TEXT NOT NULL DEFAULT '');
    CREATE TABLE agent_runs (id INTEGER PRIMARY KEY AUTOINCREMENT, lane TEXT NOT NULL, tool TEXT NOT NULL, kind TEXT NOT NULL, why TEXT, user_id INTEGER, state TEXT NOT NULL DEFAULT 'running', started_at INTEGER NOT NULL, ended_at INTEGER, turns INTEGER, tokens INTEGER, error TEXT, said TEXT);
    CREATE UNIQUE INDEX agent_runs_one ON agent_runs(lane) WHERE state='running';
    CREATE TABLE agent_work (run_id INTEGER NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE, tool TEXT NOT NULL, ref TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'taken', note TEXT, at INTEGER NOT NULL, PRIMARY KEY (run_id, ref));
    CREATE UNIQUE INDEX agent_work_once ON agent_work(tool, ref) WHERE state='taken';`);
} });
changes.push({ n: 9, name: 'what the agents propose, learn, ask and may do', up: agentTables });
