// The colours, the words of the band and the menu. No browser and no server.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TOOL_IDS } from '../base/ui/address.mjs';
import { band, own } from '../base/ui/parts.mjs';
import { bandLine, bandTitle, listHtml, neighbours, total } from '../base/ui/today.mjs';

const BAD = '"><img src=x onerror=alert(1)>';

// ---------- colours ----------
const css = fs.readFileSync(new URL('../base/ui/style.css', import.meta.url), 'utf8');
const names = (text) => Object.fromEntries([...text.matchAll(/--([\w-]+):([^;}]+)/g)].map(m => [m[1], m[2].trim()]));
const block = (start) => { const i = css.indexOf(start); assert.ok(i >= 0, start); return names(css.slice(i + start.length, css.indexOf('}', i))); };
const light = block(':root{'), dark = { ...light, ...block(':root[data-theme=dark]{') };
const auto = { ...light, ...block(':root:not([data-theme=light]){') };
const rgb = (h) => (h.length === 4 ? [...h.slice(1)].map(x => parseInt(x + x, 16)) : [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
const mix = (a, b, part) => rgb(a).map((v, i) => v * part + rgb(b)[i] * (1 - part));
const bright = (c) => c.map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((n, v, i) => n + v * [.2126, .7152, .0722][i], 0);
const contrast = (a, b) => { const [x, y] = [a, b].map(c => bright(typeof c === 'string' ? rgb(c) : c)).sort((p, q) => q - p); return (x + .05) / (y + .05); };

test('words are strong enough on every ground they stand on, in light and dark', () => {
  assert.match(css, /--tint:color-mix\(in srgb,var\(--c\) 15%,var\(--mix\)\)/);
  for (const [look, t] of [['light', light], ['dark', dark], ['dark, as this PC', auto]]) for (const id of ['socket', ...TOOL_IDS]) {
    const word = t[id + '-w'], tint = mix(t[id], t.mix, .15), row = mix(t[id], t.sheet, .2);
    for (const [what, a, b] of [['words on white', word, t.sheet], ['words on the tint', word, tint], ['words on the band', t[id + '-i'], t[id + '-b']],
      ['the second line on the tint', t.soft, tint], ['the second line on the open row', t.soft, row], ['late on the open row', t.late, row]]) assert.ok(contrast(a, b) >= 4.5, `${look}, ${id}, ${what}: ${contrast(a, b).toFixed(2)}`);
  }
  assert.deepEqual(auto, dark); // both ways to dark give the same
});

test('a tool gives its four colours', () => {
  assert.equal(own('mailer'), '--c:var(--mailer);--cw:var(--mailer-w);--b:var(--mailer-b);--bi:var(--mailer-i)');
  assert.match(own('socket'), /--c:var\(--socket\)/);
  assert.doesNotMatch(own('"><img'), /img/);
});

// ---------- the count and the words of the band ----------
const job = (id, group, more = {}) => ({ id, group, tool: 'mailer', title: id, ...more });

test('a row that stands for 12 counts as 12, everywhere', () => {
  assert.equal(total([job('a', 'late'), job('b', 'approve', { count: 12 }), job('c', 'today', { count: 'x' }), job('d', 'today', { count: -3 })]), 15);
  assert.match(listHtml([job('b', 'approve', { count: 12 })], undefined, 'mailer', 0), /Waiting for your approval <span class="n">12</);
});

test('the band says how many, and never "nothing" when it does not know', () => {
  const words = ['email waits for you', 'emails wait for you'];
  assert.equal(bandTitle({ n: 1, words }), '1 email waits for you');
  assert.equal(bandTitle({ n: 1200, words }), '1,200 emails wait for you');
  assert.equal(bandTitle({ n: 0, words }), 'Nothing waits here');
  assert.equal(bandTitle({ n: 0, words, none: 'Nothing waits for you' }), 'Nothing waits for you');
  assert.equal(bandTitle({ n: 0, words, failed: true }), 'The list did not load');
  assert.equal(bandTitle({ n: 3, words, failed: true }), 'The list did not load');
  assert.equal(bandLine({ job: 'Writes emails' }), 'Writes emails');
  assert.equal(bandLine({ note: '3 of 20 sent today', job: 'Writes emails' }), '3 of 20 sent today');
  assert.equal(bandLine({ note: '3 of 20 sent today', job: 'Writes emails', folded: 7 }), '3 of 20 sent today. 7 more stand folded below');
  assert.equal(bandLine({ job: 'Writes emails.', folded: 1 }), '1 more stands folded below');
});

test('Previous and Next follow the list', () => {
  const jobs = [job('later', 'later'), job('a', 'late'), job('fold', 'folded', { folded: 'Quiet' }), job('b', 'today')];
  assert.deepEqual(['a', 'b', 'later', 'fold', 'gone'].map(id => neighbours(jobs, id)), [['', 'b'], ['a', 'later'], ['b', 'fold'], ['later', ''], ['', '']]);
});

test('the band has one heading that says the tool too, and escapes what it is given', () => {
  const html = band({ tool: 'mailer', name: 'Mailer', at: 'Sent', title: 'Sent', line: 'What has left', button: '<button>x</button>' });
  assert.equal(html.match(/<h1/g).length, 1);
  assert.match(html, /<h1 tabindex="-1"><span class="sr">Mailer: <\/span>Sent<\/h1>/);
  assert.match(html, /class="face" aria-hidden="true"/);
  assert.doesNotMatch(band({ tool: 'mailer', name: 'Mailer', title: 'x', face: false }), /class="face"/);
  assert.notEqual(band({ tool: 'mailer', name: 'Mailer', title: 'x', asleep: true }), band({ tool: 'mailer', name: 'Mailer', title: 'x' }));
  assert.doesNotMatch(band({ tool: BAD, name: BAD, at: BAD, title: BAD, line: BAD }), /<img/);
  const low = band({ tool: 'socket', name: 'Settings', low: true });
  assert.match(low, /<h1 tabindex="-1">Settings<\/h1>/); assert.doesNotMatch(low, /class="face"/);
});

const WORDS = { leader: ['find to check', 'finds to check'], prospector: ['person to check', 'people to check'], listener: ['question to answer', 'questions to answer'], poster: ['post waits for you', 'posts wait for you'],
  mailer: ['email waits for you', 'emails wait for you'], caller: ['call to make', 'calls to make'], maker: ['sample to look at', 'samples to look at'], quoter: ['quote to look at', 'quotes to look at'], reporter: ['report to look at', 'reports to look at'] };
test('each tool with work says what its work is called', async () => {
  for (const id of TOOL_IDS) { const { default: screen } = await import(`../tools/${id}/screen.mjs`); assert.deepEqual(screen.band, WORDS[id], id); assert.equal(!!screen.noJobs, !WORDS[id], id); }
});
