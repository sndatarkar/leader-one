// What the second agent said about a draft. A verdict holds for exactly the words it was given for, and is never changed.
import crypto from 'node:crypto';
import { hidePeople, tidy } from '../text.mjs';
import { ask } from '../together.mjs';
import { about } from './about.mjs';
import { isRunning } from './runs.mjs';

const MOST = 10;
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
