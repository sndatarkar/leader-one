// Ask for changes in Quoter, Maker, Reporter and Caller, in a real browser and by keyboard: what a person asks, the new words, the earlier ones, and what somebody typed meanwhile.
// The agent is a stand-in here: the test itself saves what Claude would.
import test from 'node:test';
import assert from 'node:assert/strict';
import { claim, end } from '../base/agents/runs.mjs';
import { openDb } from '../base/changes.mjs';
import { findTools, makeTools } from '../base/tools.mjs';
import { initOutreach } from '../outreach/db.mjs';
import { exe, openPage } from './helpers/page.mjs';
import { startApp } from './helpers/server.mjs';
import { makerWork } from './practice/maker.mjs';
import { quoterWork } from './practice/quoter.mjs';
import { reporterWork } from './practice/reporter.mjs';

const LINES = { say_mr: 'नमस्कार, मी Sample कडून बोलत आहे.', say_hi: 'नमस्ते, हम Sample से बोल रहे हैं।', say_en: 'Hello, this is Sample. Is this a good time?', whatsapp: 'नमस्कार, धन्यवाद.' };
test('in the browser: ask by keyboard, see it written again, put the earlier words back, and lose nothing that was typed', { skip: exe ? false : 'no Chrome or Edge on this PC', timeout: 300_000 }, async t => {
  const app = await startApp(), as = await app.owner(); let db, p;
  t.after(async () => { db?.close(); await p?.stop(); await app.stop(); }); // the file can't go while it is open
  app.open(d => {
    quoterWork(d); makerWork(d); reporterWork(d);
    const at = Date.now(), c = Number(d.prepare(`INSERT INTO customers (name,kind,language,tool,added_at) VALUES ('Sample Caller Gym','Gym','en','base',?)`).run(at).lastInsertRowid); d.prepare(`INSERT INTO customer_contacts (customer_id,kind,value,same,tool,added_at) VALUES (?,'phone','90000 10001','9000010001','base',?)`).run(c, at);
    d.prepare(`INSERT INTO next_actions (tool,type,customer_id,brand_id,fill_json,due_at,"when",user_id,made_at) VALUES ('caller','call',?,1,'{"why":"They asked"}',?,'day',1,?)`).run(c, at, at); d.prepare(`INSERT INTO call_notes (customer_id,brand_id,say_mr,say_hi,say_en,whatsapp,language,written_at,agent,agent_run) VALUES (?,1,?,?,?,?,'mr',?,'caller',1)`).run(c, ...Object.values(LINES), at + 1000);
  });
  db = openDb(app.file); const O = initOutreach(db), found = await findTools(), make = run => makeTools({ O, found: found.map(f => ({ ...f })), log() {}, run }), base = make(null).base;
  const box = `(document.querySelector('.askc')?.innerText ?? '')`, press = async (css) => { await p.run(`document.querySelector(${JSON.stringify(css)}).focus()`); await p.enter(); };
  const askFor = async (text) => { await press('[data-ask="open"]'); await p.type(text); await p.key('Tab'); await p.enter(); await p.until(`/Take back/.test(${box}) && ${box}.includes(${JSON.stringify(text)})`, `the comment "${text}"`); };
  const write = (tool) => { const c = db.prepare('SELECT id, length(text) n FROM agent_comments WHERE tool=? AND done_at IS NULL ORDER BY id DESC').get(tool), r = claim(base, { tool, kind: 'comment', lane: 'talk', refs: [`comment:${c.id}:${c.n}`] }), claude = make(r.id).claude; return { list: () => claude.call('comments_to_answer', {}), save: (fields) => claude.call('save_rewrite', { id: 1, fields }), stop: () => end(base, r.id, { state: 'done' }) }; };
  // The page asks every 3 seconds what became of a comment. Here it asks more often
  const go = async (tool, name) => { const { id } = db.prepare('SELECT n.id FROM next_actions n JOIN customers c ON c.id=n.customer_id WHERE c.name=? AND n.done_at IS NULL AND n.tool=?').get(name, tool); await (p ? p.go(`${app.base}/${tool}/step-${id}`) : openPage(`${app.base}/${tool}/step-${id}`, { cookie: as, first: 'const late = setTimeout; window.setTimeout = (run, ms, ...a) => late(run, ms === 3000 ? 250 : ms, ...a);' }).then(x => { p = x; })); await p.until(`location.pathname.endsWith('step-${id}') && /Ask for changes/.test(${box})`); };
  const value = (css) => `(document.querySelector(${JSON.stringify(css)})?.value ?? '')`, shows = (text) => `document.querySelector('[data-kept]').innerText.includes(${JSON.stringify(text)})`, off = (css) => `document.querySelector(${JSON.stringify(css)})?.disabled === true`;

  // tool, customer, the field that changes, its new words, whether they show, and what can't be pressed meanwhile
  for (const [tool, name, field, words, seen, lock] of [
    ['quoter', 'Demo Pottery Room', 'body', 'Hello,\n\nIs the quote still right for you?', (x) => `${value('#qt-mail-body')} === ${JSON.stringify(x)}`, '[data-a="approvemail"]'],
    ['maker', 'Demo Cake Room', 'heading', 'Cakes for your day', shows, '[data-a="approve"]'],
    ['reporter', 'Example Step Aerobics', 'did', 'New timings and 3 photos are on the website.', shows, '[data-a="use"]'],
    ['caller', 'Sample Caller Gym', 'say_en', 'Hello, Sample here. May we talk?', shows, null],
  ]) {
    await go(tool, name); if (tool === 'caller') await press('[data-a="lang"][data-v="en"]');
    await press('[data-ask="open"]'); await p.type('first'); await press('[data-ask="close"]'); assert.equal(db.prepare('SELECT COUNT(*) n FROM agent_comments WHERE tool=? AND text=?').get(tool, 'first').n, 0, 'Go back sends nothing');
    await askFor('Make it shorter'); const r = write(tool), l = await r.list(), was = l.drafts[0].fields; await p.until(`/Being written again/.test(${box})${lock ? ` && ${off(lock)}` : ''}`, `${tool}: being written`);
    assert.deepEqual(await r.save({ ...was, [field]: words }), { ok: true }, tool); r.stop(); await p.until(`/Written again/.test(${box}) && ${seen(words)}`, `${tool}: the new words`);
    await p.run(`document.querySelector('.askc details').open = true`); await press('[data-ask="earlier"]'); await p.until(`/Ask for changes/.test(${box}) && !/Written again/.test(${box}) && ${seen(was[field])}`, `${tool}: the earlier words`);
  }

  // What somebody types before the page knows of the new words is never lost, and never goes over them by itself
  await go('quoter', 'Demo Pottery Room'); await askFor('Kinder'); await p.run(`(() => { const e = document.querySelector('#qt-mail-body'); e.focus(); e.setSelectionRange(e.value.length, e.value.length); })()`); await p.type(' My own words.'); let r = write('quoter'), l = await r.list(); const kinder = 'Hello,\n\nWould you like to look at the quote again?'; assert.deepEqual(await r.save({ ...l.drafts[0].fields, body: kinder }), { ok: true }); r.stop();
  await p.until(`document.querySelector('#qt-choose') && /My own words/.test(${value('#qt-mail-body')}) && ${off('[data-a="approvemail"]')}`, 'the choice'); const stored = () => db.prepare(`SELECT m.body FROM quote_mails m JOIN quotes q ON q.id=m.quote_id JOIN customers c ON c.id=q.customer_id WHERE c.name='Demo Pottery Room'`).get().body; assert.equal(stored(), kinder); await press('[data-a="mine"]'); await p.until(`!document.querySelector('#qt-choose') && /My own words/.test(${value('#qt-mail-body')})`); for (let i = 0; i < 100 && !/My own words/.test(stored()); i++) await new Promise(ok => setTimeout(ok, 50)); assert.match(stored(), /My own words/);
  await go('maker', 'Sample Print Corner'); await askFor('Warmer'); await press('[data-a="change"]'); await p.run(`(() => { const e = document.querySelector('#mk-heading'); e.focus(); e.select(); })()`); await p.type('My own heading'); r = write('maker'); l = await r.list(); assert.deepEqual(await r.save({ ...l.drafts[0].fields, heading: 'Cards that people keep' }), { ok: true }); r.stop();
  await p.until(`document.querySelector('#mk-choose') && ${value('#mk-heading')} === 'My own heading'`, 'the choice in Maker'); await press('[data-a="newer"]'); await p.until(`!document.querySelector('#mk-choose') && ${value('#mk-heading')} === 'Cards that people keep'`);
  // Two people in the same box of a report
  await go('reporter', 'Example Step Aerobics'); const did = () => db.prepare(`SELECT r.did FROM reports r JOIN customers c ON c.id=r.customer_id WHERE c.name='Example Step Aerobics'`).get().did, type = async (text) => { await p.run(`(() => { const e = document.querySelector('#rp-did'); e.focus(); e.select(); })()`); await p.type(text); }, other = (text) => db.prepare(`UPDATE reports SET did=? WHERE customer_id=(SELECT id FROM customers WHERE name='Example Step Aerobics')`).run(text), choice = `/Somebody changed this report/.test(document.querySelector('#rp-choose').innerText)`;
  await type('My own words'); other('Words of the other one'); await p.key('Tab'); await p.until(`${choice} && ${value('#rp-did')} === 'My own words'`, 'the choice in Reporter'); assert.equal(did(), 'Words of the other one'); await press('[data-a="mine"]'); await p.until(`!${choice}`); for (let i = 0; i < 100 && did() !== 'My own words'; i++) await new Promise(ok => setTimeout(ok, 50)); assert.equal(did(), 'My own words');
  await type('Later words'); other('Again the other one'); await p.key('Tab'); await p.until(choice); await press('[data-a="newer"]'); await p.until(`!${choice} && ${value('#rp-did')} === 'Again the other one'`); assert.deepEqual(p.errors, []);
});
