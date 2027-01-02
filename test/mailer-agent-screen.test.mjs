import test from 'node:test';
import assert from 'node:assert/strict';
import { claim, end } from '../base/agents/runs.mjs';
import { openDb } from '../base/changes.mjs';
import { findTools, makeTools } from '../base/tools.mjs';
import * as ask from '../base/ui/ask.mjs';
import * as parts from '../base/ui/parts.mjs';
import { initOutreach } from '../outreach/db.mjs';
import { askOf, emailHtml, greenOne, mustChoose, replyHtml, S, work } from '../tools/mailer/screen.mjs';
import { exe, openPage } from './helpers/page.mjs';
import { startApp } from './helpers/server.mjs';

const now = Date.parse('2026-12-29T15:00:00+05:30');
const talk = (more = {}) => ({ kind: 'reply', id: 9, from: 'hello@hair.example.com', test: false, label: 'unsure', at: now,
  customer: { id: 4, name: 'Demo Hair Lounge', kind: 'Salon', area: 'Sitabuldi', phone: '90000 10005', status: 'replied' },
  said: 'Tell me more', subject: 'Re: hello', items: [{ from: 'them', id: 1, at: now, subject: 'Re', body: 'Tell me more', status: null, error: null }], draft: '', booking: 'https://book.example.com', notes: [], ending: '', next: ['call', 'sample', 'quote'], suggestion: null, ...more });
const said = (more = {}) => ({ text: 'हो, नक्की.\nउद्या बोलूया.', english: 'Yes, sure.\nLet us talk tomorrow.', language: 'mr', next: null, ...more });
const env = { parts, tools: [{ id: 'caller', on: true }], now };
const greens = html => (html.match(/class="btn go"/g) ?? []).length;
const html = (more, st = {}) => replyHtml(talk(more), st, env);

test('the suggestion stands above the answer box, in its language, with the English meaning', () => {
  for (const language of ['mr', 'hi']) {
    const h = html({ suggestion: said({ language }) });
    assert.match(h, new RegExp(`<h3>Suggested</h3><div class="say"><p lang="${language}">हो, नक्की\\.\\nउद्या बोलूया\\.</p></div><p class="s">In English: Yes, sure\\.\\nLet us talk tomorrow\\.</p><p class="s">Claude wrote this\\. Nothing is sent before you press Send answer\\.</p>`));
    assert.match(h, /data-a="use"[\s\S]*id="ml-answer"/);
    assert.doesNotMatch(h, /It suggests next|btn go"[^>]*data-a="use"/);
  }
  const h = html({ suggestion: said({ text: 'Yes, sure.', language: 'en', next: 'call' }) });
  assert.match(h, /<h3>Suggested<\/h3><div class="say"><p>Yes, sure\.<\/p><\/div><p class="s">Claude wrote this/);
  assert.doesNotMatch(h, /In English/);
  assert.match(h, /It suggests next: Call\./);
});

test('what Claude wrote is escaped', () => {
  const bad = '<img src=x onerror=alert(1)>';
  for (const suggestion of [said({ text: bad, english: bad, next: bad }), { none: bad }]) {
    const h = html({ suggestion });
    assert.doesNotMatch(h, /<img/);
    assert.match(h, /&lt;img/);
  }
});

test('nothing is suggested without a suggestion, or where there is no answer box', () => {
  const going = [{ from: 'us', id: 3, at: now, body: 'ok', status: 'approved' }];
  for (const more of [{}, { suggestion: undefined }, { suggestion: said(), label: 'stop' }, { suggestion: said(), items: going }, { suggestion: { none: 'They only said thanks.' }, label: 'stop' }])
    assert.doesNotMatch(html(more), /Suggested|data-a="use"|No answer needed|Claude/);
});

test('no answer needed gives the reason, and nothing to use', () => {
  const h = html({ suggestion: { none: 'They only said thanks.' } });
  assert.match(h, /No answer needed[\s\S]*They only said thanks\.[\s\S]*<p class="s">Claude thinks so\. You decide below\.<\/p>/);
  assert.doesNotMatch(h, /data-a="use"|<h3>Suggested/);
});

test('one green button in every state, and the suggested step takes it when nothing is written', () => {
  const going = [{ from: 'us', id: 3, at: now, body: 'ok', status: 'approved' }];
  const quote = said({ next: 'quote' });
  const cases = [
    [{ suggestion: quote }, {}, 'quote'], [{ suggestion: quote }, { body: 'Hello' }, 'send'], [{ suggestion: quote, items: going }, {}, 'quote'], [{ suggestion: quote }, { call: true }, 'save'],
    [{ suggestion: said({ next: 'sample' }), next: ['sample'] }, {}, 'sample'], [{ suggestion: quote, next: ['call', 'sample'] }, {}, 'call'], [{ suggestion: quote, next: ['sample'] }, {}, 'send'], [{ suggestion: { none: 'Thanks only.' } }, {}, 'call'],
  ];
  for (const [more, st, one] of cases) {
    assert.equal(greenOne(talk(more), st), one);
    const h = html(more, st);
    assert.equal(greens(h), 1, one);
    if (!['send', 'save'].includes(one)) assert.match(h, new RegExp(`class="btn go"[^>]*data-v="${one}"|data-v="${one}"[^>]*class="btn go"`));
  }
});

// a page without a browser. The question is answered by hand, and closing it goes as in parts.mjs
async function open(data) {
  const calls = [], asks = [], toasts = [], spots = {};
  let focus = '';
  const spot = sel => (spots[sel] ??= { green: null, focus: () => { focus = sel; }, classList: { toggle: (_, on) => { spots[sel].green = on; } } });
  const el = { isConnected: true, innerHTML: '', dataset: {}, querySelector: spot };
  Object.assign(S, { typed: {}, saving: {}, timers: {}, mail: {}, replies: {} });
  await work(el, { id: 'reply-9' }, {
    parts: { ...parts, waiting: () => () => {}, toast: t => toasts.push(t), ask: o => asks.push(o) }, tools: [],
    api: async url => { calls.push(url); return url.endsWith('/open') ? data : { live: true }; },
    act: async (path, body) => { calls.push([path, body]); return { ok: true }; },
  });
  calls.length = 0;
  const click = a => el.onclick({ target: { closest: () => ({ dataset: { a } }) } });
  const type = value => el.oninput({ target: { id: 'ml-answer', value } });
  const yes = async () => {
    const closed = [];
    assert.equal(await asks.at(-1).onYes({ closest: () => ({ addEventListener: (_, run) => closed.push(run) }) }), undefined);
    spot('[data-a="use"]').focus(); // the dialog gives the focus back to the button that opened it
    closed.forEach(run => run());
  };
  return { el, calls, asks, toasts, spots, click, type, yes, focus: () => focus };
}

test('Use this fills an empty box and sends nothing. Send then sends what stands there', async () => {
  const p = await open(talk({ suggestion: said() }));
  await p.click('use');
  assert.equal(S.replies[9].body, said().text);
  assert.match(p.el.innerHTML, /<textarea[^>]*lang="mr"[^>]*>\nहो, नक्की\.\nउद्या बोलूया\.<\/textarea>/);
  assert.equal(p.focus(), '#ml-answer');
  assert.deepEqual([p.asks, p.calls, p.toasts], [[], [], ['The suggestion is in your answer']]);
  await p.click('use');
  assert.equal(p.asks.length, 0, 'the same words need no question');
  await p.click('send');
  assert.deepEqual(p.calls, [['/api/mailer/replies/9/send', { body: said().text }]]);
});

test('Use this asks before it replaces other words, and the focus ends in the box', async () => {
  const p = await open(talk({ suggestion: said(), draft: 'My own words' }));
  await p.click('use');
  assert.equal(p.asks[0].title, 'Replace what you wrote with the suggestion?');
  assert.equal(p.asks[0].yes, 'Replace');
  assert.equal(S.replies[9].body, undefined, 'nothing changes before the yes');
  await p.yes();
  assert.equal(S.replies[9].body, said().text);
  assert.equal(p.focus(), '#ml-answer');
  assert.deepEqual([p.calls, p.toasts], [[], ['The suggestion is in your answer']]);
});

test('the green moves to Send answer while typing, and back to the suggested step', async () => {
  const p = await open(talk({ suggestion: said({ next: 'quote' }) }));
  const now = () => ['[data-a="send"]', '[data-a="next"][data-v="call"]', '[data-a="next"][data-v="sample"]', '[data-a="next"][data-v="quote"]'].map(s => p.spots[s].green);
  p.type('Hello');
  assert.deepEqual(now(), [true, false, false, false]);
  p.type('');
  assert.deepEqual(now(), [false, false, false, true]);
});

// ---------- a draft the agent wrote, and what a person asks for ----------
const P = { ...parts, ...ask };
const mail = (more = {}) => ({ kind: 'email', ref: 'm12', type: 'first', number: 1, state: 'draft', customer: { id: 4, name: 'Demo Hair Lounge' }, to: 'hello@hair.example.com', contacts: null, subject: 'Your timings', body: 'Hello', earlier: [], claude: null, agent: null, asked: { comments: [], why: null }, ...more });
const drawn = (more, st = {}) => emailHtml(mail(more), st, { parts: P, status: { live: true } });
const said2 = (state, more = {}) => ({ comments: [{ id: 3, text: 'Make it two lines', state, before: null, putBack: false, ...more }], why: null });

test('a draft says who wrote it, and whether a second one checked it', () => {
  assert.match(drawn({ agent: 'mailer', check: null }), /Written by Mailer[\s\S]*Not checked yet/);
  assert.match(drawn({ agent: 'mailer', check: { holds: true, why: '' } }), /chip ok[\s\S]*Checked/);
  assert.match(drawn({ agent: 'mailer', check: { holds: false, why: '<b>' } }), /Wrong: &lt;b&gt;/);
  assert.doesNotMatch(drawn({}), /Written by|class="chip/, 'nothing is said about one that a person or nobody we know wrote');
  assert.match(drawn({ agent: 'mailer', claude: { insight: 'x', notes: [], quotes: [] } }), /What it is based on/);
  assert.doesNotMatch(drawn({ type: 'mail', asked: undefined }), /Ask for changes/);
});

test('each state of a comment, and nobody types or approves while it is written again', () => {
  assert.match(drawn({}), /Ask for changes/);
  const waits = drawn({ asked: { ...said2('waits'), why: "Mailer's agent is off." } });
  assert.match(waits, /Make it two lines[\s\S]*agent is off\.[\s\S]*Take back/);
  assert.doesNotMatch(waits, /readonly|data-a="approve" disabled/, 'the draft can be used as before');
  const writing = drawn({ agent: 'mailer', check: null, asked: said2('working') });
  assert.match(writing, /Being written again[\s\S]*data-ask="stop"/);
  assert.equal((writing.match(/readonly/g) ?? []).length, 3);
  assert.match(writing, /<button[^>]*data-a="approve"[^>]*disabled|<button[^>]*disabled[^>]*data-a="approve"/);
  assert.doesNotMatch(writing, /<button[^>]*data-a="(skip|never)"[^>]*disabled/);
  const again = drawn({ asked: said2('written', { before: { subject: 'Old', body: 'The old words' } }) });
  assert.match(again, /Written again[\s\S]*The old words[\s\S]*Put it back/);
  for (const c of [said2('written', { putBack: true }), said2('taken back'), said2('closed'), undefined]) assert.deepEqual(askOf(c), {});
});

test('there is a choice only between two texts, and not with one that this page sent itself', () => {
  const m = mail({ version: 'b' }), words = d => ({ to: m.to, subject: m.subject, body: m.body, ...d }), must = (typed, st) => { S.typed = { m12: typed }; return mustChoose(m, { base: 'a', ...st }); };
  assert.equal(must(words({ body: 'Mine' })), true); assert.equal(must(words()), false, 'the same text'); assert.equal(must(words({ subject: ' Your  timings ' })), false); assert.equal(must(words({ body: 'Hello, and more' }), { sent: [words()] }), false, 'typed on after a save whose answer is not here'); assert.equal(must(words({ body: 'Mine' }), { base: 'b' }), false);
  S.typed = { m12: words({ to: 'other@hair.example.com' }) }; assert.match(emailHtml(m, { base: 'a' }, { parts: P, status: { live: true } }), /id="ml-choose"[\s\S]*To: hello@hair\.example\.com/, 'an address that differs is shown'); S.typed = {};
});

test('"Checked" goes as soon as somebody types, and comes back only when the app says so for the words that were saved', async () => {
  let answer, chips = '', saved; const spot = { focus() {}, classList: { toggle() {} } }, box = { set innerHTML(h) { chips = h; }, get innerHTML() { return chips; } };
  const el = { isConnected: true, innerHTML: '', dataset: {}, querySelector: s => (s === '#ml-chips' ? box : s === '#ml-saved' ? { set textContent(t) { saved?.(); } } : spot) }, type = body => el.oninput({ target: { id: 'ml-body', value: body } });
  Object.assign(S, { typed: {}, saving: {}, timers: {}, mail: {}, replies: {} });
  await work(el, { id: 'email-12' }, { parts: { ...P, waiting: () => () => {}, toast() {}, askOn() {}, onLeave: (_, run) => { el.leave = run; } }, tools: [], act: async () => ({ ok: true }), api: async url => (url.endsWith('/open') ? mail({ agent: 'mailer', version: 'a', check: { holds: true, why: '' } }) : url.endsWith('/save') ? answer : { live: true, html: '' }) });
  assert.match(el.innerHTML, /id="ml-chips"[^>]*>.*Checked/);
  for (const [body, r, after] of [['Hello you', { ok: true, version: 'b' }, /Written by Mailer<\/span>$/], ['Hello', { ok: true, version: 'a', check: { holds: true, why: '' } }, /Checked/]]) {
    type(body); assert.doesNotMatch(chips, /Checked/); assert.match(chips, /Written by Mailer/);
    answer = r; const done = new Promise(ok => { saved = ok; }); el.leave(); await done; await new Promise(ok => setImmediate(ok)); assert.match(chips, after, body);
  }
  for (const t of Object.values(S.timers)) clearTimeout(t);
});

test('a suggestion of the agent says so, and the step it added can be taken back', () => {
  const h = replyHtml(talk({ suggestion: said({ agent: 'mailer', step: 'call', next: 'call' }) }), {}, { ...env, parts: P });
  assert.match(h, /Written by Mailer[\s\S]*Mailer put this in Today, because they ask for it: Call[\s\S]*data-a="stepback"/);
  assert.doesNotMatch(h, /Claude wrote this|It suggests next/);
});

test('in the browser: ask by keyboard, see it written again, and put the earlier text back', { skip: exe ? false : 'no Chrome or Edge on this PC' }, async t => {
  const key = 'demo-hair', words = { subject: 'Your timings', body: 'Hello,\n\nPut your timings on the first page. People call only to ask for them.' };
  const app = await startApp(), as = await app.owner();
  let db, p;
  t.after(async () => { db?.close(); await p?.stop(); await app.stop(); }); // the file can't go while it is open
  app.open(db => {
    db.prepare(`INSERT INTO gmaps_leads (key,name,category,email,outreach_status) VALUES (?,'Demo Hair Lounge','Salon','hello@hair.example','new')`).run(key);
    db.prepare(`INSERT INTO messages (id,lead_key,kind,to_email,subject,body,status) VALUES (1,?,'first','hello@hair.example',?,?,'draft')`).run(key, words.subject, words.body);
  });
  p = await openPage(app.base + '/mailer/email-1', { cookie: as });
  const box = `document.querySelector('.askc')?.innerText ?? ''`;
  await p.until(`/Ask for changes/.test(${box})`);
  await p.run(`document.querySelector('[data-ask="open"]').focus()`); await p.enter(); await p.type('Say why it helps'); await p.key('Tab'); await p.enter();
  await p.until(`/Say why it helps[\\s\\S]*agent is off[\\s\\S]*Take back/.test(${box})`);

  db = openDb(app.file);
  const O = initOutreach(db), found = await findTools(), make = run => makeTools({ O, found: found.map(f => ({ ...f })), log() {}, run });

  const c = db.prepare('SELECT id, length(text) n FROM agent_comments').get(), base = make(null).base, run = claim(base, { tool: 'mailer', kind: 'comment', lane: 'talk', refs: [`comment:${c.id}:${c.n}`] }), claude = make(run.id).claude;
  await claude.call('comments_to_answer', {});
  await p.until(`/Being written again/.test(${box}) && document.querySelector('[data-a="approve"]').disabled && document.querySelector('#ml-body').readOnly`);
  assert.deepEqual(await claude.call('save_rewrite', { id: 1, fields: { ...words, body: `${words.body}\n\nThat way the phone is free for bookings.` } }), { ok: true });
  end(base, run.id, { state: 'done' });
  await p.until(`/Written again/.test(${box}) && /the phone is free/.test(document.querySelector('#ml-body').value) && !document.querySelector('[data-a="approve"]').disabled`);
  await p.run(`document.querySelector('.askc details').open = true; document.querySelector('[data-ask="earlier"]').focus()`); await p.enter();
  await p.until(`document.querySelector('#ml-body')?.value === ${JSON.stringify(words.body)} && /Ask for changes/.test(${box})`);

  // What somebody types before the page knows of the run, or of its end, is never lost
  const again = async (text, saved) => {
    await p.run(`document.querySelector('[data-ask="open"]').focus()`); await p.enter(); await p.type(text); await p.key('Tab'); await p.enter();
    await p.until(`/Take back/.test(${box})`);
    const c2 = db.prepare('SELECT id, length(text) n FROM agent_comments WHERE done_at IS NULL').get(), r = claim(base, { tool: 'mailer', kind: 'comment', lane: 'talk', refs: [`comment:${c2.id}:${c2.n}`] }), cl = make(r.id).claude, l = await cl.call('comments_to_answer', {});
    await p.run(`(() => { const e = document.querySelector('#ml-body'); e.focus(); e.setSelectionRange(e.value.length, e.value.length); })()`); await p.type(' My own words.');
    if (saved) assert.deepEqual(await cl.call('save_rewrite', { id: 1, fields: { ...l.drafts[0].fields, body: saved } }), { ok: true });
    end(base, r.id, { state: 'done' });
  };
  const value = `document.querySelector('#ml-body')?.value ?? ''`, stored = () => db.prepare('SELECT body FROM messages').get().body;
  await again('Shorter', 'Hello,\n\nPut your timings on the first page.');
  await p.until(`document.querySelector('#ml-choose') && /My own words/.test(${value}) && document.querySelector('[data-a="approve"]').disabled && /Put your timings on the first page\\.$/.test(document.querySelector('#ml-choose .say').innerText.trim())`, 'the choice');
  assert.equal(stored(), 'Hello,\n\nPut your timings on the first page.', 'nothing went over the new text');
  await p.run(`document.querySelector('[data-a="newer"]').focus()`); await p.enter();
  await p.until(`!document.querySelector('#ml-choose') && !/My own words/.test(${value}) && !document.querySelector('[data-a="approve"]').disabled`);
  await again('Kinder', 'Hello,\n\nPut your timings on the first page, so that people find them.');
  await p.until(`!!document.querySelector('#ml-choose')`); await p.run(`document.querySelector('[data-a="mine"]').focus()`); await p.enter();
  await p.until(`!document.querySelector('#ml-choose') && /My own words/.test(${value}) && /^Saved/.test(document.querySelector('#ml-saved').innerText)`); assert.match(stored(), /My own words/);
  await again('Once more', null); // the run gives up
  await p.until(`/^Saved/.test(document.querySelector('#ml-saved').innerText) && (${value}).split('My own words').length === 3`); assert.equal(stored().split('My own words').length, 3);
  assert.deepEqual(p.errors, []);
});

test('a yes to the sample: Maker has it, with Take back and nothing green', () => {
  const yes = (more) => ({ none: 'The sample is the answer.', agent: 'mailer', meaning: 'yes', meaningWords: 'हो पाठवा', language: 'mr', step: 'sample', ...more }), maker = { ...env, tools: [...env.tools, { id: 'maker', on: true }] }, at = (suggestion, more, st = {}) => replyHtml(talk({ suggestion, next: ['call', 'quote'], ...more }), st, maker);
  const h = at(yes()); assert.match(h, /Reads like<\/h3><p><b>Yes to the sample<\/b>/); assert.match(h, /Maker has it\. You look at it before it leaves\./); assert.match(h, /data-a="stepback"/); assert.match(h, /href="\/maker"/); assert.equal(greens(h), 0); assert.doesNotMatch(h, /No answer needed|because they ask for it/);
  assert.equal(greens(at(yes(), {}, { body: 'Hello' })), 1, 'Send answer, once something is written'); assert.match(at(yes(), { label: 'interested' }), /Maker has it/);
  const fixed = at(yes({ fixed: true })); assert.match(fixed, /Maker has it\./); assert.doesNotMatch(fixed, /stepback/);
  assert.match(replyHtml(talk({ suggestion: yes() }), {}, env), /Maker is off, so this stands in Today as a reminder\./);
  const open = at(yes({ step: undefined }), { next: ['call', 'sample', 'quote'] }); assert.match(open, /class="btn go"[^>]*data-v="sample"|data-v="sample"[^>]*class="btn go"/); assert.equal(greens(open), 1); assert.doesNotMatch(open, /Maker has it|stepback|No answer needed/, 'taken back, so nothing answers them yet');
});
