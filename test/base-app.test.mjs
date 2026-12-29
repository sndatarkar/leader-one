// The new page in the real app: who gets which file, what may run in it, and where setting up leads.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { startApp } from './helpers/server.mjs';

const DIR = fileURLToPath(new URL('./fixtures/tools', import.meta.url));
let app, owner, eng;
before(async () => { app = await startApp({ env: { TOOLS_DIR: DIR } }); owner = await app.owner(); eng = await app.engineer(owner); });
after(() => app.stop());
test('in the real app: signed out nothing opens but the sign-in page and the page\'s own files', async () => {
  for (const p of ['/old', '/api/base/start', '/api/base/customers', '/tools/adder/rules.mjs']) assert.equal((await app.req(p)).status, 401, p);
  assert.equal((await app.req('/ui/parts.mjs')).status, 200); for (const p of ['/ui/index.html', '/ui/nothing.mjs', '/ui/..%2fdb.mjs', '/ui/../db.mjs']) assert.notEqual((await app.req(p)).status, 200, p);
  assert.match(await (await app.req('/')).text(), /Sign in/);
});
test('the new page runs only its own code, and /old is the page from before, for a team member too', async () => {
  for (const as of [owner, eng]) {
    const r = await app.req('/', { as }), page = await r.text(), csp = r.headers.get('content-security-policy'); assert.equal(r.status, 200); assert.match(page, /\/ui\/frame\.mjs/); assert.doesNotMatch(csp.match(/script-src[^;]*/)[0], /unsafe/);
    assert.equal((page.match(/<script>/g) ?? []).length, (csp.match(/sha256-/g) ?? []).length); assert.match(await (await app.req('/old', { as })).text(), /v-emails/);
  }
  assert.equal((await app.req('/tools/adder/rules.mjs', { as: eng })).status, 200); for (const p of ['/tools/adder/tool.mjs', '/tools/base/rules.mjs', '/tools/breaker/tool.mjs']) assert.notEqual((await app.req(p, { as: eng })).status, 200, p);
});
test('after the owner\'s login is made, setup opens', async () => { const x = await startApp(); try { const code = x.output().match(/set-up code: (\S+)/i)[1], r = await x.req('/api/setup', { method: 'POST', form: { code, name: 'Olive Owner', username: 'owner', password: 'owner password' } }); assert.equal(r.headers.get('location'), '/#setup'); } finally { await x.stop(); } });
test('the list of backups says how to put each one back, to the owner', async () => {
  assert.equal((await app.req('/api/backup', { as: eng })).status, 403); await app.req('/api/backup/now', { as: owner, method: 'POST' }); const { list } = await (await app.req('/api/backup', { as: owner })).json();
  assert.ok(list.length); for (const f of list) assert.match(f.command, f.upgrade ? /^npm run restore leads-.*-before-upgrade.*\.db$/ : /^npm run restore \d{4}-\d\d-\d\d$/);
});
