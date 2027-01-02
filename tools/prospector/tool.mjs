// Prospector: picks who to write to, one by one, and writes to them from the Meeticulous mailbox. What the parts of a tool
// are: ARCHITECTURE.md, "A tool describes itself". The mailbox and the sending are the base's, base/email/.
import { mailRows } from '../../base/email/limits.mjs';
import { sendingHealth } from '../../base/health.mjs';
import { settle } from '../../base/prospects.mjs';
import { makeReader } from '../../base/reader.mjs';
import { prospectorAgent } from './agent.mjs';
import { checksState, makeChecker, recheck, setChecks } from './check.mjs';
import { makeProspectTools } from './claude.mjs';
import { makeFinder, saveDetails } from './contacts.mjs';
import { changes, restored, UNDO, undoable } from './db.mjs';
import { one } from '../../base/prospector-tables.mjs';
import * as mails from './emails.mjs';
import { importRows, previewRows } from './import.mjs';
import { decide, detail, forget, history, list } from './review.mjs';
import * as send from './send.mjs';
import { saveSender, senderOf } from './settings.mjs';
import { countLine, jobs } from './today.mjs';
import { approve, decide as decided, notSeen, save, wasOpened } from './written.mjs';

const said = (r, words) => (r.error ? r : { ...r, said: words });
const WORDS = { fits: 'Saved as a fit', maybe: 'Saved as maybe', no: 'Saved as not a fit', new: 'Back in the list to look at', blocked: 'Nobody will contact them again' };

export default {
  id: 'prospector', name: 'Prospector', group: 'find', job: 'Picks who to write to', access: 'named', needs: ['mailbox'], takes: [], changes, restored,
  start(b) {
    const mailbox = b.email.box('prospector'); mailbox.list(send.sendList(b));
    // one reader for the whole app, so its pauses hold for every visit to a website
    const reader = b.outside.reader ?? makeReader(), checker = makeChecker({ O: b, reader, ...(b.outside.online && { online: b.outside.online }) }), finder = makeFinder({ O: b, reader }), claude = makeProspectTools({ O: b, reader });
    const look = () => { if (!b.outside.checksOff) checker.run().catch(e => console.error('Website checks:', e.message)); };
    const mailer = { check: mailbox.check }, mail = () => ({ ...send.mailState(b), ready: !!mailbox.ready(), address: mailbox.address() });
    const team = (method, path, run) => ({ method, path, who: 'team', run }), owner = (method, path, run) => ({ method, path, who: 'owner', run });
    const gone = (work) => { const r = b.together(work); settle(b); return r; }; // what was deleted leaves the file too, and that can't be done halfway
    // of a person, one of their emails, or one of their replies: whose it is, so Undo knows what to put back
    const of = (table, id) => b.db.prepare(`SELECT prospect_id id FROM ${table} WHERE id=?`).get(Number(id) || 0)?.id ?? 0;
    const onMail = (path, words, run) => team('POST', `/emails/:id/${path}`, ({ user, params, body }) => undoable(b, user, of('prospect_emails', params.id), words, () => run(params.id, user, body)));
    return {
      today: (user) => jobs(b, user),
      running: (user) => { const s = send.mailState(b); return mailRows({ ...s, checked: s.lastOkAt }, { emails: 'Meeticulous emails', replies: 'Meeticulous replies', ready: b.email.box('prospector').ready(), count: `${mails.newToday(b, b.now())} of ${mails.CAP} new people today`, now: b.now(), owner: user.role === 'owner', path: '/mail' }); },
      note: () => countLine(b),
      health: () => sendingHealth(b, 'prospector', 'sending-prospector', 'Prospector', b.db.prepare(`SELECT created_at at, reply_id IS NULL cold FROM prospect_outbox WHERE state='queued'`).all(), b.db.prepare('SELECT MAX(sent_at) at FROM prospect_outbox WHERE email_id IS NOT NULL').get().at ?? 0),
      routes: [
        team('GET', '/people', ({ query }) => ({ ...list(b, query), checks: checksState(b) })),
        team('GET', '/people/:id', ({ user, params }) => { const d = detail(b, params.id, user); if (d?.sequence.open_id) wasOpened(b, d.sequence.open_id, user); return d ? { ...d, today: mails.newToday(b, b.now()), cap: mails.CAP, mail: mail() } : { error: "Can't find that website." }; }),
        team('POST', '/people/:id/decide', ({ user, params, body }) => {
          const work = () => decide(b, params.id, body, user); if (body.decision !== 'blocked' && body.removeDetails !== true) return undoable(b, user, params.id, WORDS[body.decision] ?? 'Saved', work);
          return said(gone(() => { const r = work(); if (!r.error) b.customers.fill(); return r; }), WORDS[body.decision]); // details are deleted, so there is nothing to put back
        }),
        team('POST', '/people/:id/recheck', ({ user, params }) => { const r = recheck(b, params.id, user); if (r.ok) look(); return said(r, 'The website will be read again'); }),
        team('POST', '/people/:id/find-email', ({ user, params }) => finder.find(params.id, user)),
        team('POST', '/people/:id/email', ({ user, params, body }) => { const r = finder.confirm(params.id, body.email, user); if (r.ok) b.customers.fill(); return said(r, 'Email address saved'); }),
        team('POST', '/people/:id/details', ({ user, params, body }) => { const r = saveDetails(b, params.id, body, user); if (r.ok) b.customers.fill(); return said(r, 'Saved'); }),
        team('POST', '/people/:id/draft', ({ user, params, body }) => {
          return undoable(b, user, params.id, 'Email written', () => {
            const p = one(b, params.id), had = p && mails.mail(b, mails.sequence(b, p).open_id), no = had?.status === 'draft' && notSeen(b, had.id, body); if (no) return no;
             const r = mails.draftEmail(b, params.id, body.template, user), d = had && r.ok ? decided(b, had, { result: 'skipped', reason: 'draft' }, user) : r; return d.error ? d : r; }); // a template in place of what stood there
        }),
        team('POST', '/people/:id/reply', ({ user, params, body }) => (body.said === 'no' ? said(gone(() => mails.reply(b, params.id, 'no', user)), WORDS.blocked) : undoable(b, user, params.id, body.said === 'undo' ? 'Emails can go on' : 'Saved. No more emails go to them', () => mails.reply(b, params.id, body.said, user)))),
        team('POST', '/people/:id/delete', ({ user, params, body }) => (body.sure === true ? said(gone(() => { const r = forget(b, params.id, user); if (r.ok) b.customers.fill(); return r; }), 'Deleted for good') : { error: 'Confirm that you want to delete this person.' })),
        team('POST', '/import/preview', ({ body }) => previewRows(b, body.rows)),
        team('POST', '/import', ({ user, body }) => { const r = importRows(b, body.rows, user, { file: body.file }); if (r.added) look(); return r; }),
        team('POST', '/checks', ({ user, body }) => { if (typeof body.on !== 'boolean') return { error: 'Say on or off.' }; const r = setChecks(b, body.on, user); if (body.on) look(); return said(r, body.on ? 'Websites are being read' : 'Website checks are paused'); }),
        team('GET', '/emails', ({ query }) => mails.emailList(b, query.tab || 'now') ?? { error: 'No such list.' }),
        team('POST', '/emails/:id/save', ({ user, params, body }) => save(b, params.id, body, user)),
        team('POST', '/emails/:id/preview', ({ body }) => ({ html: mailbox.preview(body.body) })),
        team('POST', '/emails/:id/approve', ({ user, params, body }) => approve(b, params.id, body, user, (work) => undoable(b, user, of('prospect_emails', params.id), 'Approved', work))),
        onMail('back', 'Back in your drafts', (id, user) => mails.backToDraft(b, id, user)),
        team('POST', '/emails/:id/copy', ({ user, params }) => mails.copyEmail(b, params.id, user)), // it may have left after this, so there is no Undo
        onMail('sent', 'Marked as sent', (id, user) => mails.markSent(b, id, user)),
        onMail('send', 'It leaves soon', (id, user, body) => (body.version === undefined ? null : notSeen(b, id, { version: body.version })) ?? send.queueEmail(b, id, user, b.now(), body.live, UNDO)),
        team('POST', '/outbox/:id/cancel', ({ user, params }) => said(send.takeBack(b, params.id, user), 'Taken back')),
        team('POST', '/outbox/:id/settle', ({ user, params, body }) => (typeof body.sent === 'boolean' ? said(send.settleSend(b, params.id, body.sent, user), body.sent ? 'Saved as sent' : 'Saved as not sent') : { error: 'Say whether it was sent.' })),
        team('POST', '/replies/:id/label', ({ user, params, body }) => (body.label === 'no' ? said(gone(() => mails.labelReply(b, params.id, 'no', user)), WORDS.blocked) : undoable(b, user, of('prospect_replies', params.id), 'Saved', () => mails.labelReply(b, params.id, body.label, user)))),
        team('POST', '/replies/:id/answer', ({ user, params, body }) => undoable(b, user, of('prospect_replies', params.id), 'Your answer leaves soon', () => send.queueAnswer(b, params.id, body.body, user, b.now(), UNDO))),
        team('GET', '/settings', () => ({ sender: senderOf(b), templates: mails.templates(b), fields: mails.FIELDS, checks: checksState(b), mail: mail() })),
        team('POST', '/settings', ({ user, body }) => said(saveSender(b, body, user), 'Saved')),
        team('POST', '/templates', ({ user, body }) => said(mails.createTemplate(b, body, user), 'Template added')),
        team('POST', '/templates/:id/save', ({ user, params, body }) => said(mails.saveTemplate(b, params.id, body, user), 'Saved')),
        team('POST', '/templates/:id/delete', ({ user, params }) => mails.deleteTemplate(b, params.id, user)),
        team('GET', '/mail', mail),
        team('POST', '/mail/pause', ({ user }) => said(send.pauseMail(b, user), 'Sending is paused for everybody')),
        team('POST', '/mail/check', async () => ({ checks: await mailbox.check() })),
        owner('POST', '/mail/resume', ({ user }) => said(send.resumeMail(b, user), 'Sending goes on')),
        owner('POST', '/mail/live/check', async () => ({ items: await send.mailChecklist(b, { mailer }) })),
        owner('POST', '/mail/live', async ({ user, body }) => said(await send.turnLive(b, user, body, { mailer }), 'Real sending is on')),
        owner('POST', '/mail/test-mode', ({ user }) => said(send.turnTest(b, user), 'Test mode is on')),
        team('GET', '/log', () => ({ rows: history(b) })),
      ],
      jobs: [{ name: 'read websites', every: 60_000, run: look }],
      claude: claude.list.map(t => ({ ...t, run: (args, task) => claude.call(t.name, args, task) })),
      agent: prospectorAgent(b),
    };
  },
};
