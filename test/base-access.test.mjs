// Who may open a tool, and the move of today's Prospects permission to its new place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { giveAccess, isNamed, mayOpen } from '../base/access.mjs';
import { openDb, runChanges } from '../base/changes.mjs';
import { TOOLS } from '../base/old-tools.mjs';
import { makeAuth } from '../outreach/auth.mjs';
import { makeWorld } from './helpers/outreach.mjs';

const person = (db, id, role, prospects = 0) => db.prepare(`INSERT INTO users (id,username,name,pass_hash,role,prospects) VALUES (?,?,'Sample','x',?,?)`).run(id, 'user' + id, role, prospects);
const named = (db) => db.prepare(`SELECT user_id FROM tool_access WHERE tool='prospector' ORDER BY user_id`).all().map(r => r.user_id);

test('the people who may open Prospects before the update are the ones who may after it', () => {
  const db = openDb(':memory:'), before = TOOLS.filter(t => t.id !== 'base'); runChanges(db, before);
  person(db, 1, 'owner'); person(db, 2, 'gtm_engineer', 1); person(db, 3, 'gtm_engineer'); person(db, 4, 'owner', 1);
  assert.ok(runChanges(db, TOOLS).every(c => c.tool === 'base')); assert.deepEqual(named(db), [2, 4]);
});
test('both places always agree, also when an older version writes only the old one', () => {
  const { db, O } = makeWorld(), auth = makeAuth(O); person(db, 1, 'owner'); person(db, 2, 'gtm_engineer');
  const see = () => auth.listUsers().filter(u => u.prospects).map(u => u.id), column = () => db.prepare('SELECT id FROM users WHERE prospects=1').all().map(r => r.id);
  const boss = { id: 1, role: 'owner' }; assert.ok(auth.setProspects(boss, 2, true).user.prospects); assert.deepEqual([see(), column(), named(db)], [[2], [2], [2]]);
  assert.ok(auth.setProspects(boss, 2, true).user.prospects, 'twice is fine'); assert.equal(auth.setProspects(boss, 2, false).user.prospects, false); assert.deepEqual([see(), column()], [[], []]);
  db.exec('UPDATE users SET prospects=1'); assert.deepEqual(see(), [1, 2]); db.exec('UPDATE users SET prospects=0 WHERE id=2'); assert.deepEqual(see(), [1]); // what the version before writes
  person(db, 3, 'gtm_engineer', 1); assert.deepEqual(see(), [1, 3]); db.exec('DELETE FROM users WHERE id=3'); assert.deepEqual(named(db), [1]);
});
test('team, owner and named, and anything else is refused', () => {
  const { db } = makeWorld(); person(db, 1, 'owner'); person(db, 2, 'gtm_engineer'); const boss = { id: 1, role: 'owner', active: true }, eng = { id: 2, role: 'gtm_engineer', active: true };
  const may = (access, u) => mayOpen(db, u, { id: 'demo', access }); assert.deepEqual([may('team', boss), may('team', eng), may('owner', boss), may('owner', eng), may('named', boss), may('named', eng)], [true, true, true, false, false, false]);
  giveAccess(db, 2, 'demo', true); giveAccess(db, 2, 'demo', true); assert.equal(may('named', eng), true); assert.equal(may('named', boss), false, 'owners are named too'); assert.equal(isNamed(db, 2, 'other'), false); giveAccess(db, 2, 'demo', false); assert.equal(may('named', eng), false);
  giveAccess(db, 2, 'demo', true); db.exec(`UPDATE tool_access SET "on"=0 WHERE tool='demo'`); assert.equal(may('named', eng), false, 'switched off for this person'); giveAccess(db, 2, 'demo', true); assert.equal(may('named', eng), true);
  for (const [a, u] of [['everyone', boss], [undefined, boss], ['team', null], ['team', { ...eng, active: false }], ['team', { ...eng, role: 'guest' }]]) assert.equal(may(a, u), false);
});
