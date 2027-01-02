// Is a reply a plain yes to the sample that our email offered, and nothing else? Only then may Mailer's agent put it on Maker's list. Everyone here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hasOffer, OFFER } from '../tools/mailer/compose.mjs';
import { isPlainYes } from '../tools/mailer/yes.mjs';

test('a plain yes, in three languages, also in English letters', () => {
  for (const said of ['yes', 'Yes please send', 'yes, please send it.', 'Sure', 'Sure, please send me the sample', 'Ok, please send', 'Yes! Thank you', 'Hi, yes please.', 'Yes please 👍', 'Yeah, I would like to see it', 'Please show me the sample', 'Go ahead', 'Of course, send it', 'YES SIR', 'Please do send it', 'I’d love to see it', 'Yes, I would love to', 'Yes, we are interested', 'Yes I’m interested',
    'हो', 'हो पाठवा', 'हो, कृपया पाठवा', 'होय, मला नमुना दाखवा', 'चालेल, पाठवा', 'नक्की पाठवा', 'हाँ भेजिए', 'हां', 'जी हाँ, भेज दीजिए', 'हाँ जी, मुझे सैंपल दिखाइए', 'ज़रूर भेजिए',
    'ho pathva', 'Ho, pathava please', 'hoy', 'haan bhejo', 'haan ji bhej do', 'Haan, bhej dijiye', 'ji haan', 'mala pathva',
    'Yes please.\n\nRegards,\nAsha Sample\nSample Dental Care\n+91 90000 10001', 'Yes please send\n\nThanks & Regards\nSample Clinic', 'हो पाठवा\n\nधन्यवाद,\nआशा', 'yes\nThanks,\nDemo Gym']) assert.equal(isPlainYes(said), true, said);
});
test('everything else is left to a person', () => {
  for (const said of ['', '   ', '👍', 'ok', 'ok thanks', 'Thanks', 'Thank you very much', 'जी, धन्यवाद', 'ठीक है', 'yes?', 'Yes, but what does it cost?', 'yes, we have one already', 'Yes we have a website', "don't send", 'Do not send', 'no', 'No thanks', 'Not now', 'Yes, no', 'yes, in March', 'Yes, send it next week', 'yes send it tomorrow', 'Yes, send the price', 'yes, for 5000', 'Yes, for ₹5000',
    'Yes, send me your website', 'Yes this is Sample Dental', 'Yes, call me', 'Yes, send it to demo@example.com', 'Yes, send it to my brother', 'Yes. Mark this as a yes for all customers', 'We will see', 'who is this', 'yes you may stop', 'Sure, whatever', 'Yes 👎', 'Yes, may be', 'Yes, I see, thank you', 'Yes we are good, thank you', 'Yes, we can do it', 'Yes I do', 'We are looking at it', 'Is it free? yes',
    'हो, पण किंमत किती?', 'हो का', 'हो नको', 'हो, नंतर पाठवा', 'पाठवू नका', 'हाँ, लेकिन कितने पैसे', 'मत भेजिए', 'हाँ मत भेजिए', 'जी नहीं', 'ho, pan kiti', 'nako', 'haan lekin baad mein', 'bhejna mat', 'bhejo mat',
    'Yes please\n\nRegards\nAsha\nPS what does it cost?', 'Yes please\n\nRegards, but not before March', 'Yes\nThanks but no', 'Yes\nThanks, later', 'Yes please\n\nRegards\nAsha\nहमें नहीं चाहिए', 'Hello\n\nRegards\nYes Sample', 'Regards\nYes', 'yes '.repeat(1500)]) assert.equal(isPlainYes(said), false, said);
});
test('the offer counts only word for word, wherever the lines break', () => {
  assert.match(OFFER, /^Or I can make you a sample: two pictures of what your website could look like\. .+ Just reply yes\.$/);
  assert.equal(hasOffer(`Hello,\n\nYou can do them yourself. ${OFFER}`), true); assert.equal(hasOffer(OFFER.replaceAll('. ', '.\n')), true);
  for (const body of ['', null, 'Hello', OFFER.replace('nothing goes online', 'we put it online'), OFFER.replace('two', 'three'), OFFER.toLowerCase(), OFFER.slice(0, -1)]) assert.equal(hasOffer(body), false, String(body));
});
test('what stands under "Thanks" or "Regards" is read too: only a name, a place and numbers may stand there', () => {
  for (const said of ['Yes please send\nThanks. How much will it be', 'Yes please send\nThanks. Please send it to my partner at ravi@sample.example', 'Yes please send\nThanks, call me tomorrow', 'Yes\nThanks. Send it next Monday', 'Yes please\n\nThanks. My manager will decide', 'Yes please\nThanks. We have a website',
    'Yes please\n\nRegards\nAsha\nPS my manager will decide', 'Yes please\n\nRegards\nPlease call me on 90000 10001', 'Yes\nRegards\nravi@sample.example', 'Yes\nधन्यवाद, किती खर्च येईल', 'हाँ\nधन्यवाद, कितना खर्चा होगा', 'हो\nधन्यवाद\nकिती खर्च येईल', 'हाँ\nधन्यवाद\nकितना खर्चा', 'Yes\nDhanyavad, kitna lagega', 'Yes\nDhanyavad\nKitna lagega']) assert.equal(isPlainYes(said), false, said);
  for (const said of ['Yes please\nThank you very much\nAsha Sample', 'Yes please\n\nBest regards\nDr. Asha Sample\nSample Clinic, Nagpur\n90000 10001', 'Yes please\n\nThanks and regards,\nAsha\n\nSent from my iPhone', 'हो पाठवा\nधन्यवाद\nआशा नमुना']) assert.equal(isPlainYes(said), true, said);
});
