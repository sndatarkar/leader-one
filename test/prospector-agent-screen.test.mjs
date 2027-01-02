// What a person sees of Prospector's agent: who wrote an email, asking for changes, and the choice between two texts. Everyone here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { claim, end } from '../base/agents/runs.mjs';
import { openDb } from '../base/changes.mjs';
import { findTools, makeTools } from '../base/tools.mjs';
import * as ask from '../base/ui/ask.mjs';
import * as parts from '../base/ui/parts.mjs';
import { initOutreach } from '../outreach/db.mjs';
import { askOf, personHtml } from '../tools/prospector/screen.mjs';
import { exe, openPage } from './helpers/page.mjs';
import { startApp } from './helpers/server.mjs';

const P = { ...parts, ...ask }, said = (state, more = {}) => ({ comments: [{ id: 3, text: 'Make it two lines', state, before: null, putBack: false, ...more }], why: null, no: null });
const email = (more = {}) => ({ id: 3, number: 1, subject: 'Sample subject', body: 'Hello Asha', status: 'draft', copied_at: null, sent_at: null, claude: null, going: null, version: 'a', agent: null, asked: { comments: [], why: null, no: null }, ...more });
const person = (e) => ({ id: 7, website: 'sample-coach.example', url: 'https://sample-coach.example/', decision: 'fits', group: 'A', check: { status: 'done', at: 0 }, findings: {}, contact: { email: 'me@sample-coach.example', source_url: 'https://sample-coach.example/', found_at: 0, confirmed_by: 'Sample', first_name: 'Asha' },
  sequence: { state: e.status, sent: 0, max: 3, number: 1, due_at: null, open_id: e.id }, pitch: { key: 'ask', found: 'ask', options: [['ask', 'Ask how they work']] }, emails: [e], replies: [], answers: [], today: 1, cap: 20, mail: { ready: true, live: false } });
const html = (more, st = {}) => personHtml(P, person(email(more)), st, { now: 0, name: 'Socket', templates: [{ id: 1, name: 'Sample template' }] }), claude = { pitch: 'ask', insight: 'Listens first', quotes: ['x'], why: 'y', versions: [{ subject: 's', body: 'b' }] };

test('an email says which agent wrote it. Nothing is said about one that a person wrote', () => {
  assert.match(html({ agent: 'prospector', claude }), /Written by Prospector[\s\S]*What it is based on/); assert.match(html({ claude }), /Written by Claude, and why/); assert.doesNotMatch(html({}), /Written by/);
});
test('each state of a comment, and nobody types, approves or starts again while it is written again', () => {
  assert.match(html({}), /Ask for changes/); const waits = html({ asked: { ...said('waits'), why: "Prospector's agent is off." } }); assert.match(waits, /Make it two lines[\s\S]*agent is off\.[\s\S]*Take back[\s\S]*data-a="approve"/); assert.doesNotMatch(waits, /readonly/);
  const on = html({ agent: 'prospector', claude, asked: said('working') }); assert.match(on, /Being written again[\s\S]*data-ask="stop"/); assert.equal(on.match(/readonly/g).length, 2); assert.doesNotMatch(on, /data-a="(approve|draft|version)"/);
  const again = html({ asked: said('written', { before: { subject: 'Old', body: 'Hello {{first_name}}, old' } }) }); assert.match(again, /Written again[\s\S]*Hello Asha, old[\s\S]*Put it back/); for (const c of [said('written', { putBack: true }), said('taken back'), said('closed'), undefined]) assert.deepEqual(askOf(c), {});
  assert.match(html({ asked: { ...said('closed'), no: 'This email holds a phone number.' } }), /This email holds a phone number\./); assert.doesNotMatch(html({ asked: { ...said('closed'), no: 'x' } }), /Ask for changes/); assert.doesNotMatch(html({ status: 'approved', asked: undefined }), /Ask for changes/);
});
test('words typed into another text are never lost: a person chooses, and can not approve before that', () => {
  const st = { mail: { id: 3, version: 'old', subject: 'Mine', body: 'My own words' } }, h = html({}, st); assert.match(h, /There is a new version[\s\S]*Hello Asha[\s\S]*data-a="newer"[\s\S]*data-a="mine"[\s\S]*My own words/); assert.doesNotMatch(h, /data-a="approve"|Ask for changes/); assert.match(html({}, { mail: { ...st.mail, version: 'a' } }), /My own words[\s\S]*data-a="approve"/);
});
test('what an agent or a person wrote is escaped', () => { const bad = '<img src=x>'; assert.doesNotMatch(html({ agent: bad, asked: { ...said('waits', { text: bad }), why: bad, no: bad }, subject: bad, body: bad }, { mail: { id: 3, version: 'o', subject: bad, body: bad } }) + html({ asked: said('written', { text: bad, before: { body: bad } }) }), /<img/); });

test('in the browser: ask by keyboard, see it written again, and put the earlier text back. Nothing typed is lost', { skip: exe ? false : 'no Chrome or Edge on this PC' }, async t => {
  const words = { subject: 'Your sessions', body: 'Hello Asha,\n\nYour website says the first session is only for listening.' }, app = await startApp(), as = await app.owner(); let db, p;
  t.after(async () => { db?.close(); await p?.stop(); await app.stop(); }); // the file can't go while it is open
  app.open(d => d.exec(`UPDATE users SET prospects=1; INSERT INTO tool_access (user_id,tool,"on") SELECT id,'prospector',1 FROM users WHERE true ON CONFLICT DO UPDATE SET "on"=1; INSERT INTO prospects (id,website,url,imported_at,decision,grp,check_status) VALUES (1,'sample-coach.example','https://sample-coach.example/',1,'fits','A','done');
    INSERT INTO prospect_contacts (prospect_id,email,source_url,found_at,confirmed_by,first_name) VALUES (1,'me@sample-coach.example','https://sample-coach.example/',1,1,'Asha'); INSERT INTO prospect_emails (prospect_id,number,subject,body,status) VALUES (1,1,'${words.subject}','${words.body}','draft')`));
  db = openDb(app.file); const O = initOutreach(db), found = await findTools(), make = run => makeTools({ O, found: found.map(f => ({ ...f })), log() {}, run }), base = make(null).base; base.customers.fill();
  p = await openPage(app.base + '/prospector/emails/1', { cookie: as }); const box = `(document.querySelector('.askc')?.innerText ?? '')`, value = `(document.querySelector('#pr-body')?.value ?? '')`, stored = () => db.prepare('SELECT body FROM prospect_emails').get().body;
  const asks = async text => { await p.until(`/Ask for changes/.test(${box})`); await p.run(`document.querySelector('[data-ask="open"]').focus()`); await p.enter(); await p.type(text); await p.key('Tab'); await p.enter(); await p.until(`/Take back/.test(${box})`); };
  const run = async () => { const c = db.prepare('SELECT id, length(text) n FROM agent_comments WHERE done_at IS NULL').get(), r = claim(base, { tool: 'prospector', kind: 'comment', lane: 'talk', refs: [`comment:${c.id}:${c.n}`] }), cl = make(r.id).claude, l = await cl.call('comments_to_answer', {}); return { save: async body => assert.deepEqual(await cl.call('save_rewrite', { id: 1, fields: { ...l.drafts[0].fields, body } }), { ok: true }), stop: () => end(base, r.id, { state: 'done' }) }; };
  const type = async () => { await p.run(`(() => { const e = document.querySelector('#pr-body'); e.focus(); e.setSelectionRange(e.value.length, e.value.length); })()`); await p.type(' My own words.'); };

  await asks('Say why it helps'); await p.until(`/Say why it helps[\\s\\S]*agent is off/.test(${box})`); let r = await run(); await p.until(`/Being written again/.test(${box}) && !document.querySelector('[data-a="approve"]') && document.querySelector('#pr-body').readOnly`);
  await r.save('Hello {{first_name}},\n\nPeople like to know that first.'); r.stop(); await p.until(`/Written again/.test(${box}) && /^Hello Asha,[\\s\\S]*know that first/.test(${value}) && !!document.querySelector('[data-a="approve"]')`); assert.match(await p.run(`document.querySelector('.pane').innerText`), /Written by Prospector/);
  await p.run(`document.querySelector('.askc details').open = true; document.querySelector('[data-ask="earlier"]').focus()`); await p.enter(); await p.until(`${value} === ${JSON.stringify(words.body)} && /Ask for changes/.test(${box})`); assert.equal(stored(), words.body);

  await asks('Shorter'); r = await run(); await type(); await r.save('Hello {{first_name}},\n\nOnly listening first.'); r.stop(); await p.until(`document.querySelector('#pr-choose') && /My own words/.test(${value}) && !document.querySelector('[data-a="approve"]')`, 'the choice'); assert.equal(stored(), 'Hello Asha,\n\nOnly listening first.', 'nothing went over the new text');
  await p.run(`document.querySelector('[data-a="newer"]').focus()`); await p.enter(); await p.until(`!document.querySelector('#pr-choose') && !/My own words/.test(${value}) && !!document.querySelector('[data-a="approve"]')`);
  await asks('Kinder'); r = await run(); await type(); await r.save('Hello {{first_name}},\n\nI liked that you listen first.'); r.stop(); await p.until(`!!document.querySelector('#pr-choose')`); await p.run(`document.querySelector('[data-a="mine"]').focus()`); await p.enter(); await p.until(`!document.querySelector('#pr-choose') && /My own words/.test(${value})`); await app.until(() => /My own words/.test(stored()), 'their words');
  await asks('Once more'); r = await run(); await type(); r.stop(); await app.until(() => stored().split('My own words').length === 3, 'their words after a run that gave up'); // the run wrote nothing
  await p.run(`document.querySelector('[data-a="approve"]').focus()`); await p.enter(); await app.until(() => db.prepare('SELECT status FROM prospect_emails').get().status === 'approved', 'the approval'); assert.equal(db.prepare('SELECT COUNT(*) n FROM agent_comments WHERE done_at IS NULL').get().n, 0); assert.deepEqual(p.errors, []);
});

test('the old page in the browser: its saves wait for each other, and a text that was changed meanwhile is offered', { skip: exe ? false : 'no Chrome or Edge on this PC' }, async t => {
  const app = await startApp(), as = await app.owner(); let p; t.after(async () => { await p?.stop(); await app.stop(); });
  app.open(d => d.exec(`UPDATE users SET prospects=1; INSERT INTO tool_access (user_id,tool,"on") SELECT id,'prospector',1 FROM users WHERE true ON CONFLICT DO UPDATE SET "on"=1; INSERT INTO prospects (id,website,url,imported_at,decision,grp,check_status) VALUES (1,'sample-coach.example','https://sample-coach.example/',1,'fits','A','done');
    INSERT INTO prospect_contacts (prospect_id,email,source_url,found_at,confirmed_by,first_name) VALUES (1,'me@sample-coach.example','https://sample-coach.example/',1,1,'Asha'); INSERT INTO prospect_emails (prospect_id,number,subject,body,status) VALUES (1,1,'Your sessions','Hello Asha,','draft')`));
  const row = () => app.open(d => ({ ...d.prepare('SELECT status, body FROM prospect_emails').get() })), meanwhile = text => app.open(d => d.prepare('UPDATE prospect_emails SET body=?').run(text)), end = `(() => { const e = document.querySelector('#ppBody'); e.focus(); e.setSelectionRange(e.value.length, e.value.length); })()`, value = `(document.querySelector('#ppBody')?.value ?? '')`;
  p = await openPage(app.base + '/old#prospects', { cookie: as, first: `window.asks = []; window.yes = false; window.confirm = t => { window.asks.push(t); return window.yes; }; const real = window.fetch; window.fetch = async (...a) => { const r = await real(...a); if (/\\/save$/.test(String(a[0]))) await new Promise(ok => setTimeout(ok, 1200)); return r; };` }); // every save is slow
  await p.until(`!!document.querySelector('#ppList .em-row')`); await p.click('#ppList .em-row'); await p.until(`${value} === 'Hello Asha,'`);
  await p.run(end); await p.type(' one'); await new Promise(r => setTimeout(r, 900)); await p.type(' two'); await app.until(() => row().body === 'Hello Asha, one two', 'both saves'); assert.deepEqual(await p.run('window.asks'), [], 'its own first save is no conflict');
  await new Promise(r => setTimeout(r, 1500)); meanwhile('Hello Asha, from a colleague'); await p.run(end); await p.type(' three'); await p.until('window.asks.length === 1'); assert.match(await p.run('window.asks[0]'), /changed meanwhile[\s\S]*then lost/); assert.match(await p.run(value), /one two three$/, 'No keeps what they typed'); assert.equal(row().body, 'Hello Asha, from a colleague');
  await p.run('window.yes = true'); await p.click('#ppMail button'); await p.until(`${value} === 'Hello Asha, from a colleague'`); assert.equal(row().status, 'draft', 'nothing was approved unseen'); await p.click('#ppMail button'); await app.until(() => row().status === 'approved', 'the approval'); assert.deepEqual(p.errors, []);
});

test('in the browser, on both pages: the timer saves the email and never a name that is still being typed. Leaving its box saves it', { skip: exe ? false : 'no Chrome or Edge on this PC' }, async t => {
  const app = await startApp(), as = await app.owner(); let p; t.after(async () => { await p?.stop(); await app.stop(); });
  app.open(d => d.exec(`UPDATE users SET prospects=1; INSERT INTO tool_access (user_id,tool,"on") SELECT id,'prospector',1 FROM users WHERE true ON CONFLICT DO UPDATE SET "on"=1; INSERT INTO prospects (id,website,url,imported_at,decision,grp,check_status) VALUES (1,'sample-coach.example','https://sample-coach.example/',1,'fits','A','done');
    INSERT INTO prospect_contacts (prospect_id,email,source_url,found_at,confirmed_by,first_name) VALUES (1,'me@sample-coach.example','https://sample-coach.example/',1,1,'Asha'); INSERT INTO prospect_emails (prospect_id,number,subject,body,status) VALUES (1,1,'Your sessions','Hello Asha,','draft')`));
  const name = () => app.open(d => d.prepare('SELECT first_name n FROM prospect_contacts').get().n), body = () => app.open(d => d.prepare('SELECT body FROM prospect_emails').get().body), wait = ms => new Promise(r => setTimeout(r, ms));
  for (const [url, field, text, first] of [['/prospector/emails/1', '#pr-first_name', '#pr-body'], ['/old#prospects', '#pp-first_name', '#ppBody', '#ppList .em-row']]) {
    app.open(d => d.exec(`UPDATE prospect_contacts SET first_name='Asha', old_names=NULL; UPDATE prospect_emails SET body='Hello Asha,'`)); p = await openPage(app.base + url, { cookie: as }); if (first) { await p.until(`!!document.querySelector('${first}')`); await p.click(first); } await p.until(`!!document.querySelector('${field}') && !!document.querySelector('${text}')`);
    await p.run(`(() => { const e = document.querySelector('${text}'); e.focus(); e.setSelectionRange(e.value.length, e.value.length); })()`); await p.type(' one'); await p.run(`(() => { const e = document.querySelector('${field}'); e.focus(); e.select(); })()`); await p.type('U'); await app.until(() => body() === 'Hello Asha, one', 'the email'); await wait(900); assert.equal(name(), 'Asha', url + ': half a name was saved');
    await p.type('sha'); await p.key('Tab'); await app.until(() => name() === 'Usha', 'the name'); if (!first) await p.until(`/still says "Asha"[\\s\\S]*Change that word/.test(document.querySelector('.pane').innerText)`); assert.deepEqual(p.errors, []); await p.stop(); p = null;
  }
});

test('in the browser: the first click after typing a name counts, also when the button is held for a moment', { skip: exe ? false : 'no Chrome or Edge on this PC' }, async t => {
  const app = await startApp(), as = await app.owner(); let p; t.after(async () => { await p?.stop(); await app.stop(); });
  app.open(d => d.exec(`UPDATE users SET prospects=1; INSERT INTO tool_access (user_id,tool,"on") SELECT id,'prospector',1 FROM users WHERE true ON CONFLICT DO UPDATE SET "on"=1; INSERT INTO prospects (id,website,url,imported_at,decision,grp,check_status) VALUES (1,'sample-coach.example','https://sample-coach.example/',1,'fits','A','done');
    INSERT INTO prospect_contacts (prospect_id,email,source_url,found_at,confirmed_by,first_name) VALUES (1,'me@sample-coach.example','https://sample-coach.example/',1,1,'Asha'); INSERT INTO prospect_emails (prospect_id,number,subject,body,status) VALUES (1,1,'Your sessions','Hello Asha,','draft'); INSERT INTO prospect_templates (name,number,subject,body) VALUES ('Aaa sample',1,'Sample','Hello {{first_name}}, from the template')`));
  const row = () => app.open(d => ({ ...d.prepare('SELECT first_name n, status s, body b FROM prospect_contacts JOIN prospect_emails USING(prospect_id)').get() })), mine = app.open(d => d.prepare(`SELECT id FROM prospect_templates WHERE name='Aaa sample'`).get().id);
  const text = `document.body.innerText`, url = app.base + '/prospector/emails/1';
  // the button is let go 90 ms after the page heard what the new name changes, which is when it would draw
  const held = async () => { await p.until('window.heard > 1', 'the person once more'); await new Promise(r => setTimeout(r, 90)); };
  p = await openPage(url, { cookie: as, first: `window.heard = 0; const real = window.fetch; window.fetch = async (...a) => { const r = await real(...a); if (/people\\/1$/.test(String(a[0]))) window.heard++; return r; };` });
  for (const [what, css, body, done] of [['Approve, refused', '[data-a="approve"]', 'Hello Asha,', () => p.until(`/first name is Usha now\\. Change that word in the email\\.(?! The agent)/.test(${text})`)], ['Approve', '[data-a="approve"]', 'Hello Usha,', () => app.until(() => row().s === 'approved', 'the approval')],
    ['Save', '[data-f="details"] button', 'Hello Asha,', () => p.until(`/Saved/.test(${text})`)], ['the template', '[data-a="draft"]', 'Hello Asha,', () => app.until(() => row().b === 'Hello Usha, from the template', 'the template')]]) {
    app.open(d => d.prepare(`UPDATE prospect_contacts SET first_name='Asha', old_names=NULL`).run() && d.prepare(`UPDATE prospect_emails SET status='draft', body=?`).run(body)); await p.run('window.before = true'); await p.go(url); await p.until(`!window.before && window.heard === 1 && !!document.querySelector('#pr-first_name') && !!document.querySelector('#pr-tpl')`); await p.run(`(() => { const e = document.querySelector('#pr-tpl'); e.value = '${mine}'; e.dispatchEvent(new Event('change', { bubbles: true })); const n = document.querySelector('#pr-first_name'); n.focus(); n.select(); })()`);
    await p.type('Usha'); await p.click(css, held); await done().catch(e => { throw Error(`${what}: ${e.message}`); }); assert.equal(row().n, 'Usha'); if (what === 'Approve, refused') await p.until(`/still says "Asha"[\\s\\S]*The agent doesn't get/.test(document.querySelector('.pane').innerText)`); assert.deepEqual(p.errors, [], what);
  }
});
