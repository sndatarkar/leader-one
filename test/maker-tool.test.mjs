// Maker on an empty database: its words, its pictures, the yes, how a sample leaves, and what the database refuses. The pictures are invented here, so no browser starts.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { allTools } from '../base/tools.mjs';
import { MEET, RAJ } from './helpers/base.mjs';
import { mailOffice } from './helpers/mail.mjs';
import { closeSent, tidyUp } from '../tools/maker/samples.mjs';
import { restored } from '../tools/maker/db.mjs';

const { found } = await allTools(), only = found.filter(f => ['mailer', 'maker'].includes(f.id)), DAY = 86_400_000, dirs = [];
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
function studio(d = {}) {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'leader-app-maker-')), seen = []; dirs.push(data);
  const browser = { pages: seen, before: null, async pictures(html, sizes) { seen.push(html); await browser.before?.(); return sizes.map((s, i) => Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from(`${seen.length} ${i}`)])); } };
  const w = mailOffice({ only, outside: { data, browser }, ...d }), call = (as, method, p, body) => w.tools.answer(as, method, new URL('http://localhost/api/maker' + p), async () => JSON.stringify(body ?? {})).then(r => ({ code: r.code, ...r.data }));
  const get = (p, as = w.gita) => call(as, 'GET', p), post = (p, body, as = w.gita) => call(as, 'POST', p, body);
  const gym = (more = {}) => w.person({ name: 'Demo Fitness Club', kind: 'Gym', area: 'Laxmi Nagar', city: 'Sample City', ...more }), ask = (id, more = {}) => w.step(id, { type: 'sample', line: 'Interested on the phone', note: 'Wants the batches on it', ...more });
  const row = (id) => w.db.prepare('SELECT * FROM samples WHERE id=?').get(id), files = () => fs.existsSync(path.join(data, 'samples')) ? fs.readdirSync(path.join(data, 'samples')).sort() : [];
  // a sample whose two pictures were seen
  const seenOne = async (id = gym(), more) => { const step = ask(id, more), s = await get(`/jobs/${step}`), l = await get(`/samples/${s.id}/laptop`), p = await get(`/samples/${s.id}/phone`); assert.equal(l.made, p.made); return { ...s, step, customer: id, made: l.made, src: l.src }; };
  const yes = (s, more = {}, as) => post(`/samples/${s.id}/approve`, { made: s.made, contactId: s.contacts[0]?.id, subject: s.subject, body: s.body, ...more }, as);
  return { ...w, data, browser, get, post, gym, ask, row, files, seenOne, yes, makerJobs: (as = w.gita) => w.tools.today(as).filter(j => j.tool === 'maker') };
}

test('a sample opens filled in, with a source for every word, and nothing made up for what is missing', async () => {
  const w = studio(), id = w.gym(), step = w.ask(id), s = await w.get(`/jobs/${step}`);
  assert.deepEqual([s.look, s.state, s.words.lang, s.words.line, s.words.area.text, s.words.hours, s.words.rating, s.words.services, s.byHand, s.made], ['gym', 'draft', 'en', { text: 'Gym in Laxmi Nagar', source: 'Customer details' }, 'Laxmi Nagar, Sample City', null, null, [], false, null]);
  assert.deepEqual([s.words.heading.source, s.step.note, s.customer.name], ['Standard words', 'Wants the batches on it', 'Demo Fitness Club']); assert.match(s.subject, /Demo Fitness Club/); assert.match(s.body, /only a sample, and nothing is online/);
  assert.equal((await w.get(`/jobs/${step}`)).id, s.id); assert.equal(w.count('samples'), 1);
  // the draft follows the customer until someone writes a word
  w.b.customers.change(id, { name: 'Demo Fitness House', area: 'Sadar', language: 'mr' }, w.gita); const now = await w.get(`/jobs/${step}`); assert.deepEqual([now.words.name.text, now.words.line.text, now.words.lang], ['Demo Fitness House', 'Gym, Sadar', 'mr']); assert.match(now.body, /Demo Fitness House ची वेबसाइट/);
});

test('a rating from Google is shown with its day, and what only Prospector knows is not used', async () => {
  const w = studio(), key = w.lead({ outreach_status: 'contacted', name: 'Sample Smile Dental', category: 'Dentist', rating: 4.4, review_count: 41, last_seen: Date.parse('2026-12-09') }); w.b.customers.fill(); const s = await w.get(`/jobs/${w.ask(w.of('leader', key))}`);
  assert.equal(s.look, 'clinic'); assert.match(s.words.rating.text, /^Rated 4\.4 on Google, /); assert.match(s.words.rating.source, /^Google, /);
  const secret = w.prospect('sample.example'); w.b.customers.fill(); const c = w.of('prospector', secret), step = w.ask(c, { user: w.owner }); assert.match((await w.get(`/jobs/${step}`, w.owner)).error, /Only Prospector/); assert.equal((await w.get(`/jobs/${step}`)).code, 400);
  const job = w.makerJobs(w.owner).find(j => j.customerId === c); assert.equal(job.reminder, true); assert.match(job.why, /Only Prospector/); assert.equal(w.makerJobs().some(j => j.customerId === c), false);
});

test('two pictures are made once, saved under random names, and made again when they are missing or a word changed', async () => {
  const w = studio(), s = await w.seenOne(); assert.match(s.src, /^data:image\/png;base64,/); assert.equal(w.browser.pages.length, 1); assert.equal(w.files().length, 2); assert.match(w.files()[0], /^[0-9a-f-]{36}\.png$/);
  assert.match(w.browser.pages[0], /Sample by .+\. Not the official website\./); await w.get(`/samples/${s.id}/laptop`); assert.equal(w.browser.pages.length, 1);
  for (const f of w.files()) fs.rmSync(path.join(w.data, 'samples', f)); assert.ok((await w.get(`/samples/${s.id}/phone`)).src); assert.equal(w.browser.pages.length, 2);
  fs.writeFileSync(path.join(w.data, 'samples', w.files()[0]), 'x'); fs.writeFileSync(path.join(w.data, 'samples', w.files()[1]), 'x'); assert.equal((await w.get(`/samples/${s.id}/laptop`)).made, s.made); assert.equal(w.browser.pages.length, 3, 'changed on the disk');
  const old = w.files(), c = await w.post(`/samples/${s.id}`, { words: { hours: '6 am to 9 pm' } }); assert.equal(c.made, null); assert.equal(c.words.hours.text, '6 am to 9 pm'); assert.match(c.words.hours.source, /^Typed by Sample 2, /);
  const [a, b] = await Promise.all([w.get(`/samples/${s.id}/laptop`), w.get(`/samples/${s.id}/phone`)]); assert.equal(a.made, b.made); assert.notEqual(a.made, s.made); assert.equal(w.browser.pages.length, 4, 'both at once, made once'); assert.equal(w.files().length, 2); assert.ok(!w.files().some(f => old.includes(f)));
  assert.equal((await w.get(`/samples/${s.id}/other`)).code, 400); assert.equal((await w.get(`/samples/${s.id}/constructor`)).code, 400);
});

test('words changed while the pictures were made never belong to the old ones', async () => {
  const w = studio(), step = w.ask(w.gym()), s = await w.get(`/jobs/${step}`); let n = 0; w.browser.before = async () => { if (!n++) await w.post(`/samples/${s.id}`, { words: { heading: 'Move with us' } }); };
  const p = await w.get(`/samples/${s.id}/laptop`); assert.equal(n, 2); assert.ok(p.src); assert.match(w.browser.pages[1], /Move with us/); assert.equal(w.row(s.id).made_from, p.made);
});

test('pictures wait for a search and say so, and a browser that fails leaves the words alone', async () => {
  const w = studio(), s = await w.get(`/jobs/${w.ask(w.gym())}`); let end; const search = w.b.busy('search', () => new Promise(ok => { end = ok; })); await new Promise(setImmediate);
  assert.deepEqual(await w.get(`/samples/${s.id}/laptop`), { code: 200, waits: 'Waits for the search' }); end(); await search; await new Promise(setImmediate);
  w.browser.before = async () => { throw new Error('Making the pictures took too long. Try again.'); }; const was = console.error; console.error = () => {}; const r = await w.get(`/samples/${s.id}/laptop`); console.error = was; assert.match(r.error, /took too long/); w.browser.before = null; assert.ok((await w.get(`/samples/${s.id}/laptop`)).src);
});

test('approve, 10 seconds, both pictures leave once, and three days later someone asks', async () => {
  const w = studio(), id = w.gym(); w.talked(id); const s = await w.seenOne(id), r = await w.yes(s); assert.equal(r.said, 'Approved. It leaves soon'); assert.ok(r.undo); assert.deepEqual(w.makerJobs(), []);
  assert.equal((await w.yes(s)).code, 400); await w.b.email.run(); assert.equal(w.box.out.length, 0, 'the 10 seconds'); w.clock.add(11_000); await w.go(3); closeSent(w.b); closeSent(w.b);
  assert.equal(w.box.out.length, 1); const m = w.box.out[0]; assert.deepEqual(m.attachments.filter(a => /^Sample/.test(a.filename)).map(a => a.filename), ['Sample, laptop.png', 'Sample, phone.png']); assert.equal(m.attachments.find(a => a.filename === 'Sample, laptop.png').content.toString('base64'), s.src.split(',')[1], 'the picture that was seen');
  const row = w.row(s.id); assert.deepEqual([row.state, row.how, row.approved_by, row.approved_for], ['sent', 'email', w.gita.id, s.made]); assert.equal(w.b.next.get(s.step, w.gita).how, 'sample sent');
  assert.equal(w.b.history.of(id, w.gita).filter(h => h.what === 'sample_sent').length, 1);
  const next = w.b.next.open({ user: w.gita }); assert.deepEqual(next.map(n => [n.type, n.line, n.fill.why]), [['call', 'Ask if they saw the sample', 'We sent them a sample']]); assert.ok(next[0].dueAt >= w.clock.t + 3 * DAY - 3_600_000 && next[0].dueAt <= w.clock.t + 3 * DAY);
});

test('Undo takes the email back and puts everything as it was. After that it can be approved again', async () => {
  const w = studio(), s = await w.seenOne(), was = w.row(s.id), r = await w.yes(s); assert.equal(w.undo(r).ok, true); assert.deepEqual(w.row(s.id), was); assert.equal(w.mail(1).state, 'back'); assert.equal(w.makerJobs().length, 1);
  assert.equal((await w.yes(s)).ok, true); w.clock.add(11_000); await w.go(3); assert.equal(w.box.out.length, 1);
  const k = await w.seenOne(w.gym({ name: 'Example Gym' })), q = await w.post(`/samples/${k.id}/skip`, { reason: 'Not now' }); assert.equal(w.b.next.get(k.step, w.gita).how, 'skipped: Not now'); assert.equal(w.undo(q).ok, true); assert.equal(w.row(k.id).state, 'draft'); assert.equal(w.b.next.get(k.step, w.gita).doneAt, null);
});

test('someone nobody talked to gets an email as the next step, already written', async () => {
  const w = studio(), id = w.gym(), s = await w.seenOne(id); await w.yes(s); w.clock.add(11_000); await w.go(3); closeSent(w.b);
  const [n] = w.b.next.open({ user: w.gita }); assert.equal(n.type, 'email'); assert.match(n.fill.body, /a website for Demo Fitness Club could look/); assert.equal(w.box.out.length, 1); assert.equal(w.mail(1).first, 1, 'their one first email');
});

test('a step that is open already keeps its day and only gets the note', async () => {
  const w = studio(), id = w.gym(); w.talked(id); const at = w.clock.t + 20 * DAY, had = w.b.next.add({ type: 'call', customerId: id, brandId: RAJ, dueAt: at, when: 'day', line: 'Said: not now', note: 'After the exams', user: w.gita }).id, s = await w.seenOne(id);
  await w.yes(s, { byHand: true }); await w.post(`/samples/${s.id}/sent-by-hand`); const n = w.b.next.get(had, w.gita); assert.deepEqual([n.dueAt, n.line, n.note], [at, 'Said: not now', 'After the exams\nAsk if they saw the sample']); assert.equal(w.b.next.open({ user: w.gita }).length, 1);
});

test('without an email address: approve, send by hand, say so. Undo works for both', async () => {
  const w = studio(), id = w.gym({ email: undefined }), s = await w.seenOne(id); assert.deepEqual([s.byHand, s.contacts], [true, []]); assert.match(s.why, /no email address/); assert.match((await w.yes(s)).error, /email address/); assert.match((await w.post(`/samples/${s.id}/sent-by-hand`)).error, /Approve/);
  const r = await w.yes(s, { byHand: true }); assert.equal(r.said, 'Approved. Now send the two pictures'); assert.equal(w.makerJobs()[0].line, 'Approved. Send the two pictures'); assert.equal(w.makerJobs()[0].mark, 'Send'); assert.equal((await w.get(`/jobs/${s.step}`)).state, 'approved'); assert.ok((await w.get(`/samples/${s.id}/laptop`)).src);
  const was = JSON.stringify([w.row(s.id), w.b.next.open({ user: w.gita }), w.b.customers.get(id, w.gita)]), t = await w.post(`/samples/${s.id}/sent-by-hand`); assert.equal(t.said, 'Saved as sent'); assert.equal(w.row(s.id).how, 'by hand'); assert.equal(w.b.customers.get(id, w.gita).brands[RAJ].status, 'contacted'); assert.equal((await w.post(`/samples/${s.id}/sent-by-hand`)).code, 400);
  assert.equal(w.undo(t).ok, true); assert.equal(JSON.stringify([w.row(s.id), w.b.next.open({ user: w.gita }), w.b.customers.get(id, w.gita)]), was); assert.equal(w.b.history.of(id, w.gita).some(h => h.what === 'sample_sent'), false); assert.equal(w.count('emails_out'), 0);
  w.db.exec(`UPDATE brands SET profile_json=json_remove(profile_json,'$.mailbox') WHERE id=2`); const other = await w.seenOne(w.gym({ name: 'Example Coach' }), { brandId: MEET }); assert.equal(other.byHand, true); assert.match(other.why, /no mailbox here/);
});

test('a changed word clears the approval: through the screen, the route and SQL', async () => {
  const w = studio(), s = await w.seenOne(); await w.yes(s); const c = await w.post(`/samples/${s.id}`, { words: { phone: '' } }); assert.deepEqual([c.state, c.made, c.words.phone], ['draft', null, null]); const row = w.row(s.id); assert.deepEqual([row.approved_by, row.approved_for, row.email_id], [null, null, null]); assert.equal(w.mail(1).state, 'back'); w.clock.add(60_000); await w.go(3); assert.equal(w.box.out.length, 0);
  assert.match((await w.yes(s)).error, /changed since these pictures/); const now = await w.get(`/samples/${s.id}/laptop`); assert.match((await w.yes(s)).error, /changed since/); assert.equal((await w.yes(s, { made: now.made })).ok, true);
  for (const set of [`words_json='{}'`, `look='pro'`, `subject='x'`, `body='x'`, `made_from='x'`, `words_json='{}', made_from='x', approved_for='x'`]) assert.throws(() => w.db.exec(`UPDATE samples SET ${set} WHERE id=${s.id}`), /other words|nobody approved/, set);
  const d = await w.seenOne(w.gym({ name: 'Example Gym' })); for (const set of [`state='approved'`, `state='sent'`, `state='approved', approved_by=1, approved_at=1, approved_for='other'`, `state='sent', approved_by=1, approved_at=1, approved_for=made_from`, `words_json='{}'`]) assert.throws(() => w.db.exec(`UPDATE samples SET ${set} WHERE id=${d.id}`), /nobody approved|other words/, set);
  assert.throws(() => w.db.exec(`INSERT INTO samples (action_id,customer_id,brand_id,look,words_json,subject,body,created_at) SELECT action_id,customer_id,1,'gym','{}','','',1 FROM samples WHERE id=${d.id}`), /UNIQUE/);
});

test('Never contact: no sample, no approval, no "sent by hand", tried through the routes and SQL', async () => {
  const w = studio(), id = w.gym(), s = await w.seenOne(id), hand = await w.seenOne(w.gym({ name: 'Example Gym' })); await w.yes(hand, { byHand: true }); for (const c of [id, hand.customer]) w.b.dnc.block(c, 'Said so', w.gita);
  assert.deepEqual(w.makerJobs(), []); for (const [p, body] of [[`/samples/${s.id}/approve`, { made: s.made, byHand: true }], [`/samples/${s.id}/approve`, { made: s.made, contactId: s.contacts[0].id }], [`/samples/${hand.id}/sent-by-hand`]]) assert.match((await w.post(p, body)).error, /Never contact/, p);
  assert.throws(() => w.db.exec(`UPDATE samples SET state='approved', approved_by=1, approved_at=1, approved_for=made_from WHERE id=${s.id}`), /never contact/); assert.throws(() => w.db.exec(`UPDATE samples SET state='sent' WHERE id=${hand.id}`), /never contact/);
  assert.throws(() => w.db.exec(`INSERT INTO samples (action_id,customer_id,brand_id,look,words_json,subject,body,created_at) VALUES (999,${id},1,'gym','{}','','',1)`), /never contact/);
  const n = await w.seenOne(w.gym({ name: 'Sample Gym' })); await w.yes(n); w.b.dnc.block(n.customer, 'Said so', w.gita); w.clock.add(11_000); await w.go(3); assert.equal(w.box.out.length, 0, 'said no after the yes');
});

test('an email that left just before they said no is still written down', async () => {
  const w = studio(), s = await w.seenOne(); await w.yes(s); w.clock.add(11_000); await w.go(1); w.b.dnc.block(s.customer, 'Said so', w.gita); closeSent(w.b); assert.equal(w.row(s.id).state, 'sent'); assert.equal(w.b.next.open({ user: w.gita }).length, 0);
});

test('not sure whether it left: Maker asks, once, and "No" gives the sample back', async () => {
  const w = studio(), s = await w.seenOne(); await w.yes(s); w.clock.add(11_000); w.box.errors.push({ message: 'gone' }); await w.go(1); assert.equal(w.mail(1).state, 'unsure');
  const all = w.tools.today(w.gita); assert.deepEqual(all.map(j => [j.tool, j.line]), [['maker', 'Was this email sent? Please check']]); assert.equal(all[0].mark, 'Check'); assert.equal((await w.get(`/jobs/${s.step}`)).state, 'unsure'); assert.match((await w.post(`/samples/${s.id}`, { look: 'pro' })).error, /already left/); assert.equal((await w.post(`/samples/${s.id}/settle`, {})).code, 400);
  await w.post(`/samples/${s.id}/settle`, { sent: false }); assert.equal((await w.get(`/jobs/${s.step}`)).state, 'draft'); assert.equal((await w.yes(s)).ok, true); w.clock.add(11_000); w.box.errors.push({ message: 'gone' }); await w.go(1); await w.post(`/samples/${s.id}/settle`, { sent: true }); assert.equal(w.row(s.id).state, 'sent');
});

test('a refused address says so, a test goes to the owner, and both leave the sample open', async () => {
  const w = studio(), s = await w.seenOne(); await w.yes(s); w.clock.add(11_000); w.box.errors.push({ kind: 'rejected', message: 'no' }); await w.go(1); assert.match(w.makerJobs()[0].line, /^It did not go: /); assert.equal(w.makerJobs()[0].mark, 'Failed'); assert.equal((await w.get(`/jobs/${s.step}`)).state, 'draft');
  const t = studio({ live: false }), x = await t.seenOne(); assert.equal(x.test, true); await t.yes(x); t.clock.add(11_000); await t.go(1); closeSent(t.b); assert.equal(t.box.out[0].to, 'owner@media.example'); assert.equal(t.row(x.id).state, 'approved'); assert.equal((await t.get(`/jobs/${x.step}`)).state, 'draft'); assert.equal(t.makerJobs().length, 1); assert.equal((await t.yes(x)).ok, true);
});

test('an old backup: what was approved goes back to a person, and nothing leaves twice', async () => {
  const w = studio(), hand = await w.seenOne(), mail = await w.seenOne(w.gym({ name: 'Example Gym' })); await w.yes(hand, { byHand: true }); await w.yes(mail); assert.equal(restored(w.db), 1); w.db.exec(`UPDATE emails_out SET state='back'`);
  for (const s of [hand, mail]) assert.equal((await w.get(`/jobs/${s.step}`)).state, 'draft'); w.clock.add(60_000); await w.go(3); assert.equal(w.box.out.length, 0);
});

test('when an update draws a look differently, the sample gets new pictures and a new yes', async () => {
  const w = studio(), s = await w.seenOne(); await w.yes(s); w.db.exec(`UPDATE emails_out SET state='back'`); w.db.exec(`UPDATE samples SET made_from='old', approved_for='old' WHERE id=${s.id}`);
  assert.match((await w.yes(s, { made: 'old' })).error, /changed since/); const p = await w.get(`/samples/${s.id}/laptop`); assert.equal(p.made, s.made); assert.equal(w.row(s.id).state, 'draft'); assert.equal((await w.yes(s)).ok, true);
});

test('what a person types is checked, and said beside the box', async () => {
  const w = studio(), s = await w.get(`/jobs/${w.ask(w.gym())}`), save = (x) => w.post(`/samples/${s.id}`, x);
  for (const [x, box] of [[{ words: { heading: ' ' } }, 'heading'], [{ words: { heading: 'x'.repeat(71) } }, 'heading'], [{ words: { services: Array(7).fill('a').map((a, i) => a + i) } }, 'services'], [{ words: { services: ['x'.repeat(41)] } }, 'services'], [{ words: { services: 'a' } }, 'services'], [{ words: { hours: 5 } }, 'hours'], [{ subject: '' }, 'subject'], [{ body: 7 }, 'body']]) assert.equal((await save(x)).box, box, JSON.stringify(x).slice(0, 60));
  for (const x of [{ look: 'constructor' }, { look: 'x' }, { words: 'a' }, { words: null }]) assert.equal((await save(x)).code, 400); assert.equal(w.row(s.id).made_from, null);
  const r = await save({ look: 'pro', words: { services: [' Yoga ', '', 'Zumba'] }, body: 'Hello,\n\nHere it is.' }); assert.deepEqual([r.look, r.words.services.map(x => x.text), r.body, r.by], ['pro', ['Yoga', 'Zumba'], 'Hello,\n\nHere it is.', 'person']); assert.equal(r.words.heading.text, 'Tell us what you need', 'the standard heading follows the look'); assert.equal(r.words.heading.source, 'Standard words');
});

test('an email whose words changed since the person read it is not approved', async () => {
  const w = studio(), s = await w.seenOne(), body = await w.get('/settings', w.owner); delete body.code; body.brands[0].body.en = 'Hello, other words about {name}'; await w.post('/settings', body, w.owner);
  assert.match((await w.yes(s)).error, /email was changed/); assert.equal(w.count('emails_out'), 0); const now = await w.get(`/jobs/${s.step}`); assert.equal(now.body, 'Hello, other words about Demo Fitness Club'); assert.equal((await w.yes({ ...s, body: now.body })).ok, true);
});

test('two entries of one business are joined: the second sample is refused, before and after the first one left', async () => {
  const w = studio(), a = await w.seenOne(w.gym({ name: 'Demo Gym' })), b = await w.seenOne(w.gym({ name: 'Demo Gym Two' })); await w.yes(b); assert.ok(w.b.customers.join(a.customer, b.customer, w.owner).ok);
  const seen = async () => { const s = await w.get(`/jobs/${a.step}`), p = await w.get(`/samples/${a.id}/laptop`); return { ...s, made: p.made }; };
  const s = await seen(); for (const more of [{}, { byHand: true }]) assert.match((await w.yes(s, more)).error, /approved already/); w.clock.add(11_000); await w.go(3); closeSent(w.b); assert.match((await w.yes(await seen())).error, /another sample since/); assert.equal(w.box.out.length, 1);
  w.clock.add(DAY); const later = await w.seenOne(a.customer, { note: 'Wants another look' }); assert.equal(later.step, a.step); await w.post(`/samples/${a.id}/skip`, {}); const n = await w.seenOne(a.customer); assert.equal((await w.yes(n)).ok, true, 'asked for afterwards');
});

test('a job closed elsewhere: "was it sent?" and "I sent them" are still asked, a draft is over', async () => {
  const w = studio(), done = (s) => w.b.next.done(s.step, 'done', w.gita), hand = await w.seenOne(), mail = await w.seenOne(w.gym({ name: 'Example Gym' })), draft = await w.seenOne(w.gym({ name: 'Sample Gym' }));
  await w.yes(hand, { byHand: true }); await w.yes(mail); w.clock.add(11_000); w.box.errors.push({ message: 'gone' }); await w.go(1); for (const s of [hand, mail, draft]) done(s);
  assert.deepEqual(w.makerJobs().map(j => [j.id, j.title, j.line]), [[`step-${hand.step}`, 'Demo Fitness Club', 'Approved. Send the two pictures'], [`step-${mail.step}`, 'Example Gym', 'Was this email sent? Please check']]);
  assert.equal((await w.get(`/jobs/${mail.step}`)).state, 'unsure'); assert.match((await w.get(`/jobs/${draft.step}`)).error, /already done/); assert.match((await w.yes(draft)).error, /already done/); assert.match((await w.post(`/samples/${hand.id}`, { look: 'pro' })).error, /closed meanwhile/);
  assert.deepEqual((await w.get('/samples')).rows.map(r => r.id).sort(), [hand.id, mail.id]); assert.equal((await w.post(`/samples/${mail.id}/settle`, { sent: true })).ok, true); assert.equal((await w.post(`/samples/${hand.id}/skip`, {})).ok, true); assert.deepEqual(w.makerJobs(), []);
});

test('with Maker off, Mailer asks whether it was sent', async () => {
  const w = studio(), s = await w.seenOne(); await w.yes(s); w.clock.add(11_000); w.box.errors.push({ message: 'gone' }); await w.go(1); w.tools.switchTool(w.owner, 'maker', false);
  const j = w.tools.today(w.gita).find(x => x.tool === 'mailer'); assert.equal(j.line, 'Was this email sent? Please check');
});

test('nobody is asked again after a no, and nothing private decides about the next step', async () => {
  const w = studio(), send = async (s) => { await w.yes(s, { byHand: true }); await w.post(`/samples/${s.id}/sent-by-hand`); }, open = (c) => w.b.next.open({ user: w.gita }).filter(n => n.customerId === c);
  const lost = await w.seenOne(); await w.yes(lost, { byHand: true }); w.b.customers.setStatus(lost.customer, RAJ, 'lost', w.gita); await w.post(`/samples/${lost.id}/sent-by-hand`); assert.equal(w.row(lost.id).state, 'sent'); assert.deepEqual(open(lost.customer), []);
  const stop = await w.seenOne(w.gym({ name: 'Example Gym' })); w.b.customers.stopEmails(stop.customer, RAJ, 'asked', w.gita); await send(stop); assert.deepEqual(open(stop.customer), []);
});

test('the day of a private Prospector step does not decide about the follow-up of the team', async () => {
  const w = studio(), key = w.prospect('sample.example'); w.b.customers.fill(); const secret = w.of('prospector', key); w.b.next.add({ type: 'email', customerId: secret, brandId: MEET, dueAt: w.clock.t + 40 * DAY, when: 'day', line: 'Later', user: w.owner });
  const id = w.gym({ email: 'me@sample.example', website: 'https://sample.example' }); assert.ok(w.b.next.open({ user: w.owner }).some(x => x.line === 'Later')); assert.equal(w.b.customers.get(id, w.owner).ids.length, 2, 'one customer, for the owner'); const s = await w.seenOne(id, { brandId: MEET }); await w.yes(s, { byHand: true }); await w.post(`/samples/${s.id}/sent-by-hand`);
  const [n] = w.b.next.open({ user: w.gita }).filter(x => x.line === 'Ask if they saw the sample'); assert.equal(n.brandId, MEET); assert.ok(n.dueAt <= w.clock.t + 5 * DAY, 'days, not weeks');
});

test('the follow-up of a sample opens its own words, not an old first email that was never sent', async () => {
  const w = studio(), { key } = w.draft({ outreach_status: 'contacted', name: 'Sample Gym' }); w.b.customers.fill(); const id = w.of('leader', key), s = await w.seenOne(id); await w.yes(s); w.clock.add(11_000); await w.go(1); closeSent(w.b); assert.equal(w.row(s.id).state, 'sent');
  const n = w.b.next.open({ user: w.gita }).find(x => x.customerId === id && x.type === 'email'), r = await w.tools.answer(w.gita, 'POST', new URL(`http://localhost/api/mailer/jobs/step-${n.id}/open`), async () => '{}'); assert.match(r.data.ref, /^d/); assert.equal(r.data.body, n.fill.body);
});

test('one sample that breaks does not hold up the others', async () => {
  const w = studio(), a = await w.seenOne(), b = await w.seenOne(w.gym({ name: 'Example Gym' })); await w.yes(a); await w.yes(b); w.clock.add(11_000); await w.go(4); w.db.exec(`CREATE TRIGGER broken BEFORE UPDATE ON samples WHEN NEW.id=${a.id} BEGIN SELECT RAISE(ABORT,'x'); END`);
  const was = console.error; console.error = () => {}; closeSent(w.b); console.error = was; assert.deepEqual([w.row(a.id).state, w.row(b.id).state], ['approved', 'sent']);
});

test('a picture that is gone while its email is on the way is never made again', async () => {
  const w = studio(), s = await w.seenOne(); await w.yes(s); const was = w.row(s.id); for (const f of w.files()) fs.rmSync(path.join(w.data, 'samples', f)); assert.match((await w.get(`/samples/${s.id}/laptop`)).error, /no longer on this PC/); assert.deepEqual(w.row(s.id), was); assert.equal(w.browser.pages.length, 1);
});

test('text from outside is written on the page as text', async () => { const w = studio(); await w.seenOne(w.gym({ name: 'Demo <script>x</script> "Gym"' })); assert.doesNotMatch(w.browser.pages[0], /<script/); });

test('the owner changes the standard words. A team member is refused', async () => {
  const w = studio(), d = await w.get('/settings', w.owner); assert.equal(d.days, 3); assert.equal(d.brands.length, 2); const { code, ...body } = d;
  for (const r of [await w.get('/settings'), await w.post('/settings', body)]) assert.equal(r.code, 403); body.days = 5; body.brands[0].subject.en = 'Look at {name}'; assert.equal((await w.post('/settings', body, w.owner)).ok, true);
  const id = w.gym(), s = await w.seenOne(id); assert.equal(s.subject, 'Look at Demo Fitness Club'); await w.yes(s, { byHand: true }); await w.post(`/samples/${s.id}/sent-by-hand`); assert.equal(w.b.next.open({ user: w.gita })[0].dueAt, w.clock.t + 5 * DAY);
  for (const x of [{ days: 0 }, { days: 1.5 }, { brands: [] }, { brands: null }]) assert.equal((await w.post('/settings', { ...body, ...x }, w.owner)).code, 400);
});

test('the page without the "Sample" line is only for a client', async () => {
  const w = studio(), s = await w.seenOne(); assert.match((await w.post(`/samples/${s.id}/export`)).error, /Only for a client/); w.b.customers.setStatus(s.customer, RAJ, 'client', w.gita); assert.equal((await w.get('/samples')).rows[0].client, true);
  const r = await w.post(`/samples/${s.id}/export`), html = fs.readFileSync(path.join(r.folder, 'index.html'), 'utf8'); assert.ok(r.folder.startsWith(path.resolve(w.data))); assert.match(html, /Demo Fitness Club/); assert.doesNotMatch(html, /Sample by|Not the official/);
});

test('pictures no sample shows any more are deleted, and nothing else', async () => {
  const w = studio(), a = await w.seenOne(), b = await w.seenOne(w.gym({ name: 'Example Gym' })); await w.post(`/samples/${b.id}/skip`, {}); const dir = path.join(w.data, 'samples'); fs.writeFileSync(path.join(dir, 'mine.txt'), 'x'); tidyUp(w.b);
  assert.equal(w.files().length, 3); assert.ok((await w.get(`/samples/${a.id}/laptop`)).src); assert.equal(w.browser.pages.length, 2);
});

test('with Mailer off a sample is still made and approved, and switched off Maker keeps its steps as reminders', async () => {
  const w = studio(); w.tools.switchTool(w.owner, 'mailer', false); const s = await w.seenOne(); assert.equal((await w.yes(s)).ok, true); const t = w.ask(w.gym({ name: 'Example Gym' })); w.tools.switchTool(w.owner, 'maker', false); assert.equal((await w.get(`/jobs/${t}`)).code, 404); assert.ok(w.tools.today(w.gita).find(j => j.id === `step-${t}`).reminder); assert.equal(w.tools.claude.list().some(c => /sample/.test(c.name)), false);
});
