// Reminder: one message each evening that says what needs the owner, and what is broken. What the parts of a tool are: ARCHITECTURE.md, "A tool describes itself".
import { changes, restored, saveSettings, wrong } from './db.mjs';
import { makeMessages } from './messages.mjs';

export default {
  id: 'reminder', name: 'Reminder', group: 'keep', job: 'Makes sure nothing waits because nobody noticed', access: 'owner', needs: ['mailbox'], takes: [], changes, restored,
  start(b) {
    const m = makeMessages(b), owner = (method, path, run) => ({ method, path, who: 'owner', run });
    return {
      today: () => [],
      routes: [
        owner('GET', '/message', ({ user, query }) => m.show(query.fresh === '1', user)), owner('POST', '/send-now', () => m.sendNow()), owner('GET', '/settings', ({ user }) => m.forSettings(user)),
        owner('POST', '/settings', ({ user, body }) => { const bad = wrong(body); if (bad) return bad; if (body.address !== undefined && (body.address || b.owner.email()) && body.address !== b.getSetting('owner.email', '')) { const r = b.owner.setEmail(body.address, user); if (r.error) return { ...r, box: 'address' }; } return saveSettings(b, body, user); }),
      ],
      jobs: [{ name: 'message', every: 60_000, run: m.run }],
      claude: [],
    };
  },
};
