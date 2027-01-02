// Agents that work in shifts: when one is open, what it used, and that each belongs to one brand.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { nextShift, shiftNow, wrongShifts } from '../base/agents/rules.mjs';
import { claim, end, OFFLINE, usedBetween } from '../base/agents/runs.mjs';
import { changeTools, findTools, makeTools } from '../base/tools.mjs';
import { begins } from '../base/ui/agents.mjs';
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
const settle = () => new Promise(r => setImmediate(r)), good = (r) => { assert.equal(r.error, undefined); return r; }, fails = (r, re) => { assert.match(r?.error ?? 'no error', re); return r; }, made = await findTools(path.join(import.meta.dirname, 'fixtures', 'tools')), [shifter, writer] = ['shifter', 'writer'].map(id => made.find(f => f.id === id));
// The made-up tool, with something different in its agent. change(agent): those parts
const other = (change) => ({ ...shifter, tool: { ...shifter.tool, start(b) { const p = shifter.tool.start(b); Object.assign(p.agent, change(p.agent)); return p; } } });
// Wednesday at 10:00, when the shift of brand 2 begins. The tools in on are turned on. shifts: other ones than LIST
function office({ shifts, found = [shifter], on = ['shifter'] } = {}) {
  const w = makeOffice(), said = [], started = []; w.clock.t = at(10); w.O.setSetting('appVersion', 'v1'); if (shifts) w.O.setSetting('shifter', shifts); changeTools(w.db, found);
  const program = { find: () => ['claude.exe'], start(ask) { let finish; const done = new Promise(r => { finish = r; }); started.push({ ...ask, finish }); return { done, stop: () => finish({ ...GOOD, ok: false, state: 'stopped' }) }; } };
  // make(): the app once more, as after a restart. make(run): Claude's connection for that run
  const make = (run = null) => makeTools({ O: w.O, found: found.map(f => ({ ...f })), now: w.clock.now, log: (...x) => said.push(x.map(String).join(' ')), program, version: () => 'v1', run, connector: (id) => ({ command: 'node', args: [], env: { AGENT_RUN: String(id) } }) });
  const tools = make(), b = tools.base, a = tools.agents; for (const t of on) good(a.turn(t, { on: true, paidOff: true }, w.owner));
  const insert = (brand, kind, state, text) => Number(w.db.prepare('INSERT INTO shifter_things (brand_id,kind,state,text) VALUES (?,?,?,?)').run(brand, kind, state, text).lastInsertRowid), thing = (brand, kind = 'find') => insert(brand, kind, 'open', null), draft = (brand) => insert(brand, 'find', 'draft', 'A long text');
  const ask = async (user, method, p, body = {}) => { const r = await tools.answer(user, method, new URL('http://localhost/api' + p), async () => JSON.stringify(body)); return { code: r.code, ...r.data }; }, look = async (ms = 0) => { w.clock.t += ms; a.look(); await settle(); };
  const runs = () => w.db.prepare('SELECT tool, kind, lane, state FROM agent_runs ORDER BY id').all().map(r => `${r.tool} ${r.kind} ${r.lane} ${r.state}`);
  const things = (id) => w.db.prepare('SELECT ref, state FROM agent_work WHERE run_id=? ORDER BY rowid').all(id).map(r => `${r.ref} ${r.state}`), row = (id) => ({ ...w.db.prepare('SELECT state, text FROM shifter_things WHERE id=?').get(id) });
  const save = (id) => w.db.prepare(`UPDATE shifter_things SET state='saved' WHERE id=?`).run(id), past = (n, kind, started, { tool = 'shifter', lane = 'work' } = {}) => { for (let i = 0; i < n; i++) w.db.prepare(`INSERT INTO agent_runs (lane,tool,kind,state,started_at,ended_at) VALUES (?,?,?,'done',?,?)`).run(lane, tool, kind, started, started); };
  const comment = async (id, text = 'Shorter') => good(await ask(w.owner, 'POST', '/base/agents/comments', { tool: 'shifter', ref: `s${id}`, text }));
  // A run that Claude works in, taken by hand. call(name, args): what it hears
  const work = (kind, refs, { lane = 'work' } = {}) => { const { id } = claim(b, { tool: 'shifter', kind, lane, refs }), c = make(id).claude; return { id, names: () => c.list().map(x => x.name), call: (name, args) => c.call(name, args), stop: () => end(b, id, { state: 'done' }) }; };
  return { ...w, b, a, tools, make, thing, draft, ask, look, runs, things, row, save, past, comment, work, started, said };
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
  const { state, why, until } = w.a.list(w.owner).agents[0]; assert.deepEqual([state, why, until], ['resting', 'hours', undefined]); w.a.pause('shifter', w.owner); assert.match(w.a.runNow('shifter', w.owner).error, /paused/, 'paused comes first'); w.a.resume('shifter', w.owner);
  w.O.setSetting('shifter', LIST); await w.look(MINUTE); assert.deepEqual(w.runs().sort(), ['shifter comment talk running', 'shifter find work running'], 'asked each time');
});

// ---------- a run belongs to one shift and one brand ----------
const LIMIT = { ...GOOD, ok: false, state: 'failed', why: 'limit' }, ONE_BY_ONE = [LIST[0], { ...LIST[1], from: 750, to: 900 }]; // one shift right after the other
test('only the brand of the open shift gets a run', async () => {
  const w = office(), m = w.thing(2), r = w.thing(1); await w.look(); assert.deepEqual(w.things(1), [`2:find:${m} taken`]); w.save(m); w.started[0].finish(GOOD); await settle();
  await w.look(5 * MINUTE); assert.equal(w.started.length, 1, 'the other brand waits'); assert.equal(w.a.runNow('shifter', w.owner).said, 'There is nothing to do', 'also by hand'); w.clock.t = at(15); await w.look(); assert.deepEqual(w.things(2), [`1:find:${r} taken`]); assert.deepEqual(w.said, []);
});
test('nothing starts before, in the last 15 minutes, after, or on Monday and Tuesday', async () => {
  const w = office(); w.thing(2); w.thing(1);
  for (const [t, next] of [[at(9, 59), 'today at 10:00 am'], [at(12, 15), 'today at 3:00 pm'], [at(12, 31), 'today at 3:00 pm'], [at(18), 'tomorrow at 10:00 am'], [at(11, 0, 5), 'Wednesday at 10:00 am'], [at(11, 0, 6), 'tomorrow at 10:00 am']]) {
    w.clock.t = t; await w.look(); assert.equal(w.started.length, 0, next); assert.equal(w.a.runNow('shifter', w.owner).error, `It works in its shifts. The next one begins ${next}.`);
  }
  w.clock.t = at(12, 14, 7); await w.look(); assert.equal(w.started.length, 1, 'a minute before the last 15');
});
test('when a shift begins, in words', () => {
  assert.deepEqual([at(15), at(10, 0, 1), at(10, 0, 2), at(10, 30, 6), at(10, 0, 7)].map(t => begins(t, at(14, 30))), ['today at 3:00 pm', 'tomorrow at 10:00 am', 'Friday at 10:00 am', 'Tuesday at 10:30 am', '13 January at 10:00 am']);
  assert.equal(begins(at(0), at(23, 59, -1)), 'tomorrow at 12:00 am');
});
test('runs and checks are counted for the shift, not for the day', async () => {
  const w = office({ shifts: [{ ...LIST[0], runs: 2, checks: 1 }, LIST[1]] }); w.past(2, 'find', at(10)); w.thing(2); await w.look(); assert.equal(w.started.length, 0); assert.equal(w.a.runNow('shifter', w.owner).error, 'This agent has used its 2 runs of this shift.');
  const c = w.thing(2, 'check'); await w.look(MINUTE); assert.equal(w.runs().at(-1), 'shifter check work running', 'a check has its own number'); w.save(c); w.started[0].finish(GOOD); await settle(); w.thing(2, 'check'); await w.look(MINUTE); assert.equal(w.started.length, 1);
  w.db.exec(`DELETE FROM shifter_things WHERE kind='find'`); w.db.exec(`DELETE FROM agent_runs WHERE kind='find'`); assert.equal(w.a.runNow('shifter', w.owner).error, 'This agent has used its 1 check of this shift.');
  w.clock.t = at(15); w.thing(1); await w.look(); assert.equal(w.started.length, 2, 'the next shift has its own');
});
test('a shift without checks says nothing about them', () => {
  const w = office({ shifts: [{ ...LIST[0], checks: 0 }] }); w.thing(2, 'check'); assert.equal(w.a.runNow('shifter', w.owner).said, 'There is nothing to do'); w.thing(2); assert.equal(w.a.runNow('shifter', w.owner).said, 'Started'); assert.deepEqual(w.runs(), ['shifter find work running']);
});
test('what the shift says of itself, and a clock that is put back counts nothing twice', async () => {
  const w = office(); assert.equal(w.a.shift('nobody'), null); w.past(1, 'find', at(12, 20)); w.past(1, 'check', at(10, 5)); w.past(2, 'comment', at(10, 5), { lane: 'talk' }); w.past(3, 'find', at(9));
  const is = { brandId: 2, start: at(10), end: at(12, 30), mayStart: true, runs: 8, checks: 3, kinds: { find: 1, check: 1, comment: 2 }, used: 1, usedChecks: 1, tokens: 0, limited: false }; w.clock.t = at(12, 20); assert.deepEqual(w.a.shift('shifter'), { ...is, mayStart: false }); w.clock.t = at(10, 30); assert.deepEqual(w.a.shift('shifter'), is);
  w.clock.t = at(13); assert.equal(w.a.shift('shifter'), null); assert.equal(office({ found: [writer], on: ['writer'] }).a.shift('writer'), null, 'without shifts');
});
test('the 60 runs of all agents come before those of the shift, and a comment goes on', async () => {
  const w = office(); w.past(60, 'x', at(9), { tool: 'other' }); w.thing(2); await w.comment(w.draft(2)); await w.look(); assert.deepEqual(w.runs().slice(60), ['shifter comment talk running']); w.started[0].finish(GOOD); await settle(); w.db.exec('DELETE FROM agent_comments'); assert.match(w.a.runNow('shifter', w.owner).error, /^The agents have used their 60 runs of today/);
});
test('an agent whose shift is used up, or whose shifts break in the middle, does not hold up the next one', async () => {
  const letter = (w) => w.db.prepare(`INSERT INTO writer_letters (customer_id,state) VALUES (?,'empty')`).run(w.add({ phone: '90000 55555' }).id), both = { found: [shifter, writer], on: ['shifter', 'writer'] };
  const w = office({ ...both, shifts: [{ ...LIST[0], runs: 1 }] }); w.past(1, 'find', at(10)); w.past(1, 'letter', at(10), { tool: 'writer' }); w.thing(2); letter(w); await w.look(); // the writer worked last, so the shifter is asked first
  await w.look(2 * MINUTE); assert.deepEqual(w.runs().slice(2), ['writer letter work running']);
  let armed = false, broken = false; const breaks = other(({ kinds }) => ({ shifts: () => { if (broken) throw new Error('gone'); return LIST; }, kinds: kinds.map(k => ({ ...k, work: () => { broken = armed; return k.work(); } })) })), w2 = office({ ...both, found: [breaks, writer] });
  letter(w2); await w2.look(); w2.thing(2); armed = true; await w2.look(2 * MINUTE); assert.deepEqual(w2.runs(), ['writer letter work running'], 'in the same look');
  assert.equal(w2.said.filter(x => /shifts failed/.test(x)).length, 1); w2.started[0].finish(GOOD); await settle(); assert.equal(w2.a.runNow('shifter', w2.owner).error, "The app couldn't read its shifts.");
});
test('the shift changes between looking and starting: nothing of the other brand starts', async () => {
  let brandId = 2; const turns = other(({ kinds }) => ({ shifts: () => [{ ...LIST[0], brandId }], kinds: kinds.map(k => ({ ...k, work: () => { brandId = 1; return k.work(); } })) })), w = office({ found: [turns] }); w.thing(2);
  await w.look(); assert.deepEqual(w.runs(), []); brandId = 2; assert.equal(w.a.runNow('shifter', w.owner).said, 'There is nothing to do'); assert.deepEqual(w.runs(), []); const r = w.thing(1); await w.look(MINUTE); assert.deepEqual(w.things(1), [`1:find:${r} taken`]);
});
test('asking for the brand of a thing leaves nothing open and writes nothing, and the next agent starts', async () => {
  for (const [sql, re] of [['BEGIN', /begin or end/], ["UPDATE shifter_things SET text='written'", /readonly/]]) for (const late of [false, true]) { // late: only when it is asked again, right before the start
    let asked = 0; const w = office({ found: [other(({ kinds }) => ({ kinds: kinds.map(k => ({ ...k, about: (ref) => { if (asked++ || !late) w.db.exec(sql); return k.about(ref); } })) })), writer], on: ['shifter', 'writer'] }), m = w.thing(2); w.db.exec(`INSERT INTO writer_talk (question) VALUES ('x')`);
    await w.look(); assert.equal(w.db.isTransaction, false); assert.deepEqual(w.runs(), ['writer talk talk running'], `${sql} ${late}`); assert.deepEqual(w.row(m), { state: 'open', text: null }); assert.equal(w.said.length, 1); assert.match(w.said[0], re); w.b.setSetting('x', 1); assert.equal(w.b.getSetting('x'), 1, 'the app can write again');
  }
});
test('a thing whose brand nobody can tell never starts a run and is said once, and the others start', async () => {
  const bad = other(({ kinds }) => ({ kinds: kinds.map(k => ({ ...k, about: (ref) => { if (ref === '2:find:1') throw new Error('call 90000 12345'); return ref === '2:find:2' ? {} : ref === '2:find:3' ? { brandId: '2' } : k.about(ref); } })) })), w = office({ found: [bad] }); for (let i = 0; i < 4; i++) w.thing(2);
  await w.look(); assert.deepEqual(w.things(1), ['2:find:4 taken']); w.started[0].finish(GOOD); await settle(); await w.look(MINUTE); assert.deepEqual(w.things(2), ['2:find:4 taken']); assert.equal(w.said.length, 3); assert.match(w.said[2], /whole number/); assert.match(w.said[0], /^Shifter, .*\[phone\]/); assert.match(w.said[1], /^Shifter, .*no brand/);
});
test('a run that lasts into the other shift saves nothing, also when the PC slept', async () => {
  const w = office(), m = w.thing(2), run = w.work('find', [`2:find:${m}`]); w.clock.t = at(12, 30); fails(await run.call('save_find', { id: m, text: 'x' }), /ended/); assert.equal(w.row(m).state, 'open');
  const n = office(), k = n.thing(2); n.clock.t = at(12, 10); const late = n.work('find', [`2:find:${k}`]); n.clock.t = at(15, 5); fails(await late.call('save_find', { id: k, text: 'x' }), /ended/); assert.equal(n.row(k).state, 'open'); await n.look(); assert.equal(n.started.length, 0, 'and the new shift does not take it');
});
test('a young run ends with its shift, when the next begins at once and when none does', async () => {
  for (const shifts of [ONE_BY_ONE, LIST]) {
    const w = office({ shifts }), m = w.thing(2), n = w.thing(2); w.clock.t = at(12, 25); const run = w.work('find', [`2:find:${m}`, `2:find:${n}`]); assert.equal(good(await run.call('things_to_find')).things.length, 2); good(await run.call('save_find', { id: n, text: 'In time' })); assert.equal(w.row(n).state, 'saved', 'the last minutes are for finishing');
    w.clock.t = at(12, 31); fails(await run.call('things_to_find'), /ended/); fails(await run.call('save_find', { id: m, text: 'x' }), /ended/); assert.deepEqual(run.names(), []); assert.deepEqual(w.row(m), { state: 'open', text: null });
  }
});
test('the shift is asked again after a read, and in the same step as the save', async () => {
  const wait = other(({ kinds }) => ({ kinds: kinds.map(k => ({ ...k, asks: true, uses: k.id === 'find' ? { things_to_check: () => null } : {} })) })), slow = { ...wait, tool: { ...wait.tool, start(b) { const p = wait.tool.start(b), t = p.claude.find(c => c.name === 'things_to_check'), l = p.claude.find(c => c.name === 'things_to_find'); for (const c of [t, l]) c.run = async () => { b.setSetting('shifter', [LIST[1]]); return { secret: 1 }; }; return p; } } };
  for (const name of ['things_to_check', 'things_to_find']) { const w = office({ found: [slow] }), m = w.thing(2), run = w.work('find', [`2:find:${m}`]); const r = await run.call(name); fails(r, /ended/); assert.equal(r.secret, undefined); fails(await run.call('ask_person', { ref: `2:find:${m}`, question: 'Why?' }), /ended/); assert.equal(w.count('agent_questions'), 0); }
  let asked = 0; const count = office({ found: [other(({ shifts }) => ({ shifts: () => { asked++; return shifts(); } }))] }), ids = [1, 2, 3, 4, 5].map(() => count.thing(2)), five = count.work('find', ids.map(id => `2:find:${id}`)); asked = 0; five.names(); assert.equal(asked, 1, 'once for all five things');
  // Another program takes the brand away after the last question before the save, and before its step begins
  const w = office(), m = w.thing(2), run = w.work('find', [`2:find:${m}`]), exec = w.db.exec.bind(w.db); w.db.exec = (sql) => { if (/^BEGIN/.test(sql)) { w.db.exec = exec; w.b.setSetting('shifter', [LIST[1]]); } return exec(sql); };
  fails(await run.call('save_find', { id: m, text: 'x' }), /ended/); assert.equal(w.row(m).state, 'open');
});
test('a list or a read that lasts into the other shift is not given, also when the run holds a thing of that brand', async () => {
  for (const name of ['things_to_find', 'things_to_check']) for (const of of ['2', null]) {
    const slow = other(({ kinds }) => ({ kinds: kinds.map(k => ({ ...k, uses: k.id === 'find' ? { things_to_check: () => of && '2:find:1' } : {} })) })), start = slow.tool.start; slow.tool.start = (b) => { const p = start(b); for (const c of p.claude) c.run = async () => { w.clock.t += 6 * MINUTE; return { secret: 1 }; }; return p; };
    const w = office({ shifts: ONE_BY_ONE, found: [slow] }); w.thing(2); w.thing(1); w.clock.t = at(12, 20); const run = w.work('find', ['2:find:1', '1:find:2']); assert.equal(good(await run.call(name)).secret, 1, 'within the shift'); const r = await run.call(name); fails(r, /ended/); assert.equal(r.secret, undefined);
  }
});
test('a run whose tool or kind of work is gone reaches nothing', async () => {
  const w = office(), m = w.thing(2), run = w.work('find', [`2:find:${m}`]); w.O.setSetting('toolsOff', ['shifter']); assert.deepEqual(run.names(), []); assert.equal(await run.call('save_find', { id: m, text: 'x' }), null); assert.equal(w.row(m).state, 'open'); // only the setting, as another program may have written it a moment ago
  w.O.setSetting('toolsOff', []); run.stop(); const other = w.work('gone', [`2:find:${m}`]); assert.deepEqual(other.names(), []); assert.equal(await other.call('save_find', { id: m, text: 'x' }), null); assert.equal(w.row(m).state, 'open');
});
test('a brand that is switched off in the middle ends the saving', async () => {
  const w = office(), m = w.thing(2), run = w.work('find', [`2:find:${m}`]); w.b.setSetting('shifter', [LIST[1]]); fails(await run.call('save_find', { id: m, text: 'x' }), /ended/); assert.equal(w.row(m).state, 'open');
  w.b.setSetting('shifter', 'nonsense'); fails(await run.call('save_find', { id: m, text: 'x' }), /ended/); assert.equal(w.row(m).state, 'open');
});
test('a thing of the other brand in the same run is never shown or saved, and the rest goes on', async () => {
  const w = office(), m = w.thing(2), r = w.thing(1), run = w.work('find', [`2:find:${m}`, `1:find:${r}`]); assert.deepEqual(good(await run.call('things_to_find')).things, [{ id: m }]); fails(await run.call('save_find', { id: r, text: 'x' }), /not part of your work/); assert.deepEqual(w.row(r), { state: 'open', text: null }); good(await run.call('save_find', { id: m, text: 'x' })); assert.equal(w.row(m).state, 'saved');
  const d = [w.draft(2), w.draft(1)]; for (const id of d) await w.comment(id); const c = w.work('comment', ['comment:1:7', 'comment:2:7'], { lane: 'talk' }), list = good(await c.call('comments_to_answer')).drafts; assert.deepEqual(list.map(x => x.id), [1]); fails(await c.call('save_rewrite', { id: 2, fields: { text: 'x' } }), /not part of your work/); good(await c.call('save_rewrite', { id: 1, fields: { text: 'Short' } }));
  assert.deepEqual(d.map(id => w.row(id).text), ['Short', 'A long text']);
  const n = office(), two = [n.draft(2), n.draft(2)]; for (const id of two) await n.comment(id); const t = n.work('comment', ['comment:1:7', 'comment:2:7'], { lane: 'talk' }); good(await t.call('comments_to_answer')); n.save(two[0]); // a person decided about this one meanwhile
  fails(await t.call('save_rewrite', { id: 1, fields: { text: 'x' } }), /not part of your work/); good(await t.call('save_rewrite', { id: 2, fields: { text: 'Short' } })); assert.equal(n.row(two[1]).text, 'Short'); assert.deepEqual(n.said, [], 'that is no fault');
});
test('the limit of the plan ends the shift, also after a restart', async () => {
  const w = office(); w.thing(2); await w.look(); w.started[0].finish(LIMIT); await settle(); const again = w.make(); again.agents.look(); await settle(); w.clock.t = at(12); again.agents.look(); await settle(); assert.equal(w.started.length, 1); assert.equal(again.agents.shift('shifter').limited, true); assert.equal(again.agents.runNow('shifter', w.owner).error, 'The limit of your Claude plan is reached. This shift is over.');
  w.clock.t = at(15); w.thing(1); again.agents.look(); await settle(); assert.equal(w.started.length, 2, 'the next shift begins anew');
});
test('a limit that another agent hit before the shift is the usual rest of an hour, and one inside it ends the shift', async () => {
  const w = office({ found: [shifter, writer], on: ['shifter', 'writer'] }), hit = async () => { w.db.exec(`INSERT INTO writer_talk (question) VALUES ('x')`); await w.look(MINUTE); assert.match(w.runs().at(-1), /^writer talk/); w.started.at(-1).finish(LIMIT); await settle(); w.db.exec('DELETE FROM writer_talk'); };
  w.clock.t = at(14, 40); await hit(); const m = w.thing(1); w.clock.t = at(15); await w.look(); assert.equal(w.started.length, 1); assert.equal(w.a.shift('shifter').limited, false); assert.match(w.a.runNow('shifter', w.owner).error, /look again within an hour/);
  w.clock.t = at(15, 41); await w.look(); assert.equal(w.runs().at(-1), 'shifter find work running', 'an hour later in the same shift'); w.save(m); w.started.at(-1).finish(GOOD); await settle(); await hit(); w.thing(1); w.clock.t = at(16, 45); await w.look(); assert.equal(w.started.length, 3, 'not in this shift any more'); assert.equal(w.a.shift('shifter').limited, true);
});
test('a comment waits for the shift of its brand, is answered there, and not after it', async () => {
  const w = office(), d = w.draft(1); await w.comment(d); await w.look(); assert.equal(w.started.length, 0); w.clock.t = at(15); await w.look(); assert.deepEqual(w.runs(), ['shifter comment talk running']);
  const c = w.make(1).claude; good(await c.call('comments_to_answer')); good(await c.call('save_rewrite', { id: 1, fields: { text: 'Short' } })); assert.equal(w.row(d).text, 'Short');
  const n = office({ shifts: ONE_BY_ONE }), k = n.draft(2); await n.comment(k); n.clock.t = at(12, 25); const run = n.work('comment', ['comment:1:7'], { lane: 'talk' }); good(await run.call('comments_to_answer')); n.clock.t = at(12, 31); fails(await run.call('save_rewrite', { id: 1, fields: { text: 'Short' } }), /ended/); assert.equal(n.row(k).text, 'A long text');
});
test('comments are no runs of the shift, and keep their 12 a day', async () => {
  const w = office({ shifts: [{ ...LIST[0], runs: 1 }] }); w.past(11, 'comment', at(10), { lane: 'talk' }); assert.equal(w.a.shift('shifter').used, 0); await w.comment(w.draft(2)); w.thing(2); await w.look(); assert.deepEqual(w.runs().slice(11).sort(), ['shifter comment talk running', 'shifter find work running']);
  const n = office(), d = n.draft(2); n.past(12, 'comment', at(9), { lane: 'talk' }); await n.comment(d); await n.look(); assert.equal(n.started.length, 0); assert.match(n.b.agents.waits('shifter', `s${d}`), /enough comments for today/); assert.match(n.a.runNow('shifter', n.owner).error, /12 runs of today/);
});
test('why a comment waits says when its brand is next, and never that Claude is broken', async () => {
  const w = office(), m = w.draft(2), r = w.draft(1), why = (id) => w.b.agents.waits('shifter', `s${id}`), next = (when) => `Shifter's agent answers in the shift of this brand. The next one begins ${when}.`; for (const id of [m, r]) await w.comment(id);
  assert.equal(why(m), null); assert.equal(why(r), next('today at 3:00 pm')); w.clock.t = at(12, 20); assert.equal(why(m), next('tomorrow at 10:00 am')); w.clock.t = at(13); assert.equal(why(r), next('today at 3:00 pm'));
  w.clock.t = at(10); w.O.setSetting('agents_limited_at', at(10)); assert.equal(why(m), next('tomorrow at 10:00 am'), 'this shift starts nothing more'); w.O.setSetting('agents_limited_at', null);
  w.O.setSetting('shifter', [LIST[1]]); assert.equal(why(m), "Shifter's agent has no shift for this brand now."); w.O.setSetting('shifter', []); assert.equal(why(r), "Shifter's agent has no shift for this brand now."); w.a.pause('shifter', w.owner); assert.equal(why(r), "Shifter's agent is paused."); w.a.turn('shifter', { on: false }, w.owner); assert.equal(why(r), "Shifter's agent is off.");
});
test("a tool's own work may go on while a shift is open, also in its last minutes", () => {
  const w = office(), may = (t) => { w.clock.t = t; return w.b.agents.mayWork('shifter'); }; assert.deepEqual([at(9, 59), at(10), at(12, 29), at(12, 30), at(15), at(11, 0, 5)].map(may), [false, true, true, false, true, false]); w.clock.t = at(10); w.a.pause('shifter', w.owner); assert.equal(may(at(10)), false);
});
test('a tool may ask about its shift and what it used, also while the agents look for work', async () => {
  const seen = [], asks = { ...shifter, tool: { ...shifter.tool, start(b) { const p = shifter.tool.start(b); p.agent.kinds = p.agent.kinds.map(k => ({ ...k, work: () => { seen.push(b.agents.shift('shifter')?.brandId); return k.work(); } })); return p; } } };
  const w = office({ found: [asks, writer], on: ['shifter', 'writer'] }), m = w.thing(2), ask = () => [w.b.agents.shift('shifter'), w.b.agents.used('shifter', { from: at(10), to: at(12, 30) })]; await w.look(); assert.deepEqual(w.said, []); assert.ok(seen.length); assert.ok(seen.every(x => x === 2), 'asked in work()'); w.b.setSetting('x', 1); assert.equal(w.b.getSetting('x'), 1, 'the app can write again');
  assert.deepEqual(w.runs(), ['shifter find work running']); w.save(m); w.started[0].finish({ ...GOOD, tokens: 100 }); await settle();
  const open = { brandId: 2, start: at(10), end: at(12, 30), mayStart: true, runs: 8, checks: 3, kinds: { find: 1 }, used: 1, usedChecks: 0, tokens: 100, limited: false }, used = { kinds: { find: 1 }, runs: 1, tokens: 100 };
  w.db.exec('PRAGMA query_only=ON'); try { assert.deepEqual(ask(), [open, used]); w.clock.t = at(13); assert.deepEqual(ask(), [null, used], 'over, but what it used stays'); assert.equal(w.b.agents.shift('writer'), null, 'without shifts'); } finally { w.db.exec('PRAGMA query_only=OFF'); }
});
test('a run hears nothing that is not from its brand', async () => {
  const w = office(); w.db.prepare("UPDATE agents SET rules='OWNER RULE' WHERE tool='shifter'").run(); good(w.b.agents.notebook.save(2, '', 'HOW WE WORK', w.owner)); good(w.b.agents.notebook.save(2, 'shifter', 'MINE', w.owner)); good(w.b.agents.notebook.save(1, 'shifter', 'OTHER BRAND', w.owner)); w.thing(2); await w.look();
  const heard = w.started[0].system + w.started[0].prompt; assert.match(heard, /MINE/); assert.doesNotMatch(heard, /OWNER RULE|HOW WE WORK|OTHER BRAND/);
});

// ---------- what the owner sees and may change ----------
test('the list says which shift is open, what it used, and which comes next', async () => {
  const w = office(), see = async (t) => { w.clock.t = t; const { tool, name, job, waiting, model, rules, code, ...a } = (await w.ask(w.owner, 'GET', '/base/agents')).agents[0]; assert.equal(tool, 'shifter'); return a; }, open = (used) => ({ brand: 'Meeticulous', end: at(12, 30), used, of: 8 }), noon = { brand: 'Rajmudra Media', start: at(15) }, rest = { state: 'resting', why: 'hours' };
  w.db.exec(`UPDATE agents SET hours_json='{"days":[1],"from":0,"to":60}' WHERE tool='shifter'`); w.past(3, 'find', at(10)); w.past(2, 'comment', at(10), { lane: 'talk' }); w.past(1, 'check', at(10)); w.past(4, 'find', at(9)); // the hours are from before it had shifts
  assert.deepEqual(await see(at(11)), { state: 'nothing to do', why: null, shift: open(3), next: noon }); assert.deepEqual(await see(at(12, 20)), { ...rest, shift: open(3), next: noon }, 'its last minutes'); assert.deepEqual(await see(at(13)), { ...rest, shift: null, next: noon }); assert.deepEqual(await see(at(11, 0, 5)), { ...rest, shift: null, next: { brand: 'Meeticulous', start: at(10, 0, 7) } });
  w.past(5, 'find', at(10)); assert.equal((await see(at(11))).state, 'nothing to do', 'a check may still start'); w.past(2, 'check', at(10)); assert.deepEqual(await see(at(11)), { state: 'resting', why: 'shift-limit', used: 8, of: 8, shift: open(8), next: noon });
  w.O.setSetting('shifter', []); assert.deepEqual(await see(at(11)), { ...rest, shift: null, next: null }); assert.deepEqual(w.said, []); w.O.setSetting('shifter', 'nonsense'); assert.deepEqual(await see(at(11)), { ...rest, shift: null, next: null, broken: true });
});
test('the writing counts for the sentence, also when the checks come first', () => {
  const turned = other(({ kinds }) => ({ kinds: kinds.toReversed() })), w = office({ found: [turned], shifts: [{ ...LIST[0], runs: 2, checks: 0 }] }), see = () => { const { why, used, of } = w.a.list(w.owner).agents[0]; return [why, used, of]; };
  w.past(2, 'find', at(10)); assert.deepEqual(see(), ['shift-limit', 2, 2]); w.db.exec('DELETE FROM agent_runs'); w.O.setSetting('agents_limited_at', at(10)); assert.deepEqual(see(), ['plan-limit', undefined, undefined], 'and not that it had none of its checks');
});
test('the limit of the plan: inside the shift it is over, before it the agent looks again, and the day keeps its own limit', async () => {
  const w = office({ found: [shifter, writer], on: ['shifter', 'writer'] }), see = () => { const { state, why, until, used, of } = w.a.list(w.owner).agents.find(a => a.tool === 'shifter'); return [state, why, until, used, of]; }, hit = async (t) => { w.clock.t = t; w.db.exec(`INSERT INTO writer_talk (question) VALUES ('x')`); await w.look(); w.started.at(-1).finish(LIMIT); await settle(); w.db.exec('DELETE FROM writer_talk'); };
  await hit(at(14, 40)); w.clock.t = at(15); assert.deepEqual(see(), ['resting', 'plan-limit', at(15, 40), undefined, undefined]); await hit(at(15, 41)); w.clock.t = at(16, 50); assert.deepEqual(see(), ['resting', 'plan-limit', undefined, undefined, undefined]);
  w.past(60, 'x', at(9), { tool: 'other' }); assert.deepEqual(see(), ['resting', 'day-limit', at(0, 0, 1), 60, 60]);
});
test('the owner changes the model here, and the rest in its own settings', async () => {
  const w = office(), save = (d) => w.ask(w.owner, 'POST', '/base/agents/shifter/settings', d), row = () => ({ ...w.db.prepare("SELECT * FROM agents WHERE tool='shifter'").get() }), before = row(), logged = () => w.db.prepare("SELECT COUNT(*) n FROM activity WHERE action='agent settings changed'").get().n;
  for (const d of [{ runs: 5 }, { hours: { days: [1], from: 0, to: 60 } }, { hours: null }, { rules: 'Be short' }, { rules: '' }, { model: 'opus', runs: 5 }]) { const r = await save(d); assert.deepEqual([r.code, r.error], [400, 'This agent works in shifts. Change them in its own settings.'], JSON.stringify(d)); assert.deepEqual(row(), before); } assert.equal(logged(), 0);
  assert.equal((await save({ model: 'opus' })).said, 'Saved'); assert.deepEqual(row(), { ...before, model: 'opus' }); assert.equal(logged(), 1); assert.match((await save({ model: 'x' })).error, /Sonnet or Opus/);
});
test('an agent without shifts is listed and changed as before', async () => {
  const w = office({ found: [shifter, writer], on: ['writer'] }), HOURS = { days: [1, 2], from: 0, to: 60 }, see = () => w.a.list(w.owner).agents.find(a => a.tool === 'writer'); w.past(2, 'letter', at(9), { tool: 'writer' }); good(w.a.settings('writer', { runs: 5, rules: 'Be short', hours: HOURS }, w.owner)); const { job, ...a } = see();
  assert.equal(JSON.stringify(a), JSON.stringify({ tool: 'writer', name: 'Writer', state: 'nothing to do', why: null, waiting: 0, runs: 2, most: 5, model: 'sonnet', rules: 'Be short', drafts: 0, draftsMost: 20, hours: HOURS }), 'also in this order');
});
