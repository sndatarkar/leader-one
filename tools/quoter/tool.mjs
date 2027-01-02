// Quoter: a quote the same day, and asking about it until there is an answer. What the parts of a tool are: ARCHITECTURE.md, "A tool describes itself".
import { quoterAgent } from './agent.mjs';
import { quoterTools } from './claude.mjs';
import { changes, restored, saveSettings, showSettings } from './db.mjs';
import * as q from './quotes.mjs';

export default {
  id: 'quoter', name: 'Quoter', group: 'sell', job: 'Writes quotes, and asks for the answer', access: 'team', needs: ['papertrail'], takes: ['quote', 'quote_answer', 'invoice'], changes, restored,
  start(b) {
    const route = (who) => (method, path, run) => ({ method, path, who, run }), team = route('team'), owner = route('owner'), on = (run) => ({ user, params, body }) => run(b, params.id, body, user), plain = (run) => ({ user, params }) => run(b, params.id, user);
    return {
      today: (user) => q.jobs(b, user), note: () => q.note(b),
      routes: [
        team('GET', '/jobs/:id', plain(q.job)), team('GET', '/quotes', ({ user }) => q.list(b, user)), team('GET', '/quotes/:id', plain(q.show)), team('GET', '/quotes/:id/pdf', plain(q.pdf)),
        team('POST', '/quotes/:id', on(q.save)), team('POST', '/quotes/:id/ask', on(q.ask)), team('POST', '/quotes/:id/skip', ({ user, params, body }) => q.skip(b, params.id, body.reason, user)),
        team('POST', '/quotes/:id/sent-by-hand', plain(q.sentByHand)), team('POST', '/quotes/:id/settle', ({ user, params, body }) => q.settle(b, params.id, body.sent, user)),
        team('POST', '/quotes/:id/mail', on(q.saveMail)), team('POST', '/quotes/:id/mail/approve', on(q.approveMail)), team('POST', '/quotes/:id/answer', on(q.answer)), team('POST', '/quotes/:id/new-version', plain(q.newVersion)),
        // the price, the yes and the money are the owner's
        owner('POST', '/quotes/:id/approve', on(q.approve)), owner('POST', '/quotes/:id/number', on(q.numberIt)), owner('POST', '/quotes/:id/send', on(q.sendAgain)), owner('POST', '/quotes/:id/take-back', plain(q.takeBack)),
        owner('POST', '/quotes/:id/invoice', on(q.invoice)), owner('POST', '/quotes/:id/paid', plain(q.paid)),
        owner('GET', '/settings', () => showSettings(b)), owner('POST', '/settings', ({ user, body }) => saveSettings(b, body, user)),
      ],
      jobs: [{ name: 'close steps whose quote has left', every: 60_000, run: () => q.closeSent(b) }, { name: 'keep asking about quotes', every: 3_600_000, run: () => q.keepAsking(b) }, { name: 'delete old PDFs', every: 86_400_000, run: () => q.tidyUp(b) }],
      claude: quoterTools(b),
      agent: quoterAgent(b),
    };
  },
};
