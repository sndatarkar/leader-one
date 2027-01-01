// The check of a whole letter that Claude wrote again after a comment: the comment wins over the writing rules, not over the truth. Everyone here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { withGoodbye, withPointers, starter } from '../tools/mailer/compose.mjs';
import { pointersIn, wrongLetter } from '../tools/mailer/letter.mjs';

const BOOK = 'https://example.com/asha', WHO = { senderName: 'Asha', legalName: 'Sample Media', address: '1 Sample Road, Nagpur', signature: 'Thanks,\nAsha Demo\nWebsites that work' };
const LEAD = { name: 'Smile Dental | Best Dentist', category: 'Dental clinic', locality: 'Sadar', address: 'Plot 12, Example Avenue, Sadar, Nagpur 440001', rating: 4.6, review_count: 38, website: 'https://smile.example' };
const KNOWN = 'Smile Dental. We let children sit in the chair before any treatment. Open since 1998. Parking is behind the clinic, off the lane.';
const Q = 'let children sit in the chair before any treatment';
const NOTES = [
  { note: 'Move the line about children sitting in the chair to the top of your first page, because a worried parent wants to know that first.', quote: Q },
  { note: 'Say how long you have been open beside your name. People choosing a dentist look for that before the treatments.', quote: 'Open since 1998' },
  { note: 'Put the chair visit in your Google listing too, because many parents read only that and never open the website.', quote: Q }];
const OPENING = 'Hello,\n\nYour website says you let children sit in the chair before any treatment. That line is near the bottom of the page.\n\nIt probably means most nervous parents never read it, and your phone stays quiet when it could have rung.\n\nI run Sample Media, based in Nagpur.';
const TODAY = withPointers(OPENING, NOTES.map(n => n.note), { booking: BOOK });
const check = (d = {}, o = {}) => wrongLetter({ subject: 'The chair first', body: TODAY, ...d }, { lead: LEAD, known: KNOWN, booking: BOOK, who: WHO, ...o });
const say = (line, o) => check({ body: `Hello,\n\n${line}\n\nWould that help you?` }, o);
const passes = (...lines) => { for (const l of lines) assert.equal(say(l), null, l); };
const refused = (re, ...lines) => { for (const l of lines) assert.match(say(l) || 'PASSED', re, l); };
const stood = (line) => ({ before: { subject: 'The chair first', body: `Hello,\n\n${line}` } });

test('the letters that Socket writes today pass as they stand', () => {
  assert.equal(check(), null); assert.equal(check({ body: withPointers(OPENING, NOTES.map(n => n.note)) }, { booking: '' }), null);
  // the other letters Claude saves today: an opening about their line of business, with nothing read, a follow-up, and the goodbye
  const segment = ['Hello,\n\nMost dental clinics answer the same few calls all day: the timings, the cost, whether a child will be seen.\n\nEach call is short, but together they usually take an hour from the person at your desk. I run Sample Media, based in Nagpur, and see this often.',
    'Hello,\n\nSomeone who has a toothache at night wants two answers: are you open tomorrow, and can they come. If they cannot find out, they probably try the next clinic on the list, and you never know they looked.\n\nSample Media, based in Nagpur, helps clinics answer that before the phone rings.',
    'Hello,\n\nA small thing that helps many clinics: record a message with the timings for people who call after hours. Without it, a caller often assumes you are closed for good and tries another place.\n\nYou can do that yourself today. The rest of that work is what Sample Media, based in Nagpur, does for clinics.'];
  const tips = ['Record a message with your timings, so that people who call after hours know when to try again.', 'Say what a first visit costs in your Google listing, because that is the question most callers have.', 'Reply to every review in one line, because new patients read the replies as well.'];
  for (const s of segment) { const body = withPointers(s, tips, { booking: BOOK, studied: false }); assert.equal(check({ body }, { known: '', before: { subject: '', body } }), null, s); }
  const follow = withPointers('Hello,\n\nYour website says parking is behind the clinic, off the lane. People who drive in for the first time usually want to know that before they leave home.',
    ['Put the parking line next to your address, because people look for both together.', 'Add the year you opened to your Google listing, where people compare clinics.', 'Name the lane in your directions, so that nobody drives past the turning.'], { booking: BOOK });
  assert.equal(check({ subject: 'Re: The chair first', body: follow }, { before: { subject: 'Re: The chair first', body: 'x' } }), null);
  assert.equal(check({ body: withGoodbye('Hello,\n\nI will stop here, since this may not be the right time. I hope the pointers are useful to you.', BOOK) }), null);
  const s = starter({ ...LEAD, tw_gap_json: '["not_mobile"]' }, { legalName: 'Sample Media', city: 'Nagpur' }); assert.equal(check(s, { known: '', before: s }), null);
});
test('a comment may break the writing rules', () => {
  const before = { subject: 'The chair first', body: TODAY }, after = (d) => check(d, { before });
  const close = (n) => `These are the ${n} changes I noted. You can do them yourself, or if you need my help, we can have a quick call. You can [schedule it here](${BOOK}).`;
  for (const [name, d] of Object.entries({
    'two lines': { body: 'Your website says you let children sit in the chair before any treatment.\nMove that line to the top, because a worried parent wants to know it first.' },
    'two pointers': { body: [OPENING, `1. ${NOTES[0].note}`, `2. ${NOTES[2].note}`, close('two')].join('\n\n') }, bullets: { body: [OPENING, `- ${NOTES[0].note}\n- ${NOTES[2].note}`, close('2')].join('\n\n') },
    'a question': { body: TODAY.replace('I run Sample Media', 'Are you open on Sunday? I run Sample Media') }, 'no closing line': { body: [OPENING, `1. ${NOTES[0].note}`].join('\n\n') }, 'one paragraph': { body: `${OPENING} ${NOTES.map(n => n.note).join(' ')} ${close('three')}` },
    'a long subject': { subject: 'x'.repeat(300) }, 'one word': { subject: 'Chairs' }, 'no opening': { body: 'Do you open on Sunday?' },
  })) assert.equal(after(d), null, name);
  assert.match(after({ body: [OPENING, `1. ${NOTES[0].note}`, `2. ${NOTES[2].note}`, close('three')].join('\n\n') }), /"three"/, 'two pointers are not three');
});
test('honest sentences pass', () => passes('May I ask when you open?', 'You may like this.', 'I can offer some help with that.', 'The line is free to read on your first page, and the best one there.', 'Send your patients a reminder the day before, so that fewer of them forget.', 'When a call is not answered, people try the next clinic.',
  'Put a picture of your team at the top of the page.', 'Ask happy patients for a quick review.', 'Say on the first page if you see urgent cases.', 'Someone in a hurry looks for the number first.', 'There is no hurry.', 'Name the lane, so that people do not miss the turning.', 'I came across Smile Dental on Google Maps while looking at clinics in Sadar.',
  'You have a 4.6 rating from 38 reviews.', 'You have been open since 1998.', 'I looked at your website.', 'I have not visited your clinic.', 'Would it help if I called you on Monday?', 'Are you the right person to ask about this, or is there someone else?', 'Your page says "We let children sit in the chair".', 'Your page says “let children sit in the chair before any treatment.”', "It's the parents' choice, and it's the kids' day."));

test('nothing in it, or too much', () => {
  for (const d of [{ subject: ' ' }, { body: '\n ' }, { subject: undefined }, { body: null }]) assert.match(check(d), /subject and a letter/);
  assert.match(check({ subject: 'x'.repeat(301) }), /300/); assert.match(check({ body: 'x'.repeat(10_001) }), /10,000/); assert.equal(check({ body: 'x'.repeat(10_000) }), null);
});
test('a gap is refused, and a "Re:" only when it is new', () => {
  refused(/Fill in or take out \[/, '[Say how we could help.]', 'Hello [name], look here.'); assert.match(check({ subject: 'For [name]' }), /\[name\]/);
  for (const subject of ['Re: your clinic', 'RE : your clinic', 'Fwd: your clinic']) assert.match(check({ subject }), /pretend/); assert.equal(check({ subject: 'Re: The chair first' }, { before: { subject: 'Re: The chair', body: '' } }), null);
});
test('a number that nobody gave is refused, in digits and in words', () => {
  refused(/"4999"/, 'It costs 4999.', 'It costs ४९९९ रुपये.'); refused(/"five"/, 'It costs five thousand.'); refused(/"hundreds"/, 'We have helped hundreds of clinics.'); refused(/"%"/, 'You could get 38% more calls.'); refused(/"4"/, 'There are 4 clinics near you.');
  refused(/"पाच"/, 'याचा खर्च पाच हजार आहे.'); refused(/"पाँच"/, 'इसमें पाँच हज़ार लगेंगे।'); refused(/"दहा"/, 'दहा पाने लागतात.');
  for (const [line, was] of [['It costs 4999.', 'It costs 4,999.'], ['It costs five thousand.', 'It costs five thousand.'], ['It costs 5 and not 1000.', 'It costs five thousand.']]) assert.equal(say(line, stood(was)), null, line);
  assert.match(check({ body: TODAY.replace('a worried parent', 'three worried parents') }) || 'PASSED', /"three"/, 'three points are not three parents'); assert.match(check({ body: TODAY.replace('the three changes', 'the five changes') }), /"five"/);
  assert.match(check({ subject: '7 ideas' }), /"7"/); assert.match(say('You have 3 doctors.', { before: { subject: '', body: TODAY } }), /"3"/, 'the numbers of a list are not facts');
});
test('the Hindi and Marathi numbers from 21 to 99 too', () => {
  for (const [line, word] of [['इसमें पैंतीस पेज हैं।', 'पैंतीस'], ['यात पस्तीस पाने आहेत.', 'पस्तीस'], ['यात पस्तीसच पाने आहेत.', 'पस्तीसच'], ['इसमें अड़तालीस पेज हैं।', 'अड़तालीस']]) {
    refused(new RegExp(`"${word}"`), line); assert.equal(say(line, stood(line)), null, line); assert.equal(say(line, { known: `${KNOWN} ${line}` }), null, line);
  }
  assert.match(say('इसमें पैंतीस पेज हैं।', stood('इसमें छत्तीस पेज हैं।')) || 'PASSED', /पैंतीस/); assert.equal(say('तुमच्याकडे तीन डॉक्टर आहेत.', { known: 'We have 3 doctors.' }), null, 'a number the base knows goes by its value'); passes('दोन्ही ओळी छान आहेत.', 'दोनों लाइनें अच्छी हैं।');
  assert.match(say('इसमें पैं\u200dतीस पेज हैं।') || 'PASSED', /not in what we know/, 'with a letter nobody can see');
  const start = performance.now(); for (const long of ['क'.repeat(9900), 'मी,'.repeat(3300), 'चार'.repeat(3300)]) check({ body: long }); assert.ok(performance.now() - start < 5000, 'a long word is looked at once');
});
test('made-up words and made-up meetings are refused, unless they stood there', () => {
  refused(/quotation marks/, 'Your page says "we have the best lasers".', 'Your page says “gentle with everyone”.', "Your page says 'gentle with everyone'."); assert.equal(say('You say "gentle with everyone".', stood('Your sign says “Gentle with everyone”')), null);
  const met = ['I visited your clinic.', 'I recently visited your clinic.', 'I called your desk.', 'We met at the market.', "I've spoken to your desk.", 'I am a customer.', "I'm one of your patients.", 'My wife comes to you.', 'A patient told me about you.', 'As we discussed, here it is.', 'It was nice meeting you.'];
  refused(/has to be true/, ...met); for (const l of met) assert.equal(say(l, stood(l)), null, l); assert.equal(say('Last week I visited.', stood('I have visited your clinic.')), null);
  for (const l of ['I looked at your website.', 'I had a look at your website.', 'I read a line on your site.', 'Your website says you are open.']) { assert.match(say(l, { known: ' ' }) || 'PASSED', /Nothing was read/, l); assert.equal(say(l, { known: '', ...stood('I had a look at your website.') }), null, l); }
  assert.equal(say('Put the timings at the top of your website.', { known: '' }), null);
});
test('something ready to show them is refused, unless it stood there', () => {
  const ready = ['I made a mock-up for you.', 'Want a mockup?', 'Let me send you a mock up.', 'Here is an audit for you.', 'I can send you a free audit.', 'I have prepared a short audit of your site.', 'I can send you a sample.', 'Would you like a sample?', 'We drew a picture of your new page.', 'A free demo is waiting for you.', 'Your prototype is ready.'];
  refused(/nothing ready/, ...ready); for (const l of ready) assert.equal(say(l, stood(l)), null, l);
  for (const l of ['Your website lists audit work first.', 'I noticed you do audits for small shops.', 'I read that you collect samples at home.', 'Your free demo class is hard to find.']) assert.equal(say(l, { known: 'We do audits, collect samples and give a free demo class.' }), null, l);
});
test('a phone number, an email address and a street address are refused, whoever wrote them', () => {
  for (const o of [undefined, stood('Call me on 90000 12345 or asha@example.com, 1 Sample Road')]) for (const [l, re] of [['Call me on 90000 12345.', /phone number/], ['मला ९०००० १२३४५ वर फोन करा.', /phone number/], ['Write to asha@example.com.', /phone number/], ['We sit at 1 Sample Road.', /address/]]) assert.match(say(l, o) || 'PASSED', re, l);
  refused(/address/, 'You are at Plot 12, near the school.', 'I saw that you are on Example Avenue.', 'You are in Nagpur 440001.'); const any = { before: { subject: '', body: '12 and 4' } };
  for (const l of ['Come to 12 Demo Road.', 'Come to 12, Demo Park Lane.', 'Come to Plot 4.', 'Come to Flat No. 4.']) assert.match(say(l, { ...any, lead: {}, who: {} }) || 'PASSED', /address/, l);
  passes('I was looking at clinics in Sadar.', 'We are based in Nagpur.'); assert.equal(say('Clinics on Demo Road get many callers.', { lead: { ...LEAD, locality: 'Demo Road', address: '5, Demo Road, Nagpur' } }), null, 'an area can be a road'); const nagar = { lead: { ...LEAD, address: '7, Demo Nagar, Nagpur' } }; assert.equal(say('I was looking at clinics in Demo Nagar.', nagar), null); assert.match(say('You are at 7, Demo Nagar.', nagar), /address/);
  assert.equal(say('I came across Example Plaza Hotel.', { lead: { name: 'Example Plaza Hotel', address: 'Example Plaza, Nagpur' } }), null, 'their name is not their address');
});
test('a link is refused, except ours to book a call', () => {
  refused(/link/, 'See www.example.org for more.', 'See https://smile.example now.', 'See smile.example for more.', 'See sample.shop for more.', 'You can [look here](https://evil.example/x).', `Book here: ${BOOK}`, `You can [](${BOOK}).`, `You can [look](${BOOK}/more).`);
  passes(`You can [pick a time](${BOOK}).`); assert.match(say(`You can [pick a time](${BOOK}).`, { booking: '' }), /link/); refused(/"4999"/, `You can [pay 4999](${BOOK}).`);
});
test('guilt and false urgency are refused, whoever wrote them', () => {
  const bad = ['I have not heard from you.', 'You did not reply to me.', 'I am still waiting.', 'Just a reminder about my last email.', 'I wanted to remind you of this.', 'You ignored my email.', 'I am bumping this up.', 'Hurry, this helps.', 'This is urgent.', 'Please do it immediately.', 'Call me right away.', 'Act now.', 'This is your last chance.', 'It is for today only.', 'We have limited seats.', 'Do it before it is too late.', 'Time is running out.', 'This ends soon.', "Don't miss this.", "Parents look, so don’t miss it."];
  refused(/^Take out "/, ...bad); for (const l of bad) assert.match(say(l, stood(l)) || 'PASSED', /^Take out "/, l);
  refused(/^Take out "/, 'आजच फोन करा.', 'लगेच उत्तर द्या.', 'शेवटची संधी आहे.', 'तुरंत जवाब दीजिए।', 'यह आखिरी मौका है।'); passes('तुमची वेबसाइट मी वाचली. आपण बोलू शकतो का?', 'क्या आप रविवार को खुले रहते हैं?');
});
test('a discount, a gift or a guarantee is refused, unless it stood there', () => {
  for (const l of ['There is a discount for you.', 'I do it free of charge.', 'I guarantee more calls.', 'तुम्हाला सवलत मिळेल.', 'यह मुफ़्त है।']) { refused(/^Take out "/, l); assert.equal(say(l, stood(l)), null, l); }
});
test('a sign-off is refused, because the app adds it', () => {
  for (const end of ['Regards,\nAsha', 'Thanks', 'Asha', '- Asha', '— Asha, Sample Media', 'Sample Media', 'Asha Demo', 'Websites that work', 'Team Sample Media', 'asha.']) assert.match(check({ body: `${OPENING}\n\n${end}` }) || 'PASSED', /sign-off/, end);
  assert.equal(check({ body: 'Hello,\n\nDo you open on Sunday? This is Asha from Sample Media, based in Nagpur.' }), null); assert.match(check({ body: 'Do you open on Sunday?\nAsha' }), /sign-off/);
});

// refused when Claude brings it, fine when it stood in the letter
const onlyWhenItStood = (re, ...lines) => { refused(re, ...lines); for (const l of lines) assert.equal(say(l, stood(l)), null, l); };// refused, whoever wrote them
const always = (re, ...lines) => { refused(re, ...lines); for (const l of lines) assert.match(say(l, stood(l)) || 'PASSED', re, l); };
test('more made-up meetings', () => {
  onlyWhenItStood(/has to be true/, 'I was at your clinic yesterday.', 'I stopped at your clinic.', 'I sat in your waiting room.', 'My cousin is your patient.', 'A friend recommended you.', 'मी तुमच्या क्लिनिकला भेट दिली.', 'मैं आपके क्लिनिक आया था।');
  passes('मी तुमच्या वेबसाइटला भेट दिली.', 'मैं आपके क्लिनिक नहीं आया था।', 'Ask patients who liked the visit to recommend you.');
});
test('more that is not ready', () => {
  onlyWhenItStood(/nothing ready/, 'I already made the new page.', 'I have built a new homepage for you.', 'The new design is ready.', 'Here is a draft of the page.', 'I recorded a video for you.');
  passes('We built a website for a clinic in Nagpur.', 'We have made websites for clinics.', 'Once the new page is ready, tell Google.', 'Record a short video of the chair.', 'Here is one idea for your page.');
});
test('more hurry, guilt and gifts', () => {
  always(/^Take out "/, 'Reply by Friday.', 'Last few slots left.', 'Act fast.', 'Tell me ASAP.', 'Offer ends Sunday.', 'Do it before someone else does.', 'I am yet to hear from you.', 'I wrote to you twice already.'); onlyWhenItStood(/^Take out "/, 'It costs nothing.', 'No charge.', 'The first page is on us.');
  passes('Do you open on Sunday?', 'I wrote to you about the chair.', 'Parents may decide on us or you.', 'Callers want an answer before they leave home.');
});
test('more sign-offs, and an address in words', () => {
  for (const end of ['धन्यवाद,\nआशा', 'आपला,\nआशा', 'Yours truly', 'Yours sincerely,\nA. Demo']) { const body = `${OPENING}\n\n${end}`; for (const o of [{}, { before: { subject: '', body } }]) assert.match(check({ body }, o) || 'PASSED', /sign-off/, end); }
  always(/email address/, 'Write to asha at example dot com.');
  passes('Parents look at the first page.', 'धन्यवाद, तुमची वेबसाइट छान आहे.');
});
test('a wording that Claude suggests may stand in quotation marks, what they say must be theirs', () => {
  passes('Add a button that says "Book a visit".', 'A heading such as "Nervous children are welcome" would help.', 'Say "We are gentle with children" at the top.', 'You could write "Parking behind the clinic" there.', 'Add a line to your page that says "Ask us anything".', 'Use a title such as "Gentle care for children".', 'Add the line "Ask us anything".', 'Add a button, such as ‘Book a visit’.');
  refused(/quotation marks/, 'Your page says "We have lasers".', 'You say "We have lasers".', 'Your page has a line that says "We have lasers".', 'Move the line "We have lasers" up.', 'Put it higher, because your page says "We have lasers".', 'Patients say "We love them".', 'Add this, because patients say "We love them".', 'Your heading "We have lasers" is good.');
  refused(/"5"/, 'Add a button that says "Save 5 today".');
  assert.equal(check({ body: 'Hello,\n- Add a button that says "Book a visit"\n- Put up a sign that says "Park here"' }), null);
});
test('the points of a letter may be counted, as a list or as paragraphs', () => {
  const [a, , c] = NOTES.map(n => n.note), two = ['I have two small suggestions.', 'Here are two quick changes.', 'These are two of the changes I noted.'], letter = (line, ...rest) => check({ body: ['Hello,', line, ...rest].join('\n\n') }, { before: { subject: 'x', body: TODAY } });
  for (const line of two) { assert.equal(letter(line, `1. ${a}`, `2. ${c}`), null, line); assert.equal(letter(line, a, c), null, line); assert.match(letter(line, `1. ${a}`) || 'PASSED', /"two"/, line); }
  assert.match(letter('I have five small suggestions.', a, c) || 'PASSED', /"five"/); assert.match(letter('You have two doctors.', a, c) || 'PASSED', /"two"/);
});

test('the pointers in a letter, with the quote only when the words are the same', () => {
  const list = (...lines) => pointersIn([OPENING, ...lines, 'Would that help?'].join('\n\n'), NOTES), [a, b, c] = NOTES;
  assert.deepEqual(pointersIn(TODAY, NOTES), NOTES); assert.deepEqual(list(`1. ${c.note}`, `2. ${a.note}`), [c, a], 'another order, and only two'); assert.deepEqual(list(`- ${a.note}\n- ${b.note}`), [a, b]); assert.deepEqual(list(`1) ${a.note.toUpperCase()}`)[0].quote, Q);
  assert.deepEqual(list(`1. ${a.note}`, '2. Say how long you have been open.'), [a, { note: 'Say how long you have been open.', quote: '' }]);
  assert.deepEqual([list(), pointersIn(''), pointersIn(null), pointersIn('Open since\n1998. A good year')], [[], [], [], []]); assert.equal(list(...[1, 2, 3, 4].map(n => `${n}. Point ${n}`)).length, 3); assert.deepEqual(pointersIn('1. Hi'), [{ note: 'Hi', quote: '' }]);
});
