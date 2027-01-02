// What Creater knows about each brand: where it starts, when it may work, which addresses are its own, and that our own phone and email become marks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nextShift, shiftNow } from '../base/agents/rules.mjs';
import { about, mask, pageOf, saveAbout, saveShift, sayRight, shiftsOf, switchBrand, unmask } from '../tools/creater/brands.mjs';
import { makeOffice } from './helpers/base.mjs';
import { ABOUT, site, studio } from './helpers/creater.mjs';

const DAYS = [0, 3, 4, 5, 6], MORNING = { days: DAYS, from: 600, to: 750, runs: 8, checks: 3 }, AFTERNOON = { ...MORNING, from: 900, to: 1050 }, OWN = { phones: ['+91 90000 12345'], emails: ['hello@one.example'] };
const TOGETHER = "The two brands can't work at the same time.";
// An office where nothing of Creater was saved yet
function office() {
  const w = makeOffice(), lines = () => w.db.prepare('SELECT * FROM creater_brands ORDER BY brand_id').all().map(r => ({ ...r })), logged = () => w.db.prepare(`SELECT action FROM activity WHERE action LIKE 'creater%' ORDER BY id`).all().map(r => r.action);
  const save = (id, body, user = w.owner) => saveAbout(w.b, id, body, user), words = (id, d) => save(id, { about: d }), fill = (id, name, more) => { const a = ABOUT(name); return save(id, { ...a, ...more }); };
  const third = () => Number(w.db.prepare(`INSERT INTO brands (name,profile_json) VALUES ('Sample Brand','{}')`).run().lastInsertRowid);
  return { ...w, lines, logged, save, words, fill, third };
}
const ok = (r) => { assert.equal(r.error, undefined); assert.equal(r.ok, true); assert.ok(r.said); return r; };
const no = (r, re, box) => { assert.match(r.error ?? 'nothing was refused', re); assert.equal(r.ok, undefined); if (box) assert.equal(r.box, box); };

// ---------- where it starts ----------
test('a brand starts with what the older tools know about it, and looking writes nothing', () => {
  const w = office(); w.O.setSetting('services', 'Sample websites'); w.O.setSetting('voice', 'Sample voice'); w.O.setSetting('proof', 'Sample proof'); const { posts, facts, rules } = w.b.brands.get(2);
  const one = about(w.b, 1), two = about(w.b, 2);
  assert.deepEqual(one, { brandId: 1, name: w.b.brands.get(1).name, website: '', only: [], leave: [], about: { who: '', sells: 'Sample websites', truths: 'Sample proof', voice: 'Sample voice', competitors: '', aims: '', rules: '', phones: [], emails: [] },
    rightAt: null, on: false, shift: AFTERNOON, missing: ['website', 'who'] });
  assert.equal(two.website, `https://${posts.site}`); assert.ok(facts && rules); assert.equal(two.about.truths, facts); assert.equal(two.about.rules, rules); assert.deepEqual(two.shift, MORNING); assert.deepEqual(two.missing, ['who', 'sells', 'voice']);
  assert.deepEqual(shiftsOf(w.b), []); assert.deepEqual(w.lines(), []); assert.equal(about(w.b, 99), null); assert.equal(about(w.b, undefined), null);
});
test('what the older tools hold may be odd: it is never a broken address or a wrong type', () => {
  const w = office(), put = (site) => w.db.prepare(`UPDATE brands SET profile_json=json_set(profile_json,'$.posts.site',json(?)) WHERE id=2`).run(JSON.stringify(site));
  for (const [x, is] of [['two.example', 'https://two.example'], ['https://two.example/', 'https://two.example'], ['http://two.example', ''], ['not a site', ''], ['two.example/blog', ''], [7, ''], [null, ''], [{ a: 1 }, '']]) { put(x); assert.equal(about(w.b, 2).website, is, JSON.stringify(x)); }
  w.O.setSetting('services', { a: 1 }); assert.equal(about(w.b, 1).about.sells, '');
});
test('what was saved stays, also when an older tool changes its words later', () => {
  const w = office(); w.O.setSetting('voice', 'Sample voice'); ok(w.fill(1, 'one', { about: { who: 'Sample people', sells: 'x', truths: 'y' } })); w.O.setSetting('voice', 'Other voice'); assert.equal(about(w.b, 1).about.voice, 'Sample voice');
  const v = office(); v.O.setSetting('voice', 'Sample voice'); ok(saveShift(v.b, 1, AFTERNOON, v.owner)); v.O.setSetting('voice', 'Other voice'); assert.equal(about(v.b, 1).about.voice, 'Other voice', 'only its hours were saved');
});

// ---------- saving ----------
test('saving keeps what is not in the body, and gives back what was typed', () => {
  const w = office(), a = ABOUT('one'); ok(w.save(1, { ...a, only: ['/blog', ' /blog ', '/help/'] })); const now = about(w.b, 1);
  assert.deepEqual([now.website, now.only, now.leave, now.about, now.missing], ['https://one.example', ['/blog', '/help/'], ['/app'], a.about, []]);
  ok(w.words(1, { voice: '  Line one\r\nLine two  ' })); const next = about(w.b, 1); assert.deepEqual({ ...next, about: { ...next.about, voice: '' } }, { ...now, about: { ...now.about, voice: '' } }); assert.equal(next.about.voice, 'Line one\nLine two');
  ok(w.save(1, { only: [], about: { voice: '', phones: [] } })); assert.deepEqual([about(w.b, 1).only, about(w.b, 1).about.voice, about(w.b, 1).about.phones, about(w.b, 1).missing], [[], '', [], ['voice']]);
  ok(w.save(1, { secret: 'x', about: { secret: 'x' } })); assert.doesNotMatch(JSON.stringify([about(w.b, 1), w.lines()]), /secret/); assert.equal(w.logged().length, 4);
});
test('a body may hold anything, and nothing wrong is saved', () => {
  const w = office(); ok(w.fill(1, 'one')); const before = w.lines(), log = w.logged().length;
  for (const x of [null, undefined, 'x', 7, [], [1]]) no(w.save(1, x), /Load this page again/); for (const x of ['x', 7, []]) no(w.save(1, { about: x }), /Load this page again/);
  for (const k of ['who', 'sells', 'truths', 'voice', 'competitors', 'aims', 'rules']) { for (const x of [7, {}, ['a'], true]) no(w.words(1, { [k]: x }), /words/, k); no(w.words(1, { [k]: 'a'.repeat(5001) }), /5,000/, k); }
  for (const k of ['phones', 'emails']) for (const x of ['90000 12345', {}, [7], [null], [['x']]]) no(w.words(1, { [k]: x }), /./, k); for (const k of ['only', 'leave']) for (const x of ['/app', {}, [7], [null]]) no(w.save(1, { [k]: x }), /./, k);
  for (const x of [7, {}, ['https://one.example'], true]) no(w.save(1, { website: x }), /whole address/, 'website');
  assert.deepEqual(w.lines(), before); assert.equal(w.logged().length, log); ok(w.words(1, { who: 'a'.repeat(5000) }));
});
test('at most three aims, one on each line', () => {
  const w = office(); no(w.words(1, { aims: 'One\nTwo\nThree\nFour' }), /three/, 'aims'); ok(w.words(1, { aims: ' One \n\n Two\r\n\r\nThree\n' })); assert.equal(about(w.b, 1).about.aims, 'One\nTwo\nThree');
});
test('a website is https, whole, and its own', () => {
  const w = office();
  for (const x of ['one.example', 'http://one.example', 'https://one.example/blog', 'https://one.example/?a=1', 'https://one.example/#a', 'https://asha@one.example', 'https://:x@one.example', 'https://one.example:8443', 'https://localhost', 'https://127.0.0.1', 'https://[::1]', 'https://one .example', 'https:\\\\one.example', 'https://', 'javascript:alert(1)', 'https://one.example\nhttps://two.example', `https://${'a'.repeat(300)}.example`])
    no(w.save(1, { website: x }), /whole address/, 'website');
  for (const x of ['https://instagram.com', 'https://github.com', 'https://sites.google.com', 'https://linktr.ee']) no(w.save(1, { website: x }), /of your own/, 'website'); assert.deepEqual(w.lines(), []);
  for (const [x, is] of [[' https://One.Example/ ', 'https://one.example'], ['https://www.one.example', 'https://www.one.example'], ['https://one.example.', 'https://one.example'], ['', '']]) { ok(w.save(1, { website: x })); assert.equal(about(w.b, 1).website, is); }
});
test('two brands never have the same website', () => {
  const w = office(), starting = about(w.b, 2).website; for (const x of [starting, starting.replace('://', '://www.')]) no(w.save(1, { website: x }), /Another brand/, 'website'); // the other one wasn't saved yet
  ok(w.fill(1, 'one')); for (const x of ['https://one.example', 'https://www.one.example', 'https://ONE.example.']) no(w.save(2, { website: x }), /Another brand/, 'website');
  ok(w.save(2, { website: 'https://blog.one.example' })); assert.equal(pageOf(about(w.b, 1), 'https://blog.one.example/a'), null); assert.equal(pageOf(about(w.b, 2), 'https://one.example/a'), null); // neither takes an address of the other
  ok(w.save(1, { website: '' })); ok(w.save(2, { website: '' })); ok(w.save(1, { website: 'https://one.example' }));
});
test('a website that became the same later is refused when the owner says "This is right"', () => {
  const w = office(); ok(w.fill(1, 'one')); w.db.prepare(`UPDATE brands SET profile_json=json_set(profile_json,'$.posts.site','www.one.example') WHERE id=2`).run(); const { website, ...rest } = ABOUT('two');
  w.db.prepare(`INSERT INTO creater_brands (brand_id,about_json) VALUES (2,?)`).run(JSON.stringify(rest.about)); assert.deepEqual(about(w.b, 2).missing, []); no(sayRight(w.b, 2, w.owner), /Another brand/, 'website'); assert.equal(about(w.b, 2).rightAt, null);
});
test('the other words can be changed while another brand has the same website', () => {
  const w = office(); ok(w.fill(1, 'one')); w.db.prepare(`UPDATE brands SET profile_json=json_set(profile_json,'$.posts.site','one.example') WHERE id=2`).run(); ok(w.words(2, { voice: 'Short' })); ok(w.save(2, { website: 'https://one.example', about: { voice: 'Plain' } })); assert.equal(about(w.b, 2).about.voice, 'Plain');
  no(w.save(2, { website: 'https://www.one.example' }), /Another brand/, 'website'); ok(w.words(2, { who: 'x', sells: 'x' })); no(sayRight(w.b, 2, w.owner), /Another brand/, 'website');
});
test('parts of a website are paths, and something is left to look after', () => {
  const w = office(); for (const k of ['only', 'leave']) { for (const x of ['app', 'https://one.example/app', '/app/*', '/a b', '/app?x=1', '/app#x', '\\app', '/' + 'a'.repeat(300)]) no(w.save(1, { [k]: [x] }), /such as \/app/, k); no(w.save(1, { [k]: Array.from({ length: 51 }, (_, i) => '/a' + i) }), /50/, k); }
  for (const d of [{ leave: ['/'] }, { leave: ['/a/..'] }, { only: ['/blog/old', '/app'], leave: ['/blog', '/app'] }]) no(w.save(1, d), /nothing/, 'leave'); ok(w.save(1, { only: ['/blog'], leave: ['/blog/old', ' '] })); assert.deepEqual(about(w.b, 1).leave, ['/blog/old']);
});
test('our own phones and emails are whole ones, each once', () => {
  const w = office(); for (const x of ['12345', 'call us', '90000 12345 or 90000 12346', '90000 12345, 90000 12346', '+91 90000 12345 90000 12346']) no(w.words(1, { phones: [x] }), /phone/, 'phones'); for (const x of ['hello', 'hello@one', 'a@one.example, b@one.example', 'Asha <a@one.example>']) no(w.words(1, { emails: [x] }), /email/, 'emails');
  ok(w.words(1, { phones: [' +91 90000  12345 ', '090000-12345', '', '९०००० १२३४६', '(0712) 223-4567', '1800 123 4567'], emails: ['Hello@One.example', 'hello@one.example', 'b@one.example'] }));
  assert.deepEqual([about(w.b, 1).about.phones, about(w.b, 1).about.emails], [['+91 90000  12345', '९०००० १२३४६', '(0712) 223-4567', '1800 123 4567'], ['Hello@One.example', 'b@one.example']]);
  no(w.words(1, { phones: Array.from({ length: 11 }, (_, i) => `90000 123${10 + i}`) }), /10/, 'phones');
});

// ---------- right, and on ----------
test('"This is right" needs every part, and keeps what the owner saw', () => {
  const w = office(); no(sayRight(w.b, 1, w.owner), /^Fill in first: website, who it is for, what we sell, what is true about us, how we sound\.$/); assert.deepEqual(w.lines(), []);
  ok(w.fill(1, 'one', { about: { ...ABOUT('one').about, truths: ' \n ' } })); no(sayRight(w.b, 1, w.owner), /^Fill in first: what is true about us\.$/); ok(w.words(1, { truths: 'Sample fact' })); ok(sayRight(w.b, 1, w.owner)); assert.equal(about(w.b, 1).rightAt, w.clock.t); assert.equal(w.lines()[0].right_by, w.owner.id);
  const at = w.clock.t; w.clock.add(5000); ok(sayRight(w.b, 1, w.owner)); assert.equal(about(w.b, 1).rightAt, at, 'a second click changes nothing');
});
test('what was called right no longer follows the older tools', () => {
  const w = office(); w.O.setSetting('voice', 'Sample voice'); const { voice, ...more } = ABOUT('one').about; w.db.prepare('INSERT INTO creater_brands (brand_id,website) VALUES (1,?)').run('https://one.example'); w.O.setSetting('services', 'Sample websites'); w.O.setSetting('proof', 'Sample proof');
  w.db.prepare('UPDATE creater_brands SET about_json=?').run(JSON.stringify(more)); ok(w.words(1, { voice: 'Typed' })); ok(sayRight(w.b, 1, w.owner)); w.O.setSetting('voice', 'Other voice'); assert.equal(about(w.b, 1).about.voice, 'Typed'); assert.ok(w.lines()[0].about_json && w.lines()[0].leave_json);
});
test('a brand has shifts only when it is right and on', () => {
  const w = office(); ok(w.fill(2, 'two')); no(switchBrand(w.b, 2, true, w.owner), /This is right/); assert.deepEqual(shiftsOf(w.b), []); ok(sayRight(w.b, 2, w.owner)); assert.deepEqual(shiftsOf(w.b), []); for (const x of [1, 'true', null, undefined]) no(switchBrand(w.b, 2, x, w.owner), /on or off/);
  ok(switchBrand(w.b, 2, true, w.owner)); assert.deepEqual(shiftsOf(w.b), [{ brandId: 2, ...MORNING }]); assert.equal(about(w.b, 2).on, true); const at = w.lines()[0].on_at; assert.equal(at, w.clock.t);
  w.clock.add(1000); const log = w.logged().length; ok(switchBrand(w.b, 2, true, w.owner)); assert.equal(w.lines()[0].on_at, at, 'a second click changes nothing'); assert.equal(w.logged().length, log);
  ok(switchBrand(w.b, 2, false, w.owner)); assert.deepEqual(shiftsOf(w.b), []); assert.ok(about(w.b, 2).rightAt); ok(switchBrand(w.b, 1, false, w.owner)); assert.equal(w.lines().length, 1, 'off already');
});
test('another website, or a part that is missing now, takes "right" and the shifts away. Other edits keep them', () => {
  const w = studio(), is = () => [!!about(w.b, 2).rightAt, about(w.b, 2).on], again = () => { ok(saveAbout(w.b, 2, ABOUT('two'), w.owner)); ok(sayRight(w.b, 2, w.owner)); ok(switchBrand(w.b, 2, true, w.owner)); assert.deepEqual(is(), [true, true]); };
  w.run('UPDATE creater_brands SET sitemap_at=5'); const read = () => w.one('SELECT sitemap_at n FROM creater_brands WHERE brand_id=2').n;
  const on = w.one('SELECT on_at n FROM creater_brands WHERE brand_id=2').n; for (const d of [{ about: { voice: 'Other' } }, { leave: ['/app', '/u'] }, { about: { aims: '', phones: [] } }, { website: 'https://two.example/' }]) { assert.equal(ok(saveAbout(w.b, 2, d, w.owner)).said, 'Saved'); assert.deepEqual(is(), [true, true]); } assert.equal(w.one('SELECT on_at n FROM creater_brands WHERE brand_id=2').n, on); assert.equal(read(), 5);
  for (const d of [{ website: 'https://www.two.example' }, { website: 'https://new.example' }, { website: '' }, { about: { who: ' ' } }, { about: { voice: '' } }]) { assert.match(ok(saveAbout(w.b, 2, d, w.owner)).said, /This is right/); assert.deepEqual(is(), [false, false], JSON.stringify(d)); if ('website' in d) assert.equal(read(), null, 'its sitemap was not read yet'); again(); w.run('UPDATE creater_brands SET sitemap_at=5'); }
  assert.deepEqual(shiftsOf(w.b).map(s => s.brandId), [1, 2]); assert.deepEqual(w.one('SELECT sitemap_at, right_by FROM creater_brands WHERE brand_id=1'), { sitemap_at: 5, right_by: 1 });
});

// ---------- the hours ----------
test('the two brands never work at the same time, on or off, saved or not', () => {
  const w = office(); no(saveShift(w.b, 2, { ...MORNING, to: 901 }, w.owner), new RegExp(`^${TOGETHER}$`)); ok(saveShift(w.b, 2, { ...MORNING, to: 900 }, w.owner)); ok(saveShift(w.b, 2, { ...AFTERNOON, days: [1, 2, 1] }, w.owner)); assert.deepEqual(about(w.b, 2).shift, { ...AFTERNOON, days: [1, 2] });
  no(saveShift(w.b, 1, { ...AFTERNOON, days: [6, 2] }, w.owner), new RegExp(`^${TOGETHER}$`)); ok(saveShift(w.b, 1, { ...MORNING, days: [6, 0, 3] }, w.owner)); assert.deepEqual(about(w.b, 1).shift.days, [0, 3, 6]); assert.equal(about(w.b, 1).on, false);
});
test('hours that are wrong are refused in plain words', () => {
  const w = office(), shift = (d) => saveShift(w.b, 2, { ...MORNING, ...d }, w.owner);
  for (const x of [[], [7], ['3'], [1.5], '3', null, 3]) no(shift({ days: x }), /day/, 'days'); for (const d of [{ to: 600 }, { to: 500 }, { to: 1441 }, { from: -1 }, { from: 600.5 }, { from: '600' }, { to: null }]) no(shift(d), /end/, 'to'); no(shift({ to: 629 }), /30 minutes/, 'to'); ok(shift({ to: 630 }));
  for (const x of [0, 31, 1.5, '8', null]) no(shift({ runs: x }), /1 to 30/, 'runs'); for (const x of [-1, 31, '3', null]) no(shift({ checks: x }), /0 to 30/, 'checks'); ok(shift({ checks: 0 })); for (const x of [null, undefined, 7, 'x', []]) no(saveShift(w.b, 2, x, w.owner), /./);
});
test('new hours count from now, so no shift of an earlier day was missed', () => {
  const w = studio(); ok(saveShift(w.b, 2, { ...MORNING, from: 540 }, w.owner)); assert.deepEqual(w.all('SELECT brand_id b, on_at t FROM creater_brands ORDER BY brand_id'), [{ b: 1, t: Date.parse('2027-01-05T12:00+05:30') }, { b: 2, t: w.clock.t }]); assert.ok(about(w.b, 2).rightAt);
  const since = w.clock.t, on = () => w.one('SELECT on_at t FROM creater_brands WHERE brand_id=2').t; w.clock.add(60_000); for (const d of [{}, { days: [6, 5, 4, 3, 0] }, { runs: 5 }, { runs: 5, checks: 1 }]) { ok(saveShift(w.b, 2, { ...MORNING, from: 540, ...d }, w.owner)); assert.equal(on(), since, 'the same hours'); } assert.equal(about(w.b, 2).shift.checks, 1);
  for (const d of [{ days: [3] }, { from: 570, days: [3] }, { from: 570, to: 780, days: [3] }]) { w.clock.add(60_000); ok(saveShift(w.b, 2, { ...MORNING, from: 540, ...d }, w.owner)); assert.equal(on(), w.clock.t); }
  ok(switchBrand(w.b, 1, false, w.owner)); ok(saveShift(w.b, 1, AFTERNOON, w.owner)); assert.equal(about(w.b, 1).on, false, 'new hours switch nothing on');
});
test('a third brand has no shift until it gets hours, and moves nobody', () => {
  const w = studio(), id = w.b.brands.all().length + 1; w.run(`INSERT INTO brands (id,name,profile_json) VALUES (?,'Sample Brand','{}')`, id); const { shift, ...rest } = about(w.b, id); assert.equal(shift, null); assert.deepEqual(rest.missing, ['website', 'who', 'sells', 'truths', 'voice']);
  ok(saveAbout(w.b, id, ABOUT('three'), w.owner)); ok(sayRight(w.b, id, w.owner)); no(switchBrand(w.b, id, true, w.owner), /hours/); no(saveShift(w.b, id, { ...MORNING, from: 740, to: 800 }, w.owner), /same time/); ok(saveShift(w.b, id, { ...MORNING, from: 750, to: 900 }, w.owner)); ok(switchBrand(w.b, id, true, w.owner));
  assert.deepEqual(shiftsOf(w.b), [{ brandId: 1, ...AFTERNOON }, { brandId: 2, ...MORNING }, { brandId: id, ...MORNING, from: 750, to: 900 }]);
});
test('a brand that came later never pushes another one out of its hours, and waits for hours of its own', () => {
  const w = office(); w.run = (sql, ...a) => w.db.prepare(sql).run(...a); w.run('DELETE FROM brands WHERE id=2'); assert.deepEqual(about(w.b, 1).shift, MORNING, 'one brand alone'); ok(w.fill(1, 'one')); ok(sayRight(w.b, 1, w.owner)); ok(switchBrand(w.b, 1, true, w.owner));
  w.run(`INSERT INTO brands (id,name,profile_json) VALUES (2,'Sample Brand','{}')`); assert.deepEqual(shiftsOf(w.b), [{ brandId: 1, ...MORNING }]); ok(w.fill(2, 'two')); ok(sayRight(w.b, 2, w.owner)); no(switchBrand(w.b, 2, true, w.owner), new RegExp(`^${TOGETHER}$`)); ok(saveShift(w.b, 2, AFTERNOON, w.owner)); ok(switchBrand(w.b, 2, true, w.owner));
});

// ---------- who may ----------
test('only the owner, and only a brand that is there', () => {
  const w = office(), calls = (id, user) => [saveAbout(w.b, id, ABOUT('one'), user), sayRight(w.b, id, user), switchBrand(w.b, id, true, user), switchBrand(w.b, id, false, user), saveShift(w.b, id, AFTERNOON, user)];
  for (const user of [w.gita, w.ravi, null, undefined, {}]) for (const r of calls(1, user)) no(r, /Only the owner/); for (const id of [99, 0, 'x', null, undefined, {}]) for (const r of calls(id, w.owner)) no(r, /Can't find that brand/); assert.deepEqual(w.lines(), []); assert.deepEqual(w.logged(), []);
  for (const r of calls('1', w.owner)) ok(r); assert.ok(w.logged().length >= 4); assert.doesNotMatch(JSON.stringify(w.db.prepare(`SELECT * FROM activity WHERE action LIKE 'creater%'`).all()), /90000|Sample|@/, 'the log holds no words of it');
});

// ---------- which pages are its own ----------
const ROW = { website: 'https://one.example', only: [], leave: ['/app', '/u/'] };
test('pageOf: an address of this brand, in the form of its website', () => {
  for (const [x, is] of [['https://www.one.example/a?x=1#y', '/a'], ['https://one.example', '/'], ['http://one.example/a/', '/a/'], ['HTTPS://ONE.Example/A', '/A'], ['https://one.example./a', '/a'], ['https://one.example:443/a', '/a'], ['https://one.example/a/../b', '/b'], ['https://one.example/apple', '/apple'], ['https://one.example/a/app', '/a/app'], ['https://one.example/users', '/users'],
    ['https://one.example/ब्लॉग', '/%E0%A4%AC%E0%A5%8D%E0%A4%B2%E0%A5%89%E0%A4%97'], ['https://one.example/caf%E9', '/caf%E9'], ['https://one.example/100%', '/100%'], ['https://one.example/a.html', '/a.html'], ['https://one.example/A.PHP', '/A.PHP'], ['https://one.example/a.htm', '/a.htm'], ['https://one.example/a.asp', '/a.asp'], ['https://one.example/a.aspx?b=c.pdf', '/a.aspx'], ['https://one.example/v1.2', '/v1.2'], ['https://one.example/b.pdf/about', '/b.pdf/about'], ['https://one.example/vs/cal.com', '/vs/cal.com'], ['https://one.example/asha.rao', '/asha.rao'], ['https://one.example/vs/sample.ai', '/vs/sample.ai']])
    assert.equal(pageOf(ROW, x), `https://one.example${is}`, x);
  assert.equal(pageOf({ ...ROW, website: 'https://www.one.example' }, 'http://one.example/a'), 'https://www.one.example/a'); assert.equal(pageOf(ROW, new URL('https://one.example/a')), 'https://one.example/a');
});
test('pageOf: another website, a part left alone, a file, and whatever else a page may hold', () => {
  for (const x of ['https://two.example/a', '//two.example/a', '//one.example/a', '/a', 'a', '', ' ', '#', '?', 'mailto:hello@one.example', 'tel:+919000012345', 'javascript:alert(1)', 'data:text/html,x', 'ftp://one.example/a', 'https://one.example@two.example/', 'https://asha@one.example/a', 'https://:x@one.example/a', 'https://one.example:8443/a', 'http://one.example:443/a', 'https://blog.one.example/a', 'https://www.www.one.example/', 'https://one.example.two.example/', 'https://notone.example/', 'https://one.example%2F@two.example/', 'https://two.example\\@one.example/', 'https://', 'http:///', 'https://[', `https://one.example/${'a'.repeat(3000)}`,
    null, undefined, 7, {}, [],
    'https://one.example/app', 'https://one.example/app/', 'https://one.example/app/x', 'https://one.example/app?x', 'https://one.example/APP/x', 'https://one.example/a/../app/x', 'https://one.example/a/%2e%2e/app/x', 'https://one.example/%61pp/x', 'https://one.example/app%2Fx', 'https://one.example/a%2F..%2Fapp/x', 'https://one.example//app/x', 'https://one.example/.//app', 'https://one.example/\\app/x', 'https://one.example/%5Capp', 'https://www.one.example/app', 'https://one.example/u', 'https://one.example/u/asha', 'https://one.example/app/%E9',
    'https://one.example/file.pdf', 'https://one.example/a/FILE.PDF?x=1', 'https://one.example/a.jpg#x', 'https://one.example/file%2Epdf', 'https://one.example/sitemap.xml', 'https://one.example/a.mp4', 'https://one.example/a.webp', 'https://one.example/a.js', 'https://one.example/blog/next.js', ...'jpeg png gif svg avif ico mp3 webm woff2 zip 7z css json txt csv docx xlsx pptx rss atom ics webmanifest'.split(' ').map(e => `https://one.example/a.${e}`)])
    assert.equal(pageOf(ROW, x), null, String(x));
  assert.equal(pageOf({ ...ROW, website: '' }, 'https://one.example/a'), null, 'no website yet');
});
test('pageOf: only some parts, also in Hindi', () => {
  const row = { website: 'https://one.example', only: ['/blog', '/ब्लॉग/'], leave: ['/blog/old', '/ब्लॉग/पुराना'] }, yes = (x) => assert.ok(pageOf(row, `https://one.example${x}`), x), nope = (x) => assert.equal(pageOf(row, `https://one.example${x}`), null, x);
  for (const x of ['/blog', '/blog/', '/blog/a', '/blog/older', '/ब्लॉग', '/ब्लॉग/a', `/${encodeURIComponent('ब्लॉग').toLowerCase()}/a`]) yes(x); for (const x of ['/', '/blogs', '/a/blog', '/blog/old', '/blog/old/a', '/ब्लॉग/पुराना', `/ब्लॉग/${encodeURIComponent('पुराना').toLowerCase()}/%E9`]) nope(x);
  assert.ok(pageOf({ ...row, only: ['/'] }, 'https://one.example/a'));
});

// ---------- our own phone and email ----------
test('our own phone and email become marks, other people are hidden', () => {
  assert.equal(mask('Call +91 90000 12345 or 090000-12345, or hello@one.example. Asha: 90000 99999', OWN), 'Call [our phone] or [our phone], or [our email]. Asha: [phone]');
  for (const x of ['9000012345', '90000 12345', '900-001-2345', '0 90000 12345', '+919000012345', '+91-90000-12345', '0091 90000 12345', '91 90000 12345', '(+91) 90000 12345', '+91 (0) 90000 12345', '(0)90000 12345', '(090000) 12345', '90000\u00a012345', '+91\u00a090000\u00a012345', '90000\n12345', '90000 – 12345', '90000.12345', '90000/12345', '9 0 0 0 0 1 2 3 4 5', '90000\u200b12345', '\u202a+91 90000 12345\u202c'.slice(1, -1), '९०००० १२३४५', '+९१ ९००००-१२३४५', '९०००० 12345', '+91%2090000%2012345']) {
    assert.equal(mask(x, OWN), '[our phone]', JSON.stringify(x)); assert.equal(mask(`Ask (${x}). Or 12–2`, OWN), 'Ask ([our phone]). Or 12–2', JSON.stringify(x));
  }
  for (const x of ['hello@one.example', 'HELLO@One.Example', 'hello @ one.example', 'hello[at]one.example', 'hello(at)one.example', 'hello%40one.example']) assert.equal(mask(`Write to ${x}.`, OWN), 'Write to [our email].', x);
  assert.equal(mask('<a href="tel:+919000012345">, https://wa.me/919000012345?text=Hi, mailto:hello@one.example?subject=x', OWN), '<a href="tel:[our phone]">, https://wa.me/[our phone]?text=Hi, mailto:[our email]?subject=x');
});
test('our own are hidden however they are written', () => {
  for (const x of ['90000 • 12345', '90000 · 12345', '90000,12345', '90000|12345', '90000_12345', '90000  –  12345', '90000\n      12345', '90000\r\n\t\t\t\t12345', '９００００ １２３４５', '＋９１ ９００００－１２３４５', '90000 * 12345', '90000 ~ 12345', '+91 90000, 12345', '091 90000 12345', '(+91)-(90000)-(12345)', '(90000)(12345)', '90000%20-%2012345']) assert.equal(mask(`Call ${x} now`, OWN), 'Call [our phone] now', JSON.stringify(x));
  for (const x of ['hello [at] one [dot] example', 'hello(at)one(dot)example', 'hello [ at ] one.example', 'hello{at}one{dot}example', 'HELLO (AT) ONE (DOT) EXAMPLE', 'hello  @  one.example', 'hello\u200b@one.example', 'hello\u00a0\u200b @\u2060one.example', 'hello＠one.example', 'hello@one\u200b.example']) assert.equal(mask(`Write to ${x} now`, OWN), 'Write to [our email] now', JSON.stringify(x));
  assert.equal(mask('asha [dot] rao [at] mail [dot] one [dot] example', { phones: [], emails: ['asha.rao@mail.one.example'] }), '[our email]');
  for (const x of ['90000 12345hello@one.example', '90000-12345hello(at)one(dot)example']) assert.equal(mask(x, OWN), '[our phone][our email]', x); assert.equal(mask('hello@one.example90000 12345', OWN), '[our email][our phone]');
  assert.equal(mask('9000012345@one.example, 90000 12345', { phones: OWN.phones, emails: ['9000012345@one.example'] }), '[our email], [our phone]'); assert.equal(mask('Call 90000 12345', { phones: ['091 90000 12345'], emails: [] }), 'Call [our phone]'); assert.equal(mask('90000 12345', { phones: ['９００００ １２３４５'], emails: [] }), '[our phone]');
});
test('ordinary numbers stay as they were', () => {
  for (const x of ['₹90,000 – ₹12,345', '₹1,500 to ₹2,000, GST 18%', '1998, 2026–27', '10:00–12:30, 15:00–17:30', 'Nagpur 440022', 'Order Q-2026-0012', '12-01-2026', 'Room 91, floor 0', '9, 0, 0, 0, 0 | 1, 2, 3, 4', '90000 and 12345', '90000 [12345]', 'hello at one dot example', 'one.example', '91 | 0 | 90000', '4.8 (120)']) assert.equal(mask(x, OWN), x);
  assert.equal(mask('Marks 0 | 90000 12345 | 91', OWN), 'Marks 0 | [our phone] | 91'); assert.equal(mask('hello(at)one(dot)example(dot)in', OWN), 'hello(at)one(dot)example(dot)in', 'a longer address is another one');
});
test('a number or address that only looks like ours is not ours', () => {
  for (const [x, is] of [['190000 12345', '[phone]'], ['90000 123456', '[phone]'], ['90000 12346', '[phone]'], ['xhello@one.example', '[email]'], ['hello@one.example.in', '[email]'], ['a.hello@one.example', '[email]'], ['hello@one.examples', '[email]'], ['9000012345@two.example', '[email]'], ['asha9000012345@two.example', '[email]']]) assert.equal(mask(x, OWN), is, x);
  assert.equal(mask('Call 90000 12345', { phones: [], emails: [] }), 'Call [phone]'); assert.equal(mask(null, OWN), ''); assert.equal(mask(undefined, OWN), ''); assert.equal(mask(7, OWN), '7'); assert.throws(() => mask('x', { about: OWN }), TypeError);
});
test('the words beside a mark stay, and a second number beside it goes', () => {
  for (const x of ['[our phone] 12-01-2026', '[our phone], 2024 2025', '[our phone] 2012-2026', '[our phone] 440022', 'Call [our phone]. 10:00 to 18:30', '[our phone] - 2012-2026', '[our phone 2] 10 200 300', 'Since 2026 [our phone] 24/7', 'Contact [our email] 10-18', '₹1,500 [our phone] ₹25,000–40,000']) for (const y of [x, x.replace('[our phone 2]', '[our phone]').replace('[our phone]', '90000 12345').replace('[our email]', 'hello@one.example')]) assert.equal(mask(y, OWN), x.replace('[our phone 2]', y === x ? '[our phone 2]' : '[our phone]'), y);
  for (const [x, is] of [['Call 90000 12345 / 2234567', 'Call [our phone] / [phone]'], ['Ph: 90000 12345 (223 4567)', 'Ph: [our phone] ([phone])'], ['90000 12345 2234567', '[our phone] [phone]'], ['90000 12345 1500 2000', '[our phone] 1500 2000'], ['90000 12345/90000 99999', '[our phone]/[phone]'], ['90000 99999 / 90000 12345', '[phone] / [our phone]'], ['90000 12345 90000 99999', '[our phone] [phone]'], ['90000 99999 90000 12345', '[phone] [our phone]']]) assert.equal(mask(x, OWN), is, x);
});
test('several of our own have numbers, and come back exactly as typed', () => {
  const two = { phones: ['+91 90000 12345', '(0712) 223-4567', '1800 123 4567'], emails: ['Hello@One.example', 'b@one.example'] };
  const out = mask('90000-12345, +91 712 2234567, 0712 2234567, 1800-123-4567, hello@one.example, B@one.example', two); assert.equal(out, '[our phone], [our phone 2], [our phone 2], [our phone 3], [our email], [our email 2]');
  assert.equal(unmask(out, two), '+91 90000 12345, (0712) 223-4567, (0712) 223-4567, 1800 123 4567, Hello@One.example, b@one.example');
  assert.equal(unmask('[our phone 4] [our phone 1] [our phone 0] [phone] [email] [our email 9]', two), '[our phone 4] [our phone 1] [our phone 0] [phone] [email] [our email 9]', 'a mark without a number of ours stays'); assert.equal(unmask('[our phone]', { phones: [], emails: [] }), '[our phone]'); assert.equal(unmask(null, two), '');
  assert.equal(unmask('[our phone]', { phones: ["$& $'"], emails: [] }), "$& $'"); assert.throws(() => unmask('x', { about: two }), TypeError);
});
test('a second mask changes nothing', () => {
  const two = { phones: ['+91 90000 12345', '0712 223 4567'], emails: ['hello@one.example', 'b@one.example'] };
  for (const x of ['Call 90000 12345 or 0712-2234567, b@one.example', '[our phone] [our phone 2] [our email] [our email 2] [phone] [email]', 'Asha 90000 99999, 12-01-2026', '90000 99999 (12-01-2026)', 'Call 90000 12345 / 2234567 / 2234568', 'Ph: 2234567, 90000 12345, 2012-2026', '90000 12345\n90000 99999\n2024 2025', 'asha@two.example 10-18 200 300', '[our phone 2] 90000 12345', '10:00–18:3000712-2234567Call 12-01-2026']) { const once = mask(x, two); assert.equal(mask(once, two), once, x); assert.doesNotMatch(once, /90000|@/); }
  for (const x of ['a'.repeat(200_000), '9'.repeat(200_000), '9 '.repeat(100_000), '(+91 '.repeat(50_000), '[our phone] / '.repeat(20_000), 'hello@'.repeat(40_000), '%20'.repeat(60_000), '90000 1234 '.repeat(20_000), `9${' '.repeat(39)}`.repeat(5000), `90000 1234${' '.repeat(38)}`.repeat(4000), 'hello [at] one '.repeat(13_000), `hello${' '.repeat(6)}`.repeat(18_000), '9000012345a'.repeat(18_000), '90000 12345hello'.repeat(12_000)]) { const t = performance.now(); mask(x, two); assert.ok(performance.now() - t < 5000, x.slice(0, 12)); }
});

// ---------- the helper of these tests ----------
test('the studio: both on, Wednesday at ten, and websites that answer like the real openPage', async () => {
  const w = studio({ 'https://one.example/': '<p>Hi</p>', 'https://one.example/old': { url: 'https://two.example/x', body: 'x' }, 'https://one.example/gone': { code: 410 }, 'https://one.example/slow': new Error('slow'), 'https://one.example/home': null, 'https://one.example/sitemap.xml': { type: 'application/xml', body: '<urlset/>' } });
  const list = shiftsOf(w.b), now = shiftNow(list, w.b.now()); assert.equal(now.brandId, 2); assert.equal(now.start, w.clock.t); assert.equal(nextShift(list, w.b.now()).brandId, 1); assert.ok(w.one('SELECT MAX(on_at) n FROM creater_brands').n < w.clock.t);
  const ask = w.b.outside.web.openPage, home = await ask('https://one.example'); assert.ok(home.url instanceof URL); assert.deepEqual([home.url.href, home.r.status, home.r.headers.get('content-type'), await home.r.text()], ['https://one.example/', 200, 'text/html', '<p>Hi</p>']);
  assert.equal((await ask(new URL('https://one.example/old'))).url.href, 'https://two.example/x'); assert.equal((await ask('https://one.example/gone')).r.status, 410); assert.equal((await ask('https://one.example/none')).r.status, 404); assert.equal(await ask('https://one.example/home'), null); assert.equal(await ask('mailto:x'), null); await assert.rejects(ask('https://one.example/slow'), /slow/);
  assert.equal((await ask('https://one.example/sitemap.xml')).r.headers.get('content-type'), 'application/xml'); assert.equal(w.asked.length, 7); w.pages['https://one.example/none'] = 'now'; assert.equal(await (await w.open('https://one.example/none')).r.text(), 'now'); assert.equal(w.at('2027-01-06T15:00'), w.b.now()); assert.equal(shiftNow(list, w.b.now()).brandId, 1); assert.deepEqual(site().asked, []);
});
