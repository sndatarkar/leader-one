// Replies, opt-outs and bounces among new mail in the Meeticulous mailbox. Anything else is not kept.
import crypto from 'node:crypto';
import { addDnc, hashOf } from '../dnc.mjs';
import { inBox } from './boxes.mjs';
import { answersOut, isShared, isStop, processIncoming, stripQuoted } from './inbox.mjs';
import { log, one } from '../prospector-tables.mjs';
import { answered, block, bounced } from '../prospects.mjs';

const NOTHING = { matched: false, label: null }, WROTE = (id) => `EXISTS (SELECT 1 FROM prospect_emails e WHERE e.prospect_id=${id} AND e.copied_at IS NOT NULL)`;

const ids = (rows) => rows.map(r => r.id);
const sentOne = (O, m) => { for (const id of m.ids || []) { const s = O.db.prepare(`SELECT * FROM prospect_outbox WHERE message_id=? AND state<>'queued'`).get(id); if (s) return s; } return null; };
// the saved address, or the hash of one whose details were deleted
const atAddress = (O, a) => (a ? ids(O.db.prepare(`SELECT c.prospect_id id FROM prospect_contacts c WHERE c.email=? AND ${WROTE('c.prospect_id')} UNION SELECT p.id FROM prospects p WHERE p.email_hash=? AND ${WROTE('p.id')}`).all(a, hashOf(O, a))) : []);

// keep: false when the answer itself is kept in Mailer. Then it only stops what Prospector would still write
export function processReply(O, m, { now = O.now(), self = '', keep = true } = {}) {
  const from = String(m.from || '').toLowerCase(), domain = from.split('@')[1] || '', byId = () => sentOne(O, m), byAddress = (a) => atAddress(O, a);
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
  if (!test && label === 'unsure') for (const who of people) if (one(O, who).decision !== 'blocked') answered(O, who, null, now);
  const p = people.map(who => one(O, who)).find(x => x.decision === 'fits'); if (!p || !keep) return { matched: true, kept: false, label }; // nothing is kept here about someone who is not a fit any more
  O.db.prepare(`INSERT INTO prospect_replies (prospect_id,message_id,from_email,subject,body,received_at,label,test) VALUES (?,?,?,?,?,?,?,?)`).run(p.id, id, from, subject.slice(0, 500), (said || String(m.text || '').trim()).slice(0, 20_000), m.receivedAt ?? now, label, test);
  log(O, null, test ? 'test reply received' : 'reply received', p.id, { label }); return { matched: true, label };
}

// Everything that comes into the Meeticulous mailbox. An answer to an email of another tool, such as a quote, becomes a reply
// in Mailer. The rest is Prospector's, and what isn't may still answer another tool without saying which email. Also while
// Prospector is switched off, because a "stop" counts for all
export function takeProspects(O, m, how) {
  if (answersOut(O, m)) return processIncoming(O, m, how);
  const named = !!m.ids?.length; // the app knows the number of each email it sent, so an unknown one was sent by hand: Prospector's
  if (!named && outIsNewer(O, String((m.bounce ? m.bounce.to : m.from) || '').toLowerCase())) { const x = processIncoming(O, m, how); if (!m.bounce) processReply(O, m, { ...how, keep: false }); return x; }
  const r = processReply(O, m, how); if (r.matched && (r.kept !== false || named)) return r; // nothing Prospector doesn't keep goes where the whole team reads it
  const x = processIncoming(O, m, how); return x.matched ? x : r;
}
// It doesn't say which email it answers, so it is the last one that went to this address. With Mailer off nobody would see it there
function outIsNewer(O, address) {
  if (O.getSetting('toolsOff', []).includes('mailer')) return false;
  const out = O.db.prepare(`SELECT MAX(sent_at) at FROM emails_out WHERE to_email=? AND test=0 AND tool<>'reminder' AND state IN ('sending','sent','unsure','failed') AND ${inBox('prospector')}`).get(address).at; if (!out) return false;
  return !atAddress(O, address).some(id => O.db.prepare(`SELECT 1 FROM prospect_emails WHERE prospect_id=?1 AND MAX(COALESCE(sent_at,0), COALESCE(copied_at,0))>=?2 UNION SELECT 1 FROM prospect_outbox WHERE prospect_id=?1 AND test=0 AND sent_at>=?2`).get(id, out));
}
