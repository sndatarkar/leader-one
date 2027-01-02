// Maker's agent: what waits for it, the words it wrote, and writing them again after a comment. What the parts are: ARCHITECTURE.md, "The agent of a tool".
// It writes words. Name, phone, hours, rating and look come from data, the pictures are made when a person opens the sample, and nothing here approves, sends or puts anything online.
import { printOf } from '../../base/agents/checks.mjs';
import { RAJMUDRA } from '../../base/brands.mjs';
import { noLinks, plain } from '../../base/words.mjs';
import { KEEP, reader } from './claude.mjs';
import { LANGUAGE } from './rules.mjs';
import { earlierWords, openSample, TEAM, wordsOf, writeAgain } from './samples.mjs';
import { draftOf, fieldsOf, finder, sampleRef, sentBack, TOOL } from './written.mjs';

const GONE = { error: 'This sample is not waiting any more. Leave it out.' }, NAMES = ['heading', 'line', 'subject', 'email'];
export function makerAgent(b) {
  const { look, knownOf, wrongTexts } = reader(b), find = finder(b), open = (draft) => openSample(b, /^s(\d{1,15})$/.exec(draft)?.[1]), step = (ref) => b.next.get(/^sample:(\d{1,15})$/.exec(ref)?.[1], TEAM);
  function work() {
    const steps = b.next.open({ tool: 'maker', user: TEAM }).filter(s => s.type === 'sample'), who = b.customers.many(steps.map(s => s.customerId), TEAM), rows = new Map(b.db.prepare(`SELECT action_id, state, words_json->>'by' own, agent, back_why, touched_at FROM samples WHERE state<>'sent'`).all().map(s => [s.action_id, s]));
    const back = (s) => rows.get(s.id)?.back_why != null, waits = (s) => { const r = rows.get(s.id); return who.get(s.customerId)?.never === false && (!r || (r.state !== 'skipped' && !r.touched_at && (r.own === 'standard' || back(s)))); }, open = steps.filter(waits);
    return find([...open.filter(back), ...open.filter(s => !back(s))], (s) => (look(s, { agent: true, quick: true }) ? sampleRef(s.id) : null), (s) => rows.get(s.id)).map(ref => ({ ref }));
  }
  function read(draft) {
    const x = open(draft); if (!x) return null; const { s, c } = x, w = wordsOf(s), ours = w.by === 'claude', { id, ...shown } = knownOf(c, x.step).shown, rests = [w.heading, w.line, ...w.services].filter(y => y?.source?.startsWith('Claude, from: ')).map(y => `${y.text}: ${y.source.slice(14)}`);
    return { fields: fieldsOf(s), facts: { ...shown, language: LANGUAGE[w.lang], ...(rests.length && { each_line_rests_on: rests }) }, rules: KEEP, customerId: s.customer_id, leadKey: null, agent: ours ? s.agent : null, runId: ours ? s.agent_run : null };
  }
  function save(draft, fields, task) {
    const x = open(draft); if (!x) return GONE; const { s, c } = x; if (task.earlier) return earlierWords(b, s, fields); const was = fieldsOf(s), known = knownOf(c, x.step), now = { ...fields, services: fields.services.split('\n').map(v => v.trim()).filter(Boolean) };
    const asked = b.agents.comments(TOOL, draft).find(y => y.state === 'working')?.text ?? '', told = plain([...known.told, asked].join('\n')), old = was.services.split('\n'), fresh = now.services.find(v => !old.includes(v) && !told.includes(plain(v)));
    if (fresh) return { error: `services: number ${now.services.indexOf(fresh) + 1} is nothing that somebody told us they do. Use words from the facts or from what the person says, or leave it out.` };
    const texts = [...NAMES.map(k => [k, now[k]]), ...now.services.map((v, i) => [`service ${i + 1}`, v])].filter(([k, v]) => v && v !== was[k] && !old.includes(v)); if (!now.heading.trim() || !now.subject.trim() || !now.email.trim()) return { error: 'heading, subject and email can\'t be empty.' };
    const wrong = wrongTexts({ ...known, language: wordsOf(s).lang }, texts, [...known.shown.known, known.shown.name], { inRun: true, was: Object.values(was).join('\n') }); if (wrong) return { error: wrong };
    const r = writeAgain(b, s, { ...now, services: now.services.join('\n') }, task); return r.error ? { error: r.error } : r;
  }
  return {
    job: 'Writes the words of samples. You look at each one',
    kinds: [{ id: 'sample', says: ['sample to write', 'samples to write'], most: 5, list: 'samples_to_write', uses: {}, saves: { save_sample: (a) => sampleRef(a.id) }, about: (ref) => { const s = step(ref); return { customerId: s?.customerId ?? null, leadKey: null, brandId: s ? s.brandId ?? RAJMUDRA : null }; }, work }],
    drafts: {
      unchecked: () => b.db.prepare(`SELECT * FROM samples WHERE state='draft' AND agent IS NOT NULL AND words_json->>'by'='claude' ORDER BY id`).all().map(s => ({ draft: draftOf(s), print: printOf(fieldsOf(s)) })), read,
      // Once. If it is wrong again, or a person has touched it, a person gets it with the reason
      wrong(draft, why) { const s = open(draft)?.s; if (s && s.state === 'draft' && s.agent && wordsOf(s).by === 'claude' && !s.touched_at && !sentBack(s)) b.db.prepare('UPDATE samples SET back_why=? WHERE id=?').run(String(why).slice(0, 1000), s.id); },
    },
    rewrite: { read, save, hear: noLinks },
    earn: [], // a person looks at every sample
  };
}
