// "Start the day" with real emails on the page: what Ctrl + Enter and a quick click must never do, and typed words that stay. In a real browser, with the invented data of the practice app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { walk } from '../base/ui/briefing.mjs';
import { exe, openPage } from './helpers/page.mjs';
import { startApp } from './helpers/server.mjs';
import { LEADS, DAY, now } from './practice/shared.mjs';
import { callerWork } from './practice/caller.mjs';
import { listenerWork } from './practice/listener.mjs';
import { mailerMail, mailerWork } from './practice/mailer.mjs';
import { makerAsked, makerWork } from './practice/maker.mjs';
import { managerWork } from './practice/manager.mjs';
import { posterWork } from './practice/poster.mjs';
import { prospectorWork } from './practice/prospector.mjs';
import { quoterWork } from './practice/quoter.mjs';
import { reporterWork } from './practice/reporter.mjs';

const wait = (ms) => new Promise(r => setTimeout(r, ms)), SLOW = `addEventListener('beforeunload', e => e.stopImmediatePropagation()); window.open = () => ({ focus() {}, location: {}, close() {} }); { const f = window.fetch; window.asked = []; window.fetch = async (u, o) => { asked.push(String(u)); const r = await f(u, o); await new Promise(s => setTimeout(s, window.slow && /\\/open$/.test(u) ? window.slow : 0)); return r; }; }`;
function fill(db) {
  const lead = db.prepare(`INSERT INTO gmaps_leads (key,name,category,locality,address,phone,email,rating,review_count,website,has_website,has_phone,has_email,outreach_status,tw_score,first_seen,last_seen) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  LEADS.forEach(([name, kind, area, phone, email, rating, reviews, site, status], i) => lead.run(`try-${i + 1}`, name, kind, area, `${area}, Sample City`, phone ? `90000 ${10000 + phone}` : '', email, rating, reviews, site, site ? 'YES' : 'NO', phone ? 'YES' : 'NO', email ? 'YES' : 'NO', status, 50, now - 9 * DAY, now - DAY));
}

test('what somebody else did is not counted, and what was left just after midnight stays left', () => {
  const stops = (...ids) => ids.map(id => ({ id, part: 'rest', tool: 'mailer' })), a = walk(null, { on: 'mon', stops: stops('a', 'b'), now: 1 }).st;
  assert.deepEqual(walk(a, { on: 'mon', stops: stops('b'), now: 2, did: false }).st.done, {}); assert.deepEqual(walk(a, { on: 'mon', stops: stops('b'), now: 2, did: true }).st.done, { a: 'rest' });
  const r = walk(a, { on: 'tue', stops: stops('a', 'b'), now: 2, leave: 'a' }); assert.deepEqual([r.st.on, r.st.left, r.cur.id], ['tue', ['a'], 'b']);
});

const WORK = [mailerMail, makerAsked, callerWork, posterWork, prospectorWork, mailerWork, makerWork, reporterWork, quoterWork, listenerWork, managerWork];
// The page's clock can be held, and nothing that would change something reaches the app: it is written down and refused
const HELD = `{ const real = performance.now.bind(performance); window.clock = null; performance.now = () => window.clock ?? real(); addEventListener('beforeunload', e => e.stopImmediatePropagation()); window.sent = []; window.open = (u) => { sent.push('open ' + u); return { focus() {}, location: {}, close() {} }; }; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { sent.push('copied'); } } });
  addEventListener('click', e => { const a = e.target.closest?.('a[href]'); if (a && !a.href.startsWith(location.origin)) { e.preventDefault(); } }, true);
  const f = window.fetch; window.fetch = async (u, o) => { u = String(u); if ((o?.method ?? 'GET') === 'GET' || /\\/(open|preview)$/.test(u)) return f(u, o); sent.push(u); return new Response(JSON.stringify({ error: 'Held back by the test' }), { status: 400, headers: { 'content-type': 'application/json' } }); }; }`;
// A new tool is covered by itself: this goes through whatever stands in the briefing
test('in every job of every tool, every button waits until the job can have been read, and works after that', { skip: !exe && 'no Chrome or Edge on this PC' }, async t => {
  const app = await startApp({ seed: fill, env: { PRACTICE: '1' } }); let p; t.after(async () => { await p?.stop(); await app.stop(); }); const as = await app.owner(); app.open(db => { for (const f of WORK) f(db); });
  const items = (await (await app.req('/api/base/briefing', { as })).json()).items, jobs = items.map(x => ({ id: x.job?.id ?? `proposal-${x.proposal.id}`, tool: x.job?.tool ?? 'manager' })), tools = new Set(), known = new Set(), dead = [], early = []; let pressed = 0;
  p = await openPage(app.base + '/today', { cookie: as, first: HELD }); await p.until(`document.querySelector('.band .btn')`);
  const HELP = `window.acts = () => [...document.querySelectorAll('.br .work button, .br .work a[data-a]')].filter(b => b.checkVisibility() && !b.disabled); window.nameOf = b => (b.dataset.a ?? b.dataset.ask ?? 'submit') + ' ' + b.textContent.trim().replace(/[\\d,.₹]+/g, '#');
    window.press = (b, how) => { if (how === 'mouse') { b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })); } else b.click(); };
    window.state = () => location.pathname + !!document.querySelector('dialog[open]') + document.querySelector('.br .work')?.innerHTML + document.querySelector('#live').innerText + sent.length + [...document.querySelectorAll('.work :is(input, textarea)')].map(x => x.value + x.checked).join() + document.activeElement?.id; 0`; await p.run(HELP);
  const draw = async (id) => { await p.run(`document.querySelector('#ask').close(); clock = 1000; document.querySelector('#app main').innerHTML = ''; history.pushState(null, '', '/today/start/${id}'); dispatchEvent(new PopStateEvent('popstate'))`); await p.until(`location.pathname === '/today/start/${id}' && document.querySelector('.br .work h2')`, id); await p.run('new Promise(r => setTimeout(r, 120))'); await p.run(`clock = 1000; document.querySelector('.br .work').lastElementChild.append(document.createElement('i')); new Promise(r => setTimeout(r))`); };
  for (const { id, tool } of jobs) {
    await draw(id); const names = await p.run('acts().map(nameOf)'); tools.add(tool); if (names.length && names.every(n => known.has(`${tool} ${n}`))) continue; // the same buttons as on another job
    for (const [at, how] of [[1060, 'mouse'], [1660, 'keys'], [2260, 'submit']]) { // each press that is refused begins the time anew
      const went = await p.run(`(async () => { clock = ${at}; sent.length = 0; const dialog = document.querySelector('dialog[open]'); ${how === 'submit' ? `for (const f of document.querySelectorAll('.br .work form')) f.requestSubmit();` : `for (const b of acts()) press(b, '${how}');`} await new Promise(r => setTimeout(r, 30)); return [...sent, ...(document.querySelector('dialog[open]') && !dialog ? ['a window'] : [])]; })()`); if (went.length) early.push([id, at, how, went]);
      if (names.length && how !== 'submit') assert.match(await p.run(`document.querySelector('.br-say').innerText`), /^Too early/, `${id} says so`);
    }
    for (const [i, name] of names.entries()) { // and once in time
      const key = `${tool} ${name}`; if (known.has(key)) continue; known.add(key); await draw(id);
      const once = () => p.run(`(async () => { const b = acts().find(x => nameOf(x) === ${JSON.stringify(name)}); if (!b) return 'moved'; clock = 1900; const was = state(); press(b, ${i % 2 ? `'keys'` : `'mouse'`}); for (let k = 0; k < 60; k++) { if (state() !== was) return 'yes'; await new Promise(r => setTimeout(r, 20)); } return document.querySelector('.br-say').innerText || 'no'; })()`); let did = await once(); if (did === 'moved') { await p.go(app.base + '/today'); await p.until(`document.querySelector('.band .btn')`); await p.run(HELP); await draw(id); did = await once(); } pressed++; // a tool remembers what was opened in it if (did !== 'yes') dead.push([id, name, did]);
    }
  }
  assert.deepEqual(early, [], 'nothing leaves too early'); assert.deepEqual(dead, [], 'every button works after 0.9 seconds'); assert.ok(pressed > 40, String(pressed)); for (const x of ['mailer', 'quoter', 'maker', 'listener', 'caller', 'prospector', 'reporter', 'poster', 'manager', 'ask']) assert.ok(tools.has(x), x);
});

test('no press and no click goes further than what a person has seen', { skip: !exe && 'no Chrome or Edge on this PC' }, async t => {
  const app = await startApp({ seed: fill, env: { PRACTICE: '1' } }); let p, two; t.after(async () => { await p?.stop(); await two?.stop(); await app.stop(); }); const as = await app.owner();
  app.open(db => { for (const f of [mailerMail, makerAsked, callerWork, prospectorWork, mailerWork, makerWork, quoterWork, listenerWork, managerWork]) f(db); db.exec('UPDATE replies SET label=NULL WHERE label IS NULL'); });
  const q = (sql, ...a) => app.open(db => db.prepare(sql).all(...a).map(x => ({ ...x }))), status = (id) => q('SELECT status s FROM messages WHERE id=?', id)[0].s;
  p = await openPage(app.base + '/today', { cookie: as, first: SLOW }); await p.until(`document.querySelector('.band .btn')`);
  const here = (id, pg = p) => pg.until(`location.pathname === '/today/start/${id}' && !!document.querySelector('.br .work h2')`, id), open = async (id, pg = p) => { await pg.go(`${app.base}/today/start/${id}`); await here(id, pg); await wait(950); }, green = () => p.key('Enter', 2), focus = (css) => p.run(`document.querySelector(${JSON.stringify(css)}).focus()`), said = () => p.run(`document.querySelector('.br-say').innerText`), label = () => p.run(`[...document.querySelectorAll('.br .work .btn.go')].filter(b => b.checkVisibility()).map(b => b.innerText).join()`), at = () => p.run('location.pathname.split("/").pop()'), value = (css) => p.run(`document.querySelector(${JSON.stringify(css)})?.value ?? null`);

  await t.test('Ctrl Enter in "What should be different?" sends the comment, and approves nothing', async () => {
    await open('email-4'); await p.run(`document.querySelector('[data-ask="open"]').click()`); await p.until(`document.activeElement.id === 'askc-t'`); await p.type('Shorter, and do not send this yet'); await wait(900); await green(); await p.until(`document.querySelector('#live').innerText.includes('Sent back')`); assert.equal(status(4), 'draft'); assert.equal(q(`SELECT text t FROM agent_comments WHERE tool='mailer' AND ref='m4'`)[0].t, 'Shorter, and do not send this yet');
    // taken back with Undo: the words stand in the box again
    await p.click('#live [data-t="undo"]'); await p.until(`document.querySelector('#askc-t')?.value.startsWith('Shorter')`);
  });
  await t.test('in a box without a button of its own it says how to go on, and in the letter itself it approves', async () => {
    await open('email-4'); await focus('#ml-to'); await green(); assert.match(await said(), /nothing in this box.*"Approve" with Tab/); assert.equal(status(4), 'draft');
    await open('reply-3'); await focus('#ml-answer'); await p.type('Here they are'); await wait(900); await green(); assert.match(await said(), /"Send answer" with Tab/); assert.equal(q(`SELECT COUNT(*) n FROM messages WHERE kind='reply' AND status='approved'`)[0].n, 0);
    await open('email-4'); await focus('#ml-body'); await wait(850); await green(); await wait(200); if (await p.run(`!!document.querySelector('#ml-ack')`)) { await p.click('#ml-ack'); await wait(900); await focus('#ml-body'); await green(); } await p.until(`!location.pathname.endsWith('email-4')`); assert.equal(status(4), 'approved');
  });
  await t.test('the time begins when the next email can be seen, for the keys and for the mouse', async () => {
    await open('email-5'); await p.run('window.slow = 1200'); await green(); await p.until(`location.pathname.endsWith('email-6')`); assert.equal(status(5), 'approved'); await p.until(`document.querySelector('.br [data-a=approve]')`); await green(); await wait(300); assert.equal(await at(), 'email-6'); assert.equal(status(6), 'draft'); await p.click('.br [data-a=approve]'); await wait(600); assert.equal(status(6), 'draft'); assert.match(await said(), /^Too early/);
    await wait(900); await p.click('.br [data-a=approve]'); await p.until(`!location.pathname.endsWith('email-6')`); assert.equal(status(6), 'approved'); await p.until(`document.querySelector('.br [data-a=approve]')`); await p.click('.br [data-a=approve]'); assert.match(await said(), /^Too early/); await wait(400); assert.equal(status(7), 'draft'); await p.run('window.slow = 0');
  });
  await t.test('two presses never go through two steps, and what happened outside is only pressed by hand', async () => {
    const steps = () => q('SELECT COUNT(*) n FROM next_actions')[0].n; await open('reply-3'); await p.run(`document.querySelector('#ml-answer').value = ''; document.querySelector('#ml-answer').dispatchEvent(new Event('input', { bubbles: true }))`); await focus('.br h2'); await wait(900); const n = steps(); for (let i = 0; i < 6; i++) { await green(); await wait(120); } await wait(400); assert.equal(steps(), n, 'six quick presses add no call'); assert.equal(await at(), 'reply-3');
    await open('q-2'); await focus('.br h2'); const first = await label(); await green(); await wait(300); await green(); await wait(900); await green(); await wait(500); assert.notEqual(first, ''); assert.equal(q('SELECT COUNT(*) n FROM listener_replies WHERE posted_at IS NOT NULL AND question_id=2')[0].n, 0, `${first}, then ${await label()}`);
    const x = (await (await app.req('/api/base/today', { as })).json()).jobs.filter(j => j.type === 'question' && ['approve', 'late', 'today'].includes(j.group)); let twice = 0; for (const j of x) { await open(j.id); if (await label() !== 'Reply on X' || !await value('#ls-reply')) continue; twice++; await focus('.br .btn.go'); await p.enter(); await p.until(`[...document.querySelectorAll('.br .work button')].some(b => b.innerText === 'Yes, I posted it')`); await p.enter(); await wait(900); await p.enter(); await wait(400); assert.equal(q('SELECT COUNT(*) n FROM listener_replies WHERE posted_at IS NOT NULL AND question_id=?', Number(j.id.slice(2)))[0].n, 0, 'Enter twice never says that it was posted'); } assert.ok(twice, 'a reply on X');
    const jobs = (await (await app.req('/api/base/today', { as })).json()).jobs.filter(j => j.type === 'quote_answer' && ['late', 'today'].includes(j.group)), yes = []; for (const j of jobs) { await open(j.id); if (/^They said yes/.test(await label())) { yes.push(j.id); await focus('.br h2'); await green(); assert.match(await said(), /outside the app/); assert.equal(await at(), j.id); } } assert.ok(yes.length, 'one that asks what they said');
  });
  await t.test('a text that changes under the same button is new, for the keys and the mouse', async () => {
    for (const [id, how] of [[8, 'keys'], [1, 'mouse']]) {
      const job = (await (await app.req('/api/base/today', { as })).json()).jobs.find(j => j.draft === `m${id}`); if (!job) continue; await open(job.id); const was = await (await app.req(`/api/mailer/emails/m${id}`, { as })).json(), press = () => (how === 'keys' ? green() : p.click('.br [data-a=approve]'));
      await app.req(`/api/mailer/emails/m${id}/save`, { as, method: 'POST', body: { to: was.to, subject: 'CHANGED BY ANOTHER', body: 'Hello,\n\nA very different letter.', version: was.version }, headers: { 'content-type': 'application/json' } }); app.open(db => db.prepare(`UPDATE messages SET analysis_id=(SELECT MIN(id) FROM analyses) WHERE id=?`).run(id)); // as after writing it again
      await focus('.br h2'); await wait(900); await press(); await p.until(`document.querySelector('#ml-subj')?.value === 'CHANGED BY ANOTHER'`); await press(); await wait(500); assert.equal(status(id), 'draft', how); assert.match(await said(), /^Too early/);
    }
  });
  await t.test('a slow yes still counts after the person went on', async () => {
    const job = (await (await app.req('/api/base/briefing', { as })).json()).items.find(x => x.job?.draft && x.job.id !== 'email-7')?.job; assert.ok(job); await open(job.id); const done = () => p.run(`Number(document.querySelector('.br .hd .s').innerText.match(/(\\d+) done/)?.[1] ?? 0)`), n = await done(); await p.run(`window.late = /approve$/; { const f = window.fetch; window.fetch = async (u, o) => { const r = await f(u, o); if (window.late?.test(u)) await new Promise(s => setTimeout(s, 1500)); return r; }; }`); await focus('.br h2'); await green(); await wait(200); await p.key('ArrowRight'); await p.until(`!location.pathname.endsWith('${job.id}')`); await p.until(`/done/.test(document.querySelector('.br .hd .s').innerText) && Number(document.querySelector('.br .hd .s').innerText.match(/\\d+/)[0]) === ${n + 1}`); await p.run('window.late = null');
  });
  await t.test('two green buttons: nothing is pressed, and it is said', async () => {
    await open('email-7'); await p.run(`document.querySelector('.br .work').insertAdjacentHTML('beforeend', '<button type="button" class="btn go">Save</button>')`); await focus('.br h2'); await wait(900); await green(); assert.match(await said(), /2 green buttons/); assert.equal(status(7), 'draft');
  });
  await t.test('typed words stay after Leave, Back, Undo and Esc, here and in the Manager, and Esc says so', async () => {
    const ids = q('SELECT id FROM agent_questions ORDER BY id').map(x => x.id), [a] = ids, last = Number((await (await app.req('/api/base/briefing', { as })).json()).items.filter(x => x.job?.question && x.job.question.id !== ids[0])[0].job.question.id), box = '#ask-answer', back = async (id) => { await p.run('history.back()'); await here(id); await p.until(`document.querySelector('${box}')`); };
    await open(`ask-${a}`); await focus(box); await p.type('A long answer'); await p.click('[data-a="br-leave"]'); await p.until(`!location.pathname.endsWith('ask-${a}')`); await back(`ask-${a}`); await p.until(`document.querySelector('${box}')?.value === 'A long answer'`);
    await focus('.br .ask-form .btn.go'); await p.key('Escape'); await p.until(`location.pathname === '/today'`); assert.match(await p.run(`document.querySelector('#live').innerText`), /still there when you come back/); await p.run(`history.pushState(null, '', '/manager/room/question-${a}'); dispatchEvent(new PopStateEvent('popstate'))`); await p.until(`document.querySelector('.pane ${box}')?.value === 'A long answer'`, 'the same words in the Manager');
    await p.run(`history.pushState(null, '', '/today/start/ask-${last}'); dispatchEvent(new PopStateEvent('popstate'))`); await here(`ask-${last}`); await focus(box); await p.type('ok'); await wait(900); await green(); await p.until(`!location.pathname.endsWith('ask-${last}') && document.querySelector('${box}')`); const next = await at(); await focus(box); await p.type(' and more'); const typed = await value(box); await p.click('#live [data-t="undo"]'); await p.until(`document.querySelector('#live').innerText.includes('Undone')`); await p.until(`document.querySelector('${box}')?.value === ${JSON.stringify(typed)}`); await wait(300); assert.equal(await at(), next); assert.equal(await value(box), typed);
    await wait(900);
    // the comment on an email, and a box that nobody keeps: the first Esc stays and says it
    await p.run(`history.pushState(null, '', '/today/start/email-7'); dispatchEvent(new PopStateEvent('popstate'))`); await here('email-7'); await p.until(`document.querySelector('.br [data-ask="open"]')`); await wait(900); await p.run(`document.querySelector('.br [data-ask="open"]').click()`); await p.until(`document.activeElement?.id === 'askc-t'`); await p.type('Kinder, please'); await p.click('[data-a="br-leave"]'); await p.until(`!location.pathname.endsWith('email-7')`); await p.run('history.back()'); await here('email-7'); await p.until(`document.querySelector('#askc-t')?.value === 'Kinder, please'`);
    await p.run(`history.pushState(null, '', '/manager/plan/goal'); dispatchEvent(new PopStateEvent('popstate'))`); await p.until(`document.querySelector('.pane #n')`); await p.run(`document.querySelector('.pane #n').value = '77'; document.querySelector('.pane h2').focus()`); await p.key('Escape'); await p.until(`document.querySelector('#live').innerText.includes('not saved')`); assert.equal(await value('.pane #n'), '77'); await p.key('Escape'); await p.until(`location.pathname === '/manager/plan'`);
  });
  await t.test('a day that was chosen is warned about like words, and nothing is said to be there when the job is gone', async () => {
    await open('email-7'); await p.run(`document.querySelector('.br .work').insertAdjacentHTML('beforeend', '<form><input type="date" id="zz"></form>')`); await p.run(`{ const d = document.querySelector('#zz'); d.value = '2027-02-20'; d.dispatchEvent(new Event('change', { bubbles: true })); document.querySelector('.br h2').focus(); }`); await p.key('ArrowRight'); await p.until(`document.querySelector('#live').innerText.includes('not saved')`); assert.equal(await at(), 'email-7');
    await open('reply-4'); await focus('#ml-answer'); await p.type('My long answer'); await app.req('/api/mailer/replies/4/label', { as, method: 'POST', body: { label: 'done' }, headers: { 'content-type': 'application/json' } }); await focus('.br h2'); await p.key('ArrowRight'); await p.until(`document.querySelector('#live').innerText.includes('dealt with meanwhile')`);
  });
  await t.test('a question leads to its draft by the id of the draft, and the list is made once for each step', async () => {
    const list = await (await app.req('/api/base/today', { as })).json(), asks = list.jobs.filter(j => j.question?.draft); assert.ok(asks.length); for (const j of asks) { await open(j.id); const to = list.jobs.find(x => x.draft === j.question.draft), href = await p.run(`[...document.querySelectorAll('.ask-form a.btn')].find(x => /Open it in/.test(x.innerText))?.getAttribute('href') ?? null`), inList = (await (await app.req('/api/base/briefing', { as })).json()).items.some(x => x.job?.id === to?.id); assert.equal(href, inList ? `/today/start/${to.id}` : null); }
    await open('email-7'); await p.run('window.asked = []'); await p.click('[data-a="br-leave"]'); await p.until(`!location.pathname.endsWith('email-7') && document.querySelector('.br .work h2')`); await wait(400); assert.deepEqual(await p.run(`asked.filter(u => /base\\/(today|briefing)$/.test(u))`), ['/api/base/briefing']); assert.match(await p.run(`document.querySelector('.it.on em').innerText`), /^\d+$/);
  });
  await t.test('two tabs each keep what is open in them, and only what was done here counts', async () => {
    const quiet = `document.querySelector('.br .hd .s').innerText`; await open('email-7'); const before = await p.run(quiet); two = await openPage(app.base + '/today/start/email-1', { cookie: as }); await here('email-1', two); await app.req('/api/mailer/emails/m1/skip', { as, method: 'POST', body: { reason: 'bad draft' }, headers: { 'content-type': 'application/json' } }); await two.run(`document.querySelector('.br h2').focus()`); await two.key('ArrowRight'); await two.until(`!location.pathname.endsWith('email-1')`); assert.doesNotMatch(await two.run(quiet), /done/);
    await focus('.br h2'); await p.key('ArrowRight'); await p.until(`!location.pathname.endsWith('email-7')`); assert.equal((await p.run(quiet)).match(/\d+ done/)?.[0], before.match(/\d+ done/)?.[0]); assert.deepEqual(p.errors.filter(x => !/sandboxed/.test(x)), []);
  });
});
