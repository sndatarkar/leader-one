// base.agents: what a tool may ask of the agents. Each call is described in ARCHITECTURE.md, "What the base gives a tool".
// results, mayWork, shift and waits need to know the tools, so base/tools.mjs puts the real ones in.
import { ask } from '../together.mjs';
import { close, closeComments } from './actions.mjs';
import * as checks from './checks.mjs';
import * as comments from './comments.mjs';
import * as decisions from './decisions.mjs';
import * as grants from './grants.mjs';
import { rulesFor, switchOn } from './learn.mjs';
import * as notes from './notes.mjs';
import * as plans from './plans.mjs';
import * as proposals from './proposals.mjs';
import * as questions from './questions.mjs';
import { usedBetween } from './runs.mjs';
import * as specialists from './specialists.mjs';
import * as tests from './tests.mjs';

const STEPS = ['call', 'email', 'sample', 'quote'], LATER = { error: "This can't be carried out now, so it stays open." };
// What a yes to each kind of proposal does, in the same step as the yes. The Manager adds "goal" when it starts: b.agents.carry.goal = (proposal, user) => …
const carryOf = (b) => ({
  plan: (p, user) => plans.putInForce(b, p.content, user, { proposalId: p.id }),
  // content: { type, line, note, fill }
  step({ content: c, customerId, brandId }, user) {
    if (!STEPS.includes(c.type)) return { error: 'There is no next step of this kind.' };
    return b.next.add({ type: c.type, customerId, brandId, line: c.line ?? null, note: c.note ?? null, fill: c.fill ?? {}, user });
  },
  // content: { text, brandPage: true for "How we work", otherwise the page of the agent it is about }
  note({ content: c, tool, brandId }, user) { const page = c.brandPage === true ? '' : tool, old = notes.read(b, brandId, page).text; return typeof c.text !== 'string' || !c.text.trim() ? { error: 'There is no line to add.' } : notes.save(b, brandId, page, [old, c.text.trim()].filter(Boolean).join('\n'), user); },
  rule: (p, user) => switchOn(b, p, user), test: (p, user) => tests.begin(b, p, user), freedom: (p, user) => grants.give(b, p, user), specialist: (p, user) => specialists.begin(b, p, user),
});

export function agentsPart(b) {
  const carry = carryOf(b), part = {
    // ---------- a draft ----------
    comment: (d, user) => comments.add(b, d, user, (x) => closeComments(b, x)), // the person's new words are the answer to what the agent asked
    comments: (tool, ref) => comments.of(b, tool, ref),
    takeBack: (id, user) => comments.takeBack(b, id, user, (c) => closeComments(b, c)),
    putBack: (id, user, how) => comments.putBack(b, id, user, how),
    opened: (d, user) => decisions.opened(b, d, user),
    // ref: the work the draft came from, when it has another name. Comments and questions about both are closed in the same step
    decided: (d, user) => b.together(() => { const r = decisions.decided(b, d, user); if (r.error) return r; for (const ref of new Set([d.draft, d.ref ?? d.draft])) close(b, { tool: d.tool, ref }); grants.review(b); return r; }),
    reopen: (d) => decisions.reopen(b, d),
    close: (d) => close(b, d),
    verdict: (d) => checks.verdict(b, d),
    checked: (user) => checks.checked(b, user),
    side: (d) => tests.side(b, d),
    draftsADay: (tool) => ask(b, 'SELECT drafts_a_day n FROM agents WHERE tool=?').get(tool)?.n ?? 20,
    // The rules that a run of this tool hears: the owner's own and what was learned. For a tool that must not let them out
    told: (tool, brandId) => [ask(b, 'SELECT rules FROM agents WHERE tool=?').get(tool)?.rules, ...rulesFor(b, { tool, agent: tool, kind: null, brandIds: [brandId] })].filter(Boolean), // kind null: of every kind
    // ---------- a person's answers ----------
    questions: (user) => questions.waiting(b, user).flatMap(q => part.shown(q)),
    shown: (q) => [q], // what a person needs to answer. base/agents/actions.mjs puts the real one in, because it knows the tools
    answerQuestion: (id, text, user) => questions.answer(b, id, text, user), putAway: (id, user) => questions.putAway(b, id, user),
    propose: (p) => proposals.propose(b, p),
    proposals: () => proposals.open(b), proposal: (id) => proposals.get(b, id),
    answer: (id, yes, user) => proposals.answer(b, id, yes, user, (p) => (Object.hasOwn(carry, p.kind) ? carry[p.kind](p, user) : LATER)),
    carry,
    // ---------- the plan, the notebook and the results ----------
    planNow: (brandId) => plans.planNow(b, brandId),
    planLimits: (days) => plans.limitsOf(b, days),
    putPlan: (plan, user) => plans.putInForce(b, plan, user),
    endPlan: (brandId, why, user) => plans.end(b, brandId, why, user),
    notebook: { read: (brandId, agent) => notes.read(b, brandId, agent), save: (brandId, agent, text, user) => notes.save(b, brandId, agent, text, user) },
    results: () => ({ rows: [], failed: [] }), mayWork: () => false, waits: () => null,
    // ---------- its shifts. Both only read, so work() may ask them ----------
    shift: () => null, // the one that is open now and what it used. null: none is, or it works without them
    used: (tool, { from, to }) => usedBetween(b, tool, from, to),
  }; return part;
}
