// A thing on a page of a tool, such as an email in Sent, opens beside the list with its own address. In a real browser
import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helpers/server.mjs';
import { exe, openPage } from './helpers/page.mjs';

test('a thing on a page of a tool has its own address, and the page beside it stays as it is', { skip: exe ? false : 'no Chrome or Edge on this PC' }, async (t) => {
  const app = await startApp(), as = await app.owner(); t.after(() => app.stop());
  app.open((db) => {
    const lead = db.prepare('INSERT INTO gmaps_leads (key,name,category,locality,phone,email,outreach_status,tw_score,first_seen,last_seen) VALUES (?,?,?,?,?,?,?,?,1,1)');
    const mail = db.prepare(`INSERT INTO messages (lead_key,kind,to_email,subject,body,status,approved_by,approved_at,sent_at) VALUES (?,'first',?,'A page for you','Hello, I saw your page.','sent',1,?,?)`);
    for (let i = 10; i < 50; i++) { lead.run(`maps/Sample Shop ${i}`, `Sample Shop ${i}`, 'Shop', 'Demo Peth', `90000 100${i}`, `shop${i}@example.com`, 'contacted', i); mail.run(`maps/Sample Shop ${i}`, `shop${i}@example.com`, Date.now() - i * 60_000, Date.now() - i * 60_000); }
    for (let i = 1; i < 6; i++) lead.run(`maps/Sample New ${i}`, `Sample New ${i}`, 'Shop', 'Demo Peth', `90000 2000${i}`, `hello@demo${i}.example`, 'new', 60 + i);
    const site = db.prepare(`INSERT INTO prospects (website,url,imported_by,imported_at) VALUES (?,?,1,1)`); for (const n of ['one', 'two', 'three']) site.run(`sample-${n}.example`, `https://sample-${n}.example/`);
    db.prepare(`INSERT OR IGNORE INTO tool_access (tool,user_id) VALUES ('prospector',1)`).run();
  });
  const p = await openPage(app.base + '/mailer/sent', { cookie: as, first: `const real = window.setInterval, send = window.fetch; window.setInterval = (fn, ms) => { if (ms === 60000) window.minute = fn; return real(fn, ms); };
    window.fetch = async (url, o) => { const w = window.wire; if (w && String(url).includes(w.at)) { if (w.off) { window.wire = null; throw new Error('off'); } await new Promise(r => setTimeout(r, w.slow)); if (w.no) return Response.json({ error: 'Not now' }); } return send(url, o); };` }); t.after(() => p.stop());
  const name = () => p.run('document.querySelector(".pane h2")?.textContent'), path = () => p.run('location.pathname');
  const near = () => p.run('["#pane-back", "#pane-next"].map(x => document.querySelector(x).getAttribute("href"))'), rows = () => p.run('[...document.querySelectorAll(".view a.row")].map(x => x.getAttribute("href"))');
  const heading = () => p.until('document.querySelector(".pane h2") && document.activeElement === document.querySelector(".pane h2")');
  let all;

  await t.test('a click opens it at 540 with the cursor on its one heading, and the list keeps its place', async () => {
    await p.until('document.querySelectorAll(".view a.row").length === 40'); all = await rows(); await p.run('document.querySelector(".page").scrollTop = 900; document.querySelector(".page").mine = 1');
    const top = await p.run('document.querySelector(".page").scrollTop'); assert.ok(top > 400);
    await p.click(`.view [href="${all[20]}"]`); await heading();
    assert.match(all[20], /^\/mailer\/sent\/m\d+$/); assert.equal(await path(), all[20]); assert.deepEqual(await near(), [all[19], all[21]]);
    assert.deepEqual(await p.run('[document.querySelector(".page").scrollTop, document.querySelector(".page").mine, document.querySelector(".pane").offsetWidth, document.querySelectorAll("h2").length]'), [top, 1, 540, 1]);
    assert.deepEqual(await p.run('[document.querySelector("#menu .su[aria-current]").textContent, document.querySelector(".subs [aria-current]")?.textContent, document.title.split(" | ")[0], document.querySelector(".view .row[aria-current]").getAttribute("href")]'), ['Sent', 'Sent', 'Sent, Mailer', all[20]]);
  });

  await t.test('Next, the browser\'s Back, and a reload', async () => {
    await p.click('#pane-next'); await p.until(`location.pathname === "${all[21]}"`); await heading(); assert.equal(await p.run('document.querySelector(".page").mine'), 1, 'the list is not drawn again');
    assert.equal(await p.run('document.querySelectorAll(".view .row[aria-current]").length'), 1);
    await p.run('history.back()'); await p.until(`location.pathname === "${all[20]}"`); await heading();
    await p.go(app.base + all[5]); await p.until('document.querySelectorAll(".view a.row").length === 40'); await heading(); assert.deepEqual(await near(), [all[4], all[6]]);
  });

  await t.test('typing in the search leaves it open, and Previous and Next follow the new list', async () => {
    const was = await name(); await p.click('#ml-q'); await p.type('shop 2'); await p.until('document.querySelectorAll(".view a.row").length === 10');
    assert.deepEqual([await name(), await p.run('document.activeElement.id'), await p.run('document.querySelector("#ml-q").value'), await near()], [was, 'ml-q', 'shop 2', [null, null]]);
    await p.click('.view a.row'); await heading(); const now = await rows(); assert.deepEqual(await near(), [null, now[1]]);
  });

  await t.test('Esc closes it, the cursor is on its row, and the search is still there', async () => {
    const at = await path(); await p.key('Escape'); await p.until('location.pathname === "/mailer/sent" && !document.querySelector(".pane")'); await p.until(`document.activeElement.getAttribute("href") === "${at}"`);
    assert.equal(await p.run('document.querySelector("#ml-q").value'), 'shop 2');
  });

  await t.test('one that is gone says so, and the page stands', async () => {
    await p.go(app.base + '/mailer/sent/m99999'); await heading(); await p.until('document.querySelectorAll(".view a.row").length > 5'); assert.match(await p.run('document.querySelector(".pane .work").textContent'), /find that email/i);
    await p.click('#pane-shut'); await p.until('location.pathname === "/mailer/sent" && !document.querySelector(".pane")');
  });

  await t.test('a find: a short code, Not a fit closes it, Undo brings it back, and a refusal leaves it open', async () => {
    await p.go(app.base + '/leader/all'); await p.until('document.querySelectorAll(".view a.row").length === 45'); const list = await rows(); for (const at of list) assert.match(at, /^\/leader\/all\/[0-9a-z]{1,11}$/);
    await p.click('.view a.row'); await heading(); assert.deepEqual([await name(), await path()], ['Sample New 5', list[0]]);
    await p.click('.pane [data-a="no"]'); await p.until('location.pathname === "/leader/all" && !document.querySelector(".pane") && document.querySelectorAll(".view a.row").length === 44');
    await p.run('[...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Undo").click()'); await p.until('document.querySelectorAll(".view a.row").length === 45'); assert.equal(await path(), '/leader/all');
    await p.go(app.base + list[8]); await heading(); const worked = await name(); await p.click('.pane [data-a="no"]'); await p.until('/worked on this one/.test(document.body.textContent)'); assert.deepEqual([await name(), await path()], [worked, list[8]]);
  });

  await t.test('a business with no email yet: a click makes the email and opens it', async () => {
    await p.go(app.base + '/mailer/write'); await p.until('document.querySelectorAll(".view .row").length === 5'); assert.deepEqual(await rows(), [], 'no address: its key holds its name');
    await p.click('.view .row'); await p.until('/^.mailer.write.m\\d+$/.test(location.pathname)'); await heading();
    await p.key('Escape'); await p.until('location.pathname === "/mailer/write" && !document.querySelector(".pane")');
  });

  await t.test('after Maybe the next website opens', async () => {
    await p.go(app.base + '/prospector/all'); await p.until('document.querySelectorAll(".view a.row").length === 3'); const [one, two] = await rows();
    await p.click('.view a.row'); await heading(); assert.equal(await path(), one); await p.click('.pane [data-a="decide"][data-v="maybe"]'); await p.until(`location.pathname === "${two}"`); await heading();
  });

  await t.test('the look each minute leaves the details where they were scrolled to', async () => {
    await p.size(1366, 500); await p.go(app.base + all[0]); await heading(); await p.until('document.querySelector(".pane .work").scrollHeight > document.querySelector(".pane .work").clientHeight + 80'); await p.run('document.querySelector(".pane .work").scrollTop = 60; document.activeElement.blur()');
    await p.run('minute()'); assert.equal(await p.run('document.querySelector(".pane .work").scrollTop'), 60); await p.size(1366, 768);
  });

  await t.test('one that did not load says so, and after Try again only the thing stands there', async () => {
    await p.go(app.base + '/mailer/sent'); await p.until('document.querySelectorAll(".view a.row").length === 40'); await p.run('window.wire = { at: "/emails/m", off: true }'); await p.click('.view a.row'); await heading(); assert.equal(await name(), 'This did not open');
    await p.click('.pane [data-a="again"]'); await p.until('/^Email for/.test(document.querySelector(".pane h2")?.textContent)'); assert.equal(await p.run('document.querySelectorAll(".pane h2").length'), 1);
  });

  await t.test('an answer that comes after the person went on takes nobody back', async () => {
    const wait = () => p.run('new Promise(r => setTimeout(r, 1900))'); // the answer takes longer than two clicks need on a slow PC
    await p.go(app.base + '/mailer/write'); await p.until('document.querySelector(".view .row")'); await p.run('new Promise(r => { const m = document.querySelector("#menu"), go = () => { clearTimeout(window.calm); window.calm = setTimeout(r, 600); }; new MutationObserver(go).observe(m, { childList: true, subtree: true }); go(); })'); /* the menu is complete */ await p.run('window.wire = { at: "mailer/write", slow: 1500 }'); await p.click('.view .row'); await p.click('#menu a[href="/customers"]'); await wait(); assert.equal(await path(), '/customers');
    await p.go(app.base + '/leader/all'); await p.until('document.querySelector(".view a.row")'); await p.click('.view a.row'); await heading(); await p.run('window.wire = { at: "/no", slow: 1500, no: true }');
    await p.click('.pane [data-a="no"]'); await p.click('#pane-shut'); await wait(); assert.deepEqual([await path(), await p.run('!!document.querySelector(".pane")')], ['/leader/all', false], 'refused after it was closed');
    await p.run('window.wire = null');
  });

  await t.test('after Save the cursor is on the heading, not nowhere', async () => {
    await p.go(app.base + '/leader/all'); await p.until('document.querySelector(".view a.row")'); await p.click('.view a.row'); await heading(); await p.run('document.querySelector("#ld-notes").focus()'); await p.type('Call after lunch');
    await p.click('.pane form .btn'); await p.until('document.querySelector("#live").textContent.length > 3'); await heading();
  });

  await t.test('on a phone it covers the list, and Close goes back to it', async () => {
    await p.size(375, 740); await p.go(app.base + '/mailer/sent'); await p.until('document.querySelectorAll(".view a.row").length === 40'); await p.click('.view a.row'); await heading();
    assert.deepEqual(await p.run('[document.querySelector(".pane").offsetWidth, document.documentElement.scrollWidth, document.querySelector(".view a.row").checkVisibility({ visibilityProperty: true })]'), [375, 375, false]);
    await p.click('#pane-shut'); await p.until('!document.querySelector(".pane")'); assert.equal(await path(), '/mailer/sent');
  });
  assert.deepEqual(p.errors, []);
});
