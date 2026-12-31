// The menu, the details, the keys and the cursor, in a real browser on the real app. Skipped where there is no Chrome or Edge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helpers/server.mjs';
import { exe, openPage } from './helpers/page.mjs';

test('the details of a call, by mouse, by keyboard and on a phone', { skip: exe ? false : 'no Chrome or Edge on this PC' }, async (t) => {
  const app = await startApp(), as = await app.owner(); t.after(() => app.stop());
  const hours = await (await app.req('/api/caller/settings', { as })).json(); // at every hour, so this passes at night and on a Sunday too
  assert.equal((await app.req('/api/caller/settings', { as, method: 'POST', body: { ...hours, days: [0, 1, 2, 3, 4, 5, 6], start: 0, end: 24 } })).status, 200);
  for (const [i, name] of ['Demo Bakery', 'Sample Gym', 'Example Salon', 'Demo Tailor'].entries()) {
    const c = await (await app.req('/api/base/customers', { as, method: 'POST', body: { name, phone: `90000 1000${i}` } })).json();
    const step = await (await app.req(`/api/base/customers/${c.id}/step`, { as, method: 'POST', body: { type: 'call', brandId: 1, why: 'Website enquiry' } })).json(); assert.ok(step.said, JSON.stringify([c, step]));
  }
  const open = async () => (await (await app.req('/api/base/today', { as })).json()).jobs.filter(j => j.tool === 'caller' && j.group === 'today').length;
  const p = await openPage(app.base + '/caller', { cookie: as }); t.after(() => p.stop());
  const cursor = () => p.run('document.activeElement.getAttribute("href") ?? document.activeElement.id ?? document.activeElement.tagName');
  // The details go at once, and the list is drawn again a moment later. A click in between lands on a row that is gone, so wait until the cursor is on the row
  const closed = () => p.until('!document.querySelector(".pane") && !!document.activeElement.closest(".list .row")', 'the details to close');
  const settled = () => p.run('new Promise(r => setTimeout(r, 900))'); // Caller waits 0.7 seconds before it takes a key. 6 is No answer, and saves at once

  await t.test('nothing is open when the page opens, and the band and the menu say the same number', async () => {
    await p.until('document.querySelectorAll(".list .row").length === 4');
    assert.equal(await p.run('document.querySelector(".pane")'), null);
    assert.equal(await p.run('document.querySelector("h1").textContent'), 'Caller: 4 calls to make');
    assert.equal(await p.run('document.querySelector("#menu .on em").textContent'), '4');
    assert.equal(await p.run('document.querySelectorAll("#menu .su").length'), 2);
  });

  await t.test('a click on a row opens it, with the cursor on its one heading', async () => {
    await p.click('.list .row'); await p.until('document.activeElement.tagName === "H2"');
    assert.match(await p.run('location.pathname'), /^\/caller\/step-\d+$/);
    assert.equal(await p.run('document.querySelectorAll(".pane h2").length'), 1);
    assert.equal(await p.run('document.activeElement === document.querySelector(".pane h2")'), true);
    assert.equal(await p.run('document.querySelector(".pane").offsetWidth'), 540);
    assert.equal(await p.run('document.querySelector("#pane-back").disabled'), true);
  });

  await t.test('the full page and a folded menu draw nothing again, so what was typed stays', async () => {
    await p.run('document.querySelector("#cl-note").focus()'); await p.type('Ask for the owner'); await p.run('document.querySelector("#cl-note").mine = 1');
    const note = () => p.run('[document.querySelector("#cl-note")?.mine, document.querySelector("#cl-note")?.value]');
    await p.click('#pane-full'); assert.ok(await p.run('document.querySelector(".pane").offsetWidth > 900')); assert.deepEqual(await note(), [1, 'Ask for the owner']);
    await p.click('#pane-full'); assert.equal(await p.run('document.querySelector(".pane").offsetWidth'), 540);
    await p.click('#fold'); assert.equal(await p.run('document.querySelector("#menu").offsetWidth'), 58); assert.deepEqual(await note(), [1, 'Ask for the owner']);
    assert.equal(await p.run('document.querySelector(".subs").checkVisibility()'), true); assert.equal(await cursor(), 'fold');
    await p.click('#fold'); assert.equal(await p.run('document.querySelector("#menu").offsetWidth'), 204); assert.deepEqual(await note(), [1, 'Ask for the owner']);
  });

  await t.test('Esc: not while typing, not under a question, and then it closes and the cursor is on the row', async () => {
    await p.run('document.querySelector("#cl-note").focus()'); await p.key('Escape'); assert.equal(await p.run('!!document.querySelector(".pane")'), true);
    await p.click('.pane [data-v="never"]'); await p.until('document.querySelector("#ask").open'); await p.key('Escape'); await p.until('!document.querySelector("#ask").open');
    assert.equal(await p.run('!!document.querySelector(".pane")'), true); assert.equal(await open(), 4);
    const row = await p.run('document.querySelector(".pane").dataset.job');
    await p.run('document.querySelector(".pane h2").focus()'); await p.key('Escape');
    assert.equal(await p.run('document.querySelector(".pane")'), null, 'gone at once');
    await p.until(`document.activeElement.getAttribute("href") === ${JSON.stringify(row)}`); assert.equal(await p.run('location.pathname'), '/caller');
  });

  await t.test('a number key does nothing for a call that was closed', async () => {
    await settled(); await p.key('6'); await settled(); assert.equal(await open(), 4);
    await p.click('.list .row'); await p.until('document.activeElement.tagName === "H2"'); await settled(); await p.run('history.back()'); await closed(); await p.key('6'); await settled(); assert.equal(await open(), 4);
    await p.click('.list .row'); await p.until('document.activeElement.tagName === "H2"'); await settled(); await p.click('#pane-shut'); await p.key('6'); await settled(); assert.equal(await open(), 4);
  });

  await t.test('after a result the next call opens by itself, and Back does not lead to the one that is done', async () => {
    await p.click('.list .row'); await p.until('document.activeElement.tagName === "H2"'); await settled();
    const first = await p.run('location.pathname'); await p.key('6');
    await p.until(`document.querySelector(".pane h2") && location.pathname !== ${JSON.stringify(first)} && location.pathname !== "/caller"`); await p.until('document.activeElement === document.querySelector(".pane h2")');
    assert.equal(await open(), 3); assert.equal(await p.run('document.querySelector("h1").textContent'), 'Caller: 3 calls to make'); assert.equal(await p.run('document.querySelector("#menu .on em").textContent'), '3');
    await p.run('history.back()'); await closed(); assert.equal(await p.run('location.pathname'), '/caller');
  });

  await t.test('Next brings the open row into view', async () => {
    await p.size(1366, 360); await p.click('.list .row'); await p.until('document.activeElement.tagName === "H2"');
    for (let i = 0; i < 2; i++) { const at = await p.run('location.pathname'); await p.click('#pane-next'); await p.until(`location.pathname !== ${JSON.stringify(at)} && document.activeElement === document.querySelector(".pane h2")`); }
    assert.ok(await p.run('(() => { const r = document.querySelector(".list .row[aria-current]").getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()'));
    await p.size(1366, 768); await p.click('#pane-shut'); await closed();
  });

  await t.test('the list fails while the details fill the page: the reason can be seen, and the call comes back as it was', async () => {
    await p.click('.list .row'); await p.until('document.activeElement.tagName === "H2"'); await p.click('#pane-full');
    await p.run('(() => { const real = window.fetch; window.fetch = (u, o) => (String(u).endsWith("/today") ? Promise.reject(new Error("off")) : real(u, o)); window.on = () => { window.fetch = real; }; })()');
    await p.run('document.querySelector("#brand").dispatchEvent(new Event("change", { bubbles: true }))'); await p.until('document.querySelector("h1").textContent.includes("did not load")');
    assert.equal(await p.run('document.querySelector("[data-a=again]").checkVisibility({ visibilityProperty: true })'), true);
    await p.run('window.on()'); await p.click('[data-a=again]'); await p.until('document.querySelector(".pane h2")'); assert.ok(await p.run('document.querySelector(".pane").offsetWidth > 900'));
    await p.click('#pane-shut'); await closed();
  });

  await t.test('in a half window the small message leaves the buttons of the details free', async () => {
    await p.size(960, 700); await p.click('.list .row'); await p.until('document.activeElement.tagName === "H2"');
    assert.equal(await p.run('getComputedStyle(document.querySelector("#live")).bottom'), '96px');
    await p.size(1366, 768); assert.equal(await p.run('getComputedStyle(document.querySelector("#live")).bottom'), '24px'); await p.click('#pane-shut'); await closed();
  });

  await t.test('on Today the cursor stays on the first row when the page draws itself again, also though the band has a button with the same address', async () => {
    await p.go(app.base + '/today'); await p.until('document.querySelector(".list .row") && document.querySelector(".band .btn") && document.activeElement.tagName === "H1"'); // the first drawing is done
    assert.equal(await p.run('document.querySelector(".list .row").getAttribute("href") === document.querySelector(".band .btn").getAttribute("href")'), true);
    for (const css of ['.list .row', '.band .btn']) {
      await p.run(`(() => { document.querySelector("main").old = 1; document.querySelector(${JSON.stringify(css)}).focus(); document.querySelector("#brand").dispatchEvent(new Event("change", { bubbles: true })); })()`);
      await p.until(`!document.querySelector("main").old && document.activeElement === document.querySelector(${JSON.stringify(css)})`, `the cursor on ${css}`); await settled(); assert.equal(await p.run(`document.activeElement === document.querySelector(${JSON.stringify(css)})`), true, css);
    }
  });

  await t.test('a phone: the bar, the menu, and back to the list after a result', async () => {
    await p.size(375, 740); await p.run('window.old = 1'); await p.go(app.base + '/caller'); await p.until('!window.old && document.querySelectorAll(".list .row").length >= 3 && document.querySelectorAll(".subs a").length === 2');
    assert.equal(await p.run('document.documentElement.scrollWidth'), 375); assert.equal(await p.run('document.querySelector("#menu").checkVisibility()'), false);
    assert.equal(await p.run('document.querySelector("#tools .cut").textContent'), 'Caller'); assert.equal(await p.run('document.querySelectorAll(".subs a").length'), 2);
    await p.click('#tools'); assert.equal(await p.run('document.querySelector("#menu").checkVisibility()'), true); assert.ok(await p.run('[...document.querySelectorAll("#menu .it")].every(x => x.offsetHeight >= 44)'));
    await p.key('Escape'); assert.equal(await p.run('document.querySelector("#menu").checkVisibility()'), false); assert.equal(await cursor(), 'tools');
    await p.click('.list .row'); await p.until('document.activeElement.tagName === "H2"'); await settled();
    assert.deepEqual(await p.run('[document.querySelector(".pane").offsetWidth, document.querySelector(".list .row").checkVisibility({ visibilityProperty: true }), document.querySelector("#bar").checkVisibility()]'), [375, false, true]);
    await p.click('#tools'); await p.key('6'); await settled(); assert.equal(await open(), 3, 'not while the menu covers the call'); await p.click('#tools');
    await p.key('6'); await p.until('!document.querySelector(".pane") && location.pathname === "/caller"'); assert.equal(await open(), 2);
  });
  assert.deepEqual(p.errors, []);
});

test('a customer opens beside the list, and typing in the list leaves them open', { skip: exe ? false : 'no Chrome or Edge on this PC' }, async (t) => {
  const app = await startApp(), as = await app.owner(); t.after(() => app.stop()); const ids = {};
  for (const [i, name] of ['Demo Bakery', 'Demo Tailor', 'Example Salon', 'Sample Gym', ...Array.from({ length: 30 }, (_, n) => `Sample Shop ${n + 10}`)].entries()) ids[name] = (await (await app.req('/api/base/customers', { as, method: 'POST', body: { name, area: 'Demo Peth', phone: `90000 10${100 + i}` } })).json()).id;
  const p = await openPage(app.base + '/customers', { cookie: as }); t.after(() => p.stop());
  const name = () => p.run('document.querySelector(".pane h2")?.textContent'), columns = () => p.run('getComputedStyle(document.querySelector(".cust .two")).gridTemplateColumns.split(" ").length');
  const near = () => p.run('["#pane-back", "#pane-next"].map(x => document.querySelector(x).getAttribute("href"))');
  const heading = () => p.until('document.querySelector(".pane h2") && document.activeElement === document.querySelector(".pane h2")');

  await t.test('a click opens them at 540, one column, and the list keeps its place', async () => {
    await p.until('document.querySelectorAll(".list .row").length === 34'); await p.run('document.querySelector(".page").scrollTop = 900');
    const top = await p.run('document.querySelector(".page").scrollTop'); assert.ok(top > 400);
    await p.click(`.list [href="/customers/${ids['Sample Shop 25']}"]`); await heading();
    assert.deepEqual([await name(), await columns(), await p.run('document.querySelector(".pane").offsetWidth'), await p.run('document.querySelector(".page").scrollTop')], ['Sample Shop 25', 1, 540, top]);
    assert.deepEqual(await near(), [`/customers/${ids['Sample Shop 24']}`, `/customers/${ids['Sample Shop 26']}`]);
    assert.equal(await p.run('document.title.startsWith("Sample Shop 25")'), true);
    await p.click('#pane-full'); assert.equal(await columns(), 2); await p.click('#pane-full'); assert.equal(await columns(), 1);
  });

  await t.test('typing in the list keeps them open, and Next follows the new list', async () => {
    await p.run('document.querySelector("#cq").focus()'); await p.type('demo t'); await p.until('document.querySelectorAll(".list .row").length === 34 || document.querySelectorAll(".list .row").length === 1');
    assert.deepEqual([await name(), await p.run('document.activeElement.id'), await p.run('document.querySelector("#cq").value')], ['Sample Shop 25', 'cq', 'demo t']);
    await p.key('Escape'); assert.equal(await name(), 'Sample Shop 25');
    await p.run('(() => { const q = document.querySelector("#cq"); q.value = "shop 2"; q.dispatchEvent(new Event("input", { bubbles: true })); })()');
    assert.equal(await p.run('document.querySelectorAll(".list .row").length'), 12); // 12, 20 to 29, and 32
  });

  await t.test('someone who is not in the list opens, without a one before or after', async () => {
    await p.go(`${app.base}/customers/${ids['Demo Bakery']}`); await heading(); await p.run('(() => { const q = document.querySelector("#cq"); q.value = "salon"; q.dispatchEvent(new Event("input", { bubbles: true })); })()');
    assert.deepEqual([await name(), await near()], ['Demo Bakery', [null, null]]);
    await p.click('.list .row'); await heading(); assert.equal(await name(), 'Example Salon');
    await p.key('Escape'); await p.until(`document.activeElement.getAttribute("href") === "/customers/${ids['Example Salon']}"`); assert.equal(await p.run('document.querySelector("#cq").value'), 'salon');
  });

  await t.test('letters typed while a customer is still loading are kept', async () => {
    await p.go(app.base + '/customers'); await p.until('document.querySelectorAll(".list .row").length === 34'); await p.run('document.querySelector("#cq").focus()'); await p.type('shop'); await p.until('document.querySelectorAll(".list .row").length === 30');
    await p.run('(() => { const real = window.fetch; window.fetch = async (u, o) => { if (/customers/.test(u)) await new Promise(r => setTimeout(r, 700)); return real(u, o); }; })()');
    await p.click('.list .row'); await p.until('location.pathname !== "/customers"'); await new Promise(r => setTimeout(r, 100)); assert.equal(await p.run('document.querySelector("#cq").value'), 'shop');
    await p.click('#cq'); await p.type(' 25'); await p.until('document.querySelector(".pane h2")');
    assert.deepEqual(await p.run('[document.querySelector("#cq").value, document.activeElement.id, document.querySelectorAll(".list .row").length]'), ['shop 25', 'cq', 1]);
    await p.type('9'); assert.equal(await p.run('document.querySelector("#cq").value'), 'shop 259', 'the cursor stands behind the last letter');
  });

  await t.test('someone who is gone says so, and the list still works', async () => {
    await p.go(app.base + '/customers/99999'); await heading();
    assert.match(await p.run('document.querySelector(".pane .work").textContent'), /find that customer/); assert.equal(await p.run('document.querySelectorAll(".list .row").length'), 34);
  });
  assert.deepEqual(p.errors, []);
});
