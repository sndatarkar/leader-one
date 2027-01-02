// Quoter's agent: what waits for it, the emails it wrote, and writing one again after a comment. What the parts are: ARCHITECTURE.md, "The agent of a tool".
// It chooses items and writes questions. Every price comes from the price list, and the owner approves every quote. Nothing here approves, numbers or sends.
import { printOf } from '../../base/agents/checks.mjs';
import { RAJMUDRA } from '../../base/brands.mjs';
import { askWork, factsOf, heard, KEEP, wrongWords } from './claude.mjs';
import { fillWork } from './fill.mjs';
import { earlierMail, langOf, openMail, pricey, rowOf, stepFor, TEAM, writeMail } from './quotes.mjs';
import { askRef, fillRef, finder, sentBack, timeOf } from './written.mjs';

const GONE = { error: 'This email is not waiting any more. Leave it out.' }, idOf = (draft) => /^m(\d{1,15})$/.exec(draft)?.[1], words = ({ subject, body }) => ({ subject, body });
export function quoterAgent(b) {
  const noteOf = (q) => stepFor(b, q, 'quote_answer')?.note, known = ({ q, c }) => factsOf(b, q, c, noteOf(q), true), open = (draft) => openMail(b, idOf(draft)), fills = finder(b), asks = finder(b);
  const about = (q) => ({ customerId: q?.customer_id ?? null, leadKey: null, brandId: q?.brand_id ?? null }), stepOf = (ref) => { const s = b.next.get(/^quote:(\d{1,15})$/.exec(ref)?.[1], TEAM); return s && { customer_id: s.customerId, brand_id: s.brandId ?? RAJMUDRA }; };
  // A price stays with the people: an email that names one is never given to the agent
  function read(draft) { const x = open(draft); if (!x || pricey(b, x.q, x.c, `${x.m.subject}\n${x.m.body}`)) return null; const ours = x.m.by === 'claude'; return { fields: words(x.m), facts: known(x), rules: KEEP, customerId: x.q.customer_id, leadKey: null, agent: ours ? x.m.agent : null, runId: ours ? x.m.agent_run : null }; }
  function save(draft, fields, task) {
    const x = open(draft); if (!x) return GONE; if (task.earlier) return earlierMail(b, x.m, words(fields)); const at = { ...x, name: x.c.name, lang: langOf(x.c), shown: known(x) };
    for (const [k, v] of Object.entries(words(fields))) { if (k === 'subject' && v === x.m.subject) continue; const wrong = wrongWords(b, at, v, { inRun: true, again: Object.values(words(x.m)) }); if (wrong) return { error: `${k}: ${wrong}` }; }
    return writeMail(b, x.q.id, fields, task, true);
  }
  const wrote = () => b.db.prepare(`SELECT * FROM quote_mails WHERE state='draft' AND by='claude' AND agent IS NOT NULL ORDER BY id`).all();
  return {
    job: 'Fills in quotes from your price list, and asks about them. You approve each one',
    kinds: [
      { id: 'fill', says: ['quote to fill in', 'quotes to fill in'], most: 5, list: 'quotes_to_fill', uses: {}, saves: { save_quote_items: (a) => fillRef(a.id) }, about: (ref) => about(stepOf(ref)), work: () => fillWork(b, fills).map(ref => ({ ref })) },
      { id: 'ask', says: ['quote to ask about', 'quotes to ask about'], most: 5, list: 'quotes_to_follow', uses: {}, saves: { save_quote_followup: (a) => { const q = rowOf(b, a.id); return q && askRef(q.id, timeOf(b, { quote_id: q.id, id: Number.MAX_SAFE_INTEGER })); } }, about: (ref) => about(rowOf(b, /^ask:(\d{1,15}):\d+$/.exec(ref)?.[1])), work: () => askWork(b, asks).map(ref => ({ ref })) },
    ],
    drafts: {
      unchecked: () => wrote().map(m => ({ draft: `m${m.id}`, print: printOf(words(m)) })), read,
      // Once. If it is wrong again, or a person has touched it, a person gets it with the reason
      wrong(draft, why) { const m = open(draft)?.m; if (m && m.state === 'draft' && m.by === 'claude' && m.agent && !m.touched_at && !sentBack(m)) b.db.prepare('UPDATE quote_mails SET back_why=? WHERE id=?').run(String(why).slice(0, 1000), m.id); },
    },
    rewrite: { read, save, hear: (text, draft) => heard(b, open(draft).q, text) },
    earn: [], // the owner approves every quote, ever
  };
}
