import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildQueryLine, parseGosomOutput, mapGosom, runCell, normPhone } from '../gmaps/provider.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const FIX = fs.readFileSync(path.join(here, '../gmaps/fixtures/gosom-sample.json'), 'utf8');

test('buildQueryLine composes query + area + city', () => {
  assert.equal(buildQueryLine('Dentist', 'Dharampeth', 'Nagpur'), 'Dentist in Dharampeth, Nagpur');
  assert.equal(buildQueryLine('Dentist', '', 'Nagpur'), 'Dentist in Nagpur');
});

test('parseGosomOutput handles array and ndjson', () => {
  assert.equal(parseGosomOutput(FIX).length, 2);
  const nd = '{"title":"A","place_id":"p1"}\n{"title":"B","place_id":"p2"}';
  assert.equal(parseGosomOutput(nd).length, 2);
  assert.deepEqual(parseGosomOutput(''), []);
});

test('mapGosom maps fields, seeds attribution, normalizes phone/lng', () => {
  const [a, b] = parseGosomOutput(FIX);
  const cell = { area: 'Dharampeth', query: 'Dentist', job_id: 7 };
  const m = mapGosom(a, cell);
  assert.equal(m.key, 'ChIJdentist1');
  assert.equal(m.name, 'Sharma Dental Clinic');
  assert.equal(m.phone, '919876543210');
  assert.equal(m.website, 'https://sharmadental.in/');
  assert.equal(m.rating, 4.7);
  assert.equal(m.review_count, 214);
  assert.equal(m.locality, 'Dharampeth');
  assert.equal(m.booking_link, 'https://calendly.com/sharmadental');
  assert.equal(m.doctor_name, 'Dr. Anil Sharma');
  assert.equal(m.lng, 79.0682);
  assert.deepEqual(JSON.parse(m.areas_json), { Dharampeth: 1 });
  assert.deepEqual(JSON.parse(m.queries_json), { Dentist: 1 });
  assert.equal(m.found_count, 1);

  // second entry: no website, longtitude typo field, city fallback (area still wins if given)
  const m2 = mapGosom(b, { area: '', query: 'Dental clinic' });
  assert.equal(m2.website, '');
  assert.equal(m2.lng, 79.09);
  assert.equal(m2.locality, 'Nagpur'); // falls back to complete_address.city
});

test('normPhone', () => {
  assert.equal(normPhone('+91 98765 43210'), '919876543210');
  assert.equal(normPhone('0712-2345678'), '07122345678');
  assert.equal(normPhone('abc'), '');
});

test('runCell uses injected exec, applies cap', async () => {
  const fakeExec = async () => FIX;
  const leads = await runCell({ area: 'Dharampeth', query: 'Dentist' }, { city: 'Nagpur', cap: 1 }, fakeExec);
  assert.equal(leads.length, 1);
  assert.equal(leads[0].key, 'ChIJdentist1');
});

test('reviews: stars, date of the newest, and never who wrote them', () => {
  const now = Date.UTC(2027, 0, 5), at = (d) => String(Date.UTC(2027, 0, d) * 1000);
  const m = mapGosom({ place_id: 'P1', title: 'Sample Clinic', review_count: 40, review_rating: 4.4, reviews_per_rating: { 1: 1, 2: 0, 3: 3, 4: 10, 5: 26 },
    user_reviews: [{ Name: 'Demo Person', Description: 'Secret words', posted_at_unix_micros: at(2) }, { posted_at_unix_micros: at(4) }, { posted_at_unix_micros: at(9) }, { posted_at_unix_micros: 'x' }, null] }, { now });
  assert.deepEqual(m.review_facts, { count: 40, stars: 4.4, by_star: { 1: 1, 2: 0, 3: 3, 4: 10, 5: 26 }, newest: Date.UTC(2027, 0, 4) }); // the 9th is in the future
  assert.doesNotMatch(JSON.stringify(m), /Demo Person|Secret words/);
});

test('reviews Google did not show are unknown, not 0', () => {
  for (const raw of [{}, { review_count: 0 }, { review_count: 'many' }]) assert.equal(mapGosom({ place_id: 'P1', ...raw }).review_facts, null);
  assert.deepEqual(mapGosom({ place_id: 'P1', review_count: 5, reviews_per_rating: { 5: 5 }, user_reviews: 'odd' }).review_facts, { count: 5, stars: null, by_star: null, newest: null }); // a part is not the whole
});
