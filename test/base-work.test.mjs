// What tools share besides the customers: history, next steps, numbers, brands, undo, the one lock, and Today.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeOffice, MEET, RAJ } from './helpers/base.mjs';
import { giveAccess } from '../base/access.mjs';
import { groupOf, sortJobs } from '../base/today.mjs';
import { hidePeople } from '../base/text.mjs';
import { makeTools } from '../base/tools.mjs';

const DAY = 86400_000, HOUR = 3600_000;

// ---------- history ----------
test('the history takes only its own words, and shows past emails and answers without copying them', () => {
  const w = makeOffice(), key = w.lead({ outreach_status: 'replied' }), t = w.clock.t; w.message(key, { sent_at: t - 3 * DAY }); w.message(key, { test: 1 }); const r = w.db.prepare(`INSERT INTO replies (lead_key,message_id,subject,body,received_at,label,test) VALUES (?,?,'Re','Yes please',?,?,?)`); r.run(key, '<1>', t - DAY, 'unsure', 0); r.run(key, '<2>', t - DAY, 'auto', 0); r.run(key, '<3>', t - DAY, 'unsure', 1); w.b.customers.fill(); const id = w.of('leader', key);
  w.b.history.add({ customerId: id, brandId: RAJ, tool: 'caller', what: 'call', text: 'Talked', said: 'ठीक आहे', language: 'mr', user: w.gita }); assert.deepEqual(w.b.history.of(id, w.owner).map(h => [h.what, h.said, h.by]), [['call', 'ठीक आहे', 'Sample 2'], ['reply', 'Yes please', null], ['email_sent', null, null]]); assert.equal(w.count('history'), 1);
  for (const [h, re] of [[{ what: 'called' }, /not a word/], [{ what: 'client' }, /written by the base/], [{ what: 'never' }, /written by the base/], [{ what: 'paid', amountPaise: 10.5 }, /whole paise/], [{ what: 'call', tool: undefined }, /needs the tool/], [{ what: 'call', brandId: 9 }, /no such brand/]]) assert.throws(() => w.b.history.add({ customerId: id, tool: 'caller', ...h }), re);
  assert.ok(w.b.history.add({ tool: 'caller', what: 'call' }).error, 'a call needs a customer'); assert.ok(w.b.history.add({ tool: 'poster', what: 'post', brandId: MEET }).id); assert.ok(w.b.history.add({ tool: 'caller', what: 'call', customerId: 999 }).error);
});
test('counting leaves out tests, what was undone, and the other brand', () => {
  const w = makeOffice(), { id } = w.add(), at = w.clock.t, add = (d) => w.b.history.add({ customerId: id, brandId: RAJ, tool: 'quoter', what: 'paid', amountPaise: 150000, user: w.owner, ...d }); add(); add(); add({ test: true }); add({ brandId: MEET }); w.db.prepare('UPDATE history SET undone_at=1 WHERE id=?').run(add().id);
  const count = (d) => w.b.history.count({ from: at, to: at + 1, user: w.owner, ...d }); assert.deepEqual(count({ brandId: RAJ }), { paid: { n: 2, paise: 300000 } }); assert.deepEqual(count(), { paid: { n: 3, paise: 450000 } }); assert.deepEqual(count({ from: at + 1, to: at + 2 }), {});
});

// ---------- next steps ----------
test('a no closes planned emails of that brand, wherever it was said, and Undo opens them', () => {
  const w = makeOffice(), { id } = w.add({ name: 'Demo Studio', email: 'hi@demo.example' }), add = (type, brandId) => w.b.next.add({ type, customerId: id, brandId, fill: { why: 'They asked' }, user: w.gita }).id, mail = add('email', RAJ), call = add('call', RAJ), other = add('email', MEET), sample = add('sample', RAJ), how = () => [mail, call, other, sample].map(s => { const x = w.b.next.get(s, w.gita); return x.doneAt ? x.how : 'open'; });
  const r = w.b.undo.around(w.gita, () => w.b.customers.setStatus(id, RAJ, 'lost', w.gita)); assert.deepEqual(how(), ['lost', 'lost', 'open', 'open']); assert.equal(w.b.undo.back(r.undo, w.gita).error, undefined); assert.deepEqual(how(), ['open', 'open', 'open', 'open']);
});
test('the same step twice is one step: the note is added, the earlier day kept, and a promised time stays', () => {
  const w = makeOffice(), { id } = w.add(), t = w.clock.t, add = (d) => w.b.next.add({ type: 'call', customerId: id, brandId: RAJ, fill: { why: 'They asked' }, user: w.owner, dueAt: t + 5 * DAY, ...d }), a = add({ note: 'One' }); assert.equal(a.existed, false);
  assert.deepEqual(add({ note: 'Two', dueAt: t + DAY }), { id: a.id, existed: true }); add({ note: 'Two', dueAt: t + 9 * DAY }); let s = w.b.next.get(a.id, w.owner); assert.deepEqual([s.note, s.dueAt, s.tool], ['One\nTwo', t + DAY, 'caller']);
  add({ dueAt: t + 3 * DAY, when: 'at' }); add({ dueAt: t }); s = w.b.next.get(a.id, w.owner); assert.deepEqual([s.dueAt, s.when], [t + 3 * DAY, 'at']); assert.ok(w.b.next.move(a.id, t + 4 * DAY, 'at', w.owner).ok); assert.equal(w.b.next.get(a.id, w.owner).dueAt, t + 4 * DAY);
  assert.ok(w.b.next.done(a.id, 'Talked', w.gita).ok); const again = w.b.next.done(a.id, 'x', w.owner); assert.equal(again.how, 'Talked'); assert.match(again.error, /already done: Talked/); assert.ok(w.b.next.move(a.id, t, 'day', w.owner).error); assert.notEqual(add().id, a.id);
});
test('a call needs a reason when they never talked to us, and a brand that calls', () => {
  const w = makeOffice(), { id } = w.add(), call = (d = {}) => w.b.next.add({ type: 'call', customerId: id, brandId: RAJ, user: w.owner, ...d }); assert.match(call().error, /Say why/); assert.match(call({ fill: { why: ' ' } }).error, /Say why/); assert.match(call({ brandId: MEET, fill: { why: 'x' } }).error, /Meeticulous doesn't use calls/); assert.match(w.b.next.add({ type: 'quote', customerId: id, brandId: MEET, user: w.owner }).error, /quotes/); assert.match(call({ brandId: null }).error, /brand/);
  w.b.history.add({ customerId: id, brandId: RAJ, tool: 'mailer', what: 'reply', said: 'Yes' }); assert.ok(call().id); assert.throws(() => call({ type: 'dance' }), /not a kind/); assert.throws(() => call({ when: 'soon' }), /when/); assert.match(call({ customerId: null }).error, /customer/); assert.ok(w.b.next.add({ type: 'idea', note: 'A post', user: w.owner }).id);
});
test('joining two customers leaves one open step of each kind', () => {
  const w = makeOffice(), a = w.add().id, b = w.add({ name: 'Demo B' }).id, t = w.clock.t; for (const [id, note, d] of [[a, 'One', 5], [b, 'Two', 2]]) w.b.next.add({ type: 'sample', customerId: id, brandId: RAJ, note, dueAt: t + d * DAY, user: w.owner }); w.b.customers.join(a, b, w.owner); const open = w.b.next.open({ user: w.owner }); assert.deepEqual(open.map(s => [s.note, s.dueAt]), [['One\nTwo', t + 2 * DAY]]);
});

// ---------- undo ----------
const TABLES = ['customers', 'customer_contacts', 'customer_brands', 'customer_sources', 'customer_apart', 'customer_numbers', 'next_actions', 'never_sites', 'dnc', 'gmaps_leads', 'messages'], picture = (w) => Object.fromEntries(TABLES.map(t => [t, w.db.prepare(`SELECT * FROM ${t} ORDER BY 1,2`).all().map(r => ({ ...r }))]));
test('undo puts back exactly what was there, whatever was done', () => {
  const make = () => { const w = makeOffice(), key = w.lead({ outreach_status: 'interested', website: 'https://demo.example', rating: 4, last_seen: 5 }); w.message(key, { kind: 'followup1', status: 'approved' }); w.b.customers.fill(); const id = w.of('leader', key), other = w.add({ name: 'Demo B', phone: '90000 20002' }).id; for (const c of [id, other]) w.b.next.add({ type: 'sample', customerId: c, brandId: RAJ, note: 'n' + c, user: w.owner }); return { w, id, other }; };
  const work = { status: (w, id) => w.b.customers.setStatus(id, RAJ, 'client', w.owner), lost: (w, id) => w.b.customers.setStatus(id, RAJ, 'lost', w.owner), never: (w, id) => w.b.dnc.block(id, 'x', w.owner), stop: (w, id) => w.b.customers.stopEmails(id, RAJ, 'x', w.owner), add: (w) => w.add({ name: 'Demo New', phone: '90000 30003', email: 'n@new.example' }), change: (w, id, other) => w.b.customers.change(other, { name: 'Demo C', email: 'c@demo.example' }, w.owner), wrong: (w, id) => w.b.customers.wrongContact(w.b.customers.get(id, null).contacts.find(c => c.kind === 'email').id, w.owner), join: (w, id, other) => w.b.customers.join(id, other, w.owner), step: (w, id) => w.b.next.add({ type: 'call', customerId: id, brandId: RAJ, user: w.owner }), again: (w, id) => w.b.next.add({ type: 'sample', customerId: id, brandId: RAJ, note: 'more', user: w.owner }), done: (w, id) => w.b.next.done(w.b.next.open({ user: w.owner }).find(s => s.customerId === id).id, 'x', w.owner), idea: (w) => w.b.next.add({ type: 'idea', note: 'x', user: w.owner }) };
  for (const [name, fn] of Object.entries(work)) {
    const { w, id, other } = make(), before = picture(w), lines = w.b.history.of(id, null).length, r = w.b.undo.around(w.owner, () => fn(w, id, other) ?? { ok: true }); assert.ok(r.undo, name); assert.notDeepEqual(picture(w), before, name);
    assert.match(w.b.undo.back(r.undo, w.gita).error, /Only the person/); assert.deepEqual(w.b.undo.back(r.undo, w.owner), { ok: true, said: 'Undone' }, name); assert.deepEqual(picture(w), before, name); assert.equal(w.b.history.of(id, null).length, lines, name); assert.match(w.b.undo.back(r.undo, w.owner).error, /too late/, 'once');
  }
});
test('undo is refused after 10 seconds, and when someone changed it since', () => {
  const w = makeOffice(), { id } = w.add(), go = (s) => w.b.undo.around(w.owner, () => w.b.customers.setStatus(id, RAJ, s, w.owner)).undo; let u = go('contacted'); w.clock.add(10_001); assert.match(w.b.undo.back(u, w.owner).error, /too late/);
  u = go('replied'); w.b.customers.setStatus(id, RAJ, 'interested', w.gita); assert.match(w.b.undo.back(u, w.owner).error, /changed again/); assert.equal(w.b.customers.get(id, null).brands[RAJ].status, 'interested');
  const n = w.b.undo.around(w.owner, () => w.add({ name: 'Demo New' })); w.b.history.add({ customerId: n.id, tool: 'caller', what: 'note', text: 'x', user: w.gita }); assert.match(w.b.undo.back(n.undo, w.owner).error, /changed again/); assert.ok(w.b.customers.get(n.id, null));
});
test('work that says no, or breaks, leaves nothing behind and nothing to undo', () => {
  const w = makeOffice(), before = picture(w); assert.deepEqual(w.b.undo.around(w.owner, () => { w.add(); return { error: 'No.' }; }), { error: 'No.' }); assert.throws(() => w.b.undo.around(w.owner, () => { w.add(); throw new Error('broke'); }), /broke/); assert.throws(() => w.b.undo.around(w.owner, async () => {}), /at once/); assert.throws(() => w.b.undo.around(null, () => {}), /the person/); assert.deepEqual(picture(w), before); assert.equal(w.db.isTransaction, false); assert.ok(w.add().id);
});
test("a tool's own rows go back in the same step, or nothing does", () => {
  const w = makeOffice(), { id } = w.add(); let mine = 1, no = true; const u = w.b.undo.around(w.owner, () => { mine = 2; return w.b.customers.setStatus(id, RAJ, 'contacted', w.owner); }, () => { if (no) return { error: 'The email has left.' }; mine = 1; }).undo;
  assert.equal(w.b.undo.back(u, w.owner).error, 'The email has left.'); assert.equal(w.b.customers.get(id, null).brands[RAJ].status, 'contacted'); no = false; assert.ok(w.b.undo.back(u, w.owner).ok); assert.deepEqual([mine, w.b.customers.get(id, null).brands[RAJ].status], [1, 'new']);
});

// ---------- the lock ----------
test('two searches share the lock, anything else runs alone, in the order they came', async () => {
  const w = makeOffice(), log = [], ends = {}, run = (kind, name) => w.b.busy(kind, () => { log.push(name); return new Promise(ok => { ends[name] = ok; }); }), tick = () => new Promise(r => setTimeout(r, 5));
  const all = [run('search', 's1'), run('search', 's2'), run('search', 's3'), run('pictures', 'p'), run('search', 's4')]; await tick(); assert.deepEqual(log, ['s1', 's2']); assert.deepEqual(w.b.busy.running(), { running: ['search', 'search'], waiting: ['search', 'pictures', 'search'] });
  ends.s1(); await tick(); assert.deepEqual(log.slice(2), ['s3']); ends.s2(); await tick(); assert.equal(log.length, 3); ends.s3(); await tick(); assert.deepEqual(log.slice(3), ['p']); ends.p(); await tick(); assert.deepEqual(log.slice(4), ['s4']); ends.s4(); await Promise.all(all);
  await assert.rejects(w.b.busy('pictures', () => { throw new Error('broke'); }), /broke/); assert.equal(await w.b.busy('pictures', () => 7), 7, 'a break frees it');
});

// ---------- brands, the owner's address, text ----------
test('both brands are there, with what the older settings say now, and no prices', () => {
  const w = makeOffice(); w.O.setSetting('identity', { senderName: 'Olive', legalName: 'Sample LLP' }); w.O.setSetting('voice', 'Warm'); const [r, m] = w.b.brands.all(); assert.deepEqual([r.id, r.name, r.sender.name, r.voice, r.calls, r.prices], [1, 'Rajmudra Media', 'Olive', 'Warm', true, []]); assert.deepEqual([m.id, m.name, m.sender.name, m.calls, m.quotes, m.prices], [2, 'Meeticulous', 'Olive', false, false, []]); assert.ok(m.rules && m.facts); assert.equal(w.b.brands.get(3), null);
});
test("only the owner sets the owner's address", () => { const w = makeOffice(); assert.equal(w.b.owner.email(), ''); assert.ok(w.b.owner.setEmail('a@demo.example', w.gita).error); assert.ok(w.b.owner.setEmail('nope', w.owner).error); assert.ok(w.b.owner.setEmail(' Olive@Demo.example ', w.owner).ok); assert.equal(w.b.owner.email(), 'olive@demo.example'); });
test('numbers are hidden behind other spaces, other dashes and the end of a line too, and what only looks like one stays', () => {
  for (const [x, is] of [['90000–12345', '[phone]'], ['90000 – 12345', '[phone]'], ['90000\u00a012345', '[phone]'], ['90000\u200912345', '[phone]'], ['90000\u202f12345', '[phone]'], ['90000\n12345', '[phone]'], ['90000\r\n12345', '[phone]'], ['+91–90000–12345', '[phone]'], ['९००००–१२३४५', '[phone]'], ['०७१२–२२३४५६७', '[phone]'], ['022–2345\u00a06789', '[phone]'], ['75\n90000\n12345', '75\n[phone]'], ['2026\n90000\n12345\n2027', '2026\n[phone]\n2027'], ['call 2234\u00a0567', 'call [phone]']]) assert.equal(hidePeople(x), is, JSON.stringify(x));
  for (const x of ['2026–2027', '2024\n2025\n2026\n2027', '₹25,000–40,000', '₹25000–40000', '₹75000–90000', 'Rs. 75000–90000', '₹75,000\n₹90,000', '1,50,000–2,00,000', '18\u00a0000–25\u00a0000', '12–01–2026', '10:00–18:30', '09–11\n12–14\n15–17', '440010\n440022', '600001\n600002\n600003', '440010–440022', 'Q-2026-0012', 'Q–2026–0012', '7–10 days\n90–100 words', '4.8\u00a0(120)', '90000,12345', '90000/12345', 'me at example dot com']) assert.equal(hidePeople(x), x, JSON.stringify(x));
});
test('numbers and addresses are hidden, in Marathi digits too', () => assert.equal(hidePeople('Call ९००००१०००१ or +91 90000 10001, a@b.example. Open १० to 6, ४४००२२.'), 'Call [phone] or [phone], [email]. Open १० to 6, ४४००२२.'));

// ---------- Today ----------
test('late first, then what waits for a yes, today, later, and folded last', () => {
  const now = Date.parse('2026-12-29T10:00:00+05:30'), at = (h, when = 'day', d = {}) => ({ dueAt: now + h * HOUR, when, ...d }); assert.deepEqual([at(-1), at(-11), at(-0.2, 'at'), at(-0.3, 'at'), at(-9, 'by'), at(15), at(1, 'after'), at(-30, 'day', { approve: true }), at(-30, 'day', { folded: 'No answer' })].map(j => groupOf(j, now)), ['today', 'late', 'today', 'late', 'today', 'later', 'today', 'approve', 'folded']);
  assert.deepEqual(sortJobs([at(40, 'day', { id: 5 }), at(2, 'day', { id: 4, order: 1 }), at(2, 'day', { id: 3 }), at(0, 'day', { id: 2, approve: true }), at(-30, 'day', { id: 1 })], now).map(j => j.id), [1, 2, 3, 4, 5]);
  assert.deepEqual(sortJobs([at(1, 'day', { id: 3, rank: 2 }), at(5, 'day', { id: 1 }), at(3, 'day', { id: 2, rank: 1 }), at(-30, 'day', { id: 0, rank: 9 })], now).map(j => j.id), [0, 1, 2, 3], 'rank comes before time, inside its group');
});
test('Today shows the jobs of the tools someone may open, and the steps of the others as reminders', () => {
  const w = makeOffice(), { id } = w.add({ name: 'Demo Salon' }), tool = (tid, access, d = {}) => ({ id: tid, name: tid, why: null, tool: { id: tid, name: tid, access, changes: [], start: () => ({ today: () => [{ id: tid + '-1', type: 'x', title: tid, dueAt: w.clock.t, when: 'day' }], routes: [], jobs: [], claude: [], ...d }) } });
  const tools = makeTools({ O: w.O, now: w.clock.now, log: () => {}, found: [tool('maker', 'team'), tool('quoter', 'owner'), tool('falls', 'team', { today() { throw new Error('x'); } }), tool('hidden', 'named')] }), b = tools.base; giveAccess(w.db, w.ravi.id, 'hidden', true);
  for (const type of ['call', 'sample', 'quote']) b.next.add({ type, customerId: id, brandId: RAJ, line: type, fill: { why: 'x' }, user: w.owner }); const seen = (u) => tools.today(u).map(j => [j.title, !!j.reminder]);
  assert.deepEqual(seen(w.gita), [['maker', false], ['Demo Salon', true]], 'Caller is not built yet'); assert.deepEqual(seen(w.owner), [['maker', false], ['quoter', false], ['Demo Salon', true]]); assert.deepEqual(seen(w.ravi).map(x => x[0]), ['maker', 'hidden', 'Demo Salon']); assert.deepEqual(b.today(w.gita).length, 2);
  tools.switchTool(w.owner, 'maker', false); assert.deepEqual(tools.today(w.gita).filter(j => j.reminder).map(j => j.type).sort(), ['call', 'sample']); assert.deepEqual(tools.today({ ...w.gita, active: 0 }), []);
});
