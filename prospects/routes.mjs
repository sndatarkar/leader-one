// The addresses of the page from before (/old). They call Prospector's own functions, so there is one set of rules. The
// caller has already checked that this person is named for Prospects. This file goes away with /old.
import { checksState, recheck, setChecks } from '../tools/prospector/check.mjs';
import { makeFinder, saveDetails } from '../tools/prospector/contacts.mjs';
import { isOff } from '../tools/prospector/db.mjs';
import { backToDraft, CAP, copyEmail, createTemplate, deleteTemplate, draftEmail, emailList, FIELDS, labelReply, letter, markSent, newToday, reply, saveTemplate, templates } from '../tools/prospector/emails.mjs';
import { importRows, previewRows } from '../tools/prospector/import.mjs';
import { decide, detail, forget, history, list } from '../tools/prospector/review.mjs';
import { mailChecklist, mailState, pauseMail, queueAnswer, queueEmail, resumeMail, settleSend, takeBack, turnLive, turnTest } from '../tools/prospector/send.mjs';
import { saveSender, senderOf } from '../tools/prospector/settings.mjs';
import { approve, notSeen, save } from '../tools/prospector/written.mjs';

const json = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); return true; };

export function makeProspectRoutes({ b: O, readBody, reader, mailNow }) {
  const mailer = O.email.box('prospector'), now = O.now, finder = makeFinder({ O, reader });
  return async (req, res, url, user) => {
    const p = url.pathname.slice('/api/prospects'.length), at = `${req.method} ${p}`, t = now(), q = Object.fromEntries(url.searchParams);
    const answer = (r) => json(res, r.error ? 400 : 200, r), missing = () => json(res, 404, { error: 'not found' });
    if (isOff(O)) return json(res, 404, { error: 'Prospector is switched off.' });
    if (req.method === 'GET') {
      if (p === '') return json(res, 200, { ...list(O, q), checks: checksState(O) });
      if (p === '/emails') { const r = emailList(O, q.tab || 'now', t); return r ? json(res, 200, r) : json(res, 400, { error: 'No such list.' }); }
      if (p === '/settings') return json(res, 200, { sender: senderOf(O), templates: templates(O), fields: FIELDS });
      if (p === '/mail') return json(res, 200, { ...mailState(O), ready: mailer.ready(), address: mailer.address() });
      if (p === '/log') return json(res, 200, { rows: history(O) });
      const one = p.match(/^\/(\d+)$/), d = one && detail(O, one[1], user, t); return d ? json(res, 200, { ...d, today: newToday(O, t), cap: CAP, mail: { ready: mailer.ready(), live: mailState(O).live, paused: mailState(O).paused, testAddress: mailState(O).testAddress } }) : missing();
    }
    if (req.method !== 'POST') return missing();
    let b; try { b = JSON.parse((await readBody(req)) || '{}'); } catch { b = null; } if (!b || typeof b !== 'object') b = {};
    if (at === 'POST /import/preview') return answer(previewRows(O, b.rows));
    if (at === 'POST /import') { const r = importRows(O, b.rows, user, { file: b.file, now: t }); return answer(r); }
    if (at === 'POST /checks') { if (typeof b.on !== 'boolean') return json(res, 400, { error: 'Say on or off.' }); setChecks(O, b.on, user); return answer({ ok: true }); }
    if (at === 'POST /settings') return answer(saveSender(O, b, user));
    if (at === 'POST /templates') return answer(createTemplate(O, b, user));
    const mail = { '/mail/pause': () => pauseMail(O, user, t), '/mail/resume': () => resumeMail(O, user, t), '/mail/test-mode': () => turnTest(O, user, t), '/mail/go-live': () => turnLive(O, user, b, { mailer, now }), '/mail/go-live/check': async () => ({ items: await mailChecklist(O, { mailer, now }) }),
      '/mail/check': async () => ({ checks: await mailer.check() }) };
    if (Object.hasOwn(mail, p)) return answer(await mail[p]());
    const queued = (r) => { if (r.ok) mailNow(); return r; };
    const [, kind, id, what] = p.match(/^\/(?:(templates|emails|outbox|replies)\/)?(\d+)\/([a-z-]+)$/) || [];
    const doing = { templates: { save: () => saveTemplate(O, id, b, user), delete: () => deleteTemplate(O, id, user) },
      emails: { save: () => save(O, id, b, user), approve: () => approve(O, id, b, user), back: () => backToDraft(O, id, user), copy: () => copyEmail(O, id, user, t), sent: () => markSent(O, id, user, t), send: () => queued(queueEmail(O, id, user, t, b.live)), preview: () => ({ html: letter(O, b.body).html }) },
      outbox: { cancel: () => takeBack(O, id, user), settle: () => (typeof b.sent === 'boolean' ? settleSend(O, id, b.sent, user) : { error: 'Say whether it was sent.' }) }, replies: { label: () => labelReply(O, id, b.label, user, t), answer: () => queued(O.together(() => queueAnswer(O, id, b.body, user, t))) },
      one: { decide: () => decide(O, id, b, user, t), recheck: () => { return recheck(O, id, user, t); }, 'find-email': () => finder.find(id, user), email: () => finder.confirm(id, b.email, user), details: () => saveDetails(O, id, b, user),
        draft: () => O.together(() => { const open = O.db.prepare(`SELECT id FROM prospect_emails WHERE prospect_id=? AND status='draft'`).get(Number(id)); return (open && notSeen(O, open.id, b)) || draftEmail(O, id, b.template, user, t); }), reply: () => reply(O, id, b.said, user, t), delete: () => (b.sure === true ? forget(O, id, user, t) : { error: 'Confirm that you want to delete this person.' }) } }[kind || 'one'];
    return id && Object.hasOwn(doing, what) ? answer(await doing[what]()) : missing();
  };
}
