// Mailer as a tool: Today, each address, who may do what, Undo, the steps other tools leave, and its switch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { findTools } from '../base/tools.mjs';
import mailer from '../tools/mailer/tool.mjs';
import { mailOffice } from './helpers/mail.mjs';

const MIN = 60_000, DAY = 86_400_000, MEET = 2, RAJ = 1;
const OWNERS = ['POST /resume', 'GET /settings', 'POST /settings', 'POST /check', 'POST /test-email', 'POST /live/check', 'POST /live', 'POST /test-mode'];
// everything a person can see change. Not the times and numbers that only say an approval was tried
const all = (w) => JSON.stringify([['messages', 'id,status,approved_by,approved_at,subject,body,skip_reason'], ['replies', 'id,label,label_source,handled_at'], ['mailer_drafts', '*'], ['next_actions', '*'], ['customers', '*'], ['customer_contacts', '*'], ['customer_brands', '*'], ['dnc', 'email,phone,domain'], ['gmaps_leads', 'key,name,email,outreach_status'], ['history WHERE undone_at IS NULL', '*'], ["emails_out WHERE state<>'back'", '*']].map(([t, c]) => w.db.prepare(`SELECT ${c} FROM ${t}`).all()));
const reply = (w, d = {}) => { const key = w.lead({ outreach_status: 'replied', name: 'Demo Hair' }); w.message(key, { sent_at: w.clock.t - 2 * DAY }); w.b.customers.fill(); const id = Number(w.db.prepare(`INSERT INTO replies (lead_key,message_id,from_email,subject,body,received_at,label,test,history_id) VALUES (?,?,(SELECT email FROM gmaps_leads WHERE key=?),'Re: Hi',?,?,'unsure',?,0)`).run(key, `<r${Math.random()}@x>`, key, d.body ?? 'What does it cost?', w.clock.t - MIN, d.test ?? 0).lastInsertRowid); return { key, id, customer: w.of('leader', key) }; };

test('a team member is refused what is the owner\'s, and a stranger everything', async () => {
  const w = mailOffice(), routes = mailer.start(w.start().b).routes, name = (r) => `${r.method} ${r.path}`; assert.deepEqual(routes.filter(r => r.who === 'owner').map(name).sort(), [...OWNERS].sort());
  for (const r of routes) { const p = r.path.replace(':name', 'sent').replace(':ref', 'm1').replace(':id', '1'); assert.equal((await w.ask({ ...w.gita, active: 0 }, r.method, p)).code, 403, p); if (r.who === 'owner') assert.equal((await w.ask(w.gita, r.method, p)).code, 403, p); }
  assert.deepEqual(w.said, []);
});
test('an address that names nothing is refused in words, and nothing breaks', async () => {
  const w = mailOffice(); for (const ref of ['m99', 'd99', 'o99', 'x1', 'm', '1', 'm1e9', '%27']) { for (const [verb, body] of [['save', {}], ['approve', {}], ['back', {}], ['skip', {}], ['never', {}], ['settle', { sent: true }]]) { const r = await w.post(`/emails/${ref}/${verb}`, body); assert.equal(r.code, 400, `${ref} ${verb}`); assert.ok(r.error); } assert.equal((await w.get(`/emails/${ref}`)).code, 400); }
  for (const id of ['reply-9', 'email-9', 'follow-9', 'step-9', 'problem-m9', 'problem-o9', 'x', 'step-m1']) assert.equal((await w.post(`/jobs/${id}/open`)).code, 400, id); for (const [verb, body] of [['send', { body: 'Hi' }], ['label', { label: 'done' }], ['next', { type: 'call' }]]) assert.equal((await w.post(`/replies/9/${verb}`, body)).code, 400);
  assert.equal((await w.get('/lists/secret')).code, 400); assert.equal((await w.post('/write', { key: 'nobody' })).code, 400); assert.deepEqual(w.said, []);
});
test('a first email from the list to the box: write, save, approve, and it leaves once', async () => {
  const w = mailOffice(), key = w.lead({ name: 'Sample Dental', category: 'Dentist', locality: 'Sadar', outreach_status: 'new' }), { rows, status } = await w.get('/lists/write'); assert.deepEqual(rows.map(r => [r.key, r.name, r.kind, r.area]), [[key, 'Sample Dental', 'Dentist', 'Sadar']]); assert.equal(status.live, true);
  const e = await w.post('/write', { key }); assert.deepEqual([e.kind, e.ref, e.type, e.state, e.number, e.wrong, e.customer.id], ['email', 'm1', 'first', 'draft', 1, null, null]); assert.match(e.body, /Sample Media/); assert.deepEqual(w.jobs(), [], 'looking fills no list');
  const words = { to: e.to, subject: 'A page for you', body: 'Hello,\n\nI looked at your listing. Shall I send an idea?' }; assert.deepEqual((await w.post('/emails/m1/save', words)).ok, true); assert.equal(w.jobs()[0].id, 'email-1'); assert.equal((await w.post('/jobs/email-1/open')).subject, 'A page for you');
  assert.match((await w.post('/emails/m1/approve', { ...words, body: 'Hello [name]' })).error, /\[name\]/); const warn = await w.post('/emails/m1/approve', { ...words, body: words.body + ' It costs 4999.' }); assert.equal(warn.code, 400); assert.ok(warn.warnings.length); assert.equal(w.msg(1).status, 'draft');
  const [a, b2] = [await w.post('/emails/m1/approve', words), await w.post('/emails/m1/approve', words)]; assert.ok(a.undo); assert.match(a.said, /soon/); assert.equal(b2.code, 400, 'a double click'); assert.deepEqual((await w.get('/lists/waiting')).rows.map(r => [r.ref, r.state]), [['m1', 'waiting']]); assert.deepEqual(w.jobs(), []);
  await w.go(1, 0); assert.equal(w.box.out.length, 0, 'it waits as long as Undo works'); w.clock.add(MIN); await w.go(4); assert.equal(w.box.out.length, 1); assert.deepEqual((await w.get('/lists/sent')).rows.map(r => [r.ref, r.name, r.test]), [['m1', 'Sample Dental', false]]); assert.deepEqual((await w.get('/lists/sent?q=nobody')).rows, []); assert.equal((await w.get('/status')).sent, 1);
});
test('an email that failed opens with 200: "wrong" says why, and "error" stays for a refusal', async () => {
  const w = mailOffice(), { id } = w.draft(); w.db.prepare(`UPDATE messages SET status='failed', error='The address was refused.', approved_by=1 WHERE id=?`).run(id); const who = w.person(); w.talked(who); const step = w.step(who), d = await w.post(`/jobs/step-${step}/open`); await w.post(`/emails/${d.ref}/approve`, { subject: 'Hi', body: 'Hello there' }); w.box.errors.push({ kind: 'rejected' }); w.clock.add(MIN); await w.go();
  for (const p of [`/jobs/problem-m${id}/open`, '/jobs/problem-o1/open']) { const r = await w.post(p); assert.equal(r.code, 200, p); assert.deepEqual([r.kind, r.state, r.wrong, 'error' in r], ['email', 'failed', 'The address was refused.', false], p); }
  for (const p of [`/emails/m${id}`, '/emails/o1']) assert.equal((await w.get(p)).code, 200); assert.equal((await w.post(`/emails/m${id}/back`)).said, 'Back in your drafts'); assert.equal(w.msg(id).status, 'draft');
});
test('one that came back opens as its draft. Another tool\'s has no draft here', async () => {
  const w = mailOffice(), who = w.person(); w.talked(who); const step = w.step(who), d = await w.post(`/jobs/step-${step}/open`); await w.post(`/emails/${d.ref}/approve`, { subject: 'Hi', body: 'Hello there' }); w.clock.add(1000); w.b.customers.wrongContact(w.contact(who), w.gita); w.clock.add(MIN); await w.go();
  const r = await w.get('/emails/o1'); assert.deepEqual([r.code, r.ref, r.state], [200, d.ref, 'draft']); assert.match(r.wrong, /address/); const [j] = w.jobs(); assert.equal(j.id, `step-${step}`); assert.match(j.line, /did not go/); assert.equal(j.mark, 'Failed');
  const q = w.queue(w.person()); w.b.email.takeBack(q.id); const o = await w.get(`/emails/o${q.id}`); assert.deepEqual([o.ref, o.state], [`o${q.id}`, 'cancelled']); assert.equal((await w.post(`/emails/o${q.id}/back`)).code, 400);
});
test('Undo puts back exactly what was there', async () => {
  const tries = {
    'approve a first email': async (w) => { const { id } = w.draft(); return () => w.post(`/emails/m${id}/approve`); },
    'approve one to a find we know by hand': async (w) => { const { id } = w.draft({ email: 'same@sample.example' }); w.person({ email: 'same@sample.example' }); w.b.customers.fill(); return () => w.post(`/emails/m${id}/approve`); },
    'skip it': async (w) => { const { id } = w.draft(); return () => w.post(`/emails/m${id}/skip`, { reason: 'Too big' }); },
    'never contact': async (w) => { const { id, key } = w.draft({ outreach_status: 'contacted' }); w.message(key); w.b.customers.fill(); return () => w.post(`/emails/m${id}/never`); },
    'never contact a find nobody worked on': async (w) => { const { id } = w.draft(); return () => w.post(`/emails/m${id}/never`); },
    'approve a step': async (w) => { const who = w.person(); w.talked(who); const d = await w.post(`/jobs/step-${w.step(who)}/open`); await w.post(`/emails/${d.ref}/save`, { subject: 'Hi', body: 'Hello there' }); return () => w.post(`/emails/${d.ref}/approve`); },
    'skip a step': async (w) => { const who = w.person(); w.talked(who); const d = await w.post(`/jobs/step-${w.step(who)}/open`); return () => w.post(`/emails/${d.ref}/skip`, { reason: 'Later' }); },
    'never contact from a step': async (w) => { const who = w.person(); w.talked(who); const d = await w.post(`/jobs/step-${w.step(who)}/open`); return () => w.post(`/emails/${d.ref}/never`); },
    'answer': async (w) => { const r = reply(w); return () => w.post(`/replies/${r.id}/send`, { body: 'From 9,000.' }); },
    ...Object.fromEntries(['interested', 'later', 'no', 'stop', 'done'].map(label => [`mark ${label}`, async (w) => { const r = reply(w); return () => w.post(`/replies/${r.id}/label`, { label }); }])),
    'later with a day': async (w) => { const r = reply(w); return () => w.post(`/replies/${r.id}/later`, { dueAt: w.clock.t + 40 * DAY }); },
    'a call after a reply': async (w) => { const r = reply(w); return () => w.post(`/replies/${r.id}/next`, { type: 'call', dueAt: w.clock.t + DAY, when: 'day', note: 'Ask for Asha' }); },
    'a sample after a reply': async (w) => { const r = reply(w); return () => w.post(`/replies/${r.id}/next`, { type: 'sample' }); },
  };
  for (const [what, prepare] of Object.entries(tries)) {
    const w = mailOffice(), act = await prepare(w), before = all(w), jobs = JSON.stringify(w.jobs()), r = await act(); assert.equal(r.code, 200, `${what}: ${r.error}`); assert.ok(r.undo && r.said, what); assert.notEqual(all(w), before, what); assert.ok(w.undo(r, w.owner).error, `${what}: only the person who did it`);
    const u = w.undo(r); assert.equal(u.said, 'Undone', `${what}: ${u.error}`); const now = JSON.parse(all(w)), was = JSON.parse(before); if (what === 'answer') now[0] = now[0].filter(m => m.status !== 'draft'); assert.deepEqual(now, was, what); assert.equal(JSON.stringify(w.jobs()), jobs, what); w.clock.add(MIN); await w.go(2); assert.equal(w.box.out.length, 0, what);
  }
  const w = mailOffice(), { id } = w.draft(), r = await w.post(`/emails/m${id}/approve`); w.clock.add(11_000); assert.match(w.undo(r).error, /too late/i); await w.go(); assert.equal(w.box.out.length, 1);
});
test('someone who said no gets nothing: by the address, the route or SQL', async () => {
  const w = mailOffice(), { id } = w.draft({ outreach_status: 'contacted' }), key = w.msg(id).lead_key, who = w.person(); w.talked(who); w.message(key); w.b.customers.fill(); const step = w.step(who), d = await w.post(`/jobs/step-${step}/open`); const r = reply(w);
  for (const c of [w.of('leader', key), who, r.customer]) assert.ok(!w.b.dnc.block(c, 'Asked us', w.gita).error); assert.deepEqual(w.jobs(), []);
  w.db.prepare(`UPDATE messages SET status='draft', skip_reason=NULL WHERE id=?`).run(id); for (const [p, body] of [[`/emails/m${id}/approve`, {}], [`/emails/${d.ref}/approve`, { subject: 'Hi', body: 'Hello' }], [`/replies/${r.id}/send`, { body: 'Hello' }], [`/replies/${r.id}/next`, { type: 'sample' }], ['/write', { key }], [`/jobs/step-${step}/open`, {}]]) assert.equal((await w.post(p, body)).code, 400, p);
  assert.throws(() => w.step(who), /Never contact/); assert.throws(() => w.db.prepare(`INSERT INTO mailer_drafts (action_id,customer_id,brand_id) VALUES (77,?,1)`).run(who), /never contact/); w.db.prepare(`UPDATE messages SET status='approved', approved_by=1, approved_at=1 WHERE id=?`).run(id); w.clock.add(MIN); await w.go(3); assert.equal(w.box.out.length, 0);
  assert.equal((await w.get('/lists/write')).rows.length, 0);
});
test('a step for someone we know: the reason, their addresses, one email, and the step is done once it left', async () => {
  const w = mailOffice(), who = w.person(); w.talked(who); const step = w.step(who, { fill: { subject: 'The prices', body: 'Hello,\n\nAs promised.' } }), [j] = w.jobs(); assert.deepEqual([j.id, j.line, j.note, j.customerId], [`step-${step}`, 'Asked for prices', 'Five pages', who]); assert.equal(j.mark, 'Write');
  const d = await w.post(`/jobs/${j.id}/open`), again = await w.post(`/jobs/${j.id}/open`); assert.equal(again.ref, d.ref, 'opened twice: one draft'); assert.deepEqual([d.type, d.subject, d.line, d.note, d.contacts.map(c => c.value), d.contactId], ['mail', 'The prices', 'Asked for prices', 'Five pages', ['studio1@sample1.example'], d.contacts[0].id]);
  assert.equal((await w.post(`/emails/${d.ref}/approve`, { contactId: w.contact(w.person()) })).code, 400, 'an address of somebody else'); assert.equal((await w.post(`/emails/${d.ref}/approve`)).code, 200); assert.equal((await w.post(`/emails/${d.ref}/approve`)).code, 400, 'a double click'); assert.deepEqual(w.jobs(), []); assert.equal(w.b.next.get(step, w.gita).doneAt, null, 'not done before it left');
  w.clock.add(MIN); await w.go(2); await w.tools.runJobs(); assert.equal(w.box.out.length, 1); assert.equal(w.b.next.get(step, w.gita).how, 'email sent'); assert.equal(w.count('emails_out'), 1); assert.equal((await w.get(`/emails/${d.ref}`)).state, 'sent');
});
test('a step for someone new is their first email, with the checks of a first email', async () => {
  const w = mailOffice(), who = w.person(), step = w.step(who), e = await w.post(`/jobs/step-${step}/open`); assert.deepEqual([e.type, e.number, e.customer.id, e.to, e.line], ['first', 1, who, 'studio1@sample1.example', 'Asked for prices']); assert.equal(w.jobs().length, 1); const r = await w.post(`/emails/${e.ref}/approve`, { to: e.to, subject: 'Hi', body: 'Hello there. Shall I send an idea?' }); assert.equal(r.code, 200, r.error); assert.deepEqual(w.jobs(), []); w.clock.add(MIN); await w.go(); await w.tools.runJobs(); assert.equal(w.box.out.length, 1); assert.ok(w.b.next.get(step, w.gita).doneAt);
});
test('a test does not finish a step, and a brand without a mailbox here is a plain reminder', async () => {
  const w = mailOffice({ live: false }), who = w.person(); w.talked(who); const step = w.step(who), d = await w.post(`/jobs/step-${step}/open`); await w.post(`/emails/${d.ref}/approve`, { subject: 'Hi', body: 'Hello there' }); w.clock.add(MIN); await w.go(); await w.tools.runJobs(); assert.equal(w.box.out[0].to, 'owner@media.example'); assert.equal(w.b.next.get(step, w.gita).doneAt, null); assert.equal((await w.post(`/jobs/step-${step}/open`)).state, 'draft');
  w.db.exec(`UPDATE brands SET profile_json=json_remove(profile_json,'$.mailbox') WHERE id=2`); const other = w.step(who, { brandId: MEET }), j = w.jobs().find(x => x.id === `step-${other}`); assert.equal(j.reminder, true); assert.match(j.why, /mailbox/);
});
test('a reply: the talk, an answer, and what follows leaves nothing to type again', async () => {
  const w = mailOffice(), r = reply(w), [j] = w.jobs(); assert.deepEqual([j.id, j.said, j.title], [`reply-${r.id}`, 'What does it cost?', 'Demo Hair']); assert.equal(j.mark, 'Reply'); const t = await w.post(`/jobs/${j.id}/open`); assert.deepEqual([t.kind, t.items.map(i => i.from), t.next, t.customer.status], ['reply', ['us', 'them'], ['call', 'sample', 'quote'], 'replied']);
  assert.equal((await w.post(`/replies/${r.id}/next`, { type: 'call' })).code, 400, 'without a day'); assert.equal((await w.post(`/replies/${r.id}/next`, { type: 'invoice' })).code, 400); assert.equal((await w.post(`/replies/${r.id}/next`, { type: 'call', dueAt: w.clock.t + DAY, when: 'at', note: 'Mornings' })).said, 'On the call list');
  const [s] = w.b.next.open({ user: w.gita }); assert.deepEqual([s.tool, s.type, s.customerId, s.when, s.note], ['caller', 'call', r.customer, 'at', 'Mornings']); assert.deepEqual(w.jobs(), []); assert.deepEqual((await w.get('/lists/done')).rows.map(x => x.id), [r.id]);
  const a = await w.post(`/replies/${r.id}/send`, { body: 'From 9,000 for one page.' }); assert.equal(a.code, 200, a.error); assert.equal((await w.post(`/replies/${r.id}/send`, { body: 'From 9,000 for one page.' })).code, 400, 'a double click'); w.clock.add(MIN); await w.go(2); assert.deepEqual(w.box.out.map(m => m.subject), ['Re: Hi']);
});
test('a follow-up keeps its place in Today when it is written, and folds until then', async () => {
  const w = mailOffice(), key = w.lead({ outreach_status: 'contacted' }), first = w.message(key); w.b.customers.fill(); assert.deepEqual(w.jobs(), []); w.clock.add(4 * DAY); const [j] = w.jobs(); assert.deepEqual([j.id, j.group, j.folded], [`follow-${first}`, 'folded', 'Follow-ups to write']);
  const e = await w.post(`/jobs/${j.id}/open`); assert.deepEqual([e.type, e.number, e.earlier.length], ['followup', 2, 1]); await w.post(`/emails/${e.ref}/save`, { subject: e.subject, body: 'Hello,\n\nOne idea: add your hours to your listing.' }); assert.deepEqual(w.jobs().map(x => [x.id, x.group]), [[j.id, 'approve']]); assert.equal((await w.post(`/jobs/${j.id}/open`)).ref, e.ref);
  const t = mailOffice({ live: false }); t.message(t.lead(), { test: 1 }); assert.deepEqual(t.jobs().map(x => [x.id, x.folded]), [['follow-1', 'Follow-ups to try, as a test']]);
});
test('fifty drafts and an old cancelled one bury no reply', () => {
  const w = mailOffice(); for (let i = 0; i < 50; i++) w.draft(); const r = reply(w); w.db.prepare(`UPDATE messages SET status='cancelled', approved_at=?, error='they replied' WHERE id=1`).run(w.clock.t - DAY); const jobs = w.jobs(), open = jobs.filter(j => j.group !== 'folded'); assert.equal(open.length, 6); assert.equal(jobs.find(j => j.id === 'email-2').mark, '1st'); assert.ok(open.some(j => j.id === `reply-${r.id}`)); assert.equal(jobs.find(j => j.id === 'problem-m1').folded, 'Emails that did not go'); w.clock.add(20 * DAY); assert.ok(!w.jobs().some(j => j.id === 'problem-m1'));
});
test('settings go round, and the owner\'s addresses do what they say', async () => {
  const w = mailOffice({ live: false }), s = await w.get('/settings', w.owner); assert.deepEqual([s.connected, s.live, s.senderName, s.legalName, s.testAddress, s.status.ready], [true, false, 'Asha', 'Sample Media', 'owner@media.example', true]); assert.equal((await w.post('/settings', { ...s, voice: 'Short and plain.' }, w.owner)).said, 'Saved'); assert.equal((await w.get('/settings', w.owner)).voice, 'Short and plain.'); assert.equal((await w.post('/settings', { ...s, live: true, address: '' }, w.owner)).code, 400); assert.equal((await w.get('/status')).live, false, 'saving never turns real sending on');
  assert.equal((await w.post('/check', {}, w.owner)).checks.smtp.ok, true); assert.equal((await w.post('/test-email', {}, w.owner)).code, 200); assert.deepEqual(w.box.out.map(m => m.to), ['owner@media.example']); const { items } = await w.post('/live/check', {}, w.owner); assert.equal(items.find(i => /test/.test(i.name)).ok, false); assert.ok((await w.post('/live', { understood: true, rules: true }, w.owner)).items);
  assert.match((await w.post('/emails/m1/preview', { body: 'Hello <b>there</b>' })).html, /&lt;b&gt;there/); assert.equal((await w.post('/pause')).code, 200); assert.equal((await w.get('/status')).paused, true); assert.equal((await w.post('/resume', {}, w.owner)).code, 200); assert.equal((await w.get('/results')).rows.length, 4);
});
test('switched off: no address, no job, no action for Claude. What was promised stays as a reminder', async () => {
  const w = mailOffice(), who = w.person(); w.talked(who); const step = w.step(who); w.draft(); assert.deepEqual(w.tools.claude.list().map(t => t.name).sort(), ['businesses_to_write', 'followups_to_write', 'read_business', 'replies_to_answer', 'save_answer', 'save_draft', 'save_followup']); w.O.setSetting('toolsOff', ['mailer']);
  assert.equal((await w.get('/status')).code, 404); assert.deepEqual(w.tools.claude.list(), []); assert.deepEqual(w.tools.today(w.gita).map(j => [j.id, j.reminder]), [[`step-${step}`, true]]); w.O.setSetting('toolsOff', []); assert.equal(w.jobs().length, 2);
});
test('Claude gets no address and no way to approve', async () => {
  const w = mailOffice(); w.lead({ name: 'Sample Gym', email: 'gym@secret.example' }); const r = await w.tools.claude.call('businesses_to_write', {}); assert.doesNotMatch(JSON.stringify(r), /@secret|90000/); for (const t of w.tools.claude.list()) assert.doesNotMatch(Object.keys(t.inputSchema.properties ?? {}).join(), /phone|address|approve|send/); assert.equal((await findTools()).find(f => f.id === 'mailer').why, null);
});
test('a test email that did not go shows why, and stays out of the way once real sending is on', async () => {
  const w = mailOffice({ live: false }), { id } = w.draft(); await w.post(`/emails/m${id}/approve`); w.box.errors.push({ kind: 'rejected' }); w.clock.add(MIN); await w.go(2); assert.equal(w.msg(id).status, 'failed'); assert.equal(w.msg(id).test, 1);
  const [j] = w.jobs(); assert.deepEqual([j.id, j.folded], [`problem-m${id}`, undefined]); assert.match(j.line, /did not go/); w.O.setSetting('sending', { live: true, liveSince: w.clock.t }); assert.equal(w.jobs()[0].folded, 'Old tests that did not go'); w.clock.add(20 * DAY); assert.deepEqual(w.jobs().filter(x => x.id === j.id), []);
});
test('what we wrote from a step is in the talk when they answer', async () => {
  const w = mailOffice(), r = reply(w), step = w.step(r.customer), d = await w.post(`/jobs/step-${step}/open`); await w.post(`/emails/${d.ref}/approve`, { subject: 'Your prices', body: 'Here they are.' }); w.clock.add(MIN); await w.go(2); assert.equal(w.box.out.length, 1);
  const t = await w.post(`/jobs/reply-${r.id}/open`); assert.deepEqual(t.items.map(i => [i.from, i.body]).slice(1), [['them', 'What does it cost?'], ['us', 'Here they are.']]); assert.equal(t.items.at(-1).id, 'o1');
});
test('going back to test mode says how many emails came back, and only text is saved', async () => {
  const w = mailOffice(), { id } = w.draft(); assert.equal((await w.post(`/emails/m${id}/save`, { subject: { a: 1 } })).code, 400); assert.equal(w.msg(id).subject, 'A website for you'); await w.post(`/emails/m${id}/approve`); assert.equal((await w.post('/test-mode', {}, w.owner)).said, 'Test mode is on. 1 approved email is back in your drafts');
});
test('Claude gets no number or address from a kind, an area or the writing samples', async () => {
  const w = mailOffice(); w.lead({ name: 'Sample Dental', category: 'Dentist 90000 12345', locality: 'Sadar a@sample.example', outreach_status: 'new' }); w.O.setSetting('voice', 'Hello, call 90000 54321.');
  const c = mailer.start(w.start().b).claude.find(x => x.name === 'businesses_to_write'), out = JSON.stringify(await c.run({})); assert.match(out, /Sample Dental/); assert.doesNotMatch(out, /90000|a@sample/);
});
test('Undo of an answer works for a reply that was dealt with before, and nothing leaves', async () => {
  for (const [what, before] of [['done', { label: 'done' }], ['later', { label: 'later' }], ['a sample', null]]) {
    const w = mailOffice(), r = reply(w); assert.equal((await w.post(`/replies/${r.id}/${before ? 'label' : 'next'}`, before ?? { type: 'sample' })).code, 200); w.clock.add(MIN); const was = w.db.prepare('SELECT * FROM replies WHERE id=?').get(r.id);
    const a = await w.post(`/replies/${r.id}/send`, { body: 'From 9,000.' }); assert.equal(a.code, 200, a.error); w.clock.add(2000); assert.equal(w.undo(a).said, 'Undone', what); assert.deepEqual(w.db.prepare('SELECT * FROM replies WHERE id=?').get(r.id), was, what); w.clock.add(MIN); await w.go(3); assert.equal(w.box.out.length, 0, what);
  }
});
test('somebody only Prospector knows stays with Prospector: no copy in the open list, no draft, no email', async () => {
  const w = mailOffice(), id = (w.prospect('coach.example'), w.b.customers.fill(), w.of('prospector', w.db.prepare('SELECT id FROM prospects').get().id)), finds = w.count('gmaps_leads');
  const step = w.step(id, { user: w.owner }), [j] = w.jobs(w.owner); assert.equal(j.reminder, true); assert.match(j.why, /Prospector/); assert.match((await w.post(`/jobs/step-${step}/open`, {}, w.owner)).error, /Prospector/); assert.match(w.queue(id, { approvedBy: w.owner }).error, /Prospector/);
  assert.equal(w.count('gmaps_leads'), finds); assert.equal(w.count('messages'), 0); assert.equal(w.count('emails_out'), 0); assert.deepEqual(w.jobs(), []); assert.deepEqual((await w.get('/lists/write')).rows, []);
});
test('an address only Prospector knows is not offered or used, also when both are one customer', async () => {
  const w = mailOffice(); w.prospect('coach.example'); w.b.customers.fill(); const secret = w.of('prospector', w.db.prepare('SELECT id FROM prospects').get().id), id = w.person({ website: 'https://coach.example', email: '', phone: '90000 31000' }); w.talked(id); assert.deepEqual(w.b.customers.get(id, w.owner).ids, [id, secret]);
  const step = w.step(id, { user: w.owner }); assert.match((await w.post(`/jobs/step-${step}/open`, {}, w.owner)).error, /no email address/); assert.match(w.b.email.queue({ tool: 'quoter', ref: 'q1', customerId: id, contactId: w.contact(secret), brandId: RAJ, subject: 'Hi', body: 'Hello', approvedBy: w.owner }).error, /address/);
  w.b.customers.change(id, { email: 'open@coach.example' }, w.gita); const d = await w.post(`/jobs/step-${step}/open`, {}, w.owner); assert.deepEqual(d.contacts.map(c => c.value), ['open@coach.example']);
});
test('a step after a talk is not done by a cold email from before it', async () => {
  const w = mailOffice(), { id, key } = w.draft(); w.b.customers.fill(); await w.post(`/emails/m${id}/approve`); w.b.customers.fill(); const who = w.of('leader', key); w.talked(who); const step = w.step(who, { fill: { subject: 'The prices', body: 'As promised.' } });
  assert.deepEqual(w.jobs().map(j => j.id), [`step-${step}`]); const d = await w.post(`/jobs/step-${step}/open`); assert.deepEqual([d.type, d.subject, d.body], ['mail', 'The prices', 'As promised.']); w.clock.add(MIN); await w.go(2); await w.tools.runJobs(); assert.equal(w.box.out.length, 1); assert.equal(w.b.next.get(step, w.gita).doneAt, null);
});
test('a step for a brand without a mailbox is not opened or done here', async () => {
  const w = mailOffice(), who = w.person(); w.db.exec(`UPDATE brands SET profile_json=json_remove(profile_json,'$.mailbox') WHERE id=2`); const step = w.step(who, { brandId: MEET }); assert.match((await w.post(`/jobs/step-${step}/open`)).error, /mailbox/); assert.equal(w.count('messages'), 0);
  const own = w.step(who), e = await w.post(`/jobs/step-${own}/open`); await w.post(`/emails/${e.ref}/approve`, { to: e.to, subject: 'Hi', body: 'Hello there. Shall I send an idea?' }); w.clock.add(MIN); await w.go(2); await w.tools.runJobs(); assert.ok(w.b.next.get(own, w.gita).doneAt); assert.equal(w.b.next.get(step, w.gita).doneAt, null);
});
test('words prepared for a step are there for someone new too', async () => {
  const w = mailOffice(), who = w.person(), e = await w.post(`/jobs/step-${w.step(who, { fill: { subject: 'The prices', body: 'As promised.' } })}/open`); assert.deepEqual([e.type, e.subject, e.body], ['first', 'The prices', 'As promised.']);
});
test('two customers joined while an email is on its way: it leaves once, and its step is done', async () => {
  const w = mailOffice(), a = w.person(), z = w.person(), step = w.step(z), e = await w.post(`/jobs/step-${step}/open`); await w.post(`/emails/${e.ref}/approve`, { to: e.to, subject: 'Hi', body: 'Hello there. Shall I send an idea?' }); assert.ok(!w.b.customers.join(a, z, w.gita).error); w.clock.add(MIN); await w.go(2); await w.tools.runJobs(); assert.equal(w.box.out.length, 1); assert.deepEqual(w.jobs(), []);
  const x = mailOffice(), p = x.person({ email: 'same@sample.example' }), q = Number(x.db.prepare(`INSERT INTO customers (name,tool,added_at) VALUES ('Sample Twin','base',1)`).run().lastInsertRowid); x.db.prepare(`INSERT INTO customer_contacts (customer_id,kind,value,same,tool,added_at) VALUES (?,'email','same@sample.example','same@sample.example','base',1)`).run(q); x.talked(q); x.talked(p);
  const mail = x.queue(q).id, s2 = x.step(q), d = await x.post(`/jobs/step-${s2}/open`); assert.ok(!x.b.customers.join(p, q, x.gita).error); assert.equal((await x.post(`/emails/${d.ref}/save`, { subject: 'Hi', body: 'Hello there' })).code, 200); x.clock.add(MIN); await x.go(2); assert.equal(x.mail(mail).state, 'sent', x.mail(mail).error);
});
