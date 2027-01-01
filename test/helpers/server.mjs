// Starts the real app on a spare port with a throwaway database.
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { runChanges } from '../../base/changes.mjs';
import { TOOLS } from '../../base/old-tools.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });

export async function startApp({ make = (db) => runChanges(db, TOOLS.slice(0, 1)), seed = () => {}, env = {}, port: want, again } = {}) { // again: an app that was killed, to start anew on its file
  const dir = again?.dir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'leader-app-')), file = path.join(dir, 'leads.db'), port = want ?? await freePort();
  if (!again) { const db = new DatabaseSync(file); make(db); seed(db); db.close(); } // make: only Leader's tables, so each start also upgrades
  // NODE_TEST_CONTEXT: this app never finds the real Claude. Only the practice app takes that away
  const child = spawn(process.execPath, ['server.mjs'], { cwd: root, env: { ...process.env, NODE_TEST_CONTEXT: process.env.NODE_TEST_CONTEXT || 'startApp', MAIL_OFF: '1', CHECKS_OFF: '1', AGENTS_OFF: '1', ENV_FILE: path.join(dir, '.env'), ...env, PORT: String(port), DB_FILE: file } });
  let out = ''; child.stdout.on('data', d => { out += d; }); child.stderr.on('data', d => { out += d; });
  const base = `http://127.0.0.1:${port}`;
  const app = { dir, file, port, base, output: () => out,
    exited: () => child.exitCode !== null || child.signalCode ? Promise.resolve() : new Promise(r => child.once('exit', r)),
    async crash() { child.kill('SIGKILL'); await app.exited(); }, // without a chance to write anything
    interrupt: () => child.kill('SIGINT'), // what Ctrl + C does
    async stop() { const done = app.exited(); child.kill(); await done; fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); },
    async until(fn, what = 'condition') { for (let i = 0; i < 600; i++) { if (await fn()) return; await new Promise(r => setTimeout(r, 50)); } throw new Error(`timed out waiting for ${what}\n${out}`); },
    open(fn) { const d = new DatabaseSync(file); d.exec('PRAGMA busy_timeout=5000'); try { return fn(d); } finally { d.close(); } },
    req(p, { as, method = 'GET', body, headers = {}, form } = {}) {
      return fetch(base + p, { method, redirect: 'manual', headers: { ...(as && { cookie: as }), ...(form && { 'Content-Type': 'application/x-www-form-urlencoded' }), ...headers }, body: form ? new URLSearchParams(form) : body && JSON.stringify(body) });
    },
    async signIn(username, password) { const r = await app.req('/api/login', { method: 'POST', form: { username, password } }); return (r.headers.get('set-cookie') || '').split(';')[0]; },
    async owner() {
      const code = out.match(/set-up code: (\S+)/i)[1];
      const r = await app.req('/api/setup', { method: 'POST', form: { code, name: 'Olive Owner', username: 'owner', password: 'owner password' } });
      return r.headers.get('set-cookie').split(';')[0];
    },
    async engineer(owner) {
      await app.req('/api/outreach/users', { as: owner, method: 'POST', body: { name: 'Gita Sample', username: 'gita', password: 'engineer pass', role: 'gtm_engineer' } });
      return app.signIn('gita', 'engineer pass');
    } };
  try { await app.until(() => { if (child.exitCode !== null) throw new Error(`the app stopped at once\n${out}`); return /→ http:\/\/localhost/.test(out); }, 'the app to start'); } catch (e) { await app.stop(); throw e; }
  return app;
}
