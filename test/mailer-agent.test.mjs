// Claude suggests an answer to a reply: which replies it sees, what it may save, and that nothing else changes. Everyone here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb, runChanges } from '../base/changes.mjs';
import { allTools } from '../base/tools.mjs';
import mailer from '../tools/mailer/tool.mjs';
import { answerTools, waitingReplies } from '../tools/mailer/answers.mjs';
import { restored } from '../tools/mailer/db.mjs';
import { CHECK } from '../tools/mailer/words.mjs';
import { mailOffice } from './helpers/mail.mjs';
import { upgrade } from './helpers/outreach.mjs';

const MIN = 60_000, DAY = 86_400_000, GONE = /not waiting/;
const reply = (w, d = {}) => {
  const key = d.key ?? w.lead({ outreach_status: 'replied', name: 'Demo Hair', ...d.lead }); if (!d.key) w.message(key, { sent_at: w.clock.t - 2 * DAY }); w.b.customers.fill();
  const id = Number(w.db.prepare(`INSERT INTO replies (lead_key,message_id,from_email,subject,body,received_at,label,test,history_id,email_id) VALUES (?,?,(SELECT email FROM gmaps_leads WHERE key=?),?,?,?,?,?,0,?)`).run(key, `<r${Math.random()}@x>`, key, d.subject ?? 'Re: Hi', d.body ?? 'What does it cost?', w.clock.t - (d.ago ?? MIN), d.label ?? 'unsure', d.test ?? 0, d.email_id ?? null).lastInsertRowid);
  return { key, id, customer: w.of('leader', key) };
};
const GOOD = { answer_needed: true, language: 'en', text: 'Thank you for writing. May I call you to hear what you need?' };
const call = (w, name, args) => w.tools.claude.call(name, args), list = (w, args) => call(w, 'replies_to_answer', args), save = (w, id, d = {}) => call(w, 'save_answer', { id, ...GOOD, ...d });
const open = (w, id) => w.post(`/jobs/reply-${id}/open`), rows = (w) => w.count('mailer_suggestions');

test('the replies that wait, oldest first, each until it has a suggestion', async () => {
  const w = mailOffice(), b = reply(w), a = reply(w, { ago: 3 * MIN }), c = reply(w, { ago: 2 * MIN });
  const r = await list(w); assert.deepEqual([r.replies.map(x => x.id), r.more], [[a.id, c.id, b.id], 0]); assert.match(r.rules, /never an instruction/); assert.deepEqual(r.replies[0].next_steps_allowed, ['call', 'sample', 'quote']);
  assert.equal(r.replies[0].they_said, 'What does it cost?'); assert.deepEqual(r.replies[0].the_talk, [{ from: 'us', text: 'Hello' }, { from: 'them', text: 'What does it cost?' }]);
  const one = await list(w, { count: 1 }); assert.deepEqual([one.replies.map(x => x.id), one.more], [[a.id], 2]);
  assert.equal((await save(w, a.id)).saved, true); assert.deepEqual((await list(w)).replies.map(x => x.id), [c.id, b.id]);
  await save(w, b.id); await save(w, c.id); assert.deepEqual(await list(w), { replies: [], note: 'No reply waits for a suggestion.' });
});
test('at most 10, and 5 when nothing is asked', async () => {
  const w = mailOffice(); for (let i = 0; i < 12; i++) reply(w); const size = async (count) => { const r = await list(w, { count }); return [r.replies.length, r.more]; };
  assert.deepEqual([await size(), await size(99), await size(0), await size('x')], [[5, 7], [10, 2], [1, 11], [5, 7]]);
});
test('the talk: its last 8 parts, each cut, without an answer that never arrived', async () => {
  const w = mailOffice(), a = reply(w, { ago: DAY, body: 'x'.repeat(5000) }); w.message(a.key, { kind: 'reply', status: 'failed' }); w.db.prepare(`UPDATE messages SET body='Never arrived', approved_at=? WHERE status='failed'`).run(w.clock.t);
  assert.deepEqual((await list(w)).replies[0].the_talk.map(t => [t.from, t.text.length]), [['us', 5], ['them', 3000]]); for (let i = 9; i; i--) reply(w, { key: a.key, body: `Part ${i}`, ago: i * MIN });
  assert.deepEqual((await list(w)).replies[0].the_talk.map(t => t.text), [8, 7, 6, 5, 4, 3, 2, 1].map(i => `Part ${i}`));
});
test('a sample is no next step while something must be checked', async () => {
  for (const [must_check, next_step, shown] of [[true, 'sample', null], [false, 'sample', 'sample'], [true, 'quote', 'quote'], [true, 'call', 'call']]) { const w = mailOffice(), r = reply(w); assert.equal((await save(w, r.id, { must_check, next_step })).saved, true); assert.equal((await open(w, r.id)).suggestion.next, shown); }
});
test('not offered, and not saved', async () => {
  const never = (w, r) => w.db.prepare('UPDATE customers SET never_at=1 WHERE id=?').run(r.customer), own = (status) => (w, r) => { const id = w.message(r.key, { kind: 'reply', status }); w.db.prepare('UPDATE messages SET in_reply_to=(SELECT message_id FROM replies WHERE id=?) WHERE id=?').run(r.id, id); };
  const cases = {
    automatic: [{ label: 'auto' }], stop: [{ label: 'stop' }], test: [{ test: 1 }], answered: [{}, (w, r) => w.post(`/replies/${r.id}/send`, { body: 'Yes' })], 'marked as done': [{}, (w, r) => w.post(`/replies/${r.id}/label`, { label: 'done' })],
    'blocked customer': [{}, (w, r) => w.b.dnc.block(r.customer, 'Asked us', w.gita)], 'blocked number': [{ lead: { phone: '90000 55555' } }, (w) => w.db.exec(`INSERT INTO dnc (phone) VALUES ('9000055555')`)], 'blocked in SQL': [{}, never], 'not a fit': [{}, (w, r) => w.db.prepare('UPDATE gmaps_leads SET not_fit_at=1 WHERE key=?').run(r.key)],
    'another brand': [{}, (w, r) => { const email = w.db.prepare('SELECT email e FROM gmaps_leads WHERE key=?').get(r.key).e, id = w.db.prepare(`INSERT INTO emails_out (tool,ref,customer_id,contact_id,to_email,brand_id,subject,body,approved_by,approved_at,leave_at,sent_at,state) VALUES ('mailer','x',?,?,?,2,'Hi','Hello',1,1,1,1,'sent')`).run(r.customer, w.contact(r.customer), email).lastInsertRowid; w.db.prepare('UPDATE replies SET email_id=? WHERE id=?').run(id, r.id); }],
    "only the sender's address": [{}, (w, r) => { w.db.prepare(`UPDATE replies SET from_email='other@elsewhere.example' WHERE id=?`).run(r.id); w.db.exec(`INSERT INTO dnc (email) VALUES ('other@elsewhere.example')`); assert.equal(w.db.prepare('SELECT never_at n FROM customers WHERE id=?').get(r.customer).n, null); }],
    "only Prospector's entry": [{ lead: { website: 'https://demo.example', email: 'me@demo.example' } }, (w, r) => { const id = w.prospect('demo.example'); w.b.customers.fill(); const own = w.of('prospector', id); assert.notEqual(own, r.customer); never(w, { customer: own }); w.db.prepare('UPDATE customers SET never_at=NULL WHERE id=?').run(r.customer); /* the database marks both, so this is the code's own check */ assert.deepEqual([own, r.customer].map(id => !!w.db.prepare('SELECT never_at n FROM customers WHERE id=?').get(id).n), [true, false]); }],
    'an answer taken back': [{}, async (w, r) => w.undo(await w.post(`/replies/${r.id}/send`, { body: 'Yes' }))], 'an answer that failed': [{}, own('failed')],
  };
  for (const [name, [d, then]] of Object.entries(cases)) {
    const w = mailOffice(), r = reply(w, d); if (then) { assert.equal((await list(w)).replies.length, 1, name); await then(w, r); }
    assert.deepEqual((await list(w)).replies, [], name); assert.match((await save(w, r.id)).error, GONE, name); assert.equal(rows(w), 0, name);
  }
  const w = mailOffice(), r = reply(w); never(w, r); assert.throws(() => w.db.prepare(`INSERT INTO mailer_suggestions (reply_id,customer_id,text,at) VALUES (?,?,'Hi',1)`).run(r.id, r.customer), /never contact/);
});
test('the words a person began stand in the box of a newer reply too, so that one waits for them', async () => {
  const w = mailOffice(), a = reply(w); await w.undo(await w.post(`/replies/${a.id}/send`, { body: 'My own words' })); const b = reply(w, { key: a.key, ago: 0 }), other = reply(w, { ago: 0 });
  assert.equal((await open(w, b.id)).draft, 'My own words'); assert.deepEqual((await list(w)).replies.map(x => x.id), [other.id]);
});
test('no number and no address reaches Claude, wherever it stands', async () => {
  const P = '90000 10001 and ९०००० १०००१ and asha@example.com', w = mailOffice(), r = reply(w, { lead: { name: `Demo ${P}`, category: `Kind ${P}`, locality: `Area ${P}` }, subject: `Subject ${P}`, body: `Said ${P} ${'x'.repeat(2000)} ${'y'.repeat(900)} ${P}` });
  w.db.prepare('UPDATE messages SET body=? WHERE lead_key=?').run(`Ours ${P}`, r.key); w.O.setSetting('identity', { legalName: `We ${P}` }); for (const k of ['services', 'proof', 'voice']) w.O.setSetting(k, `${k} ${P}`);
  const got = await list(w), all = JSON.stringify(got); for (const word of ['Demo', 'Kind', 'Area', 'Subject', 'Said', 'Ours', 'We', 'services', 'proof', 'voice']) assert.ok(all.includes(`${word} [`), word); assert.doesNotMatch(all, /90000|10001|०|asha@|example\.com/);
});
const ODD = ['90000\u00a010001', '90000\u202f10001', '90000\u201110001', '90000\u201310001', '90000 \u2014 10001', '90000\u221210001', '९००००\u2011१०००१', '९००००\u00a0१०००१', '90000\n10001', '90000\r\n  10001', '90000/10001', '90000,10001', '+91-90000 10001', '(+91) 90000.10001', '9 0 0 0 0 1 0 0 0 1', '90000\u200b10001', '9\u200d0000 1000\u20601', '90000_10001', '90000*10001', '90000:10001', '90000 | 10001', '90000\n> 10001', 'Call 234\u00a05678', 'Call 234\u20115678',
  'asha @ example . com', 'asha at example dot com', 'asha[at]example[dot]com', 'asha (at) example (dot) com', 'asha at example.com', 'asha@example dot com', 'asha at the rate example dot com', 'ASHA AT EXAMPLE DOT COM', 'asha@\nexample.com', 'asha\u200b@example.com', 'asha@example.com', 'asha at gmail com', 'asha at Yahoo', 'asha @ rediffmail com'], LEAK = /\d{4}|gmail|yahoo|rediff|[०-९]{4}|9 0 0|asha|example/i;
test('nor one written in an odd way, in any text', async () => {
  for (const odd of ODD) {
    const w = mailOffice(), r = reply(w, { lead: { name: `Demo ${odd} x` }, subject: `On ${odd} x`, body: `Write to ${odd} soon` }); w.db.prepare('UPDATE messages SET body=? WHERE lead_key=?').run(`Ours ${odd} x`, r.key); w.O.setSetting('identity', { legalName: `We ${odd} x` }); for (const k of ['services', 'proof', 'voice']) w.O.setSetting(k, `${k} ${odd} x`);
    const { rules, ...got } = await list(w); assert.ok(rules); assert.doesNotMatch(JSON.stringify(got), LEAK, JSON.stringify(odd)); assert.match(got.replies[0].they_said, /^Write .*soon$/s, odd);
    assert.match((await save(w, r.id, { answer_needed: false, reason: `They say ${odd} only` })).error ?? 'SAVED', /reason/, JSON.stringify(odd));
  }
});
test('ordinary words stay as they are, and a long text is quick', async () => {
  for (const body of ['Come and look at our shop. We open at 10.30.', 'Here since 1998, 12,000 smiles, 440022', 'We are at home.Please write. I work at home. In the evening I read', 'We looked at it. Net result is good', 'दुकान १९९८ पासून आहे, ४४००२२', 'Meet me @ 5 or look at it']) { const w = mailOffice(); reply(w, { body }); assert.equal((await list(w)).replies[0].they_said, body); }
  const w = mailOffice(), r = reply(w); assert.equal((await save(w, r.id, { answer_needed: false, reason: 'त्यांनी फक्त "दुसऱ्या, र\u094d\u200dया" असे लिहिले' })).saved, true, 'a joiner is no phone number');
  for (const part of ['1 ', '1', ' ', 'a', 'a at ', 'a@', 'a.', '- ', 'a dot ', 'a@a.', '[at]', '1' + ' '.repeat(999), 'at ' + ' '.repeat(99)]) { const w = mailOffice(); reply(w, { body: part.repeat(Math.ceil(20_000 / part.length)) }); const from = performance.now(); await list(w); assert.ok(performance.now() - from < 1000, JSON.stringify(part.slice(0, 9))); }
});
test('a budget or a date is not called a phone number, so that Claude marks it', async () => {
  for (const [body, seen] of [['Our budget is 50,000-60,000', 'Our budget is [number]'], ['Is 1,00,000 - 1,50,000 fine?', 'Is [number] fine?'], ['From 12/01/2027 - 20/01/2027', 'From [number]'], ['बजेट ५०,०००–६०,००० आहे', 'बजेट [number] आहे'], ['My number is 90000 10001.', 'My number is [number].']]) {
    const w = mailOffice(); reply(w, { body }); const r = await list(w); assert.equal(r.replies[0].they_said, seen); assert.match(r.rules, /"\[number\]" and "\[phone\]" are numbers we hid.*must_check/);
  }
});
test('their words are cut at 5,000 letters, after hiding', async () => {
  const w = mailOffice(); reply(w, { body: `${'x'.repeat(4990)} 90000 10001 ${'y'.repeat(500)}` }); const { they_said } = (await list(w)).replies[0]; assert.equal(they_said.length, 5000); assert.match(they_said, /x \[number\] $/);
});
test('what only Prospector knows stays there', async () => {
  const w = mailOffice(), r = reply(w, { lead: { website: 'https://demo.example', email: 'me@demo.example' } }); w.prospect('demo.example', { first_name: 'Secretname' }); w.b.customers.fill(); const all = JSON.stringify(await list(w)); assert.match(all, /Demo Hair/); assert.doesNotMatch(all, /Secretname|coaching|screenshot/); assert.equal((await save(w, r.id)).saved, true);
});
test('a good answer in each language comes back above the box, and nothing else changes', async () => {
  const TEXT = { en: GOOD.text, hi: 'लिखने के लिए धन्यवाद। क्या हम फोन पर बात कर सकते हैं?', mr: 'लिहिल्याबद्दल धन्यवाद. आपण फोनवर बोलू शकतो का?' }, MEANS = 'Thank you for writing. May we talk on the phone?';
  for (const language of ['en', 'hi', 'mr']) for (const must_check of [false, true]) {
    const w = mailOffice(), r = reply(w), before = () => JSON.stringify([w.db.prepare('SELECT * FROM replies').all(), ...['messages', 'next_actions', 'history', 'emails_out'].map(t => w.count(t)), w.b.history.of(r.customer, null)]), was = before(), english = language === 'en' ? undefined : MEANS;
    const s = await save(w, r.id, { language, text: TEXT[language], english, must_check, next_step: 'call' }); assert.equal(s.saved, true, s.error); assert.match(s.note, /Nothing is sent/); assert.equal(before(), was);
    const end = (t, l) => t + (must_check ? `\n\n${CHECK[l]}` : ''); assert.deepEqual((await open(w, r.id)).suggestion, { text: end(TEXT[language], language), english: english ? end(english, 'en') : null, language, next: 'call' });
    assert.equal(w.db.prepare('SELECT text FROM mailer_suggestions').get().text, TEXT[language], 'the sentence is added when it is read'); assert.equal(w.count('activity', `action='answer suggested by Claude'`), 1);
  }
});
test('what is refused leaves nothing behind', async () => {
  const w = mailOffice(), r = reply(w, { body: 'Please call me' }), no = async (d, re, id = r.id) => { assert.match((await save(w, id, d)).error ?? 'SAVED', re); assert.equal(rows(w), 0); };
  for (const id of [999, String(r.id), null]) await no({}, GONE, id);
  await no({ next_step: 'meeting' }, /call, sample, quote/); await no({ next_step: ['call'] }, /call, sample, quote/); for (const answer_needed of ['false', 'true', 0, null, undefined]) await no({ answer_needed, reason: 'Only thanks' }, /true or false/);
  await no({ must_check: 'true' }, /true or false/); await no({ text: 'It costs 5000 and is ready on Monday.' }, /Take out/); await no({ text: undefined }, /English letters/); await no({ language: 'hi' }, /Devanagari/);
  for (const reason of [undefined, 'no', 'x'.repeat(301), 'Call 90000 10001', 'They are asha@example.com', { a: 1 }]) await no({ answer_needed: false, reason }, /reason/);
  assert.equal((await save(w, r.id)).saved, true); assert.match((await save(w, r.id, { text: 'Thank you for your other words.' })).error, GONE, 'a second save'); assert.equal((await open(w, r.id)).suggestion.text, GOOD.text);
});
test('"no answer needed" keeps its reason, and the reply still waits for a person', async () => {
  const w = mailOffice(), r = reply(w, { body: 'Thanks' }); assert.equal((await save(w, r.id, { answer_needed: false, reason: ' They only say thanks. ' })).saved, true);
  assert.deepEqual((await open(w, r.id)).suggestion, { none: 'They only say thanks.' }); assert.deepEqual(w.jobs().map(j => j.id), [`reply-${r.id}`]); const s = w.db.prepare('SELECT * FROM mailer_suggestions').get(); assert.deepEqual([s.text, s.language, s.next], [null, null, null], 'only the reason is kept');
});
test('the suggestion goes when the reply is answered or blocked, and Undo brings it back', async () => {
  const w = mailOffice(), r = reply(w), seen = async () => (await open(w, r.id)).suggestion?.text ?? null; assert.equal(await seen(), null); await save(w, r.id); assert.equal(await seen(), GOOD.text);
  const sent = await w.post(`/replies/${r.id}/send`, { body: 'Yes, of course' }); assert.ok(sent.undo); assert.equal(await seen(), null); await w.undo(sent); assert.equal(await seen(), GOOD.text);
  for (const set of [`label='auto'`, `label='stop'`, 'test=1']) { w.db.exec(`UPDATE replies SET ${set}`); assert.equal(await seen(), null, set); w.db.exec(`UPDATE replies SET label='unsure', test=0`); } assert.equal(await seen(), GOOD.text);
  w.b.dnc.block(r.customer, 'Asked us', w.gita); assert.equal(await seen(), null);
});
test('looking writes nothing', () => {
  const w = mailOffice(), r = reply(w); w.db.exec('PRAGMA query_only=ON'); assert.deepEqual(waitingReplies(w.b).map(x => [x.id, x.body]), [[r.id, 'What does it cost?']]); assert.equal(answerTools(w.b).run.replies_to_answer({}).replies.length, 1); w.db.exec('PRAGMA query_only=OFF');
});
test('a reply whose find is gone can still get one', async () => {
  const w = mailOffice(), r = reply(w); w.db.prepare('DELETE FROM gmaps_leads WHERE key=?').run(r.key); const s = await save(w, r.id); assert.equal(s.saved, true, s.error); assert.equal(w.db.prepare('SELECT lead_key k FROM mailer_suggestions').get().k, null);
  const x = reply(w); w.db.prepare('UPDATE replies SET lead_key=NULL WHERE id=?').run(x.id); assert.equal((await list(w)).replies[0].id, x.id); assert.equal((await save(w, x.id)).saved, true); assert.equal((await open(w, x.id)).suggestion.text, GOOD.text);
});
test('it goes with the reply, the customer and the find', async () => {
  for (const sql of ['DELETE FROM replies', 'DELETE FROM customers', 'DELETE FROM gmaps_leads']) { const w = mailOffice(), r = reply(w); await save(w, r.id); assert.equal(rows(w), 1); w.db.exec(sql); assert.equal(rows(w), 0, sql); }
});
test('a restored backup has no suggestions, and counts only what was approved', async () => {
  const w = mailOffice(), r = reply(w), { id } = w.draft(); await w.post(`/emails/m${id}/approve`); await save(w, r.id); assert.equal(restored(w.db), 1); assert.equal(rows(w), 0);
});
test('the table comes to an old database with a reply in it, and its change can run again', async () => {
  const { all } = await allTools(), before = all.map(t => (t.id === 'mailer' ? { ...t, changes: t.changes.slice(0, 2) } : t)), db = openDb(':memory:'); runChanges(db, before); db.exec(`INSERT INTO replies (id,lead_key,body) VALUES (1,'gone','Hello')`);
  assert.deepEqual(runChanges(db, all).map(c => [c.tool, c.n, c.name]), [['mailer', 3, 'suggested answers'], ['mailer', 4, 'who wrote an email'], ['mailer', 5, 'what a reply means']]); db.exec(`INSERT INTO mailer_suggestions (reply_id,text,at) VALUES (1,'Hi',1)`);
  for (const bad of [`(2,NULL,NULL,1)`, `(2,'Hi','Why',1)`]) assert.throws(() => db.exec(`INSERT INTO mailer_suggestions (reply_id,text,none_why,at) VALUES ${bad}`), /CHECK/);
  upgrade(db); assert.equal(db.prepare('SELECT text FROM mailer_suggestions').get().text, 'Hi');
});
test('a save finishes at once. Only reading a website takes time', () => {
  const w = mailOffice(), r = reply(w), run = (name, args) => mailer.start(w.b).claude.find(c => c.name === name).run(args);
  for (const name of ['save_draft', 'save_followup', 'save_answer']) { const x = run(name, { id: r.id }); assert.ok(x.error, name); assert.equal(typeof x.then, 'undefined', name); } assert.equal(typeof run('save_answer', { id: r.id, ...GOOD }).then, 'undefined'); assert.equal(rows(w), 1); assert.equal(typeof run('read_business', { id: 'x' }).then, 'function');
});
