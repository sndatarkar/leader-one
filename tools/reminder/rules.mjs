// Reminder's plain rules: when a message goes, and its words. The screen and the server both use these.
const IST = 19_800_000, DAY = 86_400_000, MIN = 60_000;
export const START = { on: true, evening: '18:30', morning: '09:00', days: [0, 1, 2, 3, 4, 5, 6], quiet: [] }; // days: 0 is Sunday. morning '' is never. quiet: checks the owner doesn't want to hear about
export const UNTIL = { evening: 23 * 60, morning: 12 * 60 }, FROM = { evening: 12 * 60, morning: 5 * 60 }; // minutes since midnight in India
const LINES = 12, NAMED = 3, KINDS = 5;

export const dayStart = (t) => Math.floor((t + IST) / DAY) * DAY - IST;
export const dayKey = (t) => new Date(t + IST).toISOString().slice(0, 10);
export const minutes = (hhmm) => { const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm ?? ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
export const clock = (t) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(t);
const goesOn = (s, t) => s.days.includes(new Date(t + IST).getUTCDay());
// Is it time for this message now? It may still go late, when the PC was off
export function isTime(s, kind, now) { const at = minutes(s[kind]), m = Math.floor((now - dayStart(now)) / MIN); return s.on && at !== null && goesOn(s, now) && m >= at && m < UNTIL[kind]; }
export const limitOf = (kind, now) => dayStart(now) + UNTIL[kind] * MIN;
// When the next evening message goes, or null
export function nextAt(s, now, sentToday) { if (!s.on || !s.days.length) return null; for (let i = 0; i < 8; i++) { const t = dayStart(now) + i * DAY + minutes(s.evening) * MIN; if (goesOn(s, t) && (i || (!sentToday && now < limitOf('evening', now)))) return Math.max(t, i ? 0 : now); } return null; }

// ---------- words. Only what is counted and the names of businesses. Never a title or a note, because those can hold a customer's words ----------
const WORDS = { call: ['call', 'calls'], email: ['email', 'emails'], reply: ['reply to answer', 'replies to answer'], sample: ['sample', 'samples'], quote: ['quote', 'quotes'], quote_answer: ['quote to ask about', 'quotes to ask about'], invoice: ['invoice', 'invoices'], report: ['report', 'reports'], week: ['page about the week', 'pages about the week'],
  post: ['post', 'posts'], idea: ['idea', 'ideas'], question: ['question online', 'questions online'], result: ['online reply to check', 'online replies to check'], look: ['search for questions', 'searches for questions'], problem: ['common problem', 'common problems'],
  proposal: ['proposal', 'proposals'], ask: ['question from an agent', 'questions from agents'], plan: ['goal or plan to set', 'goals or plans to set'] };
const OTHER = ['other step', 'other steps'], count = (n, [one, more]) => `${n} ${n === 1 ? one : more}`, total = (jobs) => jobs.reduce((n, j) => n + j.count, 0);
// jobs: { type, count, name }. "2 calls (Sample Clinic, Demo Gym), 1 quote"
export function summary(jobs) {
  const kinds = new Map(); for (const j of jobs) { const w = Object.hasOwn(WORDS, j.type) ? WORDS[j.type] : OTHER; kinds.set(w, [...(kinds.get(w) ?? []), j]); }
  const all = [...kinds].map(([w, list]) => ({ w, list, n: total(list) })).sort((a, b) => b.n - a.n), shown = all.length > KINDS ? all.slice(0, KINDS - 1) : all, rest = all.slice(shown.length).reduce((n, x) => n + x.n, 0);
  return [...shown.map(({ w, list, n }) => { const names = list.map(j => j.name); return count(n, w) + (n <= NAMED && names.every(Boolean) && new Set(names).size === n ? ` (${names.join(', ')})` : ''); }), ...(rest ? [`${rest} more`] : [])].join(', ');
}

// The evening message. jobs: with group and dueAt. health: what is watched. told: ids of faults the owner heard about and that were not over. team: lines of the tools themselves, which go first when there is no room
export function evening({ jobs, health, told, now, name, team = [] }) {
  const tomorrow = dayStart(now) + DAY, of = (g) => jobs.filter(j => j.group === g), late = of('late'), approve = of('approve'), today = of('today'), next = of('later').filter(j => j.dueAt >= tomorrow && j.dueAt < tomorrow + DAY);
  const is = (state) => health.filter(h => h.state === state), broken = is('broken'), unknown = is('not checked'), works = is('works'), back = works.filter(h => told.includes(h.id)), n = total([...late, ...approve, ...today]) + broken.length, names = (list) => list.map(h => h.name).join(', ');
  const lines = [...(late.length ? [`Late: ${summary(late)}.`] : []), ...(approve.length ? [`Waiting for your approval: ${summary(approve)}.`] : []), ...(today.length ? [`Still open today: ${summary(today)}.`] : [])];
  if (!lines.length) lines.push('Nothing waits for you.'); if (next.length) lines.push(`Tomorrow: ${summary(next)}.`);
  const after = [...(unknown.length ? [`Not checked: ${names(unknown)}. Look in ${name}.`] : []), ...(back.length ? [`Working again: ${names(back)}.`] : []), ...(works.length > back.length && (n || unknown.length) ? [`Working: ${names(works.filter(h => !back.includes(h)))}.`] : [])], room = LINES - lines.length - after.length;
  const shown = broken.length > room ? broken.slice(0, room - 1) : broken; lines.push(...shown.map(h => `Not working: ${h.name}. ${h.fix ?? ''}`.trim()), ...(broken.length > shown.length ? [`And ${broken.length - shown.length} more that don't work. Look in ${name}.`] : []), ...after);
  lines.push(...team.slice(0, Math.max(0, LINES - lines.length)));
  return { subject: n ? `${name} needs you: ${n} ${n === 1 ? 'thing' : 'things'}` : unknown.length ? `${name}: nothing waits, but not everything was checked` : `${name}: nothing waits for you`, text: lines.join('\n') };
}
// The short one in the morning: only what has a time before noon. Null when there is nothing
export function morning({ jobs, now, name }) {
  const list = jobs.filter(j => j.when !== 'day' && ['late', 'today'].includes(j.group) && j.dueAt >= dayStart(now) && j.dueAt < dayStart(now) + 12 * 60 * MIN).sort((a, b) => a.dueAt - b.dueAt); if (!list.length) return null;
  const shown = list.length > LINES - 1 ? list.slice(0, LINES - 2) : list, one = (j) => `${j.when === 'at' ? '' : j.when === 'by' ? 'By ' : 'After '}${clock(j.dueAt)}: ${summary([j]).replace(/^1 /, '')}`;
  return { subject: `${name}: ${count(total(list), ['thing', 'things'])} before noon`, text: ['Before noon today:', ...shown.map(one), ...(list.length > shown.length ? [`And ${list.length - shown.length} more.`] : [])].join('\n') };
}
