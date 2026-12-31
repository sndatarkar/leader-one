// How many calls a day, and what stops them: a person's phone company looks at the number they call from, so each has their own count.
// Every press of Call is written down. A result without a press today counts too: that call was dialled by hand.
import { settings } from './db.mjs';
import { DAY, LIMITS, startOfDay, startsAgain, UNANSWERED } from './rules.mjs';

const count = (b, sql, ...a) => b.db.prepare(`SELECT COUNT(*) n ${sql}`).get(...a).n;
export function used(b, user) {
  const from = startOfDay(b.now());
  return count(b, 'FROM dials WHERE user_id=? AND at>=?', user.id, from)
    + count(b, 'FROM calls c WHERE c.undone_at IS NULL AND c.user_id=? AND c.at>=? AND NOT EXISTS (SELECT 1 FROM dials d WHERE d.action_id=c.action_id AND d.user_id=c.user_id AND d.at>=?)', user.id, from, from);
}
// "Never contact" on the phone, lately and since the owner last carried on. They may have complained too
const nos = (b) => count(b, `FROM calls WHERE undone_at IS NULL AND result='never' AND at>? AND at>?`, b.now() - LIMITS.noDays * DAY, settings(b).carriedOnAt);
export const held = (b) => nos(b) >= LIMITS.nos;
export function carryOn(b, user) { b.setSetting('caller', { ...b.getSetting('caller', {}), carriedOnAt: b.now() }); b.log({ userId: user.id, action: 'caller carried on' }); return { ok: true, said: 'Ordinary calls go on' }; }

// Why this person may not make one more call now, or ''. A promised call goes on after the ordinary ones are done
export function stopFor(b, user, promised) {
  const n = used(b, user), { target, most } = settings(b), now = b.now();
  if (n >= most) return `Today's ${most} calls are done. This keeps your number safe. ${startsAgain(startOfDay(now) + DAY - 1, settings(b))}`; // never "today"
  if (promised) return '';
  if (held(b)) return `${nos(b)} people said never contact in ${LIMITS.noDays} days. Look at what went wrong, then carry on.`;
  return n >= target ? `Today's ${target} ordinary calls are done. The rest is kept for promised calls.` : '';
}
export function quiet(b, user) {
  const last = b.db.prepare('SELECT result FROM calls WHERE undone_at IS NULL AND user_id=? ORDER BY at DESC, id DESC LIMIT ?').all(user.id, LIMITS.last), n = last.filter(x => UNANSWERED.includes(x.result)).length;
  return last.length === LIMITS.last && n * 2 >= LIMITS.last ? `${n} of your last ${LIMITS.last} calls weren't answered. Try another time of day.` : '';
}
// The customer has this time from us. One we chose ourselves with Move to later is an ordinary call
export const isPromised = (step) => step.when === 'at' && !step.fill.moved;
// Writes the press down, or says why not. A double click is one press
export function press(b, step, user) {
  const now = b.now(); if (count(b, 'FROM dials WHERE action_id=? AND at>?', step.id, now - 2000)) return { ok: true, again: true };
  const stop = stopFor(b, user, isPromised(step)); if (stop) return { error: stop };
  b.db.prepare('INSERT INTO dials (action_id,customer_id,user_id,at) VALUES (?,?,?,?)').run(step.id, step.customerId, user.id, now); return { ok: true };
}
