// "Start the day": the same open things as Today, in the order in which a person should look at them. Only decisions: no database, no clock.
import { startOfIndiaDay } from './policy.mjs';

const HOUR = 3_600_000, NOW = ['late', 'approve', 'today'], PARTS = ['answers', 'quotes', 'today', 'questions', 'proposals', 'drafts', 'rest'];
// A reply, or a call promised for this morning or before. Quotes. What has a time today, or is late. What waits for a yes. Then everything else
const partOf = (j, noon) => (j.type === 'ask' ? 'questions' : j.type === 'reply' || (j.type === 'call' && j.when === 'at' && j.dueAt < noon) ? 'answers' : ['quote', 'quote_answer', 'invoice'].includes(j.type) ? 'quotes' : j.approve ? 'drafts' : j.group === 'late' || ['at', 'by'].includes(j.when) ? 'today' : 'rest');
const weight = (x) => (Number.isFinite(x.job?.weight) ? x.job.weight : 0);

// jobs: as Today gives them, in its order. { count, more, later, items: [{ part, job } or { part, proposal }] }
// more: the drafts that are folded away and come up when others are done.
// later: of each brand the next job that is not for today.
// The Manager shows proposals in Today too, so they are taken only from their own list.
// Inside a part the higher weight comes first, and equals keep the order of Today. What is for later, or folded away, isn't in it
export function briefing({ jobs, proposals, now }) {
  const noon = startOfIndiaDay(now) + 12 * HOUR, items = [...jobs.filter(j => NOW.includes(j.group) && j.type !== 'proposal').map(job => ({ part: partOf(job, noon), job })), ...proposals.map(proposal => ({ part: 'proposals', proposal }))];
  items.sort((x, y) => PARTS.indexOf(x.part) - PARTS.indexOf(y.part) || weight(y) - weight(x)); return { count: items.length, more: jobs.filter(j => j.group === 'folded' && j.approve).length, later: [...new Map(jobs.filter(j => j.group === 'later').sort((a, b) => b.dueAt - a.dueAt).map(j => [j.brandId ?? null, j])).values()], items };
}
