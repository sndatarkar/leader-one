// npm run try: the Manager's invented data: a goal, the plan of these days that is behind, a proposal, a question, runs, decisions and a page of the notebook.
// No agent is turned on here
import { DAY, customerOf, keyOf, now } from './shared.mjs';
import { dayStart } from '../../tools/manager/rules.mjs';

export function managerWork(db) {
  const put = (table, row) => Number(db.prepare(`INSERT INTO ${table} (${Object.keys(row).map(k => `"${k}"`)}) VALUES (${Object.keys(row).map(() => '?')})`).run(...Object.values(row)).lastInsertRowid), today = dayStart(now), from = today - 4 * DAY;
  const line = (group, areas, searches, emails) => ({ group, city: 'Sample City', areas, searches, emails }), plan = { brandId: 1, from, to: from + 7 * DAY, lowestScore: 60, lines: [line('Dental / Ortho', ['Sadar', 'Civil Lines'], 3, 45), line('Fitness / Sports', ['Laxmi Nagar'], 1, 15)], calls: 12, samples: 2, quotes: 2 };
  put('manager_goals', { brand_id: 1, what: 'clients', n: 5, from_at: today - 14 * DAY, by_at: today + 75 * DAY, guesses_json: JSON.stringify({ quotes: 0.5, samples: 0.6, calls: 0.4, answers: 0.8, emails: 0.08, finds: 0.5 }), set_by: 1, set_at: now - 14 * DAY });
  const { brandId, ...rest } = plan; put('agent_plans', { brand_id: brandId, plan_json: JSON.stringify(plan), from_at: from, to_at: plan.to, put_by: 1, put_at: from });
  const run = (tool, kind, ago, state, saved, more = {}) => { const id = put('agent_runs', { lane: 'work', tool, kind, why: 'try', state: 'running', started_at: now - ago }); for (const [i, s] of saved.entries()) put('agent_work', { run_id: id, tool, ref: `call:${900 + id * 10 + i}`, state: s, at: now - ago }); db.prepare('UPDATE agent_runs SET state=?, ended_at=?, error=? WHERE id=?').run(state, now - ago + 200_000, more.error ?? null, id); return id; };
  run('caller', 'call', 26 * 3_600_000, 'failed', ['back'], { error: 'Claude Code ended without a word' }); run('caller', 'call', 5 * 3_600_000, 'done', ['saved', 'saved', 'left']); const asked = run('caller', 'call', 3_600_000, 'done', ['saved', 'saved', 'back']), looked = run('manager', 'plan', 1_800_000, 'done', ['saved']);
  put('agent_questions', { tool: 'caller', ref: 'call:990', customer_id: customerOf(db, keyOf('Sample Physio Care')), question: 'Which of the two doctors should they ask for?', run_id: asked, at: now - 3_500_000 });
  put('agent_proposals', { kind: 'plan', tool: 'manager', brand_id: 1, topic: 'try', run_id: looked, made_at: now - 1_700_000, content_json: JSON.stringify({ ...plan, lines: [line('Dental / Ortho', ['Sadar'], 1, 20), line('Fitness / Sports', ['Laxmi Nagar'], 3, 40)], calls: 10 }),
    proof_json: JSON.stringify({ why: 'The plan is behind on calls. Fewer calls leave room for the ones that are promised already.', off: ['Behind on calls: 2 of the 12 in this plan are done, and 6 should be by now.'], kinds: [{ kind: 'Dental / Ortho', answered: 2, of: 100, is_it_known: 'too early to know' }, { kind: 'Fitness / Sports', answered: 7, of: 100, is_it_known: 'too early to know' }], at: now - 1_700_000 }) });
  put('agent_notes', { brand_id: 1, agent: '', text: 'We are two people, and we answer on the same day.\nNever promise a day for a website.', at: now - 3 * DAY, user_id: 1 });
}
