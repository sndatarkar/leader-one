// base.browser: pictures and PDFs of a page we made ourselves, with the Chrome or Edge that is on the PC. No window, one
// at a time, never while a Google Maps search runs, and it gives up after 20 seconds. The page can load nothing from outside.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PATIENCE = 20_000, PLACES = [['Google', 'Chrome', 'Application', 'chrome.exe'], ['Microsoft', 'Edge', 'Application', 'msedge.exe']];
// Chrome before Edge. Null when there is neither
export function findBrowser(env = process.env, there = fs.existsSync) {
  const roots = [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean);
  return PLACES.flatMap(p => roots.map(r => path.join(r, ...p))).find(there) ?? null;
}

// The two fonts of the app, written into the page, because it can't load them
const FACES = [['Host Grotesk', 'host-grotesk-latin', 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215'], ['Host Grotesk', 'host-grotesk-latin-ext', 'U+0100-0130,U+0132-0151,U+0154-02BA,U+1E00-1EFF,U+20A0-20AB,U+20AD-20C0'], ['Noto Sans Devanagari', 'noto-sans-devanagari', 'U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20B9,U+25CC,U+A830-A839,U+A8E0-A8FF']];
let faces = null;
export const fontCss = () => (faces ??= FACES.map(([family, file, range]) => `@font-face{font-family:"${family}";font-weight:300 800;src:url(data:font/woff2;base64,${fs.readFileSync(new URL(`../public/fonts/${file}.woff2`, import.meta.url)).toString('base64')}) format("woff2");unicode-range:${range}}`).join(''));

const POLICY = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:">`;
const FLAGS = ['--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-background-networking', '--disable-component-update', '--disable-gpu', '--hide-scrollbars', '--mute-audio', '--host-resolver-rules=MAP * ~NOTFOUND'];
const ENV = ['SystemRoot', 'SystemDrive', 'windir', 'TEMP', 'TMP', 'ProgramFiles', 'ProgramFiles(x86)', 'ProgramData', 'LOCALAPPDATA', 'APPDATA', 'USERPROFILE', 'PATH', 'Path']; // never the keys from .env

// Opens the page and gives work() a way to ask the browser. Everything is closed and deleted afterwards, whatever happens
async function withPage(html, work, { exe = findBrowser(), patience = PATIENCE, tmp = os.tmpdir() } = {}) {
  if (!exe) throw new Error('Install Google Chrome or Microsoft Edge first. Pictures are made with it.');
  if (!/<head>/i.test(html)) throw new Error('a page needs its own <head>');
  const profile = fs.mkdtempSync(path.join(tmp, 'socket-pictures-')), waiting = new Map(); let n = 0, rest = '', timer, child;
  const failed = (e) => { for (const w of waiting.values()) w.no(e); waiting.clear(); };
  try {
    child = spawn(exe, [...FLAGS, `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true, env: Object.fromEntries(ENV.filter(k => process.env[k]).map(k => [k, process.env[k]])) });
    const [, , , to, from] = child.stdio, gone = new Promise((_, no) => { const stop = (why) => { const e = new Error(why); failed(e); no(e); }; child.on('error', () => stop("The browser that makes the pictures didn't start.")); child.on('exit', () => stop('The browser that makes the pictures stopped.')); timer = setTimeout(() => stop('Making the pictures took too long. Try again.'), patience); });
    gone.catch(() => {}); to.on('error', () => {}); from.on('error', () => {}); from.setEncoding('utf8');
    from.on('data', (s) => { const all = (rest + s).split('\0'); rest = all.pop(); for (const x of all) { const m = JSON.parse(x), w = waiting.get(m.id); if (w) { waiting.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); } } });
    const ask = (method, params = {}, sessionId) => new Promise((ok, no) => { waiting.set(++n, { ok, no }); to.write(JSON.stringify({ id: n, method, params, sessionId }) + '\0'); });
    return await Promise.race([gone, (async () => {
      const { targetId } = await ask('Target.createTarget', { url: 'about:blank' }), { sessionId } = await ask('Target.attachToTarget', { targetId, flatten: true }), page = (method, params) => ask(method, params, sessionId);
      const { frameTree } = await page('Page.getFrameTree'); await page('Page.setDocumentContent', { frameId: frameTree.frame.id, html: html.replace(/<head>/i, (h) => h + POLICY) });
      return work(page, () => page('Runtime.evaluate', { expression: 'document.fonts.ready.then(() => 1)', awaitPromise: true }));
    })()]);
  } finally {
    clearTimeout(timer);
    tidy(child, profile, tmp); // not waited for: Windows needs seconds to let go of the files, and the pictures are ready
  }
}
async function tidy(child, profile, tmp) {
  const HOUR = 3_600_000, wait = (ms) => new Promise(ok => setTimeout(ok, ms).unref());
  const away = async (dir) => { for (let i = 0; i < 200; i++) try { return await fs.promises.rm(dir, { recursive: true, force: true }); } catch { await wait(300); } }; // on a busy PC a stopped browser held its files for 40 seconds
  if (child?.pid && child.exitCode === null) { const ended = new Promise(ok => child.once('exit', ok));  child.kill(); await Promise.race([ended, wait(10_000)]); }
  await away(profile);
  // what a stopped app left behind
  for (const f of await fs.promises.readdir(tmp).catch(() => [])) if (f.startsWith('socket-pictures-')) { const dir = path.join(tmp, f), s = await fs.promises.stat(dir).catch(() => null); if (s && Date.now() - s.mtimeMs > HOUR) await away(dir); }
}

export const takePictures = (html, sizes, how) => withPage(html, async (page, ready) => {
  const out = [];
  for (const { width, height, scale = 1 } of sizes) {
    await page('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false }); await ready();
    out.push(Buffer.from((await page('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  }
  return out;
}, how);
export const makePdf = (html, how) => withPage(html, async (page, ready) => { await ready(); return Buffer.from((await page('Page.printToPDF', { printBackground: true, preferCSSPageSize: true })).data, 'base64'); }, how);

// pictures(html, [{ width, height, scale }]): PNG files in that order. pdf(html): one PDF
export const makeBrowser = (b) => ({ pictures: (html, sizes) => b.busy('pictures', () => takePictures(html, sizes)), pdf: (html) => b.busy('pictures', () => makePdf(html)) });
