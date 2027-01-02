// Agents that work in shifts: when one is open, what it used, and that each belongs to one brand.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { nextShift, shiftNow, wrongShifts } from '../base/agents/rules.mjs';
import { OFFLINE, usedBetween } from '../base/agents/runs.mjs';
import { changeTools, findTools, makeTools } from '../base/tools.mjs';
import { LIST } from './fixtures/tools/shifter/tool.mjs'; // brand 2 from 10:00 to 12:30, brand 1 from 15:00 to 17:30, Wednesday to Sunday
import { makeOffice, MEET, RAJ } from './helpers/base.mjs';

const DAY = 86400_000, WED = Date.parse('2027-01-05T18:30:00Z'), at = (h, m = 0, day = 0) => WED + day * DAY + (h * 60 + m) * 60_000; // Wednesday 6 January, 0:00 in India
const MINUTE = 60_000, GOOD = { ok: true, state: 'done', why: null, error: null, said: null, turns: 1, tokens: 1 };

// ---------- the rules ----------
test('which shift is open, and until when a run may start', () => {
  assert.equal(shiftNow(LIST, at(9, 59)), null);
  assert.deepEqual(shiftNow(LIST, at(10)), { ...LIST[0], start: at(10), end: at(12, 30), mayStart: true });
  assert.equal(shiftNow(LIST, at(12, 15) - 1).mayStart, true); assert.equal(shiftNow(LIST, at(12, 15)).mayStart, false);
  assert.equal(shiftNow(LIST, at(12, 30)), null); assert.equal(shiftNow(LIST, at(15)).brandId, 1);
  for (const day of [5, 6]) assert.equal(shiftNow(LIST, at(11, 0, day)), null, 'Monday and Tuesday');
  assert.equal(shiftNow(LIST, at(11, 0, 4)).brandId, 2, 'Sunday'); assert.equal(shiftNow([], at(11)), null);
});
test('which shift comes next', () => {
  assert.equal(nextShift(LIST, at(9)).start, at(10)); assert.equal(nextShift(LIST, at(10)).start, at(15), 'the one that is open began already'); assert.equal(nextShift(LIST, at(18)).start, at(10, 0, 1));
  assert.deepEqual(nextShift(LIST, at(18, 0, 4)), { ...LIST[0], start: at(10, 0, 7), end: at(12, 30, 7) }, 'from Sunday evening to Wednesday'); assert.equal(nextShift([], at(10)), null);
  assert.equal(nextShift([{ ...LIST[0], days: [3] }], at(10)).start, at(10, 0, 7), 'once a week');
  assert.equal(nextShift([...LIST].reverse(), at(9)).brandId, 2, 'by time, not by their order');
});
test('what is wrong with shifts', () => {
  assert.equal(wrongShifts(LIST), null); assert.equal(wrongShifts([]), null);
  for (const [bad, re] of [[null, /list/], [[null], /brand/], [[{ ...LIST[0], brandId: 'x' }], /brand/], [[{ ...LIST[0], days: [7] }], /days/], [[{ ...LIST[0], days: [] }], /days/], [[{ ...LIST[0], to: 615 }], /30 minutes/], [[{ ...LIST[0], runs: 0 }], /runs/], [[{ ...LIST[0], checks: 31 }], /checks/], [[LIST[0], { ...LIST[1], from: 740 }], /same time/]]) assert.match(wrongShifts(bad), re);
  assert.equal(wrongShifts([LIST[0], { ...LIST[1], from: 750, to: 900 }]), null, 'one right after the other');
  assert.equal(wrongShifts([LIST[0], { ...LIST[1], days: [1], from: 600, to: 750 }]), null, 'the same hours on other days');
});

// ---------- what was used ----------
test('what a shift used', () => {
  const { b, db } = makeOffice(), run = (kind, started, { tool = 'shifter', state = 'done', error = null, tokens = 100 } = {}) => db.prepare('INSERT INTO agent_runs (lane,tool,kind,state,started_at,ended_at,error,tokens) VALUES (?,?,?,?,?,?,?,?)').run('work', tool, kind, state, started, started + 1, error, tokens);
  assert.deepEqual(usedBetween(b, 'shifter', at(10), at(12, 30)), { kinds: {}, runs: 0, tokens: 0 });
  run('find', at(10)); run('find', at(11)); run('find', at(12), { state: 'failed', tokens: null }); run('check', at(11, 30));
  run('find', at(10) - 1); run('find', at(12, 30)); run('find', at(11, 5), { state: 'stopped', error: OFFLINE }); run('find', at(11, 10), { tool: 'writer' });
  assert.deepEqual(usedBetween(b, 'shifter', at(10), at(12, 30)), { kinds: { find: 3, check: 1 }, runs: 4, tokens: 300 });
});
test('the history knows what is online and what was fixed on a website, without a customer', () => {
  const { b, owner } = makeOffice(); for (const what of ['content', 'site_fix']) assert.ok(b.history.add({ brandId: 2, tool: 'creater', what, text: 'Sample page', user: owner }).id);
  const n = JSON.stringify(b.history.count({ from: 0, to: b.now() + 1, brandId: 2, user: owner })); assert.match(n, /content/); assert.match(n, /site_fix/); assert.doesNotMatch(JSON.stringify(b.history.count({ from: 0, to: b.now() + 1, brandId: 1, user: owner })), /site_fix/);
});

// ---------- a tool says its shifts ----------
const settle = () => new Promise(r => setImmediate(r)), good = (r) => { assert.equal(r.error, undefined); return r; }, made = await findTools(path.join(import.meta.dirname, 'fixtures', 'tools')), [shifter, writer] = ['shifter', 'writer'].map(id => made.find(f => f.id === id));
// The made-up tool, with something different in its agent. change(agent): those parts
const other = (change) => ({ ...shifter, tool: { ...shifter.tool, start(b) { const p = shifter.tool.start(b); Object.assign(p.agent, change(p.agent)); return p; } } });
// Wednesday at 10:00, when the shift of brand 2 begins. The tools in on are turned on. shifts: other ones than LIST
function office({ shifts, found = [shifter], on = ['shifter'] } = {}) {
  const w = makeOffice(), said = [], started = []; w.clock.t = at(10); w.O.setSetting('appVersion', 'v1'); if (shifts) w.O.setSetting('shifter', shifts); changeTools(w.db, found);
  const program = { find: () => ['claude.exe'], start(ask) { let finish; const done = new Promise(r => { finish = r; }); started.push({ ...ask, finish }); return { done, stop: () => finish({ ...GOOD, ok: false, state: 'stopped' }) }; } };
  const tools = makeTools({ O: w.O, found: found.map(f => ({ ...f })), now: w.clock.now, log: (...x) => said.push(x.map(String).join(' ')), program, version: () => 'v1', connector: (id) => ({ command: 'node', args: [], env: { AGENT_RUN: String(id) } }) });
  const a = tools.agents; for (const t of on) good(a.turn(t, { on: true, paidOff: true }, w.owner));
  const insert = (brand, kind, state, text) => Number(w.db.prepare('INSERT INTO shifter_things (brand_id,kind,state,text) VALUES (?,?,?,?)').run(brand, kind, state, text).lastInsertRowid), thing = (brand, kind = 'find') => insert(brand, kind, 'open', null), draft = (brand) => insert(brand, 'find', 'draft', 'A long text');
  const ask = async (user, method, p, body = {}) => { const r = await tools.answer(user, method, new URL('http://localhost/api' + p), async () => JSON.stringify(body)); return { code: r.code, ...r.data }; }, look = async (ms = 0) => { w.clock.t += ms; a.look(); await settle(); };
  const runs = () => w.db.prepare('SELECT tool, kind, lane, state FROM agent_runs ORDER BY id').all().map(r => `${r.tool} ${r.kind} ${r.lane} ${r.state}`);
  return { ...w, b: tools.base, a, tools, thing, draft, ask, look, runs, started, said };
}
test('a tool may have shifts, and then not what would mix its brands', () => {
  const bad = [[{ shifts: [] }, /^shifts of its agent must be a function$/], [{ earn: ['find'] }, /^earn .*approves/], [{ runs: 5 }, /^runs .*each shift/], [{ drafts: { unchecked: () => [], read() {}, wrong() {} } }, /^drafts .*all brands/], [{ kinds: [] }, /^shifts .*work of Claude/]];
  const wrong = bad.map(([change], i) => { const id = `bad${i}`, o = other(() => change); return { ...o, id, tool: { ...o.tool, id, changes: [] } }; }), whys = office({ found: [shifter, ...wrong], on: [] }).tools.list().map(t => t.why); assert.equal(whys[0], null);
  bad.forEach(([, re], i) => assert.match(whys[i + 1] ?? '', re));
});
test('an agent whose shifts are wrong rests and says so once, and the others work on', async () => {
  let now = () => []; const w = office({ found: [other(() => ({ shifts: () => now() })), writer], on: ['shifter', 'writer'] }), faults = () => w.said.filter(x => x.startsWith('Shifter, ')); w.thing(MEET); w.db.exec(`INSERT INTO writer_talk (question) VALUES ('x')`);
  const late = async () => { throw new Error('late'); }, twice = () => [LIST[0], LIST[0]]; // late: a failure that nobody waits for would stop the app
  for (const [bad, re] of [[() => { throw new Error('call 90000 12345'); }, /call \[phone\]/], [() => 'x', /must be a list/], [twice, /same time/], [late, /at once/]]) {
    now = bad; w.said.length = 0; await w.look(); await w.look(MINUTE); assert.deepEqual(w.runs(), ['writer talk talk running']); assert.equal(faults().length, 1); assert.match(faults()[0], re); now = () => []; await w.look(); // right again, so the next fault is news
  }
  now = () => LIST; await w.look(MINUTE); assert.deepEqual(w.runs(), ['writer talk talk running', 'shifter find work running']);
});
test('without a shift nothing starts, no comment and not by hand, and that is no fault', async () => {
  const always = other(({ kinds }) => ({ kinds: kinds.map(k => ({ ...k, hours: 'always' })) })), w = office({ shifts: [], found: [always] }), d = w.draft(MEET); w.thing(MEET); w.thing(RAJ, 'check'); good(await w.ask(w.owner, 'POST', '/base/agents/comments', { tool: 'shifter', ref: `s${d}`, text: 'Shorter' }));
  await w.look(); await w.look(MINUTE); assert.deepEqual(w.runs(), []); assert.equal(w.a.runNow('shifter', w.owner).error, 'It has no shift. Switch a brand on in its settings.'); assert.deepEqual(w.said, []);
  const { state, why, until } = w.a.list(w.owner).agents[0]; assert.deepEqual([state, why, until], ['resting', 'hours', null]); w.a.pause('shifter', w.owner); assert.match(w.a.runNow('shifter', w.owner).error, /paused/, 'paused comes first'); w.a.resume('shifter', w.owner);
  w.O.setSetting('shifter', LIST); await w.look(MINUTE); assert.deepEqual(w.runs().sort(), ['shifter comment talk running', 'shifter find work running'], 'asked each time');
});
