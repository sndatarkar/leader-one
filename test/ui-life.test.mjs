// What moves when something changes, and when it stays still. In a real browser, with movement on
import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helpers/server.mjs';
import { exe, openPage } from './helpers/page.mjs';

test('the effects show what changed, once, and never for the keyboard', { skip: exe ? false : 'no Chrome or Edge on this PC' }, async (t) => {
  const app = await startApp(), as = await app.owner(); t.after(() => app.stop());
  app.open((db) => {
    const lead = db.prepare('INSERT INTO gmaps_leads (key,name,category,locality,phone,email,outreach_status,tw_score,first_seen,last_seen) VALUES (?,?,?,?,?,?,?,?,1,1)');
    const mail = db.prepare(`INSERT INTO messages (lead_key,kind,to_email,subject,body,status) VALUES (?,'first',?,'A page for you','Hello, I saw your page and I have an idea for it.','draft')`);
    for (let i = 1; i < 7; i++) { lead.run(`maps/Sample Shop ${i}`, `Sample Shop ${i}`, 'Shop', 'Demo Peth', `90000 1000${i}`, `hello@demo${i}.example`, 'drafted', i); mail.run(`maps/Sample Shop ${i}`, `hello@demo${i}.example`); }
  });
  const p = await openPage(app.base + '/mailer', { cookie: as, moving: true }); t.after(() => p.stop());
  // every movement that starts is written down: what moved, from where, and for how long
  const watch = () => p.run(`(() => { if (window.moves) { moves.length = 0; return; } window.moves = []; const was = Element.prototype.animate; Element.prototype.animate = function (frames, how) {
    moves.push({ what: this.classList[0] ?? this.tagName, copy: this.parentElement === document.body, from: frames[0].transform ?? '', ms: how.duration, pill: how.pseudoElement ?? '' }); return was.call(this, frames, how); }; })()`);
  const moves = async () => JSON.parse(await p.run('JSON.stringify(moves)')), moved = async (what) => (await moves()).filter(m => m.what === what), rows = 'document.querySelectorAll(".list .row").length';
  const still = async () => { await p.run('new Promise(r => setTimeout(r, 350))'); };
  await p.until(rows + ' === 6'); await watch();

  await t.test('a click slides the details in from the right, and the next one only changes what stands in them', async () => {
    await p.click('.list .row'); await p.until('document.querySelector(".pane .work h2")');
    assert.deepEqual(await moved('pane'), [{ what: 'pane', copy: false, from: 'translateX(100%)', ms: 260, pill: '' }]); await still(); await watch();
    await p.click('#pane-next'); await p.until('moves.some(m => m.what === "work")', 'the next one to come in'); await still(); // the one before still stands there until then
    assert.deepEqual([(await moved('pane')).length, (await moved('work')).map(m => m.ms)], [0, [200]]);
  });

  await t.test('closing: the details are gone at once, and a still copy without names slides out', async () => {
    await watch(); await p.click('#pane-shut');
    assert.deepEqual(await p.run('[!!document.querySelector("#app .pane"), document.querySelector("body > .pane").inert, document.querySelector("body > .pane").getAttribute("aria-hidden"), document.querySelectorAll("body > .pane [id], body > .pane [name], body > .pane [for]").length]'), [false, true, 'true', 0]);
    assert.deepEqual(await moved('pane'), [{ what: 'pane', copy: true, from: 'none', ms: 260, pill: '' }]);
    await p.until('!document.querySelector("body > .pane")');
  });

  await t.test('the keyboard: there at once, and gone at once', async () => {
    await watch(); await p.run('document.querySelector(".list .row").focus()'); await p.key('Enter'); await p.until('document.querySelector(".pane .work h2")'); await still();
    await p.key('Escape'); await p.until('!document.querySelector(".pane")'); await still(); assert.deepEqual(await moves(), []);
  });

  await t.test('another page of the menu: the page comes up, the pill slides and the lines make room', async () => {
    await watch(); await p.click('#menu a[href="/caller"]'); await p.until('document.querySelector("main").dataset.page === "caller" && document.querySelector("h1")'); await still();
    assert.deepEqual(await moved('page'), [{ what: 'page', copy: false, from: 'translateY(6px)', ms: 140, pill: '' }]);
    const pill = (await moves()).filter(m => m.pill); assert.ok(pill.length); // once more when the counts are there: it goes on from where it was
    for (const m of pill) assert.deepEqual([m.pill, m.ms, m.from], ['::before', 200, pill[0].from]);
    await p.click('#menu a[href="/mailer"]'); await p.until(rows + ' === 6'); await still();
  });

  await t.test('yes: the app\'s words stand on the button with a tick, a second click does nothing, and the rows move up', async () => {
    await p.click('.list .row'); await p.until('document.querySelector(".pane .btn.go")'); await still(); await watch();
    await p.run(`window.seen = []; new MutationObserver(() => { const b = document.querySelector('.pane .btn.go .tick'); if (b) seen.push([b.closest('.btn').textContent.trim(), b.closest('.work').inert]); }).observe(document.querySelector('#app'), { childList: true, subtree: true }); 0`);
    const first = await p.run('location.pathname'); await p.click('.pane .btn.go'); await p.click('.pane .btn.go');
    await p.until(`location.pathname !== ${JSON.stringify(first)}`); await p.until('document.querySelector(".pane .work h2")'); await still();
    const seen = await p.run('seen'); assert.ok(seen.length >= 1); assert.equal(seen[0][1], true); assert.ok(seen[0][0].length > 3);
    assert.equal(app.open(db => db.prepare(`SELECT COUNT(*) n FROM messages WHERE status='approved'`).get().n), 1, 'only one was approved');
    assert.ok((await moved('row')).length >= 4); assert.ok((await moved('row')).every(m => m.ms === 200 && m.from.startsWith('translateY(')));
    assert.equal(await p.run('document.querySelector(".pane h2") === document.activeElement'), true);
  });

  await t.test('the small message comes up, with a line only where there is Undo', async () => {
    await p.run(`import('/ui/parts.mjs').then(m => { m.toast('Saved'); window.a = !!document.querySelector('.toast i'); m.toast('Saved', { undo() {} }); const i = document.querySelector('.toast i'); window.b = [getComputedStyle(i).animationDuration, getComputedStyle(document.querySelector('.toast')).animationDuration]; m.toast(''); })`);
    assert.deepEqual(await p.run('[a, b]'), [false, ['10s', '0.22s']]);
  });

  await t.test('an error draws no tick', async () => {
    const at = await p.run('location.pathname'); app.open(db => db.prepare(`UPDATE messages SET status='skipped' WHERE status='draft'`).run());
    await p.run('seen.length = 0'); await p.click('.pane .btn.go'); await p.until('document.querySelector("#live").textContent.length > 3'); await still();
    assert.deepEqual(await p.run('seen'), [], at);
  });

  await t.test('with "reduce motion" nothing moves', async () => {
    await p.still(true); await p.click('#menu a[href="/today"]'); await p.until('document.querySelector("main").dataset.page === "today" && document.querySelector("h1")'); await watch();
    await p.click('#menu a[href="/caller"]'); await p.until('document.querySelector("main").dataset.page === "caller" && document.querySelector("h1")'); await still(); assert.deepEqual(await moves(), []);
  });
  assert.deepEqual(p.errors, []);
});

test('a reply that comes in is said once, and it waits for typing and for Undo', { skip: exe ? false : 'no Chrome or Edge on this PC' }, async (t) => {
  const app = await startApp(), as = await app.owner(); t.after(() => app.stop());
  const comes = (i) => app.open((db) => {
    db.prepare('INSERT INTO gmaps_leads (key,name,category,phone,email,outreach_status,tw_score,first_seen,last_seen) VALUES (?,?,?,?,?,?,1,1,1)').run(`maps/Sample Shop ${i}`, `Sample Shop ${i}`, 'Shop', `90000 1000${i}`, `hello@demo${i}.example`, 'replied');
    return Number(db.prepare(`INSERT INTO replies (lead_key,message_id,from_email,subject,body,received_at,label) VALUES (?,?,?,'Re','Please call me',?,'later')`).run(`maps/Sample Shop ${i}`, `<${i}@demo>`, `hello@demo${i}.example`, Date.now()).lastInsertRowid);
  });
  comes(1);
  const p = await openPage(app.base + '/today', { cookie: as, moving: true, first: 'const real = window.setInterval; window.setInterval = (fn, ms) => { if (ms === 60000) window.minute = fn; return real(fn, ms); };' }); t.after(() => p.stop());
  const words = () => p.run('document.querySelector("#live").textContent'), hush = () => p.run('import("/ui/parts.mjs").then(m => m.toast(""))'), rows = n => p.until(`document.querySelectorAll('.list a.row[href^="/today/reply-"]').length === ${n}`);
  await rows(1); await p.run('minute()'); assert.equal(await words(), '', 'it stood there when the page was opened');

  const two = comes(2); await p.run('minute()'); await rows(2); assert.match(await words(), /^A reply came\s*Open$/);
  assert.deepEqual(await p.run('[...document.querySelectorAll(".row.new")].map(x => x.getAttribute("href"))'), [`/today/reply-${two}`]);
  await hush(); await p.run('minute()'); assert.equal(await words(), '', 'once');

  comes(3); await p.run(`import('/ui/parts.mjs').then(m => m.toast('Saved', { undo() {} }))`); await p.run('minute()'); assert.match(await words(), /^Saved/, 'Undo is not pushed away');
  await hush(); await p.run('document.querySelector("#brand").focus()'); comes(4); await p.run('minute()'); assert.equal(await words(), '', 'not while a box has the cursor');
  await p.run('document.activeElement.blur()'); await p.run('minute()'); assert.match(await words(), /^2 replies came/);
  await p.click('#live [data-t="open"]'); await p.until('location.pathname === "/mailer"'); await hush();

  const five = comes(5); await p.run('minute()'); await p.click('#live [data-t="open"]'); await p.until(`location.pathname === "/mailer/reply-${five}" && document.querySelector(".pane h2")`);

  // one that the person opened before the look came
  const six = comes(6); await p.click('#pane-shut'); await p.until('location.pathname === "/mailer" && !document.querySelector(".pane")'); await p.run('new Promise(r => setTimeout(r, 400))'); await p.click('#menu a[href="/caller"]'); await p.until('document.querySelector("main").dataset.page === "caller"'); await p.run('new Promise(r => setTimeout(r, 400))'); await p.click('#menu a[href="/mailer"]'); await p.until(`document.querySelector('.list [href="/mailer/reply-${six}"]')`);
  await hush(); await p.click(`.list [href="/mailer/reply-${six}"]`); await p.until('document.activeElement?.tagName === "H2"'); await p.run('minute()'); assert.equal(await words(), '', 'they are reading it');

  // and nothing else moves by itself, also when the open one was answered elsewhere
  await p.run('new Promise(r => setTimeout(r, 400))'); await p.run('window.moves = 0; const was = Element.prototype.animate; Element.prototype.animate = function (...x) { moves++; return was.apply(this, x); }; 0');
  app.open((db) => db.prepare('UPDATE replies SET handled_at=? WHERE id=?').run(Date.now(), six)); await p.run('minute()'); await p.until(`location.pathname !== "/mailer/reply-${six}" && document.querySelector(".pane h2")`); assert.equal(await p.run('moves'), 0);
  assert.deepEqual(p.errors, []);
});
