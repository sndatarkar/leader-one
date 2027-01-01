// What Claude can reach while it works as an agent: the things of its own run, through the real connection, and nothing else.
// The tool is made up. It trusts Claude on purpose, so what is refused here is refused by the lock and not by the tool.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { claim, end } from '../base/agents/runs.mjs';
import { makeBase } from '../base/base.mjs';
import { NAME } from '../base/name.mjs';
import { changeTools, findTools, makeTools } from '../base/tools.mjs';
import { codeVersion } from '../base/version.mjs';
import { initOutreach } from '../outreach/db.mjs';
import { makeDb } from './helpers/outreach.mjs';

const ROOT = path.join(import.meta.dirname, '..'), MINUTE = 60_000, TEMP = fs.mkdtempSync(path.join(os.tmpdir(), 'agents-connector-')), DIR = path.join(TEMP, 'tools');
const FOREIGN = 'This is not part of your work. Leave it out.', ENDED = 'This run has ended. Stop now.', HELD = 'An agent is working on this one. Try again in a few minutes.', DONE = 'This one is saved already. Leave it out.', GONE = 'This parcel is not on the list any more. Leave it out.';
const PACKER = `
const TEAM = { id: -1, role: 'gtm_engineer', active: 1 }, schema = { type: 'object', properties: {} };
const about = (a) => { if (a.odd === 'throws') throw new Error('odd'); return a.odd === 'promise' ? Promise.reject(new Error('odd')) : a.odd === 'number' ? 5 : a.odd === 'null' ? null : a.odd === 'set' ? { toString: () => 'parcel:1' } : 'parcel:' + a.id; };
export default { id: 'packer', name: 'Packer', group: 'keep', job: 'Packs', access: 'team', needs: [], takes: [],
  changes: [{ n: 1, name: 'parcels', up(db) { db.exec('CREATE TABLE packer_parcels (id INTEGER PRIMARY KEY, customer_id INTEGER, done INTEGER NOT NULL DEFAULT 0); CREATE TABLE packer_notes (parcel_id INTEGER, words TEXT)'); } }],
  start(b) {
    const { db, customers } = b, write = (id, words) => db.prepare('INSERT INTO packer_notes VALUES (?,?)').run(id, words), told = (task) => ({ runId: task.runId, refs: task.refs && [...task.refs], taken: [...task.taken] });
    const open = () => db.prepare('SELECT * FROM packer_parcels WHERE done=0 ORDER BY id').all().filter(p => !customers.get(p.customer_id, TEAM)?.never);
    const list = (args, task) => ({ parcels: open().map(p => p.id).filter(id => (task.refs ? task.refs.has('parcel:' + id) : !task.taken.has('parcel:' + id))), task: told(task) });
    const save = ({ id, words = 'Sample words' }, task) => {
      write(Number(id), words); // before it looks, so a refusal has something to take back
      if (!open().some(p => p.id === Number(id))) return { error: '${GONE}' };
      if (words === 'commits') { db.exec('COMMIT'); return { error: 'An ordinary reason' }; }
      if (words === 'throws') throw new Error('secret detail'); if (words === 'wrong') return { error: 'Leave out 90000 12345. ' + 'x'.repeat(900) };
      return words === 'silent' ? undefined : { ok: true, saved: Number(id), task: told(task) };
    };
    const action = (name, run) => ({ name, description: 'Tries ' + name, inputSchema: schema, run }), says = ['parcel', 'parcels'], work = () => [];
    return { today: () => [], routes: [], jobs: [], agent: { job: 'Packs parcels', kinds: [
      { id: 'parcel', says, most: 5, list: 'parcels_to_pack', uses: { read_parcel: (a) => (a.all ? null : about(a)) }, saves: { save_parcel: about }, work },
      { id: 'label', says, most: 5, list: 'labels_to_write', uses: {}, saves: { save_label: about }, work },
      { id: 'slow', says, most: 5, list: 'parcels_to_pack', uses: {}, saves: { save_slow: about, save_parcel: about }, work },
      { id: 'quick-slow', says, most: 5, list: 'parcels_to_pack', uses: {}, saves: { save_thenable: about }, work }] },
    claude: [action('parcels_to_pack', list), action('labels_to_write', list), action('save_parcel', save), action('save_label', save), action('forget_parcels', () => { db.exec('DELETE FROM packer_parcels'); }),
      action('read_parcel', async (a, task) => { await new Promise(r => setTimeout(r, 20)); if (a.slowly) { write(a.id, 'reading'); while (db.prepare("SELECT 1 FROM agent_runs WHERE state='running'").get()) await new Promise(r => setTimeout(r, 20)); } return { read: a.id ?? 'all', task: told(task) }; }),
      action('save_slow', async ({ id }) => { write(id, 'before'); await new Promise(r => setTimeout(r, 30)); write(id, 'after'); return { ok: true, slow: id }; }),
      action('save_thenable', ({ id }) => { write(id, 'then'); return { then(yes) { yes({ ok: true }); } }; })] };
  } };`;
const PLAIN = `export default { id: 'plain', name: 'Plain', group: 'keep', job: 'Has no agent', access: 'team', needs: [], takes: [], changes: [],
  start: ({ db }) => ({ today: () => [], routes: [], jobs: [], claude: [{ name: 'plain_save', description: 'Saves', inputSchema: { type: 'object' }, run: async (a, task) => ({ got: a, task: { runId: task.runId, refs: task.refs, taken: [...task.taken] }, open: db.isTransaction }) }] }) };`;
before(() => { for (const [id, text] of [['packer', PACKER], ['plain', PLAIN]]) { fs.mkdirSync(path.join(DIR, id), { recursive: true }); fs.writeFileSync(path.join(DIR, id, 'tool.mjs'), text); } });
after(() => fs.rmSync(TEMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));

// The app's side of one database, with parcels 1 to 6. connect(run): the real connection, as Claude Code starts it
let files = 0;
async function office(t) {
  const file = path.join(TEMP, `${++files}.db`), db = makeDb(file), found = await findTools(DIR); changeTools(db, found); assert.deepEqual(found.map(f => f.why), [null, null]);
  const O = initOutreach(db), b = makeBase(O), owner = { id: 1, role: 'owner', active: 1, name: 'Sample Owner' }, ids = []; db.exec(`INSERT INTO users (id,username,name,pass_hash,role) VALUES (1,'sample','Sample Owner','x','owner')`); O.setSetting('appVersion', codeVersion());
  for (let n = 1; n <= 6; n++) { ids.push(b.customers.add({ name: `Sample Shop ${n}`, phone: `90000 1000${n}`, tool: 'packer', user: owner, brandId: 1 }).id); db.prepare('INSERT INTO packer_parcels (id,customer_id) VALUES (?,?)').run(n, ids[n - 1]); }
  const open = []; t.after(async () => { for (const c of open) { c.child.kill(); await c.gone; } db.close(); });
  const take = (refs, { kind = 'parcel', tool = 'packer', ago = 0 } = {}) => claim({ ...b, now: () => Date.now() - ago }, { tool, kind, refs: refs.map(n => `parcel:${n}`) }).id;
  function connect(run) {
    const env = { ...process.env, DB_FILE: file, TOOLS_DIR: DIR, POSTER_OFFLINE: '1' }; delete env.AGENT_RUN; if (run !== undefined) env.AGENT_RUN = String(run);
    const child = spawn(process.execPath, ['claude-connector.mjs'], { cwd: ROOT, env, windowsHide: true }), gone = new Promise(r => child.once('exit', r)), waiting = new Map(); let n = 0, err = ''; child.stderr.on('data', d => { err += d; }); open.push({ child, gone });
    readline.createInterface({ input: child.stdout }).on('line', (l) => { const m = JSON.parse(l); waiting.get(m.id)?.(m); });
    const ask = (method, params) => new Promise((yes, no) => { const id = ++n, late = setTimeout(() => no(new Error(`no answer\n${err}`)), 20_000); waiting.set(id, (m) => { clearTimeout(late); yes(m); }); child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
    const call = async (name, args = {}) => { const m = await ask('tools/call', { name, arguments: args }); if (m.error) return m.error.message; const r = JSON.parse(m.result.content[0].text); assert.equal(m.result.isError, !!r.error); return r; };
    return { ask, call, names: async () => (await ask('tools/list')).result.tools.map(x => x.name), said: () => err };
  }
  const notes = () => db.prepare('SELECT parcel_id id, words FROM packer_notes ORDER BY rowid').all().map(r => `${r.id} ${r.words}`), things = (run) => db.prepare('SELECT ref, state, note FROM agent_work WHERE run_id=? ORDER BY rowid').all(run).map(r => ({ ...r }));
  return { db, O, b, owner, ids, take, connect, notes, things };
}

test('a run sees the actions of its kind, and nothing of other kinds or tools', async (t) => {
  const w = await office(t), run = w.take([1, 2]), c = w.connect(run); assert.equal((await c.ask('initialize', {})).result.instructions, `You work on one task for ${NAME}. Use the actions you have, then stop.`);
  assert.deepEqual(await c.names(), ['parcels_to_pack', 'save_parcel', 'read_parcel', 'ask_person']); assert.deepEqual(await c.call('parcels_to_pack'), { parcels: [1, 2], task: { runId: run, refs: ['parcel:1', 'parcel:2'], taken: [] } });
  for (const name of ['labels_to_write', 'save_label', 'save_slow', 'forget_parcels', 'plain_save', 'nothing', 'constructor', ['save_parcel'], undefined]) assert.equal(await c.call(name, { id: 1 }), 'Unknown tool', String(name));
  assert.deepEqual(w.notes(), []); assert.equal(w.db.prepare('SELECT COUNT(*) n FROM packer_parcels').get().n, 6);
});
test('two things are saved one after the other, each once', async (t) => {
  const w = await office(t), run = w.take([1, 2]), c = w.connect(run); assert.deepEqual(await c.call('save_parcel', { id: 1 }), { ok: true, saved: 1, task: { runId: run, refs: ['parcel:1', 'parcel:2'], taken: [] } });
  assert.deepEqual(await c.call('save_parcel', { id: 1, words: 'again' }), { error: DONE }); assert.deepEqual(await c.call('save_parcel', { id: 2, words: 'silent' }), { ok: true });
  assert.deepEqual(w.notes(), ['1 Sample words', '2 silent']); assert.deepEqual(w.things(run), [{ ref: 'parcel:1', state: 'saved', note: null }, { ref: 'parcel:2', state: 'saved', note: null }]);
});
test('any other id is refused, also one that exists, and so is anything that is not an id', async (t) => {
  const w = await office(t), run = w.take([1, 2]), c = w.connect(run);
  for (const args of [{ id: 3 }, { id: 99 }, { id: '1 ' }, { id: ' 1' }, { id: '01' }, { id: 1.5 }, { id: [1, 2] }, { id: [3] }, { id: { toString: 'parcel:1' } }, { id: {} }, { id: null }, { id: '1 OR 1' }, {}, [], 'x', null, { id: 1, odd: 'throws' }, { id: 1, odd: 'promise' }, { id: 1, odd: 'number' }, { id: 1, odd: 'set' }, { id: 1, odd: 'null' }]) assert.deepEqual(await c.call('save_parcel', args), { error: FOREIGN }, JSON.stringify(args));
  for (const args of [{ id: 3 }, {}, { odd: 'throws' }, { odd: 'promise' }, { odd: 'number' }]) assert.deepEqual(await c.call('read_parcel', args), { error: FOREIGN }, JSON.stringify(args));
  assert.equal((await c.call('read_parcel', { id: 2 })).read, 2); assert.equal((await c.call('read_parcel', { all: true })).read, 'all', 'not about one thing');
  assert.deepEqual(w.notes(), []); assert.ok(w.things(run).every(x => x.state === 'taken' && x.note === null)); assert.equal((await c.call('save_parcel', { id: 1 })).ok, true, 'and its own still goes');
});
test('a stopped run saves nothing, and is told to stop whatever it asks', async (t) => {
  const w = await office(t), run = w.take([1, 2]), c = w.connect(run); assert.deepEqual((await c.call('parcels_to_pack')).parcels, [1, 2]); assert.equal(end(w.b, run, { state: 'stopped', back: true }), true);
  for (const [name, args] of [['save_parcel', { id: 1 }], ['parcels_to_pack'], ['read_parcel', { id: 1 }], ['read_parcel', { all: true }], ['save_parcel', { id: 3 }]]) assert.deepEqual(await c.call(name, args), { error: ENDED }, name);
  assert.deepEqual(await c.names(), []); assert.deepEqual(w.notes(), []); assert.deepEqual(w.things(run).map(x => x.state), ['back', 'back']);
  const next = w.take([1]); assert.deepEqual(await c.call('save_parcel', { id: 1 }), { error: ENDED }, 'also when the next run has it'); assert.equal((await w.connect(next).call('save_parcel', { id: 1 })).ok, true);
});
test('stopped while it reads: it hears nothing of what was read', async (t) => {
  const w = await office(t), run = w.take([1]), c = w.connect(run), reading = c.call('read_parcel', { id: 1, slowly: true }); for (let i = 0; i < 400 && !w.notes().length; i++) await new Promise(r => setTimeout(r, 25));
  assert.deepEqual(w.notes(), ['1 reading']); end(w.b, run, { state: 'stopped', back: true }); assert.deepEqual(await reading, { error: ENDED });
});
test('a save that commits by itself and then refuses is a fault, not a refusal', async (t) => {
  const w = await office(t), run = w.take([1]), c = w.connect(run); assert.match((await c.call('save_parcel', { id: 1, words: 'commits' })).error, /had a problem/); assert.match(c.said(), /save_parcel may not save or undo by itself/); assert.deepEqual(w.things(run), [{ ref: 'parcel:1', state: 'taken', note: null }]);
});
test('a run older than 15 minutes is over, before anyone wrote that down', async (t) => {
  const w = await office(t), run = w.take([1], { ago: 15 * MINUTE + 1 }), c = w.connect(run); assert.deepEqual(await c.names(), []); assert.deepEqual(await c.call('save_parcel', { id: 1 }), { error: ENDED }); assert.deepEqual(w.notes(), []);
});
test('a run number that does not exist gives no actions, and never the open connection', async (t) => {
  const w = await office(t); w.take([1]); // run 1 is going
  for (const run of [999, 'x', '1.5', '-1', '0', ' ', '1 ', '01', '1e0', '9'.repeat(30)]) { const c = w.connect(run); assert.deepEqual(await c.names(), [], `"${run}"`); assert.deepEqual(await c.call('save_parcel', { id: 1 }), { error: ENDED }, `"${run}"`); assert.deepEqual(await c.call('plain_save'), { error: ENDED }); }
  assert.ok((await w.connect('').names()).includes('plain_save'), 'an empty one is no run'); assert.deepEqual(w.notes(), []);
});
test('a kind or a tool that is gone, or switched off, gives no actions', async (t) => {
  const w = await office(t), run = w.take([1], { kind: 'gone' }); let c = w.connect(run); assert.deepEqual(await c.names(), []); assert.equal(await c.call('save_parcel', { id: 1 }), 'Unknown tool'); end(w.b, run, { state: 'stopped' });
  const other = w.take([1], { tool: 'plain' }); c = w.connect(other); assert.deepEqual(await c.names(), []); assert.equal(await c.call('plain_save'), 'Unknown tool'); end(w.b, other, { state: 'stopped' });
  c = w.connect(w.take([1])); assert.equal((await c.names()).length, 4); w.O.setSetting('toolsOff', ['packer']); assert.deepEqual(await c.names(), []); assert.equal(await c.call('save_parcel', { id: 1 }), 'Unknown tool'); assert.deepEqual(w.notes(), []);
  w.O.setSetting('toolsOff', []); w.db.exec('UPDATE users SET active=0'); assert.deepEqual(await c.names(), [], 'no owner is active');
});
test('saved and marked as saved together', async (t) => {
  const w = await office(t), run = w.take([1, 2]), c = w.connect(run); w.db.exec(`CREATE TRIGGER no_mark BEFORE UPDATE ON agent_work BEGIN SELECT RAISE(ABORT, 'no mark'); END`);
  assert.match((await c.call('save_parcel', { id: 1 })).error, /had a problem/); assert.deepEqual(w.notes(), []); assert.match((await c.call('save_parcel', { id: 2, words: 'wrong' })).error, /^Leave out/, 'a reason that can not be kept still reaches Claude');
  w.db.exec('DROP TRIGGER no_mark'); assert.match((await c.call('save_parcel', { id: 1, words: 'throws' })).error, /had a problem/); assert.deepEqual(w.notes(), []); assert.equal((await c.call('save_parcel', { id: 1 })).ok, true); assert.deepEqual(w.notes(), ['1 Sample words']);
});
test('a refused save keeps nothing but its reason, without numbers and not too long', async (t) => {
  const w = await office(t), run = w.take([1]), c = w.connect(run); assert.match((await c.call('save_parcel', { id: 1, words: 'wrong' })).error, /^Leave out 90000 12345/); assert.deepEqual(w.notes(), []);
  const [x] = w.things(run); assert.equal(x.state, 'taken'); assert.match(x.note, /^Leave out \[phone\]\. x+$/); assert.equal(x.note.length, 300); assert.equal((await c.call('save_parcel', { id: 1 })).ok, true, 'it may try again');
});
test('Never contact in the middle: refused, and the next one is saved', async (t) => {
  const w = await office(t), run = w.take([1, 2]), c = w.connect(run); await c.call('parcels_to_pack'); w.b.dnc.block(w.ids[0], 'They said no', w.owner);
  assert.deepEqual(await c.call('save_parcel', { id: 1 }), { error: GONE }); assert.equal((await c.call('save_parcel', { id: 2 })).ok, true); assert.deepEqual(w.notes(), ['2 Sample words']); assert.deepEqual(w.things(run), [{ ref: 'parcel:1', state: 'taken', note: GONE }, { ref: 'parcel:2', state: 'saved', note: null }]);
});
test('it was done meanwhile: left with that reason, and no failed run', async (t) => {
  const w = await office(t), run = w.take([1, 2]), c = w.connect(run); await c.call('parcels_to_pack'); w.db.exec('UPDATE packer_parcels SET done=1 WHERE id=1');
  assert.deepEqual(await c.call('save_parcel', { id: 1 }), { error: GONE }); assert.equal((await c.call('save_parcel', { id: 2 })).ok, true); end(w.b, run, { state: 'done' });
  assert.deepEqual(w.things(run), [{ ref: 'parcel:1', state: 'left', note: GONE }, { ref: 'parcel:2', state: 'saved', note: null }]); assert.equal(w.db.prepare('SELECT state FROM agent_runs WHERE id=?').get(run).state, 'done');
});
test('a save that gives a promise is refused, and nothing it writes is kept, also later', async (t) => {
  const w = await office(t); let run = w.take([1, 2], { kind: 'slow' }), c = w.connect(run); assert.match((await c.call('save_slow', { id: 1 })).error, /had a problem/); await new Promise(r => setTimeout(r, 200)); assert.deepEqual(w.notes(), []); assert.match(c.said(), /save_slow must finish at once/);
  assert.ok((await c.call('save_parcel', { id: 2 })).error); assert.deepEqual(w.notes(), []); assert.deepEqual(w.things(run).map(x => x.state), ['taken', 'taken']); end(w.b, run, { state: 'stopped' });
  c = w.connect(w.take([1], { kind: 'quick-slow' })); assert.match((await c.call('save_thenable', { id: 1 })).error, /had a problem/); await c.names(); assert.deepEqual(w.notes(), []);
});
test('the Claude app does not list or save what an agent has taken', async (t) => {
  const w = await office(t), run = w.take([1]), c = w.connect(); assert.deepEqual(await c.call('parcels_to_pack'), { parcels: [2, 3, 4, 5, 6], task: { runId: null, refs: null, taken: ['parcel:1'] } });
  for (const name of ['save_parcel', 'save_label', 'save_slow']) assert.deepEqual(await c.call(name, { id: 1 }), { error: HELD }, name); assert.deepEqual(w.notes(), []); assert.equal((await c.call('read_parcel', { id: 1 })).read, 1, 'reading is free');
  assert.equal((await c.call('save_parcel', { id: 2 })).ok, true); end(w.b, run, { state: 'done' }); assert.deepEqual(await c.call('save_parcel', { id: 1 }), { ok: true, saved: 1, task: { runId: null, refs: null, taken: [] } }); assert.deepEqual(w.notes(), ['2 Sample words', '1 Sample words']);
});
test('without AGENT_RUN all names and answers are as before', async (t) => {
  const w = await office(t), c = w.connect(); w.take([1]); const { instructions } = (await c.ask('initialize', {})).result; assert.match(instructions, /was called Leader-One before.*start with calls_to_prepare\.$/);
  assert.deepEqual(await c.names(), ['parcels_to_pack', 'labels_to_write', 'save_parcel', 'save_label', 'forget_parcels', 'read_parcel', 'save_slow', 'save_thenable', 'plain_save']);
  assert.deepEqual(await c.call('save_slow', { id: 2 }), { ok: true, slow: 2 }); assert.deepEqual(w.notes(), ['2 before', '2 after']); assert.deepEqual(await c.call('plain_save', { a: 1 }), { got: { a: 1 }, task: { runId: null, refs: null, taken: [] }, open: false });
  for (const odd of ['throws', 'promise', 'number', 'null', 'set']) assert.equal((await c.call('save_parcel', { id: 3, odd })).ok, true, `${odd}: an unsound answer changes nothing`); assert.deepEqual(await c.call('save_parcel', { id: 99 }), { error: GONE }); assert.match((await c.call('save_parcel', { id: 4, words: 'throws' })).error, /had a problem/);
  assert.deepEqual(await c.call('forget_parcels'), { ok: true }); assert.equal(await c.call('nothing'), 'Unknown tool');
});
test('the time is up during a save, or another tool has work open: nothing is saved', async () => {
  const db = makeDb(), clock = { t: Date.now() }, O = initOutreach(db, () => clock.t), b = makeBase(O, () => clock.t); db.exec(`INSERT INTO users (id,username,name,pass_hash,role) VALUES (1,'sample','Sample Owner','x','owner'); CREATE TABLE slow_notes (id INTEGER)`); let takes = 0;
  const claude = ['a_list', 'a_save'].map(name => ({ name, description: 'x', inputSchema: { type: 'object' }, run({ id }) { db.prepare('INSERT INTO slow_notes VALUES (?)').run(id); clock.t += takes; return { ok: true }; } }));
  const found = [{ id: 'slow', name: 'Slow', why: null, tool: { id: 'slow', name: 'Slow', access: 'team', needs: [], changes: [], start: () => ({ today: () => [], routes: [], jobs: [], claude, agent: { job: 'x', kinds: [{ id: 'k', says: ['a', 'b'], most: 5, list: 'a_list', uses: {}, saves: { a_save: (a) => `x:${a.id}` }, work: () => [] }] } }) } }];
  const { id } = claim(b, { tool: 'slow', kind: 'k', refs: ['x:1'] }), tools = makeTools({ O, found, now: () => clock.t, log() {}, run: id }), count = () => db.prepare('SELECT COUNT(*) n FROM slow_notes').get().n;
  db.exec('BEGIN'); assert.deepEqual(await tools.claude.call('a_save', { id: 1 }), { error: 'Try again in a moment.' }); assert.equal(db.isTransaction, false); assert.equal(count(), 0);
  takes = 15 * MINUTE + 1; assert.deepEqual(await tools.claude.call('a_save', { id: 1 }), { error: ENDED }); assert.equal(count(), 0); assert.equal(db.prepare('SELECT state FROM agent_work').get().state, 'taken'); db.close();
});
