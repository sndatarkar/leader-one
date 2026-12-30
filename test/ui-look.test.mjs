// The colours, the words of the band and the menu. No browser and no server.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TOOL_IDS } from '../base/ui/address.mjs';
import { own } from '../base/ui/parts.mjs';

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
