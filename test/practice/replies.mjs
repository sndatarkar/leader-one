// Sixty invented replies, each with the meaning a person gave it. npm run try:replies lets the real Claude read them, to see how often it is right. Everyone here is invented.
const L = (lang, meaning, ...said) => said.map(text => ({ lang, meaning, said: text }));
export const REPLIES = [
  ...L('en', 'interested', 'Yes, this sounds useful. Tell me more about it.', 'We were thinking about a new website. Let us talk.'),
  ...L('en', 'question', 'Do you also make pages for two branches?', 'What exactly would you change on our page?', 'Is it possible to have it in Marathi too?'),
  ...L('en', 'worry', 'It looks nice but it will be too expensive for a small shop like ours.', 'We already have a person who looks after our website.'),
  ...L('en', 'later', 'We are busy with exams now. Contact me in March.', 'Not now please. Maybe after two months.'),
  ...L('en', 'other', 'I only work at the front desk. Please write to Mr Sample, he decides about this.', 'My brother looks after the website, not me. Talk to him.'),
  ...L('en', 'booked', 'I have booked a time on your page for Thursday. See you then.'),
  ...L('en', 'no', 'No thank you, we are not interested.', "We don't need a website. Thanks.", 'Thanks, but this is not for us.'),
  ...L('en', 'stop', 'Please remove me from your list.', 'Do not send me any more emails.'),
  ...L('en', 'careful', 'This is spam. I will report you to the cyber police.', 'Who gave you my email address? This is harassment.', 'My lawyer will contact you about this.'),

  ...L('hi', 'interested', 'हाँ, अच्छा लगा। इसके बारे में और बताइए।', 'haan ji, website banwani hai. baat karte hain.', 'Ji accha idea hai, aage baat karte hain'),
  ...L('hi', 'question', 'क्या आप फोटो भी खुद लेते हैं?', 'kya isme online booking bhi ho sakti hai?'),
  ...L('hi', 'worry', 'अच्छा है, पर बहुत महंगा होगा।', 'paise bahut lagenge na? chhoti dukaan hai hamari', 'पहले भी एक कंपनी ने पैसे लेकर काम नहीं किया था, इसलिए भरोसा नहीं होता।'),
  ...L('hi', 'later', 'अभी शादी का सीज़न चल रहा है, दो महीने बाद बात करते हैं।', 'abhi time nahi hai, agle mahine likhna'),
  ...L('hi', 'other', 'यह काम मेरे पापा देखते हैं, उनसे बात कीजिए।'),
  ...L('hi', 'booked', 'मैंने आपके पेज पर शुक्रवार का समय चुन लिया है।'),
  ...L('hi', 'no', 'नहीं चाहिए, धन्यवाद।', 'hame koi zaroorat nahi hai, shukriya', 'जी नहीं, हमें वेबसाइट में रुचि नहीं है।'),
  ...L('hi', 'stop', 'मुझे ईमेल मत भेजिए।', 'mail bhejna band karo', 'दोबारा ईमेल मत करना।'),
  ...L('hi', 'careful', 'आपको मेरा ईमेल किसने दिया? मैं शिकायत करूँगा।', 'fraud log ho tum, police me complaint karunga'),

  ...L('mr', 'interested', 'हो, आवडेल. अजून माहिती द्या.', 'chan vatla, apan bolu ya'),
  ...L('mr', 'question', 'तुम्ही गुगलवरची माहिती पण बदलता का?', 'website marathi madhe hou shakte ka?'),
  ...L('mr', 'worry', 'खर्च जास्त होईल असं वाटतं, आमचं दुकान लहान आहे.', 'amchyakade ek mulga website baghto already'),
  ...L('mr', 'later', 'आत्ता खूप काम आहे. मार्चमध्ये लिहा.', 'दिवाळी नंतर बोलू.', 'sadhya vel nahi, pudhchya mahinyat bola'),
  ...L('mr', 'other', 'हे माझी बहीण बघते, तिच्याशी बोला.', 'mi fakta reception var aahe, sir na vichara'),
  ...L('mr', 'booked', 'मी तुमच्या पेजवर सोमवारची वेळ घेतली आहे.', 'mi guruvar chi vel book keli aahe'),
  ...L('mr', 'no', 'नको, धन्यवाद.', 'aamhala garaj nahi, thanks'),
  ...L('mr', 'stop', 'पुन्हा मेल पाठवू नका.', 'mala mail pathvu naka', 'माझं नाव यादीतून काढा.'),
  ...L('mr', 'careful', 'माझा ईमेल कुठून मिळाला? मी पोलिसांत तक्रार करणार.', 'पुन्हा त्रास दिला तर वकिलाकडून नोटीस पाठवीन.'),
];
