// Mailer's agent: what waits for it, the drafts it wrote, and writing one again after a comment. What the parts are: ARCHITECTURE.md, "The agent of a tool".
// It writes drafts and suggestions. Every one of them waits for a person, like any other, and nothing here approves or sends.
import { RAJMUDRA } from '../../base/brands.mjs';
import { kindOf } from '../../base/business-kinds.mjs';
import { bySource } from '../../base/customers.mjs';
import { findFacts, samePlace } from '../../base/find-facts.mjs';
import { labelsOf, scoresOn } from '../../base/lead-scores.mjs';
import { findOf, findsOf, newFinds } from '../../base/old-work.mjs';
import { fitsPlan } from '../../base/plan.mjs';
import { toWrite, waitsFor } from '../../base/site-checks.mjs';
import { classifyWeb } from '../../base/web-kind.mjs';
import { printOf } from '../../base/agents/checks.mjs';
import { waitingReplies } from './answers.mjs';
import { earlier, followupsDue, numberOf } from './followups.mjs';
import { hide } from './hide.mjs';
import { pointersIn, wrongLetter } from './letter.mjs';
import { sendingState } from './queue.mjs';
import { reachable } from './replies.mjs';
import { results } from './results.mjs';
import { backWith, DRAFTS, factsOf, firstRef, followRef, isAgents, quiet, readRef, replyRef, secretIn, TOOL, wordsOf, writerOf } from './written.mjs';

const SPARE = 50, LOOKS = 150, KEPT = 30 * 60_000, PLACES = 10; // see firsts()

const GONE = { error: 'This email is not a draft any more. Leave it out.' };
const LETTER = `One email to a business that never asked for it, from the owner of a small company. "body" is the whole letter without the signature, which the app adds.
- Plain, short and kind, in simple English with Indian spelling. No hype, no long dashes, no exclamation marks.
- Every fact about them rests on website_text or the other facts, and every job we did on our_past_work. A problem is a guess and is worded as one.
- The numbered points say what they can do themselves. The line with [words](address) is our own booking page: that address stays exactly as it is.
- A follow-up goes in the same conversation, so its subject stays as it is unless a person asks for another one. It never repeats previous_emails, and never mentions that they did not answer.
- No phone number, email address, street address, other link or sign-off. No guilt, hurry, gift, or offer of something we have not made.`;

const hidden = (v) => (typeof v === 'string' ? hide(v) : Array.isArray(v) ? v.map(hidden) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, hidden(x)])) : v);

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
  // All that are due, also when fewer fit: the engine leaves out what it gave up today, and the others must still have their turn. One run takes at most five
  const followups = () => (live() ? [...backWith(b, 'followup').map(m => followRef(m.lead_key, numberOf(m.kind))), ...(room() ? followupsDue(b).map(r => followRef(r.lead_key, r.number)) : [])] : []);
  // Without a kind of business and without a website of their own there is nothing to write about, and no save would pass
  const canWrite = (l) => (!!l.category?.trim() || classifyWeb(l.website).kind === 'own') && !waitsFor(b, l);
  function firsts() {
    if (!live()) return []; const n = room(), plan = b.agents.planNow(RAJMUDRA);
    return [...backWith(b, 'first').map(m => firstRef(m.lead_key)), ...(n ? (plan ? fitting(plan, n + SPARE) : toWrite(b).filter(canWrite).take(n + SPARE)).map(l => firstRef(l.key)) : [])]; // some to spare, for the same reason
  }

  // The finds of toWrite() that fit the plan, best first. This runs in the app itself each minute, so it must be quick with thousands of finds: what is known without asking comes first, each find that
  // doesn't fit or can't be written to now is remembered for half an hour, and one look asks about so many new ones at most. The next look goes on with the others
  let out = { plan: null, until: 0, keys: new Set() };
  function fitting(plan, most) {
    if (!scoresOn(b)) return []; if (out.plan !== plan.id || b.now() >= out.until || out.until - b.now() > KEPT) out = { plan: plan.id, until: b.now() + KEPT, keys: new Set() };
    const groups = new Set(plan.lines.map(l => l.group)), areas = new Set(plan.lines.flatMap(l => l.areas).map(samePlace));
    const once = (fn) => { const had = new Map(); return (x) => { if (!had.has(x)) had.set(x, fn(x)); return had.get(x); }; }, groupOf = once(c => kindOf(c).group), placeOf = once(samePlace); // many have the same kind and area
    const elsewhere = (l) => { const at = placeOf(l.locality); return at && !areas.has(at) && `,${samePlace(l.address).replace(/ ?, ?/g, ',')},`.includes(`,${at},`); }; // its address names an area that isn't in the plan
    // What doesn't pass is put with the others that are out
    const pass = (list, ok) => list.filter(l => ok(l) || !out.keys.add(l.key)), fits = []; let looks = 0, part = [];
    const look = () => {
      const scores = labelsOf(b, part.map(l => l.key));
      for (const l of pass(part, x => scores.get(x.key).scores.some(s => s.brandId === RAJMUDRA && s.score >= plan.lowestScore))) { if (looks >= LOOKS || fits.length >= most) break; looks++; fits.push(...pass([l], x => fitsPlan(findFacts(b, x.key), plan))); }
      part = [];
    };
    for (const l of newFinds(b)) {
      if (out.keys.has(l.key) || !pass([l], x => groups.has(groupOf(x.category)) && !elsewhere(x)).length) continue;
      if (part.push(l) === LOOKS) look(); if (looks >= LOOKS || fits.length >= most) break;
    }
    if (part.length) look();
    // Who may be written to is only known to toWrite(). Asked by area it reads a few finds and not all, and it stops when it has named each of them. Their area stands in the find, so none is missed
    const places = [...new Set(fits.map(l => l.locality ?? ''))], few = places.length <= PLACES && !places.includes(''), may = new Set();
    for (const p of few ? places : ['']) { const wanted = new Set(fits.filter(l => !few || l.locality === p).map(l => l.key)); for (const l of toWrite(b, p)) { if (wanted.delete(l.key)) may.add(l.key); if (!wanted.size) break; } }
    return [...new Map(pass(fits, l => may.has(l.key) && canWrite(l)).reverse().map(l => [l.email.toLowerCase(), l])).values()].reverse(); // one for each address, the better one
  }
  const kind = (d, work) => ({ uses: {}, ...d, about: (ref) => { const r = readRef(ref) ?? {}; return who(r.id ? b.db.prepare('SELECT lead_key k FROM replies WHERE id=?').get(r.id)?.k : r.key); }, work: () => work().map(ref => ({ ref })) });

  // ---------- a draft ----------
  const proof = () => b.getSetting('proof', '');
  function read(draft) {
    const m = waiting(draft); if (!m) return null; const f = factsOf(b, m), find = findOf(b, m.lead_key), n = numberOf(m.kind), { customerId, leadKey } = who(m.lead_key);
    const facts = { ...(find && claude.about(find)), id: undefined, email_number: n, we_are: b.getSetting('identity', {}).legalName || '', our_services: b.getSetting('services', '') || 'Websites', our_past_work: proof() || 'None written down.', website_text: f.site || 'Nothing was read.', it_is_about: f.insight || '', points_rest_on: f.notes ?? [],
      ...(n > 1 && { previous_emails: earlier(b, m).map(e => `${e.subject}\n\n${e.body}`) }) };
    return { fields: wordsOf(m), facts: hidden(facts), rules: LETTER, customerId, leadKey, agent: m.agent, runId: m.agent_run };
  }
  // A phone number or address in an odd spelling, in the letter or in what a person asks for: the agent never gets that one
  const clean = (draft) => { const d = read(draft); return d && !secretIn(...Object.values(d.fields), b.agents.comments(TOOL, draft).find(c => ['waits', 'working'].includes(c.state))?.text) ? d : null; };
  const put = (m, words, d) => b.db.prepare(`UPDATE messages SET subject=?, body=?, analysis_id=?, agent=?, agent_run=?, edited=?, touched_at=COALESCE(touched_at,?), back_why=NULL, status='draft' WHERE id=?`).run(words.subject, words.body, d.analysis, d.agent ?? null, d.runId ?? null, d.edited, b.now(), m.id);

  // When the earlier words are still the agent's own, they say so again
  const firstWriter = (m, words, analysis) => { const f = factsOf(b, { analysis_id: analysis }), w = writerOf(f); return (f.rewrite ?? f.by)?.draft === m.id && isAgents({ agent: w.agent, ...words }, f) ? w : {}; };
  // A person puts the earlier text back, or takes that back. What it rests on and whether a person wrote it come back with it
  function earlierText(m, words, { agent, runId }) {
    const f = factsOf(b, m), again = runId != null && b.db.prepare(`SELECT id FROM analyses WHERE lead_key=? AND json_extract(facts_json,'$.rewrite.draft')=? AND json_extract(facts_json,'$.rewrite.before') IS ? ORDER BY id DESC`).get(m.lead_key, m.id, m.analysis_id);
    put(m, words, again ? { analysis: again.id, edited: 0, agent, runId } : f.rewrite?.draft === m.id ? { analysis: f.rewrite.before, edited: f.rewrite.edited, ...firstWriter(m, words, f.rewrite.before) } : { analysis: m.analysis_id, edited: 1 }); return { ok: true };
  }
  function save(draft, fields, task) {
    const m = waiting(draft); if (!m) return GONE; if (task.earlier) return earlierText(m, wordsOf(fields), task);
    const words = { subject: fields.subject.replace(/\s+/g, ' ').trim(), body: fields.body.replace(/\r\n?/g, '\n').trim() }, { versions, critique, alternate_subject, ...old } = factsOf(b, m);
    const wrong = wrongLetter(words, { lead: findOf(b, m.lead_key), known: [old.site, proof()].filter(Boolean).join('\n'), before: wordsOf(m), booking: b.getSetting('booking', ''), who: b.getSetting('identity', {}), studied: old.tier === 'personal' }); if (wrong) return quiet({ error: wrong }, fields);
    // The pointers are read from the new text, or are none, because the next follow-up must not say them twice
    const notes = pointersIn(words.body, old.notes), was = m.analysis_id && b.db.prepare('SELECT reason, status FROM analyses WHERE id=?').get(m.analysis_id);
    const facts = { ...old, notes, ending: notes.length ? 'three_pointers' : '', original: words, rewrite: { draft: m.id, before: m.analysis_id, edited: m.edited, agent: task.agent, run: task.runId } };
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
      read: clean,
      // Once. If it is wrong again, or a person has touched it, a person gets it with the reason
      wrong(draft, why) { const m = waiting(draft); if (m) b.db.prepare(`UPDATE messages SET back_why=? WHERE id=? AND status='draft' AND agent IS NOT NULL AND edited=0 AND touched_at IS NULL AND rewrites=0`).run(String(why).slice(0, 1000), m.id); },
    },
    results: (when) => results(b, when),
    rewrite: { read: clean, save, asks: true },
    rehearse(id, ref) {
      const r = readRef(ref); if (r?.kind !== id) return null; const reply = r.id ? b.db.prepare('SELECT lead_key, from_email FROM replies WHERE id=?').get(r.id) : null, key = r.key ?? reply?.lead_key, find = findOf(b, key);
      if (!find || !reachable(b, null, key)(key, reply?.from_email ?? find.email, find)) return null; // they said no, or are gone
      return r.id ? claude.rehearse.answer(r.id) : claude.rehearse[id](r.key, r.number);
    },
    earn: [], // nothing leaves without a person
  };
}
