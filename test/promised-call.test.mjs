// "A promised call is due", in a real browser on the real app. The minute is run by hand. Skipped where there is no Chrome or Edge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helpers/server.mjs';
import { exe, openPage } from './helpers/page.mjs';

const FIRST = `window.minutes = []; window.shown = []; window.focused = true; window.seen = 'visible';
{ const real = window.setInterval; window.setInterval = (f, ms, ...a) => (ms === 60000 ? window.minutes.push(f) : real(f, ms, ...a)); }
document.hasFocus = () => window.focused; Object.defineProperty(document, 'visibilityState', { get: () => window.seen });
window.Notification = class { static permission = localStorage.getItem('perm') || 'default'; static answer = 'granted'; static async requestPermission() { return (Notification.permission = Notification.answer); } constructor(...a) { window.shown.push(a); window.last = this; } close() {} };`;

test('a promised call that is due', { skip: exe ? false : 'no Chrome or Edge on this PC' }, async (t) => {
  const app = await startApp({ env: { PRACTICE: '1' } }), as = await app.owner(); t.after(() => app.stop()); let n = 0; // practice: Call gives no link, so an invented number is never dialled
  const post = async (p, body = {}) => { const r = await (await app.req(p, { as, method: 'POST', body })).json(); assert.ok(!r.error, JSON.stringify(r)); return r; };
  const hours = await (await app.req('/api/caller/settings', { as })).json(); await post('/api/caller/settings', { ...hours, days: [0, 1, 2, 3, 4, 5, 6], start: 0, end: 24 });
  // a call that they asked for at a time, which is now
  const promise = async () => {
    const name = `Sample Promise ${++n}`, c = await post('/api/base/customers', { name, phone: `90000 3${String(n).padStart(4, '0')}` }); await post(`/api/base/customers/${c.id}/step`, { type: 'call', brandId: 1, why: 'Website enquiry' });
    const jobs = async () => (await (await app.req('/api/base/today', { as })).json()).jobs.filter(j => j.title === name), [j] = await jobs();
    await post(`/api/caller/jobs/${j.id.slice(5)}/result`, { result: 'back', dueAt: Date.now() - 1000, when: 'at' }); const [x] = await jobs(); assert.equal(x.promised, true); return x.id;
  };
  const p = await openPage(app.base + '/customers', { cookie: as, first: FIRST }); t.after(() => p.stop());
  const minute = () => p.run('Promise.all(window.minutes.map(f => f())).then(() => new Promise(r => setTimeout(r, 500)))') /* the page is drawn again too */, said = () => p.run('document.querySelector("#live .toast")?.firstChild.textContent ?? ""'), shown = () => p.run('window.shown.length');
  const quiet = () => p.run('document.querySelector("#live").innerHTML = ""'), ready = () => p.until('window.minutes.length >= 2 && document.querySelector("main h1")');
  await ready(); await quiet();

  await t.test('is said once, and Open opens it', async () => {
    const id = await promise(); await minute(); assert.equal(await said(), 'A promised call is due'); assert.equal(await shown(), 0, 'Windows says nothing before it is switched on');
    await quiet(); await minute(); assert.equal(await said(), '');
    await p.go(app.base + '/customers'); await p.until('window.minutes.length >= 2 && document.querySelector("main h1") && document.readyState === "complete"'); await minute(); assert.equal(await said(), '', 'also not after a reload');
    const next = await promise(); assert.notEqual(next, id); await minute(); await p.click('#live [data-t="open"]'); await p.until(`location.pathname === "/caller/${next}" && !!document.querySelector(".pane h2")`);
  });
  await t.test('waits while someone types, while Undo stands there, and during a call', async () => {
    await p.run('document.querySelector("#cl-note").focus()'); await promise(); await minute(); assert.equal(await said(), '');
    await p.run('document.activeElement.blur(); document.querySelector("#live").innerHTML = \'<span class="toast">Saved<button data-t="undo">Undo</button></span>\''); await minute(); assert.equal(await said(), 'Saved'); await quiet();
    await p.click('[data-a="dial"]'); await p.until('!!document.querySelector("[data-timer]")'); await quiet(); await minute(); assert.equal(await said(), '');
    await p.click('[data-a="stop"]'); await p.until('!document.querySelector("[data-a=stop]")'); await p.run('document.activeElement.blur()'); await minute(); assert.equal(await said(), 'A promised call is due'); await quiet();
  });
  await t.test('nothing is lost in a tab that nobody sees', async () => {
    await promise(); await p.run('window.seen = "hidden"; window.focused = false'); await minute(); assert.equal(await said(), ''); await p.run('window.seen = "visible"; window.focused = true'); await minute(); assert.equal(await said(), 'A promised call is due'); await quiet();
  });
  await t.test('what is already open is not said', async () => {
    const id = await promise(); await p.go(`${app.base}/caller/${id}`); await p.until('window.minutes.length >= 2 && document.querySelector(".pane h2") && document.querySelector("[data-a=windows]")'); await quiet(); await minute(); assert.equal(await said(), '');
  });
  await t.test('Windows says it without a name, when the page is not in front', async () => {
    await p.run('Notification.answer = "denied"'); await p.click('[data-a="windows"]'); await p.until('/does.?n.t allow messages/.test(document.querySelector("#live").textContent)'); assert.equal(await p.run('document.querySelector("[data-a=windows]").getAttribute("aria-pressed")'), 'false');
    await p.run('Notification.answer = "granted"'); await p.click('[data-a="windows"]'); await p.until('document.querySelector("[data-a=windows]").getAttribute("aria-pressed") === "true"'); await quiet();
    await p.run('document.activeElement.blur()'); await promise(); await minute(); assert.equal(await shown(), 0, 'the page is in front'); assert.equal(await said(), 'A promised call is due'); await quiet();
    const id = await promise(); await p.run('window.seen = "hidden"; window.focused = false'); await minute(); assert.deepEqual(await p.run('window.shown'), [['A promised call is due']]); await minute(); assert.equal(await shown(), 1);
    await p.run('window.seen = "visible"; window.focused = true; window.last.onclick()'); await p.until(`location.pathname === "/caller/${id}" && document.querySelector(".pane h2")?.textContent === "Call Sample Promise ${n}"`); await minute();
    await p.click('[data-a="windows"]'); await p.until('document.querySelector("[data-a=windows]").getAttribute("aria-pressed") === "false"');
  });
  await t.test('a tab that was behind others for long still says it', async () => {
    await promise(); await p.run('window.realNow = Date.now; window.seen = "hidden"; window.focused = false'); await minute(); await p.run('Date.now = () => realNow() + 16 * 60000; window.seen = "visible"; window.focused = true'); await minute(); assert.equal(await said(), 'A promised call is due'); await p.run('Date.now = realNow'); await quiet();
  });
  await t.test('another tab where they are on a call, or that is in front, goes first', async () => {
    await p.run('window.other = new BroadcastChannel("due"); window.busy = true; window.got = []; other.onmessage = e => { got.push(e.data); if (e.data === "?" && busy) other.postMessage("busy"); }');
    await promise(); await minute(); assert.equal(await said(), ''); await p.run('busy = false'); await minute(); assert.equal(await said(), 'A promised call is due'); await quiet();
    const answers = async () => { await p.run('got.length = 0; other.postMessage("?")'); await p.run('new Promise(r => setTimeout(r, 200))'); return p.run('got'); };
    assert.deepEqual(await answers(), ['busy'], 'in front'); await p.run('window.focused = false'); assert.deepEqual(await answers(), []);
    await p.click('[data-a="dial"]'); await p.until('!!document.querySelector("[data-a=stop]")'); assert.deepEqual(await answers(), ['busy'], 'on a call'); await p.click('[data-a="stop"]'); await p.until('!document.querySelector("[data-a=stop]")'); assert.deepEqual(await answers(), []); await p.run('window.focused = true'); await quiet();
  });
  await t.test('a click on the Windows message leaves an open window with what was typed', async () => {
    await p.run('Notification.permission = "granted"; localStorage.setItem("dueWindows", "1"); document.querySelector("#ask").innerHTML = "<input id=mine>"; document.querySelector("#ask").showModal(); document.querySelector("#mine").value = "Asha"'); const id = await promise(); await p.run('window.focused = false'); await minute();
    const at = await p.run('location.pathname'); await quiet(); await p.run('window.focused = true; window.last.onclick()'); assert.deepEqual(await p.run('[document.querySelector("#ask").open, document.querySelector("#mine")?.value, location.pathname]'), [true, 'Asha', at]);
    await p.run('document.querySelector("#ask").close(); document.activeElement.blur()'); await minute(); await p.until('!!document.querySelector("#live [data-t=open]")'); await p.click('#live [data-t="open"]'); await p.until(`location.pathname === "/caller/${id}" && document.querySelector(".pane h2")?.textContent === "Call Sample Promise ${n}"`); await minute();
  });
  await t.test('the switch is right also when the page was drawn again while the browser asked', async () => {
    await p.run('localStorage.setItem("dueWindows", "0"); Notification.requestPermission = () => new Promise(r => { window.allow = () => { Notification.permission = "granted"; r("granted"); }; })'); await minute(); await p.click('[data-a="windows"]'); await p.until('!!window.allow'); await p.run('document.activeElement.blur()'); await minute(); await p.run('window.allow()');
    await p.until('document.querySelector("[data-a=windows]")?.getAttribute("aria-pressed") === "true"');
  });
  await t.test('when the sign-in has ended, what someone types is not lost', async () => {
    await p.run('window.stays = 1; document.querySelector("#cl-note").focus()'); await p.type('Ask for Asha'); app.open(db => db.exec('DELETE FROM sessions')); await minute();
    assert.deepEqual(await p.run('[window.stays, document.querySelector("#cl-note")?.value]'), [1, 'Ask for Asha']);
  });
  assert.deepEqual(p.errors, []);
});
