// Manager: the goal, the plan, and how the team does. It counts and proposes, and only the owner decides. What the parts of a tool are: ARCHITECTURE.md, "A tool describes itself".
import { closedTo } from '../../base/access.mjs';
import { last } from '../../base/agents/decisions.mjs';
import * as grants from '../../base/agents/grants.mjs';
import { SEARCH_WORDS } from '../../base/business-kinds.mjs';
import { managerAgent, managerTools } from './claude.mjs';
import { changes, endGoal, goalBrand, goalNow, setGoal } from './db.mjs';
import { haveOf, keepPlan, lastLook, look, numbers } from './numbers.mjs';
import { AGENTS, eveningLines, goalWords, isOver, leftWords, lookDue, proposalTitle, WRITERS } from './rules.mjs';
import { way } from './way.mjs';

const KINDS = Object.keys(SEARCH_WORDS);
// What people did with the last 50 drafts that count, for each agent, kind of work and brand. Nothing of Prospector's, not even a count
function decisions(b) {
  const out = {}; for (const [agent, { kinds }] of Object.entries(AGENTS)) for (const [kind, name] of Object.entries(kinds)) for (const brand of b.brands.all()) {
    const d = last(b, { agent, kind, brandId: brand.id }); if (!d.length) continue; const n = (test) => d.filter(test).length;
    (out[agent] ??= []).push({ kind, name, brand: brand.name, of: d.length, same: n(x => x.result === 'approved'), changed: n(x => x.result === 'changed'), skipped: n(x => x.result === 'skipped'), sentBack: n(x => x.commented), good: n(x => x.good) });
  } return out;
}
const permissions = (b) => grants.open(b).map(g => ({ id: g.id, agent: g.agent, tool: g.tool, kind: AGENTS[g.tool]?.kinds[g.kind] ?? g.kind, brand: b.brands.own(g.brandId)?.name ?? '', from: g.from }));
const notes = (b, agents) => b.brands.all().map(x => ({ id: x.id, name: x.name, pages: ['', ...agents].map(agent => ({ agent, ...b.agents.notebook.read(x.id, agent) })) }));

export default {
  id: 'manager', name: 'Manager', group: 'lead', job: 'Turns your goal into work for the team, and says when something must change', access: 'owner', needs: [], takes: [], changes,
  start(b) {
    const owner = (method, path, run) => ({ method, path, who: 'owner', run }), OTHER = { error: 'Another plan is in force now. Load this page again.' };
    b.agents.carry.goal = ({ content, brandId }, user) => setGoal(b, { ...content, brandId }, user); // while the Manager is off the base refuses a yes
    // Without those about a tool or a customer that this person may not see, also when they are an owner
    const proposals = (user) => { const closed = closedTo(b.db, user); return b.agents.proposals().filter(p => !closed.includes(p.tool) && (p.customerId === null || b.customers.get(p.customerId, user))); };
    // What the owner has to do here. A proposal waits for a yes. Without a plan nobody knows what this week is for
    function today(user) {
      const now = b.now(), brand = goalBrand(b), goal = brand && goalNow(b, brand.id), own = (id, title, line) => ({ id, type: 'plan', brandId: brand.id, title, line, dueAt: now, when: 'day' });
      return [...proposals(user).map(p => ({ id: `proposal-${p.id}`, type: 'proposal', brandId: p.brandId, customerId: p.customerId, title: proposalTitle(p), line: p.tool === 'manager' ? 'The Manager proposes it' : 'An agent proposes it', dueAt: p.madeAt, when: 'day', approve: true })),
        ...(goal && isOver(goal, now) ? [own('goal-over', 'The day of your goal has come', goalWords(goal, haveOf(b, goal)))] : goal && !b.agents.planNow(brand.id) && haveOf(b, goal) < goal.n ? [own('no-plan', 'There is no plan for these days', leftWords(goal, now))] : [])];
    }
    function evening(user) {
      const brand = goalBrand(b), goal = brand && goalNow(b, brand.id), x = goal ? numbers(b) : null;
      return eveningLines({ goal, have: x?.have, off: x?.off, proposals: proposals(user).length, now: b.now() });
    }
    const agents = (user) => WRITERS.filter(a => !closedTo(b.db, user).includes(a)); // whose page this person may read and write
    return {
      today, evening,
      routes: [
        owner('GET', '/room', ({ user }) => { const l = lastLook(b); return { now: b.now(), decisions: decisions(b), permissions: permissions(b), checker: b.agents.checked(user), lookedAt: l?.at ?? null, nextLook: lookDue(b.now()).next }; }),
        owner('GET', '/plan', () => ({ ...numbers(b), groups: KINDS, lookedAt: lastLook(b)?.at ?? null, nextLook: lookDue(b.now()).next })),
        owner('GET', '/way', ({ query }) => way(b, Number(query.brand) || null)),
        owner('GET', '/notes', ({ user }) => ({ brands: notes(b, agents(user)) })),
        owner('GET', '/proposals/:id', ({ user, params }) => { const { leadKey, ...p } = proposals(user).find(x => x.id === Number(params.id)) ?? {}; return p.id ? { ...p, name: p.customerId ? b.customers.get(p.customerId, user)?.name ?? null : null, now: p.brandId ? b.agents.planNow(p.brandId) : null, brand: b.brands.own(p.brandId)?.name ?? null } : { error: "Can't find that proposal. It may be answered already." }; }),
        owner('POST', '/goal', ({ user, body }) => setGoal(b, body, user)),
        owner('POST', '/goal/end', ({ user, body }) => endGoal(b, body.brandId, body.id, user)),
        owner('POST', '/plan', ({ user, body }) => {
          if (Number(body.brandId) !== goalBrand(b)?.id) return { error: "This brand can't have a plan for now." };
          return b.agents.putPlan({ ...body, brandId: Number(body.brandId), planId: body.planId ?? null }, user); // planId: the one that was on the screen
        }),
        owner('POST', '/plan/end', ({ user, body }) => { const now = b.agents.planNow(Number(body.brandId)); if (now && now.id !== body.id) return OTHER; const r = b.agents.endPlan(Number(body.brandId), '', user); if (r.ok && now) keepPlan(b, now); return r; }),
        owner('POST', '/notes', ({ user, body }) => (body.agent !== '' && !agents(user).includes(body.agent) ? { error: 'There is no page for this agent.' } : b.agents.notebook.save(Number(body.brandId), body.agent, body.text, user))),
        owner('POST', '/permissions/:id/end', ({ user, params }) => grants.end(b, params.id, 'Taken back by the owner', user)),
      ],
      jobs: [{ name: 'look at the numbers', every: 300_000, run: () => look(b) }],
      claude: managerTools(b), agent: managerAgent(b),
    };
  },
};
