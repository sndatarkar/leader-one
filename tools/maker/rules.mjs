// Maker's rules: the looks, how long each word may be, and the standard words. Pure: no database, clock or network. The browser loads this file too.
export const LOOKS = [{ id: 'clinic', name: 'Clinic' }, { id: 'salon', name: 'Salon and beauty' }, { id: 'gym', name: 'Gym and classes' }, { id: 'food', name: 'Shop and food' }, { id: 'pro', name: 'Professional' }];
const KINDS = [
  ['clinic', /clinic|dent|physio|doctor|hospital|\bvets?\b|veterin|patholog|\beye|optic|homeopath|ayurved|therap|diagnos|medical/i],
  ['salon', /salon|beauty|spa\b|hair|barber|parlou?r|make-?up|nail|bridal|tattoo/i],
  ['gym', /gym|fitness|yoga|class|coach|tutor|tuition|school|academy|dance|music|martial|swim|sport|zumba|pilates/i],
  ['food', /bak(er|ing)|food|shop|store|caf[eé]|restaurant|sweet|cater|tiffin|kitchen|florist|nursery|boutique|jewel|grocer|market|dairy|tailor/i],
];
// From the kind of business. One nobody recognises looks like a professional's
export const lookFor = (kind) => KINDS.find(([, re]) => re.test(String(kind ?? '')))?.[0] ?? 'pro';

export const LANGUAGES = ['mr', 'hi', 'en'], LANGUAGE = { mr: 'Marathi', hi: 'Hindi', en: 'English' };
// What a person can change, and how many letters fit in every look
export const LIMITS = { heading: 70, line: 140, service: 40, hours: 60, area: 80, phone: 30 }, SERVICES = 6, SUBJECT = 150, BODY = 3000;
export const FIELDS = { heading: 'Heading', line: 'One line about them', services: 'Services', hours: 'Opening hours', area: 'Area', phone: 'Phone' };

// Says nothing about the business that we would have to know
export const HEADING = {
  clinic: { en: 'We are here when you need us', hi: 'जब ज़रूरत हो, हम यहाँ हैं', mr: 'गरज असेल तेव्हा आम्ही इथे आहोत' },
  salon: { en: 'Some time for yourself', hi: 'थोड़ा समय अपने लिए', mr: 'थोडा वेळ स्वतःसाठी' },
  gym: { en: 'Come and start with us', hi: 'आइए, हमारे साथ शुरू कीजिए', mr: 'या, आमच्यासोबत सुरुवात करा' },
  food: { en: 'Come in and have a look', hi: 'आइए, एक बार देखिए', mr: 'या, एकदा बघून जा' },
  pro: { en: 'Tell us what you need', hi: 'बताइए, आपको क्या चाहिए', mr: 'तुम्हाला काय हवं आहे ते सांगा' },
};
export const kindLine = (lang, kind, area) => (kind && area ? (lang === 'en' ? `${kind} in ${area}` : `${kind}, ${area}`) : kind || null);
const MONTHS = { en: 'January February March April May June July August September October November December', hi: 'जनवरी फ़रवरी मार्च अप्रैल मई जून जुलाई अगस्त सितंबर अक्टूबर नवंबर दिसंबर', mr: 'जानेवारी फेब्रुवारी मार्च एप्रिल मे जून जुलै ऑगस्ट सप्टेंबर ऑक्टोबर नोव्हेंबर डिसेंबर' };
// at: when Google was looked at. A rating without a day is left out
export function ratingLine(lang, value, at) {
  if (!(value > 0) || !at) return null; const d = new Date(at + 5.5 * 3_600_000), when = `${MONTHS[lang].split(' ')[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return { en: `Rated ${value} on Google, ${when}`, hi: `Google पर ${value} रेटिंग, ${when}`, mr: `Google वर ${value} रेटिंग, ${when}` }[lang];
}

// ---------- the email ----------
export const DAYS = 3;
export const EMAIL = {
  en: { subject: 'A sample website for {name}', body: 'Hello,\n\nWe made a sample of how a website for {name} could look. The two pictures show it on a laptop and on a phone.\n\nIt is only a sample, and nothing is online. Shall we talk about what you would change?' },
  hi: { subject: '{name} के लिए वेबसाइट का सैंपल', body: 'नमस्ते,\n\n{name} की वेबसाइट कैसी दिख सकती है, इसका एक सैंपल हमने बनाया है। दो तस्वीरों में वह लैपटॉप और फ़ोन पर दिखती है।\n\nयह सिर्फ़ सैंपल है, इंटरनेट पर कुछ नहीं डाला है। आप इसमें क्या बदलना चाहेंगे, इस पर बात करें?' },
  mr: { subject: '{name} साठी वेबसाइटचा नमुना', body: 'नमस्कार,\n\n{name} ची वेबसाइट कशी दिसू शकते, याचा एक नमुना आम्ही तयार केला आहे. दोन चित्रांमध्ये ती लॅपटॉपवर आणि फोनवर दिसते.\n\nहा फक्त नमुना आहे, इंटरनेटवर काहीही टाकलेले नाही. यात काय बदलायला हवं, यावर बोलूया का?' },
};
// The email three days later, already written for Mailer
export const ASK = {
  en: { subject: 'Did you see the sample?', body: 'Hello,\n\nSome days ago we sent you a sample of how a website for {name} could look. Did you get to see it?\n\nTell us what you would change.' },
  hi: { subject: 'क्या आपने सैंपल देखा?', body: 'नमस्ते,\n\nकुछ दिन पहले हमने {name} की वेबसाइट का एक सैंपल भेजा था। क्या आप उसे देख पाए?\n\nआप इसमें क्या बदलना चाहेंगे, बताइए।' },
  mr: { subject: 'तुम्ही नमुना पाहिला का?', body: 'नमस्कार,\n\nकाही दिवसांपूर्वी आम्ही {name} च्या वेबसाइटचा एक नमुना पाठवला होता. तुम्हाला तो पाहता आला का?\n\nयात काय बदलायला हवं ते सांगा.' },
};
export const fillIn = (text, name) => String(text ?? '').replaceAll('{name}', () => name);
