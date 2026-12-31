// Caller's pace: how many calls a day, what stops them, and who comes first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb, runChanges } from '../base/changes.mjs';
import { held, quiet, used } from '../tools/caller/pace.mjs';
import { RAJ } from './helpers/base.mjs';
import { at, DAY, office, TOOLS } from './helpers/caller.mjs';

test('30 ordinary calls, 40 in all, counted for each person, and zero again the next day', async () => {
  const w = office(), press = async (d) => w.press(w.call(w.person(), d)), promised = { dueAt: w.clock.t, when: 'at' };
  for (let i = 0; i < 30; i++) { w.clock.t += 3000; assert.equal((await press())[0], 200, `call ${i + 1}`); }
  assert.match((await press())[1].error, /30 ordinary calls are done/);
  for (let i = 0; i < 10; i++) { w.clock.t += 3000; assert.equal((await press(promised))[0], 200, `promise ${i + 1}`); }
  const step = w.call(w.person(), promised), [a, b] = await Promise.all([w.press(step), w.press(step)]);
  for (const [code, r] of [a, b]) { assert.equal(code, 400); assert.match(r.error, /40 calls are done/); assert.equal(r.link, undefined); }
  assert.equal(w.count('dials'), 40);
  assert.equal((await w.press(step, undefined, w.owner))[0], 200, 'the owner has their own phone');
  w.clock.t = at('2026-12-24T00:01'); assert.equal((await press())[0], 200);
});
test('a second press counts, but not within two seconds, and a result without a press counts too', async () => {
  const w = office(), step = w.call(w.person()); await w.press(step); w.clock.t += 1000;
  assert.equal((await w.press(step))[1].link, undefined); assert.equal(w.count('dials'), 1);
  w.clock.t += 1500; assert.equal((await w.press(step))[1].link, 'tel:+919000020001'); assert.equal(w.count('dials'), 2);
  await w.save(step, { result: 'later' }); assert.equal(used(w.b, w.gita), 2, 'its result is not one more');
  await w.save(w.call(w.person()), { result: 'later' }); assert.equal(used(w.b, w.gita), 3);
});
test('nobody blocked, done or changed is dialled, tried through the route and in SQL', async () => {
  const w = office(), id = w.person(), step = w.call(id); w.b.dnc.block(id, 'Said so', w.owner);
  assert.equal((await w.press(step))[0], 400); assert.equal(w.count('dials'), 0);
  assert.throws(() => w.db.prepare('INSERT INTO dials (action_id,customer_id,user_id,at) VALUES (1,?,1,1)').run(id), /never contact/);
  const done = w.call(w.person()); await w.save(done, { result: 'later' }); assert.match((await w.press(done))[1].error, /saved for this call already/);
  assert.match((await w.press(w.call(w.person()), 9999))[1].error, /number was changed/);
  assert.equal((await w.press(w.call(w.person()), undefined, { ...w.gita, active: 0 }))[0], 403);
});
test('two people who said never hold back ordinary calls until the owner carries on', async () => {
  const w = office(), never = async () => (await w.save(w.call(w.person()), { result: 'never' }))[1]; await never(); const r = await never(), step = w.call(w.person());
  assert.match((await w.press(step))[1].error, /said never contact/); assert.equal((await w.press(w.call(w.person(), { dueAt: w.clock.t, when: 'at' })))[0], 200);
  assert.equal((await w.ask(w.gita, 'POST', '/carry-on'))[0], 403); w.b.undo.back(r.undo, w.gita); assert.equal((await w.press(step))[0], 200, 'after Undo');
  await never(); assert.equal(held(w.b), true); assert.equal((await w.ask(w.owner, 'POST', '/carry-on'))[0], 200); assert.equal(held(w.b), false);
  w.clock.t += 1000; await never(); assert.equal(held(w.b), false, 'one more is one'); await never(); assert.equal(held(w.b), true);
});
test('the seconds are saved, or refused', async () => {
  const w = office(), one = async (seconds) => { const step = w.call(w.person()), r = await w.save(step, { result: 'later', seconds }); return [r[0], w.db.prepare('SELECT seconds FROM calls WHERE action_id=?').get(step)?.seconds]; };
  assert.deepEqual(await one(134), [200, 134]); assert.deepEqual(await one(0), [200, 0]); assert.deepEqual(await one(undefined), [200, null]);
  for (const x of [-1, 14_401, 1.5, '60', {}]) assert.equal((await one(x))[0], 400, String(x));
});
test('an old database keeps every call and gets the new column', () => {
  const db = openDb(':memory:'); runChanges(db, TOOLS.map(t => (t.id === 'caller' ? { ...t, changes: t.changes.slice(0, 1) } : t)));
  db.prepare(`INSERT INTO customers (name,tool,added_at) VALUES ('Sample Shop','base',1)`).run(); db.prepare(`INSERT INTO calls (action_id,customer_id,brand_id,result,at) VALUES (1,1,1,'later',5)`).run();
  runChanges(db, TOOLS); assert.deepEqual({ ...db.prepare('SELECT result, at, seconds FROM calls').get() }, { result: 'later', at: 5, seconds: null });
  db.prepare(`INSERT INTO calls (action_id,customer_id,brand_id,result,at) VALUES (2,1,1,'no',6)`).run(); // what an older version writes
});
test('ten of the last twenty calls without an answer are said, nine are not', async () => {
  const w = office(); for (let i = 0; i < 20; i++) await w.save(w.call(w.person()), { result: i < 9 ? 'no_answer' : 'later' }); assert.equal(quiet(w.b, w.gita), '');
  await w.save(w.call(w.person()), { result: 'no_answer' }); await w.save(w.call(w.person()), { result: 'no_answer' }); assert.equal(quiet(w.b, w.gita), ''); // the first two have gone out of the twenty
  for (let i = 0; i < 10; i++) await w.save(w.call(w.person()), { result: 'no_answer' }); assert.match(quiet(w.b, w.gita), /^12 of your last 20 calls weren't answered\. Try another time of day\.$/); assert.equal(quiet(w.b, w.owner), '');
});
