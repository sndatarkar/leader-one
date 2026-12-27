// prospects/pitch.mjs — which pitch suits this person, from what their website shows. Pure.
// Calendly Free has one appointment type. Two or more different ones mean they probably pay for it already.
import { paysByHand } from './findings.mjs';

// Read on calendly.com/pricing and meeticulous.com/pricing on 27 December 2026. Check both before changing a number.
export const FACTS = `Calendly Free: one appointment type, no payments.
Calendly Standard: unlimited appointment types, payments through Stripe or PayPal, from $10 a month.
Meeticulous: as many kinds of appointments as they like, each with its own length and price. Paid ones are paid at booking by UPI, card or netbanking, and confirmed only after the payment goes through. Unpaid ones are just booked.
Meeticulous also adds the booking to Google Calendar, makes a Google Meet link, and reminds both sides 24 hours and 1 hour before.
Meeticulous Pro: ₹199 a month or ₹1,199 a year.
They can keep Calendly and try Meeticulous beside it.`;
export const PRICES = ['199', '1,199', '10'];

export const PITCHES = {
  one: { label: 'More than one appointment', angle: 'They seem to offer one kind of appointment. Someone like them usually does more than one thing: a first call, a full session, a follow-up. With Meeticulous they can offer each one separately, and take payment only where they want it. No prices.' },
  many: { label: 'Better price, with payment', angle: 'They already offer several kinds of appointments, so they probably pay for Calendly. Do not sell them "more appointments", and do not sell payment as something new, because paid Calendly plans take it through Stripe or PayPal. What is different: clients can pay by UPI when they book, and it costs less. One price is enough, and it should never be the first thing they read.' },
  hand: { label: 'Paid when they book', angle: 'Their website shows that clients pay by hand: UPI, bank transfer or a screenshot. Somebody has to check who has paid. With Meeticulous the payment comes with the booking. No prices.' },
  ask: { label: 'Ask how they work', angle: 'The website does not show how many kinds of appointments they offer, or how clients pay. Do not guess. Start from their work, and ask one real question about how people book them. No prices.' },
};

const events = (link) => { const m = String(link || '').match(/calendly\.com\/([^\s?#]+)/i); const parts = m ? m[1].toLowerCase().split('/').filter(Boolean) : []; return parts.length > 1 ? parts.join('/') : null; };
const WHY = { one: 'One Calendly appointment was found, so they are probably on the Free plan.', many: (n) => `${n} different Calendly appointments were found, so they probably pay for Calendly.`, hand: 'Payment by hand was found on the website.', ask: 'The website does not show enough to choose a pitch.' };

export function pitchOf(p, findings) {
  const seen = new Set([...findings.filter(f => f.kind === 'calendly').map(f => events(f.quote)), events(p.target_url)].filter(Boolean)), n = seen.size;
  const found = n > 1 ? 'many' : paysByHand(findings) ? 'hand' : n === 1 ? 'one' : 'ask', key = Object.hasOwn(PITCHES, p.pitch || '') ? p.pitch : found;
  return { key, label: PITCHES[key].label, why: key !== found ? 'Chosen by a reviewer.' : key === 'many' ? WHY.many(n > 2 ? 'Three or more' : 'Two') : WHY[key], chosen: key !== found, found };
}
