// Caller: who to call next, what to say, what happened. What the parts of a tool are: ARCHITECTURE.md, "A tool describes itself".
import { countLine, dial, job, jobs, numbers, saveResult } from './calls.mjs';
import { callerAgent, callerTools } from './claude.mjs';
import { changes, saveSettings, showSettings } from './db.mjs';
import { carryOn } from './pace.mjs';

export default {
  id: 'caller', name: 'Caller', group: 'talk', job: 'Tells you who to call next', access: 'team', needs: [], takes: ['call'], changes,
  start(b) {
    const team = (method, path, run) => ({ method, path, who: 'team', run }), owner = (method, path, run) => ({ method, path, who: 'owner', run });
    return {
      today: (user) => jobs(b, user),
      note: (user) => countLine(b, user),
      routes: [
        team('GET', '/jobs/:id', ({ user, params }) => job(b, params.id, user)),
        team('POST', '/jobs/:id/dial', ({ user, params, body }) => dial(b, params.id, body, user)),
        owner('POST', '/carry-on', ({ user }) => carryOn(b, user)),
        team('POST', '/jobs/:id/result', ({ user, params, body }) => saveResult(b, params.id, body, user)),
        team('GET', '/numbers', ({ user }) => numbers(b, user)),
        owner('GET', '/settings', () => showSettings(b)),
        owner('POST', '/settings', ({ user, body }) => saveSettings(b, body, user)),
      ],
      jobs: [],
      claude: callerTools(b),
      agent: callerAgent(b),
    };
  },
};
