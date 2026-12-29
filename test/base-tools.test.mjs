// Tools that plug in: found, checked, run, switched off, and kept apart from each other.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { giveAccess } from '../base/access.mjs';
import { OLD_ACTIONS } from '../base/old-tools.mjs';
import { changeTools, findTools, makeTools, TOOLS_DIR } from '../base/tools.mjs';
import { makeWorld } from './helpers/outreach.mjs';
import { startApp } from './helpers/server.mjs';
import { checkRules } from './helpers/tool-rules.mjs';

const DIR = fileURLToPath(new URL('./fixtures/tools', import.meta.url)), ROOT = fileURLToPath(new URL('..', import.meta.url));
const BOSS = { id: 1, role: 'owner', active: true, name: 'Olive' }, ENG = { id: 2, role: 'gtm_engineer', active: true, name: 'Gita' };
async function world(found) {
  const w = makeWorld(), said = [], log = (...a) => said.push(a.map(String).join(' ')); w.db.exec(`INSERT INTO users (id,username,name,pass_hash,role) VALUES (1,'asha','Olive','x','owner'),(2,'gita','Gita','x','gtm_engineer')`);
  found ??= await findTools(DIR); changeTools(w.db, found, { log }); const tools = makeTools({ O: w.O, found, now: w.clock.now, taken: OLD_ACTIONS, log });
  const ask = async (user, method, p, body) => { const r = await tools.answer(user, method, new URL(p, 'http://localhost'), async () => typeof body === 'string' ? body : JSON.stringify(body ?? {})); return r && [r.code, r.data]; };
  return { ...w, tools, ask, said, found };
}
const part = (over) => ({ today: () => [], routes: [], jobs: [], claude: [], ...over });
const made = (over = {}, parts = {}) => ({ id: 'demo', name: 'Demo', why: null, tool: { id: 'demo', name: 'Demo', group: 'keep', job: 'Tries', access: 'team', needs: [], takes: [], changes: [], start: () => part(parts), ...over } });

test('a made-up tool works: its table, its routes and their answers', async () => {
  const w = await world(); assert.deepEqual(await w.ask(ENG, 'POST', '/api/adder/numbers', { amount: 5 }), [200, { ok: true, said: 'Added' }]);
  assert.deepEqual(await w.ask(ENG, 'GET', '/api/adder/numbers?a=1'), [200, { numbers: [{ id: 1, amount: 5 }], total: 5, by: 'Gita', query: { a: '1' } }]);
  assert.deepEqual(await w.ask(ENG, 'POST', '/api/adder/numbers', { amount: 'x' }), [400, { error: 'Enter a whole number.' }]);
  assert.deepEqual(await w.ask(ENG, 'POST', '/api/adder/numbers/1/remove'), [403, { error: 'Only the owner can do this.' }]); assert.deepEqual(await w.ask(BOSS, 'POST', '/api/adder/numbers/1/remove'), [200, { ok: true }]);
});
test('whatever is not listed is refused, and a damaged request too', async () => {
  const w = await world(); assert.equal(await w.ask(BOSS, 'GET', '/api/nothing'), null); assert.equal(await w.ask(BOSS, 'GET', '/api/me'), null); assert.equal(await w.ask(BOSS, 'GET', '/'), null);
  for (const [m, p] of [['GET', '/api/adder'], ['GET', '/api/adder/'], ['DELETE', '/api/adder/numbers'], ['GET', '/api/adder/numbers/'], ['POST', '/api/adder/numbers//remove'], ['POST', '/api/adder/numbers/%E0%A4%A/remove'], ['POST', '/api/adder/numbers/1/remove/2']]) assert.equal((await w.ask(BOSS, m, p))[0], 404, m + p);
  for (const b of ['{', '[1]', '"x"', 'null']) assert.equal((await w.ask(BOSS, 'POST', '/api/adder/numbers', b))[0], 400, b);
  for (const u of [null, { ...ENG, active: false }, { ...ENG, role: 'guest' }]) assert.equal((await w.ask(u, 'GET', '/api/adder/numbers'))[0], 403);
});
test('a crash gives a plain message, keeps the details in the log, and undoes what it began', async () => {
  const w = await world(), r = await w.ask(ENG, 'POST', '/api/adder/break'); assert.deepEqual(r, [500, { error: 'Adder had a problem. Try again.' }]); assert.match(w.said.join('\n'), /secret detail/);
  assert.equal((await w.ask(ENG, 'GET', '/api/adder/numbers'))[1].total, 0);
});
test('broken ones are named with the reason, and leave the others and the database alone', async () => {
  const w = await world(), list = Object.fromEntries(w.tools.list().map(t => [t.id, t.why])); assert.equal(list.adder, null); assert.equal(list.namer, null); assert.match(list.breaker, /damaged/); assert.match(list.crasher, /half a table/);
  assert.equal(w.db.prepare(`SELECT COUNT(*) n FROM sqlite_master WHERE name='crasher_half'`).get().n, 0);
  assert.deepEqual(await w.ask(BOSS, 'GET', '/api/crasher/x'), [503, { error: "Crasher couldn't start. Nothing was changed." }]); assert.equal((await w.ask(BOSS, 'GET', '/api/breaker/x'))[0], 503); assert.equal((await w.ask(ENG, 'GET', '/api/breaker/x'))[0], 403);
});
test('only the people the owner named open a named tool, by route and through Claude', async () => {
  const w = await world(); for (const u of [BOSS, ENG]) assert.equal((await w.ask(u, 'GET', '/api/namer/secret'))[0], 403);
  const listed = () => w.tools.claude.list().map(c => c.name); assert.deepEqual(listed(), ['numbers_to_read']); assert.equal(await w.tools.claude.call('secret_to_read'), null);
  giveAccess(w.db, 2, 'namer', true); assert.deepEqual(await w.ask(ENG, 'GET', '/api/namer/secret'), [200, { secret: 'sample' }]); assert.equal((await w.ask(BOSS, 'GET', '/api/namer/secret'))[0], 403); assert.deepEqual(listed(), ['numbers_to_read'], 'Claude works for the owner');
  giveAccess(w.db, 1, 'namer', true); assert.deepEqual(await w.tools.claude.call('secret_to_read'), { secret: 'sample' }); w.db.exec('UPDATE users SET active=0 WHERE id=1'); assert.equal(await w.tools.claude.call('secret_to_read'), null);
});
test('a tool that is switched off can not be reached by route, job or Claude. Its data stays, and it comes back', async () => {
  const w = await world(); await w.ask(BOSS, 'POST', '/api/adder/numbers', { amount: 7 }); assert.match(w.tools.switchTool(ENG, 'adder', false).error, /owner/); assert.match(w.tools.switchTool(BOSS, 'none', false).error, /find/);
  assert.deepEqual(w.tools.switchTool(BOSS, 'adder', false), { ok: true }); assert.deepEqual(await w.ask(BOSS, 'GET', '/api/adder/numbers'), [404, { error: 'Adder is switched off.' }]);
  await w.tools.runJobs(); assert.equal(w.db.prepare('SELECT COUNT(*) n FROM job_runs').get().n, 0); assert.deepEqual(w.tools.claude.list(), []); assert.equal(await w.tools.claude.call('numbers_to_read'), null); assert.equal(w.tools.list().find(t => t.id === 'adder').on, false);
  w.tools.switchTool(BOSS, 'adder', true); assert.equal((await w.ask(BOSS, 'GET', '/api/adder/numbers'))[1].total, 7);
});
test('one that is off when the app starts is not started, and its tables are made all the same', async () => {
  let starts = 0, changed = 0; const w = makeWorld(); w.O.setSetting('toolsOff', ['demo']); w.db.exec(`INSERT INTO users (id,username,name,pass_hash,role) VALUES (1,'asha','Olive','x','owner')`);
  const found = [made({ changes: [{ n: 1, name: 'x', up() { changed++; } }], start: () => { starts++; return part(); } })]; changeTools(w.db, found); const tools = makeTools({ O: w.O, found }); assert.deepEqual([changed, starts], [1, 0]);
  tools.switchTool(BOSS, 'demo', true); tools.switchTool(BOSS, 'demo', false); tools.switchTool(BOSS, 'demo', true); assert.equal(starts, 1);
});
test('the connection may be open before the app made the tables. A tool waits for them and is not given up', async () => {
  const w = makeWorld(); w.db.exec(`INSERT INTO users (id,username,name,pass_hash,role) VALUES (1,'asha','Olive','x','owner')`); const found = (await findTools(DIR)).filter(f => f.id === 'adder'), tools = makeTools({ O: w.O, found });
  assert.deepEqual(tools.claude.list(), []); assert.equal(tools.list()[0].why, null); changeTools(w.db, found); assert.equal(tools.claude.list().length, 1);
});
test('jobs run when they are due, one run of each at a time, and one that fails is written down and stops nothing', async () => {
  const w = await world(), total = async () => (await w.ask(BOSS, 'GET', '/api/adder/numbers'))[1].total, runs = () => w.db.prepare('SELECT job, last_at, ok, error FROM job_runs ORDER BY job').all().map(r => ({ ...r })), t0 = w.clock.t;
  await w.tools.runJobs(); await w.tools.runJobs(); assert.equal(await total(), 1); assert.deepEqual(runs(), [{ job: 'fall', last_at: t0, ok: 0, error: 'it fell' }, { job: 'tick', last_at: t0, ok: 1, error: null }]);
  w.clock.add(999); await w.tools.runJobs(); assert.equal(await total(), 1); w.clock.add(1); await w.tools.runJobs(); assert.equal(await total(), 2);
  w.clock.add(-86400_000); await w.tools.runJobs(); assert.equal(await total(), 3, 'after the clock was put back');
  let open, n = 0; const slow = await world([made({}, { jobs: [{ name: 'slow', every: 1000, run: () => { n++; return new Promise(r => { open = r; }); } }] })]);
  const first = slow.tools.runJobs(); slow.clock.add(5000); await slow.tools.runJobs(); assert.equal(n, 1); open(); await first; const second = slow.tools.runJobs(); assert.equal(n, 2); open(); await second;
});
test('a tool that is described wrongly is not used, and the reason says what to put right', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tools-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); let n = 0;
  const why = async (over, id = 'demo' + ++n) => { const d = path.join(dir, String(++n)); fs.mkdirSync(path.join(d, id), { recursive: true }); fs.writeFileSync(path.join(d, id, 'tool.mjs'), `export default { id: '${id}', name: 'Demo', group: 'keep', job: 'Tries', access: 'team', needs: [], takes: [], changes: [], start: () => ({ today: () => [], routes: [], jobs: [], claude: [] }), ${over} };`); return (await findTools(d))[0].why; };
  assert.equal(await why(''), null); assert.match(await why('', 'poster'), /in use/); assert.match(await why('', 'login'), /in use/);
  for (const [over, re] of [[`id: 'other'`, /name of its folder/], [`acces: 'team'`, /acces/], [`access: 'all'`, /access/], [`group: 'x'`, /group/], [`job: ''`, /name and a job/], [`needs: ['fax']`, /needs/], [`takes: 'call'`, /takes/], [`offer: 1`, /offer/], [`changes: [{ n: 2, name: 'a', up() {} }]`, /numbered/], [`start: 1`, /start/]]) assert.match(await why(over), re, over);
  assert.deepEqual(await findTools(path.join(dir, 'no such folder')), []);
});
test('parts that are not whole stop only that tool', async () => {
  const run = () => {}, route = { method: 'GET', path: '/a/:id', who: 'team', run }, action = { name: 'a_b', description: 'x', inputSchema: {}, run };
  for (const [parts, re] of [[{ routes: [{ ...route, who: undefined }] }, /who may use it/], [{ routes: [{ ...route, who: 'named' }] }, /who may use it/], [{ routes: [route, { ...route, path: '/a/:other' }] }, /the same/], [{ routes: [{ ...route, path: 'a' }] }, /path/], [{ jobs: [{ name: 'a', every: 10, run }] }, /job/],
    [{ claude: [action, action] }, /Claude/], [{ claude: [{ ...action, name: 'save_draft' }] }, /save_draft/], [{ today: null }, /today/], [{ rout: [] }, /rout/], [{ routes: undefined }, /routes/]]) assert.match((await world([made({}, parts)])).tools.list()[0].why ?? '', re);
  const twoSame = await world([made({}, { claude: [action] }), { ...made({ id: 'demo2' }, { claude: [action] }), id: 'demo2', name: 'Second' }]); assert.deepEqual(twoSame.tools.list().map(t => !!t.why), [false, true]);
  assert.match((await world([made({ start() { throw new Error('no start'); } })])).tools.list()[0].why, /no start/);
});

test('every tool in tools/ keeps the rules of ARCHITECTURE.md', async () => assert.deepEqual(await checkRules(TOOLS_DIR), []));
test('and the check notices when one does not', async (t) => {
  assert.deepEqual((await checkRules(DIR)).map(x => x.split(':')[0]).sort(), ['breaker', 'crasher']);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); fs.cpSync(path.join(DIR, 'adder'), path.join(dir, 'adder'), { recursive: true });
  const wrong = async (file, text) => { const f = path.join(dir, 'adder', file), was = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; fs.writeFileSync(f, (was ?? '') + text); try { return (await checkRules(dir)).join('\n'); } finally { was === null ? fs.rmSync(f) : fs.writeFileSync(f, was); } };
  assert.equal(await wrong('fine.mjs', `import 'node:path';\n// Date.now() and FROM messages in a comment\n`), '');
  for (const [file, text, re] of [['a.mjs', `import '../../outreach/db.mjs';`, /may not load/], ['a.mjs', `import x from "nodemailer";`, /may not load/], ['a.mjs', `await import('../other/db.mjs')`, /may not load/], ['a.mjs', 'const t = Date.now();', /clock/], ['a.mjs', 'const t = new Date();', /clock/],
    ['a.mjs', 'setInterval(() => {}, 1);', /under jobs/], ['a.mjs', "db.prepare('SELECT * FROM messages')", /messages/], ['a.mjs', "db.prepare('UPDATE users SET prospects=1')", /users/], ['a.mjs', 'console.log(1)', /connection/], ['rules.mjs', "\nimport 'node:fs';", /may not load/], ['rules.mjs', "\nfetch('x')", /plain functions/]]) assert.match(await wrong(file, text), re, text);
});

let app, owner, eng; before(async () => { app = await startApp({ env: { TOOLS_DIR: DIR } }); owner = await app.owner(); eng = await app.engineer(owner); }); after(() => app.stop());
const get = async (p, as, more) => { const r = await app.req(p, { as, ...more }); return [r.status, await r.json()]; };
test('in the real app: it answers, a broken one stops nothing, and nobody gets in without signing in', async () => {
  assert.match(app.output(), /Crasher couldn't start/); assert.equal((await get('/api/adder/numbers'))[0], 401);
  assert.equal((await get('/api/adder/numbers', eng, { method: 'POST', body: { amount: 40 } }))[0], 200); assert.equal((await get('/api/adder/numbers', owner))[1].numbers.some(n => n.amount === 40), true);
  assert.equal((await get('/api/namer/secret', eng))[0], 403); assert.equal((await get('/api/crasher/x', owner))[0], 503); assert.equal((await get('/api/rows', eng))[0], 403); assert.equal((await get('/api/gmaps/stats', eng))[0], 200);
  await app.until(() => app.open(db => db.prepare(`SELECT COUNT(*) n FROM job_runs WHERE tool='adder'`).get().n === 2), 'its jobs');
});
test('in the real connection: the 13 actions keep their names, new ones come after them, and off means gone', async (t) => {
  const c = spawn(process.execPath, ['claude-connector.mjs'], { cwd: ROOT, env: { ...process.env, DB_FILE: app.file, TOOLS_DIR: DIR, POSTER_OFFLINE: '1' } }), gone = new Promise(r => c.once('exit', r)); let out = ''; c.stdout.on('data', d => { out += d; }); c.stderr.resume(); t.after(async () => { c.kill(); await gone; });
  let id = 0; const ask = async (method, params) => { const me = ++id; c.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: me, method, params }) + '\n'); for (let i = 0; i < 400; i++) { const hit = out.split('\n').filter(Boolean).map(l => JSON.parse(l)).find(m => m.id === me); if (hit) return hit; await new Promise(r => setTimeout(r, 25)); } throw new Error('no answer'); };
  const names = async () => (await ask('tools/list')).result.tools.map(x => x.name); assert.deepEqual((await names()).sort(), [...OLD_ACTIONS, 'numbers_to_read'].sort()); assert.equal((await ask('initialize', {})).result.serverInfo.name, 'leader-one');
  const r = (await ask('tools/call', { name: 'numbers_to_read', arguments: {} })).result; assert.ok(!r.isError); assert.ok(JSON.parse(r.content[0].text).total >= 40); assert.equal((await ask('tools/call', { name: 'nothing', arguments: {} })).error.message, 'Unknown tool');
  app.open(db => db.prepare(`INSERT INTO settings VALUES ('toolsOff','["adder"]')`).run()); assert.deepEqual((await names()).sort(), [...OLD_ACTIONS].sort()); assert.equal((await ask('tools/call', { name: 'numbers_to_read', arguments: {} })).error.message, 'Unknown tool'); assert.equal((await get('/api/adder/numbers', owner))[0], 404);
});
