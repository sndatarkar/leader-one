// Pictures for posts: what may stand on a page, what fits, the yes that belongs to one picture, photos, and that no post leaves without its picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeCommunity, nextPost } from '../tools/poster/community.mjs';
import { setPassed, switchAuto } from '../tools/poster/db.mjs';
import { drawPage, KINDS, LAYOUTS, MOODS } from '../tools/poster/parts.mjs';
import { htmlOf, readPicture } from '../tools/poster/pictures.mjs';
import { due, sensitive, startPosting } from '../tools/poster/posts.mjs';
import { cantDraw, FONTS, wide, wrap } from '../tools/poster/type.mjs';
import poster from '../tools/poster/tool.mjs';
import { exe, openPage } from './helpers/page.mjs';
import { at, DAY, fails, good, HOUR, office, PAGE } from './helpers/poster.mjs';

const brand = { name: 'Example Brand', colours: { ink: '#221122', main: '#903', paper: '#fff', line: '#ddd', strip: ['#903', '#e57', '#f9b', '#fee'] } };
const PARTS = { big: { kind: 'big', text: 'The kettle is on holiday' }, list: { kind: 'list', title: 'Kitchen', rows: [{ text: 'Spoons', mark: 'yes' }, { text: 'Silence', mark: 'no' }, { text: 'Tea', mark: 'B+' }] }, day: { kind: 'day', rows: [{ at: '9:00', until: '9:20', text: 'Boil' }, { at: '9:20', until: '11:00', text: 'Wait' }] }, board: { kind: 'board', rows: [['Tea', '9:30', 'Late'], ['Toast', '9:40', 'Burnt']] },
  clock: { kind: 'clock', at: '16:45', from: '16:00', text: 'Still boiling' }, table: { kind: 'table', head: ['Cup', 'Owner'], rows: [['Blue', 'Nobody'], ['Chipped', 'Everybody']] }, stamp: { kind: 'stamp', text: 'Washed', small: 'by hand' }, note: { kind: 'note', text: 'Buy milk. Again.' }, number: { kind: 'number', value: '7', text: 'cups in the sink' } };
const withPicture = (w, d = {}) => w.round({ picture_page: PAGE, ...d }), look = (w, id) => w.ask(w.owner, 'GET', `/posts/${id}/picture`), yes = (w, id) => w.yes(id);

test('every part can be drawn in every mood and layout, for both accounts, and the same words give the same page', () => {
  for (const mood of MOODS) for (const layout of LAYOUTS) for (const kind of KINDS) for (const b of [null, brand]) { const parts = layout === 'split' ? [PARTS.big, PARTS[kind]] : [PARTS[kind]], pic = { mood, layout, parts, description: 'A kitchen' }, r = drawPage(pic, b); assert.equal(r.error, undefined, `${mood} ${layout} ${kind}: ${r.error}`); assert.doesNotMatch(r.html, /NaN|undefined|Infinity/, `${mood} ${layout} ${kind}`); assert.equal(drawPage(pic, b).html, r.html); }
  assert.notEqual(drawPage({ ...PAGE }, null).html, drawPage({ ...PAGE }, brand).html, 'the brand looks different');
});
test('a word too many is refused and never cut, in all three languages', () => {
  const w = office(), read = (parts) => readPicture(w.b, { ...PAGE, layout: 'tilt', parts }, 'founder', w.clock.t), rows = (t) => Array.from({ length: 7 }, () => ({ text: t, mark: 'yes' }));
  for (const t of ['A long line about the spoons that nobody has ever counted', 'चमचे कधीच कोणी मोजले नाहीत आणि मोजणारही नाही', 'चम्मच कभी किसी ने नहीं गिने और गिनेगा भी कोई नहीं']) { fails(read([{ kind: 'list', rows: rows(t) }, { kind: 'big', text: t.slice(0, 50) }]), /too full.*% more room/); assert.equal(read([{ kind: 'big', text: t }]).error, undefined, t); }
  fails(read([{ kind: 'big', text: 'x'.repeat(91) }]), /91 letters/); fails(read([{ kind: 'big', text: 'W'.repeat(60) }]), /too wide/); w.clean();
});
test('a page may not look like an app, a bank, the news or the government, and has no links, emoji or markup', () => {
  const w = office(), read = (text, d = {}) => readPicture(w.b, { ...PAGE, parts: [{ kind: 'big', text }], ...d }, 'founder', w.clock.t);
  for (const t of ['WhatsApp, 11 pm', 'Whats App said no', 'PhonePe received', 'Paid by UPI', 'Breaking news', 'SBI Bank', 'Government of Tea', 'व्हॉट्सअप बंद', 'व्हाट्सएप बंद']) fails(read(t), /take out/); fails(read('Fine', { description: 'It looks like a WhatsApp message here' }), /take out/);
  fails(read('See example.com'), /links/); fails(read('Tea 🫖 time'), /can't be drawn/); fails(read('Use #tea now'), /hashtag/); fails(read('Tea — later'), /can't be drawn/); fails(read('the kettle went on holiday'), /capital/);
  const r = good(read('<script>x & "tea"')); const { html } = htmlOf(w.b, r.pic, 'founder'); assert.doesNotMatch(html, /<script/); assert.match(html, /&lt;script|&lt;SCRIPT/i); assert.doesNotMatch(html, /https?:\/\/(?!www\.w3\.org)/); w.clean();
});
test('what is missing or wrong in a page is said in words', () => {
  const w = office(), read = (v) => readPicture(w.b, v, 'founder', w.clock.t); for (const [v, re] of [['{', /JSON/], [[], /object/], [{ ...PAGE, mood: 'x' }, /mood/], [{ ...PAGE, layout: 'x' }, /layout/], [{ ...PAGE, parts: [] }, /1 to 4/], [{ ...PAGE, parts: Array(5).fill(PARTS.big) }, /1 to 4/], [{ ...PAGE, layout: 'split' }, /two parts/], [{ ...PAGE, parts: [{ kind: 'x' }] }, /needs a kind/], [{ ...PAGE, parts: [{ kind: 'big' }] }, /needs "text"/], [{ ...PAGE, parts: [{ kind: 'clock', at: '25:00' }] }, /16:45/],
    [{ ...PAGE, parts: [{ kind: 'day', rows: [{ at: '9:00', text: 'A' }, { at: '8:00', text: 'B' }] }] }, /one after the other/], [{ ...PAGE, parts: [{ kind: 'table', rows: [['a', 'b'], ['a']] }] }, /same number/], [{ ...PAGE, parts: [{ kind: 'list', rows: [null, 3] }] }, /needs a text/], [{ ...PAGE, description: 'x' }, /describe/], [{ photo: 9, description: 'A desk beside a window' }, /choose a photo/], [{ ...PAGE, parts: [PARTS.stamp, PARTS.stamp] }, /one stamp/]]) fails(read(v), re); w.clean();
});
test('the widths of letters that the app counts with are never smaller than in the browser', { skip: !exe }, async (t) => {
  const { html } = drawPage({ mood: 'riso', layout: 'split', description: 'x', parts: [PARTS.big, { kind: 'big', text: 'शब्द' }] }), all = [html, drawPage({ mood: 'quiet', layout: 'stack', description: 'x', parts: [{ kind: 'big', text: 'शब्द' }] }).html, drawPage({ mood: 'quiet', layout: 'stack', description: 'x', parts: [PARTS.big] }, brand).html].map(h => h.match(/<style>([\s\S]*?)body\{/)[1]).join('');
  const p = await openPage('about:blank'); t.after(() => p.stop()); const LINES = ['The quick brown fox jumps over 13 lazy dogs', 'WAVY Tea & ₹1,499 (late)', 'घड्याळाने पुन्हा विचारलं, आज सुट्टी का?', 'क्षमस्व, त्र्यंबक ज्ञानेश्वर श्रीकृष्ण', 'दूसरी चाय ठंडी हो गई, फिर भी अच्छी थी'];
  const real = await p.run(`(async () => { document.body.innerHTML = '<style></style><span style="position:absolute;white-space:pre;font-size:100px"></span>'; document.querySelector('style').textContent = ${JSON.stringify(all)}; const s = document.querySelector('span'), out = {}; for (const [k, css] of ${JSON.stringify(Object.entries(FONTS).map(([k, f]) => [k, f.css]))}) { s.style.cssText = 'position:absolute;white-space:pre;font-size:100px;' + css; s.textContent = 'Aक₹'; s.getBoundingClientRect(); await document.fonts.ready; await new Promise(r => setTimeout(r, 120)); out[k] = ${JSON.stringify(LINES)}.map(t => { s.textContent = t; return s.getBoundingClientRect().width; }); } return out; })()`);
  for (const k of Object.keys(FONTS)) for (const [i, l] of LINES.entries()) assert.ok(wide(l, k, 100) >= real[k][i] - 1 && wide(l, k, 100) < real[k][i] * 1.35, `${k} "${l}": counted ${wide(l, k, 100)}, is ${real[k][i]}`);
});
test('nothing on a page stands outside it, in the browser and in three languages', { skip: !exe, timeout: 300_000 }, async (t) => {
  const p = await openPage('about:blank', { width: 1080, height: 1350 }); t.after(() => p.stop()); const LONG = ['A rather long line that still fits on the page', 'थोडी लांब ओळ जी तरीही पानावर मावते', 'थोड़ी लंबी पंक्ति जो फिर भी समा जाती है']; let n = 0;
  for (const mood of MOODS) for (const layout of LAYOUTS) { const text = LONG[n++ % 3], r = drawPage({ mood, layout, description: 'x', parts: [{ kind: 'big', text }, { kind: 'list', rows: [{ text, mark: 'yes' }, { text: text.slice(0, 20), mark: 'no' }] }] }); if (r.error) { assert.match(r.error, /too full/); continue; }
    const out = await p.run(`(async () => { document.open(); document.write(${JSON.stringify(r.html)}); document.close(); await document.fonts.ready; await new Promise(r => setTimeout(r, 60)); return [...document.querySelectorAll('text')].map(e => { const b = e.getBoundingClientRect(); return [e.textContent, b.left, b.right, b.top, b.bottom]; }).filter(b => b[1] < 20 || b[2] > 1060 || b[3] < 0 || b[4] > 1350); })()`); assert.deepEqual(out, [], `${mood} ${layout}`); }
});
test('what has no measured width is known, and words are never broken', () => { assert.equal(cantDraw('Tea at ₹20'), null); assert.equal(cantDraw('चहा'), null); assert.equal(cantDraw('茶'), '茶'); assert.deepEqual(wrap('one two three', 'text', 50, 150), ['one', 'two', 'three']); assert.equal(wrap('unbreakable', 'text', 50, 60), null); });

// ---------- the yes ----------
test('a yes is for the words and the picture that were shown, and not before it was there', async () => {
  const w = office(), [id] = await withPicture(w), p = await w.shown(id); assert.deepEqual([p.drawn.words, p.drawn.description], [['The kettle is on holiday'], PAGE.description]); fails(await w.ask(w.owner, 'POST', `/posts/${id}/approve`, { picture: p.drawn.made, seen: p.version }), /Look at the picture/);
  const x = good(await look(w, id)); assert.match(x.src, /^data:image\/png;base64,/); assert.equal(x.made, p.drawn.made); assert.deepEqual(w.drawn[0].sizes, [{ width: 1080, height: 1350 }]); await look(w, id); assert.equal(w.drawn.length, 1, 'made once'); fails(await w.ask(w.owner, 'POST', `/posts/${id}/approve`, { picture: 'old', seen: p.version }), /Look at the picture/); fails(await w.ask(w.owner, 'POST', `/posts/${id}/approve`, { seen: p.version }), /Look at the picture/);
  const many = await w.ask(w.owner, 'POST', '/approve-many', { posts: [{ id, seen: p.version }] }); assert.deepEqual([many.approved, many.left], [0, 1]); good(await w.ask(w.owner, 'POST', `/posts/${id}/approve`, { picture: x.made, seen: p.version })); assert.equal(w.row(id).status, 'approved'); w.clean();
});
test('the database refuses another picture under an old yes, a yes without one, and a picture with an old fingerprint', async () => {
  const w = office(), [id, other] = await w.round({ picture_page: PAGE }, { picture_page: { ...PAGE, layout: 'low', mood: 'quiet' } }), sql = (s, ...a) => w.db.prepare(`UPDATE poster_posts SET ${s} WHERE id=?`).run(...a); assert.throws(() => sql(`status='approved', approved_by=1`, id), /nobody approved this picture/);
  good(await yes(w, id)); const json = w.row(other).picture_json; assert.throws(() => sql('picture_json=?, picture_print=?', json, 'x', id), /another picture|nobody approved/); assert.throws(() => sql('picture_json=?', json, id), /fingerprint|another picture/); assert.throws(() => sql(`picture_json=replace(picture_json,'kettle','kettles')`, id)); assert.throws(() => sql('posting_at=1', id), /never leaves without its picture/);
  sql(`status='draft', picture_ok=NULL, picture_json=?, picture_print='new'`, json, id); assert.equal(w.row(id).status, 'draft'); w.clean();
});
test('one letter of the picture makes it another version: the check and the seen words count no more', async () => {
  const w = office(), [id] = await withPicture(w); await w.checking([id]); const before = await w.shown(id); assert.ok(before.check); good(await w.comment(id, 'One kettle more')); const r = w.rewriting(), [d] = good(await r.call('comments_to_answer')).drafts, page = JSON.parse(d.fields.picture_page); page.parts[0].text = 'The kettles are on holiday'; good(await r.call('save_rewrite', { id: 1, fields: { ...d.fields, picture_page: JSON.stringify(page) } })); r.stop();
  const after = await w.shown(id); assert.notEqual(after.version, before.version); assert.equal(after.check, null); assert.deepEqual(after.drawn.words, ['The kettles are on holiday']); assert.match(after.asked.comments[0].before.picture, /The kettle is on holiday/); assert.doesNotMatch(JSON.stringify(after.asked), /picture_page|"parts"/);
  good(await w.ask(w.owner, 'POST', `/agents/comments/${after.asked.comments[0].id}/earlier`, {}, 'base')); assert.equal((await w.shown(id)).version, before.version); assert.ok((await w.shown(id)).check); assert.equal((await look(w, id)).made, before.drawn.made); w.clean();
});

// ---------- leaving ----------
test('a post with a picture never goes to X or to the community. It waits, and a person marks it', async () => {
  const w = office(), [id] = await withPicture(w); w.O.setSetting('poster_community', { on: true, since: 1 }); good(await yes(w, id)); const p = await w.shown(id); assert.equal(p.state, 'byhand'); w.clock.t = w.row(id).at + 60_000; assert.deepEqual(due(w.O, w.clock.t), []); fails(startPosting(w.O, id, p.version, w.clock.t), /not due/); assert.notEqual(nextPost(w.O, w.clock.t)?.id, id);
  assert.deepEqual(w.tools.today(w.owner).map(j => [j.id, j.count]), [['poster-byhand', 1]]); assert.ok((await w.ask(w.owner, 'GET', '/calendar')).attention.some(x => x.id === id)); good(await w.ask(w.owner, 'POST', `/posts/${id}/posted`)); w.clock.add(HOUR); assert.equal(nextPost(w.O, w.clock.t), null, 'not without its picture'); assert.equal(w.row(id).status, 'posted'); w.clean();
});
test('the first 20 pictures wait for the owner, also after the trial and in hands-off mode', async () => {
  const w = office(); setPassed(w.O, true, w.owner); switchAuto(w.O, true, w.owner, w.clock.t); const [id] = await withPicture(w, { voice: 'brand' }); await w.checking([id]); assert.equal(w.row(id).status, 'draft'); assert.match(sensitive(w.O, w.row(id)), /nobody has looked/); await look(w, id); assert.match(sensitive(w.O, w.row(id)), /first 20/);
  const add = w.db.prepare(`INSERT INTO poster_posts (voice,lane,kind,text,original,status,created_at,approved_by,picture_json,picture_print,picture_ok) VALUES ('brand','planned','joke','x','x','posted',?,1,'{}','a','a')`); for (let i = 0; i < 20; i++) add.run(w.clock.t); assert.equal(sensitive(w.O, w.row(id)), null); w.clean();
});
test('the words of a picture are checked like those of the post', async () => {
  const w = office(), r = w.run('round'), x = good(await r.call('poster_round', {})), save = (d, text) => r.call('save_agent_post', { round: x.round, ...w.draft(d), picture_page: { ...PAGE, layout: 'low', parts: [{ kind: 'big', text }] } }); const name = w.b.brands.own(2).name;
  fails(await save({}, `Nobody at ${name} sleeps`), /instead of the brand/); const a = good(await save({ voice: 'brand', text: 'A calm line' }, 'Our price is low')).id; assert.match(w.row(a).owner_only, /trial/); w.db.prepare('UPDATE poster_posts SET owner_only=NULL WHERE id=?').run(a); assert.match(sensitive(w.O, w.row(a)), /picture/);
  good(await r.call('finish_round', { round: x.round })); r.stop(); const c = w.run('check'), out = good(await c.call('posts_to_check')); assert.deepEqual(out.posts[0].picture, { words: ['Our price is low'], description: PAGE.description }); assert.match(out.rules, /PICTURES/); w.clean();
});
test('the same page twice is refused, and so is one mood three times', async () => {
  const w = office(); await w.round({ picture_page: PAGE }); const r = w.run('round'), x = good(await r.call('poster_round', {})), save = (p) => r.call('save_agent_post', { round: x.round, ...w.draft(), picture_page: { ...PAGE, ...p } }); assert.deepEqual(x.pictures.last, [{ mood: 'riso', layout: 'stack', parts: ['big'] }]);
  fails(await save({ mood: 'night' }), /same layout with the same parts/); good(await save({ layout: 'low' })); fails(await save({ layout: 'tilt' }), /had the mood riso/); good(await save({ layout: 'tilt', mood: 'ledger' })); w.clean();
});

// ---------- drawing again, and when it can't be drawn ----------
test('after a restore everything is a draft again, and the picture is drawn from its words', async () => {
  const w = office(), [id] = await withPicture(w), made = (await look(w, id)).made; good(await yes(w, id)); setPassed(w.O, true, w.owner); fs.rmSync(path.join(w.data, 'poster'), { recursive: true }); poster.restored(w.db, { from: 'From a backup.', now: w.clock.t, getSetting: w.O.getSetting, setSetting: w.O.setSetting });
  assert.deepEqual([w.row(id).status, w.row(id).picture_ok, w.O.getSetting('poster_agent').passed], ['draft', null, false]); const again = good(await look(w, id)); assert.equal(again.made, made); assert.equal(w.drawn.length, 2); w.clean();
});
test('a file that was changed is not shown, and a browser that fails is said and holds nothing else up', async () => {
  const w = office(), [id, b] = await w.round({ picture_page: PAGE }, {}); good(await look(w, id)); const f = path.join(w.data, JSON.parse(w.row(id).picture_file).name); fs.appendFileSync(f, 'x'); good(await look(w, id)); assert.equal(w.drawn.length, 2); w.clean();
  const broken = office({ outside: { browser: { pictures: async () => { throw new Error('Install Google Chrome first.'); } } } }), log = console.error; console.error = () => {}; const [p, q] = await broken.round({ picture_page: PAGE }, {}); assert.match((await look(broken, p)).error, /Install Google Chrome/); console.error = log; assert.equal(broken.row(p).picture_file, null); good(await broken.yes(q)); assert.ok(b); broken.clean();
});
test('while a search runs the picture waits, and the app says so', async () => { const w = office(), [id] = await withPicture(w); let end; const going = w.b.busy('search', () => new Promise(r => { end = r; })); await new Promise(r => setTimeout(r, 5)); assert.match((await look(w, id)).waits, /search/); end(); await going; good(await look(w, id)); w.clean(); });
test('a person can take the picture out. Then the post needs the owner, and Undo brings it back', async () => {
  const w = office(), [id] = await withPicture(w), { version } = await w.shown(id); fails(await w.ask(w.gita, 'POST', `/posts/${id}/no-picture`, { seen: 'old' }), /Someone changed/); const r = good(await w.ask(w.gita, 'POST', `/posts/${id}/no-picture`, { seen: version })); assert.deepEqual([w.row(id).picture_json, (await w.shown(id)).drawn], [null, null]); good(w.b.undo.back(r.undo, w.gita)); assert.ok(w.row(id).picture_json); w.clean();
});

// ---------- photos ----------
// The smallest thing that says it is a JPEG of this size
const jpeg = (width, height) => { const s = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0, 0, 0, 0, 1, 1, 17, 0, 0xff, 0xd9]); s.writeUInt16BE(height, 7); s.writeUInt16BE(width, 9); return `data:image/jpeg;base64,${s.toString('base64')}`; };
test('the owner adds a photo with a line. Claude gets the line, one post takes it once, and it goes out in its own shape', async () => {
  const w = office(), line = 'My desk at 9 pm, call 90000 10000'; assert.equal((await w.ask(w.gita, 'POST', '/photos', { src: jpeg(800, 600), line })).code, 403); for (const bad of [{ src: 'data:text/html;base64,AAAA', line }, { src: jpeg(100, 100), line }, { src: jpeg(800, 600), line: '' }, {}]) assert.equal((await w.ask(w.owner, 'POST', '/photos', bad)).code, 400); const { id } = good(await w.ask(w.owner, 'POST', '/photos', { src: jpeg(800, 600), line }));
  const r = w.run('round'), x = good(await r.call('poster_round', {})); assert.deepEqual(x.pictures.photos, [{ id, line: 'My desk at 9 pm, call [phone]' }]); const pic = { photo: id, description: 'A desk with a lamp in the evening.' }, save = () => r.call('save_agent_post', { round: x.round, ...w.draft(), picture_page: pic }), p = good(await save()).id; fails(await save(), /choose a photo/);
  good(await look(w, p)); assert.deepEqual(w.drawn.at(-1).sizes, [{ width: 1080, height: 810 }]); fails(await w.ask(w.owner, 'POST', `/photos/${id}/remove`), /A post that waits/); good(await w.ask(w.owner, 'POST', `/posts/${p}/skip`, { reason: 'not us' })); good(await w.ask(w.owner, 'POST', `/photos/${id}/remove`)); assert.deepEqual((await w.ask(w.owner, 'GET', '/settings')).photos, []); w.clean();
});
test('files that no post needs are deleted after a day', async () => {
  const w = office(), [id] = await withPicture(w); good(await look(w, id)); const dir = path.join(w.data, 'poster'), now = Date.now(); w.clock.t = now + 2 * DAY; fs.writeFileSync(path.join(dir, '00000000-0000-0000-0000-000000000000.png'), 'x'); const { tidyPictures } = await import('../tools/poster/pictures.mjs'); tidyPictures(w.b); assert.equal(fs.readdirSync(dir).length, 1); w.clean();
});
test('a photo file that holds nothing is refused, and so is one while a search runs', async () => {
  const log = [], w = office({ outside: { browser: { pictures: async () => [Buffer.from('the same')] } } }); fails(await w.ask(w.owner, 'POST', '/photos', { src: jpeg(800, 600), line: 'A desk at night' }), /nothing to see/); assert.equal(w.count('poster_photos'), 0); let end; const going = w.b.busy('search', () => new Promise(r => { end = r; })); await new Promise(r => setTimeout(r, 5)); fails(await w.ask(w.owner, 'POST', '/photos', { src: jpeg(800, 600), line: 'A desk at night' }), /search is running/); end(); await going; assert.deepEqual(log, []); w.clean();
});

// ---------- nobody looked, and nothing twice ----------
test('a check alone never approves a picture that no browser of a person was given, also after the first 20', async () => {
  const w = office(); setPassed(w.O, true, w.owner); switchAuto(w.O, true, w.owner, w.clock.t); const add = w.db.prepare(`INSERT INTO poster_posts (voice,lane,kind,text,original,status,created_at,approved_by,picture_json,picture_print,picture_ok,posted_at,history_id) VALUES ('brand','planned','joke','x','x','posted',1,1,?,'a','a',1,0)`); for (let i = 0; i < 20; i++) add.run(JSON.stringify({ photo: 900 + i, description: 'x' }));
  const [a, b] = await w.round({ voice: 'brand', picture_page: PAGE }, { voice: 'brand', picture_page: { ...PAGE, layout: 'low', mood: 'quiet' } }); good(await w.ask(w.gita, 'GET', `/posts/${b}/picture`)); await w.checking([a, b]); assert.deepEqual([w.row(a).status, w.row(b).status], ['draft', 'approved']); assert.match((await w.shown(a)).check.sensitive, /nobody has looked/); assert.throws(() => w.db.prepare(`UPDATE poster_posts SET status='approved', picture_ok=picture_print WHERE id=?`).run(a), /nobody approved this picture/); w.clean();
});
test('a picture that comes in while the community answers: the post was sent, that is written down, and it is never offered again', async () => {
  const w = office(); setPassed(w.O, true, w.owner); const [id] = await w.round({}); w.O.setSetting('poster_community', { on: true, since: 1 }); w.clock.t = at('12:31', '2026-12-26'); let sent = 0;
  const c = makeCommunity({ O: w.O, secret: () => 'k', now: w.clock.now, send: async () => { sent++; good(await w.comment(id, 'Add a picture')); const r = w.rewriting(), [d] = good(await r.call('comments_to_answer')).drafts; good(await r.call('save_rewrite', { id: 1, fields: { ...d.fields, picture_page: JSON.stringify(PAGE) } })); r.stop(); return new Response('{"url":"https://community.example/1"}', { status: 200 }); } });
  await c.run(); assert.ok(w.row(id).community_at); good(await w.ask(w.owner, 'POST', `/posts/${id}/no-picture`, { seen: (await w.shown(id)).version })); good(await w.yes(id)); for (let i = 0; i < 8; i++) { w.clock.add(3 * HOUR); await c.run(); } assert.equal(sent, 1); w.clean();
});
test('the names that come up most are known in other spellings too', () => {
  const w = office(); for (const text of ['W h a t s A p p', 'Wha tsApp', 'P h o n e P e', 'Your account is debited', 'Payment received today', 'Zee News', 'Ministry of Tea', 'वॉट्सऍप', 'Truecaller']) fails(readPicture(w.b, { ...PAGE, parts: [{ kind: 'big', text }] }, 'founder', w.clock.t), /take out/); w.clean();
});
