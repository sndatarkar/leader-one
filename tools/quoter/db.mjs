// Quoter's tables, what the database itself refuses, its settings, and what happens when an old backup is put back.
import { addColumns, refuseBlocked } from '../../base/changes.mjs';
import { LIMITS, START } from './rules.mjs';

const refuse = (name, table, when, why, event = 'UPDATE') => `CREATE TRIGGER ${table}_${name} BEFORE ${event} ON ${table} WHEN ${when} BEGIN SELECT RAISE(ABORT, '${why}'); END;`;
const OPEN = `('draft','asking')`, NUMBERED = `('issued','sent','accepted','declined')`, STATES = ['draft', 'asking', 'approved', 'issuing', 'not sure', 'issued', 'sent', 'accepted', 'declined', 'skipped', 'replaced'].map(s => `'${s}'`);
const WORDS = ['state_name', 'gstin', 'address', 'discount', 'valid_until', 'terms', 'subject', 'body', 'print'], differs = (cols) => `(${cols.map(c => `NEW.${c} IS NOT OLD.${c}`).join(' OR ')})`;
const locked = (name, event, row) => refuse(name, 'quote_lines', `EXISTS (SELECT 1 FROM quotes WHERE id=${row}.quote_id AND state NOT IN ${OPEN})`, 'an approved quote is not changed', event);
export const changes = [{ n: 1, name: 'quotes', up(db) {
  // print: a fingerprint of everything the customer gets. approved_for: the one the owner said yes to. own_words: a person changed the email
  // look_first: it came back with an old copy, so it may have left since. issuing, not sure and outside_id are for Papertrail's door, which isn't there yet
  db.exec(`CREATE TABLE quotes (id INTEGER PRIMARY KEY AUTOINCREMENT, ref TEXT NOT NULL UNIQUE, action_id INTEGER NOT NULL UNIQUE, customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE, brand_id INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN (${STATES})),
      state_name TEXT NOT NULL DEFAULT '', gstin TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', discount INTEGER NOT NULL DEFAULT 0 CHECK (discount BETWEEN 0 AND 100), valid_until INTEGER NOT NULL, terms TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', own_words INTEGER NOT NULL DEFAULT 0, print TEXT, asked_by INTEGER, approved_by INTEGER, approved_at INTEGER, approved_for TEXT,
      number TEXT COLLATE NOCASE, outside_id TEXT, total_paise INTEGER CHECK (total_paise IS NULL OR total_paise>0), file TEXT, email_id INTEGER, how TEXT CHECK (how IN ('papertrail','by hand')), look_first INTEGER NOT NULL DEFAULT 0, sent_at INTEGER,
      answer TEXT CHECK (answer IN ('yes','no')), answered_at INTEGER, why TEXT, invoice_json TEXT, replaces_id INTEGER, user_id INTEGER, created_at INTEGER NOT NULL);
    CREATE UNIQUE INDEX one_number_for_a_quote ON quotes(brand_id, number) WHERE number IS NOT NULL; CREATE INDEX idx_quotes_state ON quotes(state); CREATE INDEX idx_quotes_customer ON quotes(customer_id);
    CREATE TABLE quote_lines (quote_id INTEGER NOT NULL REFERENCES quotes(id) ON DELETE CASCADE, place INTEGER NOT NULL, price_id TEXT, name TEXT NOT NULL, qty INTEGER NOT NULL CHECK (qty BETWEEN 1 AND ${LIMITS.qty}), price_paise INTEGER NOT NULL CHECK (price_paise>0), tax_rate REAL, sac TEXT NOT NULL DEFAULT '', PRIMARY KEY (quote_id, place));
    CREATE TABLE quote_mails (id INTEGER PRIMARY KEY AUTOINCREMENT, quote_id INTEGER NOT NULL REFERENCES quotes(id) ON DELETE CASCADE, subject TEXT NOT NULL, body TEXT NOT NULL, by TEXT NOT NULL DEFAULT 'standard' CHECK (by IN ('standard','claude','person')), state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','approved','sent')),
      approved_by INTEGER, approved_at INTEGER, email_id INTEGER, sent_at INTEGER, created_at INTEGER NOT NULL, CHECK (state='draft' OR (approved_by IS NOT NULL AND approved_at IS NOT NULL AND email_id IS NOT NULL)));
    CREATE UNIQUE INDEX one_mail_at_a_time ON quote_mails(quote_id) WHERE state<>'sent';
    ${refuse('new', 'quotes', `NEW.state<>'draft' OR NEW.number IS NOT NULL`, 'a quote starts as a draft', 'INSERT')}
    ${refuse('yes', 'quotes', `NEW.state NOT IN ('draft','asking','skipped','replaced') AND (NEW.approved_by IS NULL OR NEW.approved_at IS NULL OR NEW.print IS NULL OR NEW.approved_for IS NOT NEW.print)`, 'nobody approved exactly this quote')}
    ${refuse('stays', 'quotes', `OLD.state NOT IN ${OPEN} AND NEW.state NOT IN ${OPEN} AND ${differs(WORDS)}`, 'an approved quote is not changed')}
    ${refuse('number', 'quotes', `OLD.number IS NOT NULL AND NEW.number IS NOT OLD.number AND NOT (NEW.number IS NULL AND OLD.how='by hand' AND NEW.sent_at IS NULL)`, 'a quote has one number')}
    ${refuse('numbered', 'quotes', `(NEW.state IN ${NUMBERED} AND (NEW.number IS NULL OR NEW.total_paise IS NULL)) OR (NEW.number IS NOT NULL AND NEW.state IN ('draft','asking','approved') AND NEW.how='by hand')`, 'a quote gets its number after the yes, and never leaves without it')}
    ${refuse('total', 'quotes', `OLD.state IN ('sent','accepted','declined') AND NEW.total_paise IS NOT OLD.total_paise AND NEW.state IN ('sent','accepted','declined')`, 'the total of a quote that left is not changed')}
    ${refuse('sent', 'quotes', `(NEW.state='sent' AND OLD.state NOT IN ('issued','sent','accepted','declined','replaced')) OR (NEW.state IN ('accepted','declined') AND OLD.state NOT IN ('sent','accepted','declined'))`, 'this quote never left')}
    ${refuse('never', 'quotes', `NEW.state<>OLD.state AND NEW.state IN ('approved','issuing','issued') AND EXISTS (SELECT 1 FROM customers WHERE id=NEW.customer_id AND never_at IS NOT NULL)`, 'this customer is on the never contact list')}
    ${locked('new', 'INSERT', 'NEW')} ${locked('stays', 'UPDATE', 'OLD')} ${locked('gone', 'DELETE', 'OLD')}`);
  refuseBlocked(db, 'quotes');
} }, { n: 2, name: 'chosen by the agent', up(db) {
  // begun_at: the first save of a person. chosen_json: what the agent chose and why, until a person saves. Nobody can tell who typed in the older ones, so they all count as begun
  addColumns(db, 'quotes', [['begun_at', 'INTEGER'], ['chosen_json', 'TEXT']]);
  if (db.prepare('SELECT 1 FROM quotes LIMIT 1').get()) db.exec('UPDATE quotes SET begun_at=created_at'); // an older trigger reads customers, so without that table even an empty update fails
  db.exec(`${refuse('chosen', 'quotes', `NEW.chosen_json IS NOT NULL AND NEW.chosen_json IS NOT OLD.chosen_json AND (NEW.state<>'draft' OR OLD.begun_at IS NOT NULL)`, 'the agent only fills a quote nobody began')}`);
} }, { n: 3, name: 'who wrote it', up(db) {
  // agent, agent_run: who chose the items, or wrote the words that stand in an email now. Empty in older rows: nobody knows
  // filled_text: the items as the agent chose them, without a price. version: one higher each time Claude or a person wrote, or a person put the earlier text back
  // touched_at: when a person first changed, approved or commented on what an agent wrote. back_why: what the checker found wrong, until it is written again. written_json: see written.mjs
  addColumns(db, 'quotes', [['agent', 'TEXT'], ['agent_run', 'INTEGER'], ['filled_text', 'TEXT']]);
  addColumns(db, 'quote_mails', [['agent', 'TEXT'], ['agent_run', 'INTEGER'], ['touched_at', 'INTEGER'], ['back_why', 'TEXT'], ['version', 'INTEGER NOT NULL DEFAULT 0'], ['written_json', 'TEXT']]);
} }];

// An old copy doesn't know what left since. A quote without a number is approved again, one with a number keeps it, and a person looks first whether it left.
// Nor does it know which quotes a person has sent since, so the agent only takes steps made after this day
export function restored(db, { now, setSetting } = {}) {
  setSetting?.('quoterRestoredAt', now);
  const n = db.prepare(`UPDATE quotes SET state='draft', approved_by=NULL, approved_at=NULL, approved_for=NULL, email_id=NULL, look_first=1 WHERE state IN ('approved','issuing','not sure') AND number IS NULL`).run().changes
    + db.prepare(`UPDATE quotes SET look_first=1 WHERE state='issued'`).run().changes;
  db.exec(`UPDATE quotes SET look_first=1 WHERE id IN (SELECT quote_id FROM quote_mails WHERE state='approved')`);
  return Number(n) + Number(db.prepare(`UPDATE quote_mails SET state='draft', approved_by=NULL, approved_at=NULL, email_id=NULL WHERE state='approved'`).run().changes);
}

// ---------- settings ----------
const KEY = 'quoter';
export const settings = (b) => { const s = b.getSetting(KEY, {}); return { ...START, ...s, terms: s.terms ?? {} }; };
export const showSettings = (b) => { const { days, asks, before, terms } = settings(b); return { days, asks, before, brands: b.brands.all().filter(x => x.quotes).map(x => ({ id: x.id, name: x.name, terms: terms[x.id] ?? '' })) }; };
const whole = (v, from, to) => Number.isInteger(v) && v >= from && v <= to;
export function saveSettings(b, { days, asks, before, brands }, user) {
  if (!whole(days, 1, 90)) return { error: 'A quote can be valid for 1 to 90 days.', box: 'days' }; if (!Array.isArray(asks) || !asks.length || asks.length > 4 || !asks.every(n => whole(n, 1, 60))) return { error: 'Write one to four days, such as 3 and 7.', box: 'asks' };
  if (!whole(before, 0, 30)) return { error: 'Choose 0 to 30 days before it runs out.', box: 'before' }; if (!Array.isArray(brands)) return { error: 'Something is missing. Load this page again.' }; const terms = { ...settings(b).terms };
  for (const x of brands) { const brand = b.brands.own(Number(x?.id) || 0); if (!brand?.quotes) return { error: "Can't find that brand." }; const text = String(x.terms ?? '').replace(/\r\n?/g, '\n').trim(); if (text.length > LIMITS.terms) return { error: `Use at most ${LIMITS.terms} letters for the terms.`, box: `terms-${brand.id}` }; terms[brand.id] = text; }
  b.setSetting(KEY, { days, asks: [...new Set(asks)].sort((x, y) => x - y), before, terms }); b.log({ userId: user.id, action: 'quoter settings saved' }); return { ok: true, said: 'Saved' };
}
