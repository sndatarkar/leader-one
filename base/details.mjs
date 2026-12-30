// Takes the details of people and accounts out of what a website says, before anything of it is quoted, saved or shown.
import { hidePeople } from './text.mjs';

// Emails, phones, UPI addresses, account numbers, PAN and GSTIN. Taken out before anything is quoted or saved.
// The same characters however they were typed: odd spaces, dashes and full-width letters become plain, invisible ones go
const plain = (s) => String(s ?? '').normalize('NFKC').replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g, '').replace(/[\u2010-\u2015\u2212]/g, '-');
const BETWEEN = '[\\s().\\/•·|_-]{0,3}';
const LOOSE_PHONE = new RegExp(`(?<![\\d,.])(?<!(?:₹|\\brs\\.?|\\binr)\\s{0,2})(?:(?:(?:\\+|00)?91${BETWEEN}|0)?[6-9](?:${BETWEEN}\\d){9}|(?:\\+|0)\\d(?:${BETWEEN}\\d){8,13})(?!\\d)`, 'gi');
export const hideDetails = (s) => hidePeople(plain(s)
  .replace(/\b(\d{2})[A-Z]{5}\d{4}[A-Z][0-9A-Z]Z[0-9A-Z]\b/gi, '[GSTIN]').replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, '[PAN]')
  .replace(/[\w.+-]{1,64}[ \t]?(?:[[(][ \t]?at[ \t]?[\])]|[ \t]at[ \t])[ \t]?[\w-]{1,64}[ \t]?(?:[[(][ \t]?dot[ \t]?[\])]|[ \t]dot[ \t])[ \t]?\w{1,24}/gi, '[email]')
  .replace(/[\w.+-]{1,64}\s{0,3}@\s{0,3}[\w-]{1,64}(?:\s{0,3}\.\s{0,3}[\w-]{1,64}){1,4}/g, '[email]').replace(/[\w.+-]{1,64}\s{1,3}at\s{1,3}[\w-]{1,64}\.(?:com|in|org|net|co|example)\b/gi, '[email]')
  .replace(/[\w.-]{2,64}@[a-z][\w-]{1,40}(?![\w-]*\.\w)/gi, '[payment address]')
  .replace(LOOSE_PHONE, '[phone]').replace(/[०-९][०-९ -]{7,}[०-९]/g, '[phone]')).replace(/\d{9,18}/g, '[number]');

// Addresses of pages can hold details too, for example in a link that fills in a form
export function hasDetails(link) { let s = String(link ?? ''); try { s = decodeURIComponent(s.replace(/\+/g, ' ')); } catch { /* not encoded properly, so read as it is */ } return hideDetails(s) !== plain(s); }
export function cleanPage(href) { if (!hasDetails(href)) return href; const u = new URL(href), page = u.origin + u.pathname; return hasDetails(page) ? u.origin + '/' : page; }
