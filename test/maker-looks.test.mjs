import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { page, esc, LABELS } from '../tools/maker/looks/looks.mjs';
import { findBrowser, takePictures } from '../base/browser.mjs';
import { LOOKS, HEADING, LIMITS } from '../tools/maker/rules.mjs';

const w = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'lang' ? v : k === 'services' ? v.map((text) => ({ text, source: 'Typed by Sample 2' })) : v && { text: v, source: 'Typed by Sample 2' }]));
const fill = (s, n) => s.repeat(Math.ceil(n / s.length)).slice(0, n).trim();
const normal = { lang: 'en', name: 'Demo Fitness Club', line: 'Gym in Laxmi Nagar', area: 'Laxmi Nagar, Sample City', phone: '90000 10004', rating: 'Rated 4.3 on Google, December 2026', services: [] };
const long = 'Sample Multispeciality Dental Clinic, Orthodontic Centre and Children\'s Smile Studio of Laxmi Nagar and Wardha Road, a very long name';
const cases = (id) => ({
  normal: { ...normal, heading: HEADING[id].en },
  everything: { ...normal, name: 'Example Wellness and Family Care Centre', heading: fill('A careful place for your whole family ', LIMITS.heading), line: fill('We look forward to meeting you at our place near the main square ', LIMITS.line), services: Array.from({ length: 6 }, (_, i) => fill(`${i} Morning classes for beginners and more `, LIMITS.service)), hours: fill('Monday to Saturday, 9 am to 8 pm ', LIMITS.hours), area: fill('Sample Complex, Wardha Road, Laxmi Nagar ', LIMITS.area), phone: fill('90000 10004 ', LIMITS.phone) },
  long: { ...normal, name: long, heading: HEADING[id].en },
  longest: { ...normal, name: fill(`${long}, sample `, 200), heading: HEADING[id].en, hours: 'Monday to Saturday', services: Array(6).fill(fill('Personal coaching for school children ', 40)) },
  marathi: { lang: 'mr', name: 'नमुना डेंटल क्लिनिक', heading: HEADING[id].mr, line: 'लक्ष्मी नगर मधील दातांचा दवाखाना', services: ['दातांची तपासणी', 'दात स्वच्छ करणे', 'रूट कॅनाल उपचार', 'लहान मुलांचे दंत उपचार', 'दातांना तारा बसवणे', 'कवळी बसवणे'], hours: 'सोमवार ते शनिवार, सकाळी ९ ते रात्री ८', area: 'लक्ष्मी नगर, नमुना शहर', phone: '90000 10004', rating: 'Google वर 4.3 रेटिंग, डिसेंबर 2026' },
  bare: { lang: 'hi', name: 'Sample Studio', heading: HEADING[id].hi, services: [] },
  hostile: { ...normal, name: 'Demo <script>alert("x")</script> & \'Sons\'', heading: '<b>"Sample"</b> & more', line: '</style><img src=x>', services: ['<svg onload=1>'], hours: '"9" <10>', area: "a'b & c", phone: '90000 10004"><x', rating: '<i>4</i>' },
});
const texts = (c) => Object.entries(c).flatMap(([k, v]) => (k === 'lang' ? [] : [v].flat())).filter(Boolean);
// What a reader sees, without the head and the drawings
const seen = (html) => html.replace(/<head>[\s\S]*<\/head>/, '').replace(/<svg[\s\S]*?<\/svg>/g, '');

test('every look shows every known word, escaped, and no word of its own', () => {
  for (const { id } of LOOKS) for (const [name, c] of Object.entries(cases(id))) {
    const html = page({ look: id, words: w(c), brand: 'Demo <Studio>' }), at = `${id} ${name}`;
    assert.match(html, /^<!doctype html><html lang="(en|hi|mr)"><head>/, at);
    assert.ok(!/https?:|<script|<img|<text\b|<i>4/i.test(html), at);
    assert.ok(!/url\((?!data:)/.test(html), at);
    let body = seen(html).replace(/<i class="mono"[^>]*>[^<]*<\/i>/, '');
    for (const t of texts(c)) assert.ok(body.includes(esc(t)), `${at}: ${t}`);
    assert.ok(body.includes('Sample by Demo &lt;Studio&gt;. Not the official website.'), at);
    body = body.replace('Sample by Demo &lt;Studio&gt;. Not the official website.', '').replace(/<[^>]*>/g, '\n');
    for (const t of [...texts(c).map(esc), ...Object.values(LABELS[c.lang])].sort((a, b) => b.length - a.length)) body = body.replaceAll(t, '');
    assert.equal(body.trim(), '', at);
  }
});

test('a missing part leaves no label behind, and only a known phone gets a button', () => {
  for (const { id } of LOOKS) {
    const body = seen(page({ look: id, words: { lang: 'en', name: { text: 'Sample Studio' }, heading: { text: 'Hello' }, line: null, services: [], hours: null, area: null, phone: null, rating: null }, brand: 'Demo' }));
    for (const label of Object.values(LABELS.en)) assert.ok(!body.includes(label), `${id}: ${label}`);
    assert.ok(!/tel:|class="(call|line|facts|do|rating)"/.test(body), id);
  }
});

test('without the sample line nothing says it is a sample', () => {
  for (const { id } of LOOKS) assert.ok(!/Sample by|official website|class="sample"/.test(page({ look: id, words: w({ ...normal, name: 'Demo Club' }), brand: 'Demo', sample: false })), id);
});

test('an unknown look is the professional one', () => {
  const words = w(normal);
  assert.equal(page({ look: 'nope', words, brand: 'D' }), page({ look: 'pro', words, brand: 'D' }));
  assert.equal(page({ look: 'toString', words, brand: 'D' }), page({ look: 'pro', words, brand: 'D' }));
});

// ---------- does everything fit? ----------
// Just enough of PNG to read the colour of a pixel in Chrome's screenshots
function png(buf) {
  const width = buf.readUInt32BE(16), height = buf.readUInt32BE(20), bpp = buf[25] === 6 ? 4 : 3, data = [];
  for (let at = 8; at < buf.length; at += 12 + buf.readUInt32BE(at)) if (buf.toString('latin1', at + 4, at + 8) === 'IDAT') data.push(buf.subarray(at + 8, at + 8 + buf.readUInt32BE(at)));
  const raw = zlib.inflateSync(Buffer.concat(data)), n = width * bpp, out = Buffer.alloc(n * height);
  const paeth = (a, b, c) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
  for (let y = 0; y < height; y++) {
    const f = raw[y * (n + 1)];
    for (let x = 0, i = y * n; x < n; x++, i++) {
      const a = x < bpp ? 0 : out[i - bpp], b = y ? out[i - n] : 0, c = y && x >= bpp ? out[i - n - bpp] : 0;
      out[i] = raw[y * (n + 1) + 1 + x] + (f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : paeth(a, b, c));
    }
  }
  return { width, at: (x, y) => out.subarray(y * n + x * bpp, y * n + x * bpp + 3).toString('hex') };
}

const CELL = 1000;
// All cases of one look in one page, each in a tall cell. The screen may grow here: if the words don't fit, it pushes the
// sample line out of its place into the magenta. Drawings are hidden, because some are meant to run past their box.
async function tooBig(id, list) {
  const pages = list.map((c) => page({ look: id, words: w(c), brand: 'Demo Studio' }));
  const screens = pages.map((h) => `<div style="height:${CELL}px">${h.slice(h.indexOf('<body>') + 6, h.indexOf('</body>'))}</div>`).join('');
  const css = '<style>html,body{height:auto;background:#f0f}svg{visibility:hidden}.screen{width:1440px;height:auto;min-height:900px;overflow:visible}@media (max-width:600px){.screen{width:390px;min-height:844px}}</style>';
  const html = `${pages[0].slice(0, pages[0].indexOf('</head>'))}${css}</head><body>${screens}</body></html>`;
  const sizes = [{ width: 1460, height: CELL * list.length, scale: 0.5 }, { width: 470, height: CELL * list.length, scale: 0.5 }];
  const shots = (await takePictures(html, sizes, { patience: 60_000 })).map(png);
  return list.map((_, i) => [[1440, 900], [390, 844]].some(([sw, sh], k) => {
    const shot = shots[k], top = i * CELL;
    // Screenshots are at half size, which is quicker to read
    const px = (x, y) => shot.at(x >> 1, y >> 1);
    if (px(2, top + sh - 4) !== 'ffffff') return true; // the sample line is not where it belongs
    for (let y = top; y < top + CELL; y += 2) for (let x = y < top + sh ? sw : 0; x < shot.width * 2; x += 2) if (px(x, y) !== 'ff00ff') return true;
    return false;
  }));
}

test('everything fits 1440×900 and 390×844', { skip: !findBrowser() && 'no Chrome or Edge', timeout: 90_000 }, async () => {
  // The looks go side by side, each in its own browser, to keep this quick
  await Promise.all(LOOKS.map(async ({ id }) => {
    const all = Object.entries(cases(id)).filter(([name]) => name !== 'hostile');
    // The last one is far past every limit, to prove that the check sees an overflow
    const bad = await tooBig(id, [...all.map(([, c]) => c), { ...normal, heading: 'Hello', line: 'far too many words '.repeat(200) }]);
    assert.deepEqual([...all.map(([name]) => name), 'too much'].filter((_, i) => bad[i]), ['too much'], id);
  }));
});
