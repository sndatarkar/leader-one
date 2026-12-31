import { test } from 'node:test';
import assert from 'node:assert';
import { makeDb } from './helpers/outreach.mjs';
import { initGmaps } from '../gmaps/db.mjs';
import { ingestLead, nameRatio } from '../gmaps/dedup.mjs';

function q() { return initGmaps(makeDb()); }
function lead(over = {}) {
  const base = {
    key: '', job_id: 1, name: '', maps_url: '', place_id: '', cid: '', address: '', locality: 'Dharampeth',
    lat: null, lng: null, phone: '', website: '', category: 'Dentist', rating: 4.0, review_count: 10,
    hours_json: '{}', description: '', services_json: '[]', doctor_name: '', socials_json: '{}', email: '',
    booking_link: '', whatsapp: '', branch_count: 1, areas_json: '{"Dharampeth":1}', queries_json: '{"Dentist":1}',
    found_count: 1, first_seen: 1, last_seen: 1, ts: 1,
  };
  return { ...base, ...over };
}

test('nameRatio catches near-duplicates', () => {
  assert.equal(nameRatio('Sharma Dental Clinic', 'Sharma Dental Clinic'), 1);
  assert.ok(nameRatio('Sharma Dental Clinic', 'Sharma Dental Clinic.') >= 0.9);
  assert.ok(nameRatio('Sharma Dental', 'City Dental') < 0.9);
});

test('same place_id from two cells => one lead, attribution merged', () => {
  const d = q();
  assert.deepEqual(ingestLead(d, lead({ key: 'P1', place_id: 'P1', name: 'Sharma', queries_json: '{"Dentist":1}' })),
    { inserted: true, merged: false, key: 'P1' });
  // found again under a different query
  const r = ingestLead(d, lead({ key: 'P1', place_id: 'P1', name: 'Sharma', areas_json: '{"Dharampeth":1}', queries_json: '{"Dental clinic":1}' }));
  assert.equal(r.merged, true);
  const row = d.getLead.get('P1');
  assert.equal(row.found_count, 2);
  assert.deepEqual(JSON.parse(row.queries_json), { Dentist: 1, 'Dental clinic': 1 });
  assert.deepEqual(JSON.parse(row.areas_json), { Dharampeth: 2 });
});

test('dedup by phone, then website host, then fuzzy name', () => {
  const d = q();
  ingestLead(d, lead({ key: 'P1', place_id: 'P1', name: 'Sharma Dental Clinic', phone: '919876543210', website: 'https://sharmadental.in/' }));

  // different key, same phone -> merge
  let r = ingestLead(d, lead({ key: 'P2', place_id: 'P2', name: 'Sharma Dental', phone: '919876543210' }));
  assert.equal(r.key, 'P1');
  // different key, same website host (www + path variance) -> merge
  r = ingestLead(d, lead({ key: 'P3', place_id: 'P3', name: 'X', website: 'https://www.sharmadental.in/contact' }));
  assert.equal(r.key, 'P1');
  // no ids, fuzzy name in same locality -> merge
  r = ingestLead(d, lead({ key: '', name: 'Sharma Dental Clinic!', locality: 'Dharampeth' }));
  assert.equal(r.key, 'P1');
  assert.equal(d.getLead.get('P1').found_count, 4);
  assert.equal(d.allLeads.all().length, 1);
});

test('distinct businesses stay separate', () => {
  const d = q();
  ingestLead(d, lead({ key: 'P1', place_id: 'P1', name: 'Sharma Dental', phone: '911111111111' }));
  ingestLead(d, lead({ key: 'P2', place_id: 'P2', name: 'City Dental Care', phone: '912222222222', locality: 'Sadar' }));
  assert.equal(d.allLeads.all().length, 2);
});

// A clock that stands on 5 January 2027, 10:00 in India, and the saved lines of one find
function history() {
  const db = makeDb(), clock = { t: Date.UTC(2027, 0, 5, 4, 30) }, d = initGmaps(db, () => clock.t);
  const facts = (count, more = {}) => ({ count, stars: 4.5, by_star: null, newest: null, ...more });
  const see = (key, review_facts, more = {}) => ingestLead(d, lead({ key, place_id: key, name: 'Demo ' + key, review_facts, ...more }));
  const lines = (key) => db.prepare('SELECT day, count, stars, by_star, newest FROM review_counts WHERE key=? ORDER BY day').all(key).map(r => ({ ...r }));
  return { clock, facts, see, lines };
}
test('one line of reviews a day, and a poorer answer later that day erases nothing', () => {
  const { clock, facts, see, lines } = history(), stars = { 1: 0, 2: 1, 3: 2, 4: 7, 5: 30 };
  see('P1', facts(40, { newest: 9, by_star: stars })); see('P1', facts(41, { stars: null }));
  assert.deepEqual(lines('P1'), [{ day: Date.UTC(2027, 0, 4, 18, 30), count: 41, stars: 4.5, by_star: JSON.stringify(stars), newest: 9 }]);
  clock.t += 86400_000; see('P1', null); assert.equal(lines('P1').length, 1);
  see('P1', facts(44)); assert.deepEqual(lines('P1').map(r => r.count), [41, 44]);
});
test('another branch joins the find, but its reviews are not counted as theirs', () => {
  const { facts, see, lines } = history(); see('P1', facts(40), { phone: '919000011111' });
  const second = see('P2', facts(300), { phone: '919000011111' });
  assert.equal(second.key, 'P1'); assert.deepEqual(lines('P1').map(r => r.count), [40]);
});
test('the same place under another key is still the same place', () => {
  const { facts, see, lines } = history(); see('P1', facts(40), { cid: '77' }); see('', facts(42), { cid: '77', name: 'Demo P1' });
  assert.deepEqual(lines('P1').map(r => r.count), [42]);
});
