// Ask for changes and the labels of a draft. The HTML from data, then the clicks in a real browser (skipped where there is none).
import test from 'node:test';
import assert from 'node:assert/strict';
import { askHtml, checkedChip, writtenByChip } from '../base/ui/ask.mjs';
import { startApp } from './helpers/server.mjs';
import { exe, openPage } from './helpers/page.mjs';

const BAD = '"><img src=x onerror=alert(1)>';

test('under a draft stands a link, and the box comes only when it is asked for', () => {
  const html = askHtml();
  assert.match(html, /<button type="button" class="lnk" data-ask="open">Ask for changes<\/button>/);
  assert.doesNotMatch(html, /<form|<textarea/); // a form that is there stops the page from looking again each minute
});

test('a comment that waits can be taken back', () => {
  const html = askHtml({ state: 'waiting', comment: 'Make it two lines' });
  assert.match(html, /Make it two lines/); assert.match(html, /It waits for the agent\./); assert.match(html, /data-ask="back">Take back</);
  assert.match(askHtml({ state: 'waiting', comment: 'x', why: 'Mailer is off.' }), /Mailer is off\./);
  assert.doesNotMatch(html, /data-ask="open"|data-ask="stop"/);
});

test('while it is written again it can be stopped', () => {
  const html = askHtml({ state: 'writing', comment: 'Drop the third point' });
  assert.match(html, /role="status"/); assert.match(html, /Being written again/); assert.match(html, /Drop the third point/); assert.match(html, /data-ask="stop">Stop</);
});

test('once written again, the earlier text can be seen and put back', () => {
  const html = askHtml({ state: 'again', earlier: { subject: 'Your timings', body: 'नमस्कार,\nवेळ लिहा.' } });
  assert.match(html, /Written again/); assert.match(html, /<summary class="lnk">Show the earlier text<\/summary>/);
  assert.match(html, /<p>Your timings<\/p>/); assert.match(html, /<p lang="mr">नमस्कार,\nवेळ लिहा\.<\/p>/);
  assert.match(html, /data-ask="earlier">Put it back</); assert.match(html, /data-ask="open"/, 'another change may be asked for');
  assert.match(askHtml({ state: 'again', earlier: 'Only a text', lang: 'hi' }), /<p lang="hi">Only a text<\/p>/);
  assert.doesNotMatch(askHtml({ state: 'again' }), /Show the earlier text/);
});

test('the labels say it with an icon and a word', () => {
  assert.match(checkedChip(), /Not checked yet/);
  assert.match(checkedChip({ holds: true }), /class="chip ok"[^>]*>.*<svg.*Checked/);
  assert.match(checkedChip({ holds: false, why: 'The price is not on the list' }), /class="chip late"[^>]*>.*Wrong: The price is not on the list/);
  assert.match(writtenByChip('Mailer'), /Written by Mailer/);
});

test('nothing of it is ever markup', () => {
  for (const html of [askHtml({ state: 'waiting', comment: BAD, why: BAD }), askHtml({ state: 'writing', comment: BAD }), askHtml({ state: 'again', earlier: { body: BAD }, lang: BAD }), checkedChip({ holds: false, why: BAD }), writtenByChip(BAD)]) assert.doesNotMatch(html, /<img/);
});

test('in the browser: ask, send once, take back, stop and put back', { skip: exe ? false : 'no Chrome or Edge on this PC' }, async (t) => {
  const app = await startApp(), as = await app.owner(); t.after(() => app.stop());
  const p = await openPage(app.base + '/settings', { cookie: as }); t.after(() => p.stop());
  await p.until('!!document.querySelector("#app h1")');
  // in a box of its own, with a submit of the tool around it, which must not hear ours
  const draw = (data) => p.run(`(async () => { const a = await import('/ui/ask.mjs'); let box = document.querySelector('#try'); box?.remove(); box = document.createElement('div'); box.id = 'try'; document.querySelector('#app .page').prepend(box);
    window.heard = []; box.onsubmit = () => heard.push('the tool'); box.innerHTML = a.askHtml(${JSON.stringify(data)});
    const say = (what) => async (x) => { heard.push(x === undefined ? what : what + ':' + x); await new Promise(r => setTimeout(r, 100)); return x === 'no' ? { error: 'Write more.' } : { ok: true }; };
    a.askOn(box, { send: say('send'), back: say('back'), stop: say('stop'), earlier: say('earlier') }); })()`);
  const heard = () => p.run('heard'), focus = () => p.run('document.activeElement.dataset.ask ?? document.activeElement.tagName');

  await draw({});
  await p.run('document.querySelector("#try [data-ask=open]").focus()'); await p.enter();
  assert.equal(await focus(), 'TEXTAREA');
  assert.equal(await p.run('document.querySelector("#try label").textContent'), 'What should be different?');
  await p.click('#try [data-ask=close]'); assert.equal(await p.run('document.querySelector("#try form")'), null); assert.equal(await focus(), 'open');
  await p.click('#try [data-ask=open]'); await p.click('#try [type=submit]');
  assert.equal(await p.run('document.querySelector("#try .err").hidden'), false); assert.deepEqual(await heard(), [], 'nothing typed, nothing sent');
  await p.type('no'); await p.click('#try [type=submit]'); await p.until('document.querySelector("#try .err").textContent === "Write more."');
  assert.equal(await p.run('document.querySelector("#try textarea").value'), 'no', 'what was typed is kept');
  await p.run('document.querySelector("#try textarea").value = "  Make it two lines  "; heard.length = 0; document.querySelector("#try form").requestSubmit(); document.querySelector("#try form").requestSubmit()');
  await p.run('new Promise(r => setTimeout(r, 200))'); assert.deepEqual(await heard(), ['send:Make it two lines']);

  for (const [data, what] of [[{ state: 'waiting', comment: 'x' }, 'back'], [{ state: 'writing', comment: 'x' }, 'stop']]) { await draw(data); await p.click(`#try [data-ask=${what}]`); assert.deepEqual(await heard(), [what]); }
  await draw({ state: 'again', earlier: 'Before' });
  assert.equal(await p.run('document.querySelector("#try [data-ask=earlier]").checkVisibility()'), false);
  await p.click('#try summary'); await p.click('#try [data-ask=earlier]'); assert.deepEqual(await heard(), ['earlier']);
  assert.deepEqual(p.errors, []);
});
