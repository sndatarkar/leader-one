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
import { prospectorWork } from './practice/prospector.mjs';
import { quoterWork } from './practice/quoter.mjs';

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

test('no press and no click goes further than what a person has seen', { skip: !exe && 'no Chrome or Edge on this PC' }, async t => {
  const app = await startApp({ seed: fill, env: { PRACTICE: '1' } }); let p, two; t.after(async () => { await p?.stop(); await two?.stop(); await app.stop(); }); const as = await app.owner();
  app.open(db => { for (const f of [mailerMail, makerAsked, callerWork, prospectorWork, mailerWork, makerWork, quoterWork, listenerWork, managerWork]) f(db); db.exec('UPDATE replies SET label=NULL WHERE label IS NULL'); });
  const q = (sql, ...a) => app.open(db => db.prepare(sql).all(...a).map(x => ({ ...x }))), status = (id) => q('SELECT status s FROM messages WHERE id=?', id)[0].s;
  p = await openPage(app.base + '/today', { cookie: as, first: SLOW }); await p.until(`document.querySelector('.band .btn')`);
  const here = (id, pg = p) => pg.until(`location.pathname === '/today/start/${id}' && !!document.querySelector('.br .work h2')`, id), open = async (id, pg = p) => { await pg.go(`${app.base}/today/start/${id}`); await here(id, pg); await wait(950); }, green = () => p.key('Enter', 2), focus = (css) => p.run(`document.querySelector(${JSON.stringify(css)}).focus()`), said = () => p.run(`document.querySelector('.br-say').innerText`), label = () => p.run(`[...document.querySelectorAll('.br .work .btn.go')].filter(b => b.checkVisibility()).map(b => b.innerText).join()`), at = () => p.run('location.pathname.split("/").pop()'), value = (css) => p.run(`document.querySelector(${JSON.stringify(css)})?.value ?? null`);

  await t.test('Ctrl Enter in "What should be different?" sends the comment, and approves nothing', async () => {
    await open('email-4'); await p.run(`document.querySelector('[data-ask="open"]').click()`); await p.until(`document.activeElement.id === 'askc-t'`); await p.type('Shorter, and do not send this yet'); await wait(900); await green(); await p.until(`document.querySelector('#live').innerText.includes('Sent back')`); assert.equal(status(4), 'draft'); assert.equal(q(`SELECT text t FROM agent_comments WHERE ref='m4'`)[0].t, 'Shorter, and do not send this yet');
    // taken back with Undo: the words stand in the box again
    await p.click('#live [data-t="undo"]'); await p.until(`document.querySelector('#askc-t')?.value.startsWith('Shorter')`);
  });
  await t.test('in a box without a button of its own it says how to go on, and in the letter itself it approves', async () => {
    await open('email-4'); await focus('#ml-to'); await green(); assert.match(await said(), /nothing in this box.*"Approve" with Tab/); assert.equal(status(4), 'draft');
    await open('reply-3'); await focus('#ml-answer'); await p.type('Here they are'); await wait(900); await green(); assert.match(await said(), /"Send answer" with Tab/); assert.equal(q(`SELECT COUNT(*) n FROM messages WHERE kind='reply' AND status='approved'`)[0].n, 0);
    await open('email-4'); await focus('#ml-body'); await wait(850); await green(); await wait(200); if (await p.run(`!!document.querySelector('#ml-ack')`)) { await p.click('#ml-ack'); await wait(900); await focus('#ml-body'); await green(); } await p.until(`!location.pathname.endsWith('email-4')`); assert.equal(status(4), 'approved');
  });
  await t.test('the time begins when the next email can be seen, for the keys and for the mouse', async () => {
    await open('email-5'); await p.run('window.slow = 1200'); await green(); await p.until(`location.pathname.endsWith('email-6')`); assert.equal(status(5), 'approved'); await p.until(`document.querySelector('.br [data-a=approve]')`); await green(); await wait(300); assert.equal(await at(), 'email-6'); assert.equal(status(6), 'draft'); await p.click('.br [data-a=approve]'); await wait(600); assert.equal(status(6), 'draft'); assert.match(await said(), /^$|just come up/);
    await wait(900); await p.click('.br [data-a=approve]'); await p.until(`!location.pathname.endsWith('email-6')`); assert.equal(status(6), 'approved'); await p.until(`document.querySelector('.br [data-a=approve]')`); await p.click('.br [data-a=approve]'); assert.match(await said(), /just come up/); await wait(400); assert.equal(status(7), 'draft'); await p.run('window.slow = 0');
  });
  await t.test('two presses never go through two steps, and what happened outside is only pressed by hand', async () => {
    const steps = () => q('SELECT COUNT(*) n FROM next_actions')[0].n; await open('reply-3'); await p.run(`document.querySelector('#ml-answer').value = ''; document.querySelector('#ml-answer').dispatchEvent(new Event('input', { bubbles: true }))`); await focus('.br h2'); await wait(900); const n = steps(); for (let i = 0; i < 6; i++) { await green(); await wait(120); } await wait(400); assert.equal(steps(), n, 'six quick presses add no call'); assert.equal(await at(), 'reply-3');
    await open('q-2'); await focus('.br h2'); const first = await label(); await green(); await wait(300); await green(); await wait(900); await green(); await wait(500); assert.notEqual(first, ''); assert.equal(q('SELECT COUNT(*) n FROM listener_replies WHERE posted_at IS NOT NULL AND question_id=2')[0].n, 0, `${first}, then ${await label()}`);
    const jobs = (await (await app.req('/api/base/today', { as })).json()).jobs.filter(j => j.type === 'quote_answer' && ['late', 'today'].includes(j.group)), yes = []; for (const j of jobs) { await open(j.id); if (/^They said yes/.test(await label())) { yes.push(j.id); await focus('.br h2'); await green(); assert.match(await said(), /outside the app/); assert.equal(await at(), j.id); } } assert.ok(yes.length, 'one that asks what they said');
  });
  await t.test('two green buttons: nothing is pressed, and it is said', async () => {
    await open('email-7'); await p.run(`document.querySelector('.br .work').insertAdjacentHTML('beforeend', '<button type="button" class="btn go">Save</button>')`); await focus('.br h2'); await wait(900); await green(); assert.match(await said(), /2 green buttons/); assert.equal(status(7), 'draft');
  });
  await t.test('typed words stay after Leave, Back, Undo and Esc, here and in the Manager, and Esc says so', async () => {
    const ids = q('SELECT id FROM agent_questions ORDER BY id').map(x => x.id), [a] = ids, last = ids.at(-1), box = '#ask-answer', back = async (id) => { await p.run('history.back()'); await here(id); await p.until(`document.querySelector('${box}')`); };
    await open(`ask-${a}`); await focus(box); await p.type('A long answer'); await p.click('[data-a="br-leave"]'); await p.until(`!location.pathname.endsWith('ask-${a}')`); await back(`ask-${a}`); await p.until(`document.querySelector('${box}')?.value === 'A long answer'`);
    await focus('.br .ask-form .btn.go'); await p.key('Escape'); await p.until(`location.pathname === '/today'`); assert.match(await p.run(`document.querySelector('#live').innerText`), /still there when you come back/); await p.run(`history.pushState(null, '', '/manager/room/question-${a}'); dispatchEvent(new PopStateEvent('popstate'))`); await p.until(`document.querySelector('.pane ${box}')?.value === 'A long answer'`, 'the same words in the Manager');
    await p.run(`history.pushState(null, '', '/today/start/ask-${last}'); dispatchEvent(new PopStateEvent('popstate'))`); await here(`ask-${last}`); await focus(box); await p.type('ok'); await wait(900); await green(); await p.until(`!location.pathname.endsWith('ask-${last}') && document.querySelector('${box}')`); const next = await at(); await focus(box); await p.type(' and more'); const typed = await value(box); await p.click('#live [data-t="undo"]'); await p.until(`document.querySelector('#live').innerText.includes('Undone')`); await p.until(`document.querySelector('${box}')?.value === ${JSON.stringify(typed)}`); await wait(300); assert.equal(await at(), next); assert.equal(await value(box), typed);
    // the comment on an email, and a box that nobody keeps: the first Esc stays and says it
    await p.run(`history.pushState(null, '', '/today/start/email-7'); dispatchEvent(new PopStateEvent('popstate'))`); await here('email-7'); await p.until(`document.querySelector('[data-ask="open"]')`); await p.run(`document.querySelector('[data-ask="open"]').click()`); await p.type('Kinder, please'); await p.click('[data-a="br-leave"]'); await p.until(`!location.pathname.endsWith('email-7')`); await p.run('history.back()'); await here('email-7'); await p.until(`document.querySelector('#askc-t')?.value === 'Kinder, please'`);
    await p.run(`history.pushState(null, '', '/manager/plan/goal'); dispatchEvent(new PopStateEvent('popstate'))`); await p.until(`document.querySelector('.pane #n')`); await p.run(`document.querySelector('.pane #n').value = '77'; document.querySelector('.pane h2').focus()`); await p.key('Escape'); await p.until(`document.querySelector('#live').innerText.includes('not saved')`); assert.equal(await value('.pane #n'), '77'); await p.key('Escape'); await p.until(`location.pathname === '/manager/plan'`);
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
