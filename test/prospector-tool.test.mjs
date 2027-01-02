// Prospector as a tool: who may do what, Undo, switching it off, and that nothing leaves twice. Invented people only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { allTools } from '../base/tools.mjs';
import tool from '../tools/prospector/tool.mjs';
import { mailOffice, MONDAY } from './helpers/mail.mjs';
import { onPage } from './helpers/prospects.mjs';

const { found } = await allTools(), MIN = 60_000, TABLES = ['prospects', 'prospect_emails', 'prospect_replies', 'prospect_outbox', 'prospect_contacts', 'customers', 'customer_brands', 'customer_contacts', 'next_actions'];
const meetBox = () => { const m = { ready: true, domain: 'meet.example', address: 'asha@meet.example', out: [], errors: [], inbox: [], async send(x) { const e = m.errors.shift(); if (e) throw Object.assign(new Error('x'), e); m.out.push(x); }, async findSent(id) { return m.out.some(x => x.messageId === id); },
  async fetchNew() { return { messages: m.inbox.splice(0), state: { n: 1 }, more: false }; }, async check() { const ok = { ok: true, detail: 'Fine.' }; return { smtp: ok, imap: ok, spf: ok, dkim: ok, dmarc: ok }; } }; return m; };
function office({ live = true, only = found } = {}) {
  const meet = meetBox(), w = mailOffice({ only, outside: { meetMailer: meet, checksOff: true, reader: { read: async () => ({ ok: false }) } } });
  w.O.setSetting('prospectSending', { live }); w.O.setSetting('prospectInbox', { lastOkAt: MONDAY }); w.O.setSetting('prospects', { ...w.O.getSetting('prospects', {}), senderName: 'Olive', business: 'Sample Meet', address: '2 Sample Road, Nagpur', testAddress: 'owner@meet.example' });
  const ask = async (as, method, p, body = {}) => { const r = await w.tools.answer(as, method, new URL('http://localhost/api/prospector' + p), async () => JSON.stringify(body)); return { code: r?.code ?? 404, ...r?.data }; };
  const get = (p, as = w.ravi) => ask(as, 'GET', p), post = (p, body, as = w.ravi) => ask(as, 'POST', p, { ...onPage(w.db, p), ...body }), all = () => JSON.stringify(TABLES.map(t => w.db.prepare(`SELECT * FROM ${t}`).all()));
  // a person who fits, with a written email in the state asked for
  const written = async (site = 'sample-coach.example', upTo = 'draft') => {
    const id = w.prospect(site), t = (await get('/settings')).templates.find(x => x.number === 1), d = await post(`/people/${id}/draft`, { template: t.id }); if (d.error) throw new Error(d.error); const e = (await get(`/people/${id}`)).sequence.open_id;
    await post(`/emails/${e}/save`, { subject: 'Your bookings', body: 'Hello Asha,\n\nI saw your page.' }); if (upTo !== 'draft') { const r = await post(`/emails/${e}/approve`); if (r.error) throw new Error(r.error); } return { id, e };
  };
  const mine = (as = w.ravi) => w.tools.today(as).filter(j => j.tool === 'prospector'), undo = (r, as = w.ravi) => w.b.undo.back(r.undo, as);
  return { ...w, meet, ask, get, post, all, written, mine, undo };
}

test('only the people who are named, also for an owner, and the owner\'s own steps stay the owner\'s', async () => {
  const w = office(), { id, e } = await w.written(), parts = tool.start(w.b); assert.ok(parts.routes.length > 30);
  for (const r of parts.routes) { const p = r.path.replace(':id', r.path.startsWith('/people') ? id : e); assert.equal((await w.ask(w.gita, r.method, p)).code, 403, `${r.method} ${r.path}`); if (r.who === 'owner') assert.equal((await w.ask(w.ravi, r.method, p)).code, 403, r.path); }
  assert.deepEqual(parts.routes.filter(r => r.who === 'owner').map(r => r.path).sort(), ['/mail/live', '/mail/live/check', '/mail/resume', '/mail/test-mode']);
  assert.equal((await w.get('/people', w.owner)).code, 200); w.db.exec(`DELETE FROM tool_access WHERE user_id=${w.owner.id}`); assert.equal((await w.get('/people', w.owner)).code, 403, 'an owner who is not named'); assert.deepEqual(w.mine(w.owner), []);
  assert.match((await w.post('/settings', { senderName: 'Olive', business: 'Sample Meet', address: 'x', testAddress: 'ravi@home.example' })).error, /Only the owner/);
});
test('a decision, an approval and "They replied": Undo puts back exactly what was there', async () => {
  const w = office(), { id, e } = await w.written(), site = w.O.db.prepare(`INSERT INTO prospects (website,url,imported_by,imported_at) VALUES ('sample-yoga.example','https://sample-yoga.example/',1,1)`).run().lastInsertRowid; w.b.customers.fill();
  for (const [path, body, said] of [[`/people/${site}/decide`, { decision: 'maybe', note: 'Ask later', group: 'B' }, /maybe/], [`/people/${site}/decide`, { decision: 'fits' }, /fit/], [`/emails/${e}/approve`, {}, /Approved/], [`/people/${id}/reply`, { said: 'replied' }, /No more emails/]]) {
    if (path.endsWith('/reply')) { await w.post(`/emails/${e}/approve`); await w.post(`/emails/${e}/copy`); assert.equal((await w.post(`/emails/${e}/sent`)).code, 200); }
    const was = w.all(), r = await w.post(path, body); assert.equal(r.code, 200, r.error); assert.match(r.said, said); assert.notEqual(w.all(), was); assert.ok(w.undo(r).ok, path); assert.equal(w.all(), was, path); assert.ok(w.undo(r).error, 'only once');
  }
  const r = await w.post(`/people/${site}/decide`, { decision: 'maybe' }); await w.post(`/people/${site}/decide`, { decision: 'no' }); assert.ok(w.undo(r).error, 'someone changed it since');
});
test('"Fits" makes a customer that only the named people see', async () => {
  const w = office(), { id } = await w.written(), c = w.of('prospector', id); assert.ok(w.b.customers.get(c, w.ravi)); assert.equal(w.b.customers.get(c, w.gita), null); assert.equal(w.mine(w.ravi)[0].id, 'drafts'); assert.deepEqual(w.tools.today(w.gita).filter(j => j.brandId === 2), []);
});
test('an approved email waits ten seconds, leaves once, also after a double click, and Undo stops it before', async () => {
  const w = office(), { e } = await w.written('sample-coach.example', 'approved'), r = await w.post(`/emails/${e}/send`, { live: true }); assert.equal(r.said, 'It leaves soon'); assert.equal((await w.post(`/emails/${e}/send`, { live: true })).code, 400, 'a double click');
  await w.go(1, 0); assert.equal(w.meet.out.length, 0, 'the ten seconds of Undo'); const twice = [w.undo(r), w.undo(r)]; assert.deepEqual(twice.map(x => !!x.ok), [true, false]); w.clock.add(MIN); await w.go(); assert.equal(w.meet.out.length, 0);
  await w.post(`/emails/${e}/send`, { live: true }); w.clock.add(MIN); await w.go(3); assert.deepEqual(w.meet.out.map(m => m.to), ['me@sample-coach.example']); assert.equal((await w.post(`/emails/${e}/send`, { live: true })).code, 400); assert.equal(w.box.out.length, 0, 'never from the other mailbox');
});
test('it never leaves without a yes, or in a mode the person did not see', async () => {
  const w = office(), { e } = await w.written(); assert.match((await w.post(`/emails/${e}/send`, { live: true })).error, /Approve/); await w.post(`/emails/${e}/approve`); assert.match((await w.post(`/emails/${e}/send`, { live: false })).error, /mode was changed/); assert.match((await w.post(`/emails/${e}/send`)).error, /mode was changed/); assert.equal(w.count('prospect_outbox'), 0);
});
test('a reply is answered from the same page, and Undo opens it again', async () => {
  const w = office(), { id, e } = await w.written('sample-coach.example', 'approved'); await w.post(`/emails/${e}/send`, { live: true }); w.clock.add(MIN); await w.go();
  w.meet.inbox.push({ messageId: '<in@x>', from: 'me@sample-coach.example', ids: [w.meet.out[0].messageId], subject: 'Re: Your bookings', text: 'What does it cost?', receivedAt: w.clock.t }); w.clock.add(10 * MIN); await w.go();
  const [j] = w.mine(), rid = j.id.split('-')[2]; assert.equal(j.id, `reply-${id}-${rid}`); assert.equal(j.said, 'What does it cost?'); assert.equal(j.mark, 'Reply'); assert.equal(w.count('replies'), 0, 'it is not a reply of Mailer');
  const r = await w.post(`/replies/${rid}/answer`, { body: 'It is free for a month.' }); assert.equal(r.code, 200, r.error); assert.equal((await w.post(`/replies/${rid}/answer`, { body: 'It is free for a month.' })).code, 400); assert.deepEqual(w.mine(), []); assert.ok(w.undo(r).ok); assert.equal(w.mine().length, 1);
  await w.post(`/replies/${rid}/answer`, { body: 'It is free for a month.' }); w.clock.add(MIN); await w.go(2); assert.equal(w.meet.out.length, 2); assert.equal(w.meet.out[1].inReplyTo, '<in@x>');
});
test('"no" from a reply blocks them for every tool, and a waiting email of any tool never leaves', async () => {
  const w = office(), { id, e } = await w.written('sample-coach.example', 'approved'); await w.post(`/emails/${e}/send`, { live: true }); const r = await w.post(`/people/${id}/reply`, { said: 'no' }); assert.equal(r.said, 'Nobody will contact them again'); assert.equal(r.undo, undefined); w.clock.add(MIN); await w.go(3); assert.equal(w.meet.out.length, 0);
  assert.match((await w.post(`/people/${id}/decide`, { decision: 'fits' })).error, /can't|stays/i); assert.throws(() => w.db.prepare(`INSERT INTO prospect_emails (prospect_id,number,subject,body,status,created_by) VALUES (?,1,'a','b','draft',1)`).run(id), 'also in the database'); assert.deepEqual(w.mine(), []);
});
test('a person blocked anywhere can not be written to here: the screen, the route and SQL', async () => {
  const w = office(), { id, e } = await w.written('sample-coach.example', 'approved'); w.b.dnc.block(w.of('prospector', id), 'They asked', w.owner); assert.equal((await w.post(`/emails/${e}/send`, { live: true })).code, 400); assert.equal((await w.post(`/people/${id}/draft`, { template: 1 })).code, 400); assert.deepEqual((await w.get('/emails')).rows, []); assert.equal((await w.get(`/people/${id}`)).contact, null);
  assert.throws(() => w.db.prepare(`INSERT INTO prospect_emails (prospect_id,number,subject,body,status,created_by,approved_by,approved_at) VALUES (?,1,'a','b','approved',1,1,1)`).run(id));
});
test('someone marked Lost, or already talked to, waits for nothing and says why', async () => {
  const w = office(), { id, e } = await w.written(); w.b.customers.setStatus(w.of('prospector', id), 2, 'lost', w.ravi); const s = (await w.get(`/people/${id}`)).sequence; assert.deepEqual([s.state, s.why], ['halted', 'This customer is marked Lost.']); assert.deepEqual(w.mine(), []); assert.equal((await w.get('/emails?tab=done')).rows[0].id, id); assert.match((await w.post(`/emails/${e}/approve`)).error, /Lost/);
});
test('deleting asks first and leaves nothing about the person, here or in the shared tables', async () => {
  const w = office(), { id } = await w.written(), c = w.of('prospector', id); assert.match((await w.post(`/people/${id}/delete`)).error, /Confirm/); const r = await w.post(`/people/${id}/delete`, { sure: true }); assert.equal(r.said, 'Deleted for good');
  assert.equal(w.b.customers.get(c, w.ravi), null); const left = JSON.stringify(['prospect_contacts', 'prospect_emails', 'customers', 'customer_contacts', 'history', 'activity', 'settings'].map(t => w.db.prepare(`SELECT * FROM ${t}`).all())); assert.doesNotMatch(left, /me@sample-coach|Hello Asha/);
});
test('switched off: no screen, no job, no action of Claude, nothing leaves, and everything is there again after', async () => {
  const w = office(), { e } = await w.written('sample-coach.example', 'approved'); await w.post(`/emails/${e}/send`, { live: true }); const names = () => w.tools.claude.list().map(a => a.name).filter(n => /prospect/.test(n)), was = JSON.stringify(w.db.prepare('SELECT * FROM prospects').all()); assert.equal(names().length, 3);
  assert.ok(!w.tools.switchTool(w.owner, 'prospector', false).error); assert.notEqual((await w.get('/people')).code, 200); assert.deepEqual(w.mine(), []); assert.deepEqual(names(), []); w.clock.add(MIN); await w.go(3); assert.equal(w.meet.out.length, 0);
  w.tools.switchTool(w.owner, 'prospector', true); assert.equal(JSON.stringify(w.db.prepare('SELECT * FROM prospects').all()), was); assert.equal(names().length, 3); await w.go(3); assert.equal(w.meet.out.length, 1);
});
test('it does its job with every other tool off', async () => {
  const w = office({ only: found.filter(f => f.id === 'prospector') }), { e } = await w.written('sample-coach.example', 'approved'); await w.post(`/emails/${e}/send`, { live: true }); w.clock.add(MIN); await w.go(2); assert.equal(w.meet.out.length, 1);
});
test('a restored backup sends nothing by itself, and keeps the words of a waiting answer', async () => {
  const w = office(), { id, e } = await w.written('sample-coach.example', 'approved'); await w.post(`/emails/${e}/send`, { live: true }); w.db.prepare(`INSERT INTO prospect_replies (id,prospect_id,message_id,from_email,subject,body,received_at,label,test,handled_at) VALUES (9,?,'<r@x>','me@sample-coach.example','Re','Yes',1,'later',0,5)`).run(id); w.db.prepare(`INSERT INTO prospect_outbox (prospect_id,reply_id,body,subject,state,test,by_user,created_at) VALUES (?,9,'My answer','Re','queued',0,1,5)`).run(id);
  assert.equal(tool.restored(w.db, { from: 'From a backup' }), 2); w.clock.add(MIN); await w.go(4); assert.equal(w.meet.out.length, 0); const d = await w.get(`/people/${id}`); assert.equal(d.emails[0].status, 'draft'); assert.equal(d.replies[0].handled_at, null); assert.equal(d.answers[0].body, 'My answer');
});
test('the app stops while an email leaves: it is asked about, and never sent again by itself', async () => {
  const w = office(), { e } = await w.written('sample-coach.example', 'approved'); await w.post(`/emails/${e}/send`, { live: true }); w.db.exec(`UPDATE prospect_outbox SET state='sending', sent_at=${w.clock.t}, message_id='<lost@x>'`); w.clock.add(MIN); const again = w.start(); await again.b.email.run(); w.clock.add(MIN); await again.b.email.run(); assert.equal(w.meet.out.length, 0); assert.equal(w.db.prepare('SELECT state FROM prospect_outbox').get().state, 'unsure'); assert.ok(w.mine().some(j => j.id === 'problems'));
});
