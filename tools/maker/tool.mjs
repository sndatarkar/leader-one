// Maker: a sample website for a customer, as two pictures. What the parts of a tool are: ARCHITECTURE.md, "A tool describes itself".
import { makerAgent } from './agent.mjs';
import { makerTools } from './claude.mjs';
import { changes, restored, saveSettings, showSettings } from './db.mjs';
import { approve, closeSent, exportPage, job, jobs, list, picture, save, sentByHand, settle, skip, tidyUp } from './samples.mjs';

export default {
  id: 'maker', name: 'Maker', group: 'sell', job: 'Makes sample websites', access: 'team', needs: ['chrome'], takes: ['sample'], changes, restored,
  start(b) {
    const team = (method, path, run) => ({ method, path, who: 'team', run }), owner = (method, path, run) => ({ method, path, who: 'owner', run });
    return {
      today: (user) => jobs(b, user),
      routes: [
        team('GET', '/jobs/:id', ({ user, params }) => job(b, params.id, user)),
        team('GET', '/samples', ({ user }) => list(b, user)),
        team('GET', '/samples/:id/:picture', ({ user, params }) => picture(b, params.id, params.picture, user)),
        team('POST', '/samples/:id', ({ user, params, body }) => save(b, params.id, body, user)),
        team('POST', '/samples/:id/approve', ({ user, params, body }) => approve(b, params.id, body, user)),
        team('POST', '/samples/:id/skip', ({ user, params, body }) => skip(b, params.id, body.reason, user)),
        team('POST', '/samples/:id/sent-by-hand', ({ user, params }) => sentByHand(b, params.id, user)),
        team('POST', '/samples/:id/settle', ({ user, params, body }) => settle(b, params.id, body.sent, user)),
        team('POST', '/samples/:id/export', ({ user, params }) => exportPage(b, params.id, user)),
        owner('GET', '/settings', () => showSettings(b)),
        owner('POST', '/settings', ({ user, body }) => saveSettings(b, body, user)),
      ],
      jobs: [{ name: 'close steps whose sample has left', every: 60_000, run: () => closeSent(b) }, { name: 'delete old pictures', every: 86_400_000, run: () => tidyUp(b) }],
      claude: makerTools(b),
      agent: makerAgent(b),
    };
  },
};
