// The base's own addresses: who sees what, who may do what, and what each change leaves behind.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { allTools, findTools, changeTools, makeTools } from '../base/tools.mjs';
import { makeOffice, MEET, RAJ } from './helpers/base.mjs';

const DAY = 86_400_000, DIR = fileURLToPath(new URL('./fixtures/tools', import.meta.url));
async function office(found = []) {
  const w = makeOffice(); if (found.length) changeTools(w.db, found, { log: () => {} });
  const tools = makeTools({ O: w.O, found, now: w.clock.now, log: () => {} });
  const ask = async (user, method, p, body = {}) => { const r = await tools.answer(user, method, new URL('/api/base' + p, 'http://localhost'), async () => JSON.stringify(body)); return { code: r.code, ...r.data }; };
  return { ...w, tools, get: (user, p) => ask(user, 'GET', p), post: (user, p, body) => ask(user, 'POST', p, body) };
}

test('someone without Prospector sees no name, number, double, step or job from there, on any address', async () => {
  const w = await office(), p = w.prospect('secret-coach.example'); w.b.customers.fill(); const id = w.of('prospector', p);
  w.db.prepare(`INSERT INTO prospect_replies (prospect_id,message_id,from_email,subject,body,received_at,label,test) VALUES (?,'<x@secret>','me@secret-coach.example','Re','Tell me more',?,'interested',0)`).run(p, w.clock.t);
  w.b.next.add({ type: 'email', customerId: id, brandId: MEET, user: w.ravi }); w.b.customers.setStatus(id, MEET, 'interested', w.ravi);
  for (const path of ['/start', '/today', '/customers', '/find?text=secret', '/doubles']) { assert.doesNotMatch(JSON.stringify(await w.get(w.gita, path)), /secret|prospects/i, path); }
  assert.equal((await w.get(w.gita, '/start')).brands[1].customers, 0); assert.equal((await w.get(w.gita, `/customers/${id}`)).code, 400);
  for (const [path, body] of [['change', { name: 'X' }], ['note', { text: 'hi' }], ['status', { brandId: MEET, status: 'lost' }], ['never', {}], ['stop-emails', { brandId: MEET }], ['step', { type: 'email', brandId: MEET }], ['separate', {}]]) assert.match((await w.post(w.gita, `/customers/${id}/${path}`, body)).error, /find that customer/, path);
  const step = w.db.prepare('SELECT id FROM next_actions').get().id; for (const a of [['done', {}], ['move', { dueAt: w.clock.t, when: 'day' }]]) assert.match((await w.post(w.gita, `/steps/${step}/${a[0]}`, a[1])).error, /find that step/);
  const contact = w.db.prepare('SELECT id FROM customer_contacts WHERE customer_id=?').get(id).id; assert.match((await w.post(w.gita, `/contacts/${contact}/wrong`)).error, /find that/);
  assert.match(JSON.stringify(await w.get(w.ravi, '/today')), /secret-coach/); assert.match(JSON.stringify(await w.get(w.ravi, '/customers')), /secret-coach/);
});

test('both halves of one customer: the open one shows nothing of the private one', async () => {
  const w = await office(), key = w.lead({ name: 'Sample Yoga', website: 'https://yoga.example', outreach_status: 'contacted' }), p = w.prospect('yoga.example'); w.b.customers.fill(); const id = w.of('leader', key);
  w.b.customers.setStatus(w.of('prospector', p), MEET, 'client', w.ravi);
  const open = (await w.get(w.gita, '/customers')).customers, all = (await w.get(w.ravi, '/customers')).customers; assert.deepEqual([open.length, all.length, open[0].id, all[0].id], [1, 1, id, id]);
  assert.deepEqual([open[0].brands, all[0].brands], [{ 1: 'contacted' }, { 1: 'contacted', 2: 'client' }]); assert.doesNotMatch(JSON.stringify(await w.get(w.gita, `/customers/${id}`)), /me@yoga|"client","/);
});

test('done today: the day in India, without tests, undone work, or what this person may not see', async () => {
  const w = await office(), midnight = Date.parse('2026-12-30T00:00:00+05:30'), key = w.lead({ name: 'Sample Yoga', outreach_status: 'contacted' }), p = w.prospect('secret-coach.example'); w.b.customers.fill();
  const customerId = w.of('leader', key), secret = w.of('prospector', p), done = async (user, q = '') => (await w.get(user, '/done-today' + q)).done;
  w.clock.t = midnight - 600_000; w.b.history.add({ customerId, brandId: RAJ, tool: 'mailer', what: 'email_sent' });
  assert.deepEqual(await done(w.gita), { email_sent: 1 });
  w.clock.t = midnight + 300_000; w.b.history.add({ customerId, brandId: RAJ, tool: 'caller', what: 'call', text: 'Talked' }); w.b.history.add({ customerId, brandId: RAJ, tool: 'mailer', what: 'email_sent', test: true });
  w.b.history.add({ customerId: secret, brandId: MEET, tool: 'mailer', what: 'reply', said: 'Tell me more' });
  w.clock.t += 300_000; const note = await w.post(w.gita, `/customers/${customerId}/note`, { text: 'Asked twice' });
  assert.deepEqual([await done(w.gita), await done(w.ravi)], [{ call: 1, note: 1 }, { call: 1, note: 1, reply: 1 }]);
  await w.post(w.gita, '/undo', { token: note.undo });
  assert.deepEqual([await done(w.gita), await done(w.gita, `?brand=${RAJ}`), await done(w.ravi, `?brand=${MEET}`)], [{ call: 1 }, { call: 1 }, { reply: 1 }]);
  assert.equal((await w.get(w.gita, '/done-today?brand=99')).code, 400); assert.equal((await w.get(w.gita, '/done-today')).code, 200);
});

test('adding: once, with a choice when several match, and never someone who said no', async () => {
  const w = await office(), d = { name: 'Demo Shop', phone: '90000 20001', brandId: RAJ }, r = await w.post(w.gita, '/customers', d); assert.deepEqual([r.code, r.ok, r.existed, r.said], [200, true, false, 'Customer added']);
  const again = await w.post(w.gita, '/customers', { ...d, name: 'Other name' }); assert.deepEqual([again.id, again.existed], [r.id, true]); assert.match(again.said, /^Demo Shop is here already/);
  await w.post(w.gita, '/customers', { name: 'Demo Shop 2', email: 'two@shop.example', brandId: RAJ }); const both = await w.post(w.gita, '/customers', { name: 'X', phone: '90000 20001', email: 'two@shop.example' }); assert.equal(both.code, 400); assert.equal(both.matches.length, 2);
  await w.post(w.gita, `/customers/${r.id}/never`, { why: 'Asked us to stop' }); const no = await w.post(w.gita, '/customers', d); assert.deepEqual([no.code, no.never], [400, true]);
  for (const body of [{}, { name: '' }, { name: 'X', phone: 'abc' }, { name: 'X', brandId: 99 }, { name: { a: 1 }, phone: [1], brandId: 'x' }]) assert.equal((await w.post(w.gita, '/customers', body)).code, 400, JSON.stringify(body));
});

test('a blocked customer: no step, no button, no job, and only the owner allows again. Undo puts it back', async () => {
  const w = await office((await allTools()).found.filter(f => f.id === 'mailer')), key = w.lead({ outreach_status: 'replied' }); w.b.customers.fill(); const id = w.of('leader', key);
  w.db.prepare(`INSERT INTO replies (lead_key,message_id,from_email,body,received_at,label) VALUES (?,'<r1@demo>','x@demo.example','Please stop <b>now</b>',?,'later')`).run(key, w.clock.t);
  assert.equal((await w.get(w.gita, '/today')).jobs.length, 1); const step = await w.post(w.gita, `/customers/${id}/step`, { type: 'email', brandId: RAJ }); assert.equal(step.said, 'Saved for Mailer');
  const r = await w.post(w.gita, `/customers/${id}/never`, { why: 'Asked us to stop' }); assert.ok(r.undo); assert.deepEqual((await w.get(w.gita, '/today')).jobs, []);
  const c = await w.get(w.gita, `/customers/${id}`); assert.deepEqual([c.customer.never, c.can, c.steps], [true, [], []]); assert.equal((await w.post(w.gita, `/customers/${id}/step`, { type: 'email', brandId: RAJ })).code, 400); assert.match((await w.post(w.gita, `/customers/${id}/never`)).error, /already/);
  assert.equal((await w.post(w.gita, `/customers/${id}/allow`)).code, 403); assert.equal((await w.get(w.gita, '/never')).code, 403); assert.deepEqual((await w.get(w.owner, '/never')).customers.map(x => [x.id, x.why]), [[id, 'Asked us to stop']]);
  assert.match((await w.post(w.owner, '/undo', { token: r.undo })).error, /Only the person/); assert.equal((await w.post(w.gita, '/undo', { token: r.undo })).said, 'Undone'); assert.equal((await w.get(w.gita, '/today')).jobs.length, 2);
  await w.post(w.gita, `/customers/${id}/never`); assert.equal((await w.post(w.owner, `/customers/${id}/allow`)).ok, true); const free = await w.get(w.gita, `/customers/${id}`); assert.deepEqual([free.customer.never, free.history[0].text], [false, 'May be contacted again']);
});

test('next steps: the reason for a first call, the brand that calls, today or later, and one of each kind', async () => {
  const w = await office(), { id } = w.add({ phone: '90000 20009', email: 'a@shop.example' }); const c = await w.get(w.gita, `/customers/${id}`);
  assert.deepEqual(c.can.map(x => [x.type, x.brandId, !!x.why, !!x.reminder]), [['call', RAJ, true, true], ['email', RAJ, false, true], ['sample', RAJ, false, true], ['quote', RAJ, false, true]]);
  const step = (d) => w.post(w.gita, `/customers/${id}/step`, { type: 'call', brandId: RAJ, ...d });
  assert.match((await step({})).error, /never talked/); assert.match((await step({ why: 'Referral', dueAt: w.clock.t - 2 * DAY })).error, /later/); for (const d of [{ dueAt: 'x' }, { when: 'soon' }, { type: 'toString' }, { type: 'idea' }, { brandId: 7 }, { brandId: MEET, why: 'x' }]) assert.equal((await step({ why: 'Referral', ...d })).code, 400, JSON.stringify(d));
  const a = await step({ why: 'Referral', dueAt: w.clock.t + DAY, when: 'at' }), b = await step({ why: 'Referral' }); assert.equal(a.id, b.id); assert.equal(w.count('next_actions'), 1);
  const job = (await w.get(w.gita, '/today')).jobs[0]; assert.deepEqual([job.id, job.reminder, job.group, job.title], [`step-${a.id}`, true, 'later', 'Sample Shop']); assert.equal((await w.get(w.gita, '/customers')).customers[0].next.id, a.id);
  assert.equal((await w.post(w.gita, `/steps/${a.id}/move`, { dueAt: w.clock.t + 3 * DAY, when: 'day' })).said, 'Moved'); assert.equal((await w.post(w.gita, `/steps/${a.id}/done`)).said, 'Done'); assert.match((await w.post(w.gita, `/steps/${a.id}/done`)).error, /already done/, 'a second click'); assert.deepEqual((await w.get(w.gita, '/today')).jobs, []);
});

test('one customer: what was said, how far they are, details, notes, status, and a wrong number', async () => {
  const w = await office(), key = w.lead({ name: 'Sample Physio', outreach_status: 'contacted' }); w.message(key, { sent_at: w.clock.t - 9 * DAY }); w.b.customers.fill(); const id = w.of('leader', key);
  w.b.history.add({ customerId: id, brandId: RAJ, tool: 'caller', what: 'call', text: 'Talked for 4 minutes', said: 'Wants a sample first', user: w.gita });
  let c = await w.get(w.gita, `/customers/${id}`); assert.deepEqual(c.wire.map(x => x.done), [true, true, true, false, false, false]); assert.equal(c.history[0].said, 'Wants a sample first'); assert.equal(c.wire[1].at, w.clock.t - 9 * DAY);
  assert.equal((await w.post(w.gita, `/customers/${id}/status`, { brandId: RAJ, status: 'client' })).said, 'Now a client'); c = await w.get(w.gita, `/customers/${id}`); assert.deepEqual(c.wire.map(x => [x.done, x.skipped]).slice(3), [[false, true], [false, true], [true, false]]); assert.ok(c.can.some(x => x.type === 'report'));
  assert.match((await w.post(w.gita, `/customers/${id}/status`, { brandId: RAJ, status: 'interested' })).error, /client already/); for (const d of [{ brandId: RAJ, status: 'new' }, { status: 'lost' }, {}]) assert.equal((await w.post(w.gita, `/customers/${id}/status`, d)).code, 400);
  assert.equal((await w.post(w.gita, `/customers/${id}/note`, { text: '  ' })).code, 400); const note = await w.post(w.gita, `/customers/${id}/note`, { text: 'Closed on Monday' }); assert.equal((await w.get(w.gita, `/customers/${id}`)).history[0].text, 'Closed on Monday'); await w.post(w.gita, '/undo', { token: note.undo }); assert.notEqual((await w.get(w.gita, `/customers/${id}`)).history[0].text, 'Closed on Monday');
  assert.equal((await w.post(w.gita, `/customers/${id}/change`, { area: 'Sadar', email: 'new@shop.example' })).said, 'Details saved'); assert.equal((await w.post(w.gita, `/customers/${id}/change`, { never_at: 1 })).code, 400); assert.equal((await w.post(w.gita, `/customers/${id}/change`, { name: '' })).code, 400);
  const phone = (await w.get(w.gita, `/customers/${id}`)).customer.contacts.find(x => x.kind === 'phone'); await w.post(w.gita, `/contacts/${phone.id}/wrong`); assert.ok(!(await w.get(w.gita, `/customers/${id}`)).can.some(x => x.type === 'call')); assert.equal((await w.get(w.gita, '/customers')).customers[0].phone, false);
});

test('a person to ask for is kept with a number or an email, never lost without a word', async () => {
  const w = await office(), none = await w.post(w.gita, '/customers', { name: 'Demo Shop', person: 'Demo Asha', brandId: RAJ }); assert.match(none.error, /phone number or email/); assert.equal(none.box, 'person');
  const { id } = await w.post(w.gita, '/customers', { name: 'Demo Shop', brandId: RAJ }); assert.match((await w.post(w.gita, `/customers/${id}/change`, { person: 'Demo Asha' })).error, /phone number or an email/);
  await w.post(w.gita, `/customers/${id}/change`, { person: 'Demo Asha', phone: '90000 20009' }); const person = async () => (await w.get(w.gita, `/customers/${id}`)).customer.contacts[0].person; assert.equal(await person(), 'Demo Asha');
  await w.post(w.gita, `/customers/${id}/change`, { person: '' }); assert.equal(await person(), null);
});

test('possible doubles: joined or kept apart by a person', async () => {
  const w = await office(), a = w.lead({ name: 'Demo A', phone: '90000 30001', outreach_status: 'contacted' }), b = w.lead({ name: 'Demo B', phone: '90000 30001', outreach_status: 'contacted' }); w.b.customers.fill(); const [x, y] = [w.of('leader', a), w.of('leader', b)];
  assert.equal((await w.get(w.gita, '/start')).doubles, 1); assert.deepEqual((await w.get(w.gita, '/doubles')).pairs[0].why, ['phone']);
  const r = await w.post(w.gita, '/join', { keep: y, other: x }); assert.equal(r.said, 'Joined'); assert.deepEqual((await w.get(w.gita, '/customers')).customers.map(c => c.id), [y]); await w.post(w.gita, '/undo', { token: r.undo });
  await w.post(w.gita, '/apart', { a: x, b: y }); assert.equal((await w.get(w.gita, '/doubles')).pairs.length, 0); assert.equal((await w.get(w.gita, '/customers')).customers.length, 2); assert.equal((await w.post(w.gita, '/join', { keep: x, other: 'z' })).code, 400);
});

test('brands and tools: the owner only, and a tool that is broken says why', async () => {
  const w = await office(await findTools(DIR)); assert.equal((await w.post(w.gita, `/brands/${RAJ}`, { name: 'X', languages: ['en'] })).code, 403); assert.equal((await w.post(w.gita, '/tools/adder', { on: false })).code, 403);
  const before = w.b.brands.get(RAJ); assert.equal((await w.post(w.owner, `/brands/${RAJ}`, { name: '<b>Sample Studio</b>', city: 'Nagpur', languages: ['mr', 'en'] })).said, 'Saved'); const now = w.b.brands.get(RAJ); assert.deepEqual([now.name, now.city, now.languages, now.calls, now.quotes], ['<b>Sample Studio</b>', 'Nagpur', ['en', 'mr'], before.calls, before.quotes]);
  for (const d of [{ name: '', languages: ['en'] }, { name: 'X', languages: [] }, { name: 'X', languages: ['fr'] }, { name: 'X' }]) assert.equal((await w.post(w.owner, `/brands/${RAJ}`, d)).code, 400);
  const menu = async (u) => (await w.get(u, '/start')).tools, ids = (l) => l.map(t => t.id);
  const broken = (l) => l.find(t => t.id === 'breaker'); assert.ok(broken(await menu(w.owner)).why); assert.equal(broken(await menu(w.gita)), undefined, 'a tool that never loaded says nothing about who may open it');
  assert.equal((await w.post(w.owner, '/tools/adder', { on: false })).said, 'Adder is off'); assert.equal((await menu(w.owner)).find(t => t.id === 'adder').on, false); assert.equal((await w.post(w.owner, '/tools/nothing', { on: false })).code, 400); assert.equal((await w.post(w.owner, '/tools/base', { on: false })).code, 400); assert.equal((await w.post(w.owner, '/tools/adder', {})).code, 400);
});

test('500 customers are listed quickly', async () => {
  const w = await office(); for (let i = 0; i < 500; i++) w.message(w.lead({ outreach_status: 'contacted' })); w.b.customers.fill(); await w.get(w.gita, '/customers');
  const at = performance.now(), r = await w.get(w.gita, '/customers'), took = performance.now() - at; assert.equal(r.customers.length, 500); assert.ok(took < 1500, `${Math.round(took)} ms`);
});

test('a block by someone else stands: no earlier Undo takes it away, brings emails back or breaks', async () => {
  const LATER = /changed again since/, w = await office(), key = w.lead({ outreach_status: 'contacted' }), draft = w.message(key, { status: 'draft' }); w.b.customers.fill(); const id = w.of('leader', key), undo = (r) => w.post(w.gita, '/undo', { token: r.undo });
  const never = () => w.get(w.gita, `/customers/${id}`).then(c => c.customer.never);
  const first = await w.post(w.gita, `/customers/${id}/never`, { why: 'Asked us' }); assert.match((await w.post(w.ravi, `/customers/${id}/never`)).error, /already/); assert.match((await undo(first)).error, LATER); assert.equal(await never(), true);
  const bare = w.add({ name: 'Demo Bare' }).id, one = await w.post(w.gita, `/customers/${bare}/never`); await w.post(w.ravi, `/customers/${bare}/never`); assert.match((await undo(one)).error, LATER); // no number, address or website to go by
  await w.post(w.owner, `/customers/${id}/allow`); w.db.prepare(`UPDATE messages SET status='draft', skip_reason=NULL WHERE id=?`).run(draft);
  const stop = await w.post(w.gita, `/customers/${id}/stop-emails`, { brandId: RAJ }); await w.post(w.ravi, `/customers/${id}/never`); assert.match((await undo(stop)).error, LATER); assert.equal(w.db.prepare('SELECT status s FROM messages WHERE id=?').get(draft).s, 'skipped');
  const other = w.add({ name: 'Demo Two', phone: '90000 20031' }).id; await w.post(w.gita, `/customers/${other}/step`, { type: 'email', brandId: RAJ });
  const done = await w.post(w.gita, `/steps/${w.db.prepare('SELECT id FROM next_actions WHERE customer_id=?').get(other).id}/done`); await w.post(w.ravi, `/customers/${other}/never`); const r = await undo(done); assert.equal(r.code, 400); assert.match(r.error, LATER);
});

test('only words are saved as details, only a real brand counts, and a step is for today or later', async () => {
  const w = await office(), { id } = w.add({ name: 'Demo Words', phone: '90000 20041' });
  for (const [path, body] of [['/customers', { name: { a: 1 } }], ['/customers', { name: 'X', area: ['a'] }], ['/customers', { name: 'X', brandId: true }], ['/customers', { name: 'X', brandId: [1] }], [`/customers/${id}/change`, { name: { a: 1 } }], [`/customers/${id}/note`, { text: 'Hi', brandId: true }], ['/brands/1', { name: { a: 1 }, city: '', languages: ['en'] }], ['/brands/1', { name: 'X', city: 5, languages: ['en'] }]]) assert.equal((await w.post(w.owner, path, body)).code, 400, path + JSON.stringify(body));
  const add = (dueAt) => w.post(w.gita, `/customers/${id}/step`, { type: 'email', brandId: RAJ, dueAt, when: 'day' }), start = Math.floor((w.clock.t + 19_800_000) / DAY) * DAY - 19_800_000;
  assert.match((await add(start - 1)).error, /today or a later/); assert.equal((await add(start)).ok, true); const step = w.db.prepare('SELECT id FROM next_actions').get().id;
  assert.match((await w.post(w.gita, `/steps/${step}/move`, { dueAt: start - 1, when: 'day' })).error, /today or a later/); assert.equal((await w.post(w.gita, `/steps/${step}/move`, { dueAt: start + DAY, when: 'day' })).ok, true);
});
