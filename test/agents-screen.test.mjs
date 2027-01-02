// Settings, Agents: who may use it, what it says in each state, and that it works by keyboard in a real browser. Claude is always a stand-in.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { claim, end, refused, saved } from '../base/agents/runs.mjs';
import { findTools, makeTools } from '../base/tools.mjs';
import { agentHtml, formHtml, mayPause, oneHtml, runHtml, runLine, stateLine, topHtml } from '../base/ui/agents.mjs';
import { icon, mod } from '../base/ui/parts.mjs';
import { makeOffice } from './helpers/base.mjs';
import { exe, openPage } from './helpers/page.mjs';
import { startApp } from './helpers/server.mjs';

const MINUTE = 60_000, NOW = Date.parse('2027-01-04T06:30:00Z'), BAD = '<img src=x onerror=alert(1)>', FAKE = path.join(import.meta.dirname, 'helpers', 'fake-claude.mjs'), found = (await findTools()).filter(f => f.id === 'caller'); // a Monday, 12:00 in India
const agent = (d = {}) => ({ tool: 'caller', name: 'Caller', job: 'Prepares your calls. You make them', state: 'nothing to do', why: null, waiting: 0, runs: 4, most: 12, model: 'sonnet', rules: '', ...d });
const row = (d = {}) => ({ id: 7, tool: 'caller', name: 'Caller', says: 'calls to prepare', state: 'done', startedAt: NOW - 50 * MINUTE, endedAt: NOW - 49 * MINUTE, saved: 4, left: 0, note: null, error: null, byHand: false, ...d });
let n = 0;
function office() {
  const w = makeOffice(); w.clock.t = NOW; w.O.setSetting('appVersion', 'v1'); const started = [], program = { find: () => ['claude.exe'], start: (ask) => { started.push(ask); return { done: new Promise(() => {}), stop() {} }; } };
  const tools = makeTools({ O: w.O, found: found.map(f => ({ ...f })), now: w.clock.now, log: () => {}, program, version: () => 'v1' });
  const ask = async (user, method, p, body = {}) => { const r = await tools.answer(user, method, new URL('http://localhost/api/base/agents' + p), async () => JSON.stringify(body)); return { code: r.code, ...r.data }; };
  const call = (name) => { const c = w.add({ name, phone: `90000 ${30000 + ++n}` }); return w.b.next.add({ type: 'call', customerId: c.id, brandId: 1, fill: { why: 'Website enquiry' }, user: w.owner }).id; };
  return { ...w, b: tools.base, tools, ask, call, started };
}

test('every address is the owner\'s only', async () => {
  const w = office();
  for (const [method, p] of [['GET', ''], ['GET', '/runs/1'], ...['/caller/on', '/caller/settings', '/caller/run', '/caller/pause', '/caller/resume', '/caller/stop', '/stop', '/pause-all', '/look-again'].map(p => ['POST', p])]) {
    assert.equal((await w.ask(w.gita, method, p, { on: true, paidOff: true })).code, 403, p); assert.notEqual((await w.ask(w.owner, method, p)).code, 404, p); assert.notEqual((await w.ask(w.owner, method, p)).code, 500, p);
  }
});
test('on with the tick, its limits, a run by hand, Stop, Pause and Resume', async () => {
  const w = office(), post = (p, d) => w.ask(w.owner, 'POST', p, d), now = async () => (await w.ask(w.owner, 'GET', '')).agents[0]; w.call('Sample Clinic');
  assert.equal((await now()).state, 'off'); assert.match((await post('/caller/on', { on: true })).error, /extra paid use/); assert.match((await post('/caller/on', { on: 'yes', paidOff: true })).error, /on or off/); assert.equal((await post('/caller/on', { on: true, paidOff: true })).said, 'On');
  for (const runs of [0, 31, 2.5, '5', null]) assert.equal((await post('/caller/settings', { runs })).code, 400, String(runs)); assert.equal((await post('/caller/settings', { runs: 30, model: 'opus', rules: 'Ask for 90000 12345' })).said, 'Saved'); const a = await now(); assert.deepEqual([a.most, a.model, a.rules], [30, 'opus', 'Ask for [phone]']);
  assert.equal((await post('/caller/run')).said, 'Started'); assert.equal((await now()).state, 'working'); assert.equal((await post('/stop')).said, 'Stopped'); assert.equal((await post('/caller/pause')).said, 'Paused'); assert.equal((await now()).state, 'paused'); assert.ok((await post('/caller/resume')).ok); assert.equal((await post('/pause-all')).said, 'All agents are paused'); assert.match((await post('/nobody/pause')).error, /find/);
});
test('the list of runs names nobody. One run looks the names up, and only as they are now', async () => {
  const w = office(), ids = ['Sample Clinic', 'Demo Gym'].map(w.call), r = claim(w.b, { tool: 'caller', kind: 'call', refs: [...ids.map(id => `call:${id}`), 'call:999', 'odd'] }); refused(w.b, r.id, `call:${ids[0]}`, 'Old'); saved(w.b, r.id, `call:${ids[0]}`); refused(w.b, r.id, `call:${ids[1]}`, 'Too long'); end(w.b, r.id, { state: 'done' });
  assert.doesNotMatch(JSON.stringify(await w.ask(w.owner, 'GET', '')), /Sample Clinic|Demo Gym/); const one = await w.ask(w.owner, 'GET', `/runs/${r.id}`);
  assert.deepEqual(one.things.map(x => [x.name, x.state, x.note]), [['Sample Clinic', 'saved', null], ['Demo Gym', 'left', 'Too long'], [null, 'left', null], [null, 'left', null]]); assert.equal((await w.ask(w.owner, 'GET', '/runs/99')).code, 400); assert.equal((await w.ask(w.owner, 'GET', '/runs/x')).code, 400);
});
test('every state has its sentence and its buttons', () => {
  const at = (iso) => Date.parse(iso + '+05:30'), is = (d, text, ...buttons) => { const a = agent(d), html = topHtml(a, NOW); assert.equal(stateLine(a, NOW)[1], text); assert.deepEqual([...html.matchAll(/<button [^>]*data-a="([^"]+)"/g)].map(m => m[1]), buttons, text); assert.match(html, /role="switch"/); assert.equal(/ checked/.test(html), a.state !== 'off'); };
  is({ state: 'working', things: 3, says: 'calls to prepare', since: NOW - 2.5 * MINUTE }, 'Working: 3 calls to prepare, for 2 minutes', 'stop', 'pause'); is({ state: 'working', things: 1, says: 'call to prepare', since: NOW }, 'Working: 1 call to prepare, for less than a minute', 'stop', 'pause');
  is({}, 'Nothing to do', 'run', 'pause'); is({ waiting: 2 }, 'Starts soon: 2 things wait', 'run', 'pause'); is({ state: 'off' }, 'Off');
  const rest = (why, d) => ({ state: 'resting', why, ...d }); is(rest('hours', { until: at('2027-01-04T20:30') }), 'Resting until 8:30 pm', 'run', 'pause'); is(rest('hours', { until: at('2027-01-05T08:30') }), 'Resting until tomorrow, 8:30 am', 'run', 'pause');
  is(rest('agent-limit', { used: 12, of: 12 }), 'Resting until tomorrow: 12 of 12 runs', 'pause'); is(rest('day-limit', { used: 60, of: 60 }), 'Resting until tomorrow: all agents together had their 60 runs', 'pause');
  is(rest('plan-limit', { until: at('2027-01-04T15:20') }), 'The limit of your Claude plan is reached. Looks again at 3:20 pm', 'pause'); is(rest('offline', { until: at('2027-01-04T15:20') }), 'No connection. Tries again at 3:20 pm', 'run', 'pause');
  is({ state: 'paused', why: 'Paused by hand.' }, 'Paused. Nothing starts until you resume it.', 'resume'); is({ state: 'paused', why: '3 runs failed in a row. The last one: x.' }, 'Paused. 3 runs failed in a row. The last one: x. Press Resume to try again.', 'resume'); is({ state: 'restart needed' }, 'The app was updated. Close its window and start it again.', 'pause');
  is({ state: 'needs you', why: 'signed-out' }, 'Needs you: Claude Code is signed out. Open a terminal, type claude, then /login. Then press Look again.', 'look-again'); for (const why of ['missing', 'key']) assert.match(stateLine(agent({ state: 'needs you', why }), NOW)[1], /Look again/);
  assert.match(topHtml(agent({ state: 'working', things: 1, since: NOW }), NOW), /Stop ends this run[\s\S]*Other waiting work may still start\. Pause holds everything/); assert.deepEqual([['off'], ['paused', 'off'], ['paused', 'resting']].map(s => mayPause(s.map(state => ({ state })))), [false, false, true]);
});
test('an agent that works in shifts has its own sentences, and its form only the model', () => {
  const at = (iso) => Date.parse(iso + '+05:30'), WED = { brand: 'Meeticulous', start: at('2027-01-06T10:00') }, open = { brand: 'Meeticulous', end: at('2027-01-04T12:30'), used: 3, of: 8 }, { runs: _, most: __, ...bare } = agent(), shifts = (d) => ({ ...bare, shift: null, next: null, ...d }), rest = (why, d) => shifts({ state: 'resting', why, ...d });
  const is = (a, text, under = null) => { const html = topHtml(a, NOW); assert.equal(stateLine(a, NOW)[1], text); assert.equal(/<p class="s n">([^<]*)/.exec(html)?.[1] ?? null, under, text); assert.doesNotMatch(html, /undefined|null|today<\/p>/); };
  is(rest('hours', { next: WED }), 'Next: Wednesday at 10:00 am, Meeticulous'); is(rest('hours', { next: { brand: 'Rajmudra Media', start: at('2027-01-04T15:00') } }), 'Next: today at 3:00 pm, Rajmudra Media'); is(rest('hours'), 'No shift. Switch a brand on in its settings'); is(rest('hours', { broken: true }), "The app couldn't read its shifts");
  const line = 'Meeticulous until 12:30 pm. 3 of 8 runs in this shift'; is(shifts({ shift: open, next: WED }), 'Nothing to do', line); is(rest('hours', { shift: open, next: WED }), 'Next: Wednesday at 10:00 am, Meeticulous', line); is(shifts({ state: 'working', things: 1, since: NOW, shift: open }), 'Working: 1 thing, for less than a minute', line); is(shifts({ state: 'off', shift: open, next: WED }), 'Off');
  is(rest('shift-limit', { used: 8, of: 8, shift: { ...open, used: 8 } }), 'Done for this shift: 8 of 8 runs', 'Meeticulous until 12:30 pm. 8 of 8 runs in this shift'); is(rest('shift-limit', { used: 1, of: 1, shift: { ...open, used: 1, of: 1 } }), 'Done for this shift: 1 of 1 run', 'Meeticulous until 12:30 pm. 1 of 1 run in this shift');
  is(rest('plan-limit', { shift: open }), 'The limit of your Claude plan is reached. This shift is over', line); is(rest('plan-limit', { shift: open, until: at('2027-01-04T12:20') }), 'The limit of your Claude plan is reached. Looks again at 12:20 pm', line); is(rest('day-limit', { shift: open, used: 60, of: 60 }), 'Resting until tomorrow: all agents together had their 60 runs', line);
  const form = formHtml(shifts({ model: 'opus' })); assert.doesNotMatch(form, /runs-|rules-|undefined/); assert.match(form, /<option value="opus" selected>/); assert.match(form, /type="submit"[\s\S]*<\/form>[\s\S]*<a class="lnk" href="\/settings\/caller">Days, hours and runs/); assert.doesNotMatch(agentHtml(rest('hours', { name: BAD, shift: { ...open, brand: BAD }, next: { ...WED, brand: BAD } }), NOW), /<img/);
});
test('an agent without shifts looks as it did before there were any', () => {
  const button = (act, text) => `<button type="button" class="btn" data-a="${act}" data-v="caller" aria-label="${text}: Caller">${text}</button>`, top = (pic, text, buttons, asleep = true, more = '') => `${mod('caller', 32, asleep)}<div class="g"><h3 tabindex="-1">Caller</h3><p class="ag-now ${asleep ? '' : 'ok'}">${icon(pic)}<span>${text}</span></p><p class="s">Prepares your calls. You make them</p><p class="s n">4 of 12 runs today</p>${more}<div class="fl">${buttons}</div></div><label class="tog"><input type="checkbox" role="switch" data-a="switch" data-v="caller" aria-label="Caller&#39;s agent" checked></label>`;
  assert.equal(topHtml(agent(), NOW), top('Done', 'Nothing to do', button('run', 'Run now') + button('pause', 'Pause'))); assert.equal(topHtml(agent({ state: 'resting', why: 'hours', until: NOW + 60 * MINUTE }), NOW), top('Time', 'Resting until 1:00 pm', button('run', 'Run now') + button('pause', 'Pause')));
  assert.equal(topHtml(agent({ state: 'working', things: 1, since: NOW }), NOW), top('Edit', 'Working: 1 thing, for less than a minute', button('stop', 'Stop') + button('pause', 'Pause'), false, '<p class="s">Stop ends this run, and what it held waits until tomorrow. Other waiting work may still start. Pause holds everything.</p>')); assert.match(topHtml(agent({ most: 1, runs: 0 }), NOW), /<p class="s n">0 of 1 run today<\/p>/);
  const form = formHtml(agent({ rules: 'Be short' })); assert.deepEqual([...form.matchAll(/<(?:input|select|textarea)[^>]* id="([^"]+)"/g)].map(m => m[1]), ['runs-caller', 'model-caller', 'rules-caller']); assert.match(form, /^<form novalidate data-form="caller">[\s\S]*value="12"[\s\S]*\nBe short<\/textarea>[\s\S]*<button type="submit" class="btn">Save<\/button><\/form>$/);
});
test('what a run came to, in one line', () => {
  const is = (d, text) => assert.equal(runLine(row(d)), text); is({}, 'Calls to prepare: 4 done'); is({ left: 1, note: 'This call is not on the list any more. Leave it out.' }, 'Calls to prepare: 4 done, 1 left: This call is not on the list any more.'); is({ saved: 0, left: 2 }, 'Calls to prepare: 2 left'); is({ state: 'running' }, 'Calls to prepare: working now');
  is({ state: 'stopped', error: 'No connection', saved: 0, left: 1 }, 'No connection.'); is({ state: 'stopped', saved: 1 }, 'Stopped. 1 done before that.'); is({ state: 'failed', error: 'It broke', saved: 0 }, 'Failed: It broke.'); is({ says: null }, '4 done');
  const one = oneHtml({ ...row({ byHand: true }), said: null, things: [{ state: 'saved', name: 'Sample Clinic', customerId: 3, note: null }, { state: 'left', name: null, customerId: null, note: 'Too long' }] }); assert.match(one, /Started by hand, took 1 minute\./); assert.match(one, /href="\/customers\/3">Sample Clinic<\/a>: Done/); assert.match(one, /Not on the list any more: Left\. Too long/);
});
test('nothing from outside becomes HTML', () => {
  for (const html of [agentHtml(agent({ name: BAD, job: BAD, rules: BAD, state: 'paused', why: BAD }), NOW), agentHtml(agent({ state: 'working', says: BAD, things: 1, since: NOW }), NOW), runHtml(row({ name: BAD, says: BAD, left: 1, note: BAD }), NOW), runHtml(row({ state: 'failed', error: BAD }), NOW), oneHtml({ ...row(), said: BAD, things: [{ state: BAD, name: BAD, customerId: 1, note: BAD }] })]) assert.doesNotMatch(html, /<img/);
});

test('Today says what the agent does now, with Stop only for the owner', async () => {
  const w = office(), rows = async (as) => (await w.tools.answer(as, 'GET', new URL('http://localhost/api/base/running'), async () => '')).data.rows; for (const name of ['Sample Clinic', 'Demo Gym', 'Example Salon']) w.call(name);
  await w.ask(w.owner, 'POST', '/caller/on', { on: true, paidOff: true }); assert.deepEqual(await rows(w.owner), []); await w.ask(w.owner, 'POST', '/caller/run'); w.clock.t += 2 * MINUTE;
  const line = { tool: 'caller', name: 'Caller', line: '3 calls to prepare, for 2 minutes' }; assert.deepEqual(await rows(w.gita), [line]); assert.deepEqual(await rows(w.owner), [{ ...line, button: { label: 'Stop', path: '/api/base/agents/caller/stop' } }]);
  assert.equal((await w.ask(w.owner, 'POST', '/stop')).said, 'Stopped'); assert.deepEqual(await rows(w.owner), []);
});
test('is everything working: one line for the agents that are on', async () => {
  const w = office(), at = async () => { const all = (await w.b.health()).filter(h => h.id === 'agents'); assert.ok(all.length < 2); return all[0]; }, row = (sql) => w.db.exec('UPDATE agents SET ' + sql); assert.equal(await at(), undefined);
  await w.ask(w.owner, 'POST', '/caller/on', { on: true, paidOff: true }); assert.deepEqual([(await at()).name, (await at()).state], ['Agents', 'works']);
  row("paused_at=1, paused_why='signed-out'"); let h = await at(); assert.deepEqual([h.state, h.why, h.fix], ['broken', 'Claude Code is signed out.', 'Open a terminal, type claude, then /login. Then press Look again in Settings, Agents.']);
  row("paused_why='3 runs failed in a row. The last one: x'"); h = await at(); assert.deepEqual([h.state, h.why, h.fix], ['broken', 'Caller is paused. 3 runs failed in a row. The last one: x', 'Look in Settings, Agents, then press Resume.']); row("paused_why='Paused by hand.'"); assert.equal(await at(), undefined);
});
test('the owner turns it on, runs, stops and changes it by keyboard', { skip: exe ? false : 'no Chrome or Edge on this PC', timeout: 90_000 }, async (t) => {
  const app = await startApp({ env: { PRACTICE: '1', AGENT_PROGRAM: JSON.stringify([process.execPath, FAKE, 'hangs']) } }), as = await app.owner(); t.after(() => app.stop());
  const c = await (await app.req('/api/base/customers', { as, method: 'POST', body: { name: 'Sample Clinic', phone: '90000 10001' } })).json(); await app.req(`/api/base/customers/${c.id}/step`, { as, method: 'POST', body: { type: 'call', brandId: 1, why: 'Website enquiry' } });
  const p = await openPage(app.base + '/settings/agents', { cookie: as }); t.after(() => p.stop()); const says = (text) => p.until(`document.querySelector('.ag-now')?.textContent.startsWith(${JSON.stringify(text)})`, text), focus = (css) => p.run(`document.querySelector(${JSON.stringify(css)}).focus()`), cursor = () => p.run('document.activeElement.dataset.a ?? document.activeElement.id ?? document.activeElement.tagName'); await says('Off');
  await focus('[data-a="switch"]'); await p.key(' '); await p.until('document.querySelector("#ask[open] #paid-off")', 'the tick'); assert.equal(await p.run('document.querySelector(".ag .tog input").checked'), false); await focus('#ask [type=submit]'); await p.enter(); await p.until('!document.querySelector("#ask [data-wrong]").hidden', 'without the tick it stays off');
  await focus('#paid-off'); await p.key(' '); await focus('#ask [type=submit]'); await p.enter(); await p.until('!document.querySelector("#ask[open]")'); await p.until('document.querySelector(".ag .tog input").checked'); await p.until('document.activeElement.dataset.a === "switch"', 'the cursor back on the switch');
  await focus('[data-a="run"]'); await p.enter(); await says('Working: 1 call to prepare');
  await p.go(app.base + '/today'); await p.until('document.querySelector(".now")?.textContent.includes("1 call to prepare")'); await p.go(app.base + '/settings/agents'); await says('Working');
  await focus('.ag > details > summary'); await p.enter(); await p.until('document.querySelector(".ag > details").open'); await p.run('document.querySelector("#rules-caller").value = "Typed and not saved"'); await focus('[data-a="stop"]'); await p.enter(); await p.until('document.querySelector(".toast")?.textContent.includes("Stopped")'); await p.until('!document.querySelector(".ag-now").textContent.startsWith("Working")', 'the end of the run'); // what stands there then goes by the hour of the day on which the test runs
  assert.equal(await p.run('document.querySelector("#rules-caller").value'), 'Typed and not saved'); assert.notEqual(await cursor(), 'BODY');
  await p.run('document.querySelector("#runs-caller").value = "31"'); await focus('.ag [type=submit]'); await p.enter(); await p.until('!document.querySelector("#runs-caller-e").hidden'); await p.run('document.querySelector("#runs-caller").value = "9"; document.querySelector("#rules-caller").value = "Call 90000 12345"'); await focus('.ag [type=submit]'); await p.enter(); await p.until('document.querySelector("#rules-caller").value === "Call [phone]"'); await p.until('document.querySelector(".ag-top").textContent.includes("of 9 runs")');
  await focus('.ag-runs summary'); await p.enter(); await p.until('document.querySelector(".ag-runs [data-what]").textContent.includes("Sample Clinic: Waits again")'); await focus('[data-a="pause-all"]'); await p.enter(); await says('Paused. Nothing starts'); assert.deepEqual(p.errors, []);
});
test('the model of an agent with shifts is saved by keyboard, and a refusal stands beside it', { skip: exe ? false : 'no Chrome or Edge on this PC', timeout: 90_000 }, async (t) => {
  const app = await startApp({ env: { TOOLS_DIR: path.join(import.meta.dirname, 'fixtures', 'tools') } }), as = await app.owner(); t.after(() => app.stop()); const model = async () => (await (await app.req('/api/base/agents', { as })).json()).agents.find(a => a.tool === 'shifter').model; assert.equal(await model(), 'sonnet');
  const p = await openPage(app.base + '/settings/agents', { cookie: as }); t.after(() => p.stop()); const focus = (css) => p.run(`document.querySelector(${JSON.stringify(css)}).focus()`), save = async () => { await focus('[data-form="shifter"] [type=submit]'); await p.enter(); }; await p.until('document.querySelector("[data-form=shifter]")', 'its form');
  await p.run('document.querySelector("[data-form=shifter]").closest("details").querySelector("summary").focus()'); await p.enter(); await p.until('document.querySelector("#model-shifter").checkVisibility()'); await focus('#model-shifter'); await p.key('o'); await p.until('document.querySelector("#model-shifter").value === "opus"', 'Opus, chosen by its first letter');
  await save(); await p.until('document.querySelector(".toast")?.textContent.includes("Saved")'); assert.equal(await model(), 'opus');
  await p.run('document.querySelector("#model-shifter").selectedOptions[0].value = "other"'); await save(); await p.until('!document.querySelector("#model-shifter-e").hidden', 'why not'); assert.match(await p.run('document.querySelector("#model-shifter-e").textContent'), /Sonnet or Opus/); assert.equal(await p.run('document.activeElement.id'), 'model-shifter'); assert.equal(await model(), 'opus'); assert.deepEqual(p.errors, []);
});
