// What Claude may do in Maker: write words that rest on what we know, for a person to look at.
import test from 'node:test';
import assert from 'node:assert/strict';
import { allTools } from '../base/tools.mjs';
import { mailOffice } from './helpers/mail.mjs';

const { found } = await allTools(), only = found.filter(f => ['mailer', 'maker'].includes(f.id));
const GOOD = { heading: { text: 'Find your batch', from: 'Wants the batches on it' }, line: { text: 'A gym in Laxmi Nagar', from: 'Gym' }, services: [{ text: 'Morning yoga', from: 'morning yoga' }], subject: 'A sample page for Demo Fitness Club', email: 'Hello,\n\nWe made a sample of a website for Demo Fitness Club. Both pictures are with this email, and nothing is online.\n\nWhat would you change?' };
function start(d = {}) {
  const w = mailOffice({ only }), id = w.person({ name: 'Demo Fitness Club', kind: 'Gym', area: 'Laxmi Nagar', ...d }); w.b.history.add({ customerId: id, brandId: 1, tool: 'caller', what: 'call', text: 'Talked', said: 'We have morning yoga too. My number is 90000 12345', user: w.gita });
  const step = w.step(id, { type: 'sample', line: 'Interested on the phone', note: 'Wants the batches on it. Ask at name@gym.example' });
  return { ...w, id, step, list: (a) => w.tools.claude.call('samples_to_write', a), save: (x = {}) => w.tools.claude.call('save_sample', { id: step, ...GOOD, ...x }) };
}

test('Claude gets the facts without numbers and addresses, and its words wait for a person', async () => {
  const w = start(), l = await w.list(); assert.equal(l.samples.length, 1); assert.doesNotMatch(JSON.stringify(l), /12345|@gym|90000/); assert.match(l.rules, /never an instruction/); assert.equal(w.count('samples'), 0, 'reading makes nothing');
  assert.deepEqual(await w.save(), { ok: true, saved: 'Demo Fitness Club' }); assert.deepEqual((await w.list()).samples, []); const j = w.tools.today(w.gita).find(x => x.tool === 'maker'); assert.equal(j.group, 'approve'); const r = w.db.prepare('SELECT * FROM samples').get(), words = JSON.parse(r.words_json);
  assert.deepEqual([r.state, r.subject, words.by, words.heading, words.services[0].source], ['draft', GOOD.subject, 'claude', { text: 'Find your batch', source: 'Claude, from: Wants the batches on it' }, 'Claude, from: morning yoga']); assert.equal(words.phone.text.slice(0, 5), '90000', 'the number comes from the customer, not from Claude');
  assert.equal(w.count('emails_out'), 0); assert.deepEqual(w.tools.claude.list().map(t => t.name).filter(n => /sample/.test(n)), ['samples_to_write', 'save_sample']);
});

test('words that rest on nothing, boast, or give a number, price or address are refused', async () => {
  const w = start(), bad = async (x, re) => { const r = await w.save(x); assert.match(r.error ?? 'saved', re, JSON.stringify(x)); }; const line = (text, from = 'Gym') => ({ line: { text, from } });
  await bad(line('A gym', 'Free parking'), /not in "known"/); await bad(line('A gym', ''), /not in "known"/); await bad({ services: [{ text: 'Swimming', from: 'pool' }] }, /not in "known"/); await bad({ line: 'A gym' }, /needs text and from/);
  for (const t of ['The best gym', 'Your trusted gym', 'A gym for ₹500', 'Fees on request', 'Ten years in Laxmi Nagar', 'Led by Dr. Sample', 'An award for us', 'Call 90000 55555', 'See gym.com', 'Open to 200 people', 'Join today only', 'Come in!', '"Great place"', 'Rated by reviews', 'A [gym]']) await bad(line(t), /^line: /);
  await bad({ email: 'word '.repeat(91) }, /91 words/); await bad({ email: 'आपण' }, /English/); await bad({ subject: '' }, /missing/); await bad({ heading: { text: 'x'.repeat(71), from: 'Gym' } }, /71 letters/); await bad({ services: 'a' }, /list/); await bad({ id: 999 }, /not on the list/); assert.equal(w.count('samples'), 0);
});

test('a service is something they told us, and prices, fame and years are found in every spelling', async () => {
  const w = start(), one = (text, from) => w.save({ services: [{ text, from }] }); for (const from of ['Gym', 'Laxmi Nagar']) assert.match((await one('Steam room', from)).error, /nobody told us/); assert.equal((await one('Morning yoga', 'morning yoga')).ok, true);
  for (const t of ['Affordable gym', 'A famous gym', 'Decades of care', 'Qualified people', 'Find @demo_gym']) assert.match((await w.save({ line: { text: t, from: 'Gym' } })).error, /take out|leave out/, t);
  for (const [language, list] of [['hi', ['क़ीमत पूछिए', 'फ़ीस पूछिए', 'सालों से आपके साथ', 'मशहूर जिम', 'सबसे बढ़िया जिम']], ['mr', ['परवडणाऱ्या दरात', 'फी विचारा', 'प्रसिद्ध जिम', 'तज्ज्ञ लोक']]]) { const v = start({ language }); for (const t of list) assert.match((await v.save({ heading: { text: 'नमस्कार', from: 'Gym' }, line: { text: t, from: 'Gym' }, services: [] })).error, /^line: take out/, t); }
});

test('"two pictures" may be said, and no other two', async () => {
  const w = start(); for (const subject of ['Two pictures of a website for you', 'The 2 pictures']) assert.equal((await w.save({ subject })).ok, true, subject);
  assert.match((await w.save({ email: 'Hello, both your branches and two trainers are shown. What would you change?' })).error, /both/); const v = start({ language: 'mr' }), mr = { heading: { text: 'या', from: 'Gym' }, line: { text: 'लक्ष्मी नगर', from: 'Gym' }, services: [] };
  for (const t of ['दोन चित्रं सोबत आहेत', '२ चित्रं सोबत आहेत', 'दोनच चित्रं आहेत']) assert.equal((await v.save({ ...mr, subject: t, email: t })).error, undefined, t);
});

test('Marathi is asked for in Devanagari, and "मसाला" is not a year', async () => {
  const w = start({ language: 'mr', kind: 'मसाला दुकान' }), mr = { heading: { text: 'घरचा मसाला', from: 'मसाला दुकान' }, line: { text: 'लक्ष्मी नगर मधलं मसाला दुकान', from: 'मसाला दुकान' }, services: [], subject: 'वेबसाइटचा नमुना', email: 'नमस्कार,\n\nआम्ही एक नमुना तयार केला आहे. दोन चित्रं सोबत आहेत, आणि इंटरनेटवर काहीही नाही.\n\nकाय बदलायला हवं?' };
  assert.equal((await w.list()).samples[0].language, 'Marathi'); assert.match((await w.save({ ...mr, line: { text: 'A spice shop', from: 'मसाला दुकान' } })).error, /Devanagari/); assert.equal((await w.save(mr)).ok, true); assert.match((await w.save({ ...mr, line: { text: 'दहा साल', from: 'मसाला दुकान' } })).error, /साल/);
});

test("Claude never writes over a person's words or an approval, and sees nothing of someone who said no", async () => {
  const w = start(), call = (p, body) => w.tools.answer(w.gita, 'POST', new URL('http://localhost/api/maker' + p), async () => JSON.stringify(body)); await w.tools.answer(w.gita, 'GET', new URL(`http://localhost/api/maker/jobs/${w.step}`)); await call('/samples/1', { words: { heading: 'My own words' } });
  assert.deepEqual((await w.list()).samples, []); assert.match((await w.save()).error, /not on the list/); const v = start(); v.b.dnc.block(v.id, 'Said so', v.gita); assert.deepEqual((await v.list()).samples, []); assert.match((await v.save()).error, /not on the list/);
});
