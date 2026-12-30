// Quoter's plain rules: the money of a quote before GST, its days, and the standard words. The screen and the server both use these.
// GST is never worked out here. Papertrail adds it, and the total with GST comes from there.
const IST = 19_800_000, DAY = 86_400_000;
export const LIMITS = { items: 12, qty: 99, name: 120, address: 400, terms: 600, subject: 200, body: 4000, number: 40, reason: 200, words: 90, price: 1_000_000_000 }; // price in paise: one crore
export const START = { days: 14, asks: [3, 7], before: 2 }; // valid for, ask on these days after it left, and this many days before it runs out. The owner can change them
export const LANGUAGES = ['en', 'hi', 'mr'];
// The first two digits of a GST number
export const STATES = { '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', 10: 'Bihar', 11: 'Sikkim', 12: 'Arunachal Pradesh', 13: 'Nagaland', 14: 'Manipur', 15: 'Mizoram', 16: 'Tripura', 17: 'Meghalaya', 18: 'Assam', 19: 'West Bengal', 20: 'Jharkhand', 21: 'Odisha', 22: 'Chhattisgarh', 23: 'Madhya Pradesh', 24: 'Gujarat', 26: 'Dadra and Nagar Haveli and Daman and Diu', 27: 'Maharashtra', 29: 'Karnataka', 30: 'Goa', 31: 'Lakshadweep', 32: 'Kerala', 33: 'Tamil Nadu', 34: 'Puducherry', 35: 'Andaman and Nicobar Islands', 36: 'Telangana', 37: 'Andhra Pradesh', 38: 'Ladakh' };
export const stateNamed = (text) => { const t = String(text ?? '').trim().toLowerCase().replace(/&/g, 'and'); return Object.values(STATES).find(s => s.toLowerCase() === t) ?? null; };
// What is wrong with a GST number, or null
export function gstWrong(gstin, state) {
  if (!gstin) return null; if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(gstin)) return 'A GST number has 15 letters and digits. Check it.';
  const from = STATES[gstin.slice(0, 2)]; return !from ? 'A GST number starts with the number of a state. Check it.' : state && from !== state ? `This GST number is from ${from}, not from ${state}.` : null;
}

// ---------- money, in whole paise ----------
export const money = (paise) => `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
// Each line with its discount, and the sums. lines: { qty, pricePaise }
export function amounts(lines, discount) {
  const all = lines.map(l => { const full = l.qty * l.pricePaise, off = Math.round(full * discount / 100); return { ...l, fullPaise: full, discountPaise: off, netPaise: full - off }; }), sum = (k) => all.reduce((n, l) => n + l[k], 0);
  return { lines: all, fullPaise: sum('fullPaise'), discountPaise: sum('discountPaise'), netPaise: sum('netPaise') };
}
// The total from Papertrail has GST in it, so it can't be lower than ours, or much higher. Null when it can be right
export const totalWrong = (total, net) => (!Number.isSafeInteger(total) || total <= 0 ? 'Type the total with GST, as it is on the quote.' : total < net - 100 ? `This is less than ${money(net)}, the price before GST. Check it.` : total > net * 1.4 + 100 ? `This is much more than ${money(net)} with GST. Check it.` : null);

// ---------- days ----------
export const dayStart = (t) => Math.floor((t + IST) / DAY) * DAY - IST; // midnight in India
export const longDay = (t) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(t);
const inWords = (t, lang) => new Intl.DateTimeFormat({ en: 'en-GB', hi: 'hi-IN-u-nu-latn', mr: 'mr-IN-u-nu-latn' }[lang], { day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }).format(t);
export const ranOut = (validUntil, now) => now >= validUntil + DAY; // valid until: midnight at the start of its last day
// The next day to ask about a quote: one of the asking days, two days before it runs out, or the day after its last. Null: all of them are over
export function nextAsk({ sentAt, validUntil, now }, { asks, before }) {
  const today = dayStart(now), sent = dayStart(sentAt), days = [...asks.map(n => sent + n * DAY), validUntil - before * DAY].filter(d => d > sent && d <= validUntil);
  return [...days, validUntil + DAY].sort((a, b) => a - b).find(d => d > today) ?? null;
}

// ---------- the standard words. {name}, {day}, {brand} are filled in ----------
export const QUOTE = {
  en: { subject: 'Your quote, {name}', body: 'Hello,\n\nHere is the quote we talked about, as a PDF. It is valid until {day}.\n\nIf something is not clear, or you want to change something, just reply to this email.\n\nIs this what you had in mind?' },
  hi: { subject: '{name} के लिए कोटेशन', body: 'नमस्ते,\n\nहमारी बात के अनुसार कोटेशन PDF में साथ भेजा है। यह {day} तक मान्य है।\n\nकुछ स्पष्ट न हो या बदलना हो, तो इसी ईमेल का जवाब दें।\n\nक्या यह आपकी ज़रूरत के अनुसार है?' },
  mr: { subject: '{name} साठी कोटेशन', body: 'नमस्कार,\n\nआपल्या बोलण्याप्रमाणे कोटेशन PDF मध्ये सोबत पाठवले आहे. ते {day} पर्यंत वैध आहे.\n\nकाही स्पष्ट नसेल किंवा बदलायचे असेल, तर याच ईमेलला उत्तर द्या.\n\nहे आपल्या गरजेप्रमाणे आहे का?' },
};
export const ASK = {
  en: { subject: 'Your quote, {name}', body: 'Hello,\n\nDid you have time to look at the quote? It is valid until {day}.\n\nIf you want fewer things in it, or something else, tell me and I will write a new one.\n\nShall we start?' },
  hi: { subject: '{name} के लिए कोटेशन', body: 'नमस्ते,\n\nक्या आपने कोटेशन देखा? यह {day} तक मान्य है।\n\nउसमें कुछ कम या अलग चाहिए, तो बताइए। मैं नया कोटेशन भेजूँगा।\n\nक्या हम शुरू करें?' },
  mr: { subject: '{name} साठी कोटेशन', body: 'नमस्कार,\n\nआपण कोटेशन पाहिले का? ते {day} पर्यंत वैध आहे.\n\nत्यात काही कमी किंवा वेगळे हवे असेल, तर सांगा. नवीन कोटेशन पाठवू.\n\nआपण सुरू करूया का?' },
};
export const fillIn = (text, { name, validUntil, lang }) => text.replaceAll('{day}', inWords(validUntil, lang)).replaceAll('{name}', () => name);
// The day in an email that a person wrote, when the quote is valid until another day now
export function otherDay(text, from, to, lang = 'en') {
  const days = new Map(); for (const l of [lang, ...LANGUAGES]) if (!days.has(inWords(from, l))) days.set(inWords(from, l), inWords(to, l)); // June is the same word in Hindi and Marathi
  return text.replace(new RegExp(`(?<!\\p{Nd})(?:${[...days.keys()].join('|')})`, 'gu'), (day) => days.get(day)); // 4 January is not in 14 January
}
// The quote as text, to make it in Papertrail by hand
export function asText({ customer, state, gstin, address, lines, discount, validUntil, terms }) {
  const a = amounts(lines, discount);
  return [`Quote for ${customer}`, !!address && `Address: ${address}`, `State: ${state}`, `GST number: ${gstin || 'none'}`, '',
    ...a.lines.map((l, i) => `${i + 1}. ${l.name}: ${l.qty} x ${money(l.pricePaise)} = ${money(l.fullPaise)}${l.sac ? `, SAC ${l.sac}` : ''}${l.taxRate == null ? '' : `, GST ${l.taxRate}%`}`), '',
    ...(a.discountPaise ? [`Discount ${discount}%: ${money(a.discountPaise)}`] : []), `Before GST: ${money(a.netPaise)}`, `Valid until: ${longDay(validUntil)}`, ...(terms ? ['', terms] : [])].filter(x => typeof x === 'string').join('\n');
}
// A price, a discount or a promise in a follow-up. Only the owner decides about those
export const PRICE = /₹|\brs\.?\s?\d|\binr\b|\brupees?\b|रुप[यए]|%|\bdiscounts?\b|\boffer\b|सवलत|छूट|डिस्काउंट/i;
