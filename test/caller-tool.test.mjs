// Caller as a tool: the list, what each result does, Undo, who may do what, the counts and its switch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb, runChanges } from '../base/changes.mjs';
import { facts } from '../tools/caller/calls.mjs';
import { ANSWERS, STANDARD } from '../tools/caller/rules.mjs';
import { MEET, RAJ } from './helpers/base.mjs';
import { at, DAY, found, office, TOOLS } from './helpers/caller.mjs';

const all = (w) => JSON.stringify(['next_actions', 'history WHERE undone_at IS NULL', 'calls WHERE undone_at IS NULL', 'customers', 'customer_contacts', 'customer_brands', 'dnc'].map(t => w.db.prepare(`SELECT * FROM ${t} ORDER BY id`.replace(/(FROM (?:customer_brands|dnc)) ORDER BY id/, '$1 ORDER BY rowid')).all()));

test('Interested hands on to Quoter at once, and while Quoter is off as a plain reminder in Today', async () => {
  const w = office(), id = w.person(), step = w.call(id), [code, r] = await w.save(step, { result: 'interested', next: 'quote', note: 'Price for five pages' }); assert.equal(code, 200, r.error); assert.equal(r.said, 'Interested saved. Write quote is next');
  const quote = () => w.tools.today(w.gita).find(x => x.type === 'quote'), open = quote(); assert.equal(open.reminder, undefined); assert.equal(open.line, 'Interested on the phone'); w.tools.switchTool(w.owner, 'quoter', false);
  const j = quote(); assert.equal(j.reminder, true); assert.equal(j.tool, 'quoter'); assert.equal(j.customerId, id); assert.equal(j.line, 'Interested on the phone'); assert.equal(j.note, 'Price for five pages'); assert.ok(j.dueAt <= w.clock.t);
  assert.deepEqual(w.jobs(), []); assert.equal(w.status(id).status, 'interested'); assert.ok(w.status(id).emailsStopped); assert.deepEqual(w.lines(id), ['Interested. Price for five pages']); assert.deepEqual(w.said, []);
});
test('what each result does to the list, the status and the emails', async () => {
  const later = (days) => at('2026-12-23T00:00') + days * DAY, tries = [
    [{ result: 'interested', next: 'sample' }, 'interested', true, [['sample', w => w.clock.t]]], [{ result: 'interested', next: 'email' }, 'interested', true, [['email', w => w.clock.t]]],
    [{ result: 'interested', next: 'call', dueAt: at('2026-12-24T16:30'), when: 'at' }, 'interested', true, [['call', () => at('2026-12-24T16:30')]]],
    [{ result: 'details' }, 'contacted', true, [['call', () => later(3)]]], [{ result: 'details', next: 'email' }, 'contacted', true, [['call', () => later(3)], ['email', w => w.clock.t]]],
    [{ result: 'back', dueAt: at('2026-12-23T12:00'), when: 'at' }, 'contacted', true, [['call', () => at('2026-12-23T12:00')]]],
    [{ result: 'later' }, 'contacted', true, [['call', () => later(30)]]], [{ result: 'no' }, 'lost', true, []],
    [{ result: 'no_answer' }, 'new', false, [['call', () => later(1)]]], [{ result: 'wrong' }, 'new', false, []], [{ result: 'never' }, 'lost', true, []],
  ];
  for (const [d, status, stopped, next] of tries) {
    const w = office(), id = w.person(), step = w.call(id), before = all(w), [code, r] = await w.save(step, d), what = JSON.stringify(d); assert.equal(code, 200, `${what} ${r.error}`); assert.ok(r.said);
    assert.equal(w.status(id).status, status, what); assert.equal(!!w.status(id).emailsStopped, stopped, what); assert.deepEqual(w.steps(id).map(s => [s.type, s.dueAt]).sort(), next.map(([t, f]) => [t, f(w)]).sort(), what);
    assert.equal(w.lines(id).length, 1, what); assert.equal(!!w.b.customers.get(id, w.owner).never, d.result === 'never'); assert.deepEqual(w.said, []);
    const [again, no] = await w.save(step, { result: 'later' }, w.owner); assert.equal(again, 400); assert.match(no.error, /was saved for this call already/); assert.equal(w.count('calls'), 1);
    assert.equal(w.b.undo.back(r.undo, w.gita).error, undefined, what); assert.equal(all(w), before, `Undo after ${what}`); assert.equal(w.jobs().length, 1); assert.equal((await w.save(step, { result: 'later' }))[0], 200, 'and another result fits after Undo');
  }
});
test('three times no answer ends the calls, and any talk starts the count again', async () => {
  const w = office(), id = w.person(); w.call(id, { note: 'Ask for Asha' });
  for (const day of ['2026-12-24', '2026-12-25']) { const [, r] = await w.save(w.steps(id)[0].id, { result: 'no_answer' }); assert.match(r.said, /^No answer saved. Back on the list tomorrow$/); const s = w.steps(id)[0]; assert.equal(s.dueAt, at(day + 'T00:00')); assert.equal(s.note, 'Ask for Asha'); assert.equal(s.line, 'Wants a website'); w.clock.add(DAY); }
  assert.match(w.jobs()[0].line, /Try 3$/); assert.equal(w.jobs()[0].mark, undefined, 'no time was promised'); assert.equal((await w.ask(w.gita, 'GET', `/jobs/${w.steps(id)[0].id}`))[1].tries, 2);
  const [, r] = await w.save(w.steps(id)[0].id, { result: 'no_answer' }); assert.match(r.said, /the calls stop/); assert.deepEqual(w.steps(id), []); assert.equal(w.status(id).talked, false); assert.ok(!w.status(id).emailsStopped);
  const two = w.person(); w.call(two); await w.save(w.steps(two)[0].id, { result: 'no_answer' }); await w.save(w.steps(two)[0].id, { result: 'later' }); assert.equal(w.steps(two)[0].fill.tries, undefined); assert.equal(w.status(two).talked, true);
});
test('No answer on Saturday comes back on Monday, but a time the customer chose is kept on a Sunday', async () => {
  const w = office(), id = w.person(), step = w.call(id); w.clock.t = at('2026-12-26T12:00'); await w.save(step, { result: 'no_answer' }); assert.equal(w.steps(id)[0].dueAt, at('2026-12-28T00:00'));
  const early = w.person(), due = at('2027-01-01T18:00'); const timed = w.call(w.person(), { dueAt: at('2026-12-23T15:00'), when: 'at' }); assert.equal(w.jobs().find(j => j.id === `step-${timed}`).mark, '3:00'); const [, r] = await w.save(w.call(early, { dueAt: due, when: 'at' }), { result: 'no_answer' }); assert.equal(r.said, 'No answer saved. Back on the list on 1 January, 6:00 pm'); assert.deepEqual([w.steps(early)[0].dueAt, w.steps(early)[0].when], [due, 'at'], 'called before the promised time: the promise stays');
  const sunday = at('2026-12-27T20:30'); await w.save(w.steps(id)[0].id, { result: 'back', dueAt: sunday, when: 'at' }); assert.equal(w.steps(id)[0].dueAt, sunday); assert.equal(w.steps(id)[0].when, 'at');
  await w.save(w.steps(id)[0].id, { result: 'back', dueAt: at('2026-12-27T00:00'), when: 'day' }); assert.equal(w.steps(id)[0].dueAt, at('2026-12-28T00:00'), 'a day alone moves to a calling day');
});
test('what is asked wrongly is refused, and nothing is saved', async () => {
  const w = office(), id = w.person(), step = w.call(id), before = all(w), now = w.clock.t;
  for (const [d, re] of [[{}, /how the call went/], [{ result: 'client' }, /how the call went/], [{ result: 'constructor' }, /how the call went/], [{ result: 'interested' }, /what happens next/], [{ result: 'interested', next: 'invoice' }, /what happens next/], [{ result: 'interested', next: 'call' }, /day and a time/], [{ result: 'back' }, /day and a time/], [{ result: 'back', dueAt: now - DAY, when: 'at' }, /later than now/], [{ result: 'back', dueAt: now - DAY, when: 'day' }, /today or a later/], [{ result: 'back', dueAt: now + 900 * DAY, when: 'at' }, /day and a time/], [{ result: 'back', dueAt: '5', when: 'at' }, /day and a time/], [{ result: 'later', note: { a: 1 } }, /as words/], [{ result: 'later', contactId: 999 }, /number was changed/]]) {
    const [code, r] = await w.save(step, d); assert.equal(code, 400, JSON.stringify(d)); assert.match(r.error, re); assert.equal(all(w), before, JSON.stringify(d));
  }
  for (const x of [999, 'x']) assert.match((await w.save(x, { result: 'later' }))[1].error, /Can't find that call/); assert.deepEqual(w.said, []);
});
test('the wrong number is marked, and the call stays when there is another one', async () => {
  const w = office(), id = w.person(); const c = w.b.customers.get(id, w.owner).contacts.find(x => x.kind === 'phone');
  w.db.prepare(`INSERT INTO customer_contacts (customer_id,kind,value,same,tool,added_at) VALUES (?,'phone','0712 2900000','7122900000','base',1)`).run(id);
  const step = w.call(id, { dueAt: at('2026-12-23T15:00'), when: 'at', note: 'Ask for Asha' }), [, j] = await w.ask(w.gita, 'GET', `/jobs/${step}`); assert.deepEqual(j.numbers.map(x => x.mobile), [true, false]); assert.equal(j.whatsapp, '919000020001');
  const [, r] = await w.save(step, { result: 'wrong', contactId: c.id }); assert.match(r.said, /other number is next/); const s = w.steps(id)[0]; assert.deepEqual([s.dueAt, s.when, s.note, s.line], [at('2026-12-23T15:00'), 'at', 'Ask for Asha', 'Wants a website']);
  const [, k] = await w.ask(w.gita, 'GET', `/jobs/${s.id}`); assert.equal(k.numbers.length, 1); assert.equal(k.whatsapp, null); assert.match((await w.save(s.id, { result: 'details' }))[1].error, /mobile number/); assert.equal((await w.save(s.id, { result: 'details', next: 'email' }))[0], 200);
});
test('without a number the promise stays on the list, and only Never contact can be saved', async () => {
  const w = office(), id = w.person({ phone: null }); const step = w.call(id); assert.equal(w.jobs().length, 1); assert.deepEqual((await w.ask(w.gita, 'GET', `/jobs/${step}`))[1].numbers, []);
  assert.match((await w.save(step, { result: 'later' }))[1].error, /no number/); assert.equal((await w.save(step, { result: 'never' }))[0], 200); assert.deepEqual(w.jobs(), []);
});
test('a blocked customer has no call: not in the list, the address, or the database', async () => {
  const w = office(), id = w.person(), step = w.call(id); assert.ok(!w.b.dnc.block(id, 'Said so', w.owner).error); assert.deepEqual(w.jobs(), []);
  assert.equal((await w.save(step, { result: 'later' }))[0], 400); assert.match(w.b.next.add({ type: 'call', customerId: id, brandId: RAJ, dueAt: 1, when: 'day', user: w.owner, fill: { why: 'x' } }).error, /Never contact/);
  assert.throws(() => w.db.prepare(`INSERT INTO calls (action_id,customer_id,brand_id,result,at) VALUES (1,?,1,'later',1)`).run(id), /never contact/); const other = w.person();
  w.db.prepare(`INSERT INTO calls (action_id,customer_id,brand_id,result,at) VALUES (1,?,1,'later',1)`).run(other); assert.throws(() => w.db.prepare('UPDATE calls SET customer_id=? WHERE customer_id=?').run(id, other), /never contact/);
  assert.throws(() => w.db.prepare(`INSERT INTO call_notes (customer_id,brand_id,say_mr,say_hi,say_en,whatsapp,language,written_at) VALUES (?,1,'a','a','a','a','mr',1)`).run(id), /never contact/);
  assert.throws(() => { for (let i = 0; i < 2; i++) w.db.prepare(`INSERT INTO calls (action_id,customer_id,brand_id,result,at) VALUES (77,?,1,'later',1)`).run(other); }, /UNIQUE/, 'one result for one call');
});
test('who said no has no call left for that brand, and gets none until the status changes', async () => {
  const w = office(), id = w.person(), one = w.call(id); w.call(id, { ref: 'second' }); await w.save(one, { result: 'no' }); assert.deepEqual(w.steps(id), []);
  assert.match(w.b.next.add({ type: 'call', customerId: id, brandId: RAJ, dueAt: 1, when: 'day', user: w.owner, fill: { why: 'x' } }).error, /said no/);
  const client = w.person(); w.b.customers.setStatus(client, RAJ, 'client', w.owner); await w.save(w.call(client), { result: 'no' }); assert.equal(w.status(client).status, 'client', 'a client stays one');
});
test('the times first, then what was left from before, then try again, then new, and the rest folds outside hours and after the target', async () => {
  const w = office(), t = w.clock.t, name = (id) => w.b.customers.get(id, w.owner).name; const [fresh, again, timed, late, tomorrow] = [1, 2, 3, 4, 5].map(() => w.person());
  w.call(fresh); w.call(again, { fill: { why: 'x', tries: 1 } }); w.call(timed, { dueAt: at('2026-12-23T18:00'), when: 'at' }); w.call(late, { dueAt: t - 2 * DAY }); w.call(tomorrow, { dueAt: t + DAY });
  assert.deepEqual(w.jobs().map(j => [j.title, j.group]), [[name(timed), 'today'], [name(late), 'today'], [name(again), 'today'], [name(fresh), 'today'], [name(tomorrow), 'later']]); assert.equal(w.jobs()[0].id.startsWith('step-'), true);
  const note = async () => (await w.tools.answer(w.gita, 'GET', new URL('http://localhost/api/base/today'), async () => '')).data.notes.caller; assert.equal(await note(), '0 of 30 calls today');
  const s = (await w.ask(w.owner, 'GET', '/settings'))[1]; assert.equal((await w.ask(w.owner, 'POST', '/settings', { ...s, target: 1 }))[0], 200); await w.save(w.call(w.person()), { result: 'later' }); assert.equal(await note(), '1 of 1 calls today');
  assert.deepEqual(w.jobs().filter(j => j.folded).map(j => j.title).sort(), [again, fresh, late].map(name).sort(), 'promised times stay'); assert.match(w.jobs().find(j => j.folded).folded, /Today's 1 ordinary calls are done/);
  w.clock.t = at('2026-12-23T19:05'); assert.match(w.jobs().find(j => j.folded).folded, /start again tomorrow at 10:00 am/); assert.equal(w.jobs().find(j => j.title === name(timed)).folded, '');
});
test('the work side has the words, the facts and what may follow, and nothing is made up', async () => {
  const w = office(), id = w.person({ kind: 'Physiotherapist', area: 'Sitabuldi' }), step = w.call(id), [code, j] = await w.ask(w.gita, 'GET', `/jobs/${step}`); assert.equal(code, 200);
  assert.deepEqual(j.customer, { id, name: 'Sample Clinic 1', kind: 'Physiotherapist', area: 'Sitabuldi' }); assert.equal(j.why, 'They asked us to call'); assert.equal(j.from, 'standard'); assert.deepEqual(j.next, ['call', 'email', 'sample', 'quote']); assert.equal(j.said, null); assert.equal(j.talk, null); assert.equal(j.language, null, 'nobody told us');
  for (const l of ['mr', 'hi', 'en']) for (const k of ['say', 'message']) { assert.match(j[k][l], /Sample Clinic 1/); assert.doesNotMatch(j[k][l], /[{}]/); } assert.deepEqual(j.facts, ['Website not checked yet.', 'Google rating not checked yet.']);
  w.b.history.add({ customerId: id, brandId: RAJ, tool: 'mailer', what: 'reply', text: 'Reply', said: 'ठीक आहे, फोन करा', language: 'mr', user: w.owner }); assert.equal((await w.ask(w.gita, 'GET', `/jobs/${step}`))[1].said.text, 'ठीक आहे, फोन करा'); assert.equal((await w.ask(w.gita, 'GET', `/jobs/${step}`))[1].language, 'mr', 'what they wrote in');
  assert.deepEqual((await w.ask(w.gita, 'GET', `/jobs/${w.call(w.person({ email: null }))}`))[1].next, ['call', 'sample', 'quote']);
});
test('settings are the owner\'s, and every address refuses a stranger', async () => {
  const w = office(), [, s] = await w.ask(w.owner, 'GET', '/settings'); assert.deepEqual([s.target, s.days, s.start, s.end], [30, [1, 2, 3, 4, 5, 6], 10, 19]); assert.deepEqual(s.brands.map(x => x.id), [RAJ]); assert.equal(s.brands[0].say.mr, STANDARD.say.mr);
  for (const m of ['GET', 'POST']) assert.equal((await w.ask(w.gita, m, '/settings', s))[0], 403); const id = w.call(w.person()); for (const [m, p] of [['GET', `/jobs/${id}`], ['POST', `/jobs/${id}/result`], ['GET', '/numbers']]) { assert.equal((await w.ask({ ...w.gita, active: 0 }, m, p))[0], 403); assert.notEqual((await w.ask(w.gita, m, p))[0], 403); }
  for (const [d, re] of [[{ target: 0 }, /1 to 30/], [{ target: '30' }, /1 to 30/], [{ start: 19, end: 10 }, /end after/], [{ days: [] }, /one day/], [{ days: [7] }, /one day/], [{ brands: [] }, /missing/], [{ brands: null }, /missing/], [{ brands: [{ ...s.brands[0], say: { mr: ' ', hi: 'x', en: 'x' } }] }, /opening/], [{ brands: [{ ...s.brands[0], message: { mr: 'x'.repeat(1001), hi: 'x', en: 'x' } }] }, /too long/]]) { const [code, r] = await w.ask(w.owner, 'POST', '/settings', { ...s, ...d }); assert.equal(code, 400, JSON.stringify(d)); assert.match(r.error, re); }
  const own = { ...s, days: [6, 1], brands: [{ ...s.brands[0], say: { ...s.brands[0].say, en: 'Hello {name}' } }] }; assert.equal((await w.ask(w.owner, 'POST', '/settings', own))[0], 200); const [, now] = await w.ask(w.owner, 'GET', '/settings'); assert.deepEqual(now.days, [1, 6]); assert.equal((await w.ask(w.gita, 'GET', `/jobs/${id}`))[1].say.en, 'Hello Sample Clinic 1');
});
test('the opening the owner typed in Settings is used as it is, in place of the standard one', async () => {
  const w = office(), [, s] = await w.ask(w.owner, 'GET', '/settings'), id = w.call(w.person()), hi = 'नमस्ते, {brand} से बात कर रहे हैं। {name}?'; assert.equal(s.brands[0].say.hi, STANDARD.say.hi);
  assert.equal((await w.ask(w.owner, 'POST', '/settings', { ...s, brands: [{ ...s.brands[0], say: { ...s.brands[0].say, hi } }] }))[0], 200);
  assert.equal((await w.ask(w.owner, 'GET', '/settings'))[1].brands[0].say.hi, hi); assert.match((await w.ask(w.gita, 'GET', `/jobs/${id}`))[1].say.hi, /से बात कर रहे हैं। Sample Clinic 1\?$/);
});
test('the counts: today, this week, last week, without what was undone', async () => {
  const w = office(); w.clock.t = at('2026-12-18T12:00'); await w.save(w.call(w.person()), { result: 'later' }); w.clock.t = at('2026-12-21T12:00'); await w.save(w.call(w.person()), { result: 'no_answer' }); w.clock.t = at('2026-12-23T12:00');
  const id = w.person(); await w.save(w.call(id), { result: 'interested', next: 'sample', note: 'Good' }); const [, r] = await w.save(w.call(w.person()), { result: 'no' }); w.b.undo.back(r.undo, w.gita);
  const [, n] = await w.ask(w.gita, 'GET', '/numbers'); assert.deepEqual([n.today, n.week, n.lastWeek, n.early, n.target], [{ calls: 1, answered: 1, interested: 1 }, { calls: 2, answered: 1, interested: 1 }, { calls: 1, answered: 1, interested: 0 }, true, 30]); assert.deepEqual(n.lately.map(x => x.result), ['interested', 'no_answer', 'later']); assert.deepEqual([n.lately[0].customerId, n.lately[0].note], [id, 'Good']);
  assert.equal(w.b.history.count({ from: 0, to: w.clock.t + 1, user: w.owner }).call.n, 3);
});
test('what Prospector keeps to itself does not show up for the team', async () => {
  const w = office(); w.db.prepare(`UPDATE brands SET profile_json=json_set(profile_json,'$.calls',json('true')) WHERE id=?`).run(MEET); const p = w.prospect('coach.example'); w.b.customers.fill(); const id = w.of('prospector', p); w.b.customers.change(id, { phone: '90000 30001' }, w.owner);
  const r = w.b.next.add({ type: 'call', customerId: id, brandId: MEET, dueAt: w.clock.t, when: 'day', fill: { why: 'x' }, user: w.owner }); if (r.error) assert.fail(r.error);
  assert.deepEqual(w.jobs(w.gita), []); assert.equal(w.jobs(w.owner).length, 1); assert.match((await w.ask(w.gita, 'GET', `/jobs/${r.id}`))[1].error, /Can't find/); assert.match((await w.save(r.id, { result: 'later' }))[1].error, /Can't find/); assert.deepEqual(w.tools.claude.list().map(t => t.name).filter(n => /call/.test(n)).length, 2); assert.deepEqual((await w.tools.claude.call('calls_to_prepare')).calls, []);
});
test('switched off, its calls stay as reminders under the same id, and come back when it is on', async () => {
  const w = office(), id = w.person(), step = w.call(id); w.tools.switchTool(w.owner, 'caller', false); const [j] = w.jobs(); assert.deepEqual([j.id, j.reminder, j.title], [`step-${step}`, true, 'Sample Clinic 1']); assert.equal((await w.ask(w.gita, 'GET', '/numbers'))[0], 404); assert.equal(await w.tools.claude.call('calls_to_prepare'), null);
  w.tools.switchTool(w.owner, 'caller', true); assert.equal(w.jobs()[0].reminder, undefined); const alone = office(found.filter(f => f.id === 'caller')), a = alone.person(); assert.equal((await alone.save(alone.call(a), { result: 'interested', next: 'email' }))[0], 200, 'and it works with every other tool gone');
});
test('its tables are added to a database with customers in it, and nothing else changes', () => {
  const db = openDb(':memory:'), without = TOOLS.filter(t => t.id !== 'caller'); runChanges(db, without); db.prepare(`INSERT INTO customers (name,tool,added_at) VALUES ('Sample Shop','base',1)`).run(); const before = JSON.stringify(db.prepare('SELECT * FROM customers').all());
  runChanges(db, TOOLS); assert.equal(JSON.stringify(db.prepare('SELECT * FROM customers').all()), before); assert.equal(db.prepare('SELECT COUNT(*) n FROM calls').get().n, 0); assert.equal(runChanges(db, TOOLS).length, 0);
});
test('nobody who said no stays on the list: after joining two entries either way, and from before this version', () => {
  for (const flip of [false, true]) { const w = office(), a = w.person(), b = w.person(); w.call(a); w.b.customers.setStatus(b, RAJ, 'lost', w.owner); const [keep, other] = flip ? [b, a] : [a, b]; assert.ok(w.b.customers.join(keep, other, w.owner).ok); assert.equal(w.status(keep).status, 'lost'); assert.deepEqual(w.jobs(), []); assert.equal(w.count('next_actions'), 1, 'closed, not deleted'); }
  const db = openDb(':memory:'), old = TOOLS.map(t => (t.id === 'base' ? { ...t, changes: t.changes.filter(c => c.n < 4) } : t)); runChanges(db, old);
  const c = db.prepare(`INSERT INTO customers (name,tool,added_at,joined_to) VALUES (?,'base',1,?)`), s = db.prepare(`INSERT INTO customer_brands (customer_id,brand_id,status,changed_at) VALUES (?,1,?,?)`), step = db.prepare(`INSERT INTO next_actions (tool,type,ref,customer_id,brand_id,fill_json,due_at,"when",made_at) VALUES (?,?,'',?,1,'{}',1,'day',1)`);
  for (const [name, to] of [['Sample A', null], ['Sample B', null], ['Sample B again', 2], ['Sample C', null]]) c.run(name, to);
  s.run(1, 'lost', 5); s.run(2, 'replied', 1); s.run(3, 'lost', 9); s.run(4, 'interested', 1); for (const id of [1, 2, 4]) step.run('caller', 'call', id); step.run('quoter', 'quote', 1);
  runChanges(db, TOOLS); assert.deepEqual(db.prepare('SELECT customer_id c, type t FROM next_actions WHERE done_at IS NULL ORDER BY id').all().map(x => [x.c, x.t]), [[4, 'call'], [1, 'quote']], 'only calls, and only of those who said no'); assert.ok(db.prepare('SELECT MIN(done_at) d FROM next_actions').get().d > 1e12);
});
test('what someone changed meanwhile: Never contact always counts, and Wrong number marks the number that was shown', async () => {
  const w = office(), id = w.person(), step = w.call(id), shown = w.b.customers.get(id, w.owner).contacts.find(c => c.kind === 'phone').id; w.b.customers.wrongContact(shown, w.owner);
  const [, r] = await w.save(step, { result: 'never', contactId: shown }); assert.ok(r.ok, r.error); assert.equal(w.b.customers.get(id, w.owner).never, true);
  const two = w.person({ phone: '0712 000 0021' }), s = w.call(two), land = w.b.customers.get(two, w.owner).contacts.find(c => c.kind === 'phone').id; w.b.customers.change(two, { phone: '90000 77777' }, w.owner); assert.ok((await w.save(s, { result: 'wrong', contactId: land }))[1].ok);
  assert.deepEqual(w.b.customers.get(two, w.owner).contacts.filter(c => c.kind === 'phone').map(c => [c.value, !!c.wrong]).sort(), [['0712 000 0021', true], ['90000 77777', false]]);
});
test('a mobile in Marathi digits, a day we do not call on, and a website Google showed', async () => {
  const w = office(), id = w.person({ phone: '९०००० १०००५' }), step = w.call(id, { dueAt: at('2026-12-27T00:00') }), [, j] = await w.ask(w.gita, 'GET', `/jobs/${step}`); assert.equal(j.numbers[0].mobile, true); assert.equal(j.whatsapp, '919000010005');
  w.clock.t = at('2026-12-28T12:00'); assert.equal(w.jobs()[0].rank, 3, 'Sunday without a time means Monday, so nothing is left from before'); w.clock.t = at('2026-12-29T12:00'); assert.equal(w.jobs()[0].rank, 2.5);
  assert.equal(facts({ facts: { website: { value: 'https://demo.example' } }, contacts: [] })[0], 'Website: https://demo.example.'); assert.equal(facts({ facts: { website: { value: 'none on Google' } }, contacts: [] })[0], 'No website found on Google.');
});
test('the limits and the answers in Settings: lower is fine, higher is not', async () => {
  const w = office(), [, s] = await w.ask(w.owner, 'GET', '/settings'), save = async (d) => (await w.ask(w.owner, 'POST', '/settings', { ...s, ...d }))[1], brand = (answers) => ({ brands: [{ ...s.brands[0], answers }] });
  assert.equal(s.most, 40); assert.deepEqual(s.brands[0].answers, ANSWERS);
  for (const [d, re] of [[{ target: 31 }, /1 to 30/], [{ most: 41 }, /up to 40/], [{ target: 20, most: 19 }, /up to 40/], [{ most: '40' }, /up to 40/], [brand([{ they: 'Too costly', say: ' ' }]), /both what they say/], [brand([{ they: '', say: 'Sample' }]), /both what they say/],
    [brand(Array(9).fill({ they: 'a', say: 'b' })), /at most 8/], [brand([{ they: 'a'.repeat(121), say: 'b' }]), /too long/], [brand([{ they: 'a', say: 'b'.repeat(601) }]), /too long/], [brand(undefined), /missing/], [brand('x'), /missing/], [brand([null]), /missing/]]) assert.match((await save(d)).error ?? '', re, JSON.stringify(d).slice(0, 80));
  assert.ok((await save({ target: 10, most: 12, ...brand([{ they: ' Too costly ', say: 'I see' }, { they: ' ', say: '' }]) })).ok); let now = (await w.ask(w.owner, 'GET', '/settings'))[1]; assert.deepEqual([now.target, now.most, now.brands[0].answers], [10, 12, [{ they: 'Too costly', say: 'I see' }]]);
  assert.ok((await save(brand([]))).ok); now = (await w.ask(w.owner, 'GET', '/settings'))[1]; assert.deepEqual(now.brands[0].answers, []);
  w.b.setSetting('caller', { target: 200 }); now = (await w.ask(w.owner, 'GET', '/settings'))[1]; assert.deepEqual([now.target, now.most], [30, 40], 'saved by an older version');
});
