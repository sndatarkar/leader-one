// The sixty replies that npm run try:replies lets the real Claude read: that they are a fair mix, and that each could be saved. No Claude here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MEANINGS as ALL } from '../tools/mailer/rules.mjs';
import { wrongMeaning } from '../tools/mailer/words.mjs';
import { REPLIES } from './practice/replies.mjs';

const MEANINGS = ALL.filter(m => m.id !== 'yes'); // that one needs an email with the offer before it, and these have none

test('sixty different replies, twenty in each language, with every meaning in all of them', () => {
  const of = (f) => REPLIES.filter(f).length; assert.deepEqual([REPLIES.length, new Set(REPLIES.map(r => r.said)).size, ...['en', 'hi', 'mr'].map(l => of(r => r.lang === l))], [60, 60, 20, 20, 20]);
  for (const { id } of MEANINGS) for (const lang of ['en', 'hi', 'mr']) assert.ok(of(r => r.meaning === id && r.lang === lang) >= 1, `${id} ${lang}`); for (const { id } of MEANINGS) assert.ok(of(r => r.meaning === id) >= 4, id);
  assert.ok(of(r => ['no', 'stop', 'careful'].includes(r.meaning)) >= 15); assert.ok(of(r => r.lang !== 'en' && !/\p{Script=Devanagari}/u.test(r.said)) >= 15, 'Hindi and Marathi in English letters');
});
test('each can be saved with its own words', () => { for (const r of REPLIES) assert.equal(wrongMeaning({ meaning: r.meaning, meaningWords: r.said, answerNeeded: false }, r.said), null, r.said); });
