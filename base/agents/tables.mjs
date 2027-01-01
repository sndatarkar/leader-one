// The tables behind the agents, all made in one step: base change 9. Once it has shipped it is never edited.
// Here the database itself refuses what must never happen, whoever writes the line. A list of words that may grow
// stands in a trigger and not in the table, because a trigger can be replaced and a table can't
import { addColumns, refuseBlocked } from '../changes.mjs';

// Every line about someone goes in the same step as the customer or the find. What is only Prospector's goes with its own customer entry
const WHO = `customer_id INTEGER REFERENCES customers(id) ON DELETE CASCADE, lead_key TEXT REFERENCES gmaps_leads(key) ON DELETE CASCADE`;
const ABOUT = ['agent_comments', 'agent_decisions', 'agent_checks', 'agent_proposals', 'agent_test_sides', 'agent_rehearsals', 'agent_questions'];
const TABLES = `
-- ref: the draft, such as m12 or call:12. done_how: written, closed, taken back, restored. before_json: the text before the agent wrote it again. after_print: a fingerprint of what it wrote then
CREATE TABLE agent_comments (id INTEGER PRIMARY KEY AUTOINCREMENT, tool TEXT NOT NULL, ref TEXT NOT NULL, ${WHO}, text TEXT NOT NULL, user_id INTEGER NOT NULL, at INTEGER NOT NULL, run_id INTEGER,
  done_at INTEGER, done_how TEXT, before_json TEXT, after_print TEXT, put_back_at INTEGER, CHECK ((done_at IS NULL)=(done_how IS NULL)));
CREATE UNIQUE INDEX agent_comments_one ON agent_comments(tool, ref) WHERE done_at IS NULL; CREATE INDEX agent_comments_ref ON agent_comments(tool, ref);

-- agent: the tool's id, or the specialist who wrote it. share: of the words that a person changed, 0 to 1. seconds: open before the decision. Empty: nobody knows
CREATE TABLE agent_decisions (id INTEGER PRIMARY KEY AUTOINCREMENT, tool TEXT NOT NULL, draft TEXT NOT NULL, kind TEXT NOT NULL, brand_id INTEGER NOT NULL REFERENCES brands(id), agent TEXT NOT NULL, run_id INTEGER, ${WHO}, test INTEGER NOT NULL DEFAULT 0,
  opened_at INTEGER, opened_by INTEGER, result TEXT CHECK (result IN ('approved','changed','skipped')), reason TEXT, share REAL, seconds INTEGER, commented INTEGER NOT NULL DEFAULT 0, decided_at INTEGER, decided_by INTEGER,
  CHECK ((result IS NULL)=(decided_at IS NULL) AND (result IS NULL)=(decided_by IS NULL)));
CREATE UNIQUE INDEX agent_decisions_one ON agent_decisions(tool, draft); CREATE INDEX agent_decisions_last ON agent_decisions(agent, kind, brand_id, decided_at);

-- print: a fingerprint of the words that were checked. Other words have no verdict
CREATE TABLE agent_checks (id INTEGER PRIMARY KEY AUTOINCREMENT, tool TEXT NOT NULL, draft TEXT NOT NULL, print TEXT NOT NULL, holds INTEGER NOT NULL CHECK (holds IN (0,1)), wrong_json TEXT NOT NULL DEFAULT '[]', run_id INTEGER NOT NULL, ${WHO}, at INTEGER NOT NULL);
CREATE UNIQUE INDEX agent_checks_one ON agent_checks(tool, draft, print);

-- rule: the same number for all versions of one rule
CREATE TABLE agent_rules (id INTEGER PRIMARY KEY AUTOINCREMENT, rule INTEGER NOT NULL, version INTEGER NOT NULL, tool TEXT NOT NULL, agent TEXT NOT NULL, brand_id INTEGER REFERENCES brands(id), text TEXT NOT NULL, why TEXT NOT NULL, proof_json TEXT NOT NULL, at INTEGER NOT NULL,
  "on" INTEGER NOT NULL DEFAULT 0 CHECK ("on" IN (0,1)), switched_at INTEGER, switched_by INTEGER);
CREATE UNIQUE INDEX agent_rules_version ON agent_rules(rule, version); CREATE UNIQUE INDEX agent_rules_on ON agent_rules(rule) WHERE "on"=1;

-- tool: the agent it is about. topic: what it is about in a few words, so the same thing isn't asked again
CREATE TABLE agent_proposals (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, tool TEXT NOT NULL, brand_id INTEGER REFERENCES brands(id), topic TEXT NOT NULL, content_json TEXT NOT NULL, proof_json TEXT NOT NULL, ${WHO}, run_id INTEGER, made_at INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open','yes','no','closed')), answered_by INTEGER, answered_at INTEGER, CHECK ((state='open')=(answered_at IS NULL)));
CREATE UNIQUE INDEX agent_proposals_one ON agent_proposals(kind, tool, COALESCE(brand_id,0), topic, COALESCE(customer_id,0), COALESCE(lead_key,'')) WHERE state='open'; CREATE INDEX agent_proposals_made ON agent_proposals(made_at);

-- what an agent may send by itself. Given by the owner, and never given back to life: after the end a new one is needed
CREATE TABLE agent_grants (id INTEGER PRIMARY KEY AUTOINCREMENT, tool TEXT NOT NULL, agent TEXT NOT NULL, kind TEXT NOT NULL, brand_id INTEGER NOT NULL REFERENCES brands(id), given_by INTEGER NOT NULL, proposal_id INTEGER, from_at INTEGER NOT NULL,
  ended_at INTEGER, ended_by INTEGER, why TEXT, CHECK ((ended_at IS NULL)=(why IS NULL)));
CREATE UNIQUE INDEX agent_grants_one ON agent_grants(agent, kind, brand_id) WHERE ended_at IS NULL;

-- a fair test: two sides, and how many on each. result: first, second, none or stopped
CREATE TABLE agent_tests (id INTEGER PRIMARY KEY AUTOINCREMENT, tool TEXT NOT NULL, agent TEXT NOT NULL, kind TEXT NOT NULL, brand_id INTEGER NOT NULL REFERENCES brands(id), question TEXT NOT NULL, first_json TEXT NOT NULL, second_json TEXT NOT NULL, size INTEGER NOT NULL CHECK (size>0),
  approved_by INTEGER NOT NULL, proposal_id INTEGER, started_at INTEGER NOT NULL, ended_at INTEGER, result TEXT CHECK (result IN ('first','second','none','stopped')), why TEXT, CHECK ((ended_at IS NULL)=(result IS NULL)));
CREATE UNIQUE INDEX agent_tests_one ON agent_tests(agent) WHERE ended_at IS NULL;
CREATE TABLE agent_test_sides (id INTEGER PRIMARY KEY AUTOINCREMENT, test_id INTEGER NOT NULL REFERENCES agent_tests(id) ON DELETE CASCADE, ${WHO}, side TEXT NOT NULL CHECK (side IN ('first','second')), at INTEGER NOT NULL, CHECK (customer_id IS NOT NULL OR lead_key IS NOT NULL));
CREATE UNIQUE INDEX agent_test_sides_customer ON agent_test_sides(test_id, customer_id); CREATE UNIQUE INDEX agent_test_sides_lead ON agent_test_sides(test_id, lead_key);

-- one pair to compare. Nothing that sends knows this table. new_first: how the two are shown. round: the pairs that belong together
CREATE TABLE agent_rehearsals (id INTEGER PRIMARY KEY AUTOINCREMENT, round TEXT NOT NULL, tool TEXT NOT NULL, agent TEXT NOT NULL, brand_id INTEGER REFERENCES brands(id), rule_id INTEGER, ${WHO}, old TEXT, new TEXT, new_first INTEGER NOT NULL CHECK (new_first IN (0,1)), at INTEGER NOT NULL,
  picked TEXT CHECK (picked IN ('new','old','same')), picked_by INTEGER, picked_at INTEGER, CHECK (customer_id IS NOT NULL OR lead_key IS NOT NULL), CHECK (picked IS NULL OR (old IS NOT NULL AND new IS NOT NULL AND picked_by IS NOT NULL AND picked_at IS NOT NULL)));
CREATE UNIQUE INDEX agent_rehearsals_customer ON agent_rehearsals(round, customer_id); CREATE UNIQUE INDEX agent_rehearsals_lead ON agent_rehearsals(round, lead_key);

CREATE TABLE agent_plans (id INTEGER PRIMARY KEY AUTOINCREMENT, brand_id INTEGER NOT NULL REFERENCES brands(id), plan_json TEXT NOT NULL, from_at INTEGER NOT NULL, to_at INTEGER NOT NULL CHECK (to_at>from_at), put_by INTEGER NOT NULL, put_at INTEGER NOT NULL, proposal_id INTEGER,
  ended_at INTEGER, ended_by INTEGER, ended_why TEXT, CHECK ((ended_at IS NULL)=(ended_why IS NULL)));
CREATE UNIQUE INDEX agent_plans_one ON agent_plans(brand_id) WHERE ended_at IS NULL;

-- for_person: the agent asked twice about one thing, so a person does it
CREATE TABLE agent_questions (id INTEGER PRIMARY KEY AUTOINCREMENT, tool TEXT NOT NULL, ref TEXT NOT NULL, ${WHO}, question TEXT NOT NULL, run_id INTEGER NOT NULL, at INTEGER NOT NULL, for_person INTEGER NOT NULL DEFAULT 0 CHECK (for_person IN (0,1)),
  answer TEXT, answered_by INTEGER, answered_at INTEGER, closed_at INTEGER, closed_why TEXT, CHECK ((answer IS NULL)=(answered_at IS NULL) AND (answer IS NULL)=(answered_by IS NULL) AND (closed_at IS NULL)=(closed_why IS NULL)));
CREATE UNIQUE INDEX agent_questions_one ON agent_questions(tool, ref) WHERE answered_at IS NULL AND closed_at IS NULL;

-- agent: empty for the brand's page "How we work". A text with a hidden end would be counted too short
CREATE TABLE agent_notes (brand_id INTEGER NOT NULL REFERENCES brands(id), agent TEXT NOT NULL DEFAULT '', text TEXT NOT NULL CHECK (length(text)<=2000 AND instr(text,char(0))=0), at INTEGER NOT NULL, user_id INTEGER NOT NULL, PRIMARY KEY (brand_id, agent));
`;

const refuse = (name, on, when, why) => `CREATE TRIGGER ${name} BEFORE ${on} WHEN ${when} BEGIN SELECT RAISE(ABORT, '${why}'); END;`;
const moved = (...cols) => cols.map(c => `NEW.${c} IS NOT OLD.${c}`).join(' OR '), no = (col, more = '') => `NOT EXISTS (SELECT 1 FROM users WHERE id=NEW.${col} AND active=1${more})`, notOwner = (col) => no(col, ` AND role='owner'`);
const GUARDS = [
  // A "replace" would throw the old line away without asking the guards below
  ...[['agent_decisions', 'tool=NEW.tool AND draft=NEW.draft'], ['agent_checks', 'tool=NEW.tool AND draft=NEW.draft AND print=NEW.print'], ['agent_rules', 'rule=NEW.rule AND version=NEW.version'], ['agent_proposals'], ['agent_grants'], ['agent_tests'], ['agent_plans'],
    ['agent_test_sides', 'test_id=NEW.test_id AND (customer_id=NEW.customer_id OR lead_key=NEW.lead_key)'], ['agent_rehearsals', 'round=NEW.round AND (customer_id=NEW.customer_id OR lead_key=NEW.lead_key)'], ['agent_questions']]
    .map(([t, same]) => refuse(`${t}_new`, `INSERT ON ${t}`, `EXISTS (SELECT 1 FROM ${t} WHERE id=NEW.id${same ? ` OR (${same})` : ''})`, 'this is there already')),
  // What only Prospector knows must go when Prospector deletes it
  ...ABOUT.filter(t => t !== 'agent_test_sides').flatMap(t => ['INSERT', 'UPDATE OF tool, customer_id'].map((e, i) => refuse(`${t}_private_${i ? 'moved' : 'new'}`, `${e} ON ${t}`, `NEW.tool='prospector' AND NOT EXISTS (SELECT 1 FROM customers WHERE id=NEW.customer_id AND tool='prospector')`, 'this needs the entry that Prospector made for this person'))),

  refuse('agent_comments_person', 'INSERT ON agent_comments', no('user_id'), 'only a person can comment'),

  refuse('agent_decisions_once', 'UPDATE ON agent_decisions', 'OLD.result IS NOT NULL AND NEW.result IS NOT NULL', 'this draft was decided already'), // back to open is Undo
  refuse('agent_decisions_stay', 'UPDATE ON agent_decisions', moved('tool', 'draft', 'kind', 'brand_id', 'agent', 'run_id'), 'a decision stays with its draft'),
  ...['INSERT', 'UPDATE'].map(e => refuse(`agent_decisions_person_${e.toLowerCase()}`, `${e} ON agent_decisions`, `NEW.result IS NOT NULL AND ${no('decided_by')}`, 'only a person decides')),

  refuse('agent_checks_stay', 'UPDATE ON agent_checks', '1', 'a check is never changed'),
  refuse('agent_checks_why', 'INSERT ON agent_checks', `(NEW.holds=0)=(NEW.wrong_json='[]')`, 'a check that fails says why, and one that holds has nothing wrong'),

  refuse('agent_rules_stay', 'UPDATE ON agent_rules', moved('id', 'rule', 'version', 'tool', 'agent', 'brand_id', 'text', 'why', 'proof_json', 'at'), 'a rule is never rewritten, only a new version is added'),
  refuse('agent_rules_kept', 'DELETE ON agent_rules', '1', 'a rule is switched off, never deleted'),
  ...['INSERT', 'UPDATE'].map(e => refuse(`agent_rules_owner_${e.toLowerCase()}`, `${e} ON agent_rules`, `NEW."on"=1 AND ${notOwner('switched_by')}`, 'only the owner switches a rule on')),

  refuse('agent_proposals_open', 'INSERT ON agent_proposals', `NEW.state<>'open' OR NEW.answered_by IS NOT NULL`, 'a proposal begins without an answer'),
  refuse('agent_proposals_kind', 'INSERT ON agent_proposals', `NEW.kind NOT IN ('goal','plan','rule','test','freedom','specialist','step','note')`, 'there is no proposal of this kind'),
  refuse('agent_proposals_step', 'INSERT ON agent_proposals', `NEW.kind='step' AND NEW.customer_id IS NULL`, 'a next step needs a customer'),
  refuse('agent_proposals_once', 'UPDATE ON agent_proposals', `OLD.state<>'open'`, 'this proposal was answered already'),
  refuse('agent_proposals_stay', 'UPDATE ON agent_proposals', moved('id', 'kind', 'tool', 'brand_id', 'topic', 'content_json', 'proof_json', 'customer_id', 'lead_key', 'run_id', 'made_at'), 'a proposal is never rewritten'),
  refuse('agent_proposals_owner', 'UPDATE ON agent_proposals', `NEW.state IN ('yes','no') AND ${notOwner('answered_by')}`, 'only the owner answers a proposal'),

  refuse('agent_grants_owner', 'INSERT ON agent_grants', notOwner('given_by'), 'only the owner gives a permission'),
  refuse('agent_grants_kind', 'INSERT ON agent_grants', `NEW.kind NOT IN ('followup','first') OR NEW.tool='prospector'`, 'this work always needs a person'),
  refuse('agent_grants_over', 'UPDATE ON agent_grants', 'OLD.ended_at IS NOT NULL', 'this permission has ended. A new one is needed'),
  refuse('agent_grants_stay', 'UPDATE ON agent_grants', moved('id', 'tool', 'agent', 'kind', 'brand_id', 'given_by', 'proposal_id', 'from_at'), 'a permission is never changed, only ended'),

  refuse('agent_tests_owner', 'INSERT ON agent_tests', notOwner('approved_by'), 'only the owner starts a test'),
  refuse('agent_tests_private', 'INSERT ON agent_tests', `NEW.tool='prospector'`, 'Prospector has no tests'),
  refuse('agent_tests_over', 'UPDATE ON agent_tests', 'OLD.ended_at IS NOT NULL', 'this test is over'),
  refuse('agent_tests_stay', 'UPDATE ON agent_tests', moved('id', 'tool', 'agent', 'kind', 'brand_id', 'question', 'first_json', 'second_json', 'size', 'approved_by', 'proposal_id', 'started_at'), 'a test is not changed while it runs'),
  refuse('agent_test_sides_over', 'INSERT ON agent_test_sides', 'NOT EXISTS (SELECT 1 FROM agent_tests WHERE id=NEW.test_id AND ended_at IS NULL)', 'this test is over'),
  // a find that became a customer may get its customer, and nothing else
  refuse('agent_test_sides_stay', 'UPDATE ON agent_test_sides', `${moved('id', 'test_id', 'lead_key', 'side', 'at')} OR (OLD.customer_id IS NOT NULL AND NEW.customer_id IS NOT OLD.customer_id)`, 'a customer stays on the side it was given'),

  refuse('agent_rehearsals_once', 'UPDATE ON agent_rehearsals', 'OLD.picked IS NOT NULL', 'this pair was picked already'),
  refuse('agent_rehearsals_stay', 'UPDATE ON agent_rehearsals', `${moved('id', 'round', 'tool', 'agent', 'brand_id', 'rule_id', 'customer_id', 'lead_key', 'new_first', 'at')} OR (OLD.old IS NOT NULL AND NEW.old IS NOT OLD.old) OR (OLD.new IS NOT NULL AND NEW.new IS NOT OLD.new)`, 'a pair is not changed'),

  refuse('agent_plans_owner', 'INSERT ON agent_plans', notOwner('put_by'), 'only the owner puts a plan in force'),
  refuse('agent_plans_stay', 'UPDATE ON agent_plans', moved('id', 'brand_id', 'plan_json', 'from_at', 'to_at', 'put_by', 'put_at', 'proposal_id'), 'a plan is never rewritten'),

  refuse('agent_questions_stay', 'UPDATE ON agent_questions', `${moved('id', 'tool', 'ref', 'question', 'run_id', 'at', 'for_person')} OR (OLD.answer IS NOT NULL AND NEW.answer IS NOT NULL AND (${moved('answer', 'answered_by', 'answered_at')}))`, 'a question is answered once'),
  ...['INSERT', 'UPDATE'].map(e => refuse(`agent_questions_person_${e.toLowerCase()}`, `${e} ON agent_questions`, `NEW.answer IS NOT NULL AND ${e === 'UPDATE' ? 'OLD.answer IS NULL AND ' : ''}${no('answered_by')}`, 'only a person answers')),

  ...['INSERT', 'UPDATE'].map(e => refuse(`agent_notes_owner_${e.toLowerCase()}`, `${e} ON agent_notes`, notOwner('user_id'), 'only the owner writes in the notebook')),
].join('\n');

export function up(db) {
  db.exec(TABLES + GUARDS);
  for (const t of ABOUT) db.exec(`CREATE INDEX idx_${t}_customer ON ${t}(customer_id); CREATE INDEX idx_${t}_lead ON ${t}(lead_key)`); // deleting someone looks here
  // A decision may be about someone who is blocked by it, and a check reaches nobody. The rest leads to work on the customer
  for (const t of ABOUT.filter(x => !['agent_decisions', 'agent_checks'].includes(x))) refuseBlocked(db, t);
  // hours_json: { days, from, to } in minutes of the day. Empty: the hours of the work itself
  addColumns(db, 'agents', [['drafts_a_day', 'INTEGER NOT NULL DEFAULT 20'], ['hours_json', 'TEXT']]);
}
