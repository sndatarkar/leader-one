// Starting Claude Code: what it gets, and what the app understands when it ends. Always a stand-in, never the real one.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findProgram, start, whyFailed } from '../base/agents/program.mjs';
import { makeBase } from '../base/base.mjs';
import { codeVersion } from '../base/version.mjs';
import { initOutreach } from '../outreach/db.mjs';
import { makeDb } from './helpers/outreach.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), FAKE = path.join(ROOT, 'test', 'helpers', 'fake-claude.mjs'), CONNECTOR = path.join(ROOT, 'claude-connector.mjs');
// A temporary folder of our own, with a space in its name: what a run leaves behind is seen at once
const TEMP = fs.mkdtempSync(path.join(os.tmpdir(), 'socket program ')); process.env.TEMP = process.env.TMP = process.env.TMPDIR = TEMP;
test.after(() => fs.rmSync(TEMP, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
const left = () => fs.readdirSync(TEMP).filter(f => f.startsWith('socket-agent-'));

let n = 0;
function database(calls = 2) {
  const file = path.join(TEMP, `leads ${++n}.db`), db = makeDb(file), O = initOutreach(db), b = makeBase(O), user = { id: 1, role: 'owner', active: 1 };
  db.prepare(`INSERT INTO users (id,username,name,pass_hash,role) VALUES (1,'owner','Sample Owner','x','owner')`).run(); O.setSetting('appVersion', codeVersion()); // as the app does when it starts
  for (let i = 1; i <= calls; i++) { const { id } = b.customers.add({ name: `Sample Clinic ${i}`, phone: `90000 ${20000 + i}`, tool: 'caller', brandId: 1, user }); b.next.add({ type: 'call', customerId: id, brandId: 1, fill: { why: 'They asked about a website' }, user }); }
  db.close(); return { file, notes: () => { const d = makeDb(file); try { return d.prepare('SELECT COUNT(*) n FROM call_notes').get().n; } finally { d.close(); } } };
}
const ASK = { model: 'sonnet', actions: ['calls_to_prepare', 'save_call_notes'], system: 'Say "yes" & <no> %PATH%', prompt: 'Prepare the calls.', connector: { command: process.execPath, args: [CONNECTOR], env: {} } };
const begin = (scene, d = {}, file = '') => start({ ...ASK, program: [process.execPath, FAKE, scene], connector: { ...ASK.connector, env: { DB_FILE: file, POSTER_OFFLINE: '1' } }, ...d });
const node = (code, d = {}) => start({ ...ASK, program: [process.execPath, '-e', code, '--'], ...d }); // a program of one line
const INIT = { type: 'system', subtype: 'init', apiKeySource: 'none' }, GOOD = { type: 'result', subtype: 'success', is_error: false, num_turns: 2, result: 'Saved all.' };
const says = (...lines) => node(`process.stdout.write(${JSON.stringify(lines.map(l => JSON.stringify(l) + '\n').join(''))})`);
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
async function gone(pids) { for (let i = 0; i < 100 && pids.some(alive); i++) await new Promise(r => setTimeout(r, 50)); assert.deepEqual(pids.filter(alive), []); }
const seen = () => { const s = { pids: [], refused: 0, onLine: (line, m) => { if (m?.subtype === 'fake') s.pids = m.pids; if (m?.message?.content?.[0]?.is_error) s.refused++; } }; return s; };

test('it gets no key and nothing of ours', async (t) => {
  const old = { ...process.env }; t.after(() => { for (const k of ['ANTHROPIC_API_KEY', 'CLAUDE_CODE_TEST', 'X_API_KEY', 'SMTP_PASS']) if (old[k] === undefined) delete process.env[k]; else process.env[k] = old[k]; });
  Object.assign(process.env, { ANTHROPIC_API_KEY: 'x', CLAUDE_CODE_TEST: 'x', X_API_KEY: 'x', SMTP_PASS: 'x' });
  const r = await begin('env').done; assert.equal(r.state, 'done', r.error); assert.doesNotMatch(r.said, /ANTHROPIC|CLAUDE|X_API|SMTP/);
  const { env, args } = JSON.parse(r.said), ours = ['PATH', 'SystemRoot', 'SystemDrive', 'ComSpec', 'PATHEXT', 'TEMP', 'TMP', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH', 'APPDATA', 'LOCALAPPDATA', 'ProgramFiles', 'ProgramData'], windows = ['LOGONSERVER', 'USERDOMAIN', 'USERNAME', 'WINDIR']; // Node adds these four itself
  assert.deepEqual(env.map(k => k.toUpperCase()).filter(k => ![...ours, ...windows].some(o => o.toUpperCase() === k)), []);
  assert.deepEqual(args, ['-p', '--restricted', '--strict-mcp-config', '--mcp-config', JSON.stringify({ mcpServers: { socket: { command: process.execPath, args: [CONNECTOR], env: { DB_FILE: '', POSTER_OFFLINE: '1' } } } }), '--tools', '', '--allowedTools', 'mcp__socket__calls_to_prepare,mcp__socket__save_call_notes',
    '--permission-mode', 'dontAsk', '--disable-slash-commands', '--no-session-persistence', '--model', 'sonnet', '--system-prompt', ASK.system, '--output-format', 'stream-json', '--verbose']);
});
test('the web is added only with web: true, and nothing else changes', async () => {
  const argsOf = async (d) => JSON.parse((await begin('env', d).done).said).args, plain = await argsOf({}), web = await argsOf({ web: true }); for (const odd of [false, 1, 'yes', null]) assert.deepEqual(await argsOf({ web: odd }), plain); const at = plain.indexOf('--tools');
  assert.equal(web[at + 1], 'WebSearch,WebFetch'); assert.equal(web[at + 3], `${plain[at + 3]},WebSearch,WebFetch`); assert.deepEqual(web.filter((_, i) => ![at + 1, at + 3].includes(i)), plain.filter((_, i) => ![at + 1, at + 3].includes(i)));
});
test('a whole run through the real connector, and a refused save does not fail it', async () => {
  for (const scene of ['works', 'foreign']) {
    const d = database(), s = seen(), r = await begin(scene, { onLine: s.onLine }, d.file).done;
    assert.deepEqual({ ...r, turns: 0 }, { ok: true, state: 'done', why: null, error: null, said: 'Saved 2 of 2.', turns: 0, tokens: 10 }); assert.equal(d.notes(), 2); assert.equal(s.refused, scene === 'foreign' ? 1 : 0);
    assert.equal(s.pids.length, 2); await gone(s.pids); assert.deepEqual(left(), []);
  }
});
for (const [scene, why] of [['signed-out', 'signed-out'], ['limit', 'limit'], ['key', 'key'], ['garbage', 'broken'], ['silent', 'broken']]) test(`${scene}: the run failed, and says why`, { timeout: 15_000 }, async () => {
  const began = Date.now(), r = await begin(scene).done; assert.deepEqual([r.ok, r.state, r.why], [false, 'failed', why]); assert.ok(r.error); assert.ok(Date.now() - began < 5000); assert.deepEqual(left(), []);
});
test('no connection: it is ended at the fifth try, and says offline', { timeout: 15_000 }, async () => {
  let tries = 0; const r = await begin('offline', { onLine: (line, m) => { if (m?.subtype === 'api_retry') tries++; } }).done; assert.deepEqual([r.ok, r.state, r.why], [false, 'failed', 'offline']); assert.ok(tries >= 5); assert.deepEqual(left(), []);
  const busy = await begin('overloaded').done; assert.deepEqual([busy.state, busy.why, busy.error], ['failed', 'offline', 'API Error: Repeated 529 Overloaded errors']);
});
test('which tries mean no connection: no answer, or a fault on their side, and nothing good since', async () => {
  const retry = (error_status) => ({ type: 'system', subtype: 'api_retry', attempt: 1, error_status }), bad = (result) => ({ ...GOOD, is_error: true, result }), word = { type: 'assistant', message: { model: 'claude-fake', content: [{ type: 'text', text: 'Hello' }] } };
  const why = async (...lines) => (await says(INIT, ...lines).done).why;
  assert.equal(await why(retry(null), bad('Anything')), 'offline'); assert.equal(await why(retry(500), bad('Anything')), 'offline'); assert.equal(await why(retry(null), word, bad('Anything')), 'broken', 'it was reached again'); assert.equal(await why(...Array(4).fill(retry(null)), word, retry(null), GOOD), null);
  assert.equal(await why(...Array(6).fill(retry(401)), bad('Failed to authenticate: OAuth token revoked')), 'signed-out'); assert.equal(await why(retry(null), retry(403), bad('Anything')), 'broken'); assert.equal(await why(...Array(6).fill(retry(429)), bad('Request rejected (429)')), 'limit'); assert.equal(await why(bad('API Error: overloaded')), 'broken', 'its words alone are never guessed at');
});
test('it dies after one save: failed, and the save stays', async () => {
  const d = database(), s = seen(), r = await begin('dies', { onLine: s.onLine }, d.file).done; assert.deepEqual([r.state, r.why], ['failed', 'broken']); assert.match(r.error, /exit code 1/); assert.equal(d.notes(), 1); await gone(s.pids);
});
test('a failed sign-in says success in subtype, so only is_error counts', () => assert.equal(whyFailed({ end: { is_error: true, subtype: 'success', result: 'Failed to authenticate: OAuth session expired and could not be refreshed' }, text: '' }), 'signed-out'));
test('why it failed comes from its own words, and is never guessed', () => {
  const why = (result, text = '') => whyFailed({ end: { is_error: true, result }, text });
  assert.equal(why("You've hit your limit · resets 3pm"), 'limit'); assert.equal(why('API Error: 500 Internal server error'), 'broken'); assert.equal(why(undefined), 'broken');
  assert.equal(whyFailed({ end: { is_error: true, subtype: 'error_during_execution', errors: ['Usage limit reached'] }, text: '' }), 'limit');
  assert.equal(whyFailed({ end: null, text: 'Claude usage limit reached' }), 'limit'); assert.equal(whyFailed({ end: null, text: 'FATAL ERROR: Reached heap limit Allocation failed' }), 'broken', "the PC's memory, not the plan"); assert.equal(whyFailed({ end: null, text: '' }), 'broken');
  assert.equal(why('API Error: 500', 'a warning about some limit'), 'broken', 'it said what was wrong, so a warning beside it says nothing');
});
test("words about a customer are not the error's own", async () => {
  const words = 'I saved Sample No Limits Gym, not logged in', claude = { type: 'assistant', message: { model: 'claude-fake', content: [{ type: 'text', text: words }] } };
  const r = await says(INIT, claude, { ...GOOD, is_error: true, result: words }).done; assert.deepEqual([r.state, r.why, r.said], ['failed', 'broken', words]);
  const good = await says(INIT, { type: 'rate_limit_event', rate_limit_info: { status: 'rejected' } }, { ...GOOD, result: words }).done; assert.deepEqual([good.ok, good.why, good.said], [true, null, words], 'a good run may mention a limit, or have waited for one');
});
test('half a number or address never stays where a long text is cut', async () => {
  const long = (n, tail) => `${'word '.repeat(80)}`.slice(0, n) + tail; // the cut at 300 letters falls into the tail
  for (const tail of ['90000 12345 is their number', 'asha.sample@example.com is theirs']) for (const n of [285, 290, 295]) {
    const text = long(n, ' ' + tail), r = await says(INIT, { ...GOOD, is_error: true, result: text }).done; assert.ok(r.error.length <= 300); assert.doesNotMatch(r.error, /9000|asha/, r.error.slice(-40));
    const err = await node(`console.error(${JSON.stringify(text)}); process.exitCode = 3`).done; assert.doesNotMatch(err.error, /9000|asha/);
  }
  const said = await says(INIT, { ...GOOD, result: 'word '.repeat(399) + '90000 12345' }).done; assert.doesNotMatch(said.said, /9000/); assert.ok(said.said.length <= 2000);
});
test('without a checked sign-in no run is good', async () => {
  const r = await says(GOOD).done; assert.deepEqual([r.ok, r.state, r.why], [false, 'failed', 'broken']);
  const { apiKeySource, ...none } = INIT; assert.equal((await says(none, GOOD).done).why, 'key'); assert.equal((await says(INIT, { ...INIT, apiKeySource: 'x' }, GOOD).done).why, 'key');
});
test('time is up: it is ended, and so is its connector', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); // the 15 minutes pass when the connector is there, however slow the PC is
  const s = seen(), onLine = (line, m) => { s.onLine(line, m); if (m?.subtype === 'init') { t.mock.timers.tick(15 * 60_000); t.mock.timers.reset(); } };
  const r = await begin('hangs', { onLine }, database(0).file).done; assert.deepEqual([r.ok, r.state, r.why], [false, 'stopped', 'time']); assert.equal(s.pids.length, 2); await gone(s.pids); assert.deepEqual(left(), []);
});
test('stop() ends it at once, while its connector is starting and while it is connected', async () => {
  for (const moment of ['fake', 'init']) {
    const s = seen(), run = begin('hangs', { onLine: (line, m) => { s.onLine(line, m); if (m?.subtype === moment) run.stop(); } }, database(0).file), r = await run.done;
    assert.deepEqual([r.ok, r.state, r.why], [false, 'stopped', null]); assert.equal(s.pids.length, 2); await gone(s.pids); assert.deepEqual(left(), []); run.stop(); // too late, and harmless
  }
});
// Ends well, and something it started prints one more line once it is gone
const lastLine = (line, d) => node(`const c = require('child_process').spawn(process.execPath, ['-e', ${JSON.stringify(`console.error('ready'); const t = setInterval(() => { try { process.kill(process.ppid, 0); } catch { clearInterval(t); setTimeout(() => console.log(${JSON.stringify(JSON.stringify(line))}), 400); } }, 5)`)}], { stdio: ['ignore', 'inherit', 'pipe'], detached: true, windowsHide: true });
  c.stderr.once('data', () => process.stdout.write(${JSON.stringify([INIT, GOOD].map(l => JSON.stringify(l) + '\n').join(''))}, () => process.exit(0)))`, d);
test('a key that is read after its end still decides, and a stop() after its end does not', async () => {
  const key = await lastLine({ ...INIT, apiKeySource: 'x' }).done; assert.deepEqual([key.ok, key.state, key.why], [false, 'failed', 'key']);
  let late = 0; const run = lastLine({ type: 'late' }, { onLine: (line, m) => { if (m?.type === 'late') { late++; run.stop(); } } }), r = await run.done; assert.equal(late, 1); assert.deepEqual([r.ok, r.state, r.why], [true, 'done', null]);
  const pressed = node(`console.log(${JSON.stringify(JSON.stringify({ ...INIT, apiKeySource: 'x' }))})`, { onLine: () => pressed.stop() }); assert.equal((await pressed.done).why, 'key', 'also when someone stops it in that moment');
});
test('a fault after the start ends the program before the run is over', async () => {
  const r = await node('setInterval(() => {}, 1000)', { prompt: 5 }).done; assert.deepEqual([r.ok, r.state, r.why], [false, 'failed', 'broken']); assert.match(r.error, /string/); assert.deepEqual(left(), [], 'a program that still runs would hold its folder');
});
test('a failed sign-in is known whichever model its words came from', async () => {
  const text = 'Failed to authenticate: OAuth session expired and could not be refreshed', r = await says(INIT, { type: 'assistant', message: { model: 'claude-fake', content: [{ type: 'text', text }] } }, { ...GOOD, is_error: true, result: text }).done;
  assert.deepEqual([r.state, r.why, r.error], ['failed', 'signed-out', text]);
});
test('stop() before it said anything', async () => {
  const run = begin('hangs'); run.stop(); const r = await run.done; assert.deepEqual([r.ok, r.state, r.why, r.said], [false, 'stopped', null, null]); assert.deepEqual(left(), []);
});
test('the real lines of task 1 are read', async () => {
  const r = await node(`process.stdout.write(fs.readFileSync(${JSON.stringify(path.join(ROOT, 'test', 'fixtures', 'agents', 'good.ndjson'))}))`).done;
  assert.deepEqual(r, { ok: true, state: 'done', why: null, error: null, said: '(one sentence about what was saved)', turns: 4, tokens: 27175 });
});
test('no program, or one that is not there', async () => {
  const none = start({ ...ASK, program: null }); none.stop(); assert.deepEqual([(await none.done).state, (await none.done).why], ['failed', 'missing']); assert.deepEqual(left(), []);
  const r = await start({ ...ASK, program: [path.join(TEMP, 'claude.exe')] }).done; assert.deepEqual([r.state, r.why], ['failed', 'missing']);
  const odd = await start({ ...ASK, program: ['a\0b'] }).done; assert.deepEqual([odd.state, odd.why], ['failed', 'broken'], 'spawn itself throws'); assert.deepEqual(left(), []);
  process.env.TEMP = process.env.TMPDIR = path.join(TEMP, 'not there'); try { assert.equal((await begin('silent').done).why, 'broken', 'no folder to start in is another fault'); } finally { process.env.TEMP = process.env.TMPDIR = TEMP; }
});
test('a program in a folder with spaces', async () => {
  const dir = path.join(TEMP, 'a folder'), file = path.join(dir, 'my claude.mjs'); fs.mkdirSync(dir); fs.copyFileSync(FAKE, file); const d = database(1);
  const r = await start({ ...ASK, program: [process.execPath, file, 'works'], connector: { ...ASK.connector, env: { DB_FILE: d.file, POSTER_OFFLINE: '1' } } }).done; assert.equal(r.said, 'Saved 1 of 1.'); assert.equal(d.notes(), 1);
});
test('it never waits for a prompt to be read, and is not upset by endless lines or a long error', async () => {
  const quick = await node(`process.stdin.destroy(); console.error('x'.repeat(5000)); process.exitCode = 3`, { prompt: 'x'.repeat(5_000_000) }).done; assert.deepEqual([quick.state, quick.why, quick.error], ['failed', 'broken', 'x'.repeat(300)]);
  const long = await node(`for (let i = 0; i < 6; i++) process.stdout.write('x'.repeat(1_000_000)); process.stdout.write(${JSON.stringify('\n' + JSON.stringify(INIT) + '\n' + JSON.stringify({ ...GOOD, result: 'y'.repeat(9000) }))})`).done; assert.equal(long.ok, true, 'the last line has no end'); assert.equal(long.said.length, 2000);
});
test('something it left behind holds its output and its folder: the run still ends, and stays good', { timeout: 30_000 }, async () => {
  let pid; const r = await node(`const c = require('child_process').spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'inherit', detached: true, windowsHide: true }); c.unref();
    console.log(JSON.stringify({ pid: c.pid })); console.log(${JSON.stringify(JSON.stringify(INIT))}); console.log(${JSON.stringify(JSON.stringify(GOOD))})`, { onLine: (line, m) => { pid ??= m.pid; } }).done;
  try { assert.equal(alive(pid), true); assert.equal(r.ok, true); } finally { process.kill(pid); await gone([pid]); for (const d of left()) fs.rmSync(path.join(TEMP, d), { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); }
});
test('after a run nothing keeps the app alive', async () => {
  const code = `import { start } from './base/agents/program.mjs'; await start({ program: [process.execPath, ${JSON.stringify(FAKE)}, 'silent'], model: 'x', actions: [], system: 'x', prompt: 'x', connector: {} }).done; console.log('over')`;
  const c = spawn(process.execPath, ['--input-type=module', '-e', code], { cwd: ROOT, timeout: 10_000 }); let out = ''; c.stdout.on('data', d => { out += d; }); assert.equal(await new Promise(r => c.once('exit', r)), 0); assert.match(out, /over/);
});
test('the program is found in three places, and is never a .cmd', () => {
  const env = { PATH: ['relative', '', 'C:\\one', 'C:\\two dirs'].join(path.delimiter), USERPROFILE: 'C:\\Users\\sample', APPDATA: 'C:\\Users\\sample\\AppData\\Roaming' }, looked = [], find = (...there) => findProgram(env, (f) => { looked.push(f); return there.includes(f); });
  const local = 'C:\\Users\\sample\\.local\\bin\\claude.exe', npm = 'C:\\Users\\sample\\AppData\\Roaming\\npm\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe';
  assert.equal(find('C:\\two dirs\\claude.exe', local, npm), 'C:\\two dirs\\claude.exe'); assert.equal(find(local, npm), local); assert.equal(find(npm), npm); assert.equal(find('C:\\one\\claude.cmd', 'relative\\claude.exe'), null);
  assert.ok(looked.every(f => path.isAbsolute(f) && f.endsWith('\\claude.exe'))); assert.equal(findProgram({}, () => true), null);
});

// ---------- no test can start the real Claude ----------
test('with AGENTS_OFF=1, or inside node --test, there is no Claude Code to find', () => {
  const env = { PATH: 'C:\\one' }, yes = () => true; assert.equal(findProgram({ ...env, AGENTS_OFF: '', NODE_TEST_CONTEXT: '' }, yes), 'C:\\one\\claude.exe'); for (const more of [{ AGENTS_OFF: '1' }, { NODE_TEST_CONTEXT: 'child-v8' }]) assert.equal(findProgram({ ...env, ...more }, yes), null);
});
// The only claude.exe that anything here can find is a text file, so nothing could start, also if the safeguard were gone
test('a test finds no Claude Code, and neither does the app it starts. Another program does', { timeout: 60_000 }, () => {
  const dir = fs.mkdtempSync(path.join(TEMP, 'guard ')), exe = path.join(dir, 'claude.exe'), out = path.join(dir, 'out.json'), probe = path.join(dir, 'probe.mjs'), url = (...p) => pathToFileURL(path.join(ROOT, ...p)).href; fs.writeFileSync(exe, 'A stand-in');
  fs.writeFileSync(probe, `import fs from 'node:fs'; import { findProgram } from '${url('base', 'agents', 'program.mjs')}'; if (process.argv[1]?.endsWith('server.mjs')) fs.writeFileSync(process.env.PROBE, String(findProgram()));`);
  const code = `import fs from 'node:fs'; import { spawnSync } from 'node:child_process'; import { findProgram } from '${url('base', 'agents', 'program.mjs')}'; import { startApp } from '${url('test', 'helpers', 'server.mjs')}';
    const own = findProgram(), child = spawnSync(process.execPath, ['-p', 'process.env.NODE_TEST_CONTEXT ?? ""'], { encoding: 'utf8' }).stdout.trim(), saw = process.env.PROBE;
    const app = await startApp({ env: { PRACTICE: '1', AGENTS_OFF: '', NODE_OPTIONS: '--import=${pathToFileURL(probe).href}' } }); await app.stop(); fs.writeFileSync(${JSON.stringify(out)}, JSON.stringify({ own, child, app: fs.readFileSync(saw, 'utf8') }));`;
  for (const name of ['sample.test.mjs', 'sample.mjs']) fs.writeFileSync(path.join(dir, name), code);
  const env = { ...process.env, PROBE: path.join(dir, 'probe.txt') }; for (const k of Object.keys(env)) if (/^(node_test_context|agents_off|agent_program)$/i.test(k)) delete env[k]; else if (/^(path|userprofile|appdata)$/i.test(k)) env[k] = dir;
  const ask = (...args) => { fs.rmSync(out, { force: true }); const r = spawnSync(process.execPath, args.map(a => (a.startsWith('--') ? a : path.join(dir, a))), { env, encoding: 'utf8' }); assert.ok(fs.existsSync(out), r.stdout + r.stderr); return JSON.parse(fs.readFileSync(out, 'utf8')); };
  const runner = ask('--test', 'sample.test.mjs'); assert.ok(runner.child, 'this version of Node no longer tells a program that it was started by a test, so findProgram() needs another sign'); assert.deepEqual([runner.own, runner.app], [null, 'null'], 'node --test');
  const direct = ask('sample.test.mjs'); assert.deepEqual([direct.own, direct.app], [null, 'null'], 'node x.test.mjs');
  assert.equal(ask('sample.mjs').own, exe, 'no test');
});
