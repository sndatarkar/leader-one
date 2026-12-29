// The real app and the real connector on databases of older versions, and what they say when their versions differ.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { openDb, pending, runChanges } from '../base/changes.mjs';
import { OLD_ACTIONS } from '../base/old-tools.mjs';
import { allTools } from '../base/tools.mjs';
import { codeVersion, whatToRestart } from '../base/version.mjs';
import { startApp } from './helpers/server.mjs';
import { makeDb, makeWorld } from './helpers/outreach.mjs';

const { all: TOOLS } = await allTools();

const ROOT = fileURLToPath(new URL('..', import.meta.url)), layout = (name) => fs.readFileSync(new URL(`./fixtures/databases/${name}.sql`, import.meta.url), 'utf8');
const dirs = [], temp = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'version-')); dirs.push(dir); return dir; };
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }); // last, when every program that had them open is gone
const shape = (file) => { const db = openDb(file); try { return db.prepare('SELECT name, sql FROM sqlite_master ORDER BY name').all().map(r => ({ ...r })); } finally { db.close(); } };
const START = /close the app's window and start it again/, CLAUDE = /quit the Claude app fully and open it again/;

test('the version changes with the code the connection loads, and with nothing else', (t) => {
  const dir = temp(), write = (f, text) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); };
  write('claude-connector.mjs', 'a'); write('outreach/db.mjs', 'b'); const first = codeVersion(dir); assert.match(first, /^[0-9a-f]{16}$/); assert.equal(codeVersion(dir), first);
  write('public/index.html', 'c'); write('test/x.test.mjs', 'd'); write('outreach/brand/logo.png', 'e'); assert.equal(codeVersion(dir), first);
  write('base/ui/frame.mjs', 'g'); write('base/ui/index.html', 'h'); assert.equal(codeVersion(dir), first, 'the screens are not loaded by the connection');
  write('base/list.mjs', 'i'); assert.notEqual(codeVersion(dir), first); fs.rmSync(path.join(dir, 'base/list.mjs')); assert.equal(codeVersion(dir), first);
  write('outreach/db.mjs', 'b2'); const second = codeVersion(dir); assert.notEqual(second, first); write('tools/caller/tool.mjs', 'f'); assert.notEqual(codeVersion(dir), second);
});
test('it says which of the two to restart, and nothing when they are the same', () => {
  const { O } = makeWorld(), say = (app, mine, disk) => { O.setSetting('appVersion', app); return whatToRestart(O, mine, () => disk); };
  assert.equal(say('new', 'new', 'new'), null); assert.equal(say('old', 'old', 'new'), null, 'both still run the old code, which works');
  const app = say('old', 'new', 'new'); assert.match(app, START); assert.doesNotMatch(app, CLAUDE);
  const claude = say('new', 'old', 'new'); assert.match(claude, CLAUDE); assert.doesNotMatch(claude, START);
  const both = say('older', 'old', 'new'); assert.match(both, START); assert.match(both, CLAUDE);
  const back = say('old', 'new', 'old'); assert.match(back, CLAUDE); assert.doesNotMatch(back, START); // after going back a version
  assert.match(whatToRestart(makeWorld().O, 'new', () => 'new'), START, 'the app has not been started since it writes this down');
});

function connector(t, file) {
  const c = spawn(process.execPath, ['claude-connector.mjs'], { cwd: ROOT, env: { ...process.env, DB_FILE: file, POSTER_OFFLINE: '1' } }); let out = '', err = ''; c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { err += d; });
  const gone = new Promise(r => c.once('exit', r)), stop = async () => { c.kill(); await gone; }; t.after(stop);
  return { gone, stop, err: () => err, out: () => out, async ask(id, method, params) { c.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); for (let i = 0; i < 400 && c.exitCode === null; i++) { const hit = out.split('\n').filter(Boolean).map(l => JSON.parse(l)).find(m => m.id === id); if (hit) return hit; await new Promise(r => setTimeout(r, 25)); } throw new Error('no answer: ' + err); } };
}
test('Claude\'s connection never changes the database. Until the app was started it lists the older tools\' actions and refuses to use them', async (t) => {
  const file = path.join(temp(), 'leads.db'), db = openDb(file); db.exec(layout('2026-12-25-before-news')); db.close(); const before = shape(file), c = connector(t, file);
  assert.equal((await c.ask(1, 'tools/list')).result.tools.length, OLD_ACTIONS.length);
  const r = (await c.ask(2, 'tools/call', { name: 'prospects_to_write', arguments: {} })).result; assert.equal(r.isError, true); assert.match(r.content[0].text, START); assert.deepEqual(shape(file), before);
  const now = openDb(file); now.exec('CREATE TABLE changed_by_the_app (a)'); now.close(); assert.equal(shape(file).length, before.length + 1, 'and it holds no lock');
});
test('opened before the app has made its changes, the connection tells Claude when more actions are there', async (t) => {
  const file = path.join(temp(), 'leads.db'), db = openDb(file); db.exec(layout('2026-12-25-before-news')); db.prepare(`INSERT INTO users (name,username,pass_hash,role) VALUES ('Demo Owner','demo-owner','x','owner')`).run(); db.close();
  const c = connector(t, file); assert.equal((await c.ask(1, 'tools/list')).result.tools.length, OLD_ACTIONS.length); assert.doesNotMatch(c.out(), /list_changed/);
  makeDb(file).close(); for (let i = 0; i < 200 && !/list_changed/.test(c.out()); i++) await new Promise(r => setTimeout(r, 50));
  assert.match(c.out(), /"method":"notifications\/tools\/list_changed"/); assert.equal((await c.ask(2, 'tools/list')).result.tools.length, OLD_ACTIONS.length + 14);
});
test('the connection notices an update while it is open', async (t) => {
  const file = path.join(temp(), 'leads.db'), db = makeDb(file), say = (v) => db.prepare(`INSERT INTO settings VALUES ('appVersion',?) ON CONFLICT DO UPDATE SET value_json=excluded.value_json`).run(JSON.stringify(v)); t.after(() => db.close()); say(codeVersion()); db.exec(`INSERT INTO users (name,username,pass_hash,role) VALUES ('Demo Owner','demo-owner','x','owner')`);
  const c = connector(t, file), use = async (id) => (await c.ask(id, 'tools/call', { name: 'businesses_to_write', arguments: {} })).result; assert.ok(!(await use(1)).isError);
  say('another'); assert.equal((await use(2)).isError, true); say(codeVersion()); assert.ok(!(await use(3)).isError);
});
test('a database from before Mailer is too old for the connection, which says so and stops', async (t) => {
  const file = path.join(temp(), 'leads.db'), db = openDb(file); db.exec(layout('2026-12-22-before-mailer')); db.close(); const c = connector(t, file); assert.equal(await c.gone, 1); assert.match(c.err(), /Start Socket once first/);
});

const backups = (app) => { const dir = path.join(app.dir, 'backups'); return fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /before-upgrade/.test(f)) : []; };
for (const name of ['2026-12-23-before-email-4', '2026-12-29-before-numbers']) test(`the real app brings ${name} up to date after a backup, and the connection then works`, async (t) => {
  const app = await startApp({ make: (db) => db.exec(layout(name)), seed: (db) => db.exec(`INSERT INTO gmaps_leads (key,name) VALUES ('k','Sample Old'); INSERT INTO users (name,username,pass_hash,role) VALUES ('Demo Owner','demo-owner','x','owner')`) }); t.after(() => app.stop());
  assert.equal(backups(app).length, 1); const copy = openDb(path.join(app.dir, 'backups', backups(app)[0])); assert.equal(pending(copy, TOOLS).length, new Set(TOOLS.flatMap(t => t.changes.map(c => `${t.id} ${c.n}`))).size, 'the copy is from before'); assert.equal(copy.prepare('SELECT name FROM gmaps_leads').get().name, 'Sample Old'); copy.close();
  app.open((db) => { assert.equal(pending(db, TOOLS).length, 0); assert.equal(JSON.parse(db.prepare(`SELECT value_json v FROM settings WHERE key='appVersion'`).get().v), codeVersion()); });
  const c = connector(t, app.file); let r; try { r = (await c.ask(1, 'tools/call', { name: 'businesses_to_write', arguments: {} })).result; } finally { await c.stop(); } assert.ok(!r.isError, r.content[0].text); // stopped before the app's folder is deleted
});
const start = (file) => spawnSync(process.execPath, ['server.mjs'], { cwd: ROOT, encoding: 'utf8', timeout: 20_000, env: { ...process.env, MAIL_OFF: '1', CHECKS_OFF: '1', PORT: '1', DB_FILE: file, ENV_FILE: file + '.env' } });
test('when a change breaks, the app says so in plain words, stops, and the database is as it was', (t) => {
  const dir = temp(), file = path.join(dir, 'leads.db'), db = openDb(file); db.exec(layout('2026-12-23-before-email-4')); db.exec('CREATE VIEW prospect_findings AS SELECT 1 AS prospect_id'); db.close(); const before = shape(file);
  const r = start(file); assert.equal(r.status, 1); assert.match(r.stderr, /nothing in it was changed/); assert.match(r.stderr, /prospector, change 1/); assert.deepEqual(shape(file), before); assert.equal(fs.readdirSync(path.join(dir, 'backups')).length, 1);
});
test('without room for the backup nothing is changed', (t) => {
  const dir = temp(), file = path.join(dir, 'leads.db'), db = openDb(file); db.exec(layout('2026-12-25-before-news')); db.close(); const before = shape(file); fs.writeFileSync(path.join(dir, 'backups'), 'a file where the folder should be');
  const r = start(file); assert.equal(r.status, 1); assert.match(r.stderr, /Couldn't save a backup/); assert.deepEqual(shape(file), before);
});
test('without room for the backup only the tool that needs it waits, and the app starts', async (t) => {
  const app = await startApp({ make: (db) => runChanges(db, TOOLS), seed: (db) => fs.writeFileSync(path.join(path.dirname(db.location()), 'backups'), 'a file'), env: { TOOLS_DIR: path.join(ROOT, 'test', 'fixtures', 'tools') } }); t.after(() => app.stop());
  assert.match(app.output(), /Adder couldn't start: Couldn't save a backup/); assert.equal((await app.req('/')).status, 200);
});
test('resetting a password never changes the structure either', (t) => {
  const file = path.join(temp(), 'leads.db'), db = openDb(file); db.exec(layout('2026-12-25-before-news')); db.close(); const before = shape(file);
  const r = spawnSync(process.execPath, ['outreach/reset-password.mjs', 'owner'], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, DB_FILE: file } }); assert.equal(r.status, 1); assert.match(r.stderr, /Start the app once first/); assert.deepEqual(shape(file), before);
});
test('a script that loads server.mjs gets an empty database, never the real one', (t) => {
  const file = path.join(temp(), 'leads.db'); const r = spawnSync(process.execPath, ['-e', `import('./server.mjs').then(m => { console.log(typeof m.extract); process.exit(0); })`], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, DB_FILE: file } }); assert.match(r.stdout, /function/, r.stderr); assert.equal(fs.existsSync(file), false);
});
