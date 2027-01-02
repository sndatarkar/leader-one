// Prospector's agent: who it would write to, and writing an email again after a comment. What the parts are: ARCHITECTURE.md, "The agent of a tool".
// A person decided that each of them fits, and approves every email. Nothing here approves or sends, and what it knows stays in this tool: no results, and no draft for the checker.
import { hideAll } from '../../base/agents/actions.mjs';
import { MEETICULOUS } from '../../base/brands.mjs';
import { hideDetails } from '../../base/details.mjs';
import { dncCheck } from '../../base/dnc.mjs';
import { addWorkingDays } from '../../base/policy.mjs';
import { findingsOf, log, one } from '../../base/prospector-tables.mjs';
import { ask } from '../../base/together.mjs';
import { sentences, wrongs } from './claude.mjs';
import { emailsOf, mail, MOST, sequence, stopped, WAITS } from './emails.mjs';
import { FACTS, PITCHES, pitchOf } from './pitch.mjs';
import { basis, customerOf, fieldsOf, named, NAME, quiet, readRef, TOOL, workRef, wrongComment } from './written.mjs';

const SPARE = 50, LOOKS = 150, KEPT = 30 * 60_000; // see ready()
const GONE = { error: 'This email is not a draft any more. Leave it out.' };
const LETTER = `One email from Shubham, the founder of Meeticulous, to one independent professional in India who uses Calendly today. It reads like one person writing to another.
- ${NAME} stands where the app puts their first name, which you never get. Keep it there, and use no other field.
- Plain, short and kind, in simple English with Indian spelling.
- What it says about them rests on website_says. Only what is in facts may be said about Calendly and Meeticulous. Which Calendly plan they have is a guess, and is worded as one.
- Never make up what Shubham did, read, tried or saw, or who he knows.
- It never repeats previous_emails, and never mentions that they did not answer. No guilt and no criticism of their work.
- No link, email address, phone number or sign-off. The app adds the signature, the address and how to stop.`;

// Everyone who is due, follow-ups first, the longest due first. Not the Claude app's list: that one also offers Claude's own untouched drafts, which an agent running by itself would write again all day.
// It runs in the app itself each minute, so it must be quick with thousands of people: the database leaves out most, the last word is asked of so many at most, and who can't be written to is remembered for half an hour.
// More than one run takes, because the engine leaves out what it gave up today, and the others must still have their turn
const DUE = `SELECT p.id, p.grp, p.website, c.email, s.n, s.sent_at FROM prospects p JOIN prospect_contacts c ON c.prospect_id=p.id LEFT JOIN (SELECT prospect_id, COUNT(*) n, sent_at, MAX(number) FROM prospect_emails WHERE status='sent' GROUP BY prospect_id) s ON s.prospect_id=p.id
  WHERE p.decision='fits' AND p.grp IS NOT NULL AND p.ended IS NULL AND p.bounced_at IS NULL AND trim(COALESCE(c.first_name,''))<>'' AND p.id NOT IN (SELECT prospect_id FROM prospect_emails WHERE status<>'sent')
    AND p.id NOT IN (SELECT prospect_id FROM prospect_replies WHERE handled_at IS NULL AND label<>'auto' AND test=0)`;
export function dueToWrite(b, out = new Map()) {
  const now = b.now(), due = ask(b, DUE).all().map(r => ({ ...r, number: (r.n ?? 0) + 1, at: r.n ? addWorkingDays(r.sent_at, WAITS[r.n - 1] ?? 0) : Infinity })).filter(r => r.number <= MOST[r.grp] && (r.at === Infinity || now >= r.at)).sort((x, y) => (x.at === y.at ? x.id - y.id : x.at - y.at));
  const ready = [], no = dncCheck(b); let looks = 0;
  for (const { id, number, email, website } of due) {
    if (ready.length >= SPARE || looks >= LOOKS) break; const until = out.get(id); if (until > now && until <= now + KEPT) continue;
    looks++; const s = !no({ email, domain: website }) && sequence(b, one(b, id), now); if (s && s.state === 'write' && s.number === number) ready.push({ ref: workRef(id, number) }); else out.set(id, now + KEPT);
  }
  return ready;
}

export function prospectorAgent(b) {
  const out = new Map(), back = new Map(); // out: who can't be written to, until when. back: what stood there before a person put the earlier text back, for Undo, which lasts ten seconds
  const waiting = (draft) => { const id = /^e(\d{1,15})$/.exec(draft)?.[1], m = id && mail(b, id); return m?.status === 'draft' ? m : null; };
  // How many more emails may wait for a yes. Those nobody sees, because they answered or said no since, don't count
  const room = () => Math.max(0, b.agents.draftsADay(TOOL) - b.db.prepare(`SELECT prospect_id FROM prospect_emails WHERE status='draft' AND agent IS NOT NULL`).all().filter(m => sequence(b, one(b, m.prospect_id), b.now()).state === 'draft').length);

  // ---------- a draft ----------
  function read(draft) {
    const m = waiting(draft), p = m && one(b, m.prospect_id), customerId = m && customerOf(b, p.id); if (!customerId || stopped(b, p, b.now()) || !['draft', 'wait'].includes(sequence(b, p, b.now()).state)) return null;
    const { fields } = fieldsOf(b, m); if (!fields || wrongComment(b, m)) return null; const { insight, quotes = [] } = basis(m), { key } = pitchOf(p, findingsOf(b, p.id));
    const facts = { email_number: m.number, pitch: key, why_this_pitch: PITCHES[key].angle, facts: FACTS, it_is_about: insight || '', website_says: quotes.length ? quotes : 'Nothing was kept.', previous_emails: emailsOf(b, p.id).filter(e => e.status === 'sent' && e.body).map(e => before(e)).filter(Boolean) };
    return { fields, facts: hideAll(facts), rules: LETTER, customerId, leadKey: null, agent: m.agent, runId: m.agent_run };
  }
  const before = (e) => { const { fields } = fieldsOf(b, e); return fields ? hideDetails(`${fields.subject}\n\n${fields.body}`) : null; }; // one that holds a name we can't take out is not shown
  const put = (m, { subject, body }, d) => b.db.prepare(`UPDATE prospect_emails SET subject=?, body=?, claude_json=?, edited=?, agent=?, agent_run=? WHERE id=?`).run(named(b, m.prospect_id, subject), named(b, m.prospect_id, body), d.claude_json, d.edited, d.agent, d.agent_run, m.id);

  // A person puts the earlier text back, or takes that back. What it rests on, who wrote it and whether a person changed it come back with it
  function earlierText(m, fields, task) {
    const kept = back.get(m.id), { rewrite } = basis(m); back.delete(m.id);
    if (kept && task.runId != null && kept.agent_run === task.runId) put(m, fields, kept); else { back.set(m.id, m); put(m, fields, rewrite?.was ?? { claude_json: null, edited: 1, agent: null, agent_run: null }); }
    return { ok: true };
  }
  function save(draft, fields, task) {
    const m = waiting(draft); if (!m) return GONE; if (task.earlier) return earlierText(m, fields, task); const now = read(draft); if (!now) return GONE;
    const words = { subject: fields.subject.replace(/\s+/g, ' ').trim(), body: fields.body.replace(/\r\n?/g, '\n').trim() }, p = one(b, m.prospect_id), old = basis(m), asked = b.agents.comments(TOOL, draft)[0]?.text ?? ''; if (!words.subject || !words.body) return { error: 'Write a subject and a message.' };
    if (words.subject.length > 300 || words.body.length > 10_000) return { error: 'This is too long.' };
    // What a person typed or asked for is no invention of Claude's, so a number from there is known, and a sentence that stood there may stay
    const known = [...(old.quotes ?? []), now.fields.subject, now.fields.body, asked].join('\n'), key = pitchOf(p, findingsOf(b, p.id)).key, stood = new Set(wrongs(now.fields, m.number, key, known, true)), wrong = wrongs(words, m.number, key, known, true).find(x => !stood.has(x)); if (wrong) return quiet({ error: wrong });
    const had = new Set(now.facts.previous_emails.flatMap(sentences)), own = new Set(sentences(now.fields.body)), again = sentences(words.body).find(x => had.has(x) && !own.has(x)); if (again) return quiet({ error: `They already received this sentence: "${again}"` });
    const { rewrite, ...rests } = old, was = { claude_json: m.claude_json && JSON.stringify(rewrite ? { ...rests, rewrite: { agent: rewrite.agent, run: rewrite.run } } : rests), edited: m.edited, agent: m.agent, agent_run: m.agent_run }; // only the last text can be put back
    put(m, words, { claude_json: JSON.stringify({ pitch: key, insight: '', quotes: [], why: '', ...rests, critique: '', versions: [], original: words, rewrite: { agent: task.agent, run: task.runId, was } }), edited: 0, agent: task.agent, agent_run: task.runId });
    log(b, null, 'draft written again by Claude', p.id, { number: m.number }); return { ok: true };
  }

  return {
    job: 'Writes to the people you chose. You approve each email',
    kinds: [{ id: 'prospect', says: ['email to write', 'emails to write'], most: 3, drafts: true, // three: it reads each website slowly and politely, and what it read is only in the memory of that run
      list: 'prospects_to_write', uses: { read_prospect: ({ id }) => { const p = one(b, id); return p && workRef(p.id, sequence(b, p, b.now()).number); } }, saves: { save_prospect_email: (a) => workRef(a.id, a.email_number) },
      about: (ref) => ({ customerId: customerOf(b, readRef(ref)?.id), leadKey: null, brandId: MEETICULOUS }), work: () => (room() ? dueToWrite(b, out) : []) }],
    rewrite: { read, save },
    earn: [], // nothing leaves without a person
  };
}
