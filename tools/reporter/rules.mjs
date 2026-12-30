// Reporter's rules: the days, the words of the page in three languages, and how long each word may be. Pure: no database, clock or network. The browser loads this file too.
const INDIA = 5.5 * 3_600_000, DAY = 86_400_000, india = (at) => new Date(at + INDIA);
export const LANGUAGES = ['mr', 'hi', 'en'], LANGUAGE = { mr: 'Marathi', hi: 'Hindi', en: 'English' }, HOUR = 10;
export const LIMITS = { did: 600, next: 400, name: 40, value: 30, from: 60 }, EXTRAS = 6, SUBJECT = 150, BODY = 3000;

// ---------- the days ----------
// The same day n months later. The 31st becomes the last day of a shorter month
export function monthly(since, n, hour = HOUR) { const d = india(since), y = d.getUTCFullYear(), m = d.getUTCMonth() + n; return Date.UTC(y, m, Math.min(d.getUTCDate(), new Date(Date.UTC(y, m + 1, 0)).getUTCDate()), hour) - INDIA; }
const monthsTo = (since, now) => { const a = india(since), b = india(now); return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth(); };
// The newest report that should be there by now, or null. After a month with the PC off that is one, not several
export function latestDue(since, now, hour) { let n = monthsTo(since, now); while (n > 0 && monthly(since, n, hour) > now) n--; return n > 0 ? monthly(since, n, hour) : null; }
export function nextDue(since, now, hour) { let n = Math.max(1, monthsTo(since, now)); while (monthly(since, n, hour) <= now) n++; return monthly(since, n, hour); }
export const monthKey = (at) => india(at).toISOString().slice(0, 7);
export const weekStart = (at) => { const midnight = Math.floor((at + INDIA) / DAY) * DAY; return midnight - ((new Date(midnight).getUTCDay() + 6) % 7) * DAY - INDIA; }; // Monday
const LOCALE = { en: 'en-GB', hi: 'hi-IN-u-nu-latn', mr: 'mr-IN-u-nu-latn' };
export const longDay = (at, lang = 'en') => new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(at);

// ---------- the numbers ----------
export const NUMBERS = ['rating', 'reviews', 'website'];
const SITE = /^Opens in ([\d.]+) seconds, (safe address|address not safe), (works|doesn't work well) on a phone$/, NO_SITE = 'none on Google';
// The website's address alone, as Google shows it, says nothing about how the website does
export const isNumber = (x) => x?.value != null && (x.what !== 'website' || SITE.test(x.value) || x.value === NO_SITE);
// What was known on the first day, if that was not older than 30 days. Otherwise the first look after it
export function firstOf(all, what, since) { const own = all.filter(x => x.what === what && isNumber(x)).sort((a, b) => a.at - b.at), x = own.findLast(y => y.at <= since && y.at >= since - 30 * DAY) ?? own.find(y => y.at > since); return x ? { value: x.value, at: x.at } : null; }
export function newestOf(all, what) { const x = all.filter(y => y.what === what && isNumber(y)).sort((a, b) => a.at - b.at).at(-1); return x ? { value: x.value, at: x.at } : null; }

// ---------- the words of the page ----------
export const WORDS = {
  en: { report: 'Report', to: (a, b) => `${a} to ${b}`, did: 'What we did', next: 'What comes next', numbers: 'Your numbers', first: 'Start', last: 'Last report', now: 'Now', rating: 'Google rating', reviews: 'Reviews on Google', website: 'Website', other: 'Other numbers', from: 'From', notChecked: (d) => `Not checked on ${d}`, known: (v, d) => `Last known: ${v}, on ${d}`, none: 'Not known', noSite: 'None on Google',
    site: (s, safe, phone) => `Opens in ${s} seconds. ${safe ? 'Safe address' : 'Address not safe'}. ${phone ? 'Works' : "Doesn't work well"} on a phone.` },
  hi: { report: 'रिपोर्ट', to: (a, b) => `${a} से ${b} तक`, did: 'हमने क्या किया', next: 'आगे क्या करेंगे', numbers: 'आपके आँकड़े', first: 'शुरुआत', last: 'पिछली रिपोर्ट', now: 'अभी', rating: 'Google रेटिंग', reviews: 'Google पर रिव्यू', website: 'वेबसाइट', other: 'दूसरे आँकड़े', from: 'कहाँ से', notChecked: (d) => `${d} को जाँचा नहीं गया`, known: (v, d) => `आखिरी जानकारी: ${v}, ${d}`, none: 'पता नहीं', noSite: 'Google पर नहीं है',
    site: (s, safe, phone) => `${s} सेकंड में खुलती है। पता ${safe ? 'सुरक्षित है' : 'सुरक्षित नहीं है'}। फ़ोन पर ${phone ? 'ठीक चलती है' : 'ठीक से नहीं चलती'}।` },
  mr: { report: 'अहवाल', to: (a, b) => `${a} ते ${b}`, did: 'आम्ही काय केलं', next: 'पुढे काय करणार', numbers: 'तुमचे आकडे', first: 'सुरुवात', last: 'मागील अहवाल', now: 'आत्ता', rating: 'Google रेटिंग', reviews: 'Google वरील रिव्ह्यू', website: 'वेबसाइट', other: 'इतर आकडे', from: 'कुठून', notChecked: (d) => `${d} रोजी तपासलं नाही`, known: (v, d) => `शेवटची माहिती: ${v}, ${d}`, none: 'माहीत नाही', noSite: 'Google वर नाही',
    site: (s, safe, phone) => `${s} सेकंदात उघडते. पत्ता ${safe ? 'सुरक्षित आहे' : 'सुरक्षित नाही'}. फोनवर ${phone ? 'नीट चालते' : 'नीट चालत नाही'}.` },
};
export function sayNumber(lang, what, value) { const w = WORDS[lang]; if (what !== 'website') return String(value); const m = String(value).match(SITE); return m ? w.site(m[1], m[2] === 'safe address', m[3] === 'works') : value === NO_SITE ? w.noSite : String(value); }
// One place in the table: { text, day } or, when it could not be checked, { text, known }
export function cell(lang, what, x) {
  const w = WORDS[lang], on = (at) => longDay(at, lang); if (!x) return { text: w.none };
  return x.value != null ? { text: sayNumber(lang, what, x.value), day: on(x.at) } : { text: w.notChecked(on(x.at)), missing: true, known: x.known ? w.known(sayNumber(lang, what, x.known.value), on(x.known.at)) : null };
}

// Words that say our work caused something. A person is asked whether they can show it
const CLAIMS = [/\bbecause of\b|\bthanks to\b|\bdue to\b|\bas a result of\b|\bguarantee(d|s)?\b/i, /की वजह से|के कारण|की बदौलत|गारंटी|गारन्टी/, /मुळे|हमखास|गॅरंटी|(?<!\p{L})हमी(?!\p{L})/u];
export const claims = (...texts) => [...new Set(texts.flatMap(t => CLAIMS.map(re => String(t ?? '').match(re)?.[0]).filter(Boolean)))];

export const EMAIL = {
  en: { subject: 'Your report: {name}', body: 'Hello,\n\nHere is the report for {name}. It shows what we did, and your numbers then and now.\n\nIs there something you want us to look at next?' },
  hi: { subject: 'आपकी रिपोर्ट: {name}', body: 'नमस्ते,\n\n{name} की रिपोर्ट इसके साथ है। इसमें हमने क्या किया, और आपके पहले और अभी के आँकड़े हैं।\n\nआगे हम किस चीज़ पर ध्यान दें, बताइए।' },
  mr: { subject: 'तुमचा अहवाल: {name}', body: 'नमस्कार,\n\n{name} चा अहवाल सोबत आहे. आम्ही काय केलं, आणि तुमचे आधीचे आणि आत्ताचे आकडे त्यात आहेत.\n\nपुढे आम्ही कशाकडे लक्ष द्यावं ते सांगा.' },
};
export const fillIn = (text, name) => String(text ?? '').replaceAll('{name}', () => name);

// ---------- our week ----------
export const WEEK = [['email_sent', 'Emails sent'], ['reply', 'Replies'], ['call', 'Calls'], ['interested', 'Interested'], ['sample_sent', 'Samples sent'], ['quote_sent', 'Quotes sent', true], ['quote_yes', 'Quotes they said yes to', true], ['client', 'New clients'], ['paid', 'Paid', true], ['post', 'Posts'], ['online_reply', 'Online replies'], ['signup', 'Signups'], ['report_sent', 'Reports sent']], ENOUGH = 50;
// Last week beside the usual week before it. Under 50 of something, a percentage would only be noise
export const judge = (last, four) => { if (four < ENOUGH) return 'Too early to judge'; const p = Math.round(last / (four / 4) * 100 - 100); return p ? `${Math.abs(p)}% ${p > 0 ? 'more' : 'fewer'} than usual` : 'As usual'; };
