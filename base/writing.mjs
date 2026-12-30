// What code checks in an email that Claude wrote. Mailer and Prospector share it. The rules for a phone call are in words.mjs.
export const flat = (s) => String(s || '').toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, ' ').trim();

// Words that make an email sound like an agency or a machine
const NOISE = [[/!/, 'an exclamation mark'], [/\u2014| \u2013 /, 'a long dash'],
  [/\b(leverag\w*|synerg\w*|seamless\w*|robust|empower\w*|unlock\w*|elevat\w*|holistic|ecosystem|cutting[- ]edge|game[- ]?chang\w*|revolutioni[sz]\w*|supercharge\w*|skyrocket\w*|boost\w*|digital presence|online presence|digital footprint|next level|tailored|bespoke|state[- ]of[- ]the[- ]art|passionate|in today's|streamlin\w*|leading)\b/i, ''],
  [/hope (this|you)[^.\n]{0,20}(finds|find|are doing|well)|\b(quick (question|call|chat)|just (checking in|following up)|following up on|reaching out|touch base|circle back|i stumbled|came across your profile)\b/i, '']];
export const noise = (t) => { for (const [re, name] of NOISE) { const m = t.match(re); if (m) return `Take out ${name || `"${m[0]}"`}. It sounds like marketing.`; } };
export const HARSH = /\b(broken|slow|outdated|old-fashioned|insecure|ugly|terrible|poor|bad|unprofessional|mistakes?)\b/i;
// A quote that only names a video or photo proves nothing about what is in it
export const UNSEEN = /\b(videos?|photos?|photographs?|gallery|galleries|images?|pictures?|virtual tour|360[ -]degrees?)\b/i, UNSEEN_SAYS = (q) => `"${q}" is about a video or photo you have not seen. Base it on words you have read.`;
export const QUOTED = /["\u201c][^"\u201d]*["\u201d]/g;
export const GUESS = /\b(probably|perhaps|maybe|may|might|usually|often|guess(ing)?|suspect|seems?|likely|tends?|i think|i imagine)\b/i;
export const GUILT = /\b((have not|haven't|did not|didn't|not) (heard|hear|replied|reply|answered|answer|respond\w*)|no (reply|response)|still waiting|ignor\w+|last chance|bump\w*|in case you missed|remind\w*)\b/i;
export const SIGN_OFF = /\n\s*(best|regards|kind regards|warm regards|thanks|thank you|sincerely|cheers|dhanyavaad)\b[^\n]{0,30}(\n[^\n]{0,60}){0,3}$/i;

// The shape of what an action takes
export const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
