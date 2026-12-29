// Connecting X through the real server, against a stand-in for X: the way back from X, who may do it, and what the screens get.
import { test, before, after } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { startApp } from './helpers/server.mjs';
import { serveFakeX } from './helpers/fake-x.mjs';
import { initOutreach } from '../outreach/db.mjs';
import { addDraft } from '../tools/poster/posts.mjs';

let app, x, owner, eng;
before(async () => { x = await serveFakeX(); app = await startApp({ env: { X_API: x.base } }); owner = await app.owner(); eng = await app.engineer(owner); });
after(async () => { await app?.stop(); x?.stop(); });
const ask = async (as, method, p, body) => { const r = await app.req('/api/poster' + p, { as, method, body }); return [r.status, await r.json()]; };
const back = async (q) => { const r = await app.req(`/x-callback?${new URLSearchParams(q)}`); return [r.status, await r.text(), r.headers]; };

test('without keys, Settings gives the callback address and Connect says what to add', async () => {
  const [, s] = await ask(owner, 'GET', '/settings'); assert.deepEqual([s.x.keys, s.x.on, s.x.callback], [false, false, `http://127.0.0.1:${app.port}/x-callback`]);
  const [code, r] = await ask(owner, 'POST', '/x/connect', { voice: 'founder' }); assert.equal(code, 400); assert.match(r.error, /X_CLIENT_ID/);
});
test('the owner connects both accounts and switches posting on', async () => {
  fs.writeFileSync(path.join(app.dir, '.env'), 'X_CLIENT_ID=the-id\nX_CLIENT_SECRET=the-secret\n'); // no restart needed
  for (const [voice, who] of [['founder', 'sndatarkar'], ['brand', 'meeticulous']]) {
    x.who = who; const [, { url }] = await ask(owner, 'POST', '/x/connect', { voice }), state = new URL(url).searchParams.get('state');
    const [code, page, headers] = await back({ state, code: 'good-code' }); assert.equal(code, 200); assert.match(page, new RegExp(`@${who} is connected`)); assert.equal(headers.get('referrer-policy'), 'no-referrer'); assert.equal(headers.get('cache-control'), 'no-store');
    assert.equal((await back({ state, code: 'good-code' }))[0], 400, 'the same way back does not work twice');
  }
  assert.deepEqual(await ask(owner, 'POST', '/x', { on: true }), [200, { ok: true }]); const [, s] = await ask(owner, 'GET', '/settings'); assert.equal(s.x.on, true); assert.ok(s.x.accounts.founder.connected && s.x.accounts.brand.connected);
  assert.doesNotMatch(JSON.stringify(s), /the-secret|sealed|access-\d/); assert.doesNotMatch(app.output(), /the-secret|access-\d|refresh-\d/); assert.equal((await ask(owner, 'GET', '/calendar'))[1].x.on, true);
  assert.deepEqual(await ask(owner, 'POST', '/x/disconnect', { voice: 'brand' }), [200, { ok: true }]); assert.equal((await ask(owner, 'GET', '/settings'))[1].x.accounts.brand.connected, false);
});
test('a stranger on the way back gets nothing, and their words are not put on the page', async () => {
  const [code, page] = await back({ state: '<script>x</script>', error: '<script>y</script>' }); assert.equal(code, 400); assert.doesNotMatch(page, /<script>/);
  assert.equal((await app.req('/x-callback?state=a&code=b', { headers: { Origin: 'https://evil.example' } })).status, 403); assert.equal((await app.req('/x-callback', { method: 'POST' })).status, 401);
});
test('only the owner can hold a post back, and the screens show it', async () => {
  const id = app.open((db) => { const O = initOutreach(db); return addDraft(O, { voice: 'founder', lane: 'planned', kind: 'joke', text: 'already on X' }, { now: Date.now() }).id; });
  assert.equal((await ask(eng, 'POST', `/posts/${id}/hold`, { on: true }))[0], 403); const [code, r] = await ask(owner, 'POST', `/posts/${id}/hold`, { on: true }); assert.deepEqual([code, r.ok, r.said], [200, true, 'Socket will leave it']);
  assert.equal((await ask(owner, 'GET', '/calendar'))[1].attention.find(p => p.id === id).held, true);
});
