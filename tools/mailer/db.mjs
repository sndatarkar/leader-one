// Mailer's tables, its settings, and what happens to its approvals when an old backup is put back.
import { addColumns, refuseBlocked } from '../../base/changes.mjs';
import { changes as first } from '../../base/mailer-tables.mjs';
import { isUsableEmail } from '../../base/policy.mjs';
import { sendingState, setSending } from '../../base/email/limits.mjs';

export const changes = [...first, { n: 2, name: 'emails to people we know', up(db) {
  // The approval itself stands in emails_out, with the words as they were read. email_id: the last time this one was approved
  db.exec(`CREATE TABLE mailer_drafts (id INTEGER PRIMARY KEY AUTOINCREMENT, action_id INTEGER NOT NULL, customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE, brand_id INTEGER NOT NULL, contact_id INTEGER,
      subject TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','approved','skipped')), email_id INTEGER);
    CREATE UNIQUE INDEX one_draft_for_a_step ON mailer_drafts(action_id); -- two people, or a double click: one draft
    CREATE INDEX idx_mailer_drafts_customer ON mailer_drafts(customer_id); CREATE INDEX idx_mailer_drafts_email ON mailer_drafts(email_id);`);
  refuseBlocked(db, 'mailer_drafts');
} }, { n: 3, name: 'suggested answers', up(db) {
  // What Claude suggests for a reply, or why none is needed. must_check: a fixed sentence is added when it is read. run: which run of the agent wrote it
  db.exec(`CREATE TABLE IF NOT EXISTS mailer_suggestions (reply_id INTEGER PRIMARY KEY REFERENCES replies(id) ON DELETE CASCADE,
      customer_id INTEGER REFERENCES customers(id) ON DELETE CASCADE, lead_key TEXT REFERENCES gmaps_leads(key) ON DELETE CASCADE,
      text TEXT, english TEXT, language TEXT, must_check INTEGER NOT NULL DEFAULT 0, next TEXT, none_why TEXT, run INTEGER, at INTEGER NOT NULL,
      CHECK ((text IS NULL) <> (none_why IS NULL)));
    CREATE INDEX IF NOT EXISTS idx_mailer_suggestions_customer ON mailer_suggestions(customer_id); CREATE INDEX IF NOT EXISTS idx_mailer_suggestions_lead ON mailer_suggestions(lead_key);`);
  refuseBlocked(db, 'mailer_suggestions');
} }, { n: 4, name: 'who wrote an email', up(db) {
  // agent, agent_run: which agent wrote the words, and in which run. Empty: a person, Claude in its own app, or nobody knows. touched_at: when a person first changed it, or had it
  // written again. back_why: what the checker found wrong, while it waits for its writer. "rewrites" counts how often that happened
  addColumns(db, 'messages', [['agent', 'TEXT'], ['agent_run', 'INTEGER'], ['touched_at', 'INTEGER'], ['back_why', 'TEXT']]);
  addColumns(db, 'mailer_suggestions', [['action_id', 'INTEGER']]); // the next step that the agent added from this reply
} }, { n: 5, name: 'what a reply means', up(db) {
  // One of MEANINGS, and the customer's own words that show it. Empty: nobody said. The list is checked in the code, because it may grow
  addColumns(db, 'mailer_suggestions', [['meaning', 'TEXT'], ['meaning_words', 'TEXT']]);
} }];

// An old copy doesn't know what left since. Everything approved goes back to a person. The base does the same for emails_out
export function restored(db) {
  db.prepare('DELETE FROM mailer_suggestions').run(); // the talk went on since
  db.prepare(`UPDATE replies SET handled_at=NULL WHERE message_id IN (SELECT in_reply_to FROM messages WHERE status='approved' AND kind='reply')`).run();
  return Number(db.prepare(`UPDATE messages SET status='draft', approved_by=NULL, approved_at=NULL, attempts=0, next_try_at=NULL, error=NULL WHERE status='approved'`).run().changes);
}

// ---------- settings ----------
export function showSettings(b) {
  const { senderName = '', legalName = '', address = '', signature = '' } = b.getSetting('identity', {}), s = sendingState(b), text = (k) => b.getSetting(k, '');
  return { connected: !!b.email.ready(), live: s.live, senderName, legalName, address, signature, testAddress: s.testAddress || '', services: text('services'), voice: text('voice'), proof: text('proof'), booking: text('booking') };
}
// who the emails come from. Going live is a separate, later step and can't be switched on here.
export function saveSettings(O, user, b) {
  const line = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
  const lines = (v) => String(v ?? '').replace(/\r\n?/g, '\n').trim();
  const who = { senderName: line(b.senderName), legalName: line(b.legalName), address: lines(b.address), signature: lines(b.signature) }, testAddress = line(b.testAddress), services = lines(b.services), voice = lines(b.voice), proof = lines(b.proof), page = line(b.booking), booking = !page || /^[a-z][a-z0-9+.-]*:/i.test(page) ? page : 'https://' + page;
  if (!who.senderName || !who.legalName || !who.address) return { error: 'Fill in the sender name, business name and postal address.' };
  if (who.senderName.length > 80 || who.legalName.length > 120 || who.address.length > 300 || who.signature.length > 400 || services.length > 2000 || voice.length > 8000 || proof.length > 4000) return { error: 'One of these is too long.' };
  if (booking && !/^https:\/\/[\w-]+(\.[\w-]+)+(\/[^\s<>"'`]*)?$/.test(booking)) return { error: 'Enter a full web address for your booking page, starting with https://' };
  if (!isUsableEmail(testAddress)) return { error: 'Enter your own email address for test emails.' };
  O.setSetting('identity', { ...O.getSetting('identity', {}), ...who }); setSending(O, { testAddress }); O.setSetting('services', services); O.setSetting('voice', voice); O.setSetting('proof', proof); O.setSetting('booking', booking);
  O.log({ userId: user.id, action: 'sender details saved' });
  return { ok: true };
}
