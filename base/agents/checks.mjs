// What the second agent said about a draft. A verdict holds for exactly the words it was given for, and is never changed.
import crypto from 'node:crypto';
import { closedTo } from '../access.mjs';
import { hidePeople, tidy } from '../text.mjs';
import { ask } from '../together.mjs';
import { about } from './about.mjs';
import { FEW, QUICK } from './decisions.mjs';
import { isRunning } from './runs.mjs';

const MOST = 10, DAYS = 30, LATELY = 10;
const parts = (w) => Object.entries(typeof w === 'string' ? { text: w } : w ?? {}).map(([k, v]) => [k, String(v ?? '')]).sort(([x], [y]) => (x < y ? -1 : 1));
// The fingerprint of a draft: a text, or its fields, such as { subject, body }. A tool's unchecked() gives the same
export const printOf = (w) => crypto.createHash('sha256').update(JSON.stringify(parts(w))).digest('hex');
// wrong: [{ quote, why }], each quote copied from the draft. { ok } or { error } for Claude
export function save(b, runId, { tool, draft, words, holds, wrong = [], customerId, leadKey }) {
  const texts = parts(words).map(([, v]) => v), list = Array.isArray(wrong) ? wrong : null; if (!texts.some(Boolean)) throw new Error('a check needs the words it is about');
  if (typeof holds !== 'boolean') return { error: 'Say whether it holds: true or false.' }; if (!list || list.length > MOST) return { error: `Give wrong as a list of at most ${MOST}.` };
  if (holds && list.length) return { error: 'It either holds, or something is wrong. Not both.' }; if (!holds && !list.length) return { error: 'Say what is wrong, with the words from the draft.' };
  const clean = []; for (const w of list) { const quote = typeof w?.quote === 'string' ? w.quote.trim() : '', why = hidePeople(tidy(w?.why, 300)); if (!quote || !texts.some(t => t.includes(quote))) return { error: 'Copy each quote word for word from the draft.' }; if (!why) return { error: 'Say why each quote is wrong.' }; clean.push({ quote, why }); }
  return b.together(() => {
    if (!isRunning(b, runId)) return { error: 'This run is over.' }; const print = printOf(words); if (verdict(b, { tool, draft, words })) return { error: 'These words were checked already.' };
    const who = about(b, { customerId, leadKey }); ask(b, 'INSERT INTO agent_checks (tool,draft,print,holds,wrong_json,run_id,customer_id,lead_key,at) VALUES (?,?,?,?,?,?,?,?,?)').run(tool, draft, print, holds ? 1 : 0, JSON.stringify(clean), runId, who.customerId, who.leadKey, b.now()); return { ok: true };
  });
}
// { holds, wrong, at, runId }, or null: not checked yet with these words
export function verdict(b, { tool, draft, words }) { const r = ask(b, 'SELECT * FROM agent_checks WHERE tool=? AND draft=? AND print=?').get(tool, draft, printOf(words)); return r ? { holds: !!r.holds, wrong: JSON.parse(r.wrong_json), at: r.at, runId: r.run_id } : null; }

// For the owner: what it read and found in the last days, newest first, and what people did with a draft after its last verdict. Without the tools and the customers that this owner may not see.
// Only what is known to be about the same words. So these don't count: sent back to its writer, written again after a comment, tests, skipped because of the customer, and approved without reading.
// read and wrong: how many drafts. { days, read, wrong, lately: [{ tool, name, customerId, at, again, wrong }], after: { held, wrong } }, each { same, changed, skipped }. again: it was wrong for the second time
export function checked(b, user) {
  const shut = JSON.stringify(closedTo(b.db, user)), OPEN = 'tool NOT IN (SELECT value FROM json_each(?))', from = b.now() - DAYS * 86400_000, n = ask(b, `SELECT COUNT(DISTINCT tool||char(32)||draft) read, COUNT(DISTINCT CASE WHEN holds=0 THEN tool||char(32)||draft END) wrong FROM agent_checks WHERE at>=? AND ${OPEN}`).get(from, shut), none = () => ({ same: 0, changed: 0, skipped: 0 }), after = { held: none(), wrong: none() };
  const lately = ask(b, `SELECT c.*, (SELECT name FROM gmaps_leads WHERE key=c.lead_key) find, EXISTS (SELECT 1 FROM agent_checks x WHERE x.tool=c.tool AND x.draft=c.draft AND x.holds=0 AND x.id<c.id) again FROM agent_checks c WHERE c.holds=0 AND c.at>=? AND c.${OPEN} ORDER BY c.id DESC`).all(from, shut)
    .filter(c => !c.customer_id || b.customers.get(c.customer_id, user) || !b.customers.get(c.customer_id, null)).slice(0, LATELY)
    .map(c => { const who = c.customer_id ? b.customers.get(c.customer_id, user) : null; return { tool: c.tool, name: who?.name ?? (c.customer_id ? null : c.find), customerId: who?.id ?? null, at: c.at, again: !!c.again, wrong: JSON.parse(c.wrong_json) }; });
  for (const d of ask(b, `SELECT d.result, c.holds FROM agent_decisions d JOIN agent_checks c ON c.id=(SELECT MAX(id) FROM agent_checks WHERE tool=d.tool AND draft=d.draft AND at<=d.decided_at)
    WHERE d.test=0 AND d.decided_at>=? AND d.${OPEN} AND CASE WHEN d.result='skipped' THEN d.reason<>'customer' ELSE d.share>${FEW} OR COALESCE(d.seconds,0)>=${QUICK} END
      AND (c.holds=1 OR (SELECT COUNT(*) FROM agent_checks WHERE tool=d.tool AND draft=d.draft AND holds=0)>1)
      AND NOT EXISTS (SELECT 1 FROM agent_comments m WHERE m.tool=d.tool AND m.ref=d.draft AND ((m.done_how='written' AND m.done_at>=c.at) OR m.put_back_at>=c.at))`).all(from, shut)) after[d.holds ? 'held' : 'wrong'][d.result === 'approved' ? 'same' : d.result]++;
  return { days: DAYS, ...n, lately, after };
}
