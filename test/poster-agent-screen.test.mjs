// What a person sees of Poster's agent: who wrote a post and who checked it, asking for changes, pictures, and its part of the settings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { claim, end } from '../base/agents/runs.mjs';
import { openDb } from '../base/changes.mjs';
import { makeTools } from '../base/tools.mjs';
import * as ask from '../base/ui/ask.mjs';
import * as parts from '../base/ui/parts.mjs';
import { initOutreach } from '../outreach/db.mjs';
import { columnsFor } from '../tools/poster/pictures.mjs';
import { buttons, calendarHtml, card, checkOf, jobPosts, S } from '../tools/poster/screen.mjs';
import { exe, openPage } from './helpers/page.mjs';
import { found, good, PAGE } from './helpers/poster.mjs';
import { startApp } from './helpers/server.mjs';

const P = { ...parts, ...ask }, post = (d = {}) => ({ id: 1, voice: 'founder', kind: 'joke', text: 'Sample post', length: 11, version: 'a', status: 'draft', state: 'needs', confirm: [], warnings: [], check: null, at: null, when: null, agent: 'poster', asked: { comments: [], why: null }, ...d });
const env = { parts: P, owner: true, name: 'Socket', x: { accounts: {} }, rate: 93, now: 0 }, names = (p, d = {}) => buttons(p, { owner: true, x: env.x, ...d }).map(b => b[0]), said = (state, d = {}) => ({ comments: [{ id: 3, text: 'Drier', state, before: null, putBack: false, ...d }], why: null }), drawn = { description: 'A page', made: 'p1', words: ['Hi'] };

test('a post says who wrote it and whether these words were checked', () => {
  assert.match(card(post(), env), /Written by Poster[\s\S]*Not checked yet/); assert.match(card(post({ check: { wrong: null, facts: [] } }), env), /chip ok[\s\S]*Checked/); const bad = card(post({ check: { wrong: '<b>no</b>', facts: [] } }), env); assert.match(bad, /Wrong: &lt;b&gt;no/); assert.doesNotMatch(bad, /Claude found a problem/, 'not said twice');
  for (const d of [{ agent: null }, { edited: true }]) assert.doesNotMatch(card(post(d), env), /Written by/); assert.deepEqual(checkOf(post({ check: { wrong: null, facts: [{ holds: false, note: 'Old' }] } })), { holds: false, why: 'Old' });
});
test('while it is written again there is only Stop. Afterwards the earlier text can come back', () => {
  const now = card(post({ asked: said('working') }), env); assert.match(now, /Being written again/); assert.doesNotMatch(now, /data-a="(approve|edit|skip)"/); assert.match(card(post({ asked: { ...said('waits'), why: "Poster's agent is off." } }), env), /agent is off[\s\S]*Take back/);
  const again = card(post({ asked: said('written', { before: { text: 'Old <i>', picture: 'Picture: Tea' } }) }), env); assert.match(again, /Written again[\s\S]*Old &lt;i&gt;[\s\S]*Picture: Tea[\s\S]*Put it back/); assert.doesNotMatch(card(post({ status: 'approved', state: 'going' }), env), /Ask for changes/);
});
test('a picture is shown before the yes, and a post with one is put on X by a person', () => {
  S.pics = {}; const p = post({ drawn }); assert.match(card(p, env), /Making the picture/); assert.match(card(p, env), /data-a="approve"[^>]*disabled[^>]*>Approve once the picture is there/); S.pics[1] = { made: 'p1', src: 'data:image/png;base64,AA', name: 'x' }; const html = card(p, env); assert.match(html, /<img src="data:image\/png;base64,AA" alt="A page"/); assert.doesNotMatch(html, /data-a="approve"[^>]*disabled/);
  S.pics[1].made = 'old'; assert.match(card(p, env), /disabled[^>]*>Approve once the picture/); S.pics[1] = { error: '<b>' }; assert.match(card(p, env), /&lt;b&gt;[\s\S]*Try again/); S.pics = {};
  const out = post({ status: 'approved', state: 'byhand', drawn }); assert.match(card(out, env), /can&#39;t send a picture to X yet/); assert.deepEqual(names(out).slice(0, 4), ['savepic', 'copy', 'openx', 'posted']); assert.deepEqual([['poster-byhand', 1], ['poster-posts', 0], ['poster-problems', 0]].map(([j]) => jobPosts([out], j).length), [1, 0, 0]);
});
test('somebody types while another text comes in: theirs goes over it only when they say so', () => {
  S.open = { 1: { mode: 'edit', text: 'Mine', firstReply: '', seen: 'a' } }; assert.match(card(post(), env), />Save</); const html = card(post({ version: 'b', text: 'The new one' }), env); assert.match(html, /The new one[\s\S]*Mine/); assert.match(html, /Use the new version[\s\S]*Keep my words/); assert.doesNotMatch(html, /data-a="save"/); assert.equal(S.open[1].seen, 'a', 'so the server would refuse it too'); S.open = {};
});

test('in the real app: ask for changes, go on typing, put it back, see the picture and say yes, and the settings', { skip: !exe, timeout: 300_000 }, async (t) => {
  const app = await startApp(), owner = await app.owner(); let db, p; t.after(async () => { await p?.stop(); db?.close(); await app.stop(); }); const now = Date.now(), pic = columnsFor(null, PAGE, 'founder');
  app.open(db => { const round = Number(db.prepare(`INSERT INTO poster_rounds (kind,started_at,finished_at,agent) VALUES ('round',?,?,'poster')`).run(now, now).lastInsertRowid), add = db.prepare(`INSERT INTO poster_posts (voice,lane,kind,text,original,status,created_at,at,round_id,agent,shape,owner_only,picture_json,picture_print) VALUES ('founder','planned','joke',?,?,'draft',?,?,?,'poster','a shape','On trial',?,?)`);
    add.run('The first words', 'The first words', now, now + 86400_000, round, null, null); add.run('With a picture', 'With a picture', now, now + 2 * 86400_000, round, pic.picture_json, pic.picture_print); db.prepare(`INSERT INTO agents (tool,on_at,runs_a_day) VALUES ('poster',?,12)`).run(now); });
  db = openDb(app.file); const O = initOutreach(db); p = await openPage(app.base + '/poster/calendar', { cookie: owner, height: 1400 }); const has = (re) => p.until(`${re}.test(document.querySelector('#app').innerText)`);
  await p.until(`document.querySelector('[data-a="open"][data-v="1"]')`); await p.click('[data-a="open"][data-v="1"]'); await p.click('[data-ask="open"]'); await p.type('Drier, please'); await p.click('.askc [type="submit"]'); await has('/Drier, please/');
  const c = db.prepare('SELECT id, length(text) n FROM agent_comments').get(), base = makeTools({ O, found, log() {} }).base, run = claim(base, { tool: 'poster', kind: 'comment', lane: 'talk', refs: [`comment:${c.id}:${c.n}`] }), claude = makeTools({ O, found, log() {}, run: run.id }).claude, [d] = good(await claude.call('comments_to_answer')).drafts; await has('/Being written again/');
  await p.click('[data-a="open"][data-v="2"]'); await p.until(`document.querySelector('[data-pic] img')`); await p.click('[data-ask="open"]'); await p.type('Half a sent'); await p.click('[data-a="open"][data-v="1"]'); await has('/Being written again/');
  good(await claude.call('save_rewrite', { id: 1, fields: { ...d.fields, text: 'Dry words' } })); end(base, run.id, { state: 'done' }); await has('/Dry words[\\s\\S]*Written again/'); await p.click('.askc summary'); await p.click('[data-ask="earlier"]'); await p.until(`document.querySelector('[data-card="1"] .po-words')?.innerText === 'The first words' && !document.querySelector('[data-card="1"] details')`); assert.equal(db.prepare('SELECT text FROM poster_posts WHERE id=1').get().text, 'The first words');
  await p.click('[data-a="open"][data-v="2"]'); await p.until(`document.querySelector('#askc-t')?.value === 'Half a sent'`); await p.click('[data-ask="close"]'); await p.until(`!document.querySelector('[data-card="2"] [data-a="approve"]').disabled`); await p.run(`document.querySelector('[data-card="2"] [data-a="approve"]').focus()`); await p.enter(); await app.until(() => db.prepare('SELECT status s FROM poster_posts WHERE id=2').get().s === 'approved', 'the yes'); assert.ok(db.prepare(`SELECT opened_at o FROM agent_decisions WHERE draft='p2'`).get().o);
  await p.go(app.base + '/settings/poster'); await p.until(`document.querySelector('#ps-how')`); await p.click('#ps-how'); await p.type('I write dry.'); await p.click('[data-form="agent"] [type="submit"]'); await p.until(`/Saved/.test(document.getElementById('live').innerText)`); assert.match(db.prepare(`SELECT value_json v FROM settings WHERE key='poster_agent'`).get().v, /I write dry/);
  await p.until(`document.querySelector('[data-a="trial"]').click(), !!document.querySelector('#ask[open]')`); /* the save draws this part again */ await p.click('#ask [type="submit"]'); await has('/The trial is over/'); await p.until(`!document.querySelector('#ask[open]')`);
  await p.run(`(async () => { const c = document.createElement('canvas'); c.width = 900; c.height = 600; c.getContext('2d').fillRect(0, 0, 900, 600); const b = await new Promise(r => c.toBlob(r, 'image/png')), t = new DataTransfer(); t.items.add(new File([b], 'desk.png', { type: 'image/png' })); document.querySelector('#ps-photo').files = t.files; })()`); await p.run(`document.querySelector('#ps-photo-line').focus()`); await p.type('My desk in the evening'); await p.enter(); await has('/My desk in the evening[\\s\\S]*Not used yet/');
  const empty = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 600 >> 8, 600 & 255, 800 >> 8, 800 & 255, 1, 1, 17, 0, 0xff, 0xd9]), bad = await app.req('/api/poster/photos', { as: owner, method: 'POST', body: { src: `data:image/jpeg;base64,${empty.toString('base64')}`, line: 'A desk at night' } }); assert.match((await bad.json()).error, /nothing to see/, 'drawn by the real browser');
  assert.deepEqual({ ...db.prepare('SELECT width, height FROM poster_photos').get() }, { width: 900, height: 600 }); assert.deepEqual(p.errors, []);
});
