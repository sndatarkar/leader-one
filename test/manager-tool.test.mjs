// The Manager on an empty database: who may do what, the goal, the plan, its look, its evening lines, and Claude's one action.
import test from 'node:test';
import assert from 'node:assert/strict';
import { claim } from '../base/agents/runs.mjs';
import { allTools, changeTools, makeTools } from '../base/tools.mjs';
import { dayOf } from '../tools/manager/rules.mjs';
import { makeOffice, MEET, RAJ } from './helpers/base.mjs';

const { found } = await allTools(), manager = found.find(f => f.id === 'manager'), DAY = 86_400_000, MIN = 60_000, at = (s) => Date.parse(`${s}+05:30`), NOON = at('2027-01-14T12:00');
const GYM = { group: 'Fitness / Sports', city: 'Sample City', areas: ['Sample Nagar'], searches: 2, emails: 30 }, GUESSES = { quotes: 0.5, samples: 0.5, calls: 0.5, answers: 0.5, emails: 0.5, finds: 0.9 };
// rows: what a made-up tool counts. It stands in for Leader and Mailer
function office({ rows = null, others = [] } = {}) {
  const made = makeOffice(), w = { ...made, count_: made.count }, said = [], count = { rows }; w.clock.t = NOON;
  const counter = { id: 'counter', name: 'Counter', group: 'find', job: 'Counts', access: 'team', needs: [], takes: [], changes: [], start: () => ({ today: () => [], routes: [], jobs: [], claude: [], agent: { job: 'Counts', kinds: [], results: () => count.rows } }) };
  const only = [{ ...manager }, ...(rows ? [{ id: 'counter', tool: counter, name: 'Counter', why: null }] : []), ...others]; changeTools(w.db, only, { now: w.clock.now, log: (x) => said.push(x) });
  const make = (run = null) => makeTools({ O: w.O, found: only.map(f => ({ ...f })), now: w.clock.now, log: (...a) => said.push(a.join(' ')), run }), tools = make(), b = tools.base;
  const ask = async (method, p, body, as = w.owner) => { const r = await tools.answer(as, method, new URL('http://localhost/api/' + p), async () => JSON.stringify(body ?? {})); return { code: r.code, ...r.data }; }, get = (p, as) => ask('GET', `manager/${p}`, undefined, as), post = (p, body, as) => ask('POST', `manager/${p}`, body, as);
  const goal = (o) => ({ brandId: RAJ, what: 'clients', n: 2, from: dayOf('2027-01-14'), by: dayOf('2027-06-30'), guesses: GUESSES, ...o }), plan = (o) => ({ brandId: RAJ, from: dayOf('2027-01-14'), to: dayOf('2027-01-21'), lowestScore: 60, lines: [GYM], calls: 8, samples: 1, quotes: 1, ...o });
  const good = (r) => { assert.equal(r.error, undefined, r.error); return r; }, undo = (r, as = w.owner) => b.undo.back(r.undo, as), look = async () => { await tools.runJobs(); w.clock.t += 6 * MIN; await tools.runJobs(); }, jobs = (as = w.owner) => tools.today(as).filter(j => j.tool === 'manager');
  // a run of its agent, as Claude's connection sees it
  const inRun = (ref) => { const { id } = claim(b, { tool: 'manager', kind: 'plan', refs: [ref] }); return make(id).claude; }, work = () => tools.agents.list(w.owner).agents.find(a => a.tool === 'manager') && b && manager.tool.start(b).agent.kinds[0].work().map(x => x.ref);
  return { ...w, b, tools, said, count, ask, get, post, goal, plan, good, undo, look, jobs, inRun, work };
}

test('the owner only: every address refuses a team member and a stranger', async () => {
  const w = office(), { routes } = manager.tool.start(w.b); assert.ok(routes.length >= 11); assert.ok(routes.every(r => r.who === 'owner'));
  for (const r of routes) for (const as of [w.gita, w.ravi, { id: 99, role: 'owner', active: 0 }]) assert.equal((await w.ask(r.method, 'manager' + r.path.replace(/:\w+/g, '1'), {}, as)).code, 403, r.path);
  assert.deepEqual(w.tools.menu(w.gita), []); assert.equal(w.tools.screen(w.gita, 'manager', 'screen.mjs'), null); w.good(await w.post('goal', w.goal())); assert.deepEqual(w.jobs(w.gita), []); assert.deepEqual(w.b.evening(w.gita), []); assert.deepEqual(w.said, []);
});
test('with every other tool off and nothing in it, each page opens and says so', async () => {
  const w = office(), x = w.good(await w.get('plan')); assert.equal(x.goal, null); assert.equal(x.plan, null); assert.deepEqual(x.kinds, []); assert.deepEqual(x.off, []); assert.equal(x.since, null);
  const r = w.good(await w.get('room')); assert.deepEqual([r.decisions, r.permissions, r.lookedAt], [{}, [], null]); assert.deepEqual(w.good(await w.get('way')).rows, []); assert.equal(w.good(await w.get('notes')).brands.length, 2); assert.deepEqual(w.jobs(), []); assert.deepEqual(w.b.evening(w.owner), []);
  w.db.exec(`UPDATE brands SET profile_json=json_set(profile_json,'$.quotes',json('false'))`); assert.equal(w.good(await w.get('plan')).brand, null); assert.match((await w.post('goal', w.goal())).error, /No brand/); assert.deepEqual(w.jobs(), []); await w.look(); assert.deepEqual(w.said, []);
});

test('a goal: set, changed and taken back, each with Undo', async () => {
  const w = office(), one = w.good(await w.post('goal', w.goal())); assert.equal(one.said, 'The goal is set'); const two = w.good(await w.post('goal', w.goal({ n: 9 }))); assert.equal((await w.get('plan')).goal.n, 9); assert.equal(w.count_('manager_goals'), 2);
  assert.match(w.undo(one).error, /changed again/); w.good(w.undo(two)); assert.equal((await w.get('plan')).goal.id, one.id); assert.equal(w.count_('manager_goals'), 1); assert.match((await w.post('goal/end', { brandId: RAJ, id: two.id })).error, /Another goal/); const end = w.good(await w.post('goal/end', { brandId: RAJ, id: one.id })); assert.equal((await w.get('plan')).goal, null); assert.match((await w.post('goal/end', { brandId: RAJ, id: one.id })).error, /no goal/); w.good(w.undo(end)); assert.equal((await w.get('plan')).goal.id, one.id);
});
test('only the owner sets or ends a goal, also against a wrong call and in SQL', async () => {
  const w = office(); for (const who of [w.gita, null, undefined, { id: 99, role: 'owner', active: 1 }]) assert.match(w.b.agents.carry.goal({ content: w.goal(), brandId: RAJ }, who).error, /Only the owner/);
  assert.match((await w.post('goal', w.goal({ brandId: MEET }))).error, /can have a goal/); const bad = await w.post('goal', w.goal({ n: 0 })); assert.equal(bad.box, 'n');
  const put = (by) => w.db.prepare(`INSERT INTO manager_goals (brand_id,what,n,from_at,by_at,set_by,set_at) VALUES (1,'clients',1,1,2,?,1)`).run(by); assert.throws(() => put(2), /only the owner sets/); put(1); assert.throws(() => put(1), /UNIQUE/);
  assert.throws(() => w.db.exec('UPDATE manager_goals SET n=5'), /never rewritten/); assert.throws(() => w.db.exec('UPDATE manager_goals SET ended_at=1, ended_by=2'), /only the owner ends/); assert.throws(() => w.db.exec('UPDATE manager_goals SET ended_at=1'), /only the owner ends/); assert.throws(() => w.db.exec('UPDATE manager_goals SET ended_by=1'), /CHECK/);
  w.db.exec('UPDATE users SET active=0 WHERE id=1'); assert.match(w.b.agents.carry.goal({ content: w.goal(), brandId: RAJ }, w.owner).error, /Only the owner/);
});
test('a yes to a proposed goal sets it, and not while the Manager is off', async () => {
  const w = office(), { brandId, ...content } = w.goal(), p = w.good(w.b.agents.propose({ kind: 'goal', tool: 'manager', brandId, topic: 'goal', content })); w.b.setSetting('toolsOff', ['manager']); assert.match(w.b.agents.answer(p.id, true, w.owner).error, /Switch the Manager on/); assert.equal(w.b.agents.proposal(p.id).state, 'open');
  w.b.setSetting('toolsOff', []); assert.match(w.b.agents.answer(p.id, true, w.gita).error, /Only the owner/); w.good(w.b.agents.answer(p.id, true, w.owner)); assert.equal((await w.get('plan')).goal.n, 2);
});

test('the numbers: what is counted, what is not known, and never a zero for it', async () => {
  const w = office(), { id } = w.add(), add = (what, more) => w.b.history.add({ customerId: id, brandId: RAJ, tool: 'caller', what, user: w.owner, ...more }); w.good(await w.post('goal', w.goal()));
  add('call'); add('quote_sent', { amountPaise: 100 }); add('call', { test: true }); add('call', { brandId: MEET }); add('reply'); const x = await w.get('plan'), n = (k) => x.steps.find(s => s.id === k); assert.deepEqual(x.steps.map(s => s.id), ['finds', 'emails', 'answers', 'calls', 'samples', 'quotes', 'clients']);
  assert.deepEqual(['calls', 'quotes', 'samples', 'answers', 'clients', 'finds', 'emails'].map(k => n(k).n), [1, 1, 0, 1, 0, null, null]); assert.match(n('finds').note, /Leader doesn't count this/); assert.match(n('emails').note, /0 emails have left/); assert.equal(x.have, 0); assert.equal(x.since, NOON);
  assert.equal(x.back.can, true); assert.ok(n('quotes').week >= 1); assert.equal(n('quotes').guess, true, 'it rests on a guess');
  w.good(await w.post('goal', w.goal({ guesses: {} }))); const y = await w.get('plan'); assert.equal(y.back.can, null); assert.ok(y.steps.every(s => s.week === null)); assert.deepEqual(y.off, []);
});
test('what is under way is taken off what a week needs, each customer once', async () => {
  const w = office(); w.good(await w.post('goal', w.goal({ n: 1, by: dayOf('2027-01-28') }))); const need = async () => (await w.get('plan')).back; const before = await need(), { id } = w.add(); w.b.customers.setStatus(id, RAJ, 'interested', w.owner);
  for (const what of ['call', 'sample_sent', 'quote_sent']) w.b.history.add({ customerId: id, brandId: RAJ, tool: 'caller', what, user: w.owner }); const after = await need(); assert.equal(before.can, false, 'two weeks are too short for a first email'); assert.equal(after.can, false); w.b.customers.setStatus(w.add({ name: 'Demo Two', phone: '90000 20002' }).id, RAJ, 'interested', w.owner);
  const two = w.b.customers.find('Demo Two', w.owner)[0].id; w.b.history.add({ customerId: two, brandId: RAJ, tool: 'quoter', what: 'quote_sent', user: w.owner }); assert.equal((await need()).can, true, 'two open quotes at one in two are enough');
});
test('results of the tools: 21 days for an email, one that fails is said, and Prospector is never in a number', async () => {
  const row = (group, n) => ({ group, area: 'Sample Nagar', n }), w = office({ rows: [row('Dental / Ortho', { wrote: 300, answered: 6, found: 400 }), row('Fitness / Sports', { wrote: 300, answered: 21, found: 400 })] }); const { id } = w.add(); w.b.history.add({ customerId: id, brandId: RAJ, tool: 'caller', what: 'note', text: 'x', user: w.owner });
  w.good(await w.post('goal', w.goal())); let x = await w.get('plan'); assert.equal(x.steps[0].n, 800); assert.equal(x.steps[1].n, null, 'too early'); assert.match(x.steps[1].note, /^Too early/); assert.deepEqual(x.own.emails, { got: 27, of: 600 }); assert.deepEqual(x.kinds.map(k => k.fact), [true, true]);
  w.clock.t += 22 * DAY; x = await w.get('plan'); assert.equal(x.steps[1].n, 600); w.count.rows = [row('Gym', { found: null })]; x = await w.get('plan'); assert.equal(x.steps[0].n, null, 'not known is not none'); w.count.rows = 'broken'; x = await w.get('plan'); assert.equal(x.failed.length, 1); assert.equal(x.steps[0].n, null);
  const p = w.prospect('coach.example'); w.b.customers.fill(); const who = w.of('prospector', p); w.b.history.add({ customerId: who, brandId: RAJ, tool: 'prospector', what: 'call', user: w.owner }); w.b.customers.setStatus(who, RAJ, 'interested', w.owner); x = await w.get('plan'); assert.equal(x.steps.find(s => s.id === 'calls').n, 0); assert.doesNotMatch(JSON.stringify([await w.get('way'), x, await w.get('room')]), /coach/);
});

test('a plan: only the owner starts, changes and ends it, never above the limits, and the last one is kept for the next', async () => {
  const w = office(), one = w.good(await w.post('plan', w.plan())); assert.equal(w.b.agents.planNow(RAJ).calls, 8); assert.match((await w.post('plan', w.plan({ calls: 9 }))).error, /Another plan is in force/, 'a page from before'); const two = w.good(await w.post('plan', w.plan({ calls: 9, planId: one.id }))), planId = two.id; assert.match((await w.post('plan', w.plan({ calls: 99999, planId }))).error, /The most is/); assert.match((await w.post('plan', w.plan({ calls: null, planId }))).error, /whole number/); assert.match((await w.post('plan', w.plan({ brandId: MEET }))).error, /can't have a plan/); assert.equal(w.b.agents.planNow(RAJ).calls, 9);
  assert.match(w.undo(one).error, /changed again/); assert.match((await w.post('plan/end', { brandId: RAJ, id: one.id })).error, /Another plan/); const end = w.good(await w.post('plan/end', { brandId: RAJ, id: planId })); assert.equal(w.b.agents.planNow(RAJ), null); w.good(w.undo(end)); assert.equal(w.b.agents.planNow(RAJ).calls, 9); w.clock.t += 8 * DAY; const x = await w.get('plan'); assert.equal(x.plan, null); assert.equal(x.last.calls, 9); assert.deepEqual(x.last.lines, [GYM]);
  assert.match(w.b.agents.putPlan(w.plan(), w.gita).error, /Only the owner/);
});
test('a plan that begins later is not replaced by a page that showed none', async () => {
  const w = office(), later = w.good(await w.post('plan', w.plan({ from: dayOf('2027-01-18'), to: dayOf('2027-01-25') }))); assert.equal((await w.get('plan')).plan, null); assert.match((await w.post('plan', w.plan())).error, /begins later stands already/); assert.equal(w.db.prepare('SELECT id FROM agent_plans WHERE ended_at IS NULL').get().id, later.id);
  w.good(await w.post('plan', w.plan({ planId: later.id }))); w.clock.t += 8 * DAY; w.good(await w.post('plan', w.plan({ from: dayOf('2027-01-22'), to: dayOf('2027-01-29') }))); // the days of that one are over
});
test('a goal goes by the same first day as the page, also when only Prospector knows an earlier one', async () => {
  const w = office(); w.clock.t = at('2027-01-10T12:00'); const p = w.prospect('coach.example'); w.b.customers.fill(); w.b.history.add({ customerId: w.of('prospector', p), brandId: MEET, tool: 'prospector', what: 'reply', user: w.owner }); w.clock.t = NOON; const { id } = w.add(); w.b.history.add({ customerId: id, brandId: RAJ, tool: 'caller', what: 'note', text: 'x', user: w.owner });
  assert.equal((await w.get('plan')).since, NOON); assert.ok((await w.post('goal', w.goal({ from: dayOf('2027-01-11') }))).error); w.good(await w.post('goal', w.goal({ from: dayOf('2027-01-14') })));
});
test('the notebook: the page of the brand and of each agent, 2,000 letters, the owner only', async () => {
  const w = office(), r = w.good(await w.post('notes', { brandId: RAJ, agent: 'mailer', text: 'Be kind' })); assert.equal(w.b.agents.notebook.read(RAJ, 'mailer').text, 'Be kind'); w.good(w.undo(r)); assert.equal(w.b.agents.notebook.read(RAJ, 'mailer').text, '');
  assert.match((await w.post('notes', { brandId: RAJ, agent: '', text: 'x'.repeat(2001) })).error, /1 letter too many/); assert.match((await w.post('notes', { brandId: RAJ, agent: 'leader', text: 'x' })).error, /no page/); assert.match((await w.post('notes', { brandId: RAJ, text: 'x' })).error, /no page/);
});
test('a permission is seen and taken back at once, and none can be given', async () => {
  const w = office(), p = w.good(w.b.agents.propose({ kind: 'freedom', tool: 'mailer', brandId: RAJ, topic: 'followup', content: { kind: 'followup' } })); assert.match(w.b.agents.answer(p.id, true, w.owner).error, /can't be given/); assert.deepEqual((await w.get('room')).permissions, []);
  w.db.prepare(`INSERT INTO agent_grants (tool,agent,kind,brand_id,given_by,from_at) VALUES ('mailer','mailer','followup',1,1,?)`).run(NOON); const [g] = (await w.get('room')).permissions; assert.equal(g.kind, 'Follow-ups'); w.good(await w.post(`permissions/${g.id}/end`)); assert.deepEqual((await w.get('room')).permissions, []); assert.match((await w.post(`permissions/${g.id}/end`)).error, /ended already/);
  assert.equal(w.db.prepare('SELECT ended_by, why FROM agent_grants').get().why, 'Taken back by the owner');
});
test('a proposal names its customer, and one about a tool the owner may not open stays hidden', async () => {
  const w = office(), { id } = w.add(), step = w.good(w.b.agents.propose({ kind: 'step', tool: 'mailer', brandId: RAJ, topic: 'call', content: { type: 'sample' }, customerId: id })); assert.equal((await w.get(`proposals/${step.id}`)).name, 'Sample Shop');
  const who = w.prospect('coach.example'); w.b.customers.fill(); const p = w.good(w.b.agents.propose({ kind: 'note', tool: 'prospector', brandId: MEET, topic: 'x', content: { text: 'y' }, customerId: w.of('prospector', who) })); assert.equal(w.jobs().length, 2); w.db.exec('UPDATE users SET prospects=0 WHERE id=1'); assert.equal(w.jobs().length, 1); assert.match((await w.get(`proposals/${p.id}`)).error, /Can't find/); assert.deepEqual(w.b.evening(w.owner), ['1 proposal waits.']);
});
test('decisions: approved as it was, changed, skipped', async () => {
  const w = office(), { id } = w.add(), d = (n, more) => w.b.agents.decided({ tool: 'mailer', draft: `m${n}`, kind: 'first', brandId: RAJ, agent: 'mailer', runId: 1, customerId: id, ...more }, w.owner), open = (n) => w.b.agents.opened({ tool: 'mailer', draft: `m${n}`, kind: 'first', brandId: RAJ, agent: 'mailer', runId: 1, customerId: id }, w.owner);
  for (let i = 1; i <= 3; i++) open(i); w.clock.t += MIN; d(1, { result: 'approved', before: 'a b', after: 'a b' }); d(2, { result: 'approved', before: 'a b', after: 'a c' }); d(3, { result: 'skipped', reason: 'draft' }); const [x] = (await w.get('room')).decisions.mailer; assert.deepEqual([x.name, x.of, x.same, x.changed, x.skipped, x.sentBack], ['First emails', 3, 1, 1, 1, 0]);
});

test('work in progress: who answered or has a next step, the furthest first, without the blocked, the clients and the lost', async () => {
  const w = office(); let n = 0; const person = (status, whats = [], brand = RAJ) => { const { id } = w.add({ name: `Sample ${++n}`, phone: `90000 3000${n}` }); for (const what of whats) w.b.history.add({ customerId: id, brandId: brand, tool: 'caller', what, user: w.owner }); if (status) w.b.customers.setStatus(id, brand, status, w.owner); return id; };
  const quote = person('interested', ['quote_sent']), reply = person('replied', ['reply']), planned = person(null); w.b.next.add({ type: 'call', customerId: planned, brandId: RAJ, fill: { why: 'Referral' }, user: w.owner }); person('contacted', ['email_sent']); person('client'); person('lost'); w.b.dnc.block(person('replied', ['reply']), 'No', w.owner);
  const r = await w.get('way'); assert.deepEqual(r.rows.map(x => x.id), [quote, reply, planned]); assert.equal(r.written, 1); assert.equal(r.rows[2].next.type, 'call'); assert.deepEqual(r.rows[0].marks.map(m => m.name), ['Found', 'Wrote', 'Talked', 'Sample sent', 'Quote', 'Client']); assert.deepEqual((await w.get(`way?brand=${MEET}`)).rows, []);
});

test('the look: three times a day or after a change, and the evening and Today go by it', async () => {
  const w = office(); await w.look(); assert.equal((await w.get('room')).lookedAt, null, 'nothing to look at'); w.good(await w.post('goal', w.goal())); assert.deepEqual(w.jobs().map(j => [j.id, j.group]), [['no-plan', 'today']]);
  await w.look(); const first = (await w.get('room')).lookedAt; assert.ok(first); await w.look(); assert.equal((await w.get('room')).lookedAt, first, 'not again before the next time'); w.good(await w.post('plan', w.plan())); assert.equal((await w.get('room')).lookedAt, null, 'it was about no plan'); assert.deepEqual(w.jobs(), []);
  w.clock.t = at('2027-01-18T12:10'); await w.look(); assert.ok((await w.get('room')).lookedAt > first); assert.match(w.b.evening(w.owner)[0], /^Goal: 0 of 2 new clients, 163 days left\. Behind on calls\.$/);
  w.clock.t = at('2027-07-01T10:00'); assert.deepEqual(w.jobs().map(j => j.id), ['goal-over']); assert.match(w.b.evening(w.owner)[0], /its day is over\.$/); w.tools.switchTool(w.owner, 'manager', false); assert.deepEqual(w.jobs(), []); assert.deepEqual(w.b.evening(w.owner), []); assert.equal((await w.get('plan')).code, 404); assert.deepEqual(w.said, []);
});

// ---------- Claude ----------
const REF = 'plan:2027-01-14';
async function behind(o) { const w = office(o); w.good(await w.post('goal', w.goal())); w.good(await w.post('plan', w.plan())); await w.look(); if (!o) assert.deepEqual(w.work(), [], 'the first day nothing is off'); w.clock.t = at('2027-01-18T12:10'); await w.look(); assert.deepEqual(w.work(), [REF]); return w; }
const offer = (o) => ({ week: '2027-01-14', lowestScore: 60, lines: [GYM], calls: 6, samples: 1, quotes: 1, ...o });
test('Claude proposes another plan, which changes nothing until the owner says yes', async () => {
  const w = await behind(), c = w.inRun(REF); assert.deepEqual(c.list().map(t => t.name), ['plan_to_look_at', 'propose_plan']); const given = await c.call('plan_to_look_at'); assert.match(given.what_is_off.join(), /Behind on calls/); assert.equal(given.week, '2027-01-14'); assert.doesNotMatch(JSON.stringify(given), /90000|@/);
  assert.equal((await c.call('propose_plan', offer({ week: '2027-01-07' }))).error, 'This is not part of your work. Leave it out.'); w.good(await c.call('propose_plan', offer())); assert.equal(w.b.agents.planNow(RAJ).calls, 8); assert.match((await c.call('propose_plan', offer({ calls: 5 }))).error, /saved already/); assert.deepEqual(w.work(), []);
  const [j] = w.jobs(); assert.equal(j.approve, true); assert.equal(j.group, 'approve'); const p = await w.get(`proposals/${j.id.slice(9)}`); assert.equal(p.proof.why, 'Behind on calls: 0 of the 8 in this plan are done, and 4 should be by now. This plan would change: Calls, 6 instead of 8.', 'code writes the reason'); assert.equal(p.now.calls, 8); assert.match(w.b.evening(w.owner)[1], /^1 proposal waits\.$/);
  assert.match((await w.ask('POST', `base/agents/proposals/${p.id}/answer`, { yes: true }, w.gita)).error, /Only the owner/); w.good(await w.ask('POST', `base/agents/proposals/${p.id}/answer`, { yes: true })); assert.equal(w.b.agents.planNow(RAJ).calls, 6); assert.deepEqual(w.jobs(), []); await w.look(); assert.deepEqual(w.work(), [], 'asked once for each plan');
});
test('what Claude may not propose', async () => {
  const w = await behind(), c = w.inRun(REF), no = async (o, re) => assert.match((await c.call('propose_plan', offer(o))).error ?? 'no error', re, JSON.stringify(o));
  await no({ calls: 99999 }, /The most is/); await no({ calls: -1 }, /whole number/); await no({ lines: [{ ...GYM, group: 'Public place' }] }, /doesn't know/); await no({ lines: [{ ...GYM, areas: ['Demo Road'] }] }, /not in "areas"/); await no({ lines: [{ ...GYM, city: 'Other City' }] }, /not in "areas"/); await no({ lines: 'x' }, /list/); await no({ calls: 8 }, /in force/);
  assert.deepEqual(w.b.agents.proposals(), []); assert.equal(w.b.agents.planNow(RAJ).calls, 8); w.good(await c.call('propose_plan', offer({ why: 'Gyms answer more. Call 90000 12345.' }))); assert.doesNotMatch(JSON.stringify(w.b.agents.proposals()), /Gyms answer|12345/, 'its own words are never kept');
});
test('asked once for each plan, also when Claude saves nothing, and never about a name that holds a number', async () => {
  const w = await behind(), c = w.inRun(REF); await c.call('plan_to_look_at'); assert.deepEqual(w.work(), []); w.clock.t += DAY; await w.look(); assert.deepEqual(w.work(), []); w.good(await w.post('plan/end', { brandId: RAJ, id: w.b.agents.planNow(RAJ).id }));
  const x = office(); x.good(await x.post('goal', x.goal())); x.good(await x.post('plan', x.plan({ lines: [{ ...GYM, areas: ['Shop 90000 12345'] }] }))); x.clock.t = at('2027-01-18T12:10'); await x.look(); assert.ok((await x.get('plan')).off.length); assert.deepEqual(x.work(), []);
});
test('a proposal belongs to the plan it is about, and a yes is refused when another one is in force', async () => {
  const w = await behind(), c = w.inRun(REF); w.good(await c.call('propose_plan', offer())); const [p] = w.b.agents.proposals(), one = w.b.agents.planNow(RAJ).id, yes = () => w.ask('POST', `base/agents/proposals/${p.id}/answer`, { yes: true }); w.good(await w.post('plan', w.plan({ calls: 20, planId: one }))); assert.match((await yes()).error, /Another plan is in force now/); assert.equal(w.b.agents.planNow(RAJ).calls, 20);
  w.good(await w.post('plan/end', { brandId: RAJ, id: w.b.agents.planNow(RAJ).id })); assert.match((await yes()).error, /no longer in force/); w.good(await w.ask('POST', `base/agents/proposals/${p.id}/answer`, { yes: false }));
});
test('with the Manager off there is no plan for anybody, and its proposals rest', async () => {
  const w = await behind(), c = w.inRun(REF); w.good(await c.call('propose_plan', offer())); const [p] = w.b.agents.proposals(), other = w.good(w.b.agents.propose({ kind: 'note', tool: 'mailer', brandId: RAJ, topic: 'x', content: { text: 'y' } })), yes = () => w.ask('POST', `base/agents/proposals/${p.id}/answer`, { yes: true }); w.tools.switchTool(w.owner, 'manager', false);
  assert.equal(w.b.agents.planNow(RAJ), null); assert.deepEqual(w.b.agents.proposals().map(x => x.id), [other.id]); assert.ok(!(await w.ask('GET', 'base/briefing')).items.some(i => i.proposal?.id === p.id)); assert.match((await yes()).error, /Switch the Manager on/); w.tools.switchTool(w.owner, 'manager', true); assert.equal(w.b.agents.planNow(RAJ).calls, 8); w.good(await yes()); assert.equal(w.b.agents.planNow(RAJ).calls, 6);
});

// ---------- what a number counts ----------
test('a new client counts once, also after two were joined, and up to the end of the last day', async () => {
  const w = office(), person = (n) => w.add({ name: `Sample ${n}`, phone: `90000 4000${n}` }).id, have = async () => (await w.get('plan')).have; w.good(await w.post('goal', w.goal({ n: 5, by: dayOf('2027-01-20') }))); const [a, c, d] = [1, 2, 3].map(person); for (const i of [a, c]) w.b.customers.setStatus(i, RAJ, 'client', w.owner); assert.equal(await have(), 2); w.good(w.b.customers.join(a, c, w.owner)); assert.equal(await have(), 1);
  w.clock.t = at('2027-01-20T23:59'); w.b.customers.setStatus(d, RAJ, 'client', w.owner); assert.equal(await have(), 2); w.clock.t = at('2027-01-21T00:00'); w.b.customers.setStatus(person(4), RAJ, 'client', w.owner); const r = person(5); w.b.history.add({ customerId: r, brandId: RAJ, tool: 'caller', what: 'reply', user: w.owner }); w.clock.t += DAY; const x = await w.get('plan'); assert.equal(x.have, 2, 'after its last day'); assert.equal(x.steps.find(s => s.id === 'answers').n, 0); assert.match(w.jobs()[0].line, /^2 of 5/);
});
test('who answered: for this brand, for the first time', async () => {
  const w = office(), reply = (id, o) => w.b.history.add({ customerId: id, brandId: RAJ, tool: 'caller', what: 'reply', user: w.owner, ...o }), old = w.add().id, fresh = w.add({ name: 'Demo Two', phone: '90000 20002' }).id; reply(old); w.clock.t += 5 * DAY; w.good(await w.post('goal', w.goal({ what: 'answers', n: 9, from: dayOf('2027-01-19'), guesses: {} }))); const have = async () => (await w.get('plan')).have;
  reply(old); reply(fresh, { brandId: MEET }); reply(fresh, { test: true }); assert.equal(await have(), 0); reply(fresh); reply(fresh); assert.equal(await have(), 1);
});
test('our own rates: the same businesses on both sides, and a step that was skipped is not a failure', async () => {
  const w = office({ rows: [{ group: 'Gym', area: null, n: { found: 400, wrote: 0, answered: 0 } }] }), add = (id, ...whats) => whats.forEach(what => w.b.history.add({ customerId: id, brandId: RAJ, tool: 'caller', what, user: w.owner }));
  for (let i = 0; i < 4; i++) { const { id } = w.add({ name: `Sample ${i}`, phone: `90000 5000${i}` }); add(id, 'call', 'call', 'call', 'quote_sent'); if (!i) w.b.customers.setStatus(id, RAJ, 'client', w.owner); } const { own } = await w.get('plan'); assert.deepEqual(own, { answers: null, calls: null, samples: null, quotes: { got: 1, of: 4 }, emails: null, finds: null });
  add(w.add({ name: 'Sample 9', phone: '90000 50009' }).id, 'reply', 'call', 'sample_sent'); const two = (await w.get('plan')).own; assert.deepEqual(two.answers, { got: 1, of: 1 }); assert.deepEqual(two.calls, { got: 1, of: 5 }); assert.equal(two.samples, null);
});
test('a no to the last quote is not under way', async () => {
  const w = office(), { id } = w.add(), h = (what) => { w.clock.t += MIN; w.b.history.add({ customerId: id, brandId: RAJ, tool: 'quoter', what, user: w.owner }); }; h('quote_sent'); w.b.customers.setStatus(id, RAJ, 'interested', w.owner); w.good(await w.post('goal', w.goal({ n: 1, by: dayOf('2027-01-16'), guesses: { ...GUESSES, quotes: 1 } }))); const can = async () => (await w.get('plan')).back.can; assert.equal(await can(), true); h('quote_no'); assert.equal(await can(), false); h('quote_sent'); assert.equal(await can(), true);
});
test('a goal that is reached says so, and nothing is behind any more', async () => {
  const w = office(); w.good(await w.post('goal', w.goal({ n: 1, guesses: {} }))); w.b.customers.setStatus(w.add().id, RAJ, 'client', w.owner); assert.deepEqual(w.jobs(), [], 'no plan is asked for'); w.good(await w.post('plan', w.plan({ calls: 20 }))); w.clock.t = at('2027-01-18T12:00'); const x = await w.get('plan'); assert.equal(x.reached, true); assert.deepEqual(x.off, []); assert.match(w.b.evening(w.owner)[0], /It is reached\.$/);
});
test('a goal of calls: a limit and a number for each week', async () => { const w = office(); w.good(await w.post('goal', w.goal({ what: 'calls', n: 240, by: dayOf('2027-02-25'), guesses: { answers: 1, emails: 1, finds: 1 } }))); const x = await w.get('plan'); assert.equal(x.steps.at(-1).id, 'calls'); assert.equal(x.steps.at(-1).week, 40); });
test('a plan that was undone is not the last plan', async () => { const w = office(), r = w.good(await w.post('plan', w.plan({ calls: 33 }))); w.good(w.undo(r)); await w.look(); assert.equal((await w.get('plan')).last, null); });
test('an owner who is not named for Prospector: no page, no proposal and no first day from it', async () => {
  const w = office(), two = { id: 7, role: 'owner', active: 1 }; w.db.exec(`INSERT INTO users (id,username,name,pass_hash,role) VALUES (7,'two','Sample 7','x','owner')`); w.good(await w.post('notes', { brandId: MEET, agent: 'prospector', text: 'Private' })); assert.doesNotMatch(JSON.stringify(await w.get('notes', two)), /prospector|Private/); assert.match((await w.post('notes', { brandId: MEET, agent: 'prospector', text: 'x' }, two)).error, /no page/); assert.match(JSON.stringify(await w.get('notes')), /Private/);
  const p = w.prospect('coach.example'); w.b.customers.fill(); const who = w.of('prospector', p); w.b.history.add({ customerId: who, brandId: MEET, tool: 'base', what: 'note', text: 'x', user: w.owner }); assert.equal((await w.get('plan')).since, null); assert.ok(w.b.history.since()); const s = w.good(w.b.agents.propose({ kind: 'step', tool: 'manager', brandId: RAJ, topic: 'call', content: { type: 'email' }, customerId: who }));
  assert.match((await w.get(`proposals/${s.id}`, two)).error, /Can't find/); assert.deepEqual(w.jobs(two), []); assert.deepEqual(w.b.evening(two), []); assert.deepEqual((await w.ask('GET', 'base/agents/proposals', undefined, two)).proposals, []); assert.match((await w.ask('POST', `base/agents/proposals/${s.id}/answer`, { yes: false }, two)).error, /Can't find/); assert.equal((await w.ask('GET', 'base/agents/proposals')).proposals.length, 1);
});
test('a client of one brand can be on their way with the other', async () => { const w = office(), { id } = w.add(); w.b.customers.setStatus(id, MEET, 'client', w.owner); w.b.customers.setStatus(id, RAJ, 'interested', w.owner); assert.equal((await w.get('way')).rows.length, 1); assert.equal((await w.get(`way?brand=${MEET}`)).rows.length, 0); });

test('without a goal, a plan or something off Claude has nothing to do, and it never wakes by itself while off', async () => {
  const w = office(); assert.deepEqual(w.work(), []); for (const name of ['plan_to_look_at', 'propose_plan']) assert.equal(await w.tools.claude.call(name, offer()), null, 'there is no such action outside a run'); const a = w.tools.agents.list(w.owner).agents.find(x => x.tool === 'manager'); assert.equal(a.state, 'off'); assert.equal(a.most, 3); assert.equal(w.count_('agents'), 0);
  assert.doesNotMatch(w.tools.claude.list().map(t => t.name).join(), /goal|approve|answer|permission/);
});
