// Small text rules that every tool shares.
const ascii = (s) => s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966)), D = '[\\d०-९]'; // Marathi and Hindi digits too
export const tidy = (v, max = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// The form two contacts are compared in: the last 10 digits, or small letters
export const samePhone = (p) => ascii(String(p ?? '')).replace(/\D/g, '').slice(-10);
export const sameEmail = (e) => String(e ?? '').trim().toLowerCase();

// Takes out phone numbers and email addresses. Phone numbers have 10 digits or more, or follow a word such as "Call"
const AFTER_WORD = new RegExp(`(?<!\\w)(ph|phone|tel|telephone|call|mob|mobile|whatsapp|contact)\\b([^\\w\\n०-९]{0,6}(?:us|no|number|at|on)?[^\\w\\n०-९]{0,6})\\+?${D}[\\d०-९ \\t()/-]{5,}${D}`, 'gi'), LONG = new RegExp(`\\+?\\(?${D}[\\d०-९ \\t().-]{7,}${D}`, 'g');
export const hidePeople = (s, isPhone = (n) => n.replace(/\D/g, '').length >= 10) => String(s || '')
  .replace(/[\w.+-]{1,64}\s?(?:@|\[at\]|\(at\))\s?[\w-]+(?:\.[\w-]+)+/gi, '[email]')
  .replace(AFTER_WORD, '$1$2[phone]')
  .replace(LONG, (n) => (isPhone(ascii(n)) ? '[phone]' : n));
