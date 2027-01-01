// Mailer's agent: what waits for it, the drafts it wrote, and writing one again after a comment. What the parts are: ARCHITECTURE.md, "The agent of a tool".
// It writes drafts and suggestions. Every one of them waits for a person, like any other, and nothing here approves or sends.
import { RAJMUDRA } from '../../base/brands.mjs';
import { bySource } from '../../base/customers.mjs';
import { findFacts } from '../../base/find-facts.mjs';
import { findOf, findsOf } from '../../base/old-work.mjs';
import { fitsPlan } from '../../base/plan.mjs';
import { toWrite, waitsFor } from '../../base/site-checks.mjs';
import { printOf } from '../../base/agents/checks.mjs';
import { waitingReplies } from './answers.mjs';
import { earlier, followupsDue, numberOf } from './followups.mjs';
import { pointersIn, wrongLetter } from './letter.mjs';
import { sendingState } from './queue.mjs';
import { reachable } from './replies.mjs';
import { results } from './results.mjs';
import { backWith, DRAFTS, factsOf, firstRef, followRef, isAgents, quiet, readRef, replyRef, TOOL, wordsOf } from './written.mjs';

const GONE = { error: 'This email is not a draft any more. Leave it out.' };
const LETTER = `One email to a business that never asked for it, from the owner of a small company. "body" is the whole letter without the signature, which the app adds.
- Plain, short and kind, in simple English with Indian spelling. No hype, no long dashes, no exclamation marks.
- Every fact about them rests on website_text or the other facts, and every job we did on our_past_work. A problem is a guess and is worded as one.
- The numbered points say what they can do themselves. The line with [words](address) is our own booking page: that address stays exactly as it is.
- A follow-up goes in the same conversation, so its subject stays as it is unless a person asks for another one. It never repeats previous_emails, and never mentions that they did not answer.
- No phone number, email address, street address, other link or sign-off. No guilt, hurry, gift, or offer of something we have not made.`;

// claude: what makeClaudeTools gave
export function mailerAgent(b, claude) {
  const live = () => sendingState(b).live; // in test mode every tried email would count as due, so only comments are answered then
  const who = (key) => ({ customerId: key ? bySource(b, 'leader', key) : null, leadKey: key ?? null, brandId: RAJMUDRA });
  const all = (where, ...a) => b.db.prepare(`SELECT * FROM messages WHERE ${DRAFTS} AND ${where} ORDER BY id`).all(...a);
  const waiting = (draft) => { const id = /^m(\d{1,15})$/.exec(draft)?.[1]; return id ? all(`id=? AND status IN ('draft','manual')`, Number(id))[0] ?? null : null; };

  // How many more drafts may wait for a yes. Those nobody sees, because they said no since, don't count
  function room() {
    const drafts = all(`status='draft'`), may = reachable(b, null), finds = findsOf(b, drafts.map(m => m.lead_key));
    return Math.max(0, b.agents.draftsADay(TOOL) - drafts.filter(m => may(m.lead_key, m.to_email, finds.get(m.lead_key))).length);
  }
  const followups = () => (live() ? [...backWith(b, 'followup').map(m => followRef(m.lead_key, numberOf(m.kind))), ...followupsDue(b).slice(0, room()).map(r => followRef(r.lead_key, r.number))] : []);
  // The plan is asked after toWrite and not inside it, because Leader looks at the websites of all of them
  function firsts() {
    if (!live()) return []; const plan = b.agents.planNow(RAJMUDRA), n = room();
    return [...backWith(b, 'first').map(m => firstRef(m.lead_key)), ...(n ? toWrite(b).filter(l => !waitsFor(b, l) && (!plan || fitsPlan(findFacts(b, l.key), plan))).take(n).map(l => firstRef(l.key)) : [])];
  }
  const kind = (d, work) => ({ uses: {}, ...d, about: (ref) => { const r = readRef(ref) ?? {}; return who(r.id ? b.db.prepare('SELECT lead_key k FROM replies WHERE id=?').get(r.id)?.k : r.key); }, work: () => work().map(ref => ({ ref })) });

  // ---------- a draft ----------
  const proof = () => b.getSetting('proof', '');
  function read(draft) {
    const m = waiting(draft); if (!m) return null; const f = factsOf(b, m), find = findOf(b, m.lead_key), n = numberOf(m.kind), { customerId, leadKey } = who(m.lead_key);
    const facts = { ...(find && claude.about(find)), id: undefined, email_number: n, we_are: b.getSetting('identity', {}).legalName || '', our_services: b.getSetting('services', '') || 'Websites', our_past_work: proof() || 'None written down.', website_text: f.site || 'Nothing was read.', it_is_about: f.insight || '', points_rest_on: f.notes ?? [],
      ...(n > 1 && { previous_emails: earlier(b, m).map(e => `${e.subject}\n\n${e.body}`) }) };
    return { fields: wordsOf(m), facts, rules: LETTER, customerId, leadKey, agent: m.agent, runId: m.agent_run };
  }
  const put = (m, words, d) => b.db.prepare(`UPDATE messages SET subject=?, body=?, analysis_id=?, agent=?, agent_run=?, edited=?, touched_at=COALESCE(touched_at,?), back_why=NULL, status='draft' WHERE id=?`).run(words.subject, words.body, d.analysis, d.agent ?? null, d.runId ?? null, d.edited, b.now(), m.id);

  // A person puts the earlier text back, or takes that back. What it rests on and whether a person wrote it come back with it
  function earlierText(m, words, { agent, runId }) {
    const f = factsOf(b, m), again = runId != null && b.db.prepare(`SELECT id FROM analyses WHERE lead_key=? AND json_extract(facts_json,'$.rewrite.draft')=? AND json_extract(facts_json,'$.rewrite.before') IS ? ORDER BY id DESC`).get(m.lead_key, m.id, m.analysis_id);
    put(m, words, again ? { analysis: again.id, edited: 0, agent, runId } : f.rewrite?.draft === m.id ? { analysis: f.rewrite.before, edited: f.rewrite.edited, agent, runId } : { analysis: m.analysis_id, edited: 1 }); return { ok: true };
  }
  function save(draft, fields, task) {
    const m = waiting(draft); if (!m) return GONE; if (task.earlier) return earlierText(m, wordsOf(fields), task);
    const words = { subject: fields.subject.replace(/\s+/g, ' ').trim(), body: fields.body.replace(/\r\n?/g, '\n').trim() }, { versions, critique, alternate_subject, ...old } = factsOf(b, m);
    const wrong = wrongLetter(words, { lead: findOf(b, m.lead_key), known: [old.site, proof()].filter(Boolean).join('\n'), before: wordsOf(m), booking: b.getSetting('booking', ''), who: b.getSetting('identity', {}), studied: old.tier === 'personal' }); if (wrong) return quiet({ error: wrong }, fields);
    // The pointers are read from the new text, or are none, because the next follow-up must not say them twice
    const notes = pointersIn(words.body, old.notes), was = m.analysis_id && b.db.prepare('SELECT reason, status FROM analyses WHERE id=?').get(m.analysis_id);
    const facts = { ...old, notes, ending: notes.length ? 'three_pointers' : '', original: words, rewrite: { draft: m.id, before: m.analysis_id, edited: m.edited } };
    const analysis = Number(b.db.prepare('INSERT INTO analyses (lead_key,reason,facts_json,status,created_at) VALUES (?,?,?,?,?)').run(m.lead_key, was?.reason ?? '', JSON.stringify(facts), was?.status ?? 'claude-rewrite', b.now()).lastInsertRowid);
    put(m, words, { analysis, edited: 0, agent: task.agent, runId: task.runId }); // not a person's words any more. touched_at says that one has worked on it
    b.log({ action: 'draft written again by Claude', leadKey: m.lead_key, detail: { message: m.id } }); return { ok: true };
  }

  return {
    job: 'Writes emails and suggests answers. You approve each one',
    kinds: [
      kind({ id: 'answer', says: ['reply to answer', 'replies to answer'], most: 5, list: 'replies_to_answer', saves: { save_answer: (a) => replyRef(a.id) } }, () => (live() ? waitingReplies(b).map(r => replyRef(r.id)) : [])),
      kind({ id: 'followup', says: ['follow-up to write', 'follow-ups to write'], most: 5, list: 'followups_to_write', saves: { save_followup: (a) => followRef(a.id, a.email_number) }, drafts: true }, followups),
      kind({ id: 'first', says: ['first email to write', 'first emails to write'], most: 5, list: 'businesses_to_write', uses: { read_business: (a) => firstRef(a.id) }, saves: { save_draft: (a) => firstRef(a.id) }, drafts: true }, firsts),
    ],
    drafts: {
      // What a person changed is theirs, and nobody checks that
      unchecked: () => all(`status='draft' AND agent IS NOT NULL`).filter(m => isAgents(m, factsOf(b, m))).map(m => ({ draft: `m${m.id}`, print: printOf(wordsOf(m)) })),
      read,
      // Once. If it is wrong again, or a person has touched it, a person gets it with the reason
      wrong(draft, why) { const m = waiting(draft); if (m) b.db.prepare(`UPDATE messages SET back_why=? WHERE id=? AND status='draft' AND agent IS NOT NULL AND edited=0 AND touched_at IS NULL AND rewrites=0`).run(String(why).slice(0, 1000), m.id); },
    },
    results: (when) => results(b, when),
    rewrite: { read, save },
    rehearse(id, ref) {
      const r = readRef(ref); if (r?.kind !== id) return null; const reply = r.id ? b.db.prepare('SELECT lead_key, from_email FROM replies WHERE id=?').get(r.id) : null, key = r.key ?? reply?.lead_key, find = findOf(b, key);
      if (!find || !reachable(b, null, key)(key, reply?.from_email ?? find.email, find)) return null; // they said no, or are gone
      return r.id ? claude.rehearse.answer(r.id) : claude.rehearse[id](r.key, r.number);
    },
    earn: [], // nothing leaves without a person
  };
}
