// Leader: finds new businesses on Google Maps. What the parts of a tool are: ARCHITECTURE.md, "A tool describes itself".
import * as backlinks from './backlinks.mjs';
import { changes, workOf } from './db.mjs';
import * as finds from './finds.mjs';
import { planState, results, work } from './plan.mjs';
import * as scores from './scores.mjs';
import * as searches from './searches.mjs';
import * as sites from './sites.mjs';

export default {
  id: 'leader', name: 'Leader', group: 'find', job: 'Finds new businesses', access: 'team', needs: ['docker'], takes: [], changes,
  start(b) {
    const team = (method, path, run) => ({ method, path, who: 'team', run }), owner = (method, path, run) => ({ method, path, who: 'owner', run });
    return {
      today: () => [], // new finds never fill Today
      note: () => sites.noteLine(b),
      running: () => searches.running(b),
      routes: [
        team('GET', '/new', ({ user }) => finds.newOnes(b, user)),
        team('GET', '/finds', ({ user, query }) => finds.finds(b, query, user)),
        team('GET', '/find/:code', ({ user, params }) => finds.byCode(b, params.code, user)),
        team('GET', '/finds/:key', ({ user, params }) => finds.read(b, params.key, user)),
        team('POST', '/finds/:key/keep', ({ user, params, body }) => finds.keep(b, params.key, body, user)),
        team('POST', '/finds/:key/no', ({ user, params }) => finds.hide(b, params.key, user)),
        team('POST', '/finds/:key/back', ({ user, params }) => finds.show(b, params.key, user)),
        team('POST', '/finds/:key/save', ({ user, params, body }) => finds.save(b, params.key, body, user)),
        team('POST', '/finds/:key/email', ({ user, params, body }) => finds.addEmail(b, params.key, body, user)),
        team('POST', '/finds/:key/label', ({ user, params, body }) => scores.setLabel(b, params.key, body, user)),
        owner('GET', '/scores', () => scores.compare(b)),
        owner('POST', '/scores/limit', ({ user, body }) => scores.setLimit(b, body, user)),
        owner('POST', '/scores/use', ({ user, body }) => scores.use(b, body, user)),
        team('GET', '/sites', () => sites.list(b)),
        team('GET', '/site/:code', ({ params }) => sites.read(b, params.code)),
        team('POST', '/sites/:key/works', ({ user, params, body }) => sites.works(b, params.key, body, user)),
        team('POST', '/sites/:key/address', ({ user, params, body }) => sites.address(b, params.key, body, user)),
        team('POST', '/sites/:key/none', ({ user, params }) => sites.none(b, params.key, user)),
        team('GET', '/counts', () => finds.counts(b)),
        team('GET', '/form', () => searches.form(b)),
        team('GET', '/searches', () => searches.list(b)),
        team('GET', '/searches/:id', ({ params }) => searches.read(b, params.id)),
        team('POST', '/searches', ({ user, body }) => searches.find(b, body, user)),
        team('POST', '/searches/:id/start', ({ params }) => searches.start(b, params.id)),
        team('POST', '/searches/:id/stop', ({ params }) => searches.stop(b, params.id)),
        owner('GET', '/plan', async () => { await searches.dockerUp(b); return planState(b); }),
        team('GET', '/repeats', () => searches.repeats(b)),
        team('POST', '/repeats', ({ body }) => searches.addRepeat(b, body)),
        team('POST', '/repeats/:id/on', ({ params, body }) => searches.switchRepeat(b, params.id, body.on === true)),
        team('POST', '/repeats/:id/delete', ({ user, params }) => searches.deleteRepeat(b, params.id, user)),
        team('GET', '/work', () => ({ contacts: workOf(b, 'contacts'), scoring: workOf(b, 'scoring') })),
        team('POST', '/contacts', ({ body }) => finds.contacts(b, body)),
        owner('POST', '/score', () => finds.score(b)),
        owner('GET', '/backlinks', ({ query }) => backlinks.list(b, query)),
        owner('POST', '/backlinks/add', ({ user, body }) => backlinks.add(b, body, user)),
        owner('POST', '/backlinks/look', () => backlinks.lookNow(b)),
        owner('POST', '/backlinks/clear', ({ user }) => backlinks.clearAll(b, user)),
      ],
      jobs: [{ name: 'start searches that wait', every: 15_000, run: () => searches.carryOn(b) }, { name: 'repeat searches', every: 60_000, run: () => searches.runDue(b) }, { name: 'search for the plan', every: 60_000, run: () => work(b) },
        { name: 'open the websites Mailer needs next', every: 3600_000, run: () => sites.look(b) }, { name: 'score all finds once a day', every: 3600_000, run: () => scores.nightly(b) }],
      claude: [],
      agent: { job: 'Runs the searches of your plan. You decide what to keep', kinds: [], results: (when) => results(b, when), doing: () => { const x = planState(b); return { working: x.why === 'working', line: x.said }; } }, // only code: the job above
    };
  },
};
