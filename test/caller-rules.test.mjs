// Caller's rules by themselves: calling days and hours, and what Claude may not write in three languages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { countWords, inScript, LINK, madeUpNumber, noLinks, pushy } from '../base/words.mjs';
import { addNote, ANSWERS, callingDay, clockOf, DAY, daysLeft, fillIn, HOURS, LANGUAGES, NOTES, openNow, quickTimes, RESULTS, sayWhen, STANDARD, startsAgain, telOf, weekStart } from '../tools/caller/rules.mjs';

const at = (s) => Date.parse(s + '+05:30');

test('the eight results, with keys 1 to 7 and none for Never contact', () => {
  assert.deepEqual(RESULTS.map(r => [r.name, r.key]), [['Interested', '1'], ['Send details', '2'], ['Call back', '3'], ['Not now', '4'], ['Not interested', '5'], ['No answer', '6'], ['Wrong number', '7'], ['Never contact', undefined]]);
  assert.deepEqual(RESULTS.filter(r => !r.stop).map(r => r.id), ['no_answer', 'wrong'], 'only these leave the emails alone');
});
test('calls are for 10 to 7, Monday to Saturday, in India time', () => {
  for (const [t, open] of [['2026-12-31T09:59', false], ['2026-12-31T10:00', true], ['2026-12-31T18:59', true], ['2026-12-31T19:00', false], ['2027-01-03T12:00', false], ['2027-01-04T00:30', false]]) assert.equal(openNow(at(t)), open, t);
  assert.equal(callingDay(at('2027-01-03T12:00')), at('2027-01-04T00:00'), 'Sunday becomes Monday'); assert.equal(callingDay(at('2027-01-02T23:59')), at('2027-01-02T00:00'));
  assert.equal(callingDay(at('2026-12-31T12:00'), { days: [0] }), at('2027-01-03T00:00'));
  for (const [t, words] of [['2026-12-31T09:00', 'at 10:00 am'], ['2026-12-31T19:30', 'tomorrow at 10:00 am'], ['2027-01-02T20:00', 'on Monday at 10:00 am'], ['2027-01-03T08:00', 'tomorrow at 10:00 am']]) assert.equal(startsAgain(at(t)), `Calls start again ${words}`, t);
  assert.equal(weekStart(at('2027-01-03T12:00')), at('2026-12-28T00:00'), 'Sunday ends the week'); assert.equal(weekStart(at('2027-01-04T00:01')), at('2027-01-04T00:00'));
  const now = at('2026-12-31T23:50'); assert.equal(sayWhen(at('2027-01-01T16:30'), 'at', now), 'tomorrow, 4:30 pm'); assert.equal(sayWhen(at('2027-01-30T00:00'), 'day', now), '30 January'); assert.equal(sayWhen(now, 'day', now), 'today');
});
test('a number that nobody told us is found, as digits and as a word', () => {
  const bad = [['24 people', []], ['२४ लोक', ['23']], ['तीन दिवसांत', []], ['तीनशे ग्राहक', ['3']], ['दस मिनट', []], ['सौ लोग', []], ['लाखो', ['x']], ['fifty clients', []], ['50% more', ['50']], ['दुप्पट', []], ['आधा दाम', []], ['पाँच', ['6']], ['दोन्ही', []], ['4.5', ['4.3']]];
  for (const t of ['हजारो ग्राहक', 'शेकडो', 'सैकड़ों', 'हज़ारों', 'hundreds', 'dozens', 'Thousands of clinics', 'fourteen', 'सोळा', 'चौदह', 'दीड', 'ढाई', 'a website in two minutes', 'दोन मिनिटांत वेबसाइट', 'दो मिनट में वेबसाइट']) bad.push([t, []]);
  for (const [t, known] of bad) assert.ok(madeUpNumber(t, known), t);
  const fine = [['24 people', ['Rated 4.3 by 24 people']], ['२४ लोक', ['by 24 people']], ['चोवीस जण', ['24 people']], ['तीन दिवस', ['3 days']], ['4.3 रेटिंग', ['Rated 4.3 by']], ['1,200 लोक', ['1200']], ['पुढच्या आठवड्यात', []], ['सहाय्य करू', []], ['एक गोष्ट', []], ['one thing', []], ['साठी', []], ['सहा जण', ['six people']], ['दस्तावेज़', []], ['someone', []], ['often', []], ['क्या दो मिनट बात कर सकते हैं?', []], ['दोन मिनिटं वेळ आहे का?', []], ['Do you have two minutes?', []]];
  for (const [t, known] of fine) assert.equal(madeUpNumber(t, known), null, t);
});
test('hurry, gifts, promises and boasting are found in Marathi, Hindi and English', () => {
  for (const t of ['मोफत वेबसाइट', 'फ्री मध्ये', 'मुफ़्त में', 'मुफ्त में', 'ऑफरची वेळ', 'शेवटची संधी आहे', 'गॅरंटी', 'गारंटी है', 'आज ही', 'जल्दी करें', 'सबसे अच्छा काम', 'नंबर वन', 'A free website', 'Act now', 'the best clinics', 'Hurry', 'नमस्कार!', "Don’t miss it", 'limited seats', 'ऑफर्स', 'सवलतीत वेबसाइट', 'स्वस्त', 'सबसे सस्ता', 'गारंटीड', 'खात्री देतो', 'cheapest', 'Discounts for you', 'guarantees', 'special price', 'No.1', 'वेबसाइट फ्री है', 'The website is free', 'the best time to buy']) assert.ok(pushy(t), t);
  for (const t of ['आज बोलायला वेळ आहे का?', 'आजच्या कामाबद्दल', 'freedom', 'कृपया सांगा', 'क्या अभी बात कर सकते हैं?', 'It bestows', 'ऑफिस कुठे आहे?', 'We offered nothing', 'Are you free to talk?', 'Are you busy right now?', 'What is the best time to call?', 'क्या आप अभी फ्री हैं?', 'तुम्ही आत्ता फ्री आहात का?']) assert.equal(pushy(t), null, t);
});
test('each language is in its own letters', () => {
  assert.ok(inScript('नमस्कार, Google वर बघितलं आणि विचार केला', 'mr')); assert.ok(!inScript('Namaskar, vel aahe ka', 'mr')); assert.ok(!inScript('नमस्ते', 'en')); assert.ok(inScript('Hello there', 'en')); assert.ok(!inScript('123', 'en'));
  for (const t of ['see https://a.example', 'www.demo', 'demo.com', 'demo.in']) assert.match(t, LINK); assert.doesNotMatch('Hello. This is fine', LINK); const t0 = performance.now(); LINK.test('a-'.repeat(20_000)); assert.ok(performance.now() - t0 < 500, 'a long word is not slow');
});
test('the words we suggest pass the same checks, and names are filled in without touching anything else', () => {
  for (const k of ['say', 'message']) for (const l of LANGUAGES) { const t = STANDARD[k][l], own = fillIn(t, { name: ' ', brand: ' ' }); assert.equal(pushy(own), null, t); assert.equal(madeUpNumber(own, []), null, t); assert.ok(inScript(own, l), t); assert.ok(countWords(t) < 40); assert.match(t, /\{name\}/); assert.match(t, /\{brand\}/); }
  assert.match(STANDARD.say.hi, /^नमस्ते, हम \{brand\} से बोल रहे हैं।\n/);
  assert.equal(fillIn('{name} and {brand} and {other}', { name: '$& {brand}', brand: 'Demo' }), '$& {brand} and Demo and {other}'); assert.equal(fillIn(null, { name: 'a', brand: 'b' }), '');
});
test('a number becomes a link only when it is surely a phone number', () => {
  for (const v of ['90000 10005', '090000 10005', '+91 90000-10005', '919000010005', '९०००० १०००५', '0091 90000 10005']) assert.equal(telOf(v), 'tel:+919000010005', v);
  assert.equal(telOf('0712 2900000'), 'tel:+917122900000');
  assert.equal(telOf('+971 50 000 0000'), 'tel:+971500000000');
  for (const v of ['', null, 'call reception', '12345', '0712 2900000 ext 12', '90000 10005 / 90000 10006', '+', 'tel:1;x=2']) assert.equal(telOf(v), null, String(v));
});
test('a written question counts for 7 days', () => {
  const t = at('2026-12-29T10:00');
  assert.equal(daysLeft(t, at('2026-12-31T12:00')), 5);
  assert.equal(daysLeft(t, t), 7);
  assert.equal(daysLeft(t, t + 7 * DAY - 1), 1);
  assert.equal(daysLeft(t, t + 7 * DAY), 0);
});
test('quick times are inside the calling hours, still to come, and each once', () => {
  const show = (s) => quickTimes(at(s), HOURS).map(x => x.label);
  assert.deepEqual(show('2026-12-30T11:00'), ['In 1 hour', 'Today 5 pm', 'Tomorrow 11 am', 'Monday 11 am']); // Wednesday
  assert.deepEqual(show('2027-01-02T18:30'), ['Monday 11 am']); // Saturday evening
  assert.deepEqual(show('2027-01-03T12:00'), ['Tomorrow 11 am']); // Sunday: tomorrow is Monday
  assert.equal(quickTimes(at('2026-12-30T11:00'), HOURS)[1].dueAt, at('2026-12-30T17:00'));
});
test('a quick note is added behind what stands there', () => {
  assert.equal(addNote('', 'Asked the price'), 'Asked the price');
  assert.equal(addNote('Busy. ', 'Asked the price'), 'Busy. Asked the price');
  assert.equal(clockOf(134), '2:14'); assert.equal(clockOf(3700), '61:40');
});
test('the answers and notes we suggest are short, and promise nothing', () => {
  assert.equal(ANSWERS.length, 4); assert.equal(NOTES.length, 6);
  for (const { they, say } of ANSWERS) { assert.ok(they && say); assert.equal(pushy(say), null, say); assert.doesNotMatch(say, LINK); }
});

test('21 to 99 in Hindi and Marathi are numbers with a value, for every tool', () => {
  const HI = `इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चौवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास
    इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी अस्सी
    इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पंचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे`.trim().split(/\s+/);
  const MR = `एकवीस बावीस तेवीस चोवीस पंचवीस सव्वीस सत्तावीस अठ्ठावीस एकोणतीस तीस एकतीस बत्तीस तेहेतीस चौतीस पस्तीस छत्तीस सदतीस अडतीस एकोणचाळीस चाळीस एकेचाळीस बेचाळीस त्रेचाळीस चव्वेचाळीस पंचेचाळीस सेहेचाळीस सत्तेचाळीस अठ्ठेचाळीस एकोणपन्नास पन्नास
    एक्कावन्न बावन्न त्रेपन्न चोपन्न पंचावन्न छप्पन्न सत्तावन्न अठ्ठावन्न एकोणसाठ साठ एकसष्ट बासष्ट त्रेसष्ट चौसष्ट पासष्ट सहासष्ट सदुसष्ट अडुसष्ट एकोणसत्तर सत्तर एकाहत्तर बाहत्तर त्र्याहत्तर चौऱ्याहत्तर पंच्याहत्तर शहात्तर सत्याहत्तर अठ्ठ्याहत्तर एकोणऐंशी ऐंशी
    एक्याऐंशी ब्याऐंशी त्र्याऐंशी चौऱ्याऐंशी पंच्याऐंशी शहाऐंशी सत्त्याऐंशी अठ्ठ्याऐंशी एकोणनव्वद नव्वद एक्याण्णव ब्याण्णव त्र्याण्णव चौऱ्याण्णव पंच्याण्णव शहाण्णव सत्त्याण्णव अठ्ठ्याण्णव नव्याण्णव`.trim().split(/\s+/);
  for (const list of [HI, MR]) list.forEach((w, i) => { assert.equal(madeUpNumber(`ते ${w} आहे`, ['20 100']), w); assert.equal(madeUpNumber(`ते ${w} आहे`, [String(21 + i)]), null, w); assert.equal(madeUpNumber(String(21 + i), [w]), null, w); });
});
test('a half, a quarter and three quarters belong to the number beside them', () => {
  for (const [t, known] of [['साडेतीन तास', ['3']], ['साढ़े तीन घंटे', ['तीन']], ['सव्वा दोन', ['2']], ['सवा सौ लोग', ['100']], ['पावणे दोन', ['दोन']], ['पौने चार बजे', ['4']], ['साडेतीनशे', ['3']], ['पाव किलो', []], ['पाव टक्का', ['टक्का']], ['तीन चौथाई', ['3']], ['पाऊण तास', []]]) assert.ok(madeUpNumber(t, known), t);
  for (const [t, known] of [['साडेतीन तास', ['3.5']], ['साढ़े तीन घंटे', ['साडेतीन']], ['सव्वा दोन', ['2.25']], ['पावणे दोन', ['1.75']], ['दोनच', ['2']], ['पस्तीसही', ['35']]]) assert.equal(madeUpNumber(t, known), null, t);
});
test('a note loses its web addresses and nothing else', () => {
  for (const [t, is] of [['See https://a.example/x?k=1 now', 'See [link] now'], ['www.sample.example', '[link]'], ['sample-gym.in and docs.sample.example/a/b', '[link] and [link]'], ['5.5 stars at 10.30. In the morning', null], ['a/b and 24/7, 1.5 lakh', null], ['[email] and [phone]', null], ['वेबसाइट. नवीन', null], ['We want reels.Photos/videos too', null], ['Needs logo.In March', null], ['Mr.Patil/Mrs', null], ['Site.Com/x?key=SECRET', '[link]'], ['sample.in/Private', '[link]']]) assert.equal(noLinks(t), is ?? t);
});
test('a known time allows the words for it, and nothing else', () => {
  for (const [t, known] of [['साडेदहा वाजता', '10:30'], ['साढ़े दस बजे', '10.30'], ['सव्वा नऊ', '9:15'], ['सवा नौ बजे', '9:15 am'], ['पावणे दहा', '9:45'], ['पौने दस बजे', '9.45'], ['दीड वाजता', '1:30 pm'], ['साडेसात वाजता', '19:30'], ['पाऊण तास लागेल', '45 minutes'], ['पौन घंटा', '45 मिनट']]) assert.equal(madeUpNumber(t, [known]), null, t);
  for (const [t, known] of [['साडेअकरा', '10:30'], ['पावणे नऊ', '9:45'], ['सव्वा दहा', '10:30'], ['rated 4.5', 'open 4:30'], ['पाऊण तास', '40 minutes'], ['दुगुने फोटो', '12'], ['दुगुनी', ''], ['बारह गुना', '12'], ['बारा पट', '12']]) assert.ok(madeUpNumber(t, [known]), t);
});
test('ordinary words that only look like a number stay', () => {
  for (const t of ['वडा पाव आणि पाव भाजी', 'ताजा पाव रोज मिळतो', 'पावणे येणार आहेत', 'साडी आणि साड्या', 'साडेसाती', 'छत्तीसगढ मध्ये', 'बावनकशी सोनं', 'पाऊस आणि पावती', 'सवाल और जवाब', 'सत्तेत आणि सातत्य', 'पचास्पद', 'चौथा मजला', 'पौर्णिमा', 'साठवण']) assert.equal(madeUpNumber(t, []), null, t);
});
