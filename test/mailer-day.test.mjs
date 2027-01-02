// The day a customer names when they say "later", in English, Hindi and Marathi. Without one clear day it is 30 days, and nobody guesses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dayFrom, inDays } from '../tools/mailer/day.mjs';

const at = (d) => Date.parse(`${d}T11:00+05:30`), day = (ts) => new Date(ts + 19_800_000).toISOString().slice(0, 10);
const from = (text, wrote = '2026-12-30', now = wrote) => { const r = dayFrom(text, { at: at(wrote), now: at(now) }); return [day(r.dueAt), r.found]; };
const all = (list) => { for (const [text, want] of list) assert.deepEqual(from(text), [want, true], text); };
const none = (...list) => { for (const text of list) assert.deepEqual(from(text), ['2027-01-29', false], String(text).slice(0, 40)); };

test('some days, weeks or months from now', () => all([
  ['Contact me next week', '2027-01-06'], ['पुढच्या आठवड्यात सांगतो', '2027-01-06'], ['agle hafte', '2027-01-06'], ['अगले हफ़्ते बात करते हैं', '2027-01-06'],
  ['Write in 10 days', '2027-01-09'], ['after two weeks', '2027-01-13'], ['after a week', '2027-01-06'], ['2 weeks later', '2027-01-13'], ['in 2-3 weeks', '2027-01-20'], ['१० दिवसांनी', '2027-01-09'], ['10 din baad', '2027-01-09'],
  ['after 2 months', '2027-03-01'], ['दो महीने बाद', '2027-03-01'], ['दो महीने के बाद लिखिए', '2027-03-01'], ['do mahine baad', '2027-03-01'], ['दोन महिन्यांनी', '2027-03-01'], ['दोन महिन्यांनंतर', '2027-03-01'],
  ['next month', '2027-01-01'], ['अगले महीने', '2027-01-01'], ['पुढच्या महिन्यात', '2027-01-01'], ['Write tomorrow', '2026-12-31'],
]));
test('a month, and a day in a month', () => all([
  ['Ask me in March', '2027-03-01'], ['मार्च में बात करेंगे', '2027-03-01'], ['मार्चमध्ये लिहा', '2027-03-01'], ['We are busy till August', '2027-08-02'], ['in May', '2027-05-01'], ['मे महिन्यात', '2027-05-01'], ['मई में', '2027-05-01'],
  ['15 March', '2027-03-15'], ['on March 15th', '2027-03-15'], ['१५ मार्च', '2027-03-15'], ['15 March 2027', '2027-03-15'], ['in March 2027', '2027-03-01'], ['15 May', '2027-05-15'], ['१५ मे', '2027-05-15'],
  ['mid March', '2027-03-15'], ['after March', '2027-04-01'], ['at the end of March', '2027-04-01'], ['मार्च के बाद', '2027-04-01'], ['मार्चनंतर', '2027-04-01'], ['after December', '2027-01-01'],
]));
test('never a Sunday', () => { all([['on 14 March', '2027-03-15']]); assert.equal(day(inDays(at('2026-12-30'), 4)), '2027-01-04'); });
test('without one clear day it is 30 days, and says so', () => none(
  'Not now', 'after Diwali', 'दिवाळी नंतर', 'not in March, maybe in June', 'not in March', 'in March or in June', 'You may write again', 'मी आणि मे', 'We had 15 days of rain', 'since March', 'मार्च से', 'last March', 'in 3 years', 'next year', 'in March 2029',
  '31 February', 'The marches', 'decent work', '', null, 'x'.repeat(50_000), 'march '.repeat(100) + 'april'));
test('a time they say no to is no day, also when the no stands behind it', () => none(
  "Don't contact me in March", 'Please do not write in March', 'Not March', 'I can’t talk in March', 'Never write in March again', 'मार्च में नहीं', 'मार्च में मत लिखिए', 'मार्चमध्ये नको', 'March mein nahi', 'Not next month', 'अगले महीने नहीं', 'पुढच्या आठवड्यात नको', "Don't write on 15 March", 'not in 10 days',
  'We got our website in March last year', 'The second week of March', 'मार्च के दूसरे हफ्ते में', 'My number is [number] March is good'));
test('a no to now, or a no until then, still names the day', () => all([
  ['Not now, write in March', '2027-03-01'], ["We don't have time now, ask in March", '2027-03-01'], ['Not now. Ask in March', '2027-03-01'], ['अभी नहीं, मार्च में लिखें', '2027-03-01'], ['अभी समय नहीं है मार्च में लिखिए', '2027-03-01'], ['आत्ता नको मार्चमध्ये लिहा', '2027-03-01'], ['abhi time nahi hai, agle mahine likhna', '2027-01-01'], ['sadhya vel nahi, pudhchya mahinyat bola', '2027-01-01'],
  ['Not before March', '2027-03-01'], ["Don't write until 15 March", '2027-03-15'], ['We are not free till next month', '2027-01-01'], ['मार्च तक समय नहीं है', '2027-03-01'], ['मार्चपर्यंत वेळ नाही', '2027-03-01'],
]));
test('the end of a time, and the time after the next, are not its first day', () => all([
  ...['Ask me in the last week of March', 'March end', 'late in March', 'end March', 'मार्च के अंत में', 'मार्चच्या शेवटी', 'मार्च अखेरीस', 'मार्च अखेर', 'march ke end mein'].map(t => [t, '2027-04-01']), ['the middle of March', '2027-03-15'],
  ...['Contact me after next month', 'End of next month', 'अगले महीने के अंत में', 'अगले महीने के बाद', 'next to next month'].map(t => [t, '2027-02-01']), ...['Write after next week', 'next to next week', 'end of next week'].map(t => [t, '2027-01-13']),
]));
test('it counts from when they wrote, and a day that is over is no day', () => {
  assert.deepEqual(from('in 10 days', '2026-12-30', '2027-01-05'), ['2027-01-09', true]);
  assert.deepEqual(from('next week', '2026-12-01', '2026-12-30'), ['2027-01-29', false]);
  assert.deepEqual(from('tomorrow', '2026-12-29', '2026-12-30'), ['2027-01-29', false], 'today is not later');
  assert.deepEqual(from('in December'), ['2027-01-29', false], 'this month: nobody can say which one');
  assert.deepEqual(from('15 March', '2027-03-20'), ['2027-04-19', false]);
  assert.deepEqual(from('25 March', '2027-03-20'), ['2027-03-25', true]);
});
