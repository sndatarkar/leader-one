// Reporter: shows a client what changed this month, on one page. What the parts of a tool are: ARCHITECTURE.md, "A tool describes itself".
import { reporterAgent } from './agent.mjs';
import { reporterTools } from './claude.mjs';
import { changes, restored, saveSettings, settings } from './db.mjs';
import { approve, clients, closeSent, job, jobs, look, month, pdf, save, sentByHand, settle, skip, startReports, stopReports, tidyUp } from './reports.mjs';
import { week, weekJob, weekSeen } from './week.mjs';

export default {
  id: 'reporter', name: 'Reporter', group: 'keep', job: 'Shows clients what changed', access: 'team', needs: ['chrome'], takes: ['report'], changes, restored,
  start(b) {
    const team = (method, path, run) => ({ method, path, who: 'team', run }), owner = (method, path, run) => ({ method, path, who: 'owner', run });
    return {
      today: (user) => [...jobs(b, user), ...weekJob(b, user)],
      routes: [
        team('GET', '/jobs/:id', ({ user, params }) => job(b, params.id, user)),
        team('GET', '/clients', ({ user }) => clients(b, user)),
        team('GET', '/reports/:id/pdf', ({ user, params }) => pdf(b, params.id, user)),
        team('POST', '/reports/:id', ({ user, params, body }) => save(b, params.id, body, user)),
        team('POST', '/reports/:id/look-again', ({ user, params }) => look(b, params.id, user)),
        team('POST', '/reports/:id/skip', ({ user, params, body }) => skip(b, params.id, body.reason, user)),
        team('POST', '/reports/:id/sent-by-hand', ({ user, params }) => sentByHand(b, params.id, user)),
        team('POST', '/reports/:id/settle', ({ user, params, body }) => settle(b, params.id, body.sent, user)),
        owner('POST', '/reports/:id/approve', ({ user, params, body }) => approve(b, params.id, body, user)),
        owner('POST', '/clients/:id/start', ({ user, params, body }) => startReports(b, params.id, body.brandId, user)),
        owner('POST', '/clients/:id/stop', ({ user, params, body }) => stopReports(b, params.id, body.brandId, user)),
        owner('GET', '/week', ({ user }) => week(b, user)),
        owner('POST', '/week/seen', () => weekSeen(b)),
        owner('GET', '/settings', () => { const { hour, teamWrites } = settings(b); return { hour, teamWrites }; }),
        owner('POST', '/settings', ({ user, body }) => saveSettings(b, body, user)),
      ],
      jobs: [{ name: 'monthly reports', every: 3_600_000, run: () => month(b) }, { name: 'close steps whose report has left', every: 60_000, run: () => closeSent(b) }, { name: 'delete old PDFs', every: 86_400_000, run: () => tidyUp(b) }],
      claude: reporterTools(b),
      agent: reporterAgent(b),
    };
  },
};
