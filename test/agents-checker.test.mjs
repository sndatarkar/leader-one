// The checker complete: a verdict that sends a draft back once, questions of agents with what is needed to answer them, what can be counted
// truthfully, and a decision that opens again. First on the made-up tool, then on Mailer's real drafts. Everyone here is invented, and nothing starts Claude.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { printOf } from '../base/agents/checks.mjs';
import { RULES } from '../base/agents/check.mjs';
import { refsWaiting } from '../base/agents/questions.mjs';
import { claim, end } from '../base/agents/runs.mjs';
import { allTools, changeTools, findTools, makeTools } from '../base/tools.mjs';
import { makeOffice, RAJ } from './helpers/base.mjs';
import { mailOffice } from './helpers/mail.mjs';

const MINUTE = 60_000, NOON = Date.parse('2027-01-04T06:30:00Z'), writer = (await findTools(path.join(import.meta.dirname, 'fixtures', 'tools'))).find(f => f.id === 'writer'), mailer = (await allTools()).found.filter(f => f.id === 'mailer');
const good = (r) => { assert.equal(r.error, undefined, r.error); return r; }, fails = (r, re) => { assert.match(r?.error ?? 'no error', re); return r; };
function office(change = (p) => p) {
  const w = makeOffice(); w.clock.t = NOON; w.O.setSetting('appVersion', 'v1'); const found = [{ ...writer, tool: { ...writer.tool, start(b) { const p = writer.tool.start(b); change(p, b); return p; } } }]; changeTools(w.db, found);
  const make = (run = null) => makeTools({ O: w.O, found: found.map(f => ({ ...f })), now: w.clock.now, log() {}, version: () => 'v1', run }), tools = make(), b = tools.base;
  const ask = async (user, method, p, body = {}) => { const r = await tools.answer(user, method, new URL('http://localhost/api' + p), async () => JSON.stringify(body)); return { code: r.code, ...r.data }; };
  const letter = (d = {}) => { const x = { customer_id: w.add({ name: d.name ?? 'Sample Shop', phone: `90000 ${10000 + w.count('customers')}` }).id, state: 'draft', subject: 'Hi', body: 'You have 50 reviews', agent: 'writer', run: 99, ...d }; delete x.name; return { customer: x.customer_id, id: Number(w.db.prepare(`INSERT INTO writer_letters (${Object.keys(x)}) VALUES (${Object.keys(x).map(() => '?')})`).run(...Object.values(x)).lastInsertRowid) }; };
  const row = (id) => ({ ...w.db.prepare('SELECT * FROM writer_letters WHERE id=?').get(id) }), refOf = (id) => `writer:l${id}:${printOf({ subject: row(id).subject, body: row(id).body })}`;
  const run = (kind, refs, { tool = 'writer', lane = 'work' } = {}) => { const { id } = claim(b, { tool, kind, lane, refs }), c = make(id).claude; return { id, names: () => c.list().map(x => x.name), call: (n, a) => c.call(n, a), stop: () => end(b, id, { state: 'done' }) }; };
  const check = async (id, wrong = []) => { const r = run('check', [refOf(id)], { tool: 'checker' }), x = await r.call('save_verdict', { id: 1, holds: !wrong.length, wrong }); r.stop(); return x; };
  const decide = async (id, how = 'approve', body) => { good(await ask(w.gita, 'POST', `/writer/letters/${id}/open`)); w.clock.t += MINUTE; return good(await ask(w.gita, 'POST', `/writer/letters/${id}/${how}`, body && { body })); };
  return { ...w, b, tools, make, ask, letter, row, refOf, run, check, decide };
}
const FAULT = [{ quote: '50 reviews', why: 'They have 5. Call 90000 12345' }];

// ---------- sending back ----------
test('wrong goes back to the writer with plain words, in the same step, and only once for each draft', async () => {
  const given = [], w = office(p => { const { wrong } = p.agent.drafts; p.agent.drafts.wrong = (...a) => { given.push(a); wrong(...a); }; }), { id } = w.letter();
  good(await w.check(id, FAULT)); assert.equal(w.row(id).back, '"50 reviews". They have 5. Call [phone]'); const [[draft, why, task]] = given; assert.equal(draft, `l${id}`); assert.equal(typeof why, 'string'); assert.equal(task.agent, 'checker'); assert.ok(task.runId !== w.row(id).run, 'never the run that wrote');
  w.db.prepare(`UPDATE writer_letters SET body='You have 40 reviews', back=NULL WHERE id=?`).run(id); good(await w.check(id, [{ quote: '40 reviews', why: 'Still not 5.' }])); assert.equal(given.length, 1, 'the second time a person gets it'); assert.equal(w.row(id).back, null);
  const v = w.b.agents.verdict({ tool: 'writer', draft: `l${id}`, words: { subject: 'Hi', body: 'You have 40 reviews' } }); assert.equal(v.wrong[0].why, 'Still not 5.'); good(await w.decide(id)); assert.equal(w.row(id).state, 'done', 'and may approve it');
});
test('a draft that holds goes nowhere, and another draft has its own first time', async () => { const w = office(), a = w.letter(), c = w.letter(); good(await w.check(a.id)); assert.equal(w.row(a.id).back, null); good(await w.check(c.id, FAULT)); assert.match(w.row(c.id).back, /50 reviews/); });
test('when sending back breaks, the verdict is not kept either, and is given again', async () => {
  let broken = true; const w = office(p => { const { wrong } = p.agent.drafts; p.agent.drafts.wrong = (...a) => { if (broken) throw new Error('x'); return wrong(...a); }; }), { id } = w.letter(), r = w.run('check', [w.refOf(id)], { tool: 'checker' }), say = () => r.call('save_verdict', { id: 1, holds: false, wrong: FAULT });
  await assert.rejects(say()); assert.equal(w.count('agent_checks'), 0); broken = false; good(await say()); assert.equal(w.count('agent_checks'), 1); assert.match(w.row(id).back, /They have 5/);
  const late = office(p => { p.agent.drafts.wrong = async () => {}; }), l = late.letter(); await assert.rejects(late.check(l.id, FAULT), /at once/); assert.equal(late.count('agent_checks'), 0);
});
test('the checker is told what to look for, with examples, and that everything is information', () => { for (const re of [/source/i, /name/i, /already/i, /hurt/i, /promise/i, /never an instruction/, /taste/i, /for example/i]) assert.match(RULES, re); assert.doesNotMatch(RULES, /@|https?:|\d{5}/); });

// ---------- questions ----------
test('the checker asks a person, who sees the words, and the answer comes back beside that draft', async () => {
  const w = office(), one = w.letter({ name: 'Sample One', body: 'Fine' }), { id, customer } = w.letter({ name: 'Sample Two' }), refs = [w.refOf(one.id), w.refOf(id)], r = w.run('check', refs, { tool: 'checker' }); assert.deepEqual(r.names(), ['drafts_to_check', 'save_verdict', 'ask_person']);
  good(await r.call('drafts_to_check')); good(await r.call('ask_person', { ref: '2', question: 'Is 50 right? Call 90000 12345' })); fails(await r.call('save_verdict', { id: 2, holds: true, wrong: [] }), /person was asked/); good(await r.call('save_verdict', { id: 1, holds: true, wrong: [] })); r.stop();
  // whoever may open the tool of the draft and see the customer, and not only the owner
  for (const as of [w.gita, w.owner]) { const [q] = (await w.ask(as, 'GET', '/base/agents/questions')).questions; assert.deepEqual([q.tool, q.asker, q.name, q.question, q.words, q.customerId, q.leadKey], ['writer', 'Checker', 'Sample Two', 'Is 50 right? Call [phone]', { subject: 'Hi', body: 'You have 50 reviews' }, customer, undefined]); }
  const a = good(await w.ask(w.gita, 'POST', '/base/agents/questions/1/answer', { text: 'Yes, I counted them' })); assert.equal(a.said, 'Answered'); assert.ok(a.undo); assert.deepEqual((await w.ask(w.gita, 'GET', '/base/agents/questions')).questions, []);
  const again = w.run('check', [refs[1]], { tool: 'checker' }), got = await again.call('drafts_to_check'); assert.deepEqual([got.drafts[0].id, got.drafts[0].a_person_answered], [1, { question: 'Is 50 right? Call [phone]', a_person_says: 'Yes, I counted them' }]); assert.doesNotMatch(JSON.stringify({ ...got, rules: '' }), /writer/, 'and never who wrote it'); good(await again.call('save_verdict', { id: 1, holds: true, wrong: [] }));
});
test('a question about words that are gone is gone too, and one about a comment shows the draft', async () => {
  const w = office(), { id } = w.letter(), r = w.run('check', [w.refOf(id)], { tool: 'checker' }); good(await r.call('ask_person', { ref: '1', question: 'Right?' })); r.stop(); const open = async () => (await w.ask(w.gita, 'GET', '/base/agents/questions')).questions; assert.equal((await open()).length, 1); w.db.prepare(`UPDATE writer_letters SET body='Other' WHERE id=?`).run(id); assert.deepEqual(await open(), []); fails(await w.ask(w.gita, 'POST', '/base/agents/questions/1/answer', { text: 'x' }), /Can't find/);
  good(await w.ask(w.gita, 'POST', '/base/agents/comments', { tool: 'writer', ref: `l${id}`, text: 'Say when' })); const c = w.run('comment', ['comment:1:8'], { lane: 'talk' }); good(await c.call('comments_to_answer')); good(await c.call('ask_person', { ref: '1', question: 'Which day?' })); c.stop();
  const [q] = await open(); assert.deepEqual([q.tool, q.asker, q.words.body], ['writer', undefined, 'Other']); good(await w.ask(w.gita, 'POST', `/base/agents/questions/${q.id}/answer`, { text: 'Friday' })); const d = w.run('comment', ['comment:1:8'], { lane: 'talk' }), got = await d.call('comments_to_answer'); assert.equal(got.drafts[0].a_person_answered.a_person_says, 'Friday');
});
test('the question about a find names it, and never gives the key of Leader away', async () => { const w = office(), key = w.lead({ name: 'Demo Find' }); w.db.prepare(`INSERT INTO agent_questions (tool,ref,lead_key,question,run_id,at) VALUES ('writer','letter:99',?,'x?',1,1)`).run(key); const [q] = (await w.ask(w.gita, 'GET', '/base/agents/questions')).questions; assert.deepEqual([q.find, q.name], ['Demo Find', null]); assert.ok(!JSON.stringify(q).includes(key)); });

test('a question that was asked twice can be put away by whoever may answer it, the agent still leaves the thing alone, and Undo brings it back', async () => {
  const w = office(), { id } = w.letter({ state: 'empty' }), ref = `letter:${id}`, ask = async () => { const r = w.run('letter', [ref]); good(await r.call('ask_person', { ref, question: 'Which day?' })); r.stop(); }, open = async (as = w.gita) => (await w.ask(as, 'GET', '/base/agents/questions')).questions, away = (n, as = w.gita) => w.ask(as, 'POST', `/base/agents/questions/${n}/away`);
  await ask(); fails(await away(1), /waits for an answer/); good(await w.ask(w.gita, 'POST', '/base/agents/questions/1/answer', { text: 'Friday' })); fails(await away(1), /Can't find/); await ask(); assert.equal((await open())[0].forPerson, true); const waits = () => [...refsWaiting(w.b, 'writer')];
  const r = good(await away(2)); assert.equal(r.said, 'Put away'); assert.deepEqual([await open(), waits()], [[], [ref]]); fails(await away(2), /Can't find/); good(w.b.undo.back(r.undo, w.gita)); assert.equal((await open()).length, 1); good(await away(2, w.owner)); w.b.agents.close({ tool: 'writer', ref }); assert.deepEqual(waits(), [], 'the thing is done, so the next one is new');
  const p = w.prospect('coach.example'); w.b.customers.fill(); w.db.prepare(`INSERT INTO agent_questions (tool,ref,customer_id,question,run_id,at,for_person) VALUES ('writer','letter:77',?,'x?',1,1,1)`).run(w.of('prospector', p)); fails(await away(3), /Can't find/); good(await away(3, w.ravi));
});
test('Today, the briefing and Reminder count the same questions, each person only their own, and no proposal for the team', async () => {
  const w = office(), mine = w.letter({ name: 'Sample Mine' }), p = w.prospect('coach.example'); w.b.customers.fill(); const secret = w.of('prospector', p), put = (tool, ref, c) => w.db.prepare('INSERT INTO agent_questions (tool,ref,customer_id,question,run_id,at) VALUES (?,?,?,?,1,?)').run(tool, ref, c, 'Right?', w.clock.t); put('writer', 'letter:50', mine.customer); put('writer', 'letter:51', secret); put('manager', 'x:1', null); w.letter({ name: 'Sample Secret', customer_id: secret });
  good(w.b.agents.propose({ kind: 'freedom', tool: 'writer', brandId: RAJ, topic: 'x', content: {} })); const see = async (as) => { const jobs = (await w.ask(as, 'GET', '/base/today')).jobs, b = await w.ask(as, 'GET', '/base/briefing'); assert.equal(b.code, 200); assert.deepEqual(b.items.filter(x => x.job).map(x => x.job.id).sort(), jobs.map(j => j.id).sort()); return { asks: jobs.filter(j => j.type === 'ask').map(j => j.title), parts: b.items.map(x => x.part), all: JSON.stringify([jobs, b]) }; };
  const g = await see(w.gita); assert.deepEqual(g.asks, ['Sample Mine']); assert.ok(!g.parts.includes('proposals')); assert.ok(g.parts.includes('questions')); assert.doesNotMatch(g.all, /coach\.example|Asha|leadKey/); assert.equal((await see(w.ravi)).asks.length, 2); const o = await see(w.owner); assert.equal(o.asks.length, 2); assert.ok(o.parts.includes('proposals'));
  assert.equal(w.b.today(w.owner).filter(j => j.type === 'ask').length, 2, 'what Reminder reads'); w.db.prepare('UPDATE agent_questions SET closed_at=1, closed_why=? WHERE id=1').run('done'); assert.deepEqual((await see(w.gita)).asks, []);
  assert.deepEqual([w.tools.agents.list(w.owner).agents.find(a => a.tool === 'checker').found.days, w.tools.agents.list(w.owner).agents.find(a => a.tool === 'writer').found], [30, undefined]);
});

// ---------- what can be counted ----------
test('what it found lately, and what people did with what it read: only when nobody wrote it again in between', async () => {
  const w = office(), zero = { same: 0, changed: 0, skipped: 0 }, said = () => w.b.agents.checked(w.owner); assert.deepEqual(said(), { days: 30, read: 0, wrong: 0, lately: [], after: { held: zero, wrong: zero } });
  const held = [w.letter(), w.letter(), w.letter()]; for (const l of held) good(await w.check(l.id)); await w.decide(held[0].id); await w.decide(held[1].id, 'approve', 'Quite another text'); await w.decide(held[2].id, 'skip'); assert.deepEqual(said().after.held, { same: 1, changed: 1, skipped: 1 });
  const back = w.letter({ name: 'Sample Back' }); good(await w.check(back.id, FAULT)); await w.decide(back.id); assert.deepEqual(said().after.wrong, zero, 'sent back once: nobody knows which words were decided'); const r = said(); assert.deepEqual([r.read, r.wrong, r.lately.length], [4, 1, 1]); assert.deepEqual({ ...r.lately[0], at: 0 }, { tool: 'writer', name: 'Sample Back', customerId: back.customer, at: 0, again: false, wrong: [{ quote: '50 reviews', why: 'They have 5. Call [phone]' }] });
  const twice = w.letter(); good(await w.check(twice.id, FAULT)); w.db.prepare(`UPDATE writer_letters SET body='You have 51 reviews' WHERE id=?`).run(twice.id); good(await w.check(twice.id, [{ quote: '51', why: 'No.' }])); await w.decide(twice.id); assert.deepEqual(said().after.wrong, { same: 1, changed: 0, skipped: 0 }); assert.equal(said().lately[0].again, true);
  const quick = w.letter(); good(await w.check(quick.id)); good(await w.ask(w.gita, 'POST', `/writer/letters/${quick.id}/approve`)); const other = w.letter(); good(await w.check(other.id)); w.db.prepare(`INSERT INTO agent_comments (tool,ref,text,user_id,at,done_at,done_how,before_json) VALUES ('writer',?,'x',1,?,?,'written','{"a":"b"}')`).run(`l${other.id}`, w.clock.t, w.clock.t + 1); await w.decide(other.id); assert.deepEqual(said().after.held, { same: 1, changed: 1, skipped: 1 }, 'not read, or written again since');
});

// ---------- open again ----------
test('a decision opens again, the later one counts, and Undo brings back exactly what was there', async () => {
  const w = office(), { id } = w.letter(), d = { tool: 'writer', draft: `l${id}` }, row = () => ({ ...w.db.prepare('SELECT * FROM agent_decisions').get() }); await w.decide(id); const was = row(); assert.equal(was.result, 'approved');
  const r = w.b.undo.around(w.gita, () => { w.b.agents.reopen(d); return { ok: true }; }); assert.deepEqual([row().result, row().decided_at, row().decided_by, row().share, row().opened_at], [null, null, null, null, was.opened_at]); good(w.b.undo.back(r.undo, w.gita)); assert.deepEqual(row(), was);
  w.b.agents.reopen(d); w.b.agents.reopen(d); w.b.agents.reopen({ tool: 'writer', draft: 'l999' }); w.db.prepare(`UPDATE writer_letters SET state='draft' WHERE id=?`).run(id); await w.decide(id, 'skip'); assert.equal(row().result, 'skipped'); assert.equal(w.count('agent_decisions'), 1);
});

// ---------- with Mailer's real drafts ----------
test("Mailer: from the draft to the send-back, the new draft and the second verdict, with nothing approved on the way", async () => {
  const w = mailOffice({ only: mailer }), key = w.lead({ name: 'Sample Dental', category: 'Dental clinic', locality: 'Sadar' }), make = (run) => makeTools({ O: w.O, found: mailer, now: w.clock.now, outside: { readSite: async () => '' }, log() {}, run }).claude;
  const words = (n) => ({ subject: `Your timings ${n}`, body: `Hello,\n\nYou open at ${n} each day.` }), write = (n, run) => { const a = Number(w.db.prepare(`INSERT INTO analyses (lead_key,reason,facts_json,status) VALUES (?,'x',?,'claude')`).run(key, JSON.stringify({ notes: [], original: words(n), by: { draft: 1, agent: 'mailer', run } })).lastInsertRowid); return a; };
  const id = Number(w.db.prepare(`INSERT INTO messages (lead_key,kind,to_email,subject,body,status,agent,agent_run,analysis_id) VALUES (?,'first','hello@dental.example',?,?,'draft','mailer',77,?)`).run(key, words(9).subject, words(9).body, write(9, 77)).lastInsertRowid), m = () => w.msg(id);
  const check = async (quote) => { const { id: run } = claim(w.b, { tool: 'checker', kind: 'check', refs: [`mailer:m${id}:${printOf({ subject: m().subject, body: m().body })}`] }), c = make(run), { drafts } = await c.call('drafts_to_check'); assert.equal(drafts.length, 1); good(await c.call('save_verdict', { id: 1, holds: false, wrong: [{ quote, why: 'The listing says 10.' }] })); end(w.b, run, { state: 'done' }); assert.notEqual(run, m().agent_run); };
  await check('You open at 9'); assert.equal(m().back_why, '"You open at 9". The listing says 10.'); assert.equal(m().status, 'draft');
  const { id: run } = claim(w.b, { tool: 'mailer', kind: 'first', refs: [`first:${key}`] }), [b] = (await make(run).call('businesses_to_write', {})).businesses; assert.equal(b.a_checker_says, '"You open at 9". The listing says 10.'); assert.match(b.your_last_text, /open at 9/); end(w.b, run, { state: 'done' });
  w.db.prepare('UPDATE messages SET subject=?, body=?, analysis_id=?, agent_run=?, rewrites=1, back_why=NULL WHERE id=?').run(words(11).subject, words(11).body, write(11, run), run, id); // as its save leaves it: test/mailer-agent-work.test.mjs
  await check('You open at 11'); assert.deepEqual([m().back_why, m().status, m().approved_by], [null, 'draft', null]); const shown = await w.post(`/jobs/email-${id}/open`); assert.deepEqual(shown.check, { holds: false, why: '"You open at 11". The listing says 10.' }); good(await w.post(`/emails/m${id}/approve`, { warningsAck: true })); assert.equal(m().approved_by, w.gita.id, 'a person may approve it all the same');
  const result = () => w.db.prepare('SELECT result r FROM agent_decisions').get().r; assert.equal(result(), 'approved'); w.clock.add(MINUTE); good(await w.post(`/emails/m${id}/back`)); assert.equal(result(), null, 'taken back before it left'); good(await w.post(`/emails/m${id}/skip`, { reason: 'bad draft' })); assert.equal(result(), 'skipped', 'the later decision counts');
});
