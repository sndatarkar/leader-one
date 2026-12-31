// Leader: what a person decides about a find, who may do what, and that Mailer follows. Invented businesses only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { addDnc, block, hashOf } from '../base/dnc.mjs';
import { newFinds } from '../base/old-work.mjs';
import { allTools, makeTools } from '../base/tools.mjs';
import { stateOf, workOf } from '../tools/leader/db.mjs';
import { findCode } from '../tools/leader/rules.mjs';
import { listEmails, openDraft } from '../tools/mailer/drafts.mjs';
import { followupsDue } from '../tools/mailer/followups.mjs';
import { approve, canSend } from '../tools/mailer/queue.mjs';
import { startApp } from './helpers/server.mjs';
import { makeOffice, RAJ } from './helpers/base.mjs';

const { found } = await allTools(), WEB = { fetchText: async () => null, fetchStatus: async () => 0 };
const office = (outside = {}) => {
  const w = makeOffice(), tools = makeTools({ O: w.O, found, now: w.clock.now, outside: { web: WEB, google: { ready: async () => false, runCell: async () => [] }, ...outside }, log: (...a) => { throw new Error(a.join(' ')); } });
  const call = async (method, path, body = {}, user = w.gita) => { const r = await tools.answer(user, method, new URL('http://x/api/' + path), async () => JSON.stringify(body)); return r?.code === 200 ? r.data : { ...r?.data, code: r?.code }; };
  const get = (path, user) => call('GET', 'leader/' + path, {}, user), post = (path, body, user) => call('POST', 'leader/' + path, body, user);
  const find = (d = {}) => w.lead({ category: 'Dentist', locality: 'Sadar', rating: 4.6, review_count: 80, tw_grade: 'A', tw_priority: 'P1', tw_score: 70, tw_gap_json: '["no_website"]', enrich_status: 'pending', ...d });
  const steps = () => w.b.next.open({ tool: 'mailer', user: w.owner }).filter(s => s.type === 'email'), undo = (token, user = w.gita) => w.b.undo.back(token, user), row = (key) => ({ ...w.db.prepare('SELECT outreach_status s, notes, not_fit_at, contacted_at FROM gmaps_leads WHERE key=?').get(key) });
  return { ...w, tools, call, get, post, find, steps, undo, row };
};
const at = (key) => `finds/${encodeURIComponent(key)}`;

test('new to check: best first, 50 at a time, without the ones that are kept, hidden, worked on or blocked', async () => {
  const w = office(); for (let i = 0; i < 55; i++) w.find({ key: `ChIJ/${i}`, tw_score: i }); w.find({ tw_score: 99, outreach_status: 'contacted' }); w.find({ tw_score: 98, notes: 'Spoke to them' });
  const no = w.find({ tw_score: 97, email: 'no@blocked.example' }); block(w.b, w.add({ email: 'no@blocked.example' }).id, 'They asked', w.owner);
  let r = await w.get('new'); assert.equal(r.total, 55); assert.equal(r.rows.length, 50); assert.equal(r.rows[0].key, 'ChIJ/54'); assert.ok(!r.rows.some(x => x.key === no));
  assert.deepEqual(Object.keys(r.rows[0]).sort(), ['area', 'customerId', 'email', 'gaps', 'grade', 'key', 'kind', 'name', 'never', 'notFit', 'priority', 'rating', 'reviews', 'score', 'status']); assert.equal(r.rows[0].score, 54); assert.equal(r.rows[0].email, true, 'only that there is one');
  assert.equal((await w.post(`${at('ChIJ/54')}/no`)).ok, true); r = await w.get('new'); assert.equal(r.total, 54); assert.equal(r.rows[0].key, 'ChIJ/53'); assert.equal(r.rows.at(-1).key, 'ChIJ/4', 'the next one came in');
  assert.equal(w.tools.today(w.gita).length, 0, 'never in Today'); assert.equal((await w.get('counts')).toCheck, 54);
});

test('counting the new ones makes ready as many statements, and reads the settings as often, for ten finds as for sixty', async (t) => {
  const w = office(); addDnc(w.O, { email: 'gone@demo.example', hide: true }); let made = 0, asked = 0; const { prepare } = w.db, statement = Object.getPrototypeOf(w.db.prepare('SELECT 1')), { get } = statement;
  for (let i = 0; i < 10; i++) w.find({ whatsapp: '90000 77777', website: `https://demo-${i}.example` }); await w.get('counts');
  w.db.prepare = function (...a) { made++; return prepare.apply(this, a); }; t.after(() => { statement.get = get; }); statement.get = function (...a) { if (/FROM settings/.test(this.sourceSQL)) asked++; return get.apply(this, a); };
  const cost = async (n) => { made = asked = 0; assert.equal((await w.get('counts')).toCheck, n); return [made, asked]; }, ten = await cost(10); delete w.db.prepare;
  for (let i = 0; i < 50; i++) w.find({ whatsapp: '90000 77777', website: `https://more-${i}.example` }); w.db.prepare = function (...a) { made++; return prepare.apply(this, a); };
  assert.deepEqual(await cost(60), ten);
});
test('someone who is known only in a scrambled form is never new to check: an address, a phone, a WhatsApp number, or a block that came a moment ago', async () => {
  const w = office(), keep = w.find({ email: 'yes@demo.example' }), gone = w.find({ email: 'Gone@Demo.example' }), phone = w.find({ phone: '90000 55501', email: '' }), chat = w.find({ phone: '', email: '', whatsapp: 'https://wa.me/919000055502' }), site = w.find({ email: '', website: 'https://www.no-thanks.example/contact' }), late = w.find({ email: 'late@demo.example' });
  const never = (website) => w.db.prepare('INSERT INTO never_sites (website,at) VALUES (?,1)').run(website), shown = async () => { const r = await w.get('new'); assert.equal((await w.get('counts')).toCheck, r.total); return r.rows.map(x => x.key).sort(); };
  assert.equal((await shown()).length, 6); addDnc(w.O, { email: 'gone@demo.example', hide: true }); for (const n of ['9000055501', '9000055502']) never(hashOf(w.O, n)); never('no-thanks.example');
  assert.deepEqual(await shown(), [keep, late].sort()); addDnc(w.O, { email: 'late@demo.example', hide: true }); assert.deepEqual(await shown(), [keep]);
  const all = Object.fromEntries((await w.get('finds')).rows.map(x => [x.key, x.never])); assert.deepEqual([gone, phone, chat, site, late, keep].map(k => all[k]), [true, true, true, true, true, false]);
});

test('Keep makes one customer and one step for Mailer, also twice or by two people, and one Undo takes both back', async () => {
  const w = office(), key = w.find({ website: 'https://demo-dental.example' }), r = await w.post(`${at(key)}/keep`); assert.equal(r.said, 'Kept. Mailer has the first email'); assert.ok(r.undo);
  const c = w.b.customers.get(r.customerId, w.gita); assert.equal(c.name, 'Sample Clinic'); assert.equal(c.area, 'Sadar'); assert.equal(c.brands[RAJ].status, 'new'); assert.equal(c.contacts.length, 2); assert.equal(w.of('leader', key), r.customerId); assert.equal(w.steps().length, 1);
  const again = await w.post(`${at(key)}/keep`); assert.equal(again.customerId, r.customerId); assert.equal(again.undo, undefined); assert.equal(w.steps().length, 1); assert.equal(w.count('customers'), 1);
  assert.equal(w.undo(r.undo).ok, true); assert.equal(w.count('customers'), 0); assert.equal(w.steps().length, 0); assert.equal((await w.get('new')).total, 1); w.b.customers.fill(); assert.equal(w.count('customers'), 0, 'and it stays a find');
  const mine = await w.post(`${at(key)}/keep`); await w.post(`${at(key)}/keep`, {}, w.owner); assert.match(w.undo(mine.undo).error, /changed again/, 'someone else relies on it now');
});
test('Keep without a usable email makes a customer and no step. Odd details from Google never stop it', async () => {
  const w = office(), key = w.find({ email: 'noreply@demo.example', phone: 'call us!', whatsapp: 'https://wa.me/919000055555', website: 'javascript:alert(1)' }), r = await w.post(`${at(key)}/keep`); assert.equal(r.said, 'Kept as a customer'); assert.equal(w.steps().length, 0);
  assert.deepEqual(w.b.customers.get(r.customerId, w.gita).contacts.map(c => [c.kind, c.value]), [['whatsapp', '919000055555']]); assert.equal(w.b.customers.get(r.customerId, w.gita).website, null);
});
test('Keep for someone we know asks which one, or joins them. Someone we wrote to gets no first email', async () => {
  const w = office(), a = w.add({ name: 'Demo One', phone: '90000 77777' }).id, b = w.add({ name: 'Demo Two', email: 'two@demo.example' }).id, both = w.find({ phone: '90000 77777', email: 'two@demo.example' });
  const ask = await w.post(`${at(both)}/keep`); assert.deepEqual(ask.matches.map(m => m.id).sort(), [a, b].sort()); assert.equal(w.of('leader', both), null, 'nothing was saved');
  assert.match((await w.post(`${at(both)}/keep`, { customerId: 999 })).error, /find that customer/);
  const r = await w.post(`${at(both)}/keep`, { customerId: b }); assert.equal(r.customerId, b); assert.equal(w.of('leader', both), b); assert.equal(w.undo(r.undo).ok, true); assert.equal(w.of('leader', both), null);
  const other = await w.post(`${at(both)}/keep`, { asNew: true }); assert.ok(![a, b].includes(other.customerId));
  w.b.customers.setStatus(a, RAJ, 'contacted', w.owner); const same = w.find({ phone: '90000 77777', email: 'one@demo.example', website: '' }), k = await w.post(`${at(same)}/keep`, { customerId: a });
  assert.equal(k.customerId, a); assert.equal(k.said, 'Kept, with the customer you have'); assert.ok(!w.steps().some(s => s.customerId === a)); assert.equal(w.row(same).s, 'contacted', 'the find says so too');
  assert.equal(w.undo(k.undo).ok, true); assert.equal(w.row(same).s, 'new'); w.b.customers.fill(); assert.equal((await w.get(at(same))).status === 'new' || w.of('leader', same) === a, true);
});
test('a second find of one customer belongs to them, and leaves New to check', async () => {
  const w = office(), one = w.find({ phone: '90000 11111' }), two = w.find({ phone: '90000 11111', email: 'second@demo.example' }), id = (await w.post(`${at(one)}/keep`)).customerId;
  assert.equal((await w.post(`${at(two)}/keep`, { customerId: id })).customerId, id); assert.equal(w.of('leader', two), id); assert.equal((await w.get('new')).total, 0);
});
test('a blocked one is refused, and shows no way to reach them', async () => {
  const w = office(), key = w.find({ email: 'stop@demo.example', phone: '90000 66666', tw_pitch: 'Say this' }); w.b.dnc.block(w.add({ phone: '90000 66666' }).id, 'They asked', w.owner);
  assert.match((await w.post(`${at(key)}/keep`)).error, /Never contact/); const f = await w.get(at(key)); assert.equal(f.never, true); assert.equal(f.whatsapp, null); assert.equal(f.say, ''); assert.equal(w.steps().length, 0);
});
test('Undo of Keep is refused once Mailer has work on it', async () => {
  const w = office(), key = w.find(), r = await w.post(`${at(key)}/keep`); w.b.next.done(w.steps()[0].id, 'Sent', w.owner); assert.match(w.undo(r.undo).error, /changed again/); assert.equal(w.of('leader', key), r.customerId);
});

test('Not a fit hides a find everywhere, also from Claude and Mailer, until someone takes it back', async () => {
  const w = office(), key = w.find(), offered = async () => (await w.tools.claude.call('businesses_to_write')), r = await w.post(`${at(key)}/no`);
  assert.equal(r.said, 'Not a fit'); assert.equal(w.row(key).s, 'new', 'it is no status'); assert.equal(w.count('customers'), 0); assert.equal([...newFinds(w.O)].length, 0); assert.ok(!JSON.stringify(await offered()).includes(key));
  assert.equal((await w.get('finds')).total, 0); const hidden = await w.get('finds?status=notfit'); assert.equal(hidden.total, 1); assert.equal(hidden.rows[0].notFit, true); assert.equal((await w.get('counts')).notFit, 1);
  assert.equal(w.undo(r.undo).ok, true); assert.equal((await w.get('new')).total, 1); await w.post(`${at(key)}/no`); assert.equal((await w.post(`${at(key)}/back`)).ok, true); assert.equal([...newFinds(w.O)].length, 1);
  await w.post(`${at(key)}/no`); await w.post(`${at(key)}/keep`); assert.equal(w.row(key).not_fit_at, null, 'kept after all'); assert.match((await w.post(`${at(key)}/no`)).error, /worked on this one/);
});
test('a hidden find that someone adds by hand is a customer again', async () => { const w = office(), key = w.find({ phone: '90000 88888' }); await w.post(`${at(key)}/no`); w.add({ phone: '90000 88888', email: '' }); w.b.customers.fill(); assert.equal(w.row(key).not_fit_at, null); });
test('a draft for a find that is not a fit leaves Today', async () => {
  const w = office(), key = w.find(), today = () => w.tools.today(w.owner).filter(j => j.tool !== 'listener').length; w.message(key, { status: 'draft' }); assert.equal(today(), 1); await w.post(`${at(key)}/no`); assert.equal(today(), 0); // Listener always asks for a look at the questions
});

test('state and note: the customer follows, Undo puts both back, and nonsense is refused', async () => {
  const w = office(), key = w.find(), r = await w.post(`${at(key)}/save`, { status: 'interested', notes: 'Call after 4' }); assert.equal(r.said, 'Saved'); const id = w.of('leader', key); assert.equal(w.b.customers.get(id, w.gita).brands[RAJ].status, 'interested'); assert.equal((await w.get(at(key))).notes, 'Call after 4');
  assert.equal(w.undo(r.undo).ok, true); assert.deepEqual(w.row(key), { s: 'new', notes: w.row(key).notes, not_fit_at: null, contacted_at: null }); assert.ok(!w.row(key).notes); assert.equal(w.of('leader', key), null);
  assert.match((await w.post(`${at(key)}/save`, { status: 'nonsense' })).error, /No such status/); assert.match((await w.post('finds/nobody/save', { status: 'won' })).error, /find that business/);
  const a = await w.post(`${at(key)}/save`, { status: 'contacted', notes: 'a' }); await w.post(`${at(key)}/save`, { status: 'contacted', notes: 'b' }, w.owner); assert.match(w.undo(a.undo).error, /changed again/); assert.equal(w.row(key).notes, 'b');
});

test('every filter, sorting and pages', async () => {
  const w = office(); w.db.prepare(`INSERT INTO jobs (id,city,params_json,status) VALUES (7,'Demo City','{"queries":["Dentist"]}','done')`).run();
  const a = w.find({ name: 'Demo 100% Dental', job_id: 7, web_kind: 'none', web_group: 'none', rating: 3.1, review_count: 5 }), b = w.find({ name: 'Another', tw_grade: 'B', tw_priority: 'P2', email: '', tw_gap_json: '["no_ssl"]', web_kind: 'own', review_count: 500, outreach_status: 'won' }); w.add({ name: 'By hand' });
  const keys = async (q) => (await w.get('finds?' + q)).rows.map(r => r.key);
  for (const [q, want] of [['', [a, b]], ['q=100%25', [a]], ['q=%25', [a]], ['grade=B', [b]], ['priority=P1', [a]], ['status=won', [b]], ['gap=no_ssl', [b]], ['webkind=none', [a]], ['webgroup=none', [a]], ['search=7', [a]], ['email=1', [a]], ['sort=reviews', [b, a]], ['sort=rating', [b, a]], ['sort=name', [b, a]], ['sort=toString', [a, b]], ['offset=1', [b]], ['offset=-5', [a, b]]]) assert.deepEqual(await keys(q), want, q);
  const f = await w.get(at(a)); assert.deepEqual(f.search, { id: 7, name: 'Dentist' }); assert.equal(f.whatsapp?.startsWith('https://wa.me/9190000'), true); assert.equal(f.hasBooking, 'UNKNOWN');
  assert.equal((await w.get(at(w.find({ website: 'javascript:alert(1)', maps_url: 'data:x', booking_link: 'ftp://x', whatsapp: 'https://evil.example/x', phone: '' })))).whatsapp, null);
});

test('a find is found by the short code of its address', async () => {
  const w = office(), key = w.find({ key: 'maps/Sample Dental|1 Sample Road', name: 'Sample Dental' }); w.find({ key: 'customer:9', name: 'By hand' });
  assert.equal((await w.get('find/' + findCode(key))).key, key); assert.equal((await w.get('find/' + findCode(key), w.gita)).name, 'Sample Dental');
  for (const no of ['zzz', findCode('customer:9')]) assert.match((await w.get('find/' + no)).error, /Can't find that business/);
});
test('a team member may find and decide, and never score, see backlinks or export', async () => {
  const w = office(); for (const [m, p] of [['GET', 'leader/backlinks'], ['POST', 'leader/score'], ['POST', 'leader/backlinks/add'], ['POST', 'leader/backlinks/look'], ['POST', 'leader/backlinks/clear']]) assert.equal((await w.call(m, p)).code, 403, p);
  for (const p of ['new', 'finds', 'counts', 'form', 'searches', 'repeats', 'work']) assert.equal((await w.get(p)).code, undefined, p);
});
test('backlinks: added once, sorted, cleared, and a page that does not answer is not "no contact details"', async () => {
  const pages = { 'https://demo-blog.example/': '<title>Demo</title><a href="mailto:asha@demo-blog.example">x</a>', 'https://empty.example/': '<p>Nothing</p>' }, w = office({ web: { fetchText: async (u) => pages[u] ?? null } }), post = (p, body) => w.post('backlinks/' + p, body, w.owner), list = (q = '') => w.get('backlinks' + q, w.owner);
  const rows = [{ source_url: 'demo-blog.example/a', target_url: 'https://calendly.com', anchor: 'best tools', ascore: 40 }, { source_url: 'https://demo-blog.example/b' }, { source_url: 'https://gone.example' }, { source_url: 'https://empty.example' }, { source_url: null }, null, { source_url: 'https://linkedin.com/in/demo', anchor: 5 }];
  assert.deepEqual(await post('add', { rows }), { ok: true, added: 4, total: 4, waiting: 4 }); assert.equal((await post('add', { rows })).added, 0); assert.match((await post('add', { rows: [] })).error, /nothing in this list/i); assert.match((await post('add', { rows: Array(5001).fill({}) })).error, /5000/);
  assert.equal((await post('look')).ok, true); await stateOf(w.b).backlinks.end; const by = Object.fromEntries((await list()).rows.map(r => [r.domain, r])); assert.deepEqual([by['demo-blog.example'].state, by['demo-blog.example'].email], ['found', 'asha@demo-blog.example']);
  assert.equal(by['gone.example'].state, 'unread'); assert.equal(by['empty.example'].state, 'none'); assert.equal(by['linkedin.com'].state, 'profile'); assert.equal((await list('?sort=domain&dir=asc')).rows[0].domain, 'demo-blog.example'); assert.equal((await list('?sort=domain&dir=desc')).rows[0].domain, 'linkedin.com');
  assert.match((await post('look')).error, /nobody left/); assert.equal((await post('clear')).ok, true); assert.equal((await list()).total, 0);
});
test('looking for contact details and scoring go on in the app, one at a time', async () => {
  const w = office({ web: { fetchText: async (u) => (u.includes('demo-site') ? '<a href="mailto:hello@demo-site.example">Mail</a>' : null), fetchStatus: async () => 404 } }); const a = w.find({ website: 'https://demo-site.example', email: '', tw_grade: null }), b = w.find({ website: 'https://gone.example', email: '' }); w.find({ website: '', email: '' });
  assert.equal((await w.post('contacts', { limit: 10 })).ok, true); assert.match((await w.post('contacts')).error, /already/); await stateOf(w.b).contacts.end; const c = (await w.get('work')).contacts; assert.deepEqual([c.on, c.done, c.total, c.found], [false, 2, 2, 1]); assert.equal((await w.get(at(a))).email, 'hello@demo-site.example');
  assert.equal((await w.get(at(b))).hasBooking, 'UNKNOWN', 'a website that did not answer says nothing'); assert.equal((await w.post('score', {}, w.owner)).ok, true); await stateOf(w.b).scoring.end; const s = workOf(w.b, 'scoring'); assert.deepEqual([s.on, s.done, s.total, s.error], [false, 3, 3, null]); assert.ok((await w.get(at(a))).grade);
});

test('in the real app: old addresses, downloads, saved lists, and all of them off when Leader is off', async (t) => {
  const app = await startApp({ seed: (db) => { const put = db.prepare('INSERT INTO gmaps_leads (key,name,email,tw_grade,not_fit_at) VALUES (?,?,?,?,?)'); put.run('a/1', '=Demo "One"', 'one@demo.example', 'A', null); put.run('b', 'Demo Hidden', '', 'B', 5); } }); t.after(() => app.stop());
  const owner = await app.owner(), gita = await app.engineer(owner), json = async (p, as = owner) => (await app.req(p, { as })).json(), text = async (p, as = owner) => (await app.req(p, { as })).text();
  fs.mkdirSync(`${app.dir}/lists/demo`, { recursive: true }); fs.writeFileSync(`${app.dir}/lists/demo/2026-12.csv`, 'name,website\n"<img src=x onerror=alert(1)>",x\n');
  assert.match(await text('/admin/lists'), /demo \/ 2026-12/); assert.ok(!(await text('/admin/lists/demo/2026-12')).includes('<img src=x')); assert.match(await text('/admin/lists/demo/2026-12.csv'), /onerror/); assert.equal((await app.req('/admin/lists/demo/..%2f..%2fleads', { as: owner })).status, 404); assert.equal((await app.req('/admin/lists', { as: gita })).status, 403);
  assert.equal((await json('/api/gmaps/tw-leads')).total, 2, 'the old list shows everything'); assert.equal((await json('/api/leader/finds', gita)).total, 1);
  assert.equal((await json('/api/gmaps/tw-export.json')).length, 2); assert.equal((await json('/api/gmaps/tw-export.json?shown=1')).length, 1); assert.match(await text('/api/gmaps/export.csv'), /One/); assert.equal((await app.req('/api/gmaps/tw-export.csv', { as: gita })).status, 403);
  assert.equal((await (await app.req('/api/ingest', { as: owner, method: 'POST', body: { rows: [{ source_url: 'https://demo.example' }] } })).json()).pending, 1); assert.equal((await json('/api/rows')).rows.length, 1);
  assert.equal((await app.req('/tools/leader/screen.mjs', { as: gita })).status, 200); const menu = await json('/api/base/me', gita).catch(() => null); if (menu?.menu) assert.ok(menu.menu.some(m => m.id === 'leader' && !m.old));
  app.open(db => db.prepare(`INSERT INTO settings (key,value_json) VALUES ('toolsOff','["leader"]') ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json`).run());
  for (const p of ['/api/gmaps/tw-leads', '/api/gmaps/tw-export.csv', '/api/rows', '/admin/lists', '/api/leader/new']) assert.match(await text(p), /Leader is switched off/, p);
});

test('someone who is lost, stopped or already written to gets no first email through a second find with the same address', async () => {
  const ready = (w) => { w.O.setSetting('identity', { senderName: 'Olive', legalName: 'Sample Media', address: 'Demo Road 1' }); w.O.setSetting('inbox', { lastOkAt: w.clock.t }); w.O.setSetting('sending', { live: true, liveSince: w.clock.t }); };
  for (const change of [(w, id) => w.b.customers.setStatus(id, RAJ, 'lost', w.owner), (w, id) => w.b.customers.stopEmails(id, RAJ, 'They asked', w.owner)]) {
    const w = office(), first = w.find({ email: 'same@demo.example', phone: '90000 12121' }), { customerId } = await w.post(`${at(first)}/keep`); change(w, customerId);
    const second = w.find({ email: 'Same@demo.example', phone: '90000 34343' }), draft = w.message(second, { status: 'approved', sent_at: null }); ready(w); assert.ok(![...newFinds(w.O)].some(f => f.key === second), 'Claude is not offered them');
    const k = await w.post(`${at(second)}/keep`, { asNew: true }); assert.ok(k.customerId, k.error); assert.ok(!w.steps().some(s => s.customerId === k.customerId), 'no step for a first email');
    const said = canSend(w.O, w.db.prepare('SELECT * FROM messages WHERE id=?').get(draft), { now: w.clock.t }); assert.equal(said.ok, false); assert.equal(said.final, true, said.reason);
  }
  const w = office(), one = w.find({ email: 'wrote@demo.example', phone: '90000 12121' }); w.message(one, { status: 'sent' }); const two = w.find({ email: 'wrote@demo.example', phone: '90000 34343' }), k = await w.post(`${at(two)}/keep`, { asNew: true });
  assert.ok(k.customerId, k.error); assert.ok(!w.steps().some(s => s.customerId === k.customerId));
});
test('Not a fit takes a waiting draft away, and Undo brings it back', async () => {
  const w = office(), key = w.find(), id = w.message(key, { status: 'draft', sent_at: null }), state = () => w.db.prepare('SELECT status FROM messages WHERE id=?').get(id).status, r = await w.post(`${at(key)}/no`);
  assert.equal(state(), 'skipped'); assert.equal(w.undo(r.undo).ok, true); assert.equal(state(), 'draft'); assert.equal(w.row(key).not_fit_at, null);
});
test('Never contact is judged the same in the list, on the find and by Keep, also for a WhatsApp number', async () => {
  const w = office(), key = w.find({ phone: '90000 11112', email: 'ok@demo.example', whatsapp: 'https://wa.me/919000022223' }); w.b.dnc.block(w.add({ phone: '90000 22223' }).id, 'They asked', w.owner);
  assert.equal((await w.get('new')).total, 0); assert.equal((await w.get('finds')).rows[0].never, true); assert.equal((await w.get(at(key))).never, true);
  const other = w.add({ name: 'Demo Other' }).id; for (const body of [{}, { asNew: true }, { customerId: other }]) assert.match((await w.post(`${at(key)}/keep`, body)).error, /Never contact/); assert.equal(w.of('leader', key), null);
});
test('Mailer follows the same rule: no first email, approval or sending when only their WhatsApp number is blocked', async () => {
  const w = office(), chat = 'https://wa.me/919000022223', key = w.find({ email: 'ok@demo.example', whatsapp: chat }), drafted = w.find({ email: 'two@demo.example', whatsapp: chat }), id = w.message(drafted, { status: 'draft', sent_at: null }), gone = w.find({ email: 'three@demo.example', whatsapp: chat }); w.message(gone, { test: 1 });
  assert.deepEqual(listEmails(w.b, 'write').rows.map(r => r.key).sort(), [key, gone].sort()); assert.equal(followupsDue(w.b, w.clock.t + 30 * 86_400_000).length, 1); w.b.dnc.block(w.add({ phone: '90000 22223' }).id, 'They asked', w.owner);
  assert.equal(listEmails(w.b, 'write').rows.length, 0); assert.match(openDraft(w.b, key, w.gita).error, /do-not-contact/); assert.match(approve(w.b, id, w.gita).error, /do-not-contact/); assert.equal(followupsDue(w.b, w.clock.t + 30 * 86_400_000).length, 0);
  w.db.prepare(`UPDATE messages SET status='approved', approved_by=1, approved_at=? WHERE id=?`).run(w.clock.t, id); assert.equal(canSend(w.b, w.db.prepare('SELECT * FROM messages WHERE id=?').get(id)).ok, false);
});
test('hiding one find with a draft leaves the other find of that address in Mailer, and Put back returns the first', async () => {
  const w = office(), a = w.find({ email: 'same@demo.example', tw_score: 9 }), b = w.find({ email: 'same@demo.example', tw_score: 1 }), list = () => listEmails(w.b, 'write').rows.map(r => r.key); w.message(a, { status: 'draft', sent_at: null }); assert.deepEqual(list(), []);
  await w.post(`${at(a)}/no`); assert.deepEqual(list(), [b]); await w.post(`${at(a)}/back`); assert.equal(list().length, 1);
});
test('Keep cannot join a find to someone only Prospector knows, and an odd website does not stop it', async () => {
  const w = office(), secret = w.add({ name: 'Demo Private', email: 'p@private.example', tool: 'prospector' }).id, key = w.find({ website: 'not a website' });
  assert.match((await w.post(`${at(key)}/keep`, { customerId: secret })).error, /find that customer/); const r = await w.post(`${at(key)}/keep`); assert.ok(r.customerId, r.error); assert.equal(w.b.customers.get(r.customerId, w.gita).website, null);
});
test('the New filter shows drafted ones too, and a page far too high is empty, not an error', async () => {
  const w = office(); w.find({ outreach_status: 'drafted' }); assert.equal((await w.get('finds?status=new')).total, 1); const r = await w.get('finds?offset=1e99'); assert.equal(r.code, undefined); assert.equal(r.rows.length, 0);
});
test('a find shows its social accounts, without share buttons, and never says none when that is all we saved', async () => {
  const w = office(), read = (d) => w.get(at(w.find(d))), social = (o, has_social = 'YES') => ({ socials_json: JSON.stringify(o), has_social });
  let f = await read(social({ facebook: ['https://www.facebook.com/tr'], instagram: ['https://www.instagram.com/demodental/'], whatsapp: ['https://wa.me/919000012345'] })); assert.deepEqual(f.socials, [{ name: 'instagram', url: 'https://instagram.com/demodental' }]); assert.equal(f.hasSocial, 'YES');
  f = await read(social({ facebook: ['https://www.facebook.com/tr'] })); assert.deepEqual(f.socials, []); assert.equal(f.hasSocial, 'UNKNOWN');
  assert.deepEqual((await read({ website: 'https://www.instagram.com/demodental', socials_json: '{}' })).socials, [{ name: 'instagram', url: 'https://instagram.com/demodental' }], 'their website is their account');
  assert.equal((await read(social({ whatsapp: ['https://wa.me/919000012345'] }))).hasSocial, 'NO', 'their website was read, and shows only WhatsApp');
  assert.equal((await read(social({}, 'NO'))).hasSocial, 'NO'); assert.equal((await read(social({}, 'UNKNOWN'))).hasSocial, 'UNKNOWN'); assert.equal((await read({ socials_json: 'odd', has_social: null })).hasSocial, 'UNKNOWN');
});
test('a find with a directory as its website does not show the accounts of that directory', async () => {
  const w = office(), read = (website, socials, has_social) => w.get(at(w.find({ website, socials_json: JSON.stringify(socials), has_social }))).then(f => [f.socials.length, f.hasSocial]);
  assert.deepEqual(await read('https://www.practo.com/demo', { facebook: ['https://facebook.com/practo'] }, 'YES'), [0, 'UNKNOWN']); assert.deepEqual(await read('https://www.facebook.com/share/1AbC/', {}, 'NO'), [0, 'UNKNOWN']);
});
