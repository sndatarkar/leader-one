// prospects/replies.mjs — replies, opt-outs and bounces among new mail in the Meeticulous mailbox. Anything else is not kept.
import crypto from 'node:crypto';
import { addDnc, hashOf } from '../outreach/dnc.mjs';
import { isShared, isStop, stripQuoted } from '../outreach/inbox.mjs';
import { log, one } from './db.mjs';
import { reply } from './emails.mjs';
import { block } from './remove.mjs';
import { bounced } from './send.mjs';

const NOTHING = { matched: false, label: null }, WROTE = (id) => `EXISTS (SELECT 1 FROM prospect_emails e WHERE e.prospect_id=${id} AND e.copied_at IS NOT NULL)`;

export function processReply(O, m, { now = Date.now(), self = '' } = {}) {
  const from = String(m.from || '').toLowerCase(), domain = from.split('@')[1] || '', ids = (rows) => rows.map(r => r.id);
  const byId = () => { for (const id of m.ids || []) { const s = O.db.prepare(`SELECT * FROM prospect_outbox WHERE message_id=? AND state<>'queued'`).get(id); if (s) return s; } return null; };
  // the saved address, or the hash of one whose details were deleted
  const byAddress = (a) => (a ? ids(O.db.prepare(`SELECT c.prospect_id id FROM prospect_contacts c WHERE c.email=? AND ${WROTE('c.prospect_id')} UNION SELECT p.id FROM prospects p WHERE p.email_hash=? AND ${WROTE('p.id')}`).all(a, hashOf(O, a))) : []);
  const byDomain = () => (!domain || isShared(domain) ? [] : ids(O.db.prepare(`SELECT c.prospect_id id FROM prospect_contacts c WHERE substr(c.email, instr(c.email,'@')+1)=?1 COLLATE NOCASE AND ${WROTE('c.prospect_id')} UNION SELECT p.id FROM prospects p WHERE p.website=?1 AND ${WROTE('p.id')}`).all(domain)));
  if (m.bounce) {
    const s = byId(), hard = m.bounce.failed && m.bounce.code.startsWith('5') && m.bounce.code !== '5.4.5'; // 5.4.5 is our own daily limit, not a bad address
    const people = s ? [s.prospect_id] : byAddress(m.bounce.to); if (!people.length) return NOTHING;
    if (hard && s?.reply_id) { O.db.prepare(`UPDATE prospect_outbox SET state='failed', error='Your answer came back: the address does not work.' WHERE id=?`).run(s.id); O.db.prepare('UPDATE prospect_replies SET handled_at=NULL WHERE id=?').run(s.reply_id); }
    else if (hard && !s?.test && (!s || s.email_id)) for (const id of people) bounced(O, id, now);
    return { matched: true, label: 'bounce' };
  }
  if (!domain || from === self.toLowerCase()) return NOTHING;
  const s = byId(), test = s?.test ? 1 : 0; if (domain === self.toLowerCase().split('@')[1] && !test) return NOTHING; // a colleague may answer a test
  const said = stripQuoted(m.text), subject = String(m.subject || ''), label = m.auto || /^(no-?reply|do-?not-?reply|mailer-daemon|postmaster)([+.@-]|$)/.test(from) ? 'auto' : isStop(said || subject.replace(/^((re|fwd?):\s*)+/i, '')) ? 'stop' : 'unsure';
  const near = s ? [s.prospect_id] : byAddress(from), people = test ? near : label === 'stop' ? [...new Set([...near, ...byAddress(from), ...byDomain()])] : near.length ? near : byDomain(); // a stop is taken widely
  if (!people.length) return NOTHING;

  const id = m.messageId || 'none:' + crypto.createHash('sha256').update(JSON.stringify([from, m.receivedAt, m.subject, m.text])).digest('hex'), had = O.db.prepare('SELECT label FROM prospect_replies WHERE message_id=?').get(id);
  if (had) return { matched: true, label: had.label };
  if (!test && label === 'stop') { for (const who of people) { const p = one(O, who); if (p.decision !== 'blocked') block(O, p.id, null, now, 'Asked us to stop'); addDnc(O, { email: from, domain: p.website, hide: true, reason: 'Asked us to stop', now }); } return { matched: true, label }; }
  if (!test && label === 'unsure') for (const who of people) if (one(O, who).decision !== 'blocked') reply(O, who, 'replied', null, now);
  const p = people.map(who => one(O, who)).find(x => x.decision === 'fits'); if (!p) return { matched: true, label }; // nothing is kept about someone who is not a fit any more
  O.db.prepare(`INSERT INTO prospect_replies (prospect_id,message_id,from_email,subject,body,received_at,label,test) VALUES (?,?,?,?,?,?,?,?)`).run(p.id, id, from, subject.slice(0, 500), (said || String(m.text || '').trim()).slice(0, 20_000), m.receivedAt ?? now, label, test);
  log(O, null, test ? 'test reply received' : 'reply received', p.id, { label }); return { matched: true, label };
}

export function labelReply(O, id, label, user, now = Date.now()) {
  const r = O.db.prepare('SELECT * FROM prospect_replies WHERE id=?').get(Number(id) || 0); if (!r) return { error: "Can't find that reply." };
  if (!['interested', 'later', 'no'].includes(label)) return { error: 'Say what they meant.' };
  if (label === 'no' && !r.test) return block(O, r.prospect_id, user, now, 'Said no');
  O.db.prepare('UPDATE prospect_replies SET label=?, handled_at=? WHERE id=?').run(label, now, r.id); log(O, user, 'reply marked', r.prospect_id, { label }); return { ok: true };
}
