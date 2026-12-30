// prospects/remove.mjs — taking a person's details away: after a "no", on request, and after six quiet months.
import { addDnc, hashOf } from '../base/dnc.mjs';
import { prospectHalt } from '../base/old-work.mjs';
import { log, one, together } from './db.mjs';
import { websiteOf } from '../base/website.mjs';

export const contactOf = (O, id) => O.db.prepare('SELECT * FROM prospect_contacts WHERE prospect_id=?').get(id);
// What was written, and when, is still counted. The words and the person are gone. A copied email may have left, so it counts.
export function wipe(O, id) {
  // the message ids of what left stay, and a hash of the address, so a later "stop" still finds them
  const email = contactOf(O, id)?.email; if (email && O.db.prepare('SELECT 1 FROM prospect_emails WHERE prospect_id=? AND copied_at IS NOT NULL').get(id)) O.db.prepare('UPDATE prospects SET email_hash=? WHERE id=?').run(hashOf(O, email, true), id);
  O.db.prepare(`UPDATE prospect_outbox SET reply_id=NULL, subject=NULL, body=NULL WHERE prospect_id=? AND reply_id IS NOT NULL AND state IN ('sending','sent','unsure')`).run(id);
  O.db.prepare(`DELETE FROM prospect_outbox WHERE prospect_id=? AND (reply_id IS NOT NULL OR state='queued')`).run(id); O.db.prepare('DELETE FROM prospect_replies WHERE prospect_id=?').run(id);
  O.db.prepare(`DELETE FROM prospect_emails WHERE prospect_id=? AND status<>'sent' AND copied_at IS NULL`).run(id);
  O.db.prepare(`UPDATE prospect_emails SET subject=NULL, body=NULL, claude_json=NULL, status='sent', sent_at=COALESCE(sent_at,copied_at) WHERE prospect_id=?`).run(id);
  O.db.prepare('DELETE FROM prospect_contacts WHERE prospect_id=?').run(id);
}
// Deleted details also leave the file that holds the newest changes
export const settle = (O) => { try { O.db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); } catch { /* another program is reading. The next one clears it */ } };

function never(O, p, user, reason, now) {
  // always an entry of its own: one that came from Mailer can be taken off the list
  const email = contactOf(O, p.id)?.email; if (email || (websiteOf(p.website).website && !O.db.prepare('SELECT 1 FROM dnc WHERE domain=?').get(p.website))) addDnc(O, { domain: p.website, email, hide: true, reason, userId: user?.id ?? null, now });
}
export function block(O, id, user, now = Date.now(), reason = 'Do not contact') {
  const p = one(O, id); if (!p) return { error: "Can't find that website." };
  together(O, () => {
    never(O, p, user, reason, now); wipe(O, p.id); O.db.prepare('DELETE FROM prospect_findings WHERE prospect_id=?').run(p.id);
    O.db.prepare(`UPDATE prospects SET decision='blocked', reviewer=?, decided_at=?, source_url=NULL, target_url=NULL, anchor=NULL, note=NULL, city=NULL, pages_json=NULL WHERE id=?`).run(user?.id ?? null, now, p.id);
    log(O, user, 'blocked', p.id, { reason });
  });
  settle(O); return { ok: true };
}
export function forget(O, id, user, now = Date.now()) {
  const p = one(O, id); if (!p) return { error: "Can't find that website." };
  together(O, () => {
    never(O, p, user, 'Details deleted', now); wipe(O, p.id); for (const t of ['findings', 'emails']) O.db.prepare(`DELETE FROM prospect_${t} WHERE prospect_id=?`).run(p.id);
    O.db.prepare('DELETE FROM prospects WHERE id=?').run(p.id); log(O, user, 'person deleted', p.id);
  });
  settle(O); return { ok: true };
}

const MONTHS = 6;
export function expire(O, now = Date.now()) {
  const before = new Date(now); before.setUTCMonth(before.getUTCMonth() - MONTHS);
  const old = O.db.prepare(`SELECT p.id, (SELECT COUNT(*) FROM prospect_emails WHERE prospect_id=p.id AND copied_at IS NOT NULL) sent FROM prospects p JOIN prospect_contacts c ON c.prospect_id=p.id
    WHERE p.ended IS NOT 'replied' AND MAX(c.found_at, COALESCE((SELECT MAX(MAX(COALESCE(sent_at,0),COALESCE(copied_at,0))) FROM prospect_emails WHERE prospect_id=p.id),0)) < ?`).all(before.getTime());
  const gone = old.map(p => ({ ...p, halt: prospectHalt(O, p.id) })).filter(p => p.halt !== 'talked'); // a customer now, so not quiet
  for (const { id, sent, halt } of gone) together(O, () => { wipe(O, id); if (sent || halt) O.db.prepare(`UPDATE prospects SET ended='expired', ended_at=? WHERE id=?`).run(now, id); log(O, null, 'details expired', id); });
  if (gone.length) settle(O); return gone.length;
}
