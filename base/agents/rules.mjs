// When an agent may start. Only decisions: no database, clock or network.
import { startOfIndiaDay } from '../policy.mjs';

const MINUTE = 60_000, DAY = 86400_000;
export const HOURS = { days: [1, 2, 3, 4, 5, 6], from: 510, to: 1110 }; // Monday to Saturday, 8:30 to 18:30, in minutes of the India day
export const LANES = ['talk', 'work']; // one run in each at most. talk: a person waits for it
export const LIMITS = { write: null, check: 12, comment: 12, talk: 30 }; // runs a day of one agent, for each sort of work. write: the number in the agent's row
export const ALL_A_DAY = 60, // of all agents, in the lane "work". What a person waits for has only the numbers above
   FAILURES = 3, LIMIT_REST = 60 * MINUTE;
// Without a connection: how long until the next try, after this many in a row
export const offlineRest = (times) => [5, 15, 60][Math.min(times, 3) - 1] * MINUTE;

export const dayOf = (ts) => new Date(startOfIndiaDay(ts) + DAY / 2).getUTCDay(); // noon in India is the same day everywhere we look from
export function inHours(ts, hours = HOURS) {
  const minute = (ts - startOfIndiaDay(ts)) / MINUTE; return hours === 'always' || (hours.days.includes(dayOf(ts)) && minute >= hours.from && minute < hours.to);
}
export function opensAt(ts, { days, from } = HOURS) {
  for (let i = 0; i <= 7; i++) { const day = startOfIndiaDay(ts) + i * DAY, at = day + from * MINUTE; if (at > ts && days.includes(dayOf(day))) return at; }
}

// So ten things added in a row are one or two runs. firstSeen: when each was seen first
export const gathered = (firstSeen, now) => firstSeen.length > 0 && (now - Math.max(...firstSeen) >= 2 * MINUTE || now - Math.min(...firstSeen) >= 4 * MINUTE);

// Looking for work can take long, so each kind is asked at most once a minute. Earlier than at: the clock was put back
export const askAgain = (at, now) => now < at || now - at >= MINUTE;

// The hours of one kind of work. What goes on at any hour stays so, otherwise the owner's hours come before the tool's
export const hoursOf = (kind, row) => (kind.hours === 'always' ? 'always' : (row.hours_json ? JSON.parse(row.hours_json) : kind.hours) ?? HOURS);
// What is wrong with hours, or null
export const wrongHours = (h) => (h && Array.isArray(h.days) && h.days.length && h.days.every(d => Number.isInteger(d) && d >= 0 && d <= 6) && Number.isInteger(h.from) && Number.isInteger(h.to) && h.from >= 0 && h.from < h.to && h.to <= 1440 ? null : 'need days from 0 to 6, and from and to in minutes');
export const limitOf = (kind, row) => LIMITS[kind.limit ?? 'write'] ?? row.runs_a_day;

// null, or why not. state: the agent's row, with the hours of the work, and as runs_a_day the limit of that work. Without counts the limits of the day are not looked at yet
export function mayStart({ state, now, counts = { agent: 0, all: 0 }, limitedUntil, offlineUntil = 0 }) {
  if (!state.on_at) return 'off';
  if (state.paused_at) return 'paused';
  if (!inHours(now, state.hours ?? HOURS)) return 'hours';
  if (counts.agent >= state.runs_a_day) return 'agent-limit';
  if (counts.all >= ALL_A_DAY) return 'day-limit';
  if (counts.drafts >= state.drafts_a_day) return 'draft-limit'; // counted only for work that writes drafts
  return limitedUntil > now ? 'plan-limit' : offlineUntil > now ? 'offline' : null;
}
