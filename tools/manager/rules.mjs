// The Manager's plain rules and words. The screen and the server both use these: no database, no clock, no internet.
const IST = 19_800_000, DAY = 86_400_000, HOUR = 3_600_000;
export const dayStart = (t) => Math.floor((t + IST) / DAY) * DAY - IST;
export const dayKey = (t) => new Date(t + IST).toISOString().slice(0, 10); // 2027-01-04
// A day a person chose, as its midnight in India, or NaN
export const dayOf = (key) => { const t = /^\d{4}-\d\d-\d\d$/.test(key ?? '') ? Date.parse(`${key}T00:00:00+05:30`) : NaN; return Number.isFinite(t) && dayKey(t) === key ? t : NaN; };
export const many = (n, [one, more]) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : more}`;
const list = (words) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0] ?? '');

// ---------- the goal ----------
// The way to a client, from its beginning. tool: who does it. words: what one is called, and several
export const STEPS = {
  finds: { name: 'Businesses found', tool: 'leader' }, emails: { name: 'Businesses written to', tool: 'mailer' }, answers: { name: 'Businesses that answered', tool: 'mailer', words: ['answer', 'answers'] }, calls: { name: 'Calls made', tool: 'caller', words: ['call', 'calls'] },
  samples: { name: 'Samples sent', tool: 'maker', words: ['sample', 'samples'] }, quotes: { name: 'Quotes sent', tool: 'quoter', words: ['quote', 'quotes'] }, clients: { name: 'New clients', tool: 'manager', words: ['new client', 'new clients'] },
};
const ORDER = Object.keys(STEPS);
export const GOALS = ['clients', 'answers', 'calls'], MOST = { n: 100_000, days: 730 };
// The steps before the goal, nearest first. Each has a rate: how much of it becomes the next one
export const before = (what) => ORDER.slice(0, ORDER.indexOf(what)).reverse();
export const nextOf = (step) => ORDER[ORDER.indexOf(step) + 1];
// How a guess is asked for: of 100 quotes, how many become clients?
export const ASKS = { quotes: 'Of 100 quotes, how many become clients?', samples: 'Of 100 samples, how many lead to a quote?', calls: 'Of 100 calls, how many lead to a sample?', answers: 'Of 100 businesses that answered, how many get a call?', emails: 'Of 100 businesses we write to, how many answer?', finds: 'Of 100 businesses found, how many do we write to?' };

// What is wrong with a goal, in plain words, or null. now: any time today. since: the day counting began, or null
export function goalWrong({ what, n, from, by, guesses = {} } = {}, { now, since = null }) {
  const today = dayStart(now), box = (error, at) => ({ error, box: at });
  if (!GOALS.includes(what)) return box('Choose new clients, answers or calls.', 'what');
  if (!Number.isSafeInteger(n) || n < 1 || n > MOST.n) return box('Write a whole number, 1 or more.', 'n');
  if (!Number.isFinite(by) || dayStart(by) !== by) return box('Choose a day.', 'by');
  if (by <= today) return box('Choose a day after today.', 'by'); if (by - today > MOST.days * DAY) return box('Choose a day within two years.', 'by');
  if (!Number.isFinite(from) || dayStart(from) !== from) return box('Choose a day.', 'from');
  if (from > today) return box('Choose today or an earlier day.', 'from');
  if (from < today && (since === null || from < dayStart(since))) return box(since === null ? 'Nothing was counted before today. Choose today.' : `Counting began on ${longDay(since)}. Choose that day or a later one.`, 'from');
  if (!guesses || typeof guesses !== 'object' || Array.isArray(guesses)) return box('Write the guesses as numbers.', 'what');
  for (const [k, v] of Object.entries(guesses)) { if (!before(what).includes(k)) return box('There is a guess that this goal doesn\'t need.', 'what'); if (!(typeof v === 'number' && v > 0 && v <= 1)) return box('Write a number from 1 to 100.', `guess-${k}`); }
  return null;
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const longDay = (t) => { const d = new Date(t + IST); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const shortDay = (t) => longDay(t).replace(/ \d+$/, '');
export const goalWords = (g, have) => `${have === null ? '' : `${have.toLocaleString('en-IN')} of `}${many(g.n, STEPS[g.what].words)} by ${shortDay(g.by)}`;
// The day itself still counts
export const daysLeft = (g, now) => Math.max(0, Math.round((g.by - dayStart(now)) / DAY));
export const isOver = (g, now) => now >= g.by + DAY;
export const leftWords = (g, now) => (isOver(g, now) ? 'Its day is over' : daysLeft(g, now) ? `${many(daysLeft(g, now), ['day', 'days'])} left` : 'Today is the last day');

// ---------- looking at the numbers, three times a day ----------
const LOOKS = [9, 13, 17];
// The last of these times that has come, and the next one
export const lookDue = (now) => { const day = dayStart(now), all = [-DAY, 0, DAY].flatMap(d => LOOKS.map(h => day + d + h * HOUR)); return { last: all.filter(t => t <= now).at(-1), next: all.find(t => t > now) }; };

// What is clearly off: [{ id, text }], in words made by code. plan: the one in force, or null. done: { calls, samples, quotes } since the plan began.
// back: what workBack said. kinds: see kindsOf. days: the weekdays on which people call. reached: the goal is, and then nothing is off
// Behind: at least 2 fewer than should be done by now, and under three quarters of it. Only calling days that are over count, so nothing is behind on the first day
export const PLANNED = ['calls', 'samples', 'quotes'];
export function offOf({ plan, done, back, kinds, now, days = [1, 2, 3, 4, 5, 6], reached = false }) {
  const off = []; if (reached) return off;
  if (back?.can === false) off.push({ id: 'goal', text: back.says, guess: onGuess(back) });
  if (plan) {
    const all = []; for (let t = plan.from; t < plan.to; t += DAY) if (days.includes(new Date(t + IST).getUTCDay())) all.push(t); const part = all.length ? all.filter(t => t + DAY <= now).length / all.length : 0;
    for (const k of PLANNED) { const due = Math.floor(plan[k] * part); if (due - done[k] >= 2 && done[k] < due * 0.75) off.push({ id: k, text: `Behind on ${k}: ${done[k]} of the ${plan[k]} in this plan are done, and ${due} should be by now.` }); }
    const emails = (group) => plan.lines.filter(l => l.group === group).reduce((n, l) => n + l.emails, 0);
    for (const k of kinds) if (k.fact && (k.better ? k.canPlan && !emails(k.group) : emails(k.group))) off.push({ id: `kind ${k.group}`, text: `${k.group}: ${k.answered} of ${k.of} answered, and ${k.others.answered} of ${k.others.of} of all others. ${k.better ? 'The plan writes to none of them.' : `The plan writes ${many(emails(k.group), ['email', 'emails'])} to them.`}` });
  }
  return off;
}
const onGuess = (back) => Object.values(back.rates ?? {}).some(r => r?.guess);
export const behindOn = (off) => PLANNED.filter(k => off.some(o => o.id === k));

// The evening message: at most two lines, only numbers
export function eveningLines({ goal, have, off, proposals, now }) {
  const behind = behindOn(off ?? []), far = off?.find(o => o.id === 'goal'), how = !goal || isOver(goal, now) ? '' : have >= goal.n ? ' It is reached.' : far ? ` It can't be reached like this${far.guess ? ' (a guess)' : ''}.` : behind.length ? ` Behind on ${list(behind)}.` : '';
  return [...(goal ? [`Goal: ${have} of ${many(goal.n, STEPS[goal.what].words)}, ${leftWords(goal, now).toLowerCase()}.${how}`] : []), ...(proposals ? [`${proposals === 1 ? '1 proposal waits' : `${proposals} proposals wait`}.`] : [])];
}

// ---------- the plan in words ----------
const areasOf = (l) => `${l.areas.join(', ')} (${l.city})`;
// [tool, sentence, what is counted for it]
export const planLines = (p) => [
  ...p.lines.filter(l => l.searches).map(l => ['leader', `${many(l.searches, ['search', 'searches'])} for ${l.group} in ${areasOf(l)}`]), ...p.lines.filter(l => l.emails).map(l => ['mailer', `${many(l.emails, ['first email', 'first emails'])} to ${l.group} in ${areasOf(l)}`]),
  ...PLANNED.filter(k => p[k]).map(k => [STEPS[k].tool, k === 'calls' ? `${many(p.calls, ['call', 'calls'])} for you` : many(p[k], STEPS[k].words), k])];
// What another plan would change: [{ what, was, is }]. was or is null: it is new, or it goes
export function planChanges(was, is) {
  const key = (l) => `${l.group} in ${l.city}`, sum = (p) => { const m = new Map(); for (const l of p?.lines ?? []) { const x = m.get(key(l)) ?? { searches: 0, emails: 0, areas: [] }; x.searches += l.searches; x.emails += l.emails; x.areas.push(...l.areas); m.set(key(l), x); } return m; };
  const say = (x) => x && `${many(x.searches, ['search', 'searches'])}, ${many(x.emails, ['first email', 'first emails'])}, ${x.areas.join(', ')}`, a = sum(was), b = sum(is), out = [];
  for (const k of new Set([...a.keys(), ...b.keys()])) { const x = say(a.get(k)) ?? null, y = say(b.get(k)) ?? null; if (x !== y) out.push({ what: k, was: x, is: y }); }
  for (const [k, name] of [['calls', 'Calls'], ['samples', 'Samples'], ['quotes', 'Quotes'], ['lowestScore', 'Lowest score']]) if (was?.[k] !== is[k]) out.push({ what: name, was: was ? String(was[k]) : null, is: String(is[k]) });
  return out;
}

// Why another plan is proposed: what is off, and what would change. Code writes it, from what code counted
export const reasonOf = (off, changes) => `${off.join(' ')} This plan would change: ${changes.map(c => `${c.what}, ${c.is === null ? 'taken out' : c.was === null ? `new: ${c.is}` : `${c.is} instead of ${c.was}`}`).join('; ')}.`;

// ---------- the agents ----------
// What each does by itself, what it asks, and what is always a person's. kinds: the work whose drafts people decide about, by the name the tool gives it
export const AGENTS = {
  manager: { own: ['Counts, compares and looks for what is off', 'Proposes another plan'], ask: ['Every change to the goal and the plan'], never: ['Gives a permission', 'Writes to a customer'], kinds: {} },
  leader: { own: ['Runs the searches in the plan', 'Scores what it finds'], ask: ['New areas and kinds of business'], never: ['Keeps a find as a customer'], kinds: {} },
  prospector: { own: ['Reads the websites of people who fit, and writes drafts'], ask: ['Every email'], never: ['Decides who fits'], kinds: {} },
  poster: { own: ['Plans, writes and checks posts'], ask: ['Posts, unless you switched on hands-off mode'], never: ['Sends out a sensitive post'], kinds: {} },
  listener: { own: ['Drafts replies, and has ideas for posts'], ask: ['What becomes of an idea'], never: ['Posts a reply online'], kinds: {} },
  mailer: { own: ['Writes first emails, follow-ups and suggested answers'], ask: ['Follow-ups', 'First emails'], never: ['Answers a customer', 'Sends anything with a price'], kinds: { followup: 'Follow-ups', first: 'First emails', answer: 'Suggested answers' } },
  caller: { own: ['Writes the opening lines, and the message after a call'], ask: [], never: ['Phones a customer'], kinds: {} },
  maker: { own: ['Writes the words of a sample, and its email'], ask: ['Every sample'], never: ['Sends a sample'], kinds: { sample: 'Samples' } },
  quoter: { own: ['Chooses items from your price list', 'Writes the question about a quote'], ask: ['Every quote'], never: ['Sets a price or gives a discount'], kinds: { fill: 'Quotes', ask: 'Questions about quotes' } },
  reporter: { own: ['Writes the words of a report from your notes'], ask: ['Every report'], never: ['Sends a report'], kinds: { words: 'Reports' } },
  reminder: { own: ['Writes to you each evening'], ask: [], never: ['Writes to a customer'], kinds: {} },
  checker: { own: ['Reads what the others wrote, and says what is wrong'], ask: [], never: ['Changes or approves a draft'], kinds: {} },
};
// Whose page in the notebook is read by a run. Leader and Reminder are only code, and the checker goes by the rules of each draft
export const WRITERS = ['manager', 'prospector', 'poster', 'listener', 'mailer', 'caller', 'maker', 'quoter', 'reporter'];

// The state of an agent, as /api/base/agents gives it: [icon, one or two words, kind]. The whole sentence is in saysOf
export const shortState = (a) => ({ working: ['Edit', 'Working', 'ok'], off: ['Close', 'Off', ''], 'needs you': ['Warning', 'Needs you', 'late'], paused: a.why === BY_HAND ? ['Lock', 'Paused', ''] : ['Warning', 'Paused', 'late'], 'restart needed': ['Warning', 'Restart needed', 'warn'], resting: ['Time', 'Resting', ''] }[a.state] ?? (a.line ? ['Time', 'Waits', ''] : a.waiting ? ['Time', 'Starts soon', ''] : ['Done', 'Ready', 'ok']));
const BY_HAND = 'Paused by hand.';

// ---------- proposals ----------
// The heading of each kind, and what a yes does. Code carries it out, never Claude
export const PROPOSALS = {
  goal: ['Another goal', 'The new goal takes the place of the one you have.'], plan: ['Another plan for these days', 'The new plan takes the place of the one in force. Nothing that you approved is taken back.'],
  rule: ['A new rule', 'The agent works by it from now on.'], test: ['A fair test', 'The test starts, and neither side changes while it runs.'], freedom: ['Work that leaves by itself', 'This kind of work no longer waits for you.'],
  specialist: ['A new agent for one kind of business', 'It asks you about everything at first.'], step: ['A next step for a customer', 'The step is added for them.'], note: ['A line for the notebook', 'The line is added to the page.'],
};
export const proposalTitle = (p) => (Object.hasOwn(PROPOSALS, p.kind) ? PROPOSALS[p.kind][0] : 'A proposal');
