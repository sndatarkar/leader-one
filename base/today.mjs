// The order of the jobs in Today: late, waiting for a yes, today, later, and last what a tool folded away. Then by time, then by "order"
import { startOfIndiaDay } from '../outreach/policy.mjs';

const DAY = 86_400_000, GRACE = 15 * 60_000, GROUPS = ['late', 'approve', 'today', 'later', 'folded'];
export function groupOf(job, now) {
  if (job.folded) return 'folded';
  if (job.approve) return 'approve';
  const today = startOfIndiaDay(now);
  if (job.when === 'at' ? now > job.dueAt + GRACE : job.dueAt < today) return 'late'; // a promised time is late 15 minutes after it, anything else once its day has passed
  return job.dueAt < today + DAY ? 'today' : 'later';
}
export const sortJobs = (jobs, now) => jobs.map(j => ({ ...j, group: groupOf(j, now) })).sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || a.dueAt - b.dueAt || (a.order ?? 0) - (b.order ?? 0));
