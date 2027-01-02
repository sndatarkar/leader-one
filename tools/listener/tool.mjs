// Listener: what people ask for online, and what we do about it. What the parts of a tool are: ARCHITECTURE.md, "A tool describes itself".
import { listenerAgent, listenerTools } from './claude.mjs';
import { changes, restored, saveReading, saveSettings, showSettings, switchedOff, switchReading } from './db.mjs';
import { add, again, closeLate, copied, forAdding, forget, idea, job, jobs, later, list, looked, never, note, opened, posted, problem, problemDone, problems, result, saveReply, setPlace, setProblem, show, skip } from './questions.mjs';
import { forgetX, lookOnX, readingHealth } from './x.mjs';

export default {
  id: 'listener', name: 'Listener', group: 'find', job: 'Collects what people ask for online, and makes sure something comes of it', access: 'team', needs: ['x'], takes: [], changes, restored, off: switchedOff,
  start(b) {
    const team = (method, path, run) => ({ method, path, who: 'team', run }), owner = (method, path, run) => ({ method, path, who: 'owner', run });
    return {
      today: (user) => jobs(b, user), note: () => note(b), health: () => readingHealth(b),
      routes: [
        team('GET', '/jobs/:id', ({ user, params }) => job(b, params.id, user)),
        team('GET', '/new', () => forAdding(b)),
        team('GET', '/questions', () => list(b)),
        team('GET', '/questions/:id', ({ user, params }) => show(b, params.id, user)),
        team('GET', '/problems', () => problems(b)),
        team('GET', '/problems/:id', ({ params }) => problem(b, params.id)),
        team('POST', '/questions', ({ user, body }) => add(b, body, user)),
        team('POST', '/questions/:id/again', ({ user, params, body }) => again(b, params.id, body, user)),
        team('POST', '/questions/:id/reply', ({ user, params, body }) => saveReply(b, params.id, body, user)),
        team('POST', '/questions/:id/skip', ({ user, params, body }) => skip(b, params.id, body, user)),
        team('POST', '/questions/:id/later', ({ user, params, body }) => later(b, params.id, body, user)),
        team('POST', '/questions/:id/problem', ({ user, params, body }) => setProblem(b, params.id, body, user)),
        team('POST', '/questions/:id/idea', ({ user, params }) => idea(b, params.id, user)),
        team('POST', '/searches/:id/opened', ({ params, body }) => opened(b, params.id, body)),
        team('POST', '/looked', ({ user }) => looked(b, user)),
        owner('POST', '/questions/:id/copied', ({ user, params, body }) => copied(b, params.id, body, user)),
        owner('POST', '/questions/:id/posted', ({ user, params, body }) => posted(b, params.id, body, user)),
        owner('POST', '/questions/:id/result', ({ user, params, body }) => result(b, params.id, body, user)),
        owner('POST', '/questions/:id/quiet', ({ user, params }) => never(b, params.id, user)),
        owner('POST', '/x', ({ user, body }) => saveReading(b, body, user)),
        owner('POST', '/x/on', ({ user, body }) => switchReading(b, body.on, user)),
        owner('POST', '/places/:id', ({ user, params, body }) => setPlace(b, params.id, body, user)),
        owner('POST', '/problems/:id/done', ({ user, params, body }) => problemDone(b, params.id, body.how, user)),
        owner('GET', '/settings', () => showSettings(b)),
        owner('POST', '/settings', ({ user, body }) => saveSettings(b, body, user)),
      ],
      jobs: [{ name: 'close questions that are too late', every: 3_600_000, run: () => closeLate(b) }, { name: 'delete the words of old questions', every: 86_400_000, run: () => forget(b) },
        // neither asks X before the owner switched reading on
        { name: 'look-on-x', every: 180_000, run: () => lookOnX(b) }, { name: 'delete the words of posts on X', every: 60_000, run: () => forgetX(b) }],
      claude: listenerTools(b), agent: listenerAgent(b),
    };
  },
};
