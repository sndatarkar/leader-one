// Pictures and PDFs of our own pages, with the browser on this PC. Without Chrome or Edge only the first test runs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { findBrowser, fontCss, makeBrowser, makePdf, takePictures } from '../base/browser.mjs';

const exe = findBrowser(), skip = exe ? false : 'no Chrome or Edge on this PC', page = (body, css = '') => `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#fff}${css}</style></head><body>${body}</body></html>`;
const size = (png) => [png.readUInt32BE(16), png.readUInt32BE(20)], tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'leader-app-pictures-')), none = async () => { for (let i = 0; i < 900 && fs.readdirSync(tmp).length; i++) await new Promise(ok => setTimeout(ok, 100)); assert.deepEqual(fs.readdirSync(tmp), []); }; // the folders go a moment later
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

test('Chrome comes before Edge, and without both it says so', async () => {
  const env = { ProgramFiles: 'C:\\P', 'ProgramFiles(x86)': 'C:\\P86' }, edge = path.join('C:\\P86', 'Microsoft', 'Edge', 'Application', 'msedge.exe'), chrome = path.join('C:\\P', 'Google', 'Chrome', 'Application', 'chrome.exe');
  assert.equal(findBrowser(env, f => [edge, chrome].includes(f)), chrome); assert.equal(findBrowser(env, f => f === edge), edge); assert.equal(findBrowser(env, () => false), null);
  await assert.rejects(takePictures(page('x'), [{ width: 10, height: 10 }], { exe: null }), /Install Google Chrome or Microsoft Edge/);
});

test('two sizes give two pictures, and a PDF is a PDF. Nothing is left behind', { skip }, async () => {
  const old = path.join(tmp, 'socket-pictures-old'); fs.mkdirSync(old); fs.utimesSync(old, 1, 1); // from an app that was stopped
  const [laptop, phone] = await takePictures(page('<h1>Sample</h1>'), [{ width: 1440, height: 900 }, { width: 390, height: 844, scale: 2 }], { tmp });
  assert.deepEqual([size(laptop), size(phone)], [[1440, 900], [780, 1688]]);
  assert.equal((await makePdf(page('<h1>Sample</h1>'), { tmp })).subarray(0, 5).toString(), '%PDF-'); await none();
});

test('the page runs nothing and loads nothing from outside', { skip }, async () => {
  let asked = 0; const web = http.createServer((q, r) => { asked++; r.end('x'); }); await new Promise(ok => web.listen(0, '127.0.0.1', ok)); const at = `http://127.0.0.1:${web.address().port}`;
  const plain = await takePictures(page('<p>Sample</p>'), [{ width: 200, height: 100 }]);
  const nasty = await takePictures(page(`<p>Sample</p><script>document.body.style.background='red';fetch('${at}/a')</script><img src="${at}/b" style="position:absolute" width="0" height="0"><iframe src="${at}/c" style="display:none"></iframe>`, `@import url(${at}/d);`), [{ width: 200, height: 100 }]);
  web.close(); assert.equal(asked, 0); assert.ok(plain[0].equals(nasty[0]));
});

test('the fonts of the app are in the page', () => { const css = fontCss(); assert.match(css, /"Host Grotesk"/); assert.match(css, /"Noto Sans Devanagari"/); assert.doesNotMatch(css, /https?:/); });

test('one that takes too long or stops is given up, and never stays open', { skip }, async () => {
  await assert.rejects(takePictures(page('x'), [{ width: 10, height: 10 }], { patience: 1, tmp }), /took too long/); await assert.rejects(takePictures(page('x'), [{ width: 10, height: 10 }], { exe: path.join(os.tmpdir(), 'nothing-here.exe'), tmp }), /didn't start/); await none();
});

test('they wait for a search, and are made one at a time', () => { const kinds = [], b = { busy: (kind) => kinds.push(kind) }; makeBrowser(b).pictures(''); makeBrowser(b).pdf(''); assert.deepEqual(kinds, ['pictures', 'pictures']); });
