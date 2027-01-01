// The groups of business and the facts of a find, in the base, for the agents. Invented finds only.
import assert from 'node:assert/strict';
import test from 'node:test';
import { CATEGORY_RULES, kindOf, SEARCH_WORDS } from '../base/business-kinds.mjs';
import { findFacts, samePlace } from '../base/find-facts.mjs';
import { makeOffice, MEET, RAJ } from './helpers/base.mjs';

const job = (w, params, city = 'Sample City') => Number(w.db.prepare(`INSERT INTO jobs (source,city,params_json) VALUES ('google_maps',?,?)`).run(city, params).lastInsertRowid);
const office = () => { const w = makeOffice(), id = job(w, JSON.stringify({ areas: ['Sample Nagar', 'Demo Park'], queries: ['gym'], cap: 30 }));
  return { ...w, id, find: (d = {}) => w.lead({ job_id: id, locality: 'Sample Nagar', address: '12 Main Road, Sample Nagar, Sample City', category: 'Gym', areas_json: '{"Sample Nagar":1}', ...d }) }; };

test('every group that is searched has one or two words, and Google gives them back that group', () => {
  for (const [group, words] of Object.entries(SEARCH_WORDS)) { assert.ok(words.length === 1 || words.length === 2, group); for (const word of words) assert.equal(kindOf(word).group, group, word); }
  for (const group of [...CATEGORY_RULES.map(r => r.group), 'Personal appointments']) assert.ok(SEARCH_WORDS[group], group);
  assert.ok(!SEARCH_WORDS['Public place'] && !SEARCH_WORDS['Other / Unclear']);
});

test('the same place however it is spaced, written or composed', () => {
  assert.equal(samePlace('  Sample   NAGAR '), 'sample nagar'); assert.equal(samePlace(null), ''); assert.equal(samePlace('\u0929'), samePlace('\u0928\u093C'));
});

test('the facts of a find', () => {
  const w = office();
  assert.deepEqual(findFacts(w.b, w.find()), { group: 'Fitness / Sports', city: 'Sample City', locality: 'Sample Nagar', searchedAreas: ['Sample Nagar', 'Demo Park'], score: null });
});

test('the locality only when the address names it, as whole words', () => {
  const w = office(), of = (d) => findFacts(w.b, w.find(d)).locality;
  assert.equal(of({ address: '12 Main Road, Demo Park' }), null); assert.equal(of({ address: '' }), null); assert.equal(of({ address: null }), null); assert.equal(of({ locality: null }), null);
  assert.equal(of({ locality: ' Sample Nagar ', address: 'SAMPLE  nagar, Sample City' }), 'Sample Nagar');
  assert.equal(of({ locality: 'Nagar', address: '4 Sample Nagarpur' }), null); assert.equal(of({ locality: 'Nagar', address: '4 Samplenagar' }), null);
  assert.equal(of({ locality: 'नगर', address: 'नगरी रोड' }), null); assert.equal(of({ locality: 'नगर', address: 'महानगर' }), null); assert.equal(of({ locality: 'नगर', address: 'डेमो नगर, पुणे' }), 'नगर');
  assert.equal(of({ locality: 'Demo (East)', address: '3 Demo (East), Sample City' }), 'Demo (East)');
});

test('found again by another search: those areas count too, each once', () => {
  const w = office();
  assert.deepEqual(findFacts(w.b, w.find({ areas_json: '{"sample  nagar":1,"Third Area":1}' })).searchedAreas, ['Sample Nagar', 'Demo Park', 'Third Area']);
});

test('the score of Rajmudra, and only when the owner uses the new scores', () => {
  const w = office(), key = w.find(), none = w.find(), empty = w.find(), score = (k) => findFacts(w.b, k).score;
  const add = (k, brand, n) => w.db.prepare(`INSERT INTO lead_scores (key,brand_id,score,checked,need,may,parts_json,at) VALUES (?,?,?,80,10,1,'[]',0)`).run(k, brand, n);
  add(key, RAJ, 71); add(key, MEET, 44); add(none, MEET, 50); add(empty, RAJ, null);
  assert.equal(score(key), null); w.b.setSetting('newScores', true);
  assert.equal(score(key), 71); assert.equal(score(none), null); assert.equal(score(empty), null);
});

test('what is not known stays empty, and an unknown find is nothing', () => {
  const w = office(), nothing = { group: 'Other / Unclear', city: null, locality: null, searchedAreas: [], score: null };
  assert.deepEqual(findFacts(w.b, w.lead()), nothing);
  assert.deepEqual(findFacts(w.b, w.lead({ areas_json: 'broken' })), nothing);
  for (const params of ['broken', 'null', '{"areas":"Sample Nagar"}', null]) assert.deepEqual(findFacts(w.b, w.lead({ job_id: job(w, params, null), areas_json: '[1]' })), nothing, String(params));
  assert.equal(findFacts(w.b, 'no such key'), null);
});

test('looking writes nothing', () => {
  const w = office(), key = w.find(), before = findFacts(w.b, key);
  w.db.exec('PRAGMA query_only=ON'); assert.deepEqual(findFacts(w.b, key), before); assert.equal(findFacts(w.b, 'no such key'), null);
});
