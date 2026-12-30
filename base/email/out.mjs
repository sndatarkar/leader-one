// Email that a tool hands over: samples, quotes, reports, "Write email", and what the app tells the owner. The table is
// emails_out. Once in it, the words, the address and the files can't change. A person approves again instead.
import crypto from 'node:crypto';
import { all as brandsOf, get as brandOf } from '../brands.mjs';
import { get as customerOf, group, moveStatus, openEmail, openEmails, secret, statusOf } from '../customers.mjs';
import { has, hashOf } from '../dnc.mjs';
import { line } from '../history.mjs';
import { leaderRow, oldSend } from '../old-work.mjs';
import { addWorkingDays, isUsableEmail } from '../policy.mjs';
import { sameEmail } from '../text.mjs';
import { together } from '../together.mjs';
import { BOXES, inBox } from './boxes.mjs';
import { knownDomain } from './domains.mjs';
import { dataDir, readFiles } from './files.mjs';
import { notReady, overLimit } from './limits.mjs';
import { listIn, outgoing } from './sender.mjs';

export const UNDO = 10_000; // anything that leaves the PC waits this long first
const OWNER = 'reminder', LATE = 'It waited for more than a working day, so read it again before it goes.';
const GAP = /\[[^\][\n]*\](?!\(https:\/\/)/; // [something to fill in], and not [words](https://...)
const lines = (s) => String(s ?? '').replace(/\r\n?/g, '\n').trim();
const row = (b, id) => b.db.prepare('SELECT * FROM emails_out WHERE id=?').get(Number(id) || 0);
export const read = (b, id) => row(b, id) ?? null;
// The email in here that a reply answers, or null when it answers one of Mailer's own
export const answers = (b, reply) => (reply?.email_id ? read(b, reply.email_id) : null);
// The newest ones in these states, without what the app told its owner
export const rows = (b, states, limit = 100) => b.db.prepare(`SELECT * FROM emails_out WHERE tool<>'${OWNER}' AND state IN (SELECT value FROM json_each(?)) ORDER BY id DESC LIMIT ?`).all(JSON.stringify(states), limit);

// ---------- in ----------
// approvedBy: the person who read it and said yes. The same tool and ref never leaves twice
export function queue(b, { tool, ref, customerId, contactId, brandId, subject, body, files = [], inReplyTo = null, approvedBy }) {
  if (!approvedBy?.id) return { error: 'Sign in first.' }; if (!tool || tool === OWNER || !String(ref ?? '')) throw new Error('queue() needs the tool and its ref');
  const c = customerOf(b, customerId, approvedBy), brand = brandOf(b, brandId), head = String(subject ?? '').replace(/\s+/g, ' ').trim(), text = lines(body);
  if (!c) return { error: "Can't find that customer." }; if (!brand) return { error: 'Choose a brand first.' };
  if (!BOXES.includes(brand.mailbox)) return { error: `${brand.name} has no mailbox to send from.` };
  if (secret(b, customerId)) return { error: 'Only Prospector may write to this customer.' };
  const to = openEmail(b, c, contactId); if (!to) return { error: 'Choose an email address first.' }; if (to.wrong_at || !isUsableEmail(sameEmail(to.value))) return { error: "This email address can't be used." };
  if (c.never || has(b, { customerId: c.id, email: to.value })) return { error: 'This customer is on the Never contact list.' };
  if (!head || !text) return { error: 'Add a subject and a message first.' }; if (head.length > 300 || text.length > 10_000) return { error: 'This is too long.' };
  const gap = `${head}\n${text}`.match(GAP)?.[0]; if (gap) return { error: `Fill in or remove ${gap} first.` };
  let kept; try { kept = readFiles(dataDir(b), files).map(({ name, as, sha }) => ({ name, as, sha })); } catch (e) { return { error: e.message }; }
  const now = b.now(), known = c.brands[brand.id];
  try {
    return together(b, () => {
      leaderRow(b, c.id); // an answer is written down with the key of their find
      const id = Number(b.db.prepare(`INSERT INTO emails_out (tool,ref,customer_id,contact_id,to_email,brand_id,subject,body,files_json,in_reply_to,approved_by,approved_at,leave_at,first) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(tool, String(ref), c.id, to.id, sameEmail(to.value), brand.id, head, text, JSON.stringify(kept), inReplyTo, approvedBy.id, now, now + UNDO, known.wrote || known.talked ? 0 : 1).lastInsertRowid);
      b.log({ userId: approvedBy.id, action: 'approved', detail: { list: 'emails_out', message: id, tool } }); return { ok: true, id };
    });
  } catch (e) { if (/UNIQUE/.test(e.message)) return { error: 'This is already on its way.' }; if ((e.errcode & 255) === 19) return { error: 'This customer is on the Never contact list.' }; throw e; }
}
// Until the owner saves an address, it is the one that tests go to
export const ownerEmail = (b) => b.getSetting('owner.email', '') || b.getSetting('sending', {}).testAddress || '';
// What the app tells its owner, such as "email is broken". The address comes from Settings when it leaves
export function toOwner(b, { subject, text }) {
  if (!isUsableEmail(ownerEmail(b))) return { error: 'Add your own email address in Settings first.' };
  const now = b.now(); return { ok: true, id: Number(b.db.prepare(`INSERT INTO emails_out (tool,ref,subject,body,leave_at) VALUES ('${OWNER}',?,?,?,?)`).run(crypto.randomUUID(), String(subject).slice(0, 300), String(text).slice(0, 10_000), now).lastInsertRowid) };
}

// ---------- back to a person ----------
const back = (b, where, why, ...a) => Number(b.db.prepare(`UPDATE emails_out SET state='back', sent_at=NULL, error=? WHERE ${where}`).run(why, ...a).changes);
export const takeBack = (b, id) => (back(b, `state='waiting' AND tool<>'${OWNER}' AND id=?`, null, Number(id) || 0) ? { ok: true } : { error: 'Too late to undo. This email has already left the queue.' });
export const stopOwner = (b, id) => ({ ok: !!back(b, `state='waiting' AND tool='${OWNER}' AND id=?`, null, Number(id) || 0) }); // too late to be of use
export const allBack = (b, why, box) => back(b, `state='waiting'${box ? ` AND ${inBox(box)}` : ''}`, why); // another mode of one mailbox, or an old backup: nothing goes by itself
// a first email went to this address from this list. The database refuses a second one as well
export const firstLeft = (b, email) => !!b.db.prepare(`SELECT 1 FROM emails_out WHERE to_email=? AND first=1 AND test=0 AND state IN ('sending','sent','unsure')`).get(sameEmail(email));
export const isLeaving = (b, box) => !!b.db.prepare(`SELECT 1 FROM emails_out WHERE state='sending' AND ${inBox(box)}`).get();
export function settle(b, id, wasSent, user) {
  const m = row(b, id); if (m?.state !== 'unsure') return { error: "This email doesn't need checking." };
  if (wasSent) sent(b, m); else back(b, 'id=?', null, m.id);
  b.log({ userId: user?.id, action: wasSent ? 'confirmed sent' : 'confirmed not sent', detail: { list: 'emails_out', message: m.id } }); return { ok: true };
}

// ---------- out ----------
const wait = (reason, more) => ({ ok: false, final: false, reason, ...more }), never = (reason) => ({ ok: false, final: true, reason });
const about = (b, m) => { const c = customerOf(b, m.customer_id, null), known = c?.brands[m.brand_id]; return { c, cold: !!known && !known.talked, first: !!known && !known.talked && !known.wrote }; };
export const isCold = (b, m) => about(b, m).cold; // they never answered, so it waits for sending hours and its turn
// Prospector's first email to this address left after the approval, by the app or by hand, so this one isn't a first any more
const prospected = (b, m) => !!b.db.prepare(`SELECT 1 FROM prospect_emails e JOIN prospects p ON p.id=e.prospect_id LEFT JOIN prospect_contacts c ON c.prospect_id=p.id WHERE (c.email=? OR p.email_hash=?) AND e.number=1 AND e.copied_at>?`).get(m.to_email, hashOf(b, m.to_email), m.approved_at);
// Emails were stopped, or they said no, after the approval. The customers it happened to
const stopped = (b, m) => b.db.prepare(`SELECT customer_id id FROM customer_brands WHERE brand_id=? AND customer_id IN (SELECT value FROM json_each(?)) AND (emails_stopped_at>? OR (status='lost' AND changed_at>?))`).all(m.brand_id, JSON.stringify(group(b, m.customer_id).map(c => c.id)), m.approved_at, m.approved_at).map(r => r.id);
export function may(b, m, now) {
  if (m.owner) return isUsableEmail(ownerEmail(b)) ? { ok: true } : never('there is no address for the owner in Settings');
  const why = notReady(b, now); if (why) return wait(why);
  const { c, cold, first } = about(b, m), to = c && openEmails(b, c).find(x => x.same === m.to_email.toLowerCase()); // by address: joined customers can have it twice
  if (!c) return never('the customer no longer exists');
  if (c.never) return never('on the never contact list');
  if (!to || to.wrong_at) return never('their address was changed, or marked as wrong, after the approval');
  if (has(b, { customerId: c.id, email: m.to_email })) return never('on the never contact list'); // after the address: one that bounced is on the list too, and isn't a no
  if (brandOf(b, m.brand_id)?.mailbox !== (b.box ?? 'mailer')) return never('the brand has another mailbox now');
  const by = stopped(b, m), hidden = 'something about this customer changed after the approval'; if (by.length) return never(by.some(id => !secret(b, id)) ? 'emails to them were stopped' : hidden); // not what only Prospector's people may know
  if (first && oldSend(b, m.to_email)) return never('address already emailed'); if (m.first && prospected(b, m)) return never(hidden);
  const over = cold && overLimit(b, now); if (over) return wait(over);
  const domain = knownDomain(b, m.to_email, now); if (domain === 'no') return never("the address's domain can't receive mail");
  return domain === 'yes' ? { ok: true } : wait("the address's domain has not been checked", { needsDomain: true });
}
function sent(b, m) {
  together(b, () => {
    b.db.prepare(`UPDATE emails_out SET state='sent', error=NULL WHERE id=?`).run(m.id); if (m.test || m.tool === OWNER) return;
    line(b, { customerId: m.customer_id, brandId: m.brand_id, tool: m.tool, what: 'email_sent', text: m.subject, user: { id: m.approved_by }, at: m.sent_at });
    if (statusOf(b, group(b, m.customer_id).map(c => c.id), m.brand_id) === 'new') moveStatus(b, m.customer_id, m.brand_id, 'contacted', { tool: m.tool, at: m.sent_at });
  });
}

export function outList(b) {
  const base = listIn(b, { table: 'emails_out', state: 'state', waiting: 'waiting', dropped: 'back' }), mine = inBox(b.box), own = (m) => m && { ...m, owner: m.tool === OWNER };
  return { ...base,
    // Too old goes back to a person first. rank: before new people, after answers
    next(now) {
      for (const m of b.db.prepare(`SELECT id, leave_at FROM emails_out WHERE state='waiting' AND ${mine}`).all()) if (now > addWorkingDays(m.leave_at, 1)) base.drop(m, LATE);
      return b.db.prepare(`SELECT * FROM emails_out WHERE state='waiting' AND ${mine} AND leave_at<=?1 AND (next_try_at IS NULL OR next_try_at<=?1)`).all(now).map(m => ({ ...own(m), rank: m.tool === OWNER ? -1 : m.first ? 3 : 1 }));
    },
    read: (id) => own(base.read(id)), stuck: () => b.db.prepare(`SELECT * FROM emails_out WHERE state='sending' AND ${mine}`).all().map(own),
    may: (m, now) => may(b, m, now), spaced: (m) => !m.owner && about(b, m).cold,
    mail(m) {
      if (m.owner) return { to: ownerEmail(b), fromName: b.getSetting('identity', {}).senderName || brandsOf(b)[0]?.name, subject: m.subject, text: m.body };
      const mail = outgoing(b, m); return { ...mail, attachments: [...mail.attachments, ...readFiles(dataDir(b), JSON.parse(m.files_json)).map(f => ({ filename: f.as, contentType: f.type, content: f.content }))] };
    },
    // what they are now, not when it was approved: another email may have left since
    claim(m, x) { if (!m.owner) b.db.prepare('UPDATE emails_out SET first=? WHERE id=?').run(about(b, m).first ? 1 : 0, m.id); return base.claim(m, x); },
    sent: (m) => sent(b, m),
  };
}
