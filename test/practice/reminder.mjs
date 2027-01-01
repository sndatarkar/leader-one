// npm run try: Reminder's invented data
import { NAME } from '../../base/name.mjs';
import { DAY } from './shared.mjs';
// Reminder: what it sent before, and a fault it told
export function reminderWork(db) {
  const now = Date.now(), put = (days, kind, subject, text, state) => { const at = now - days * DAY, id = db.prepare(`INSERT INTO emails_out (tool,ref,subject,body,state,leave_at,sent_at) VALUES ('reminder',?,?,?,?,?,?)`).run(`demo-${days}-${kind}`, subject, text, state, at, at).lastInsertRowid;
    db.prepare('INSERT INTO reminder_messages (day,kind,subject,text,state,email_id,made_at,until) VALUES (?,?,?,?,?,?,?,?)').run(new Date(at + 19_800_000).toISOString().slice(0, 10), kind, subject, text, 'given', id, at, at); };
  put(2, 'evening', `${NAME}: nothing waits for you`, 'Nothing waits for you.', 'sent');
  put(1, 'evening', `${NAME} needs you: 4 things`, 'Late: 1 call (Demo Gym).\nWaiting for your approval: 2 emails.\nNot working: Google Maps search. Open Docker.', 'sent');
  db.prepare('INSERT INTO reminder_faults (id,name,told_on) VALUES (?,?,?)').run('docker', 'Google Maps search', new Date(now - DAY + 19_800_000).toISOString().slice(0, 10));
}
