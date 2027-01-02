// Reminder with the base and every other tool: what the message holds, that it goes once, and what it never says.
import assert from 'node:assert/strict';
import test from 'node:test';
import { allTools } from '../base/tools.mjs';
import { restored } from '../tools/reminder/db.mjs';
import { mailOffice, MONDAY } from './helpers/mail.mjs';

const { found } = await allTools(), HOUR = 3_600_000, MIN = 60_000, GB = 1024 ** 3;
function office(d = {}) {
  const at = { docker: true, free: 50 * GB }, w = mailOffice({ only: found.filter(f => !f.why), outside: { google: { ready: async () => { at.looks = (at.looks ?? 0) + 1; return at.docker; } }, freeSpace: () => at.free, browser: {}, ...d } });
  w.O.setSetting('backupFirst', { ok: true, at: MONDAY });
  const ask = async (method, p, body = {}, as = w.owner) => { const r = await w.tools.answer(as, method, new URL('http://localhost/api/reminder' + p), async () => JSON.stringify(body)); return { code: r.code, ...r.data }; };
  // the app does this every minute: the mail, then the jobs
  const tick = async (tools = w.tools) => { await tools.base.email.run(); await tools.runJobs(); await tools.base.email.run(); }, to = async (hour, tools) => { w.clock.t = MONDAY - 10.5 * HOUR + hour * HOUR; await tick(tools); };
  const mine = () => w.box.out.filter(m => m.to === 'owner@media.example'), faults = () => w.db.prepare('SELECT id, told_on, fixed_told_on FROM reminder_faults').all().map(r => ({ ...r })), health = async () => Object.fromEntries((await w.b.health()).map(h => [h.id, h]));
  return { ...w, at, ask, tick, to, mine, faults, health };
}

test('the evening message says what waits, goes once, and only to the owner', async () => {
  const w = office(); w.step(w.person({ name: 'Demo Gym' }), { type: 'email', dueAt: MONDAY - 30 * HOUR }); await w.to(18.4); assert.equal(w.mine().length, 0); await w.to(18.5); assert.equal(w.mine().length, 1);
  const m = w.mine()[0]; assert.match(m.subject, /^Socket needs you: \d+ things?$/); assert.match(m.text, /^Late: 1 email \(Demo Gym\)\./m); assert.match(m.text, /Working: Email of /); await w.to(18.6); await w.to(20); assert.equal(w.mine().length, 1); await w.to(24 + 18.5); assert.equal(w.mine().length, 2); assert.equal(w.box.out.length, 2);
});
test('agents that stopped are named once, with what to do', async () => {
  const w = office(); assert.equal(w.tools.agents.turn('caller', { on: true, paidOff: true }, w.owner).ok, true); w.db.exec("UPDATE agents SET paused_at=1, paused_why='signed-out'"); await w.to(18.5); const { text } = w.mine()[0]; assert.equal(text.match(/Agents/g).length, 2, text); assert.match(text, /^Not working: Agents\. Open a terminal, type claude, then \/login\. Then press Look again in Settings, Agents\.$/m);
});
test('starting the app three times at 18:30 sends one message', async () => {
  const w = office(); w.clock.t = MONDAY + 8 * HOUR; await w.b.email.run(); for (let i = 0; i < 3; i++) await w.tick(w.start().tools); assert.equal(w.mine().length, 1); assert.throws(() => w.db.exec(`INSERT INTO reminder_messages (day,kind,state,made_at,until) VALUES ('2026-12-21','evening','nothing',1,1)`), /UNIQUE/);
});
test('a lost answer from the mailbox is not tried again', async () => { const w = office(); w.box.errors = []; w.clock.t = MONDAY + 8 * HOUR; await w.b.email.run(); w.box.errors.push({ message: 'the line dropped' }); await w.tick(); await w.to(18.7); await w.to(19); assert.equal(w.mine().length, 0); assert.equal(w.db.prepare(`SELECT COUNT(*) n FROM emails_out WHERE tool='reminder'`).get().n, 1); });
test('the PC was off: it goes until 23:00, and one that could not leave is not sent the next day', async () => {
  const w = office(); await w.to(22.9); assert.equal(w.mine().length, 1); const x = office(); await x.to(23); assert.equal(x.mine().length, 0);
  const y = office(); y.clock.t = MONDAY + 8 * HOUR; await y.b.email.run(); y.box.errors.push({ kind: 'temporary', message: 'busy' }, { kind: 'temporary', message: 'busy' }, { kind: 'temporary', message: 'busy' }); await y.tick(); await y.tools.runJobs(); y.clock.t = MONDAY + 22 * HOUR; await y.tools.runJobs(); await y.b.email.run(); assert.equal(y.mine().length, 0);
  assert.equal(y.db.prepare(`SELECT state FROM emails_out WHERE tool='reminder'`).get().state, 'back');
});
test('closing Docker is told once a day, and once more when it works again', async () => {
  const w = office(); w.at.docker = false; await w.to(18.5); assert.match(w.mine()[0].text, /Not working: Google Maps search\. Open Docker\./); assert.deepEqual(w.faults(), [{ id: 'docker', told_on: '2026-12-21', fixed_told_on: null }]);
  w.at.docker = true; w.O.setSetting('backupFirst', { ok: true, at: MONDAY + 24 * HOUR }); await w.to(24 + 18.5); assert.match(w.mine()[1].text, /Working again: Google Maps search/); await w.to(48 + 18.5); assert.doesNotMatch(w.mine()[2].text, /Google Maps search\.? ?again|Working again/);
});
test('no phone number, address, price, link or customer\'s words, also when a name or a note holds them', async () => {
  const w = office(), late = { type: 'call', tool: 'caller', dueAt: MONDAY - 30 * HOUR }; const go = (name, note) => w.step(w.person({ name }), { ...late, line: 'Said: my number is 90000 12345', note, fill: { why: 'Referral' } });
  go('Sample 90000 12345', 'write to me@secret.example'); go('Sample me@secret.example', 'pay ₹5,000'); w.step(w.person({ name: 'Demo Rs 5000 Shop' }), { type: 'email', dueAt: MONDAY - 30 * HOUR, line: 'It costs ₹5,000', note: 'https://secret.example' });
  await w.to(18.5); const m = w.mine()[0], all = m.subject + m.text; assert.match(all, /2 calls/); assert.match(all, /1 email\b/); assert.doesNotMatch(all, /90000|secret|5,?000|₹|@|http|Said/);
});
test('it goes while sending is paused and in test mode, and a short one goes in the morning only for a time before noon', async () => {
  const w = office(); w.b.email.box('mailer'); w.O.setSetting('sending', { live: false, paused: true, pausedReason: 'Paused by hand.', testAddress: 'owner@media.example' }); const id = w.person({ name: 'Demo Gym' });
  w.step(id, { type: 'call', tool: 'caller', dueAt: MONDAY + 24 * HOUR, when: 'at', line: 'You promised to call', fill: { why: 'Referral' } }); await w.to(9.2); assert.equal(w.mine().length, 0); await w.to(24 + 9); assert.match(w.mine()[0].text, /^Before noon today:\n10:30: call \(Demo Gym\)$/); await w.to(24 + 9.5); assert.equal(w.mine().length, 1); await w.to(24 + 18.5); assert.equal(w.mine().length, 2);
});
test('health: what is broken, what was not looked at, and what works', async () => {
  const w = office(); let h = await w.health(); assert.deepEqual([h['mailbox-mailer'].state, h.backup.state, h.disk.state, h.docker.state, h.browser.state], ['works', 'works', 'works', 'works', 'works']); assert.equal(h['mailbox-prospector'], undefined); assert.equal(h.x, undefined); assert.equal(Object.keys(h).some(k => k.startsWith('tool-')), false);
  w.at.free = GB; w.O.setSetting('backupFirst', { ok: false, at: 1, message: "Couldn't save a backup on this PC (ENOSPC)." }); w.O.setSetting('inbox', { lastOkAt: MONDAY, error: "Couldn't sign in to the mailbox." }); w.O.setSetting('poster_x', { on: true, problem: 'X refused the sign-in.' }); w.db.prepare(`INSERT INTO job_runs (tool,job,last_at,ok,error) VALUES ('caller','nothing any more',1,0,'x'),('poster','x',1,0,'x')`).run();
  h = await w.health(); assert.deepEqual(['disk', 'backup', 'mailbox-mailer', 'x', 'tool-poster'].map(k => h[k].state), Array(5).fill('broken')); assert.equal(h['tool-caller'], undefined); assert.match(h['tool-poster'].why, /: x\.$/);
  w.O.setSetting('inbox', { lastOkAt: MONDAY - 40 * MIN }); assert.equal((await w.health())['mailbox-mailer'].state, 'not checked'); w.O.setSetting('backupFirst', null); assert.equal((await w.health()).backup.state, 'not checked'); w.tools.switchTool(w.owner, 'poster', false); h = await w.health(); assert.equal(h.x, undefined); assert.equal(h['tool-poster'], undefined);
  const bad = office({ freeSpace: () => { throw new Error('no'); } }); assert.equal((await bad.health()).disk.state, 'not checked');
});
test('an approved email that stays behind is told, before it goes back to a person', async () => {
  const PAUSED = { live: true, paused: true, pausedReason: 'Paused by hand.', testAddress: 'owner@media.example' }, late = (w, ms) => { w.clock.add(ms); w.O.setSetting('inbox', { lastOkAt: w.clock.t }); };
  const w = office(), id = w.person(); w.talked(id); w.queue(id); assert.equal((await w.health())['mailbox-mailer'].state, 'works'); late(w, 4 * HOUR); let h = (await w.health())['mailbox-mailer']; assert.match(h.why, /^1 approved email has waited/); assert.match(h.fix, /Mailer/);
  w.O.setSetting('sending', PAUSED); h = (await w.health())['mailbox-mailer']; assert.match(h.why, /^Sending is paused, and 1 approved email waits/); assert.match(h.fix, /Resume/);
  const c = office(); c.queue(c.person()); late(c, 4 * HOUR); assert.equal((await c.health())['mailbox-mailer'].state, 'works', 'one to a new person may wait for its turn');
  const y = office(), sending = async () => (await y.health())['sending-mailer']; y.message(y.lead(), { kind: 'reply', status: 'approved' }); y.db.prepare('UPDATE messages SET approved_at=?').run(y.clock.t); assert.equal(await sending(), undefined); late(y, 4 * HOUR); assert.match((await sending()).why, /^1 approved email has waited/);
  y.O.setSetting('sending', PAUSED); assert.match((await sending()).why, /1 approved email waits/); await y.to(18.5); assert.match(y.mine()[0].text, /Not working: Sending in Mailer/);
  y.db.exec(`UPDATE messages SET status='sent'`); y.O.setSetting('sending', { ...PAUSED, paused: false }); await y.to(24 + 18.5); assert.match(y.mine()[1].text, /Working again: Sending in Mailer/); await y.to(48 + 18.5); assert.doesNotMatch(y.mine()[2].text, /Sending in Mailer/);
});
test('the screen shows the message as it will be sent, and one can be sent now', async () => {
  const w = office(); w.tools.switchTool(w.owner, 'listener', false); let s = await w.ask('GET', '/message'); assert.equal(s.text, 'Nothing waits for you.'); assert.equal(s.next, MONDAY + 8 * HOUR); assert.equal(s.address, 'owner@media.example'); const looks = w.at.looks; await w.ask('GET', '/message'); assert.equal(w.at.looks, looks); // not a new look every minute
  assert.match((await w.ask('POST', '/send-now')).said, /minute/); assert.match((await w.ask('POST', '/send-now')).error, /Wait/); await w.b.email.run(); assert.equal(w.mine()[0].text, s.text); s = await w.ask('GET', '/message'); assert.deepEqual([s.sent.length, s.sent[0].state, s.sent[0].kind], [1, 'sent', 'now']); await w.to(18.5); assert.equal(w.mine().length, 2);
});
test('settings: times, days, what to watch and the address. Only the owner opens any of it', async () => {
  const w = office(), ok = { on: true, evening: '19:00', morning: '', days: [1, 2], quiet: ['docker'], address: 'me@home.example' }; for (const [k, v] of Object.entries({ evening: '23:00', morning: '4:00', days: [], address: 'not an address' })) { const r = await w.ask('POST', '/settings', { ...ok, [k]: v }); assert.equal(r.box, k); assert.equal(w.b.owner.email(), 'owner@media.example'); }
  assert.equal((await w.ask('POST', '/settings', ok)).said, 'Saved'); const s = await w.ask('GET', '/settings'); assert.equal(s.address, 'me@home.example'); assert.ok(s.checks.some(c => c.id === 'docker')); w.at.docker = false; await w.to(18.6); assert.equal(w.box.out.length, 0); await w.to(19); assert.equal(w.box.out[0].to, 'me@home.example'); assert.doesNotMatch(w.box.out[0].text, /Google/);
  for (const [method, p] of [['GET', '/message'], ['POST', '/send-now'], ['GET', '/settings'], ['POST', '/settings']]) assert.equal((await w.ask(method, p, {}, w.gita)).code, 403);
  w.tools.switchTool(w.owner, 'reminder', false); w.clock.t += 24 * HOUR; await w.tick(); assert.equal(w.box.out.length, 1);
});
test('without a mailbox nothing is written down, and it says so', async () => { const w = office(); w.box.ready = false; await w.to(18.5); assert.equal(w.db.prepare('SELECT COUNT(*) n FROM reminder_messages').get().n, 0); assert.match((await w.ask('POST', '/send-now')).error, /mailbox/); assert.equal((await w.ask('GET', '/message')).ready, false); });
test('calls that Today folded away still wait, and so do long lists. Old tests don\'t', async () => {
  const w = office(); for (let i = 0; i < 3; i++) w.step(w.person(), { type: 'call', tool: 'caller', dueAt: MONDAY - 30 * HOUR, line: 'Promised', fill: { why: 'Referral' } }); assert.ok((w.clock.t = MONDAY + 9 * HOUR) && w.tools.today(w.owner).filter(j => j.tool === 'caller').every(j => j.group === 'folded')); await w.to(19.5); assert.match(w.mine()[0].text, /^Still open today: 3 calls/);
  const x = office(); for (let i = 0; i < 20; i++) x.draft(); await x.to(18.5); assert.match(x.mine()[0].text, /Waiting for your approval: 20 emails\./);
  const y = office(), key = y.lead(); y.message(key, { status: 'failed', test: 1 }); y.db.prepare('UPDATE messages SET approved_at=?').run(MONDAY); assert.equal(y.jobs()[0].idle, true); await y.to(18.5); assert.doesNotMatch(y.mine()[0].text, /\d+ emails?\b/);
});
test('the evening job ends well, and what it told is written down with it', async () => {
  const w = office(); w.at.docker = false; await w.to(18.5); assert.equal(w.db.prepare(`SELECT ok FROM job_runs WHERE tool='reminder' AND job='message'`).get().ok, 1); assert.deepEqual(w.said, []); assert.equal(w.faults().length, 1);
});
test('a tool that works again is told once', async () => {
  const w = office(); w.db.prepare(`INSERT INTO reminder_faults (id,name,told_on) VALUES ('tool-maker','Maker','2026-12-20'),('tool-poster','Poster','2026-12-20')`).run(); w.tools.switchTool(w.owner, 'poster', false);
  await w.to(18.5); assert.match(w.mine()[0].text, /Working again: Maker\./); assert.deepEqual(w.faults().map(f => [f.id, f.fixed_told_on]), [['tool-maker', '2026-12-21'], ['tool-poster', null]]);
});
test('Save keeps the address that is shown, so a new test address never gets the message', async () => {
  const w = office(), s = await w.ask('GET', '/settings'); assert.equal((await w.ask('POST', '/settings', { on: s.on, evening: s.evening, morning: s.morning, days: s.days, quiet: s.quiet, address: s.address })).said, 'Saved'); w.O.setSetting('sending', { live: true, testAddress: 'colleague@media.example' }); await w.to(18.5); assert.deepEqual(w.box.out.map(m => m.to), ['owner@media.example']);
});
test('a wrong password is tried once an hour, not every minute', async () => {
  const w = office(); let tries = 0; w.clock.t = MONDAY + 8 * HOUR; await w.b.email.run(); w.box.before = () => { tries++; throw Object.assign(new Error('no'), { kind: 'auth' }); }; for (let i = 0; i < 125; i++) { await w.tick(); w.clock.add(MIN); } assert.ok(tries >= 2 && tries <= 3, String(tries));
});
test('an old "Send me one now" never leaves hours later', async () => {
  const w = office(); await w.b.email.run(); w.box.errors.push(...Array(20).fill({ kind: 'temporary', message: 'busy' })); await w.ask('POST', '/send-now'); w.clock.add(2 * MIN); await w.b.email.run(); await w.ask('POST', '/send-now'); w.clock.add(2 * HOUR); await w.tools.runJobs();
  assert.deepEqual(w.db.prepare(`SELECT state FROM emails_out WHERE tool='reminder'`).all().map(r => r.state), ['back', 'back']);
});
test('an old copy put back after 18:30 sends no second message that evening', async () => {
  const w = office(), back = () => restored(w.db, { getSetting: w.O.getSetting, now: w.clock.t }); w.clock.t = MONDAY + 7 * HOUR; back(); assert.equal(w.count('reminder_messages', `kind='evening'`), 0); w.clock.t = MONDAY + 9 * HOUR; back(); back(); await w.to(20); assert.equal(w.mine().length, 0); await w.to(24 + 18.5); assert.equal(w.mine().length, 1);
});
test('three emails to approve in Prospector are not one person', async () => {
  const w = office(); for (const s of ['a.example', 'b.example', 'c.example']) w.prospect(s); w.b.customers.fill(); const js = w.tools.today(w.owner).filter(j => j.tool === 'prospector'); await w.to(18.5); if (js.some(j => j.count > 1)) assert.doesNotMatch(w.mine()[0].text, /\d+ emails \(a person/);
});
test('paused by hand, or a tool that can\'t start, is never told as working again', async () => {
  const PAUSED = { live: true, paused: true, pausedReason: 'Paused by hand.', testAddress: 'owner@media.example' }, w = office(), id = w.person(); w.talked(id); w.queue(id); w.message(w.lead(), { kind: 'reply', status: 'approved' }); w.O.setSetting('sending', PAUSED); await w.to(18.5); assert.match(w.mine()[0].text, /Not working: Email of [\s\S]*Not working: Sending in Mailer/);
  w.db.exec(`UPDATE emails_out SET state='back' WHERE tool='quoter'; UPDATE messages SET status='draft'`); await w.to(24 + 18.5); assert.doesNotMatch(w.mine()[1].text, /Working again|Working:.*(Email of|Sending)/); w.O.setSetting('sending', { ...PAUSED, paused: false }); await w.to(48 + 18.5); assert.match(w.mine()[2].text, /Working again: .*Email of .*Sending in Mailer/);
  const x = office(); x.db.exec(`INSERT INTO reminder_faults (id,name,told_on) VALUES ('sending-mailer','Sending in Mailer','2026-12-20'); INSERT INTO job_runs (tool,job,last_at,ok,error) VALUES ('mailer','close steps whose email has left',${MONDAY + 90 * HOUR},0,'x')`); const { text } = await x.ask('GET', '/message'); assert.match(text, /Not working: Mailer\./); assert.doesNotMatch(text, /Working again/);
});
test('an answer to a customer that did not go is told, and so are first emails when none leaves for days', async () => {
  const w = office(); w.message(w.lead(), { kind: 'reply', status: 'cancelled' }); w.db.prepare('UPDATE messages SET approved_at=?').run(MONDAY); assert.equal(w.jobs()[0].idle, false); await w.to(18.5); assert.match(w.mine()[0].text, /Still open today: .*1 email/);
  const x = office(), sending = async () => (await x.health())['sending-mailer']; x.message(x.lead(), { status: 'approved' }); x.db.prepare('UPDATE messages SET approved_at=?').run(MONDAY); x.clock.add(3 * 24 * HOUR); assert.equal(await sending(), undefined); x.clock.add(2 * 24 * HOUR); assert.match((await sending()).why, /too long/); x.message(x.lead(), { sent_at: x.clock.t - HOUR }); assert.equal(await sending(), undefined, 'the others have their turn');
});
test('two that ask for one at the same moment get one', async () => { const w = office(), r = await Promise.all([w.ask('POST', '/send-now'), w.ask('POST', '/send-now')]); assert.equal(r.filter(x => x.error).length, 1); });
test('an owner who may not open Prospector hears nothing of it: not in health, in the message, or on the page', async () => {
  const w = office(), other = { id: 7, role: 'owner', active: 1, name: 'Sample 7' }; w.db.prepare(`INSERT INTO users (id,username,name,pass_hash,role) VALUES (7,'o7','Sample 7','x','owner')`).run(); const ask = (p, as) => w.ask('GET', p, {}, as), all = async (as) => JSON.stringify([await ask('/message?fresh=1', as), await ask('/settings', as), await w.b.health(as)]).replaceAll('mailbox-prospector', ''); // that is the mailbox of the brand, which everybody knows
  const id = w.prospect('coach.example'); w.db.prepare(`INSERT INTO prospect_emails (prospect_id,number,subject,body,status) VALUES (?,1,'Hi','Hello Asha','approved')`).run(id); w.db.prepare(`INSERT INTO prospect_outbox (prospect_id,email_id,state,test,by_user,created_at) VALUES (?,(SELECT id FROM prospect_emails),'queued',0,1,?)`).run(id, MONDAY); w.O.setSetting('prospectSending', { live: true, paused: true, pausedReason: 'x' });
  w.db.prepare(`INSERT INTO agents (tool,on_at,paused_at,paused_why) VALUES ('prospector',1,2,'3 runs failed in a row.'),('caller',1,NULL,NULL)`).run(); const mine = await all(w.owner); assert.match(mine, /Sending in Prospector/); assert.match(mine, /Prospector is paused/); const theirs = await all(other); assert.doesNotMatch(theirs, /rospector|coach\.example/); assert.match(theirs, /"Agents"/, 'the other agents still have their line');
  await w.to(18.5); assert.match(w.mine()[0].text, /Sending in Prospector/); assert.doesNotMatch(await all(other), /rospector/, 'nor in what was sent, nor as working again'); w.db.exec(`UPDATE users SET prospects=0 WHERE id=1`); w.O.setSetting('prospectSending', { live: true }); await w.to(24 + 18.5); assert.doesNotMatch(w.mine()[1].text, /rospector/, 'the owner who gets it is not named any more'); assert.match(w.tools.agents.health(w.owner)?.tools.join() ?? '', /^Caller$/);
});
