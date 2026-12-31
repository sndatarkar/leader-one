// The points of a find, part by part. Invented businesses only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { kindOf, scoreFind } from '../tools/leader/score.mjs';

const DAY = 86400_000, NOW = Date.UTC(2027, 0, 10), WEB = { sells: 'websites' }, BOOK = { sells: 'booking' };
const audit = (web = {}, geo = {}) => JSON.stringify({ web: { dead: false, no_ssl: false, not_mobile: false, no_seo: false, thin: false, ...web }, geo: { no_schema: false, ...geo } });
const own = (more = {}) => ({ website: 'https://demo-dental.example/', audit_json: audit(), audit_status: 'ok', has_booking: 'NO', ...more });
const stars = (one, two, rest) => ({ 1: one, 2: two, 3: 0, 4: 0, 5: rest });
const line = (ago, count, more = {}) => ({ day: NOW - ago * DAY, count, by_star: null, newest: null, ...more });
const find = (more = {}) => ({ key: 'P1', name: 'Demo Dental', category: 'Dentist', website: '', rating: 4.5, review_count: 100, phone: '90000 10001', email: 'hi@demo-dental.example', whatsapp: '', socials_json: '{}', has_social: 'UNKNOWN', has_booking: 'UNKNOWN', services_json: '[]', audit_json: '{}', ...more });
const know = (more = {}) => ({ now: NOW, near: { middle: 100, n: 8, where: 'area' }, lines: [line(90, 90), line(0, 100, { by_star: stars(1, 2, 97), newest: NOW - 5 * DAY })], check: null, ...more });
const part = (id, f = {}, k = {}, brand = WEB) => { const p = scoreFind(find(f), know(k), brand).parts.find(x => x.id === id); return [p.got, p.of]; };

test('demand: against the middle one of the same kind nearby', () => {
  for (const [n, got] of [[300, 20], [299, 15], [200, 15], [199, 10], [80, 10], [79, 5], [50, 5], [49, 0]]) assert.deepEqual(part('demand', { review_count: n }), [got, 20], String(n));
  assert.deepEqual(part('demand', {}, { near: null }), [0, 0], 'too few others'); assert.deepEqual(part('demand', { review_count: 0 }), [0, 0], 'Google showed no reviews');
});
test('activity: growth for 90 days, from a count at least 30 days old', () => {
  const g = (...lines) => part('growth', {}, { lines });
  for (const [n, got] of [[10, 10], [9, 7], [4, 7], [3, 4], [1, 4], [0, 0]]) assert.deepEqual(g(line(90, 100 - n), line(0, 100)), [got, 10], String(n));
  assert.deepEqual(g(line(30, 97), line(0, 100)), [7, 10], '3 in a month is 9 in three'); assert.deepEqual(g(line(180, 90), line(0, 100)), [7, 10], '10 in half a year is 5');
  assert.deepEqual(g(line(400, 1), line(80, 98), line(29, 99), line(0, 100)), [4, 10], 'the count nearest to 90 days ago');
  for (const lines of [[], [line(0, 100)], [line(29, 90), line(0, 100)], [line(90, 120), line(0, 100)], [line(300, 90), line(91, 100)]]) assert.deepEqual(g(...lines), [0, 0]);
});
test('activity: the latest review. An old one counts as old only when nothing new came', () => {
  const l = (ago, was = 100, looked = 0) => part('latest', {}, { lines: [line(90 + looked, was), line(looked, 100, { newest: NOW - ago * DAY })] });
  for (const [ago, got] of [[30, 5], [31, 3], [90, 3], [91, 1], [180, 1], [181, 0]]) assert.deepEqual(l(ago), [got, 5], String(ago));
  assert.deepEqual(l(20, 90), [5, 5], 'new is new'); assert.deepEqual(l(200, 90), [0, 0], 'reviews came that we did not see'); assert.deepEqual(l(200, 100, 31), [0, 0], 'we looked too long ago');
  assert.deepEqual(part('latest', {}, { lines: [line(90, 100), line(0, 100)] }), [0, 0]);
  assert.deepEqual(part('latest', {}, { lines: [line(90, 100, { newest: NOW - 95 * DAY }), line(0, 100)] }), [1, 5], 'the newest one we ever saw');
});
test('reputation: stars and the share of bad reviews, from 10 reviews on', () => {
  for (const [r, got] of [[4.5, 8], [4.4, 6], [4, 6], [3.9, 3], [3.5, 3], [3.4, 0]]) assert.deepEqual(part('stars', { rating: r }), [got, 8], String(r));
  const bad = (n) => part('bad', {}, { lines: [line(0, 100, { by_star: stars(n, 0, 100 - n) })] }); for (const [n, got] of [[4, 7], [5, 5], [9, 5], [10, 2], [20, 2], [21, 0]]) assert.deepEqual(bad(n), [got, 7], String(n));
  assert.deepEqual(part('stars', { review_count: 9 }), [0, 0]); assert.deepEqual(part('bad', { review_count: 9 }), [0, 0]); assert.deepEqual(part('bad', {}, { lines: [line(0, 100)] }), [0, 0]); assert.deepEqual(part('stars', { rating: 0 }), [0, 0]);
});
test('social media: accounts give points, posts can not be checked, and share buttons are nothing', () => {
  const s = (o, more = {}) => part('social', { ...own(), has_social: 'YES', socials_json: JSON.stringify(o), ...more });
  assert.deepEqual(s({ instagram: ['https://instagram.com/demo'], facebook: ['https://facebook.com/demo'], youtube: ['https://youtube.com/@demo'], linkedin: ['https://linkedin.com/company/demo'] }), [7, 7]);
  assert.deepEqual(s({ facebook: ['https://facebook.com/demo'] }), [2, 7]); assert.deepEqual(s({}, { has_social: 'NO' }), [0, 7]); assert.deepEqual(s({ facebook: ['https://www.facebook.com/tr'] }), [0, 0]); assert.deepEqual(part('social'), [0, 0], 'no website seen');
  assert.deepEqual(part('social', { website: 'https://www.instagram.com/demodental' }), [4, 4], 'their website is Instagram: nobody looked for others');
});
test('reach: WhatsApp 2, phone and email 1.5 each. A mobile number alone is only likely on WhatsApp', () => {
  const r = (more) => part('reach', { phone: '', email: '', ...more }); assert.deepEqual(r({}), [0, 5]);
  assert.deepEqual(r({ phone: '90000 10001', email: 'hi@demo.example', whatsapp: 'https://wa.me/919000010001' }), [5, 5]); assert.deepEqual(r({ phone: '90000 10001' }), [2.5, 5]); assert.deepEqual(r({ phone: '0712 2345678' }), [1.5, 5]); assert.deepEqual(r({ email: 'noreply@demo.example' }), [0, 5]);
});
test('need of a brand that sells websites', () => {
  const n = (f, k) => part('need', f, k); assert.deepEqual(n({}), [25, 25]); assert.deepEqual(n({ website: 'https://www.instagram.com/demo' }), [22, 25]); assert.deepEqual(n({ website: 'https://www.justdial.com/demo' }), [22, 25]);
  assert.deepEqual(n({ website: 'https://demo.wixsite.com/x' }), [15, 25]); assert.deepEqual(n(own({ audit_json: audit({ dead: true }), audit_status: 'error' })), [22, 25]); assert.deepEqual(n(own({ audit_json: '{}' }), { check: 'none' }), [22, 25], 'a person saw it');
  assert.deepEqual(n(own()), [0, 25]); assert.deepEqual(n(own({ audit_json: audit({ no_ssl: true, not_mobile: true, no_seo: true, thin: true }, { no_schema: true }) })), [15, 25]); assert.deepEqual(n(own({ audit_json: audit({ not_mobile: true }) })), [5, 25]);
  for (const a of ['{}', 'odd', JSON.stringify({ web: { dead: null }, geo: {} })]) assert.deepEqual(n(own({ audit_json: a, audit_status: 'error' })), [0, 0], 'it could not be read');
});
test('need of a brand that sells booking', () => {
  const n = (f) => part('need', f, {}, BOOK), says = (name, enabled = true) => ({ services_json: JSON.stringify([{ id: 'planning', options: [{ name, enabled }] }]) });
  assert.deepEqual(n({}), [18, 25]); assert.deepEqual(n(says('Appointment required')), [25, 25]); assert.deepEqual(n(says('Appointments recommended')), [25, 25]); assert.deepEqual(n(says('Appointment required', false)), [18, 25]); assert.deepEqual(n(says("Doesn't take appointments")), [18, 25]);
  assert.deepEqual(n(own({ booking_link: 'https://calendly.com/demo', has_booking: 'YES' })), [10, 25]); assert.deepEqual(n(own()), [18, 25]); assert.deepEqual(n(own({ has_booking: 'UNKNOWN' })), [0, 0], 'nobody could read their website');
  assert.deepEqual(n({ website: 'https://www.practo.com/demo' }), [10, 25], 'that is a booking tool'); assert.deepEqual(n({ website: 'https://www.justdial.com/demo' }), [0, 0], 'nobody read it'); assert.deepEqual(n({ website: 'https://www.justdial.com/demo', has_booking: 'NO' }), [18, 25]);
  for (const category of ['Restaurant', 'Mobile phone shop', 'Plumber', 'Playground', '']) assert.deepEqual(n({ category }), [0, 25], category); assert.deepEqual(n({ category: 'Plumber', ...says('Appointment required') }), [25, 25]);
});
test('kinds: a word has to begin with it, and a shop stays a shop', () => {
  for (const [c, want] of [['Dentist', 'Dental'], ['Pediatric dentist', 'Dental'], ['Barber shop', 'Beauty'], ['Spa', 'Beauty'], ['Day spa', 'Beauty'], ['Auto spare parts store', 'Retail'], ['Medical supply store', 'Retail'], ['Pharmacy', 'Retail'], ['Car repair and maintenance', 'Repair'], ['Bicycle repair shop', 'Repair'], ['Gym', 'Fitness'], ['Martial arts school', 'Fitness'],
    ['Playground', 'Public'], ['Park', 'Public'], ['Hindu temple', 'Public'], ['Space agency', 'Other'], ['Public relations firm', 'Other'], ['Car park', 'Public'], ['Coaching center', 'Fitness'], ['Massage therapist', 'Doctor'], ['Otolaryngologist', 'Doctor'], ['Pathologist', 'Doctor'], ['X-ray lab', 'Doctor'], ['MRI center', 'Doctor'], ['Blood testing service', 'Doctor'], ['Dialysis center', 'Doctor'], ['Diabetes center', 'Doctor'], ['Nursing home', 'Doctor'], ['Optometrist', 'Doctor'], ['Optician', 'Doctor'], ['Counselor', 'Doctor'],
    ['Pet groomer', 'Personal'], ['Astrologer', 'Personal'], ['Mehndi designer', 'Personal'], ['Meditation center', 'Personal'], ['Gymnastics center', 'Personal'], ['Caterer', 'Photography'], ['Laser cutting service', 'Other'], ['Laser hair removal service', 'Skin'], ['Salon equipment', 'Retail'], ['Dental laboratory', 'Retail'], ['Medical laboratory', 'Doctor'], ['Hospital equipment and supplies', 'Retail'], ['Auditorium', 'Other'], ['Auditor', 'Accounting'], ['Water park', 'Other'], ['Business park', 'Other'], ['Software company', 'Other'], ['Real estate agency', 'Other'], ['Chartered accountant', 'Accounting'], ['', 'Other'], [null, 'Other']]) assert.ok(kindOf(c).group.startsWith(want), `${c}: ${kindOf(c).group}`);
  const k = (category, brand) => part('kind', { category }, {}, brand)[0];
  for (const [c, web, book] of [['Dentist', 10, 10], ['Gym', 10, 7], ['Lawyer', 10, 5], ['Restaurant', 10, 1], ['Travel agency', 10, 3], ['Real estate agency', 10, 3], ['', 5, 3], ['Playground', 0, 0]]) assert.deepEqual([k(c, WEB), k(c, BOOK)], [web, book], c);
});
test('the score is out of what was checked, and too little known gives none', () => {
  let r = scoreFind(find(), know(), WEB); assert.equal(r.checked, 90); assert.equal(r.parts.reduce((a, p) => a + p.got, 0), 25 + 10 + 10 + 10 + 5 + 8 + 7 + 4); assert.equal(r.score, 88); assert.equal(r.need, 25);
  r = scoreFind(find({ review_count: 0, rating: 0 }), know({ lines: [], near: null }), WEB); assert.equal(r.checked, 40); assert.equal(r.score, null);
  const good = find(own()), bad = find(own({ audit_json: '{}', audit_status: 'error' })); assert.ok(scoreFind(bad, know(), WEB).score > scoreFind(good, know(), WEB).score, 'unreadable is not the same as no problems, and never lowers it');
  for (const p of r.parts) assert.ok(p.why, p.id);
  const near = { rating: 0, socials_json: '{}' }, some = scoreFind(find(near), know({ lines: [], near: null }), WEB); assert.deepEqual([some.checked, some.score], [40, null]); const edge = scoreFind(find(near), know({ lines: [] }), WEB); assert.equal(edge.checked, 60); assert.notEqual(edge.score, null, '60 is enough');
  assert.match(scoreFind(find(), know({ lines: [line(0, 1000, { by_star: stars(49, 0, 951) })] }), WEB).parts.find(p => p.id === 'bad').why, /^4%/, 'under 5 is not shown as 5');
});
test('a shop or a public place never gets the label of the booking brand by itself', () => {
  assert.equal(scoreFind(find({ category: 'Restaurant' }), know(), BOOK).may, false); assert.equal(scoreFind(find({ category: 'Playground' }), know(), BOOK).may, false); assert.equal(scoreFind(find(), know(), BOOK).may, true); assert.equal(scoreFind(find({ category: 'Restaurant' }), know(), WEB).may, true);
});
