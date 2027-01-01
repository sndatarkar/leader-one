// The group "lead": the tool that stands right under Today, without a heading. Tried with a made-up tool, because none is built yet.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { changeTools, findTools, makeTools } from '../base/tools.mjs';
import { parse } from '../base/ui/address.mjs';
import { barHtml, menuHtml } from '../base/ui/menu.mjs';
import { makeWorld } from './helpers/outreach.mjs';

const BOSS = { id: 1, role: 'owner', active: true, name: 'Olive' }, ENG = { id: 2, role: 'gtm_engineer', active: true, name: 'Gita' };
const state = (tools, page = 'today') => ({ name: 'Socket', user: { name: 'Olive Owner' }, owner: true, brands: [], brand: 0, tools, jobs: [], screens: {}, page, sub: '', folded: false, open: false });

test('a tool of the group lead comes first, for who may open it', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lead-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [id, group, access] of [['manager', 'lead', 'owner'], ['adding', 'find', 'team']]) {
    fs.mkdirSync(path.join(dir, id));
    fs.writeFileSync(path.join(dir, id, 'tool.mjs'), `export default { id: '${id}', name: '${id}', group: '${group}', job: 'Tries', access: '${access}', needs: [], takes: [], changes: [], start: () => ({ today: () => [], routes: [], jobs: [], claude: [] }) };`);
  }
  const w = makeWorld(); w.db.exec(`INSERT INTO users (id,username,name,pass_hash,role) VALUES (1,'asha','Olive','x','owner'),(2,'gita','Gita','x','gtm_engineer')`);
  const found = await findTools(dir); assert.deepEqual(found.map(f => !!f.why), [false, false]);
  changeTools(w.db, found); const tools = makeTools({ O: w.O, found });
  const ids = async (user) => (await tools.answer(user, 'GET', new URL('/api/base/start', 'http://localhost'), async () => '')).data.tools.map(x => x.id);
  assert.deepEqual(await ids(BOSS), ['manager', 'adding']);
  assert.deepEqual(await ids(ENG), ['adding']);
});

const manager = { id: 'manager', name: 'Manager', group: 'lead', on: true }, mailer = { id: 'mailer', name: 'Mailer', group: 'talk', on: true };
const order = (html) => [...html.matchAll(/<h3>(\w+)<\/h3>|<a href="\/(\w+)"/g)].map(m => m[1] ?? m[2]);

test('it stands right under Today, without a heading', () => {
  assert.deepEqual(order(menuHtml(state([manager, mailer]))), ['today', 'manager', 'customers', 'Talk', 'mailer', 'settings']);
});

test('without such a tool, or with it off, the menu is as before', () => {
  assert.deepEqual(order(menuHtml(state([mailer]))), ['today', 'customers', 'Talk', 'mailer', 'settings']);
  assert.equal(menuHtml(state([{ ...manager, on: false }, mailer])), menuHtml(state([mailer])));
});

test('its page has an address, and the bar of a phone shows its face and name', () => {
  assert.deepEqual(parse('/manager/goal'), { page: 'manager', sub: 'goal' });
  assert.match(barHtml(state([manager, mailer], 'manager')), /id="tools"[^>]*aria-current="true"[^>]*><span class="mod" style="--c:var\(--manager\).*Manager/);
});
