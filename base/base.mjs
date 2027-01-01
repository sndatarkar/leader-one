// What every tool gets when it starts. It begins with today's O, so older code keeps working. What each call does is in
// ARCHITECTURE.md, "What the base gives a tool". Today and health come from makeTools.
import { agentsPart } from './agents/part.mjs';
import * as brands from './brands.mjs';
import { makeBrowser } from './browser.mjs';
import * as busy from './busy.mjs';
import * as customers from './customers.mjs';
import * as dnc from './dnc.mjs';
import { makeEmail } from './email/email.mjs';
import { ownerEmail } from './email/out.mjs';
import * as history from './history.mjs';
import * as look from './look.mjs';
import * as next from './next.mjs';
import * as numbers from './numbers.mjs';
import { isUsableEmail } from './policy.mjs';
import { fill } from './old-work.mjs';
import { hidePeople, sameEmail } from './text.mjs';
import { together } from './together.mjs';
import * as undo from './undo.mjs';
import { makeX } from './x.mjs';

// outside: what only the app itself can give: the keys in .env (asked each time), the mailbox, the address X sends the browser back to, and stand-ins for tests
export function makeBase(O, now = Date.now, outside = {}) {
  const b = { ...O, now }, calls = (from, ...names) => Object.fromEntries(names.map(n => [n, (...a) => from[n](b, ...a)]));
  Object.assign(b, {
    outside: { secrets: () => ({}), callback: '', ...outside },
    together: (work) => together(b, work),
    customers: { ...calls(customers, 'get', 'many', 'add', 'change', 'setStatus', 'wrongContact', 'stopEmails', 'find', 'same', 'join', 'apart', 'separate', 'clients'), fill: () => fill(b) },
    dnc: calls(dnc, 'has', 'block', 'allow', 'check'),
    history: calls(history, 'add', 'of', 'latest', 'count', 'since', 'replies'),
    next: calls(next, 'add', 'done', 'move', 'get', 'open'),
    brands: calls(brands, 'get', 'all', 'change', 'own', 'setPosts', 'logo', 'prices', 'setPrice', 'setLabelFrom'),
    numbers: calls(numbers, 'save', 'of'),
    look: calls(look, 'google', 'website'),
    undo: calls(undo, 'around', 'back'),
    busy: Object.assign((kind, fn) => busy.busy(b, kind, fn), { running: () => busy.running(b) }),
    owner: {
      person: () => O.db.prepare(`SELECT id, name, role, active, prospects FROM users WHERE role='owner' AND active=1 ORDER BY id LIMIT 1`).get() ?? null,
      email: () => ownerEmail(b),
      setEmail(email, user) {
        if (user?.role !== 'owner') return { error: 'Only the owner can change this.' };
        if (!isUsableEmail(sameEmail(email))) return { error: "This email address can't be used." };
        b.setSetting('owner.email', sameEmail(email)); return { ok: true, said: 'Saved' };
      },
    },
    hidePeople,
    today: () => [], evening: () => [], health: async () => [], // makeTools puts the real ones here, because only it knows the tools
  });
  return Object.assign(b, { agents: agentsPart(b), email: makeEmail(b), x: makeX(b), browser: b.outside.browser ?? makeBrowser(b) });
}
