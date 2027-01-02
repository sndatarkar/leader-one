// Reporter's agent: what waits for it, the words it offered, and writing them again after a comment. What the parts are: ARCHITECTURE.md, "The agent of a tool".
// It only offers words beside the person's notes. Every number on the page is looked up by code, and the owner approves every report. Nothing here approves or sends.
import { printOf } from '../../base/agents/checks.mjs';
import { RAJMUDRA } from '../../base/brands.mjs';
import { noLinks } from '../../base/words.mjs';
import { KEEP, notesOf, reader } from './claude.mjs';
import { earlierOffer, mayWrite, offer, openOffer, TEAM } from './reports.mjs';
import { draftOf, fieldsOf, finder, offerOf, reportRef, same, sentBack, waiting } from './written.mjs';

const GONE = { error: 'These words are not waiting any more. Leave them out.' };
export function reporterAgent(b) {
  const { read: look, knownOf, check } = reader(b), find = finder(b), open = (draft) => openOffer(b, /^r(\d{1,15})$/.exec(draft)?.[1]), step = (ref) => b.next.get(/^report:(\d{1,15})$/.exec(ref)?.[1], TEAM);
  function work() {
    const steps = b.next.open({ tool: 'reporter', user: TEAM }).filter(s => s.type === 'report'), who = b.customers.many(steps.map(s => s.customerId), TEAM), rows = new Map(b.db.prepare(`SELECT action_id, did, next, claude_json, back_why, touched_at FROM reports WHERE state IN ('draft','approved')`).all().map(s => [s.action_id, s]));
    const back = (s) => rows.get(s.id).back_why != null, waits = (s) => { const r = rows.get(s.id), had = r && offerOf(r); return who.get(s.customerId)?.never === false && !!r && !!(r.did || r.next || s.note) && (!had || back(s) || !(had.notes === notesOf(r, s) || same(had, r))); }, open = steps.filter(waits);
    return find([...open.filter(back), ...open.filter(s => !back(s))], (s) => (look(s, { agent: true, quick: true }) ? reportRef(s.id) : null), (s) => rows.get(s.id)).map(ref => ({ ref }));
  }
  function read(draft) { const x = open(draft); if (!x) return null; const { id, ...facts } = knownOf(x.s, x.c, x.step).shown; return { fields: fieldsOf(offerOf(x.s)), facts, rules: KEEP, customerId: x.s.customer_id, leadKey: null, agent: x.s.agent, runId: x.s.agent_run }; }
  function save(draft, fields, task) {
    const x = open(draft); if (!x) return GONE; if (task.earlier) return earlierOffer(b, x.s, fields); const known = knownOf(x.s, x.c, x.step), wrong = check(known, { did: fields.did === x.s.did ? '' : fields.did, next: fields.next === x.s.next ? '' : fields.next }, { inRun: true, again: true }); // what stands in the report already is a person's
    return wrong ? { error: wrong } : offer(b, x.s.id, { did: fields.did.trim() || x.s.did, next: fields.next.trim() || x.s.next, notes: known.notes }, task, true);
  }
  return {
    job: 'Turns your notes into the words of a report. You use them or not',
    kinds: [{ id: 'words', says: ['report to write', 'reports to write'], most: 5, list: 'reports_to_write', uses: {}, saves: { save_report_words: (a) => reportRef(a.id) }, about: (ref) => { const s = step(ref); return { customerId: s?.customerId ?? null, leadKey: null, brandId: s ? s.brandId ?? RAJMUDRA : null }; }, work }],
    drafts: {
      unchecked: () => b.db.prepare(`SELECT * FROM reports WHERE state='draft' AND agent IS NOT NULL AND claude_json IS NOT NULL ORDER BY id`).all().filter(waiting).map(s => ({ draft: draftOf(s), print: printOf(fieldsOf(offerOf(s))) })), read,
      // Once. If it is wrong again, or a person has touched it, a person gets it with the reason
      wrong(draft, why) { const s = open(draft)?.s; if (s && s.state === 'draft' && s.agent && !s.touched_at && !sentBack(s)) b.db.prepare('UPDATE reports SET back_why=? WHERE id=?').run(String(why).slice(0, 1000), s.id); },
    },
    rewrite: { read, save, may: (user) => mayWrite(b, user), hear: noLinks },
    earn: [], // the owner approves every report, ever
  };
}
