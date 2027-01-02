// Opens the real app in the Chrome or Edge of this PC, without a window, to test what only a browser can show.
// It reaches nothing but the app on this PC.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { findBrowser } from '../../base/browser.mjs';

export const exe = findBrowser();
const KEYS = { Escape: 27, Enter: 13, Tab: 9 };

export async function openPage(url, { cookie, width = 1366, height = 768, moving = false, first = '' } = {}) { // moving: with the effects, which are off for the other tests. first: code that runs before the page's own
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'socket-page-')), waiting = new Map(), errors = [];
  const child = spawn(exe, ['--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', '--disable-component-update', '--disable-gpu', '--mute-audio', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true });
  const [, , , to, from] = child.stdio; let n = 0, rest = '';
  to.on('error', () => {}); from.on('error', () => {}); from.setEncoding('utf8');
  child.on('exit', () => { for (const w of waiting.values()) w.no(new Error('the browser stopped')); waiting.clear(); });
  from.on('data', s => {
    const all = (rest + s).split('\0'); rest = all.pop();
    for (const x of all) {
      const m = JSON.parse(x), w = waiting.get(m.id);
      if (w) { waiting.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); }
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    }
  });
  const ask = (method, params = {}, sessionId) => new Promise((ok, no) => { waiting.set(++n, { ok, no }); to.write(JSON.stringify({ id: n, method, params, sessionId }) + '\0'); });
  const { targetId } = await ask('Target.createTarget', { url: 'about:blank' }), { sessionId } = await ask('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => ask(method, params, sessionId);
  await Promise.all([send('Runtime.enable'), send('Page.enable'), send('Network.enable')]);

  const page = {
    errors,
    // the value of an expression in the page
    async run(js) { const r = await send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; },
    async until(js, what = js) { for (let i = 0; i < 400; i++) { if (await page.run(js).catch(() => false)) return; await new Promise(r => setTimeout(r, 25)); } throw new Error(`never came: ${what}\n${await page.run('location.pathname + "\\n" + document.body.innerText.slice(0, 600)').catch(() => '')}\n${errors.join('\n')}`); },
    // a real click in the middle of the first one that shows. hold: what is waited for between press and release
    async click(css, hold) {
      const at = await page.run(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(css)})].find(x => x.checkVisibility({ visibilityProperty: true })); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
      if (!at) throw new Error(`nothing to click: ${css}`);
      for (const type of ['mousePressed', 'mouseReleased']) { await send('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'left', clickCount: 1 }); if (type === 'mousePressed') await hold?.(); }
    },
    // Enter with its text, which presses the button the keyboard is on
    async enter() { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' && { text: '\r' }) }); },
    async key(key, modifiers = 0) { // 2: with Control
      const code = KEYS[key] ?? key.toUpperCase().charCodeAt(0), text = key.length === 1 ? key : undefined;
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key, modifiers, code: key.length === 1 && /\d/.test(key) ? 'Digit' + key : key, windowsVirtualKeyCode: code, text }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key, windowsVirtualKeyCode: code });
    },
    still: (on) => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: on ? 'reduce' : 'no-preference' }] }),
    type: (text) => send('Input.insertText', { text }),
    size: (w, h) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }),
    go: (to) => send('Page.navigate', { url: to }),
    async picture(file) { fs.writeFileSync(file, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); },
    async stop() { const gone = new Promise(r => child.once('exit', r)); child.kill(); await Promise.race([gone, new Promise(r => setTimeout(r, 5000))]); child.unref(); to.destroy(); from.destroy(); /* Windows can keep a closed browser half alive for minutes, and rm with retries of its own waits at every folder anew. So a few plain tries: what stays is invented, and in the temp folder */ for (let i = 0; i < 8; i++) try { return await fs.promises.rm(profile, { recursive: true, force: true }); } catch { await new Promise(r => setTimeout(r, 500)); } },
  };
  await page.size(width, height);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: moving ? 'no-preference' : 'reduce' }] }); // said both ways: the PC may have a setting of its own
  if (cookie) { const [name, ...value] = cookie.split('='); await send('Network.setCookie', { name, value: value.join('='), url: new URL(url).origin }); }
  if (first) await send('Page.addScriptToEvaluateOnNewDocument', { source: first });
  await page.go(url);
  return page;
}
