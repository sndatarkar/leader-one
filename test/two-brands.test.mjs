// One person, two brands or two tools: no second first email, no answer from the wrong mailbox, no reply that nobody sees.
// And what an Undo, or a deletion, may never leave behind. Invented people only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { giveAccess } from '../base/access.mjs';
import { allTools, makeTools } from '../base/tools.mjs';
import { initOutreach } from '../outreach/db.mjs';
import { makeRoutes } from '../outreach/routes.mjs';
import { importRows } from '../tools/prospector/import.mjs';
import { decide } from '../tools/prospector/review.mjs';
import { MEET, RAJ } from './helpers/base.mjs';
import { mailOffice, MONDAY } from './helpers/mail.mjs';
import { makeDb } from './helpers/outreach.mjs';
import { onPage } from './helpers/prospects.mjs';

const { found } = await allTools(), MIN = 60_000, DAY = 86_400_000, WHO = 'me@sample-coach.example';
const meetBox = () => { const m = { ready: true, domain: 'meet.example', address: 'asha@meet.example', out: [], inbox: [], async send(x) { m.out.push(x); }, async findSent(id) { return m.out.some(x => x.messageId === id); },
  async fetchNew() { return { messages: m.inbox.splice(0), state: { n: 1 }, more: false }; }, async check() { const ok = { ok: true, detail: 'Fine.' }; return { smtp: ok, imap: ok, spf: ok, dkim: ok, dmarc: ok }; } }; return m; };
function office() {
  const meet = meetBox(), w = mailOffice({ only: found, outside: { meetMailer: meet, checksOff: true, reader: { read: async () => ({ ok: false }) } } });
  w.O.setSetting('prospectSending', { live: true }); w.O.setSetting('prospectInbox', { lastOkAt: MONDAY }); w.O.setSetting('prospects', { ...w.O.getSetting('prospects', {}), senderName: 'Olive', business: 'Sample Meet', address: '2 Sample Road, Nagpur', testAddress: 'owner@meet.example' });
  const ask = (tool, who) => async (p, body = {}) => { const r = await w.tools.answer(who, 'POST', new URL(`http://localhost/api/${tool}${p}`), async () => JSON.stringify(body)); return { code: r?.code ?? 404, ...r?.data }; };
  const raw = ask('prospector', w.ravi), post = (p, body) => raw(p, { ...onPage(w.db, p), ...body }), mailer = ask('mailer', w.gita), get = async (p) => (await w.tools.answer(w.ravi, 'GET', new URL('http://localhost/api/prospector' + p), async () => '{}')).data;
  const written = async (yes) => {
    const id = w.prospect('sample-coach.example'), t = (await get('/settings')).templates.find(x => x.number === 1); await post(`/people/${id}/draft`, { template: t.id }); const e = (await get(`/people/${id}`)).sequence.open_id;
    await post(`/emails/${e}/save`, { subject: 'Your bookings', body: 'Hello Asha,\n\nI saw your page.' }); if (yes) assert.ok(!(await post(`/emails/${e}/approve`)).error); return { id, e };
  };
  // Prospector's first email has left, and a day later Mailer's email to the same address
  const bothWrote = async () => { const x = await written(true); await post(`/emails/${x.e}/send`, { live: true }); w.clock.add(MIN); await w.go(2); const c = w.person({ email: WHO }); w.clock.add(DAY); w.O.setSetting('prospectInbox', { lastOkAt: w.clock.t }); w.queue(c, { brandId: MEET }); w.clock.add(MIN); await w.go(3); assert.equal(meet.out.length, 2); return { ...x, c }; };
  const hear = async (d) => { meet.inbox.push({ messageId: `<m${Math.random()}@x>`, ids: [], subject: 'Re: Hi', text: 'Yes please, start the work', receivedAt: w.clock.t, ...d }); w.clock.add(10 * MIN); await w.go(2); };
  return { ...w, meet, post, mailer, get, written, bothWrote, hear, undo: (r) => w.b.undo.back(r.undo, w.ravi), em: (e) => w.db.prepare('SELECT * FROM prospect_emails WHERE id=?').get(e), out: () => w.db.prepare('SELECT * FROM emails_out ORDER BY id').all() };
}

test('one first email for each address: what Mailer wrote stops Prospector\'s, with the reason', async () => {
  const w = office(), { id, e } = await w.written(true); w.queue(w.person({ email: WHO }), { brandId: MEET }); w.clock.add(MIN); await w.go(2); assert.equal(w.meet.out.length, 1);
  const s = (await w.get(`/people/${id}`)).sequence; assert.equal(s.state, 'halted'); assert.match(s.why, /already got a first email/);
  for (const p of ['send', 'copy']) assert.match((await w.post(`/emails/${e}/${p}`, { live: true })).error, /already got a first email/, p);
});
test('both approved before either left: one leaves, the other goes back to a person', async () => {
  const w = office(), { e } = await w.written(true); await w.post(`/emails/${e}/send`, { live: true }); w.queue(w.person({ email: WHO }), { brandId: MEET }); w.clock.add(MIN); await w.go(6); assert.equal(w.meet.out.length, 1);
});
test('an email approved after Prospector\'s left is not a first one, and goes', async () => { await office().bothWrote(); });

test('an approval can\'t be undone once the email was copied or handed to the sender', async () => {
  const a = office(), x = await a.written(), yes = await a.post(`/emails/${x.e}/approve`); assert.ok(!(await a.post(`/emails/${x.e}/copy`)).error); assert.ok(a.undo(yes).error); assert.equal(a.em(x.e).status, 'approved');
  const b = office(), y = await b.written(), ok = await b.post(`/emails/${y.e}/approve`), sent = await b.post(`/emails/${y.e}/send`, { live: true }); assert.ok(b.undo(ok).error); assert.equal(b.em(y.e).status, 'approved');
  assert.ok(b.undo(sent).ok, 'the last step can'); assert.equal(b.count('prospect_outbox'), 0);
});
test('"Marked as sent" can\'t be undone after someone else blocked the person', async () => {
  const w = office(), { id, e } = await w.written(true); await w.post(`/emails/${e}/copy`); const r = await w.post(`/emails/${e}/sent`); await w.post(`/people/${id}/decide`, { decision: 'blocked' }); assert.ok(w.undo(r).error); assert.equal(w.em(e).status, 'sent');
});

test('an answer that names no email belongs to the last one that went there', async () => {
  const w = office(); await w.bothWrote(); await w.hear({ from: WHO }); assert.deepEqual([w.count('replies'), w.count('prospect_replies')], [1, 0]); assert.ok(w.jobs().some(j => j.type === 'reply'));
  const first = office(), x = await first.written(true); await first.post(`/emails/${x.e}/send`, { live: true }); first.clock.add(MIN); await first.go(2); await first.hear({ from: WHO }); assert.deepEqual([first.count('replies'), first.count('prospect_replies')], [0, 1]);
});
test('it is kept also when Prospector no longer keeps anything about the person', async () => {
  const w = office(), { id } = await w.bothWrote(); assert.ok(!(await w.post(`/people/${id}/decide`, { decision: 'no', removeDetails: true })).error); await w.hear({ from: WHO }); assert.equal(w.count('replies'), 1);
});
test('"stop" without a number reaches both tools, and a bounce marks the newest email', async () => {
  const w = office(), { id, c } = await w.bothWrote(); await w.hear({ from: WHO, text: 'Stop' }); assert.ok(w.b.customers.get(c, w.gita).never); assert.equal((await w.get(`/people/${id}`)).decision, 'blocked');
  const x = office(); await x.bothWrote(); await x.hear({ from: 'mailer-daemon@x.example', bounce: { failed: true, code: '5.1.1', to: WHO } }); assert.ok(x.out()[0].bounced_at);
});

test('"stop" without a number deletes what Prospector had, and stops others at that website', async () => {
  const w = office(), { id } = await w.bothWrote(); w.prospect('x.sample-coach.example', { email: 'two@sample-coach.example' }); await w.hear({ from: WHO, text: 'Stop' });
  assert.equal(w.count('prospect_contacts', `prospect_id=${id}`), 0); assert.equal(w.db.prepare('SELECT decision FROM prospects WHERE id=?').get(id).decision, 'blocked'); assert.ok(w.count('dnc', `domain='sample-coach.example'`)); assert.equal(w.count('prospect_replies'), 0);
});
test('a "yes" that lands in Mailer ends Prospector\'s emails too, also when the two are not joined', async () => {
  const w = office(), { id } = await w.bothWrote(); w.db.exec('UPDATE customers SET joined_to=NULL'); await w.hear({ from: WHO }); assert.deepEqual([w.count('replies'), w.count('prospect_replies')], [1, 0]);
  w.clock.add(10 * DAY); assert.notEqual((await w.get(`/people/${id}`)).sequence.state, 'write');
});
test('Prospector\'s first email, copied and sent by hand, holds back a waiting first email', async () => {
  const w = office(), { e } = await w.written(true); w.queue(w.person({ email: WHO }), { brandId: MEET }); w.clock.add(1); assert.ok(!(await w.post(`/emails/${e}/copy`)).error); assert.ok(!(await w.post(`/emails/${e}/sent`)).error); w.clock.add(MIN); await w.go(3);
  assert.equal(w.meet.out.length, 0); const o = w.out()[0]; assert.equal(o.state, 'back'); assert.match(o.error, /something about this customer changed/, 'and it does not say that Prospector wrote');
});
test('an answer that names an email the app doesn\'t know is Prospector\'s, and one that names Prospector\'s never lands in Mailer', async () => {
  const w = office(); await w.bothWrote(); await w.hear({ from: WHO, ids: ['<by-hand@x>'] }); assert.deepEqual([w.count('replies'), w.count('prospect_replies')], [0, 1]);
  const x = office(), { id } = await x.bothWrote(); await x.post(`/people/${id}/decide`, { decision: 'no', removeDetails: true }); await x.hear({ from: WHO, ids: [x.meet.out[0].messageId] }); assert.deepEqual([x.count('replies'), x.count('prospect_replies')], [0, 0]);
});
test('with Mailer switched off, Prospector shows the answer', async () => {
  const w = office(); await w.bothWrote(); w.O.setSetting('toolsOff', ['mailer']); await w.hear({ from: WHO }); assert.deepEqual([w.count('replies'), w.count('prospect_replies')], [0, 1]);
});

// Someone who has an email of each brand, and answered the ones asked for
async function twoTalks(...who) {
  const w = office(), key = w.lead(); w.message(key, { sent_at: w.clock.t - 20 * DAY }); w.db.prepare(`UPDATE messages SET message_id='<raj@x>'`).run(); w.db.prepare(`UPDATE gmaps_leads SET outreach_status='contacted' WHERE key=?`).run(key); w.b.customers.fill(); const c = w.of('leader', key), from = 'hello@demo1.example';
  w.b.history.add({ customerId: c, brandId: MEET, tool: 'caller', what: 'call', text: 'x', user: w.gita }); w.queue(c, { brandId: MEET, subject: 'Meet quote' }); w.clock.add(MIN); await w.go(2); assert.equal(w.meet.out.length, 1);
  if (who.includes(MEET)) await w.hear({ from, ids: [w.meet.out[0].messageId], text: 'Meeticulous question?' }); if (who.includes(RAJ)) { w.incoming({ from, ids: ['<raj@x>'], text: 'Rajmudra question?' }); w.clock.add(10 * MIN); await w.go(); }
  return { ...w, key, c, reply: (word) => w.db.prepare('SELECT * FROM replies WHERE body LIKE ?').get(word + '%') };
}
test('answering one brand leaves the question to the other brand open', async () => {
  const w = await twoTalks(MEET, RAJ), r = await w.mailer(`/replies/${w.reply('Raj').id}/send`, { body: 'Answer about the website.' }); assert.ok(!r.error, r.error); assert.ok(w.reply('Raj').handled_at); assert.equal(w.reply('Meet').handled_at, null); assert.ok(w.jobs().some(j => j.type === 'reply' && j.brandId === MEET));
});
test('a reply to Meeticulous does not end Rajmudra\'s follow-ups', async () => {
  const none = await twoTalks(), one = await twoTalks(MEET), due = (w) => w.jobs().filter(j => j.type !== 'reply').map(j => j.id); assert.ok(due(none).length); assert.deepEqual(due(one), due(none));
  const fu = Number(one.db.prepare(`INSERT INTO messages (lead_key,kind,to_email,subject,body,status,approved_by,approved_at) VALUES (?,'followup1','hello@demo1.example','Re: Hi','Hello','approved',1,?)`).run(one.key, one.clock.t).lastInsertRowid); await one.go(2); assert.notEqual(one.msg(fu).status, 'cancelled', one.msg(fu).error);
});
test('the old page can\'t answer Meeticulous from Rajmudra\'s mailbox, and a label there goes to the right brand', async () => {
  const w = await twoTalks(MEET), id = w.reply('Meet').id, routes = makeRoutes({ O: w.b, auth: {}, secrets: () => ({}), readBody: async (q) => q.body, now: w.clock.now });
  const old = async (p, body) => { let out; await routes({ method: 'POST', body: JSON.stringify(body) }, { writeHead(code) { this.code = code; }, end(t) { out = { code: this.code, ...JSON.parse(t) }; } }, new URL('http://localhost/api/outreach' + p), w.gita); return out; };
  const n = w.box.out.length; assert.match((await old(`/replies/${id}/send`, { body: 'Our answer' })).error, /another brand/); w.clock.add(MIN); await w.go(2); assert.equal(w.box.out.length, n);
  await old(`/replies/${id}/label`, { label: 'no' }); const at = w.b.customers.get(w.c, w.gita).brands; assert.deepEqual([at[MEET].status, at[RAJ].status], ['lost', 'contacted']);
});

test('what only Prospector\'s people know is not told in the reason an email came back', async () => {
  const w = office(), { id } = await w.written(); w.b.customers.fill(); const c = w.person({ email: WHO }); w.queue(c, { brandId: MEET }); w.clock.add(1); w.b.customers.setStatus(w.of('prospector', id), MEET, 'lost', w.ravi); w.clock.add(MIN); await w.go(2);
  assert.equal(w.meet.out.length, 0); assert.match(w.out()[0].error, /something about this customer changed/);
});

test('deleted details leave the file on the disk as well', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'socket-gone-')), T = 1766300000000;
  try {
    for (const [n, p, body] of [[1, 'delete', { sure: true }], [2, 'decide', { decision: 'blocked' }], [3, 'decide', { decision: 'no', removeDetails: true }], [4, 'decide', { decision: 'no', removeDetails: true }]]) {
      const file = path.join(dir, `${n}.db`), db = makeDb(file); db.exec('PRAGMA journal_mode=WAL'); const O = initOutreach(db, () => T); db.prepare(`INSERT INTO users (id,username,name,pass_hash,role) VALUES (1,'o','Sample','x','owner')`).run(); giveAccess(db, 1, 'prospector', true);
      const owner = { id: 1, role: 'owner', active: 1, name: 'Sample' }, tools = makeTools({ O, found, now: () => T, outside: { checksOff: true, reader: {} }, log() {} }); importRows(O, [{ domain: 'sample-disk.example' }], owner); const { id } = db.prepare('SELECT id FROM prospects').get(); decide(O, id, { decision: 'fits', group: 'A' }, owner, T);
      db.prepare(`INSERT INTO prospect_contacts (prospect_id,email,source_url,found_at,confirmed_by,first_name) VALUES (?,'zebrauniq@sample-disk.example','https://x/',?,1,'Zebra')`).run(id, T); tools.base.customers.fill();
      const left = () => ['', '-wal'].filter(x => fs.existsSync(file + x) && fs.readFileSync(file + x).includes('zebrauniq')); assert.ok(left().length, 'it was there');
      if (n === 4) { const r = decide(O, id, body, owner, T); assert.ok(r.ok); } // the old page calls it like this
      else { const r = await tools.answer(owner, 'POST', new URL(`http://localhost/api/prospector/people/${id}/${p}`), async () => JSON.stringify(body)); assert.ok(!r.data.error, r.data.error); }
      assert.deepEqual(left(), [], `${n} ${p}`); db.close();
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
