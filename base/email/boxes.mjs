// The two mailboxes: Rajmudra's, from Mailer, and Meeticulous's, from Prospector. Each has its own switch, pause, sender and
// place in the inbox, under the names from before. The rest of base/email/ works on one of them: it gets the base as that
// mailbox sees it, so there is one set of rules, and neither can stop or start the other.
import { settings } from '../prospector-tables.mjs';

const NAMES = { sending: 'prospectSending', inbox: 'prospectInbox', nextSendAt: 'prospectNextSend', hours: 'prospectHours' };
export const BOXES = ['mailer', 'prospector'];

// O.box is empty for Mailer's
export function boxOf(O, name) {
  if (name !== 'prospector' || O.box) return O;
  const get = (key, fallback) => {
    if (key === 'identity') { const s = settings(O); return { senderName: s.senderName, legalName: s.business, address: s.address, signature: s.signature }; }
    if (key === 'sending') return { ...O.getSetting(NAMES.sending, {}), testAddress: settings(O).testAddress };
    return O.getSetting(NAMES[key] ?? key, fallback);
  };
  const set = (key, value) => { if (key === 'sending') { const { testAddress, ...rest } = value; value = rest; } O.setSetting(NAMES[key] ?? key, value); }; // the test address stays with the sender
  return { ...O, box: name, getSetting: get, setSetting: set };
}

// SQL: the emails in emails_out that leave from this mailbox. What the app tells its owner has no brand, and leaves from Mailer's
export const inBox = (name) => `COALESCE((SELECT json_extract(profile_json,'$.mailbox') FROM brands WHERE id=emails_out.brand_id),'')${name === 'prospector' ? '=' : '<>'}'prospector'`;
export const boxOfBrand = (O, id) => (O.db.prepare(`SELECT json_extract(profile_json,'$.mailbox') m FROM brands WHERE id=?`).get(id ?? 0)?.m === 'prospector' ? 'prospector' : 'mailer');
