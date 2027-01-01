// What may stand in an answer that Claude suggests to a customer's reply.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHECK, LANGUAGES, wrongAnswer, withCheck } from '../tools/mailer/words.mjs';
import { inScript } from '../base/words.mjs';

const MEANING = 'Thank you for writing to us.';
const check = (language, text, english = MEANING, theySaid = '') => wrongAnswer({ text, language, english: language === 'en' ? undefined : english }, theySaid);
const passes = (language, ...texts) => { for (const t of texts) assert.equal(check(language, t), null, t); };
const refused = (language, ...texts) => { for (const t of texts) assert.match(check(language, t) || 'PASSED', /^Take out "/, t); };

test('ordinary friendly answers pass', () => {
  passes('en', 'Thank you for writing. Yes, we make websites for clinics like yours. May I call you to hear what you need?',
    'You may like this', 'Monica asked us', 'Hello Payal, thank you for your reply.', 'Yes, we can help you with that.', 'May we talk on the phone?', 'Hello Asha,\nMay I ask what you need?', 'Hello Asha, May I ask what you need?',
    'Could you tell me which pages you would like?', 'That is no problem at all. Thank you for telling us.', 'Yes, your patients can write to you from the website.', 'We are a small team from Nagpur, and we make websites for shops.',
    'I understand. We do not write to you again.', 'Which number is good to call you on?', 'Are you free to talk?', 'Please tell us a little about your shop.', 'Sorry for the trouble. You can ask me anything about the website.', 'Is there one page you like more than the others?');
  passes('hi', 'लिखने के लिए धन्यवाद। हां, हम क्लिनिक के लिए वेबसाइट बनाते हैं। क्या हम फोन पर बात कर सकते हैं?',
    'आपको क्या ज़रूरत है, कृपया बताइए।', 'जी हां, हम आपकी मदद कर सकते हैं।', 'क्या आप अपनी दुकान के बारे में बताएंगे?', 'आपके जवाब के लिए बहुत धन्यवाद।', 'कोई बात नहीं। बताने के लिए धन्यवाद।', 'इसमें आपकी तस्वीरें भी शामिल हैं।',
    'आपको कैसी वेबसाइट चाहिए?', 'हम एक छोटी टीम हैं और नागपुर में काम करते हैं।', 'मैं आपको फोन कर सकता हूं क्या?', 'आपसे बात करके अच्छा लगा।', 'आपकी कला और कलम सुंदर हैं।', 'दिनेश जी, नमस्ते। आपका संदेश मिला।', 'यह जानकारी जरूरी है, कृपया भेजिए।', 'क्या आपके पास अपनी वेबसाइट है?');
  passes('mr', 'लिहिल्याबद्दल धन्यवाद. हो, आम्ही क्लिनिकसाठी वेबसाइट बनवतो. आपण फोनवर बोलू शकतो का?',
    'आम्ही तुम्हाला मदत करू शकतो', 'तुमचे आजोबा कसे आहेत?', 'तुमच्या उत्तराबद्दल खूप धन्यवाद.', 'तुम्हाला कशी वेबसाइट हवी आहे?', 'काही हरकत नाही. कळवल्याबद्दल धन्यवाद.', 'मी तुम्हाला फोन करू का?', 'आम्ही तुम्हाला फोन करू का?', 'आम्ही तुमच्याशी बोलू इच्छितो.',
    'तुमच्या दुकानाबद्दल थोडे सांगाल का?', 'आम्ही नागपूरमध्ये काम सुरू केले आहे.', 'तुमच्या परवानगीने फोटो वापरता येतात.', 'मी नवीन वेबसाइटबद्दल लिहिले होते.', 'या वेबसाइटची फीचर सोपी आहेत.', 'वर्षा ताई, नमस्कार. तुमचा संदेश मिळाला.', 'हो, रुग्ण तुम्हाला वेबसाइटवरून लिहू शकतात.', 'आपल्या भावना समजल्या. धन्यवाद.', 'आपण यावर फोनवर बोलूया का?');
});

test('no number, in digits or in words', () => {
  refused('en', 'It has 3 pages', 'It takes two minutes', 'It has twenty-one pages', 'It is half done', 'It is 10% more', 'It is ½ done', 'It is ₹ only', 'We asked you twice', 'We made a dozen pages', 'We asked you thrice');
  refused('hi', 'इसमें ३ पेज हैं', 'बस दो मिनट लगते हैं', 'इसमें पैंतीस पेज हैं', 'यह पैंतीस हजार है', 'इसमें इक्कीस पेज हैं');
  refused('mr', 'यात ३ पाने आहेत', 'फक्त दोन मिनिटे लागतात', 'यात पस्तीस पाने आहेत', 'यात पस्तीसच पाने आहेत', 'ते हजारांत आहे', 'आपण चारला बोलू', 'दोनदा विचारले आहे');
});

test('every Hindi and Marathi number from 21 to 99', () => {
  const HI = `इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चौवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास
    इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी अस्सी
    इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पंचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे`.trim().split(/\s+/);
  const MR = `एकवीस बावीस तेवीस चोवीस पंचवीस सव्वीस सत्तावीस अठ्ठावीस एकोणतीस तीस एकतीस बत्तीस तेहेतीस चौतीस पस्तीस छत्तीस सदतीस अडतीस एकोणचाळीस चाळीस एकेचाळीस बेचाळीस त्रेचाळीस चव्वेचाळीस पंचेचाळीस सेहेचाळीस सत्तेचाळीस अठ्ठेचाळीस एकोणपन्नास पन्नास
    एक्कावन्न बावन्न त्रेपन्न चोपन्न पंचावन्न छप्पन्न सत्तावन्न अठ्ठावन्न एकोणसाठ साठ एकसष्ट बासष्ट त्रेसष्ट चौसष्ट पासष्ट सहासष्ट सदुसष्ट अडुसष्ट एकोणसत्तर सत्तर एकाहत्तर बाहत्तर त्र्याहत्तर चौऱ्याहत्तर पंच्याहत्तर शहात्तर सत्याहत्तर अठ्ठ्याहत्तर एकोणऐंशी ऐंशी
    एक्याऐंशी ब्याऐंशी त्र्याऐंशी चौऱ्याऐंशी पंच्याऐंशी शहाऐंशी सत्त्याऐंशी अठ्ठ्याऐंशी एकोणनव्वद नव्वद एक्याण्णव ब्याण्णव त्र्याण्णव चौऱ्याण्णव पंच्याण्णव शहाण्णव सत्त्याण्णव अठ्ठ्याण्णव नव्याण्णव`.trim().split(/\s+/);
  assert.deepEqual([HI.length, MR.length], [79, 79]);
  refused('hi', ...HI.map(w => `इसमें ${w} पेज हैं`));
  refused('mr', ...MR.map(w => `यात ${w} पाने आहेत`));
  passes('mr', 'छत्तीसगढ मध्ये आमचे ग्राहक आहेत.', 'तुमचे ऑफिस किंवा पोलीस स्टेशन जवळ आहे का?');
});

test('no money', () => {
  refused('en', 'The price is small', 'It costs little', 'You pay us later', 'There is no fee', 'Thanks in advance', 'It is in your budget', 'The rates are fair', 'GST is extra', 'It is a few Rs. more', 'Sirf thoda paisa lagta hai');
  refused('hi', 'इसकी कीमत कम है', 'कीमतें कम हैं', 'इसके दाम कम हैं', 'यह कुछ रुपये का है', 'यह कुछ रुपए का है', 'इसका खर्च कम है', 'हमारी फ़ीस कम है', 'आपका बजट क्या है', 'थोड़ा एडवांस चाहिए', 'पैसों की बात नहीं', 'यह निःशुल्क है आपके लिए', 'पेमेंट आसान है यहां');
  refused('mr', 'याची किंमत कमी आहे', 'ते काही रुपयांत होते', 'पैशांची चिंता नको', 'याचा दर कमी आहे', 'कमी दरात मिळते हे', 'फी कमी आहे आमची', 'तुमचे बजेट किती आहे', 'रक्कम कमी आहे ही', 'थोडा ॲडव्हान्स लागतो', 'थोडा अ‍ॅडव्हान्स लागतो', 'खर्चाची चिंता नको', 'हे विनामूल्य आहे तुम्हाला');
});

test('no day or time', () => {
  refused('en', 'We can talk today', 'It takes some days', 'It takes a week', 'Talk to you soon', 'See you on Monday', 'See you on Fri then', 'Is the morning good?', 'We can talk tomorrow', 'There is no deadline', 'The delivery is quick', "Today's work is ready", 'Kal baat karte hain');
  refused('hi', 'हम आज बात करते हैं', 'हम कल मिलते हैं', 'परसों बात करते हैं', 'कुछ दिनों में बनता है', 'एक हफ्ते में बनता है', 'एक महीने में बनता है', 'सोमवार को मिलते हैं', 'शाम को बात करते हैं', 'यह जल्दी बनता है', 'एक घंटे में बनता है');
  refused('mr', 'आपण आजच बोलूया', 'आपण उद्या बोलूया', 'काही दिवसांत होते हे', 'एका आठवड्यात होते', 'आपण सोमवारी बोलूया', 'सकाळी फोन केला होता', 'महिन्याभरात होते हे', 'हे लवकरच होते', 'एका तासात होते हे', 'एका वर्षात होते हे', 'परवाच बोललो आपण', 'संध्याकाळी बोलूया आपण');
});

test('no month, and "May" only when it is the month', () => {
  refused('en', 'We start in January', 'We start in may', 'We can start in May', 'We meet May flowers', 'It is ready by end of May', 'We are open till mid-May', 'We march on', 'See you in Sept then', 'December is good for us', 'Is October good for you?');
  refused('hi', 'जनवरी में मिलते हैं', 'फरवरी में मिलते हैं', 'मार्च में मिलते हैं', 'मई में मिलते हैं', 'अगस्त में मिलते हैं', 'दिसंबर तक बनता है', 'सितम्बर में मिलते हैं');
  refused('mr', 'जानेवारीत भेटूया आपण', 'मार्चमध्ये भेटूया आपण', 'मे महिन्यात भेटूया', 'मेमध्ये भेटूया आपण', 'जूनमध्ये भेटूया आपण', 'ऑगस्टमध्ये भेटूया आपण', 'डिसेंबरपर्यंत होते हे');
  assert.match(check('en', 'We can start in May'), /may/i);
});

test('no promise', () => {
  refused('en', 'I will send it', "I'll send it", 'We’ll send it', 'We shall send it', 'I promise you that', 'That is definitely possible', 'It will be ready', "It'll be done", 'We assure you of that', 'Our team will call you');
  refused('hi', 'जी, मैं भेजूंगा', 'मैं आपको भेजूंगा', 'मैं आपको भेजूँगी', 'मैं यह बताऊंगी आपको', 'जी, हम भेजेंगे', 'हम आपको भेजेंगे', 'हम आपको बताएँगे', 'यह हमारा वादा है', 'यह ज़रूर होता है', 'हमें यकीन है इसका', 'यह निश्चित है अब');
  refused('mr', 'हो, मी पाठवेन', 'मी तुम्हाला पाठवेन', 'मी माहिती देईन', 'मी तुम्हाला लिहीन', 'हो, आम्ही पाठवू', 'आम्ही तुम्हाला पाठवू', 'आम्ही माहिती देऊ', 'हे नक्कीच होते', 'याची खात्री आहे आम्हाला', 'आमचे आश्वासन आहे हे', 'आम्ही काम सुरू करू');
});

test('the refusal names the word and says what to do', () => {
  assert.equal(check('mr', 'ते काही रुपयांत होते'), 'Take out "रुपयांत". Name no price, day, month, time or promise. If they ask about one, set must_check.');
  assert.match(check('mr', 'आम्ही तुम्हाला माहिती पाठवू'), /^Take out "पाठवू"/);
});

test('the language, the letters and the English meaning', () => {
  const ok = 'लिहिल्याबद्दल धन्यवाद.';
  assert.match(wrongAnswer({ text: 'Thank you for writing', language: 'fr' }, ''), /mr, hi or en/);
  assert.match(wrongAnswer({}, ''), /mr, hi or en/);
  assert.match(check('mr', 'Lihilyabaddal khup dhanyavaad'), /letters/);
  assert.match(check('en', 'लिहिने के लिए धन्यवाद'), /letters/);
  assert.match(check('en', 'Thank you எங்கள் வேலை'), /letters/);
  assert.match(check('en', 'Thank you for writing', undefined, 'तुम्ही वेबसाइट बनवता का? OK'), /Hindi or Marathi/);
  assert.equal(check('en', 'Thank you for writing', undefined, 'Do you make websites? धन्यवाद'), null);
  for (const none of ['', '  ', null]) assert.match(check('mr', `${ok} नमस्कार`, none), /^English meaning: /);
  assert.match(check('mr', `${ok} नमस्कार`, 'लिहिल्याबद्दल धन्यवाद तुम्हाला'), /^English meaning: /);
  assert.match(check('mr', `${ok} नमस्कार`, 'Thank you, the price is small'), /^English meaning: Take out "price"/);
});

test('no contact, link, gap, sign-off, guilt or marketing, and a fitting length', () => {
  for (const [language, text] of [['mr', 'मला ९०००० १२३४५ वर फोन करा'], ['en', 'Write to asha@example.com please'], ['en', 'Look at www.sample.example please'], ['en', 'Look at sample.shop please'], ['en', 'Hello [name], thank you'],
    ['en', 'Thank you for writing.\nRegards,\nAsha'], ['hi', 'आपका संदेश मिला।\nसादर,\nआशा'], ['en', 'You have not replied to us'], ['en', 'The website is free for you'], ['en', 'Thank you for writing!'], ['en', 'We make robust websites here'], ['en', 'Thank you'], ['en', 'word '.repeat(91)]])
    assert.notEqual(check(language, text), null, text);
  assert.equal(check('en', 'word '.repeat(90)), null);
});

test('the fixed sentence in each language', () => {
  assert.deepEqual(Object.keys(CHECK).sort(), [...LANGUAGES].sort());
  assert.deepEqual(LANGUAGES, ['mr', 'hi', 'en']);
  for (const l of LANGUAGES) assert.ok(inScript(CHECK[l], l), l);
  assert.equal(withCheck('A', 'mr'), `A\n\n${CHECK.mr}`);
});

// Found in review
test('the Marathi "I will" in ीन, and words that only look like it', () => {
  refused('mr', 'मी हे करीन', 'मी माहिती पाठवीन', 'मी तुम्हाला सांगीन', 'मी तुम्हाला कळवीन', 'मी ते बघीन', 'मी त्यांच्याशी बोलीन', 'मी ते पाठवीनच');
  passes('mr', 'मी नवीन काम करतो.', 'मी मशीन बघितले आहे.', 'मी जमीन बघितली आहे.', 'मी वेबसाइट डिझाईन करतो.', 'मी ऑनलाईन बोलू शकतो.', 'मी ही लाईन वाचली आहे.');
});

test('numbers with an ending, joined, or as a part', () => {
  for (const w of 'बाराला अकरापर्यंत साडेतीन साडेनऊ साडेदहा साडेपाचला पावणेदोन पंधरापर्यंत पंचवीसपर्यंत तीसपर्यंत साठपर्यंत ऐंशीपर्यंत चोवीसच शंभरपर्यंत दोनशेपर्यंत टक्क्यांनी टक्केवारी दोनतीन पाचसहा दहाबारा सव्वा पाऊण दोघे दोघांना तिघांना डझनभर'.split(' ')) refused('mr', `आपण ${w} बोलूया का`);
  for (const w of 'तीनों चारों पांचों पाँचों दसों सवा पौने साढ़े दर्जन उन्नासी'.split(' ')) refused('hi', `यह ${w} पेज हैं`);
  passes('mr', 'ही वेबसाइट तुमच्यासाठी आहे.', 'तुम्हाला टक्कर देणारे कोणी नाही.');
  passes('hi', 'क्या यह बारात घर है?');
});

test('more words for a time, and a bill', () => {
  for (const w of ['रात को', 'रोज', 'रोज़', 'रोज़ाना', 'कुछ सेकंड में', 'शीघ्र', 'तारीख', 'सोम को', 'मंगल को', 'बुध को', 'गुरु को', 'शुक्र को', 'शनि को', 'रवि को']) refused('hi', `आपसे ${w} बात करते हैं`);
  for (const w of 'रात्री रोज सेकंदात दरवर्षी यावर्षी दरमहिना कालच पटकन तातडीने मुदत मुदतीत तारीख तारखेला मेअखेर जूनअखेर'.split(' ')) refused('mr', `हे ${w} होते आहे`);
  for (const w of ['in seconds', 'in a few secs', 'in some mins', 'at noon', 'in a fortnight', 'this quarter', 'instantly', 'with the bill', 'with an invoice']) refused('en', `It comes ${w}`);
  passes('en', 'The second page is about your clinic.');
  passes('hi', 'मंगल जी, आपका संदेश मिला।', 'जी, यह बिलकुल हो सकता है।', 'आपका रोजगार कैसा है?', 'क्या आपको काला रंग पसंद है?');
  passes('mr', 'हा कॉल कसा वाटला तुम्हाला?');
});

test('more promises', () => {
  refused('en', 'I am going to send it', 'We are going to send it', "I'm going to send it", 'We’re going to send it');
  refused('mr', 'मी माहिती पाठवणार आहे', 'आम्ही माहिती पाठवणार आहोत', 'आम्ही माहिती पाठवूच', 'मी माहिती पाठवेनच');
  refused('hi', 'आपको जानकारी भेज देंगे', 'वे आपकी मदद करेंगी', 'हम तैयार होंगे तब', 'हमलोग आपको भेजेंगे', 'हम आपको वेबसाइट भेजेंगे', 'आपसे फिर बात करेंगे', 'आपका काम कर देंगे', 'आप बताइए, हम भेजेंगे', 'आप को जानकारी भेजेंगे', 'हम आप सबको भेजेंगे', 'क्या आप आए? जानकारी भेज देंगे');
});

test('asking and wishing is no promise', () => {
  passes('hi', 'हम आपसे बात करना चाहेंगे।', 'हम वेबसाइट बनाते हैं, क्या आप बात करना चाहेंगे?', 'हम वेबसाइट बनाते हैं, क्या आप हमें तस्वीरें भेजेंगे?', 'मैडम, क्या आप बात करना चाहेंगी?', 'आशा है आप ठीक होंगे।');
  passes('mr', 'आम्ही हळू बोलतो आहोत.', 'आम्ही हळूहळू शिकलो आहोत.', 'आम्ही भाऊ मिळून काम करतो.', 'आम्ही हा हेतू समजतो.', 'आम्ही गुरू मानतो त्यांना.', 'आम्ही हिंदू सण साजरे करतो.', 'आम्ही लघू उद्योगांसाठी काम करतो.', 'आम्ही कसा फोन करू?', 'आम्ही भेटू का तुम्हाला?');
  refused('mr', 'आम्ही पाठवू, चालेल का?', 'आम्ही हळूहळू सगळे पाठवू');
  passes('en', 'Please feel free to ask');
  for (const t of ['Feel free to ask for the free website', 'It is free to ask', 'You can feel free of worry']) assert.match(check('en', t), /^Take out "free"/, t);
});

test('a very long text is refused at once, also without spaces', () => {
  for (const long of ['मी,'.repeat(6700), 'क,'.repeat(10000), 'क'.repeat(20000)]) {
    const start = performance.now();
    assert.match(check('mr', long), /1,000 letters/);
    assert.match(check('mr', 'तुमच्या उत्तराबद्दल धन्यवाद.', long), /^English meaning: .*1,000 letters/);
    for (const end of ['', ' नमस्कार तुम्हाला']) check('mr', long.slice(0, 980) + end); // the longest that is looked at
    assert.ok(performance.now() - start < 5000, `${long.slice(0, 3)} took ${performance.now() - start} ms`);
  }
});

test('a Hindi question without "आप" is no promise', () => {
  passes('hi', 'आपके पास तस्वीरें होंगी क्या?', 'अपनी दुकान के बारे में थोड़ा बताएंगे?', 'नमस्ते, आप कैसे हैं? क्या फोन पर बात करना पसंद करेंगे?', 'कृपया बताएंगे कि आपको क्या चाहिए?', 'आपको कौन से रंग अच्छे लगेंगे?', 'क्या हम फोन पर बात करेंगे?', 'हम वेबसाइट बनाने वाले लोग हैं।');
  refused('hi', 'जानकारी भेज देंगे।', 'जी, हम भेजेंगे।', 'भेज देंगे, ठीक है?', 'हम भेजेंगे। ठीक है?', 'हम जानकारी भेजने वाले हैं', 'मैं जानकारी भेजने वाली हूँ');
});

test('names, "feel free to", and about twenty', () => {
  passes('mr', 'नमस्कार, मी नितीन बोलतो आहे.', 'नमस्कार, मी जतीन बोलतो आहे.');
  passes('en', 'Feel free to tell me more', 'Feel free to contact us', 'Feel free to share your photos', 'Feel free to send your photos');
  refused('mr', 'यात वीसेक पाने आहेत', 'यात पन्नासेक पाने आहेत');
});
