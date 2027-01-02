// "Start the day": the way through what waits, what is remembered of it, and used in a real browser by keyboard. Everyone here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { briefing } from '../base/briefing.mjs';
import { agentHtml, askJob, foundHtml, questionHtml } from '../base/ui/agents.mjs';
import { comeBack, endHtml, shellHtml, stopOf, takes, walk, wayHtml } from '../base/ui/briefing.mjs';
import { total } from '../base/ui/today.mjs';
import { TOOL_IDS } from '../base/ui/address.mjs';
import { exe, openPage } from './helpers/page.mjs';
import { startApp } from './helpers/server.mjs';
import { keyOf } from './practice/shared.mjs';
import { managerWork } from './practice/manager.mjs';

// TEST_SHIFT: milliseconds by which the clock of Node was moved (node --import), for the page to go with it. So the morning can be tried on every day of the week
const SHIFT = Number(process.env.TEST_SHIFT) || 0, FIRST = SHIFT ? `{ const D = Date, s = ${SHIFT}; window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [D.now() + s])); } static now() { return D.now() + s; } }; }` : '';
const NOW = Date.parse('2027-01-05T09:00+05:30'), HOUR = 3_600_000, DAY = 24 * HOUR, BAD = '<img src=x onerror=alert(1)>"';
const stop = (id, part = 'rest', d = {}) => ({ id, part, tool: 'mailer', title: id, group: 'today', dueAt: NOW, when: 'day', ...d }), go = (was, ids, want, now = NOW) => walk(was, { on: 'mon', stops: ids.map(id => stop(id)), want, now });

test('the way: the next that was not left, what is gone was dealt with, and Undo takes that back', () => {
  let r = go(null, ['a', 'b', 'c']); assert.equal(r.cur.id, 'a'); r = go(r.st, ['b', 'c'], 'a'); assert.deepEqual([r.cur.id, r.st.done], ['b', { a: 'rest' }]); r = go(r.st, ['a', 'b', 'c'], 'b'); assert.deepEqual([r.cur.id, r.st.done], ['b', {}], 'Undo');
  r = go({ ...r.st, left: ['b'] }, ['a', 'b', 'c']); assert.equal(r.cur.id, 'c'); r = go({ ...r.st, left: ['a', 'b', 'c'] }, ['a', 'b', 'c']); assert.equal(r.cur, null); assert.equal(go(r.st, ['a', 'b', 'c'], 'b').cur.id, 'b', 'its address still opens it'); assert.deepEqual(go(r.st, ['c']).st.left, ['c']);
  assert.equal(go({ ...r.st, left: ['a', 'b'] }, ['new', 'a', 'b']).cur.id, 'new', 'what came in meanwhile is next'); assert.deepEqual(walk(r.st, { on: 'tue', stops: [stop('a')], now: NOW }).st.left, [], 'a new day begins anew'); assert.equal(go(null, []).cur, null);
  const mid = go(null, ['a', 'b', 'c'], 'b').st; assert.equal(go(mid, ['a', 'c'], 'b').cur.id, 'c', 'the one below'); assert.equal(go({ ...mid, left: ['b'] }, ['a', 'b', 'c']).cur.id, 'c'); assert.equal(go(go(mid, ['a', 'c'], 'b').st, ['a'], 'c').cur.id, 'a', 'then from the top'); assert.equal(go(mid, ['new', 'a', 'b', 'c']).cur.id, 'new', 'coming back begins with what matters most');
});
test('time away is not counted, and nothing is said about time before seven mornings', () => {
  let r = go(null, ['a', 'b']); r = go(r.st, ['b'], 'a', NOW + 60_000); assert.equal(r.st.ms, 60_000); r = go(r.st, ['b'], 'b', NOW + 9 * HOUR); assert.equal(r.st.ms, 240_000); r = go(r.st, ['b'], 'b', NOW); assert.equal(r.st.ms, 240_000, 'the clock was put back');
  const m = Array.from({ length: 7 }, () => ({ n: 10, ms: 600_000 })); assert.equal(takes(m.slice(1), 12), ''); assert.equal(takes(m, 0), ''); assert.match(takes(m, 12), /^About 12 minutes, going by your last 7 mornings$/);
});
test('a stop for each item, and the numbers are those of Today', () => {
  const q = { id: 3, tool: 'mailer', toolName: 'Mailer', asker: 'Checker', question: 'Right?', find: 'Demo Find', name: null, at: NOW }, items = [{ part: 'rest', job: stop('x', undefined, { count: 12 }) }, { part: 'questions', job: askJob(q) }, { part: 'proposals', proposal: { id: 4, brandId: 1 } }].map(stopOf);
  assert.deepEqual(items.map(x => [x.id, x.part]), [['x', 'rest'], ['ask-3', 'questions'], ['proposal-4', 'proposals']]); assert.equal(total(items), 14); assert.deepEqual([items[1].title, items[1].line, items[1].face], ['Demo Find', 'Checker asks: Right?', 'checker']);
  const { st } = walk({ on: 'mon', done: { old: 'answers' }, left: [], open: null, at: 0, ms: 0 }, { on: 'mon', stops: items, now: NOW }), html = shellHtml({ stops: items, st, cur: items[0], more: 2, name: 'Mailer', now: NOW }); assert.match(html, /1 done, 14 left/); assert.match(html, /2 more drafts come up/); assert.match(wayHtml(items, st, items[0]), /class="ok">.*Customers who wait.*aria-current="step"/s);
  assert.equal(briefing({ jobs: [{ id: 'a', group: 'folded', approve: true }, { id: 'b', group: 'folded' }, { id: 'c', group: 'today' }], questions: [], proposals: [], now: NOW }).more, 1);
});
test('the end says what is done, what was left, and when to come back, also when something did not load', () => {
  const end = (o) => endHtml({ stops: [], st: { done: { a: 'rest', b: 'rest' }, left: [] }, jobs: [], agents: { agents: [] }, done: { done: {} }, tools: [], now: NOW, ...o }); assert.match(end(), /All done[\s\S]*You dealt with 2 things today[\s\S]*No agent is on/); assert.match(end({ stops: [stop('x')] }), /1 thing left for later[\s\S]*Go through them now/); assert.match(end({ agents: { error: 'x' }, done: { error: 'x' } }), /did not load/); assert.match(end({ st: { done: {}, left: [] } }), /Nothing waits for you/);
  const call = { type: 'call', title: 'Demo Gym', when: 'at', dueAt: NOW + 3 * HOUR, group: 'today' }; assert.equal(comeBack([call], NOW), '12:00 pm: Demo Gym, call.'); assert.match(comeBack([{ ...call, dueAt: NOW + DAY, group: 'later' }], NOW), /for tomorrow/); assert.match(comeBack([], NOW), /Nothing has a day yet/);
});
test('everything from outside is escaped', () => {
  const q = { id: 1, tool: 'mailer', toolName: BAD, asker: BAD, question: BAD, name: BAD, words: { body: BAD }, customerId: 1, at: NOW }, x = askJob(q), r = walk(null, { on: 'mon', stops: [stop(BAD, 'rest', { title: BAD, line: BAD })], now: NOW });
  for (const html of [questionHtml(q, { href: '/x', name: BAD }), questionHtml({ ...q, forPerson: true }), shellHtml({ stops: [x, r.cur], st: r.st, cur: r.cur, more: 0, name: BAD, now: NOW }), endHtml({ stops: [r.cur], st: r.st, jobs: [{ when: 'at', dueAt: NOW + HOUR, title: BAD, type: BAD }], agents: { agents: [{ tool: 'caller', name: BAD, state: 'paused', why: BAD }] }, done: { done: {} }, tools: [], now: NOW }),
    foundHtml({ days: 30, read: 1, wrong: 1, lately: [{ tool: BAD, name: BAD, customerId: null, at: NOW, again: true, wrong: [{ quote: BAD, why: BAD }] }], after: { held: { same: 1, changed: 0, skipped: 0 }, wrong: { same: 1, changed: 0, skipped: 0 } } }, NOW)]) assert.doesNotMatch(html, /<img/);
});
test('what the checker found stands in Settings as soon as the list of agents brings it', () => { const a = { tool: 'checker', name: 'Checker', job: 'x', state: 'off', most: 12, model: 'sonnet', rules: '' }; assert.doesNotMatch(agentHtml(a, NOW), /What it found/); assert.match(agentHtml({ ...a, found: {} }, NOW), /What it found, and what people did<\/summary><div data-found="checker">/); });
test('a team member is told nothing about the agents at the end, and a question that was asked twice can be put away', () => {
  const end = (agents) => endHtml({ stops: [], st: { done: {}, left: [] }, jobs: [], agents, done: { done: {} }, tools: [], now: NOW }); assert.doesNotMatch(end(null), /your team does/); assert.match(end({ agents: [] }), /your team does/);
  const q = { id: 1, tool: 'caller', toolName: 'Caller', question: 'x?', at: NOW }; assert.doesNotMatch(questionHtml(q), /Put away/); assert.match(questionHtml({ ...q, forPerson: true }), /asked twice[\s\S]*Put away/);
});

test('a morning by keyboard alone, with every agent off', { skip: !exe && 'no Chrome or Edge on this PC' }, async t => {
  const app = await startApp(); let p, g; t.after(async () => { await p?.stop(); await g?.stop(); await app.stop(); }); const as = await app.owner(), gita = await app.engineer(as), noon = (h) => Date.now() + h * HOUR;
  app.open(db => {
    db.exec(`INSERT INTO customers (id,name,kind,tool,added_at) VALUES (900,'Sample Physio Care','Physio','base',1), (901,'Demo Gym','Gym','base',1), (902,'Sample Cafe','Cafe','base',1), (903,'नमुना दंत चिकित्सालय, a very long name to see where it ends','Dentist','base',1)`); db.prepare(`INSERT INTO customer_sources (tool,ref,customer_id) VALUES ('leader',?,900)`).run(keyOf('Sample Physio Care')); managerWork(db);
    const step = db.prepare(`INSERT INTO next_actions (tool,type,customer_id,brand_id,line,due_at,"when",user_id,made_at,fill_json) VALUES (?,?,?,1,'x',?,?,1,1,'{}')`); step.run('caller', 'call', 901, noon(-30), 'at'); step.run('quoter', 'quote', 902, Date.now(), 'day'); step.run('caller', 'call', 903, Date.now(), 'day');
  });
  for (const id of TOOL_IDS.filter(x => x !== 'manager')) await app.req(`/api/base/tools/${id}`, { as, method: 'POST', body: { on: false }, headers: { 'content-type': 'application/json' } }); // so their steps are plain reminders, and no tool brings a job that comes only on some days
  p = await openPage(app.base + '/today', { cookie: as, first: FIRST }); const has = (s, css = '#app') => p.until(`document.querySelector(${JSON.stringify(css)})?.innerText.includes(${JSON.stringify(s)})`, s), on = (s) => p.until(`document.querySelector('.br h2')?.innerText.includes(${JSON.stringify(s)}) && document.activeElement === document.querySelector('.br h2')`, s), calm = () => new Promise(r => setTimeout(r, 850)), green = () => p.key('Enter', 2), press = async () => { await calm(); await p.run(`document.querySelector('.br .work .btn.go').focus()`); await p.enter(); };
  await has('Start the day', '.band'); const n = await p.run(`Number(document.querySelector('.band h1').innerText.match(/\\d+/)[0])`); await p.run(`document.querySelector('.band .btn').focus()`); await p.enter(); await on('Demo Gym'); await has(`${n} left`, '.br .hd'); assert.match(await p.run('location.pathname'), /^\/today\/start\/step-\d+$/);
  // "Done" says what happened outside, so Ctrl Enter only says how to press it. Then Undo
  await calm(); await green(); await has('"Done" says what happened outside the app', '.br-say'); assert.equal(await p.run(`document.querySelector('.br h2').innerText`), 'Demo Gym'); await press(); await on('Sample Cafe'); await has('1 done', '.br .hd'); const open = () => app.open(db => db.prepare('SELECT COUNT(*) n FROM next_actions WHERE done_at IS NULL').get().n); assert.equal(open(), 2); await p.click('#live [data-t="undo"]'); await p.until(`!document.querySelector('.br .hd').innerText.includes('done')`); assert.equal(open(), 3);
  // leave one, stop, and come back to the one that is next
  await p.run(`document.querySelector('.br h2').focus()`); await p.key('ArrowRight'); await on('Sample Physio Care'); await p.key('Escape'); await p.until(`location.pathname==='/today' && document.querySelector('.band .btn')`); await has('Go on with the day', '.band'); await p.run(`document.querySelector('.band .btn').focus()`); await p.enter(); await on('Demo Gym'); await p.key('ArrowRight'); await on('Sample Physio Care');
  // a question: an arrow in the box only moves the cursor, and an empty answer is said beside it
  await calm(); await green(); await has('Write your answer', '.br'); await p.until(`document.activeElement.id==='ask-answer'`); await p.type('The older one'); await p.key('ArrowRight'); assert.equal(await p.run(`document.querySelector('#ask-answer').value`), 'The older one'); await calm(); await green(); await on('Another plan'); assert.equal(app.open(db => db.prepare('SELECT answer a FROM agent_questions').get().a), 'The older one');
  await calm(); await green(); await p.until(`document.querySelector('#ask').open`); await calm(); await p.enter(); await on('नमुना'); assert.equal(app.open(db => db.prepare('SELECT state s FROM agent_proposals').get().s), 'yes');
  // the end: what was left, gone through, and all done
  await press(); await has('2 things left for later', '.band'); await has('No agent is on'); await p.run(`document.querySelector('[data-a="br-again"]').focus()`); await p.enter(); for (const name of ['Demo Gym', 'Sample Cafe']) { await on(name); await press(); } await has('All done', '.band'); await has('You dealt with 5 things today', '.band'); await p.until(`document.activeElement === document.querySelector('h1')`); assert.equal(open(), 0); assert.deepEqual(p.errors, []);
  // a team member: the same way, with a question to answer and one to put away
  app.open(db => { const ask = db.prepare(`INSERT INTO agent_questions (tool,ref,customer_id,question,run_id,at,for_person) VALUES ('caller',?,901,?,1,?,?)`); ask.run('call:77', 'Which gate?', Date.now(), 0); ask.run('call:78', 'Which floor?', Date.now(), 1); }); g = await openPage(app.base + '/today', { cookie: gita, first: FIRST }); await g.until(`document.querySelector('.list')?.innerText.includes('Caller asks: Which gate?')`); await g.until(`document.querySelector('.band').innerText.includes('2 things wait for you') && document.querySelector('.it.on em').innerText === '2'`); await g.click('.band .btn'); await g.until(`document.querySelector('.br #ask-answer')`); await g.run(`document.querySelector('#ask-answer').focus()`); await g.type('The left one'); await new Promise(r => setTimeout(r, 850)); await g.click('.br .btn.go');
  await g.until(`document.querySelector('.br [data-a="ask-away"]')`); assert.equal(app.open(db => db.prepare(`SELECT answer a FROM agent_questions WHERE ref='call:77'`).get().a), 'The left one'); await calm(); await g.click('.br [data-a="ask-away"]'); await g.until(`document.querySelector('.band')?.innerText.includes('All done')`); assert.doesNotMatch(await g.run('document.body.innerText'), /your team does/); await g.click('#live [data-t="undo"]'); await g.until(`document.querySelector('.br [data-a="ask-away"]')`); assert.deepEqual(g.errors, []);
});
