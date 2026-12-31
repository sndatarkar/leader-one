// Caller's pace: how many calls a day, what stops them, and who comes first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb, runChanges } from '../base/changes.mjs';
import { held, quiet, used } from '../tools/caller/pace.mjs';
import { MEET, RAJ } from './helpers/base.mjs';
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
test('promises first, then who wrote in the last 7 days with the newest first, then the rest', async () => {
  const w = office(), name = (id) => w.b.customers.get(id, w.owner).name, [cold, old, first, second, promise] = [1, 2, 3, 4, 5].map(() => w.person());
  const wrote = (id, days, d = {}) => w.db.prepare(`INSERT INTO history (at,tool,brand_id,customer_id,what,said,test) VALUES (?,'mailer',?,?,'reply','Call me',?)`).run(w.clock.t - days * DAY, RAJ, id, d.test ?? 0);
  wrote(old, 7); wrote(first, 5); wrote(second, 1); wrote(cold, 1, { test: 1 }); for (const id of [cold, old, first, second]) w.call(id); w.call(promise, { dueAt: at('2026-12-23T18:00'), when: 'at' });
  assert.deepEqual(w.jobs().map(j => j.title), [promise, second, first, cold, old].map(name));
  const j = async (id) => (await w.ask(w.gita, 'GET', `/jobs/${w.steps(id)[0].id}`))[1];
  assert.equal((await j(first)).wrote.left, 2); assert.equal((await j(old)).wrote, null); assert.equal((await j(cold)).wrote, null);
});
test('after 30 calls the ordinary ones fold and a promise stays', async () => {
  const w = office(); for (let i = 0; i < 30; i++) await w.save(w.call(w.person()), { result: 'later' });
  const plain = w.call(w.person()), promise = w.call(w.person(), { dueAt: at('2026-12-23T18:00'), when: 'at' }), job = (id) => w.jobs().find(j => j.id === `step-${id}`);
  assert.match(job(plain).folded, /30 ordinary calls are done/); assert.equal(job(promise).folded, '');
});
test('who wrote is asked once for 500 calls, and a joined customer counts as one', async () => {
  const w = office(), ids = Array.from({ length: 500 }, () => w.person()); for (const id of ids) w.call(id); let asked = 0; const own = w.b.history.replies; w.b.history.replies = (...a) => { asked++; return own(...a); };
  assert.equal(w.jobs().length, 500); assert.equal(asked, 1);
  const [stays, goes] = ids; w.b.history.add({ customerId: goes, brandId: RAJ, tool: 'mailer', what: 'reply', said: 'Call me', user: w.owner }); assert.ok(!w.b.customers.join(stays, goes, w.owner).error);
  assert.equal(w.jobs()[0].customerId, stays); assert.equal(own(w.clock.t - DAY, w.owner).get(stays), w.clock.t);
});
test('what only Prospector knows is not shown to a team member', async () => {
  const w = office(), id = w.prospect('sample-coach.example'), secret = w.of('prospector', id), open = w.person(); w.b.customers.fill();
  const who = w.of('prospector', id) ?? secret; assert.ok(who); w.db.prepare(`INSERT INTO history (at,tool,brand_id,customer_id,what,said,test) VALUES (?,'prospector',?,?,'reply','Secret words',0)`).run(w.clock.t, MEET, open);
  w.db.prepare(`INSERT INTO history (at,tool,brand_id,customer_id,what,said,test) VALUES (?,'mailer',?,?,'reply','Hello',0)`).run(w.clock.t, MEET, who);
  const from = w.clock.t - DAY; assert.deepEqual([...w.b.history.replies(from, w.gita).keys()], []); assert.deepEqual([...w.b.history.replies(from, w.ravi).keys()].sort(), [open, who].sort());
  const j = (await w.ask(w.gita, 'GET', `/jobs/${w.call(open)}`))[1]; assert.equal(j.wrote, null); assert.deepEqual(j.sofar, []);
});
test('the work side has the person, the addresses, what happened, the answers and the pace', async () => {
  const w = office(), id = w.person({ website: 'https://sample.example' }), step = w.call(id), get = async (s = step) => (await w.ask(w.gita, 'GET', `/jobs/${s}`))[1]; let j = await get(); const { person, emails, website } = j.about;
  assert.deepEqual([person, emails.length, website], [null, 1, 'https://sample.example']); assert.equal(j.answers.length, 4); assert.deepEqual(j.hours, { days: [1, 2, 3, 4, 5, 6], start: 10, end: 19 }); assert.equal(j.triedAt, null); assert.equal(j.client, false);
  assert.deepEqual(j.pace, { used: 0, most: 40, stop: '', held: false, quiet: '' }); assert.ok(!('carriedOnAt' in j.hours));
  for (let i = 0; i < 7; i++) w.b.history.add({ customerId: id, brandId: RAJ, tool: 'mailer', what: 'note', text: `Line ${i}`, test: i === 6, user: w.owner }); j = await get(); assert.deepEqual(j.sofar.map(h => h.text), ['Line 5', 'Line 4', 'Line 3', 'Line 2', 'Line 1']);
  await w.save(step, { result: 'no_answer' }); j = await get(w.steps(id)[0].id); assert.equal(j.triedAt, w.clock.t); await w.save(j.id, { result: 'later' }); j = await get(w.steps(id)[0].id); assert.equal(j.triedAt, null);
  w.b.customers.setStatus(id, RAJ, 'client', w.owner, { tool: 'caller' }); assert.equal((await get(w.steps(id)[0].id)).client, true);
});
test('later days keep their order, also for someone who wrote', () => {
  const w = office(), [soon, far] = [w.person(), w.person()]; w.call(soon, { dueAt: w.clock.t + DAY }); w.call(far, { dueAt: w.clock.t + 5 * DAY }); w.b.history.add({ customerId: far, brandId: RAJ, tool: 'mailer', what: 'reply', said: 'Next week', user: w.owner });
  assert.deepEqual(w.jobs().map(j => j.customerId), [soon, far]);
});
test('the practice app never gives a link: its invented numbers could be somebody\'s', async (t) => {
  process.env.PRACTICE = '1'; t.after(() => { delete process.env.PRACTICE; }); const w = office(), [code, r] = await w.press(w.call(w.person())); assert.equal(code, 200); assert.equal(r.link, null); assert.equal(r.practice, true); assert.equal(w.count('dials'), 1);
});
test("yesterday's ordinary calls don't stand before a promise or someone who wrote", async () => {
  const w = office(), t = w.clock.t, [cold, timed, warm, today] = [1, 2, 3, 4].map(() => w.person()); w.call(today); w.call(cold, { dueAt: t - DAY }); w.call(timed, { dueAt: t + 3 * 3_600_000, when: 'at' }); w.call(warm);
  w.b.history.add({ customerId: warm, brandId: RAJ, tool: 'mailer', what: 'reply', text: 'Wrote back', said: 'Tell me more', at: t - 3_600_000 });
  assert.deepEqual(w.jobs().map(j => j.customerId), [timed, warm, cold, today]);
});
test('Carry on is offered only when that is what stops the call', async () => {
  const w = office(); for (let i = 0; i < 2; i++) await w.save(w.call(w.person()), { result: 'never' }); const step = w.call(w.person()), pace = async () => (await w.ask(w.owner, 'GET', `/jobs/${step}`))[1].pace;
  assert.equal((await pace()).held, true); const s = (await w.ask(w.owner, 'GET', '/settings'))[1]; await w.ask(w.owner, 'POST', '/settings', { ...s, target: 1, most: 1 });
  await w.press(step, undefined, w.owner); w.db.prepare('INSERT INTO dials (action_id,customer_id,user_id,at) VALUES (?,?,?,?)').run(step, w.b.next.get(step, w.owner).customerId, w.owner.id, w.clock.t);
  const p = await pace(); assert.match(p.stop, /calls are done/); assert.equal(p.held, false);
});
test('with two numbers, a wrong one is never guessed', async () => {
  const w = office(), id = w.person(); w.b.customers.change(id, { phone: '90000 30001' }, w.owner); const step = w.call(id), [code, r] = await w.save(step, { result: 'wrong' });
  assert.equal(code, 400); assert.match(r.error, /which number was wrong/i); assert.ok(w.b.customers.get(id, w.owner).contacts.every(c => !c.wrong));
});
test('an ordinary call moved to a time stays ordinary, and a promise stays a promise', async () => {
  const w = office(), move = (step, when, t = w.clock.t + 3_600_000) => w.b.next.move(step, t, when, w.owner), pace = async (step) => (await w.ask(w.owner, 'GET', `/jobs/${step}`))[1];
  const plain = w.call(w.person()), promised = w.call(w.person(), { dueAt: w.clock.t, when: 'at' }), other = w.person(), asked = w.call(other); for (const s of [plain, promised, asked]) move(s, 'at');
  for (let i = 0; i < 2; i++) await w.save(w.call(w.person()), { result: 'never' }); // holds the ordinary ones
  assert.match((await w.press(plain, undefined, w.owner))[1].error, /never contact/); assert.match((await pace(plain)).pace.stop, /never contact/); assert.equal((await pace(plain)).promised, false);
  assert.equal((await pace(promised)).promised, true); assert.equal((await w.press(promised, undefined, w.owner))[0], 200);
  const title = (step) => w.jobs(w.owner).find(j => j.id === `step-${step}`); assert.match(title(plain).folded, /never contact/); assert.equal(title(promised).folded, '');
  move(plain, 'day'); move(plain, 'at'); assert.equal((await pace(plain)).promised, false, 'moved twice');
  const t = w.clock.t + 2 * 3_600_000; assert.equal(w.call(other, { dueAt: t, when: 'at' }), asked, 'the same step'); assert.equal(w.b.next.get(asked, w.owner).dueAt, t); assert.equal((await pace(asked)).promised, true, 'now the customer chose a time');
});
test('the list says which calls were promised for a time', async () => {
  const w = office(), a = w.call(w.person(), { when: 'at', dueAt: w.clock.t + 60_000 }), b = w.call(w.person()), c = w.call(w.person()); w.b.next.move(c, w.clock.t + 120_000, 'at', w.gita);
  const said = Object.fromEntries(w.jobs().map(j => [j.id, j.promised])); assert.deepEqual([a, b, c].map(x => said[`step-${x}`]), [true, false, false]);
});
