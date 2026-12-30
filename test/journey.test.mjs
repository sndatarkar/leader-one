// The whole thing once, in every tool: a find is kept, gets an email, replies, is called, gets a sample and a quote, says yes, and gets a report. Everything is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { allTools } from '../base/tools.mjs';
import { RAJ } from './helpers/base.mjs';
import { mailOffice } from './helpers/mail.mjs';

const { found } = await allTools(), MIN = 60_000, DAY = 86_400_000, dirs = [], PDF = `data:application/pdf;base64,${Buffer.from('%PDF-1.4 sample').toString('base64')}`;
test.after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
function office() {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'leader-app-journey-')); dirs.push(data);
  const browser = { async pictures(_, sizes) { return sizes.map((s, i) => Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from(`p${i}`)])); }, async pdf() { return Buffer.from('%PDF-1.4 report'); } };
  const w = mailOffice({ only: found, outside: { data, browser, freeSpace: () => 1e12, google: { ready: async () => true, runCell: async (q) => [{ key: 'x', phone: '90000 10001', website: '', rating: 4.4, review_count: 60, name: q.query }] }, web: { fetchText: async () => null, fetchStatus: async () => 0, readHtml: async () => null } } });
  const call = async (method, p, body, as = w.owner) => { const r = await w.tools.answer(as, method, new URL('http://localhost/api/' + p), async () => JSON.stringify(body ?? {})); return { code: r.code, ...r.data }; };
  const get = (p, as) => call('GET', p, null, as), post = async (p, body, as) => { const r = await call('POST', p, body, as); assert.equal(r.code, 200, `${p}: ${r.error}`); return r; };
  const today = (as = w.owner) => w.tools.today(as), job = (tool, type) => { const js = today().filter(j => j.tool === tool && (!type || j.type === type)); assert.equal(js.length, 1, `${tool} ${type}: ${JSON.stringify(js)}`); return js[0]; }, step = (j) => j.id.replace('step-', '');
  const pass = async (ms) => { for (let left = ms; left > 0; left -= 6 * 3_600_000) { w.clock.add(Math.min(left, 6 * 3_600_000)); await tick(); } }; // the PC stays on
  const tick = async () => { for (let i = 0; i < 3; i++) { w.clock.add(MIN); await w.b.email.run(); await w.tools.runJobs(); } };
  const sent = () => w.box.out.filter(m => m.to !== 'owner@media.example'); // without Reminder's messages to the owner
  return { ...w, sent, call, get, post, today, job, step, pass, tick };
}

const STAGES = ['kept', 'emailed', 'replied', 'called', 'sample sent', 'asked for a quote', 'quote sent', 'said yes', 'report'];
// Walks as far as `until`. Every job opens filled in: only new words are typed
async function walk(w, until = 'report') {
  const at = {}, stop = (name) => name === until; let r, j;
  const price = (await w.post(`base/brands/${RAJ}/prices`, { name: 'Website with 5 pages', pricePaise: 2_000_000, taxRate: 18, sac: '998314', on: true })).prices[0];
  const key = w.lead({ name: 'Sample Smile Dental', phone: '90000 10001', email: 'hello@smile.example', category: 'Dentist', locality: 'Sadar', rating: 4.4, review_count: 41, tw_grade: 'A', tw_priority: 'P1', tw_score: 70, tw_gap_json: '["no_website"]', enrich_status: 'done' });
  r = await w.post(`leader/finds/${encodeURIComponent(key)}/keep`); at.customer = r.customerId; if (stop('kept')) return at;

  j = w.job('mailer', 'email'); let e = await w.post(`mailer/jobs/${j.id}/open`); assert.equal(e.to, 'hello@smile.example'); assert.match(e.body, /Sample/);
  await w.post(`mailer/emails/${e.ref}/approve`, { to: e.to, subject: 'A page for you', body: 'Hello,\n\nI looked at your listing. Shall I send an idea?' }); await w.pass(DAY); assert.equal(w.sent().length, 1); assert.equal(w.sent()[0].to, 'hello@smile.example'); if (stop('emailed')) return at;

  w.incoming({ from: 'hello@smile.example', ids: [w.sent()[0].messageId], text: 'Yes, please call me.' }); await w.pass(DAY / 4); j = w.job('mailer', 'reply'); assert.equal(j.customerId, at.customer); if (stop('replied')) return at;
  await w.post(`mailer/replies/${j.id.replace('reply-', '')}/next`, { type: 'call', dueAt: w.clock.t, when: 'day', note: 'Asked us to call' });

  j = w.job('caller'); const c = await w.get(`caller/jobs/${w.step(j)}`); assert.match(JSON.stringify(c), /90000/); assert.match(JSON.stringify(c), /Asked us to call/);
  await w.post(`caller/jobs/${w.step(j)}/result`, { result: 'interested', next: 'sample', note: 'Wants to see one first' }); if (stop('called')) return at;

  j = w.job('maker'); const s = await w.get(`maker/jobs/${w.step(j)}`); assert.equal(s.customer.name, 'Sample Smile Dental'); assert.equal(s.words.line.text, 'Dentist in Sadar'); assert.equal(s.step.note, 'Wants to see one first'); const l = await w.get(`maker/samples/${s.id}/laptop`); await w.get(`maker/samples/${s.id}/phone`);
  await w.post(`maker/samples/${s.id}/approve`, { made: l.made, contactId: s.contacts[0].id, subject: s.subject, body: s.body }); await w.pass(DAY); assert.equal(w.sent().length, 2); if (stop('sample sent')) return at;

  w.incoming({ from: 'hello@smile.example', ids: [w.sent()[1].messageId], text: 'Nice. What does it cost?' }); await w.pass(DAY / 4); j = w.job('mailer', 'reply'); await w.post(`mailer/replies/${j.id.replace('reply-', '')}/next`, { type: 'quote', note: 'Five pages' }); if (stop('asked for a quote')) return at;

  j = w.job('quoter', 'quote'); assert.match((await w.get('reminder/message?fresh=1')).text, /1 quote \(Sample Smile Dental\)/); let q = await w.get(`quoter/jobs/${w.step(j)}`); assert.equal(q.customer.name, 'Sample Smile Dental'); assert.equal(q.contacts[0].value, 'hello@smile.example');
  q = await w.post(`quoter/quotes/${q.id}`, { items: [{ priceId: price.id, qty: 1 }], discount: 0, state: 'Maharashtra', gstin: '', address: '1 Sample Road' }); await w.post(`quoter/quotes/${q.id}/approve`, { seen: q.seen }); q = await w.get(`quoter/quotes/${q.id}`);
  await w.post(`quoter/quotes/${q.id}/number`, { seen: q.seen, number: 'DEMO-1', totalPaise: 2_360_000, pdf: PDF, contactId: q.contacts[0].id }); at.quote = q.id; await w.pass(DAY); assert.equal(w.sent().length, 3); if (stop('quote sent')) return at;

  await w.post(`quoter/quotes/${q.id}/answer`, { answer: 'yes' }); assert.equal(w.b.customers.get(at.customer, w.owner).brands[RAJ].status, 'client'); w.job('quoter', 'invoice'); if (stop('said yes')) return at;
  await w.post(`quoter/quotes/${q.id}/invoice`, { number: 'INV-1', dueAt: w.clock.t + 7 * DAY }); await w.post(`quoter/quotes/${q.id}/paid`);

  await w.pass(32 * DAY); j = w.job('reporter', 'report'); at.report = await w.get(`reporter/jobs/${w.step(j)}`); assert.match(at.report.html, /Sample Smile Dental/); return at;
}

test('from a find to a report: every step opens filled in, and each email leaves once', async () => {
  const w = office(), at = await walk(w), s = await w.post(`reporter/reports/${at.report.id}`, { did: 'Kept the website running.' });
  await w.post(`reporter/reports/${at.report.id}/approve`, { made: s.made, contactId: s.contacts[0].id, subject: s.subject, body: s.body }); await w.pass(DAY);
  assert.equal(w.sent().length, 4); assert.ok(w.sent().every(m => m.to === 'hello@smile.example')); assert.equal(new Set(w.sent().map(m => m.messageId)).size, 4);
  const evenings = w.box.out.length - 4, days = w.count('reminder_messages', `kind='evening'`); assert.ok(evenings > 5, String(evenings)); assert.equal(evenings, days + w.count('reminder_messages', `kind='morning' AND state='given'`), 'one evening message a day, also over a month');
  assert.deepEqual(w.today().filter(j => j.customerId === at.customer).map(j => j.line), ['Ask if they saw the sample'], 'only the call that a person closes'); assert.equal(w.count('customers'), 1);
  const what = w.b.history.of(at.customer, w.owner).map(h => h.what); for (const x of ['email_sent', 'reply', 'call', 'sample_sent', 'quote_sent', 'quote_yes', 'paid', 'report_sent']) assert.ok(what.includes(x), `${x} in ${what}`);
});
for (const stage of STAGES) test(`Never contact after "${stage}": every open job goes, in every tool, and nothing more leaves`, async () => {
  const w = office(), at = await walk(w, stage), sent = w.sent().length; w.b.dnc.block(at.customer, 'They asked', w.owner);
  const left = () => w.today().filter(j => j.customerId === at.customer); assert.deepEqual(left(), []); assert.deepEqual(w.b.next.open({ user: w.owner }).filter(s => s.customerId === at.customer), []);
  await w.pass(35 * DAY); assert.deepEqual(left(), []); assert.doesNotMatch((await w.get('reminder/message?fresh=1')).text, /Smile/); assert.equal(w.sent().length, sent);
});
test('each tool is switched off, one at a time: the others work, and its promises stay in Today', async () => {
  const w = office(), at = await walk(w, 'asked for a quote'); w.b.next.add({ type: 'call', customerId: at.customer, brandId: RAJ, dueAt: w.clock.t, when: 'day', line: 'Promised a call', user: w.owner }); w.b.next.add({ type: 'sample', customerId: at.customer, brandId: RAJ, line: 'Promised a sample', user: w.owner });
  const ids = found.map(f => f.id), promised = () => w.b.next.open({ user: w.owner }).map(s => s.id).sort(), before = promised(), screens = () => w.tools.menu(w.owner).filter(m => m.on).map(m => m.id).sort(), full = screens(); assert.ok(before.length >= 3);
  for (const id of ids) {
    w.tools.switchTool(w.owner, id, false); await w.pass(DAY / 4); assert.deepEqual(screens(), full.filter(x => x !== id), id); assert.deepEqual(promised(), before, id); const js = w.today(); assert.equal(js.filter(j => j.id.startsWith('step-') && before.includes(Number(j.id.slice(5)))).length, before.length, id);
    for (const j of js.filter(x => x.tool === id)) assert.equal(j.reminder, true, `${id}: ${j.id}`); w.tools.switchTool(w.owner, id, true);
  }
  assert.deepEqual(screens(), full); assert.deepEqual(w.said, []);
});
