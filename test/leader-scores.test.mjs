// The scores of each brand as they are saved, the labels, and the lists once the owner switched them on. Invented businesses only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BEST, FITS, labelsOf, scoresOn } from '../base/lead-scores.mjs';
import { allTools, makeTools } from '../base/tools.mjs';
import { stateOf } from '../tools/leader/db.mjs';
import { toCSV } from '../tools/leader/export.mjs';
import { select, withScores } from '../tools/leader/finds.mjs';
import { nightly, scoreAll, scoreSome } from '../tools/leader/scores.mjs';
import { makeOffice, MEET, RAJ } from './helpers/base.mjs';

const { found } = await allTools(), DAY = 86400_000;
function office(outside = {}) {
  const w = makeOffice(), tools = makeTools({ O: w.O, found, now: w.clock.now, outside: { web: { fetchText: async () => null, fetchStatus: async () => 0 }, google: { ready: async () => false, runCell: async () => [] }, ...outside }, log: (...a) => { throw new Error(a.join(' ')); } });
  const call = async (method, path, body = {}, user = w.owner) => { const r = await tools.answer(user, method, new URL('http://x/api/leader/' + path), async () => JSON.stringify(body)); return r?.code === 200 ? r.data : { ...r?.data, code: r?.code }; };
  const get = (path, user) => call('GET', path, {}, user), post = (path, body, user) => call('POST', path, body, user), at = (key) => `finds/${encodeURIComponent(key)}`;
  const find = (key, d = {}) => w.lead({ key, name: 'Demo ' + key, category: 'Dentist', locality: 'Sadar', rating: 4.6, review_count: 100, has_booking: 'UNKNOWN', last_seen: w.clock.t, ...d });
  const seen = (key, ago, count, d = {}) => w.db.prepare('INSERT INTO review_counts (key,day,count,stars,by_star,newest) VALUES (?,?,?,?,?,?)').run(key, w.clock.t - ago * DAY, count, 4.6, d.by_star ? JSON.stringify(d.by_star) : null, d.newest ?? null);
  const row = (key, brand) => { const r = w.db.prepare('SELECT * FROM lead_scores WHERE key=? AND brand_id=?').get(key, brand); return r && { ...r, parts: JSON.parse(r.parts_json) }; }, label = (key) => labelsOf(w.O, [key]).get(key)?.label;
  // six dentists, so each has five others to compare with
  const street = () => { for (const k of ['a', 'b', 'c', 'd', 'e', 'f']) { find(k); seen(k, 90, 90); seen(k, 0, 100, { by_star: { 1: 1, 2: 0, 3: 0, 4: 0, 5: 99 }, newest: w.clock.t - DAY }); } };
  return { ...w, tools, call, get, post, at, find, seen, row, label, street, undo: (token, user = w.owner) => w.b.undo.back(token, user) };
}
const part = (r, id) => { const p = r.parts.find(x => x.id === id); return [p.got, p.of]; };

test('a find is scored for each brand, against the others and not itself', () => {
  const w = office(); w.street(); w.db.exec(`UPDATE gmaps_leads SET review_count=300 WHERE key='a'`); scoreSome(w.b, ['a', 'b']);
  assert.deepEqual(part(w.row('a', RAJ), 'demand'), [20, 20], '300 against five times 100'); assert.deepEqual(part(w.row('a', RAJ), 'growth'), [10, 10]); assert.deepEqual(part(w.row('a', RAJ), 'bad'), [7, 7]); assert.equal(w.row('a', RAJ).at, w.clock.t);
  assert.deepEqual([part(w.row('a', RAJ), 'need'), part(w.row('a', MEET), 'need')], [[25, 25], [18, 25]]); assert.equal(w.row('c', RAJ), undefined, 'only those asked for');
  w.find('g', { category: 'Gym' }); w.find('h', { locality: 'Civil Lines' }); scoreSome(w.b, ['g', 'h']); assert.deepEqual(part(w.row('g', RAJ), 'demand'), [0, 0], 'no other gym'); assert.deepEqual(part(w.row('h', RAJ), 'demand'), [10, 20], 'then the city');
});
test('all of them, once a night, and people who are no finds are left out', async () => {
  const w = office(); w.street(); w.find('customer:9'); await nightly(w.b); assert.equal(w.count('lead_scores'), 12); w.db.exec('DELETE FROM lead_scores'); await nightly(w.b); assert.equal(w.count('lead_scores'), 0); w.clock.add(DAY); await nightly(w.b); assert.equal(w.count('lead_scores'), 12);
  w.db.exec(`DELETE FROM gmaps_leads WHERE key='a'`); assert.equal(w.count('lead_scores'), 10, 'they go with the find');
});
test('the label follows the limits, and what a person chose stands above every score', async () => {
  const w = office(); w.street(); w.find('shop', { category: 'Restaurant' }); await scoreAll(w.b); assert.deepEqual(w.label('a'), [RAJ, MEET], 'the higher score first'); assert.equal((await w.post('scores/limit', { brandId: MEET, from: 95 })).ok, true); assert.deepEqual(w.label('a'), [RAJ]);
  for (const bad of [{ brandId: MEET, from: 0 }, { brandId: MEET, from: 101 }, { brandId: MEET, from: '6x' }, { brandId: 9, from: 60 }]) assert.ok((await w.post('scores/limit', bad)).error); assert.equal((await w.post('scores/limit', { brandId: MEET, from: 60 }, w.gita)).code, 403);
  const r = await w.post(w.at('a') + '/label', { brands: [MEET] }, w.gita); assert.equal(r.ok, true); assert.deepEqual(w.label('a'), [MEET]); await scoreAll(w.b); assert.deepEqual(w.label('a'), [MEET]); assert.equal(labelsOf(w.O, ['a']).get('a').by, 'person');
  assert.equal(w.undo(r.undo, w.gita).ok, true); assert.deepEqual(w.label('a'), [RAJ]);
  await w.post(w.at('shop') + '/label', { brands: [MEET] }); assert.deepEqual(w.label('shop'), [MEET], 'a person may'); const none = await w.post(w.at('a') + '/label', { brands: [] }); assert.deepEqual(w.label('a'), []); const back = await w.post(w.at('a') + '/label', { brands: null }); assert.deepEqual(w.label('a'), [RAJ]);
  assert.ok(w.undo(none.undo).error, 'changed again since'); assert.equal(w.undo(back.undo).ok, true); assert.deepEqual(w.label('a'), []); assert.ok((await w.post(w.at('a') + '/label', { brands: [7] })).error); assert.ok((await w.post(w.at('a') + '/label', { brands: 'x' })).error); assert.ok((await w.post(w.at('zz') + '/label', { brands: [1] })).error);
  assert.deepEqual(w.db.prepare(`SELECT key FROM gmaps_leads l WHERE ${FITS(MEET)} ORDER BY key`).all().map(x => x.key), ['shop']);
});
test('60 gives the label and 59 does not. Of two equal scores the one that is needed more comes first', () => {
  const w = office(), put = w.db.prepare('INSERT INTO lead_scores (key,brand_id,score,checked,need,may,parts_json,at) VALUES (?,?,?,80,?,?,?,1)'); for (const k of ['a', 'b', 'c', 'd']) w.find(k);
  put.run('a', RAJ, 60, 5, 1, '[]'); put.run('a', MEET, 59, 5, 1, '[]'); put.run('b', RAJ, 70, 5, 1, '[]'); put.run('b', MEET, 70, 18, 1, '[]'); put.run('c', RAJ, 70, 5, 1, '[]'); put.run('c', MEET, 70, 5, 1, '[]'); put.run('d', RAJ, 61, 5, 1, '[]'); put.run('d', MEET, 99, 5, 0, '[]');
  assert.deepEqual([w.label('a'), w.label('b'), w.label('c'), w.label('d')], [[RAJ], [MEET, RAJ], [RAJ, MEET], [RAJ]]); const fits = (id) => w.db.prepare(`SELECT key FROM gmaps_leads l WHERE ${FITS(id)} ORDER BY key`).all().map(x => x.key).join(''); assert.equal(fits(RAJ), 'abcd'); assert.equal(fits(MEET), 'bc');
  assert.deepEqual(w.db.prepare(`SELECT key FROM gmaps_leads l ORDER BY ${BEST} DESC, key`).all().map(x => x.key), ['b', 'c', 'd', 'a'], 'a score that gives no label does not lift a find');
});
test('a run that was stopped is done again. The old page keeps its order', async () => {
  const w = office(); w.street(); w.b.setSetting('toolsOff', ['leader']); await nightly(w.b); assert.equal(w.count('lead_scores'), 0); w.b.setSetting('toolsOff', []); await nightly(w.b); assert.equal(w.count('lead_scores'), 12);
  w.db.exec(`UPDATE gmaps_leads SET tw_score=99 WHERE key='c'; UPDATE gmaps_leads SET review_count=400 WHERE key='e'`); await scoreAll(w.b); await w.post('scores/use', { on: true }); assert.equal(select(w.b, {}).rows[0].key, 'e'); assert.equal(select(w.b, {}, { old: true }).rows[0].key, 'c');
});
test('the status of a find that was kept for another brand is changed at the customer', async () => {
  const w = office(); w.street(); await scoreAll(w.b); await w.post('scores/use', { on: true }); await w.post(w.at('a') + '/label', { brands: [MEET] }); const { customerId } = await w.post(w.at('a') + '/keep'); assert.equal((await w.get(w.at('a'))).statusAtCustomer, true); assert.equal((await w.get(w.at('b'))).statusAtCustomer, false);
  assert.match((await w.post(w.at('a') + '/save', { status: 'won' })).error, /customer/); assert.equal((await w.post(w.at('a') + '/save', { notes: 'Nice people' })).ok, true); const c = w.b.customers.get(customerId, w.owner); assert.equal(c.brands[RAJ].status, 'new'); assert.equal(w.db.prepare('SELECT COUNT(*) n FROM customer_brands WHERE customer_id=? AND brand_id=1').get(customerId).n, 0);
});
test('until the owner switches them on, nothing changes. Only the owner sees the comparison', async () => {
  const w = office(); w.street(); w.db.exec(`UPDATE gmaps_leads SET tw_score=99 WHERE key='c'; UPDATE gmaps_leads SET email='', review_count=400 WHERE key='e'`); await scoreAll(w.b); const before = await w.get('new');
  assert.equal(before.rows[0].key, 'c'); assert.equal(before.rows[0].scores, undefined); assert.equal((await w.get(w.at('a'))).scores, undefined); assert.equal((await w.get('scores', w.gita)).code, 403); assert.equal((await w.post('scores/use', { on: true }, w.gita)).code, 403);
  const c = await w.get('scores'); assert.equal(c.on, false); assert.equal(c.total, 6); assert.deepEqual(c.brands.map(x => [x.id, x.from]), [[RAJ, 60], [MEET, 60]]); assert.deepEqual(c.lists, { [RAJ]: { all: 0, email: 0 }, [MEET]: { all: 0, email: 0 }, both: { all: 6, email: 5 }, none: { all: 0, email: 0 }, unknown: { all: 0, email: 0 } });
  assert.equal(c.now[0].key, 'c'); assert.equal(c.next[0].key, 'e'); assert.equal(c.next[0].was > 1, true); assert.equal(c.next[0].place, 1); assert.deepEqual(Object.keys(c.next[0].scores), ['1', '2']);
  assert.equal((await w.post('scores/use', { on: true })).ok, true); assert.equal(scoresOn(w.O), true); assert.equal((await w.get('new')).rows[0].key, 'e'); assert.equal((await w.post('scores/use', { on: false })).ok, true); assert.deepEqual(await w.get('new'), before);
});
test('switched on: order, filters, both scores with their parts, and the counts', async () => {
  const w = office(); w.street(); w.find('shop', { category: 'Restaurant', email: '' }); w.db.exec(`UPDATE gmaps_leads SET review_count=300 WHERE key='d'`); await scoreAll(w.b); await w.post('scores/use', { on: true });
  const keys = async (q) => (await w.get('finds?' + q)).rows.map(r => r.key); assert.equal((await keys(''))[0], 'd'); assert.equal((await keys('')).at(-1), 'shop'); assert.deepEqual(await keys(`brand=${MEET}&q=Demo%20d`), ['d']); assert.equal((await keys('brand=both')).length, 6); assert.deepEqual(await keys('brand=none'), ['shop']);
  assert.deepEqual(await keys('email=0'), ['shop']); assert.equal((await keys('email=1')).length, 6); assert.deepEqual(await keys('min=95'), ['d']); assert.equal((await keys('brand=9;DROP')).length, 0); assert.equal((await keys('min=x')).length, 7);
  const f = await w.get(w.at('d')); assert.deepEqual(f.label, [RAJ, MEET]); assert.equal(f.labelBy, 'score'); assert.equal(f.scores[0].brandId, RAJ); assert.ok(f.scores[0].score > f.scores[1].score); assert.equal(f.scores[0].parts.length, 9); assert.equal(f.scores[0].checked, 90);
  const c = await w.get('counts'); assert.equal(c.scores, true); assert.deepEqual(c.labels, { [RAJ]: 0, [MEET]: 0, both: 6, none: 1 }); assert.equal((await w.get(w.at('shop'))).scores[0].score, null);
});
test('Keep makes a customer for the brand of the label. Only a brand with a list of first emails gets an email step', async () => {
  const w = office(); w.street(); await scoreAll(w.b); await w.post('scores/use', { on: true }); const steps = () => w.b.next.open({ tool: 'mailer', user: w.owner }).filter(s => s.type === 'email');
  await w.post(w.at('a') + '/label', { brands: [MEET] }); let r = await w.post(w.at('a') + '/keep'); assert.equal(r.said, 'Kept as a customer'); assert.equal(steps().length, 0); const brands = () => w.db.prepare('SELECT brand_id b FROM customer_brands WHERE customer_id=?').all(r.customerId).map(x => x.b); assert.deepEqual(brands(), [MEET]);
  r = await w.post(w.at('b') + '/keep'); assert.equal(r.said, 'Kept. Mailer has the first email'); assert.deepEqual(brands(), [RAJ]); assert.equal(steps().length, 1);
});
test('a search scores what it touched, and a new website address is judged again', async () => {
  const w = office({ google: { ready: async () => true, runCell: async (cell) => [{ key: 'g1', job_id: cell.job_id, name: 'Demo New', maps_url: '', place_id: 'g1', cid: '', address: '', locality: 'Sadar', lat: null, lng: null, phone: '919000077777', website: '', category: 'Dentist', rating: 4.6, review_count: 100, hours_json: '{}', description: '', services_json: '[]', doctor_name: '', socials_json: '{}', email: '', booking_link: '', whatsapp: '', branch_count: 1, areas_json: '{}', queries_json: '{}', found_count: 1, first_seen: 1, last_seen: 1, ts: 1 }] } });
  w.street(); await w.post('searches', { city: 'Sample City', areas: ['Sadar'], kinds: ['Dentist'], most: 5 }); await stateOf(w.b).end; assert.ok(w.row('g1', RAJ)); assert.equal(w.row('a', RAJ), undefined);
  w.db.exec(`UPDATE gmaps_leads SET has_booking='NO', has_social='NO', socials_json='{"facebook":["https://facebook.com/old"]}', website='https://demo-old.example', audit_json='{"web":{"dead":true},"geo":{}}', audit_status='ok' WHERE key='a'`); w.db.prepare(`INSERT INTO site_checks (key,website,state) VALUES ('a','https://demo-old.example','person')`).run(); scoreSome(w.b, ['a']); assert.deepEqual(part(w.row('a', RAJ), 'need'), [22, 25]);
  const r = await w.post('sites/a/address', { website: 'https://demo-new.example' }); assert.equal(r.ok, true); assert.deepEqual(part(w.row('a', RAJ), 'need'), [0, 0], 'nobody read the new one yet'); assert.deepEqual([part(w.row('a', MEET), 'need'), part(w.row('a', RAJ), 'social')], [[0, 0], [0, 0]]); assert.equal(w.undo(r.undo).ok, true); assert.deepEqual(part(w.row('a', RAJ), 'need'), [22, 25]); assert.deepEqual(part(w.row('a', MEET), 'need'), [18, 25]); assert.match(w.db.prepare(`SELECT socials_json s FROM gmaps_leads WHERE key='a'`).get().s, /old/);
});
test('a download has the label, both scores and the accounts, and only once they are switched on', async () => {
  const w = office(); w.street(); w.db.exec(`UPDATE gmaps_leads SET website='https://www.instagram.com/demoa' WHERE key='a'`); await scoreAll(w.b); const rows = () => withScores(w.b, w.db.prepare(`SELECT * FROM gmaps_leads WHERE key='a'`).all()), head = () => toCSV(rows(), false, 'timewheel').split('\n')[0];
  assert.doesNotMatch(head(), /label/); await w.post('scores/use', { on: true }); assert.match(head(), /,label,score_[^,]+,score_[^,]+,social_accounts$/); assert.match(toCSV(rows(), false, 'timewheel').split('\n')[1], /"\d+","\d+","https:\/\/instagram\.com\/demoa"$/);
});
test('ten thousand finds take seconds, and the app answers meanwhile', async () => {
  const w = office(), put = w.db.prepare('INSERT INTO gmaps_leads (key,name,category,locality,review_count,rating,email) VALUES (?,?,?,?,?,4.4,?)'); w.db.exec('BEGIN'); for (let i = 0; i < 10_000; i++) put.run('k' + i, 'Demo ' + i, ['Dentist', 'Gym', 'Restaurant', 'Lawyer'][i % 4], 'Area ' + i % 20, i % 300, i % 3 ? '' : `a${i}@demo.example`); w.db.exec('COMMIT');
  let longest = 0, last = performance.now(), on = true; const watch = (async () => { while (on) { await new Promise(r => setImmediate(r)); const now = performance.now(); longest = Math.max(longest, now - last); last = now; } })();
  const at = performance.now(); await scoreAll(w.b); on = false; await watch; const ms = performance.now() - at; assert.equal(w.count('lead_scores'), 20_000); assert.ok(ms < 15_000, `${ms}`); assert.ok(longest < 1500, `blocked for ${longest}`);
  await w.post('scores/use', { on: true }); const t = performance.now(); await w.get('finds?brand=1'); await w.get('counts'); await w.get('scores'); const list = performance.now() - t; assert.ok(list < 3000, `lists ${list}`); console.error(`# score ${Math.round(ms)} ms, longest ${Math.round(longest)}, lists ${Math.round(list)}`);
});
