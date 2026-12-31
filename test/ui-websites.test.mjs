// Check website in a real browser: the list, the four answers by mouse and by keyboard, Undo, and a narrow window. SHOTS=folder keeps pictures
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { startApp } from './helpers/server.mjs';
import { exe, openPage } from './helpers/page.mjs';

test('a person answers for a website, and the next one opens', { skip: exe ? false : 'no Chrome or Edge on this PC' }, async (t) => {
  const app = await startApp(), as = await app.owner(); t.after(() => app.stop());
  const LONG = 'नमुना डेंटल क्लिनिक, a very long name to see where the text ends on a small screen and what happens after that';
  app.open((db) => {
    const lead = db.prepare(`INSERT INTO gmaps_leads (key,name,category,locality,email,website,outreach_status,tw_score,first_seen,last_seen) VALUES (?,?,'Dentist','Sadar',?,?,'new',?,1,1)`), check = db.prepare(`INSERT INTO site_checks (key,website,state,reason,tries,first_at,last_at,person_at) VALUES (?,?,'person',?,2,?,?,?)`), now = Date.now();
    [['Sample Dental', 'silent'], [LONG, 'gone'], ['Demo Clinic', 'refused'], ['Example Smile', 'thin'], ['Sample Teeth', 'thin']].forEach(([name, why], i) => { const site = `https://site${i}.example`; lead.run(`maps/${i}`, name, `hello@mail${i}.example`, site, 90 - i); check.run(`maps/${i}`, site, why, now - 86400_000, now, now); });
  });
  const p = await openPage(app.base + '/leader', { cookie: as }); t.after(() => p.stop());
  const left = (n) => p.until(`document.querySelectorAll(".view a.row").length === ${n}`), head = () => p.run('document.querySelector(".pane h2")?.textContent'), on = (name) => p.until(`document.querySelector(".pane h2")?.textContent === ${JSON.stringify(name)}`);
  const shot = (name) => process.env.SHOTS && p.picture(path.join(process.env.SHOTS, name + '.png')), press = async (name) => { await p.run("new Promise(r => setTimeout(r, 250))"); /* the drawing after Undo may still replace the button */ await p.run(`[...document.querySelectorAll(".pane button")].find(b => b.textContent.trim() === ${JSON.stringify(name)}).focus()`); await p.enter(); };
  const state = (i) => app.open((db) => db.prepare('SELECT state FROM site_checks WHERE key=?').get(`maps/${i}`).state);

  await p.until('document.body.innerText.includes("5 websites to check by hand")', 'Leader says how many wait'); await p.until('document.querySelector(\'#menu a[href="/leader/website"]\')'); await p.click('#menu a[href="/leader/website"]'); await left(5); await shot('list');
  await p.click('.view a.row'); await on('Sample Dental'); assert.match(await p.run('document.querySelector(".pane").innerText'), /Doesn't answer/); await shot('open');
  assert.doesNotMatch(await p.run('location.pathname'), /Sample|maps/, 'the address says nothing about the business');

  await p.click('.pane [data-a="works"]'); await p.until('document.activeElement.id === "ld-lines"'); await p.type('too short'); await p.click('.pane form .btn'); await p.until('document.querySelector("#ld-site-err")?.hidden === false'); assert.match(await p.run('document.querySelector("#ld-site-err").textContent'), /80/); assert.equal(await head(), 'Sample Dental'); assert.equal(await p.run('document.querySelector("#ld-lines").value'), 'too short'); await shot('works');
  await p.run('document.querySelector("#ld-lines").focus()'); await p.type(' but now with enough words about the clinic, its opening times and what they do for children.'); await p.click('.pane form .btn'); await on(LONG); await left(4); assert.equal(state(0), 'works');
  await p.run('[...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Undo").click()'); await left(5); assert.equal(state(0), 'person');

  // by keyboard only
  await on(LONG); await press('No working website'); await on('Demo Clinic'); await left(4); assert.equal(state(1), 'none');
  await press('New address'); await p.until('document.activeElement.id === "ld-address"'); await p.type('nonsense'); await p.enter(); await p.until('document.querySelector("#ld-site-err")?.hidden === false'); assert.equal(await head(), 'Demo Clinic');
  await press('Not a fit'); await on('Example Smile'); await left(3);

  await p.size(375, 700); await p.run('new Promise(r => setTimeout(r, 200))'); assert.equal(await p.run('document.documentElement.scrollWidth <= 375'), true, 'nothing sticks out on a phone'); await shot('phone');
  if (process.env.SHOTS) { await p.run('document.documentElement.dataset.theme = "light"'); await p.size(1366, 700); await shot('light'); await p.run('delete document.documentElement.dataset.theme'); }
  await p.size(1366, 700); for (const name of ['Example Smile', 'Sample Teeth', 'Sample Dental']) { await on(name); await press('No working website'); await p.until(`document.querySelector(".pane h2")?.textContent !== ${JSON.stringify(name)}`); }
  await p.until('document.querySelector(".view")?.innerText.includes("Nothing to check")'); assert.equal(await p.run('location.pathname'), '/leader/website'); await shot('empty'); assert.deepEqual(p.errors, []);
});

test('two quick answers never open one that is already done, also when the list comes late', { skip: exe ? false : 'no Chrome or Edge on this PC' }, async (t) => {
  const app = await startApp(), as = await app.owner(); t.after(() => app.stop());
  app.open((db) => {
    const lead = db.prepare(`INSERT INTO gmaps_leads (key,name,category,locality,email,website,outreach_status,tw_score,first_seen,last_seen) VALUES (?,?,'Dentist','Sadar',?,?,'new',?,1,1)`), check = db.prepare(`INSERT INTO site_checks (key,website,state,reason,tries,first_at,last_at,person_at) VALUES (?,?,'person','thin',2,?,?,?)`), now = Date.now();
    ['Sample One', 'Sample Two', 'Sample Three'].forEach((name, i) => { const site = `https://site${i}.example`; lead.run(`maps/${i}`, name, `hello@mail${i}.example`, site, 90 - i); check.run(`maps/${i}`, site, now - 86400_000, now, now); });
  });
  const p = await openPage(app.base + '/leader/website', { cookie: as }); t.after(() => p.stop());
  const on = (name) => p.until(`document.querySelector(".pane h2")?.textContent === ${JSON.stringify(name)}`);
  await p.until('document.querySelectorAll(".view a.row").length === 3'); await p.click('.view a.row:nth-of-type(2)'); await on('Sample Two');
  await p.run('{ const real = window.fetch; window.fetch = async (url, ...a) => { if (/\\/sites$/.test(url)) await new Promise(r => setTimeout(r, 1500)); return real(url, ...a); }; }');
  for (const [name, next] of [['Sample Two', 'Sample Three'], ['Sample Three', 'Sample One']]) { await on(name); await p.run('document.querySelector(\'.pane [data-a="none"]\').click()'); await on(next); }
  assert.deepEqual(p.errors, []);
});
