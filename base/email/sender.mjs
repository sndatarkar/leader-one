// The one loop that sends approved email, one at a time, from several lists. A list says what is next, whether it may
// leave, and writes down what happened. "Sending" is saved before anything leaves, so a crash can never lead to a blind second try.
import crypto from 'node:crypto';
import { composeEmail } from './letter.mjs';
import { composeLetter } from './meeticulous.mjs';
import { checkMailDomain, defaultResolver } from './domains.mjs';
import { bounced, FULL, pause, pauseNow, sendingState } from './limits.mjs';

const MIN = 60_000;
const RETRY = [5 * MIN, 30 * MIN, 120 * MIN];

// The design of the brand whose mailbox it is
export const compose = (O, body) => ({ attachments: [], ...(O.box ? composeLetter : composeEmail)(body, O.getSetting('identity', {})) });
// The letter, with the sender, the postal address and how to stop
export function outgoing(O, m) {
  const who = O.getSetting('identity', {}), test = !sendingState(O).live;
  return { to: test ? sendingState(O).testAddress : m.to_email, fromName: who.senderName, subject: (test ? '[Test] ' : '') + m.subject.replace(/\s+/g, ' ').trim(),
    ...compose(O, m.body), inReplyTo: m.in_reply_to || undefined, references: m.in_reply_to || undefined };
}

// What all lists write in the same way. state: the column. waiting, dropped: its words for "approved" and "will not go"
export function listIn(O, { table, state, waiting, dropped }) {
  const run = (sql, ...a) => Number(O.db.prepare(`UPDATE ${table} SET ${sql}`).run(...a).changes);
  return {
    table,
    read: (id) => { const m = O.db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(id); return m?.[state] === waiting ? m : null; },
    stuck: () => O.db.prepare(`SELECT * FROM ${table} WHERE ${state}='sending'`).all(),
    claim: (m, { messageId, at, test }) => run(`${state}='sending', message_id=?, sent_at=?, test=? WHERE id=? AND ${state}='${waiting}'`, messageId, at, test, m.id) > 0,
    later: (m, at) => run('next_try_at=? WHERE id=?', at, m.id),
    again: (m, { at, tries, error }) => run(`${state}='${waiting}', sent_at=NULL, message_id=NULL, test=0, attempts=?, next_try_at=?, error=? WHERE id=?`, tries, at, error, m.id),
    unsure: (m) => run(`${state}='unsure', error='The app could not tell whether this was sent. Look in Gmail.' WHERE id=?`, m.id),
    failed: (m, error) => run(`${state}='failed', error=? WHERE id=?`, error, m.id),
    drop: (m, reason) => { run(`${state}='${dropped}', error=? WHERE id=?`, reason, m.id); O.log({ action: 'email cancelled', leadKey: m.lead_key, detail: { list: table, message: m.id, reason } }); },
  };
}

export function makeSender({ O, lists, mailer, resolver = defaultResolver(), now = O.now, random = Math.random }) {
  // Did it really leave? Gmail's Sent folder knows. Never sent again unless a person says so
  async function settle(list, m) {
    let found; try { found = await mailer.findSent(m.message_id); } catch { return; } // offline: ask again next time
    if (found) list.sent(m); else list.unsure(m);
  }
  async function recover() { for (const list of lists()) for (const m of list.stuck()) await settle(list, m); }

  // The database can still refuse at this moment: blocked, or somebody else wrote to this address first
  function claim(list, m) {
    const mine = { messageId: `<${crypto.randomUUID()}@${mailer.domain}>`, at: now(), test: sendingState(O).live || m.owner ? 0 : 1 };
    try { return list.claim(m, mine) ? { ...m, message_id: mine.messageId, sent_at: mine.at, test: mine.test } : null; }
    catch (e) { if ((e.errcode & 255) !== 19) throw e; list.drop(m, /UNIQUE/.test(e.message) ? 'address already emailed' : e.message); return null; }
  }

  // The pause stops everything but a message to the owner, so that one waits an hour before it tries a wrong password again
  async function deliver(list, m, mail) {
    try { await mailer.send({ ...mail, messageId: m.message_id }); }
    catch (e) {
      const error = String(e.message).slice(0, 200);
      if (e.kind === 'auth') { list.again(m, { at: m.owner ? now() + REFUSED_WAIT : null, tries: m.attempts, error }); pause(O, { reason: `Couldn't sign in to the mailbox. Check ${O.box ? 'MEET_SMTP_PASS' : 'the email password'} in the .env file.`, now: now() }); }
      else if (e.kind === 'rejected') { list.failed(m, 'The address was refused.'); if (list.bounced) list.bounced(m); else bounced(O, list.table, m, { now: now() }); }
      else if (e.kind !== 'temporary') await settle(list, m); // the connection dropped part-way
      else if (m.attempts < RETRY.length) list.again(m, { at: now() + RETRY[m.attempts], tries: m.attempts + 1, error });
      else { list.again(m, { at: null, tries: m.attempts + 1, error }); list.failed(m, `Gave up after ${RETRY.length + 1} tries: ${error.slice(0, 150)}`); }
      return;
    }
    list.sent(m); if (list.log) return list.log(m);
    O.log({ userId: m.approved_by, action: m.test ? 'test email sent' : 'email sent', leadKey: m.lead_key, detail: { list: list.table, message: m.id } });
  }

  async function once(onlyOwner) {
    await recover(); let full = false; // the limit is reached: counting again for each email that waits would hold up the whole app
    const off = new Set(O.getSetting('toolsOff', [])), all = lists().flatMap(list => list.next(now()).map(m => ({ list, m, tool: m.tool ?? list.tool })));
    for (const { list, m: { id } } of all.filter(x => !off.has(x.tool)).sort((a, b) => a.m.rank - b.m.rank || a.m.approved_at - b.m.approved_at || a.m.id - b.m.id)) {
      let m = list.read(id); if (!m || (!m.owner && (onlyOwner || sendingState(O).paused))) continue;
      const spaced = sendingState(O).live && list.spaced(m); if (spaced && (full || now() < O.getSetting('nextSendAt', 0))) continue;
      let r = list.may(m, now());
      if (r.needsDomain) {
        if (await checkMailDomain(O, m.to_email, { resolver, now: now() }) === 'unknown') { list.later(m, now() + 30 * MIN); continue; }
        m = list.read(id); if (!m) continue; r = list.may(m, now()); // everything may have changed while we waited
      }
      if (r.final) { list.drop(m, r.reason); continue; }
      if (!r.ok) { full ||= spaced && !O.box && Object.values(FULL).includes(r.reason); continue; } // Prospector's follow-ups may pass its limit
      let mail; try { mail = list.mail(m); } catch (e) { list.drop(m, String(e.message).slice(0, 200)); continue; }
      const mine = claim(list, m); if (!mine) continue;
      if (spaced) { const [from, to] = pauseNow(O, now()); O.setSetting('nextSendAt', now() + Math.floor(from + random() * (to - from))); } // people who never talked to us
      return deliver(list, mine, mail);
    }
  }

  let busy = null; const run = (onlyOwner) => (busy ??= once(onlyOwner).finally(() => { busy = null; }));
  return { recover, tick: () => run(false), owner: () => run(true) }; // owner: only what goes to the owner, while replies can't be read
}

// Reads mail every 5 minutes, then sends. Run once a minute: after the PC slept, the last read
// is long ago, so replies are always read before anything goes out.
const POLL_EVERY = 5 * MIN, REFUSED_WAIT = 60 * MIN; // asking again and again with a wrong password can lock the mailbox
export function makeMailLoop({ mailer, worker, poll, now = Date.now, report = console.error }) {
  let nextPoll = 0, busy = null;
  async function once() {
    try {
      if (!mailer.ready) return;
      if (now() >= nextPoll || nextPoll - now() > REFUSED_WAIT) { // the second: the PC's clock was put back
        const r = await poll();
        nextPoll = now() + (r.kind === 'auth' ? REFUSED_WAIT : POLL_EVERY);
        if (!r.ok) { await worker.owner?.(); return; }
      }
      await worker.tick();
    } catch (e) { report('Outreach email:', e.message); }
  }
  return { reset() { nextPoll = 0; }, run() { busy ??= once().finally(() => { busy = null; }); return busy; } };
}
