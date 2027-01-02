// Prospector's tables stand in base/prospector-tables.mjs, because the base follows them too. Here is what happens to its
// approvals when an old backup is put back, and Undo for one person.
import { UNDO } from '../../base/email/out.mjs';
import { addColumns } from '../../base/changes.mjs';
import { changes as first, one } from '../../base/prospector-tables.mjs';
import { contactOf } from '../../base/prospects.mjs';
import { keepOldNames } from './written.mjs';
export { UNDO };
// agent, agent_run: which agent wrote the words that stand there, and in which run. Empty: a person, a template, Claude in its own app, or nobody knows.
// old_names: first names that were corrected, as long as an email that hasn't left still says one. They go with the address
export const changes = [...first, { n: 2, name: 'who wrote an email', up: (db) => { addColumns(db, 'prospect_emails', [['agent', 'TEXT'], ['agent_run', 'INTEGER']]); addColumns(db, 'prospect_contacts', [['old_names', 'TEXT']]); } }];
export const isOff = (b) => b.getSetting('toolsOff', []).includes('prospector');

// An old copy doesn't know what left since. A waiting email is still in its draft. An answer is written nowhere else, so its words stay
export function restored(db, { from }) {
  const run = (sql, ...a) => Number(db.prepare(sql).run(...a).changes);
  run(`UPDATE prospect_replies SET handled_at=NULL WHERE id IN (SELECT reply_id FROM prospect_outbox WHERE state='queued')`);
  const answers = run(`UPDATE prospect_outbox SET state='failed', error=? WHERE state='queued' AND reply_id IS NOT NULL`, from);
  run(`DELETE FROM prospect_outbox WHERE state='queued'`);
  // the database refuses any change for those who don't fit or said no, and nothing is sent to them
  const fits = db.prepare(`SELECT id FROM prospects WHERE decision='fits'`).all().map(r => r.id); let emails = 0;
  for (const id of fits) try { emails += run(`UPDATE prospect_emails SET status='draft', approved_by=NULL, approved_at=NULL WHERE prospect_id=? AND status='approved' AND copied_at IS NULL AND id NOT IN (SELECT email_id FROM prospect_outbox WHERE email_id IS NOT NULL AND state IN ('sending','unsure'))`, id); }
    catch (e) { if ((e.errcode & 255) !== 19) throw e; }
  return answers + emails;
}

// ---------- undo ----------
const TABLES = ['prospects', 'prospect_emails', 'prospect_replies', 'prospect_outbox'];
const rowsOf = (b, id) => new Map(TABLES.flatMap(t => b.db.prepare(`SELECT * FROM ${t} WHERE ${t === 'prospects' ? 'id' : 'prospect_id'}=? ORDER BY id`).all(id).map(r => [`${t} ${r.id}`, { t, r }])));
const RENAMED = { error: "This can't be undone, because the first name was changed since." }, LATE = { error: "This can't be undone, because it was changed again since, or the email has already left." };
// Work on one person that can be undone. Their rows are put back exactly as they were, unless something it changed was changed
// again. The base does the same for the customer. Never for work that deletes someone's details: that is asked about before
// The lock comes first, so what is read here is still so when it is changed: Claude's connection is another program
export const undoable = (b, ...a) => b.together(() => undoing(b, ...a));
function undoing(b, user, id, said, work) {
  const p = one(b, id), before = p ? rowsOf(b, p.id) : new Map(), was = p && contactOf(b, p.id); let after;
  const r = b.undo.around(user, () => { const x = work(); b.customers.fill(); after = p ? rowsOf(b, p.id) : before;
    if (!x.error) for (const [k, { t, r }] of before) if (t === 'prospect_emails' && r.status === 'draft' && !after.has(k)) b.agents.close({ tool: 'prospector', ref: `e${r.id}` }); // the email is gone, and so is what was asked about it
    return x; }, () => {
    const now = rowsOf(b, p.id), diff = (x, y) => Object.keys(x).filter(c => x[c] !== y[c]);
    for (const [k, { r }] of after) if (!before.has(k) ? !now.has(k) || diff(r, now.get(k).r).length : !now.has(k) || diff(before.get(k).r, r).some(c => now.get(k).r[c] !== r[c])) return LATE;
    for (const k of before.keys()) if (!after.has(k) && now.has(k)) return LATE;
    // an approval undone after the email was copied or handed to the sender would let other words go out twice
    for (const [k, { t, r }] of now) if (!after.has(k) || (t !== 'prospects' && diff(r, after.get(k).r).length) || (t === 'prospects' && r.decision !== after.get(k).r.decision)) return LATE;
    if (before.get(`prospects ${p.id}`).r.decision !== 'fits' && b.db.prepare('SELECT 1 FROM prospect_contacts WHERE prospect_id=?').get(p.id)) return LATE; // an email address was saved since
    const c = contactOf(b, p.id), unsent = [...before.values(), ...now.values()].some(({ t, r }) => t === 'prospect_emails' && r.status !== 'sent'); if (was && c && (was.first_name ?? '') !== (c.first_name ?? '') && unsent) return RENAMED; // the old words say the old name
    for (const t of TABLES) {
      for (const [k, { r }] of after) if (k.startsWith(t + ' ') && !before.has(k)) b.db.prepare(`DELETE FROM ${t} WHERE id=?`).run(r.id);
      for (const [k, { r }] of before) if (k.startsWith(t + ' ')) {
        const cols = after.has(k) ? diff(r, after.get(k).r) : Object.keys(r); if (!cols.length) continue;
        if (after.has(k)) b.db.prepare(`UPDATE ${t} SET ${cols.map(c => `${c}=?`)} WHERE id=?`).run(...cols.map(c => r[c]), r.id);
        else b.db.prepare(`INSERT INTO ${t} (${cols}) VALUES (${cols.map(() => '?')})`).run(...cols.map(c => r[c]));
      }
    }
    if (was?.old_names && c) { b.db.prepare('UPDATE prospect_contacts SET old_names=? WHERE prospect_id=?').run(JSON.stringify([...new Set([...JSON.parse(was.old_names), ...JSON.parse(c.old_names || '[]')])]), p.id); keepOldNames(b, p.id); } // a text that says an old name came back
    b.customers.fill();
  });
  return r.error ? r : { ...r, ok: true, said };
}
