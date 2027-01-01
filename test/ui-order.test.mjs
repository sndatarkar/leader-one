// A board with an order of its own (spec.order), in a real browser on the real app. Skipped where there is no Chrome or Edge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helpers/server.mjs';
import { exe, openPage } from './helpers/page.mjs';

test('the list, Previous and Next, and the job after an action follow the order of the board', { skip: exe ? false : 'no Chrome or Edge on this PC' }, async (t) => {
  const app = await startApp(), as = await app.owner(); t.after(() => app.stop());
  const p = await openPage(app.base + '/settings', { cookie: as }); t.after(() => p.stop());
  await p.until('!!document.querySelector("#app h1")');
  const draw = (sub, ordered) => p.run(`(async () => { const { board } = await import('/ui/today.mjs');
    window.jobs ??= [['a', 'today', 1], ['b', 'today', 3], ['c', 'late', 0], ['d', 'today', 5], ['e', 'today', 4]].map(([id, group, weight]) => ({ id: 'step-' + id, group, weight, title: 'Sample ' + id, tool: 'caller', reminder: true }));
    document.querySelector('#try')?.remove(); const el = document.createElement('main'); el.id = 'try'; document.body.append(el);
    const spec = { base: 'today', band: () => '', after: () => '', ${ordered ? 'order: (a, b) => b.weight - a.weight,' : ''} };
    const ctx = { tools: [], brands: [], brand: 0, api: async () => ({ jobs: window.jobs, now: Date.now() }), act: async () => { const id = document.querySelector('#try .pane').dataset.job.split('/').pop(); window.jobs = jobs.filter(j => j.id !== id); await board(el, id, ctx, spec); } };
    await board(el, ${JSON.stringify(sub)}, ctx, spec); })()`);
  const rows = () => p.run('[...document.querySelectorAll("#try .list a.row b")].map(x => x.textContent.slice(-1)).join("")');
  const open = () => p.run('document.querySelector("#try .pane")?.dataset.job.slice(-1)');
  const near = () => p.run('["back", "next"].map(x => document.querySelector("#try #pane-" + x).getAttribute("href")?.slice(-1) ?? "").join(",")');

  await draw('', false); assert.equal(await rows(), 'cabde', 'without an order: as they came');
  await draw('step-b', true); assert.equal(await rows(), 'cdeba', 'late still stands first, then the order of the board');
  assert.equal(await near(), 'e,a');
  await draw('step-e', true); assert.equal(await near(), 'd,b');
  await p.run('document.querySelector("#try [data-a=done]").click()');
  await p.until('document.querySelector("#try .pane")?.dataset.job.endsWith("step-b")', 'the job below it in that order');
  assert.equal(await open(), 'b'); assert.equal(await rows(), 'cdba');
  assert.deepEqual(p.errors, []);
});
