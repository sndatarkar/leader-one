// An agent that is only code says itself what it does, and an owner who isn't named for Prospector neither sees nor moves its agent. Everyone here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { claim, end } from '../base/agents/runs.mjs';
import { allTools, makeTools } from '../base/tools.mjs';
import * as parts from '../base/ui/parts.mjs';
import { agentHtml, foundHtml, runLine, stateLine, topHtml } from '../base/ui/agents.mjs';
import { agentHtml as roomHtml } from '../tools/manager/screen.mjs';
import { shortState } from '../tools/manager/rules.mjs';
import { makeOffice } from './helpers/base.mjs';

const P = { ...parts, foundHtml, runLine, stateLine }, { found } = await allTools(), HOUR = 3_600_000;
const office = (only = found) => { const w = makeOffice(), tools = makeTools({ O: w.O, found: only, now: w.clock.now, log() {}, outside: { google: { ready: async () => false } } }); w.db.prepare(`INSERT INTO users (id,username,name,pass_hash,role) VALUES (7,'o7','Sample 7','x','owner')`).run(); return { ...w, tools, agents: tools.agents, other: { id: 7, role: 'owner', active: 1, name: 'Sample 7' }, of: (id, user = w.owner) => tools.agents.list(user).agents.find(a => a.tool === id) }; };

test('Leader: on without the question about Claude, and its own words in place of runs, in Settings and in the control room', () => {
  const w = office(); assert.equal(w.agents.turn('leader', { on: true }, w.owner).ok, true); assert.match(w.agents.turn('mailer', { on: true }, w.owner).error, /Claude account/); const a = w.of('leader'), now = w.clock.t, room = { permissions: [], decisions: {} };
  assert.deepEqual([a.code, a.state], [true, 'nothing to do']); assert.match(stateLine(a, now)[1], /^No plan is in force/); assert.match(roomHtml(P, a, { room, runs: [], now }), /No plan is in force/); assert.match(topHtml(a, now), /data-a="pause"/); for (const h of [topHtml(a, now), agentHtml(a, now), roomHtml(P, a, { room, runs: [], now })]) assert.doesNotMatch(h, /Run now|runs? today|Claude model|Nothing to do|last runs/); assert.equal(shortState(a)[1], 'Waits', 'not ready, when it says what is missing');
  const on = { ...a, state: 'working', line: 'Searching for the plan: Gym in Sadar.' }; for (const h of [topHtml(on, now), roomHtml(P, on, { room, runs: [], now })]) { assert.match(h, /Searching for the plan: Gym in Sadar\./); assert.doesNotMatch(h, /data-a="stop"|undefined/); } assert.equal(w.of('mailer').code, undefined);
  w.clock.t += 9 * HOUR; assert.deepEqual([w.of('leader').state, w.of('leader').why], ['resting', 'hours']); w.agents.pause('leader', w.owner); assert.equal(w.of('leader').state, 'paused'); assert.match(topHtml(w.of('leader'), now), /data-a="resume"/);
});
test('what it says can break without harm, and only an agent that is only code may say it', () => {
  const tool = (agent) => [{ id: 'demo', dir: '', why: null, name: 'Demo', tool: { id: 'demo', name: 'Demo', group: 'find', job: 'x', access: 'team', needs: [], takes: [], changes: [], start: () => ({ today: () => [], routes: [], jobs: [], claude: [], agent: { job: 'x', kinds: [], ...agent } }) } }];
  const w = office(tool({ doing() { throw new Error('call 90000 10001'); } })); w.agents.turn('demo', { on: true }, w.owner); assert.deepEqual([w.of('demo').state, w.of('demo').line], ['nothing to do', "The app couldn't look"]); const plain = office(tool({})); plain.agents.turn('demo', { on: true }, plain.owner); assert.equal(stateLine(plain.of('demo'), 0)[1], 'Nothing to do');
  assert.match(office(tool({ doing: 'x' })).tools.list()[0].why, /doing of its agent must be a function/); assert.match(office(tool({ doing() {}, kinds: [{}] })).tools.list()[0].why, /only for one that is only code/);
});
test('an owner who is not named for Prospector neither sees its agent and runs, nor moves it. Pause all still holds it', async () => {
  const w = office(), r = claim(w.tools.base, { tool: 'prospector', kind: 'prospect', refs: ['p:1:1'] }); end(w.tools.base, r.id, { state: 'done' }); assert.equal(w.agents.turn('prospector', { on: true, paidOff: true }, w.owner).ok, true); assert.equal(w.agents.list(w.owner).runs.length, 1); assert.doesNotMatch(JSON.stringify(w.agents.list(w.other)), /rospector/); assert.deepEqual(w.agents.list(w.other).runs, []); assert.ok(w.agents.run(r.id, w.other).error);
  const ask = async (path, body, as) => (await w.tools.answer(as, 'POST', new URL('http://localhost/api/base/agents/prospector/' + path), async () => JSON.stringify(body))).data, row = () => JSON.stringify(w.db.prepare(`SELECT * FROM agents WHERE tool='prospector'`).get()), before = row();
  for (const [path, body] of [['on', { on: false }], ['on', { on: true, paidOff: true }], ['pause', {}], ['resume', {}], ['run', {}], ['stop', {}], ['settings', { runs: 3 }]]) assert.equal((await ask(path, body, w.other)).error, "You can't do this.", path); assert.equal(row(), before);
  assert.equal((await ask('settings', { runs: 3 }, w.owner)).ok, true); assert.equal(w.agents.pauseAll(w.other).ok, true); assert.equal(w.of('prospector').state, 'paused'); assert.equal(w.agents.pause('leader', w.gita).error, 'Only the owner can do this.');
});
