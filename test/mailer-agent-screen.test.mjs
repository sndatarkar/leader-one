import test from 'node:test';
import assert from 'node:assert/strict';
import * as parts from '../base/ui/parts.mjs';
import { greenOne, replyHtml, S, work } from '../tools/mailer/screen.mjs';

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
    assert.match(h, /data-a="use"[\s\S]*<form [^>]*data-f="answer"/);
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
