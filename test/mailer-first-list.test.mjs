// One brand at a time, and Rajmudra's list of first emails by label and score. Invented businesses only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { otherBrand } from '../base/two-brands.mjs';
import { allTools, makeTools } from '../base/tools.mjs';
import { listEmails, openDraft } from '../tools/mailer/drafts.mjs';
import { approve, canSend } from '../tools/mailer/queue.mjs';
import { hashOf } from '../base/dnc.mjs';
import { factsFor } from '../base/lead-scores.mjs';
import { leaderRow } from '../base/old-work.mjs';
import { scoreAll, scoreSome } from '../tools/leader/scores.mjs';
import { makeOffice, MEET, RAJ } from './helpers/base.mjs';

const { found } = await allTools(), DAY = 86400_000;
function office() {
  const w = makeOffice(), tools = makeTools({ O: w.O, found, now: w.clock.now, outside: { web: { fetchText: async () => null, fetchStatus: async () => 0 }, readSite: async () => 'Demo Dental. We let children sit in the chair before any treatment. '.repeat(5), google: { ready: async () => false, runCell: async () => [] } }, log: (...a) => { throw new Error(a.join(' ')); } });
  const call = async (method, path, body = {}, user = w.owner) => { const r = await tools.answer(user, method, new URL('http://x/api/leader/' + path), async () => JSON.stringify(body)); return r?.code === 200 ? r.data : { ...r?.data, code: r?.code }; };
  const get = (path, user) => call('GET', path, {}, user), post = (path, body, user) => call('POST', path, body, user), at = (key) => `finds/${encodeURIComponent(key)}`;
  const find = (key, d = {}) => w.lead({ key, name: 'Demo ' + key, email: `hello@${key}.example`, category: 'Dentist', locality: 'Sadar', rating: 4.6, review_count: 100, has_booking: 'UNKNOWN', has_social: 'UNKNOWN', ...d });
  const list = () => listEmails(w.O, 'write').rows.map(r => r.key), claude = async (name, args = {}) => tools.claude.call(name, args);
  // an email of the other brand to this address, some days ago
  const meet = (email, ago, d = {}) => {
    const had = w.db.prepare(`SELECT customer_id id FROM customer_contacts WHERE kind='email' AND same=?`).get(email)?.id, customerId = d.customerId ?? had ?? w.add({ name: 'Demo of ' + email, email, brandId: MEET }).id;
    if (d.customerId) w.db.prepare(`INSERT INTO customer_contacts (customer_id,kind,value,same,tool,added_at) VALUES (?,'email',?,?,'mailer',1)`).run(customerId, email, email);
    const contact = w.db.prepare(`SELECT id FROM customer_contacts WHERE kind='email' AND same=? AND customer_id=?`).get(email, customerId).id;
    w.db.prepare(`INSERT INTO emails_out (tool,ref,customer_id,contact_id,to_email,brand_id,subject,body,approved_by,approved_at,leave_at,sent_at,state,first,test) VALUES ('mailer',?,?,?,?,2,'Hi','Hello',1,1,1,?,?,0,?)`).run(String(Math.random()), customerId, contact, email, w.clock.t - ago * DAY, d.state ?? 'sent', d.test ?? 0);
  };
  const other = (key) => otherBrand(w.O, RAJ, w.clock.t)(w.db.prepare('SELECT * FROM gmaps_leads WHERE key=?').get(key));
  // a draft Claude wrote, or one a person started
  const draft = (key, by = 'claude') => { const id = openDraft(w.O, key, by === 'claude' ? null : w.owner).id; const note = by === 'claude' ? Number(w.db.prepare(`INSERT INTO analyses (lead_key,reason,facts_json,status,created_at) VALUES (?,'x','{"site":""}','claude',?)`).run(key, w.clock.t).lastInsertRowid) : null; w.db.prepare(`UPDATE messages SET status='draft', subject='Your clinic', body='Hello, a few words for you.', analysis_id=?, edited=? WHERE id=?`).run(note, by === 'claude' ? 0 : 1, id); return id; };
  const yes = (id, user = w.owner) => approve(w.O, id, user, { warningsAck: true }), row = (id) => w.db.prepare('SELECT * FROM messages WHERE id=?').get(id);
  return { ...w, tools, call, get, post, at, find, list, claude, meet, other, draft, yes, row, undo: (token) => w.b.undo.back(token, w.owner) };
}

test('30 days after the last email of the other brand, and not before', () => {
  const w = office(); for (const k of ['a', 'b', 'c', 'd', 'e']) w.find(k); w.meet('hello@a.example', 29); w.meet('hello@b.example', 60); w.meet('Hello@b.example'.toLowerCase(), 31); w.meet('hello@c.example', 5, { test: 1 }); w.meet('hello@d.example', 5, { state: 'back' });
  assert.deepEqual(w.list(), ['b', 'c', 'd', 'e']); assert.equal(w.other('a').waits, true); assert.equal(w.other('b').waits, false); assert.equal(w.other('c'), null); assert.equal(w.other('e'), null); w.clock.add(DAY); assert.ok(w.list().includes('a'));
});
test('known by another address, by their customer, or only by Prospector', () => {
  const w = office(); for (const k of ['a', 'b', 'c', 'd']) w.find(k); w.db.exec(`UPDATE gmaps_leads SET website='https://www.demo-site.example/' WHERE key='c'`);
  const c = w.add({ name: 'Demo a', email: 'hello@a.example' }).id; w.meet('boss@elsewhere.example', 3, { customerId: c }); assert.equal(w.other('a').waits, true);
  const p = w.prospect('b-coach.example', { email: 'hello@b.example' }), q = w.prospect('demo-site.example', { email: 'x@y.example' }), sent = w.db.prepare(`INSERT INTO prospect_emails (prospect_id,number,subject,body,status,created_by,approved_by,approved_at,copied_at,sent_at) VALUES (?,1,'Hi','Hello','sent',1,1,1,?,?)`); sent.run(p, w.clock.t - DAY, w.clock.t - DAY); sent.run(q, w.clock.t - DAY, null);
  assert.deepEqual([w.other('b').waits, w.other('b').why], [true, null]); assert.equal(w.other('c').waits, true, 'the same website'); assert.deepEqual(w.list(), ['d']);
});
test('after an answer, a stop or a no to the other brand Claude leaves them alone, however long ago', () => {
  const w = office(); for (const [k, status] of [['a', 'replied'], ['b', 'interested'], ['c', 'lost'], ['d', 'client'], ['e', 'contacted'], ['f', null]]) { w.find(k); const id = w.add({ name: 'Demo ' + k, email: `hello@${k}.example`, brandId: MEET }).id; if (status) w.b.customers.setStatus(id, MEET, status, w.owner); else w.b.customers.stopEmails(id, MEET, 'They asked', w.owner); }
  w.clock.add(400 * DAY); assert.deepEqual(w.list(), ['e']); for (const k of ['a', 'b', 'c', 'd', 'f']) assert.equal(w.other(k).answered, true, k);
});
test('the approval asks again. An answer stops what Claude wrote, and not what a person wrote', () => {
  const w = office(); for (const k of ['a', 'b', 'c', 'd']) w.find(k); const [a, b, c, d] = [w.draft('a'), w.draft('b'), w.draft('c', 'person'), w.draft('d')];
  w.meet('hello@a.example', 2); assert.match(w.yes(a).error, /Another brand wrote to them/); assert.equal(w.row(a).status, 'draft'); w.clock.add(28 * DAY); assert.equal(w.yes(a).ok, true);
  for (const k of ['b', 'c']) w.b.customers.setStatus(w.add({ name: 'Demo ' + k, email: `hello@${k}.example`, brandId: MEET }).id, MEET, 'replied', w.owner);
  assert.match(w.yes(b).error, /answered another brand/); assert.equal(w.yes(c).ok, true); w.db.prepare('UPDATE messages SET edited=1 WHERE id=?').run(b); assert.equal(w.yes(b).ok, true); assert.equal(w.yes(d).ok, true);
});
test('and so does the last check, when the other brand was quicker', () => {
  const w = office(); for (const k of ['a', 'b', 'c']) w.find(k); const [a, b, c] = [w.draft('a'), w.draft('b'), w.draft('c')]; for (const id of [a, b, c]) assert.equal(w.yes(id).ok, true);
  w.meet('hello@a.example', 0, { state: 'sending' }); w.b.customers.setStatus(w.add({ name: 'Demo b', email: 'hello@b.example', brandId: MEET }).id, MEET, 'replied', w.owner);
  const why = (id) => { const r = canSend(w.O, w.row(id)); return [r.final, r.reason]; }; w.O.setSetting('sending', { live: true }); w.O.setSetting('inbox', { lastOkAt: w.clock.t }); w.O.setSetting('identity', { senderName: 'Olive', legalName: 'Sample Media', address: 'Sample Road' });
  assert.deepEqual(why(a), [true, 'another brand wrote to them less than 30 days ago']); assert.equal(why(b)[0], true); assert.match(why(b)[1], /answered another brand/); assert.notEqual(why(c)[0], true);
});
test('what only Prospector knows is not told', () => {
  const w = office(); w.find('a'); const a = w.draft('a'), p = w.prospect('a-coach.example', { email: 'hello@a.example' }); w.db.prepare(`INSERT INTO prospect_emails (prospect_id,number,subject,body,status,created_by,approved_by,approved_at,copied_at) VALUES (?,1,'Hi','Hello','sent',1,1,1,?)`).run(p, w.clock.t);
  const said = w.yes(a, w.gita).error; assert.ok(said); assert.doesNotMatch(said, /brand|Prospector|Meeticulous/);
});

// ---------- the list ----------
test('switched on, only what is labelled for Rajmudra, best score first, and what a person kept', async () => {
  const w = office(); for (const k of ['a', 'b', 'c', 'd', 'e', 'f']) w.find(k); w.find('shop', { category: 'Playground', review_count: 1, website: 'https://demo.wixsite.com/x' }); w.db.exec(`UPDATE gmaps_leads SET tw_score=99 WHERE key='c'; UPDATE gmaps_leads SET review_count=300 WHERE key='e'`);
  await scoreAll(w.b); assert.equal(w.list()[0], 'c'); assert.equal(w.list().length, 7); await w.post('scores/use', { on: true }); assert.equal(w.list()[0], 'e'); assert.ok(!w.list().includes('shop'));
  await w.post(w.at('a') + '/label', { brands: [MEET] }); await w.post(w.at('b') + '/label', { brands: [] }); assert.deepEqual(w.list(), ['e', 'c', 'd', 'f']); assert.deepEqual((await w.claude('businesses_to_write')).businesses.map(x => x.id), w.list());
  await w.post(w.at('b') + '/keep'); assert.deepEqual(w.list().sort(), ['b', 'c', 'd', 'e', 'f'], 'kept by a person'); await w.post('scores/use', { on: false }); assert.equal(w.list()[0], 'c'); assert.equal(w.list().length, 7);
});
test('Claude gets facts in words, with where they come from, and no score, bad reviews, names or numbers', async () => {
  const w = office(); for (const k of ['a', 'b', 'c', 'd', 'e', 'f']) w.find(k); w.db.exec(`UPDATE gmaps_leads SET review_count=300, socials_json='{"instagram":["https://instagram.com/demoa"],"facebook":["https://www.facebook.com/tr"]}', has_social='YES', website='https://demo-a.example', has_booking='NO', services_json='[{"options":[{"name":"Appointment required","enabled":true}]}]' WHERE key='a'`);
  const put = w.db.prepare('INSERT INTO review_counts (key,day,count,stars,by_star,newest) VALUES (?,?,?,?,?,?)'); put.run('a', Date.UTC(2026, 8, 24), 280, 4.6, null, null); put.run('a', Date.UTC(2026, 11, 23), 300, 4.6, '{"1":3,"2":0,"3":0,"4":0,"5":297}', null);
  await scoreAll(w.b); const of = async () => (await w.claude('businesses_to_write')).businesses.find(x => x.id === 'a'); assert.equal((await of()).what_we_know, undefined, 'not before the owner uses the scores'); await w.post('scores/use', { on: true });
  const all = await w.claude('businesses_to_write'), known = all.businesses.find(x => x.id === 'a').what_we_know, text = known.join('\n'); assert.match(text, /more reviews than most similar businesses nearby.*Google Maps/i); assert.match(text, /New reviews came in over the last months.*Google Maps/); assert.match(text, /Instagram/); assert.match(text, /not checked/i); assert.match(text, /No online booking/); assert.match(text, /appointment/i);
  assert.doesNotMatch(text, /Facebook|score|bad|star|instagram\.com|%|\b\d{2,3}\b (new|points|reviews)/i); assert.match(all.rules, /what_we_know/); assert.match(all.rules, /active/);
  assert.deepEqual((await w.claude('read_business', { id: 'a' })).what_we_know, known); assert.deepEqual(all.businesses.find(x => x.id === 'b').what_we_know, []);
});

// ---------- an address a person found ----------
test('a person adds an email address, the business joins the list, and Undo takes it back', async () => {
  const w = office(); for (const k of ['a', 'b', 'c', 'd', 'e', 'f']) w.find(k); w.db.exec(`UPDATE gmaps_leads SET email='', has_email='NO' WHERE key='a'`); await scoreAll(w.b); await w.post('scores/use', { on: true }); assert.ok(!w.list().includes('a'));
  for (const email of ['', 'nope', 'noreply@demo.example', 5]) assert.ok((await w.post(w.at('a') + '/email', { email })).error, String(email)); assert.ok((await w.post(w.at('b') + '/email', { email: 'x@demo.example' })).error, 'it has one');
  const r = await w.post(w.at('a') + '/email', { email: ' Hi@Demo-A.example ' }, w.gita); assert.equal(r.ok, true); assert.ok(w.list().includes('a')); assert.equal((await w.get(w.at('a'))).email, 'hi@demo-a.example'); const reach = async () => (await w.get(w.at('a'))).scores[0].parts.find(p => p.id === 'reach').got; const now = await reach();
  assert.equal(w.b.undo.back(r.undo, w.gita).ok, true); assert.ok(!w.list().includes('a')); assert.equal(await reach(), now - 1.5);
  w.db.exec(`INSERT INTO dnc (email,reason) VALUES ('no@demo.example','Asked us to stop')`); assert.match((await w.post(w.at('a') + '/email', { email: 'no@demo.example' })).error, /Never contact/);
});

// ---------- what the review found ----------
const wrote = (w, site, email, ago, d = {}) => { const p = w.prospect(site, { email }); w.db.prepare(`INSERT INTO prospect_emails (prospect_id,number,subject,body,status,created_by,approved_by,approved_at,copied_at) VALUES (?,1,'Hi','Hello','sent',1,1,1,?)`).run(p, w.clock.t - ago * DAY); if (d.replied) w.db.prepare(`UPDATE prospects SET ended='replied', ended_at=? WHERE id=?`).run(w.clock.t, p); return p; };

test('an answer that only Prospector knows stops Claude, and still nobody is told', () => {
  const w = office(); for (const k of ['a', 'b']) w.find(k); const [a, b] = [w.draft('a'), w.draft('b')]; wrote(w, 'a-coach.example', 'hello@a.example', 50, { replied: true }); wrote(w, 'b-coach.example', 'hello@b.example', 80, { replied: true }); w.b.customers.fill();
  const secret = "This business can't get a first email now."; assert.equal(w.yes(a, w.gita).error, secret); assert.deepEqual(w.list(), []);
  w.meet('hello@b.example', 50); assert.equal(w.yes(b, w.gita).error, secret, 'the open email is long ago, and the answer is not open');
});
test('unsure, joined customers, and details that were deleted count too', () => {
  const w = office(); for (const k of ['a', 'b', 'c', 'd']) w.find(k); w.meet('hello@a.example', 1, { state: 'unsure' });
  const one = w.add({ name: 'Demo b', email: 'hello@b.example' }).id, two = w.add({ name: 'Demo b again', email: 'b2@b.example' }).id; w.meet('b2@b.example', 1); w.db.prepare('UPDATE customers SET joined_to=? WHERE id=?').run(one, two);
  const p = wrote(w, 'c-coach.example', 'hello@c.example', 1); w.db.prepare('UPDATE prospects SET email_hash=? WHERE id=?').run(hashOf(w.O, 'hello@c.example', true), p); w.db.prepare('DELETE FROM prospect_contacts WHERE prospect_id=?').run(p);
  assert.deepEqual(w.list(), ['d']);
});
test('two approvals at the same moment: Rajmudra lets the other brand go first', () => {
  const w = office(); for (const k of ['a', 'b', 'c']) w.find(k); w.meet('hello@a.example', 0, { state: 'waiting' }); assert.equal(w.other('a').waits, true);
  const p = w.prospect('b-coach.example', { email: 'hello@b.example' }); w.db.prepare(`INSERT INTO prospect_outbox (prospect_id,subject,body,state,test,created_at) VALUES (?,'Hi','Hello','queued',0,1)`).run(p); assert.equal(w.other('b').waits, true); assert.deepEqual(w.list(), ['c']);
});
test('a talk that goes on is never stopped: follow-ups and answers still leave', () => {
  const w = office(); w.find('a', { outreach_status: 'contacted' }); w.O.setSetting('sending', { live: true }); w.O.setSetting('inbox', { lastOkAt: w.clock.t }); w.O.setSetting('identity', { senderName: 'Olive', legalName: 'Sample Media', address: 'Sample Road' }); w.message('a', { sent_at: w.clock.t - 9 * DAY }); w.meet('hello@a.example', 1);
  for (const kind of ['followup1', 'reply']) { const id = Number(w.db.prepare(`INSERT INTO messages (lead_key,kind,to_email,subject,body,status,approved_by,approved_at) VALUES ('a',?,'hello@a.example','Hi','Hello','approved',1,?)`).run(kind, w.clock.t).lastInsertRowid), r = canSend(w.O, w.row(id)); assert.doesNotMatch(r.reason ?? '', /brand|first email/, kind); assert.notEqual(r.final, true, `${kind}: ${r.reason}`); }
});
test('people somebody added by hand stay in the list, and a kept find also after its customer was joined', async () => {
  const w = office(); for (const k of ['a', 'b', 'c', 'd', 'e', 'f']) w.find(k); w.add({ name: 'Hand Shop', email: 'hand@shop.example' }); w.add({ name: 'Other Shop', email: 'other@shop.example', brandId: MEET }); w.b.customers.fill(); for (const { id } of w.db.prepare('SELECT id FROM customers').all()) leaderRow(w.b, id);
  const names = () => listEmails(w.O, 'write').rows.map(r => r.name); assert.ok(names().includes('Hand Shop')); await scoreAll(w.b); await w.post('scores/use', { on: true }); assert.equal(names().at(-1), 'Hand Shop'); assert.ok(!names().includes('Other Shop'), 'they belong to the other brand');
  await w.post(w.at('a') + '/label', { brands: [] }); const { customerId } = await w.post(w.at('a') + '/keep'), other = w.add({ name: 'Demo a too', email: 'a2@demo.example' }).id; w.b.next.add({ type: 'email', customerId: other, brandId: RAJ, line: 'Write the first email', user: w.owner });
  assert.ok(w.list().includes('a')); w.b.customers.join(other, customerId, w.owner); assert.ok(w.list().includes('a'));
});
test('Claude hears nothing about a website that is not theirs, is gone, or when we know better. And no praise for bad reviews', async () => {
  const w = office(), say = (d, check) => { w.db.exec("DELETE FROM site_checks; DELETE FROM lead_scores; DELETE FROM gmaps_leads WHERE key='x'"); w.find('x', { has_booking: 'NO', has_social: 'YES', socials_json: '{"facebook":["https://facebook.com/demo"]}', review_count: 300, website: 'https://demo-x.example', ...d }); if (check) w.db.prepare('INSERT INTO site_checks (key,website,state) VALUES (?,?,?)').run('x', 'https://demo-x.example', check); scoreSome(w.b, ['x']); return factsFor(w.O, 'x', RAJ).join('\n'); };
  for (const k of ['a', 'b', 'c', 'd', 'e', 'f']) w.find(k); assert.match(say(), /No online booking[\s\S]*their website/); assert.match(say(), /more reviews/);
  for (const website of ['https://www.booking.com/hotel/in/sample.html', 'https://www.lybrate.com/demo', 'https://www.fresha.com/demo']) assert.doesNotMatch(say({ website }), /their website/, website); for (const c of ['none', 'nomail']) assert.doesNotMatch(say({}, c), /their website/); assert.doesNotMatch(say({ booking_link: 'https://calendly.com/demo' }), /No online booking/);
  assert.doesNotMatch(say({ rating: 1.9 }), /review/); w.db.prepare('INSERT INTO review_counts (key,day,count) VALUES (?,?,?)'); const old = (days) => { say(); w.db.prepare('INSERT INTO review_counts (key,day,count) VALUES (?,?,?),(?,?,?)').run('x', w.clock.t - days * DAY, 200, 'x', w.clock.t, 300); scoreSome(w.b, ['x']); return factsFor(w.O, 'x', RAJ).join(); }; assert.match(old(100), /New reviews/); assert.doesNotMatch(old(400), /New reviews/);
});
test('an address that belongs to a customer is not added to a find, nor Undo after someone relies on it', async () => {
  const w = office(); for (const k of ['a', 'b', 'c']) w.find(k); w.db.exec("UPDATE gmaps_leads SET email=NULL WHERE key IN ('a','b','c')"); w.add({ name: 'Sample Client', email: 'client@demo.example' });
  assert.match((await w.post(w.at('a') + '/email', { email: 'client@demo.example' })).error, /Sample Client/); w.prospect('p-coach.example', { email: 'p@demo.example' }); w.b.customers.fill(); assert.equal((await w.post(w.at('c') + '/email', { email: 'p@demo.example' }, w.gita)).ok, true, 'gita is told nothing about Prospector');
  let r = await w.post(w.at('a') + '/email', { email: 'a@demo.example' }); openDraft(w.O, 'a', w.owner); assert.ok(w.undo(r.undo).error); r = await w.post(w.at('b') + '/email', { email: 'b@demo.example' }); assert.equal(w.undo(r.undo).ok, true); assert.equal(w.db.prepare("SELECT email FROM gmaps_leads WHERE key='b'").get().email, null);
  await w.post(w.at('b') + '/no'); assert.ok((await w.post(w.at('b') + '/email', { email: 'b@demo.example' })).error);
});
