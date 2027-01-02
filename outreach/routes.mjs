// outreach/routes.mjs — /api/outreach/*. The caller has already checked the login and role.
import { approve, undoApprove, settleUnsure, pause, resume, sendingState, sentToday, todaysCap } from './queue.mjs';
import { addDnc, removeDnc, listDnc } from '../base/dnc.mjs';
import { isUsableEmail } from './policy.mjs';
import { samePhone } from '../base/text.mjs';
import { saveSettings } from '../tools/mailer/db.mjs';
import { openFollowup } from './followups.mjs';
import { checklist, goLive, goTest } from './golive.mjs';
import { labelReply, listReplies, openReplies, readThread, results, sendReply } from './replies.mjs';
import { listEmails, neverContact, openDraft, readEmail, saveDraft, skipDraft } from './drafts.mjs';

const json = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); return true; };

// Mailer's own page compares what stood on the page with what is stored, and so does this one. In one step with the change, because Claude's connection is another program
const words = (x) => ['to', 'subject', 'body'].map(k => (typeof x?.[k] !== 'string' ? null : k === 'body' ? x[k].replace(/\r\n?/g, '\n') : x[k].replace(/\s+/g, ' ').trim()));
// sent: texts of this page whose answer never came. One of them may be what stands here
function ifSeen(O, id, seen, work, sent) {
  return O.together(() => {
    const m = readEmail(O, id)?.email, had = words(seen); if (had.includes(null)) return { error: 'Load this page again first. It needs the text that you see.' };
    const is = m && words({ to: m.to_email ?? '', subject: m.subject ?? '', body: m.body ?? '' });
    return m && ['draft', 'manual'].includes(m.status) && ![had, ...(Array.isArray(sent) ? sent.slice(-5).map(words) : [])].some(w => is.every((x, i) => x === w[i])) ? { error: 'This email was changed meanwhile. Copy your words if you need them, then load this page again.' } : work();
  });
}

export function makeRoutes({ O, auth, secrets, readBody, now = Date.now }) { // O: the base
  const mailer = { check: O.email.check };
  return async function outreach(req, res, url, user) {
    const p = url.pathname.slice('/api/outreach'.length), at = `${req.method} ${p}`;
    const body = async () => JSON.parse((await readBody(req)) || '{}');
    const answer = (r) => json(res, r.error ? 400 : 200, r);
    if (at === 'GET /users') return json(res, 200, { users: auth.listUsers() });
    if (at === 'POST /users') return answer(auth.createUser(user, await body()));
    const one = req.method === 'POST' && p.match(/^\/users\/(\d+)$/);
    if (one) {
      const b = await body();
      if ('password' in b) return answer(auth.setPassword(user, one[1], b.password));
      if (typeof b.active === 'boolean') return answer(auth.setActive(user, one[1], b.active));
      if (typeof b.prospects === 'boolean') return answer(auth.setProspects(user, one[1], b.prospects));
      return json(res, 400, { error: 'Nothing to change.' });
    }
    if (at === 'GET /sending') { const { paused, pausedReason, live } = sendingState(O); return json(res, 200, { replies: openReplies(O), paused, pausedReason, live, sent: sentToday(O, now()), cap: todaysCap(O, now()) }); }
    if (at === 'POST /pause') return answer(pause(O, { userId: user.id, now: now() }));
    if (at === 'POST /resume') return answer(resume(O, user, now()));
    if (at === 'GET /emails') { const r = listEmails(O, url.searchParams.get('tab') || 'write', url.searchParams.get('q') || '', now()); return r ? json(res, 200, r) : json(res, 400, { error: 'No such list.' }); }
    if (at === 'GET /replies') { const r = listReplies(O, url.searchParams.get('tab') || 'open'); return r ? json(res, 200, { ...r, checked: O.getSetting('inbox')?.lastOkAt ?? null, problem: O.getSetting('inbox')?.error ?? null }) : json(res, 400, { error: 'No such list.' }); }
    if (at === 'GET /results') return json(res, 200, results(O));
    const thread = p.match(/^\/replies\/(\d+)(?:\/(send|label))?$/);
    if (thread && at.startsWith('GET') && !thread[2]) { const t = readThread(O, thread[1]); return t ? json(res, 200, t) : json(res, 404, { error: "Can't find that reply." }); }
    if (thread && at.startsWith('POST') && thread[2]) { const b = await body(); return answer(thread[2] === 'send' ? sendReply(O, thread[1], b.body, user, now()) : labelReply(O, thread[1], b.label, user, now())); }
    if (at === 'POST /drafts') return answer(openDraft(O, (await body()).leadKey, user));
    if (at === 'POST /followups') return answer(openFollowup(O, (await body()).leadKey, user, now()));
    if (at === 'POST /preview') return json(res, 200, { html: O.email.preview((await body()).body) });
    const read = req.method === 'GET' && p.match(/^\/messages\/(\d+)$/);
    if (read) { const r = readEmail(O, read[1]); return r ? json(res, 200, r) : json(res, 404, { error: "Can't find that email." }); }
    const msg = req.method === 'POST' && p.match(/^\/messages\/(\d+)\/(approve|undo|settle|save|skip|never)$/);
    if (msg) {
      const b = await body();
      if (msg[2] === 'approve') return answer(ifSeen(O, msg[1], b, () => approve(O, msg[1], user, { warningsAck: b.warningsAck === true, now: now() })));
      if (msg[2] === 'save') return answer(ifSeen(O, msg[1], b.was, () => saveDraft(O, msg[1], b, user), b.sent)); // was: the text it was typed into
      if (msg[2] === 'skip') return answer(skipDraft(O, msg[1], b.reason, user));
      if (msg[2] === 'never') return answer(neverContact(O, msg[1], user, now()));
      if (msg[2] === 'undo') return answer(undoApprove(O, msg[1], user));
      return typeof b.sent === 'boolean' ? answer(settleUnsure(O, msg[1], user, b.sent)) : json(res, 400, { error: 'Say whether it was sent.' });
    }
    if (at === 'GET /dnc') return json(res, 200, { list: listDnc(O) });
    if (at === 'POST /dnc') {
      const b = await body(), email = String(b.email ?? '').trim(), phone = String(b.phone ?? '').trim();
      // it would be saved and block nobody
      if (email && !isUsableEmail(email.toLowerCase())) return json(res, 400, { error: 'This email address is not complete. Check it.' });
      if (phone && samePhone(phone).length < 10) return json(res, 400, { error: 'This phone number is not complete. Write all 10 digits.' });
      try { return json(res, 200, { id: addDnc(O, { email: b.email, phone: b.phone, reason: String(b.reason || ''), userId: user.id, now: now() }) }); } catch (e) { return json(res, 400, { error: e.message }); }
    }
    const gone = req.method === 'DELETE' && p.match(/^\/dnc\/(\d+)$/);
    if (gone) return answer(removeDnc(O, gone[1], user));
    if (at === 'GET /settings') {
      const { lastOkAt = null, error = null } = O.getSetting('inbox') ?? {}, { senderName = '', legalName = '', address = '', signature = '' } = O.getSetting('identity', {}), s = sendingState(O);
      return json(res, 200, { connections: secrets().status(), live: s.live, identity: { senderName, legalName, address, signature }, testAddress: s.testAddress || '', services: O.getSetting('services', ''), voice: O.getSetting('voice', ''), proof: O.getSetting('proof', ''), booking: O.getSetting('booking', ''), inbox: { lastOkAt, error } });
    }
    if (at === 'POST /settings') return answer(saveSettings(O, user, await body()));
    if (at === 'POST /go-live/check') return json(res, 200, { items: await checklist(O, { mailer, now }) });
    if (at === 'POST /go-live') return answer(await goLive(O, user, await body(), { mailer, now }));
    if (at === 'POST /test-mode') return answer(goTest(O, user));
    if (at === 'POST /check-mail') return json(res, 200, { checks: await mailer.check() });
    if (at === 'POST /test-email') return answer(await O.email.sendTest(user));
    return false;
  };
}
