// "Running now" on Today: what works by itself, how far it is, and one button to stop it or carry on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runningHtml } from '../base/ui/today.mjs';
import { mailOffice } from './helpers/mail.mjs';
import { allTools, makeTools } from '../base/tools.mjs';
import { stateOf } from '../tools/leader/db.mjs';

const MIN = 60_000, DAY = 86_400_000, { found } = await allTools(), LEADER = found.filter(f => f.id === 'leader');
const asks = (w, tools) => async (user, method, p) => { const r = await tools.answer(user, method, new URL('http://localhost' + p), async () => '{}'); return { code: r.code, ...r.data }; };
function office({ up = true } = {}) {
  const w = mailOffice(), docker = { up }, open = [], google = { ready: async () => docker.up, runCell: () => new Promise((ok) => open.push(ok)) };
  const tools = makeTools({ O: w.O, found: [...LEADER, ...found.filter(f => f.id === 'mailer')], now: w.clock.now, outside: { mailer: w.box, google, web: { fetchText: async () => null, fetchStatus: async () => 0 } }, log: () => {} }), ask = asks(w, tools);
  const job = (d = {}) => { const j = { id: null, city: 'Demo City', params_json: '{"cap":5,"areas":["Sadar"],"queries":["Salons","Gyms"]}', status: 'stopped', total_cells: 2, done_cells: 1, started_at: 1, completed_at: w.clock.t - MIN, ...d };
    const id = Number(w.db.prepare(`INSERT INTO jobs (${Object.keys(j)}) VALUES (${Object.keys(j).map(() => '?')})`).run(...Object.values(j)).lastInsertRowid), put = w.db.prepare(`INSERT INTO searches (job_id,area,query,status) VALUES (?,'Sadar',?,?)`); put.run(id, 'Salons', 'ok'); put.run(id, 'Gyms', d.pending === 0 ? 'ok' : 'pending'); return id; };
  return { ...w, tools, ask, docker, job, rows: async (as = w.owner) => (await ask(as, 'GET', '/api/base/running')).rows, state: stateOf(tools.base) };
}
const only = (rows, tool) => rows.filter(r => r.tool === tool);

test('a search you stopped can carry on, and one that runs can be stopped, from the same card', async () => {
  const w = office(), id = w.job(); let [r] = only(await w.rows(), 'leader'); assert.deepEqual([r.name, r.line, r.button], ['Salons and 1 more in Sadar, Demo City', 'Stopped. 1 of 2 searches done', { label: 'Carry on', path: `/api/leader/searches/${id}/start` }]);
  assert.equal((await w.ask(w.gita, 'POST', r.button.path)).said, 'Search started'); [r] = only(await w.rows(), 'leader'); assert.deepEqual([r.line, r.button.label], ['1 of 2 searches done', 'Stop']);
  assert.match((await w.ask(w.gita, 'POST', r.button.path)).said, /Stopping/); [r] = only(await w.rows(), 'leader'); assert.deepEqual([r.line, r.button], ['Stopping after the current step', undefined]);
});

test('two searches in one city can be told apart', async () => {
  const w = office(); for (const areas of [['Sadar'], ['Dharampeth', 'Civil Lines', 'Sadar'], []]) w.job({ params_json: JSON.stringify({ areas, queries: ['Salons'] }) });
  assert.deepEqual(only(await w.rows(), 'leader').map(r => r.name).sort(), ['Salons in Demo City', 'Salons in Dharampeth and 2 more, Demo City', 'Salons in Sadar, Demo City']);
});

test('without Docker the search waits, and the card says what to open', async () => {
  const w = office({ up: false }), id = w.job(); await w.ask(w.gita, 'POST', `/api/leader/searches/${id}/start`);
  assert.deepEqual(only(await w.rows(), 'leader').map(r => [r.name, r.line, r.button?.label]), [['Salons and 1 more in Sadar, Demo City', 'Waits for Docker', 'Stop'], ['Docker', 'Not open. Open it, and the searches start by themselves', undefined]]);
});

test('nothing old: what is done, was stopped days ago, or has no steps left does not stand there', async () => {
  const w = office(); w.job({ status: 'done' }); w.job({ completed_at: w.clock.t - 3 * DAY }); const none = w.job(); w.db.prepare(`UPDATE searches SET status='ok' WHERE job_id=?`).run(none); assert.deepEqual(only(await w.rows(), 'leader'), []);
  const cut = w.job({ completed_at: null, started_at: w.clock.t - DAY }); assert.equal(only(await w.rows(), 'leader').length, 1, 'without an end, its start counts'); w.db.prepare('DELETE FROM jobs WHERE id=?').run(cut); w.job({ status: 'error' }); assert.match(only(await w.rows(), 'leader')[0].line, /^Failed\. 1 of 2/); for (let i = 0; i < 5; i++) w.job(); assert.equal(only(await w.rows(), 'leader').length, 3, 'the last three');
});

test('emails: how many left, and only the owner gets the button', async () => {
  const w = office(), mail = async (as) => only(await w.rows(as), 'mailer'); w.O.setSetting('inbox', { lastOkAt: w.clock.t - 3 * MIN });
  assert.deepEqual((await mail(w.owner)).map(r => [r.name, r.line, r.button?.label]), [['Emails', '0 of 20 sent today', 'Pause'], ['Replies', 'Checked 3 minutes ago', undefined]]); assert.ok((await mail(w.gita)).every(r => !r.button));
  await w.ask(w.owner, 'POST', (await mail(w.owner))[0].button.path); const [r] = await mail(w.owner); assert.deepEqual([r.line, r.button], ['Paused by hand.', { label: 'Resume', path: '/api/mailer/resume' }]);
  assert.match((await w.ask(w.owner, 'POST', r.button.path)).said, /goes on/); assert.equal((await mail(w.owner))[0].button.label, 'Pause');
  w.O.setSetting('inbox', { error: 'x' }); assert.match((await mail(w.owner))[1].line, /could not be read/i); w.O.setSetting('inbox', {}); assert.equal((await mail(w.owner))[1].line, 'Not checked yet');
  w.O.setSetting('sending', { live: false }); assert.deepEqual([(await mail(w.owner))[0].line, (await mail(w.owner))[0].button], ['Test mode: emails go to the owner only', undefined]);
  w.box.ready = false; assert.deepEqual((await mail(w.owner)).map(x => x.line), ['The mailbox is not connected']);
});

test('a tool that is off is left out, and one that fails says so', async () => {
  const w = office(); w.O.setSetting('toolsOff', ['mailer']); assert.deepEqual(await w.rows(), []);
  w.O.setSetting('toolsOff', []); w.db.exec('ALTER TABLE searches RENAME TO gone'); w.db.exec('DROP TABLE IF EXISTS jobs'); assert.deepEqual(only(await w.rows(), 'leader').map(r => [r.name, r.line]), [['Leader', "The app couldn't look"]]);
});

test('the Meeticulous mailbox stands apart, and only for who may open Prospector', async () => {
  const w = mailOffice(), tools = makeTools({ O: w.O, found: found.filter(f => f.id === 'prospector'), now: w.clock.now, outside: { mailer: w.box, prospectMailer: w.box }, log: () => {} }), ask = asks(w, tools);
  assert.deepEqual((await ask(w.gita, 'GET', '/api/base/running')).rows, []); assert.deepEqual((await ask(w.ravi, 'GET', '/api/base/running')).rows.map(r => r.name).slice(0, 1), ['Meeticulous emails']);
});

test('the card: words are text, a button says what it is for, and empty or broken is said', () => {
  const html = runningHtml({ rows: [{ tool: 'leader', name: '<img src=x>', line: '<b>1</b>', button: { label: 'Stop', path: '/api/leader/searches/1/stop' } }] });
  assert.match(html, /<h2>Running now<\/h2>/); assert.doesNotMatch(html, /<img|<b>1/); assert.match(html, /data-a="run" data-v="\/api\/leader\/searches\/1\/stop"/); assert.match(html, /aria-label="Stop: &lt;img src=x&gt;"/);
  assert.match(runningHtml({ rows: [] }), /Nothing is running/); assert.match(runningHtml({ error: 'x' }), /did not load/);
});
