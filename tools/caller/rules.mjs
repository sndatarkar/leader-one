// Caller's rules: the results and what each one does, calling days and hours, and what Claude may write. Pure: no database,
// clock or network. The browser loads this file too.
const DAY = 86_400_000, INDIA = 5.5 * 3_600_000, india = (ts) => new Date(ts + INDIA), startOfDay = (ts) => Math.floor((ts + INDIA) / DAY) * DAY - INDIA; // India has no summer time

// In the order of the buttons. days: when they come back on the list. stop: Mailer writes nothing more by itself. status: only ever forward
export const RESULTS = [
  { id: 'interested', name: 'Interested', key: '1', stop: true, status: 'interested' },
  { id: 'details', name: 'Send details', key: '2', stop: true, status: 'contacted', days: 3 },
  { id: 'back', name: 'Call back', key: '3', stop: true, status: 'contacted' },
  { id: 'later', name: 'Not now', key: '4', stop: true, status: 'contacted', days: 30 },
  { id: 'no', name: 'Not interested', key: '5', stop: true, status: 'lost' },
  { id: 'no_answer', name: 'No answer', key: '6' },
  { id: 'wrong', name: 'Wrong number', key: '7' },
  { id: 'never', name: 'Never contact', stop: true, status: 'lost' },
];
export const UNANSWERED = ['no_answer', 'wrong'], TRIES = 3;

// ---------- days and hours ----------
export const HOURS = { days: [1, 2, 3, 4, 5, 6], start: 10, end: 19 }; // Monday to Saturday
const calling = (ts, { days }) => days.includes(india(ts).getUTCDay());
// The start of that day, or of the first calling day after it
export function callingDay(ts, hours = HOURS) { let d = startOfDay(ts); for (let i = 0; i < 7 && !calling(d, hours); i++) d += DAY; return d; }
export const openNow = (ts, hours = HOURS) => calling(ts, hours) && india(ts).getUTCHours() >= hours.start && india(ts).getUTCHours() < hours.end;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const clock = (h, m = 0) => `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
export const shortTime = (ts) => { const d = india(ts); return clock(d.getUTCHours(), d.getUTCMinutes()).slice(0, -3); }; // 3:00
export function startsAgain(ts, hours = HOURS) {
  const today = startOfDay(ts), d = callingDay(india(ts).getUTCHours() < hours.start ? ts : ts + DAY, hours);
  return `Calls start again ${d === today ? '' : d === today + DAY ? 'tomorrow ' : `on ${DAYS[india(d).getUTCDay()]} `}at ${clock(hours.start)}`;
}
export function sayWhen(ts, when, now) {
  const d = india(ts), days = Math.round((startOfDay(ts) - startOfDay(now)) / DAY), day = days === 0 ? 'today' : days === 1 ? 'tomorrow' : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  return when === 'day' ? day : `${day}, ${clock(d.getUTCHours(), d.getUTCMinutes())}`;
}
// Sunday belongs to the week before it
export const weekStart = (ts) => { const d = startOfDay(ts); return d - ((india(d).getUTCDay() + 6) % 7) * DAY; };
export { startOfDay, DAY };

// ---------- words ----------
export const LANGUAGES = ['mr', 'hi', 'en'], LANGUAGE = { mr: 'Marathi', hi: 'Hindi', en: 'English' };
export const fillIn = (text, { name, brand }) => String(text ?? '').replace(/\{(name|brand)\}/g, (_, k) => (k === 'name' ? name : brand) ?? '');
// The owner may write their own in Settings
export const STANDARD = {
  say: {
    mr: 'नमस्कार, {brand} कडून बोलत आहे.\n{name} बद्दल थोडं बोलायचं होतं. आत्ता बोलायला वेळ आहे का?',
    hi: 'नमस्ते, हम {brand} से बोल रहे हैं।\n{name} के बारे में थोड़ी बात करनी थी। क्या अभी बात कर सकते हैं?',
    en: 'Hello, this is {brand}.\nWe wanted to talk about {name}. Is this a good time?',
  },
  message: {
    mr: 'नमस्कार, {brand} कडून संदेश. {name} बद्दल आमच्याशी बोलल्याबद्दल धन्यवाद. तुम्हाला काय माहिती हवी आहे ते इथे लिहा, आम्ही पाठवतो.',
    hi: 'नमस्ते, {brand} की ओर से संदेश। {name} के बारे में हमसे बात करने के लिए धन्यवाद। आपको क्या जानकारी चाहिए, यहाँ लिखिए, हम भेज देंगे।',
    en: 'Hello, this is {brand}. Thank you for talking to us about {name}. Write here what you would like to know, and we will send it.',
  },
};

// ---------- calling ----------
// most: under the 50 calls a day from which TRAI wanted to look at a number in 2024. The real limit isn't published.
// window: how long a written question allows business calls (TRAI, 18 September 2026). nos: that many "Never contact" in noDays days hold back ordinary calls
export const LIMITS = { target: 30, most: 40, window: 7 * DAY, noDays: 10, nos: 2, last: 20 };
// The link that hands a number to Phone Link, or null when it isn't surely one phone number: then nothing wrong is dialled
export function telOf(value) {
  const s = String(value ?? '').replace(/[०-९]/g, d => d.charCodeAt(0) - 0x966).replace(/[\s().-]/g, '').replace(/^00/, '+');
  if (!/^\+?\d+$/.test(s)) return null;
  if (s[0] === '+') return (s.startsWith('+91') ? /^\+91\d{10}$/ : /^\+[1-9]\d{7,14}$/).test(s) ? `tel:${s}` : null;
  const own = /^(?:0|91)?(\d{10})$/.exec(s)?.[1];
  return own && own[0] !== '0' ? `tel:+91${own}` : null;
}
export const daysLeft = (wroteAt, now) => Math.max(0, Math.ceil((wroteAt + LIMITS.window - now) / DAY));
export const clockOf = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
// One press for a call back. Only what is still to come and inside the calling hours
export function quickTimes(now, hours = HOURS) {
  const day = startOfDay(now), at = (days, hour) => day + days * DAY + hour * 3_600_000, monday = ((8 - india(now).getUTCDay()) % 7) || 7;
  return [['In 1 hour', now + 3_600_000], ['Today 5 pm', at(0, 17)], ['Tomorrow 11 am', at(1, 11)], ['Monday 11 am', at(monday, 11)]].map(([label, dueAt]) => ({ label, dueAt }))
    .filter((x, i, all) => x.dueAt > now && openNow(x.dueAt, hours) && all.findIndex(y => y.dueAt === x.dueAt) === i);
}
export const NOTES = ['Owner not in', 'Call in the evening', 'Asked the price', 'Has someone already', 'Wants to see a sample', 'Speak to someone else'];
export const addNote = (note, words) => { const s = String(note ?? '').trim(); return s ? `${s}${/[.!?।]$/.test(s) ? '' : '.'} ${words}` : words; };
// What people often say, and an answer that promises nothing. The owner may write their own in Settings
export const ANSWERS = [
  { they: 'Send me the details', say: 'Sure, I will send them on WhatsApp now. When may I call to answer your questions?' },
  { they: 'I am busy right now', say: 'No problem. When is better, later today or tomorrow?' },
  { they: 'What does it cost?', say: 'It depends on what you need. May I ask two questions, then send you a written price?' },
  { they: 'We already have someone', say: 'Good to know. Is there anything you wish worked better today?' },
];
