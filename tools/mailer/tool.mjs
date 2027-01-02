// Mailer: first emails, follow-ups and answers. What the parts of a tool are: ARCHITECTURE.md, "A tool describes itself".
// The mailbox, the limits and the sending itself are the base's, base/email/, because every tool shares them.
import { sendingHealth } from '../../base/health.mjs';
import { readSite } from '../../base/site.mjs';
import { mailerAgent } from './agent.mjs';
import { makeClaudeTools } from './claude.mjs';
import { changes, restored, saveSettings, showSettings } from './db.mjs';
import { openDraft } from './drafts.mjs';
import { checklist, goLive, goTest } from './golive.mjs';
import { answer, back, closeAnswered, closeSteps, label, later, never, next, preview, read, reopenReplies, save, settle, skip, stepBack, wasOpened, yes } from './mails.mjs';
import { pause, resume, sendList } from './queue.mjs';
import { results } from './replies.mjs';
import { mailRows } from '../../base/email/limits.mjs';
import { countLine, jobs, list, openJob, status } from './today.mjs';

const said = (r, words) => (r.error ? r : { ...r, said: words + (r.returned ? `. ${r.returned} approved ${r.returned === 1 ? 'email is' : 'emails are'} back in your drafts` : '') });

export default {
  id: 'mailer', name: 'Mailer', group: 'talk', job: 'Writes and sends emails', access: 'team', needs: ['mailbox'], takes: ['email'], changes, restored,
  start(b) {
    b.email.list(sendList(b));
    const team = (method, path, run) => ({ method, path, who: 'team', run }), owner = (method, path, run) => ({ method, path, who: 'owner', run }), claude = makeClaudeTools({ O: b, readSite: b.outside.readSite ?? readSite }), box = { mailer: { check: b.email.check }, now: b.now };
    return {
      today: (user) => jobs(b, user),
      running: (user) => { const s = status(b); return mailRows(s, { emails: 'Emails', replies: 'Replies', ready: s.ready, count: `${s.sent} of ${s.cap} sent today`, now: b.now(), owner: user.role === 'owner' }); },
      note: () => countLine(b),
      health: () => sendingHealth(b, 'mailer', 'sending-mailer', 'Mailer', b.db.prepare(`SELECT approved_at at, kind<>'reply' cold FROM messages WHERE status='approved' AND kind<>'whatsapp'`).all(), b.db.prepare(`SELECT MAX(sent_at) at FROM messages WHERE kind NOT IN ('reply','whatsapp')`).get().at ?? 0),
      routes: [
        team('POST', '/jobs/:id/open', ({ user, params }) => wasOpened(b, openJob(b, params.id, user), user)),
        team('POST', '/write', ({ user, body }) => { const r = openDraft(b, body.key, user); return r.error ? r : wasOpened(b, read(b, `m${r.id}`, user), user); }),
        team('GET', '/emails/:ref', ({ user, params }) => wasOpened(b, read(b, params.ref, user), user)),
        team('POST', '/emails/:ref/save', ({ user, params, body }) => save(b, params.ref, body, user)),
        team('POST', '/emails/:ref/preview', ({ params, body }) => preview(b, params.ref, body.body)),
        team('POST', '/emails/:ref/approve', ({ user, params, body }) => yes(b, params.ref, body, user)),
        team('POST', '/emails/:ref/back', ({ user, params }) => back(b, params.ref, user)),
        team('POST', '/emails/:ref/skip', ({ user, params, body }) => skip(b, params.ref, body.reason, user)),
        team('POST', '/emails/:ref/never', ({ user, params }) => never(b, params.ref, user)),
        team('POST', '/emails/:ref/settle', ({ user, params, body }) => settle(b, params.ref, body.sent, user)),
        team('POST', '/replies/:id/send', ({ user, params, body }) => answer(b, params.id, body, user)),
        team('POST', '/replies/:id/label', ({ user, params, body }) => label(b, params.id, body.label, user)),
        team('POST', '/replies/:id/later', ({ user, params, body }) => later(b, params.id, body, user)),
        team('POST', '/replies/:id/next', ({ user, params, body }) => next(b, params.id, body, user)),
        team('POST', '/replies/:id/step-back', ({ user, params }) => stepBack(b, params.id, user)),
        team('GET', '/lists/:name', ({ user, params, query }) => list(b, params.name, query.q, user)),
        team('GET', '/results', () => results(b)),
        team('GET', '/status', () => status(b)),
        team('POST', '/pause', ({ user }) => said(pause(b, { userId: user.id }), 'Sending is paused for everybody')),
        owner('POST', '/resume', ({ user }) => said(resume(b, user), 'Sending goes on')),
        owner('GET', '/settings', () => ({ ...showSettings(b), status: status(b) })),
        owner('POST', '/settings', ({ user, body }) => said(saveSettings(b, user, body), 'Saved')),
        owner('POST', '/check', async () => ({ checks: await b.email.check() })),
        owner('POST', '/test-email', async ({ user }) => said(await b.email.sendTest(user), 'Test email sent. Look in your inbox')),
        owner('POST', '/live/check', async () => ({ items: await checklist(b, box) })),
        owner('POST', '/live', async ({ user, body }) => said(await goLive(b, user, body, box), 'Real sending is on')),
        owner('POST', '/test-mode', ({ user }) => said(goTest(b, user), 'Test mode is on')),
      ],
      jobs: [{ name: 'close steps whose email has left', every: 60_000, run: () => { closeSteps(b); reopenReplies(b); closeAnswered(b); } }],
      claude: claude.list.map(t => ({ ...t, run: (args, task) => claude.call(t.name, args, task) })),
      agent: mailerAgent(b, claude),
    };
  },
};
