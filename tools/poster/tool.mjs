// Poster: plans and writes posts for X. What the parts of a tool are: ARCHITECTURE.md, "A tool describes itself".
import { posterAgent } from './agent.mjs';
import { forPosts } from './budget.mjs';
import { makePosterTools } from './claude.mjs';
import { community, makeCommunity } from './community.mjs';
import { backToOwner, changes } from './db.mjs';
import { waiting } from './posts.mjs';
import { tidyPictures } from './pictures.mjs';
import { keepUp, posterRoutes } from './routes.mjs';
import { makeX } from './x.mjs';

const MINUTE = 60_000, many = (n, one, more) => `${n} ${n === 1 ? one : more}`;

export default {
  id: 'poster', name: 'Poster', group: 'find', job: 'Plans and writes posts', access: 'team', needs: ['x', 'chrome'], takes: ['idea'], changes, restored,
  start(base) {
    const { now, outside } = base;
    const x = makeX({ O: base, link: base.x.link, now }), sender = makeCommunity({ O: base, secret: () => outside.secrets().communityKey, now });
    base.x.keep('poster', () => forPosts(base, now())); // so reading for Listener never takes what posts need
    outside.finishX = x.finishConnect; // X sends the browser back to an address of the app itself
    const claude = makePosterTools({ O: base, get: outside.get, now }), keepingUp = (run) => async () => { try { await run(); } finally { keepUp(base); } };
    return {
      // Only the owner approves posts, so only the owner has them in Today. One line for all, so fifty drafts never bury a promise
      today(user) {
        if (user.role !== 'owner') return [];
        const { check, wrong, hand } = waiting(base, now()), job = { type: 'post', customerId: null, brandId: null, dueAt: now(), when: 'day' };
        return [...(check ? [{ ...job, id: 'poster-posts', count: check, title: many(check, 'post to read', 'posts to read'), line: 'They go out only if you approve', approve: true }] : []),
          ...(wrong ? [{ ...job, id: 'poster-problems', count: wrong, title: many(wrong, 'post needs a look', 'posts need a look'), line: "It didn't go out as planned" }] : []),
          ...(hand ? [{ ...job, id: 'poster-byhand', count: hand, title: many(hand, 'post to put on X yourself', 'posts to put on X yourself'), line: "It has a picture, which the app can't send yet" }] : [])];
      },
      // only what is switched on
      health() {
        const line = (id, name, { on, problem }, fix) => (on ? [{ id, name, state: problem ? 'broken' : 'works', since: null, why: problem ?? null, fix: problem ? fix : null }] : []);
        return [...line('x', 'X', base.getSetting('poster_x', {}), 'Look at X in the settings of Poster.'), ...line('community', 'Posts to the community', community(base), 'Look at the community in the settings of Poster.')];
      },
      routes: posterRoutes(base, { x, sender }),
      // Neither does anything until the owner switches it on
      jobs: [{ name: 'x', every: MINUTE, run: keepingUp(x.run) }, { name: 'community', every: MINUTE, run: sender.run }, { name: 'delete old pictures', every: 86_400_000, run: () => tidyPictures(base) }],
      // A save finishes at once, or a run could not save at all. Only poster_round takes its time
      claude: claude.list.map(t => ({ ...t, run(args, task) { keepUp(base); const r = claude.call(t.name, args, task), after = (x) => { keepUp(base); return x; }; return typeof r?.then === 'function' ? r.then(after) : after(r); } })),
      agent: posterAgent(base, claude),
    };
  },
};

// After a backup was put back: nothing that was approved goes out by itself. How many posts wait for a person again
function restored(db, { from, getSetting, setSetting }) {
  const run = (sql, ...a) => Number(db.prepare(sql).run(...a).changes);
  // held: scheduled on X by hand. posting_at: it may be on X already, and is never sent again by itself
  let n = run(`UPDATE poster_posts SET status='draft', approved_by=NULL, approved_at=NULL, x_error=NULL, picture_ok=NULL WHERE status='approved' AND held=0 AND posting_at IS NULL`);
  run(`UPDATE poster_posts SET owner_only=? WHERE status='draft'`, `${from} Check that this isn't posted already.`); // so hands-off mode leaves them alone
  n += backToOwner(db, `${from} Nobody said yes to this.`, "approved_by IS NULL AND status<>'posted' AND owner_only IS NULL"); // what only a check let through, also when it was held or being sent
  run(`UPDATE poster_posts SET community_error=? WHERE status IN ('draft','approved') AND community_at IS NULL AND community_error IS NULL`, `${from} It may be in the community already, so it isn't sent there by itself.`); // the community also takes drafts, and posts scheduled by hand
  for (const key of ['poster_x', 'poster_community', 'poster_auto']) setSetting(key, { ...getSetting(key, {}), on: false, ...(key !== 'poster_auto' && { problem: null }) });
  setSetting('poster_agent', { ...getSetting('poster_agent', {}), passed: false }); // its trial begins again
  return n;
}
