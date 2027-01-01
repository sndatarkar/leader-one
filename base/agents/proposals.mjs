// What the Manager or an agent wants to change. The owner says yes or no once, and code carries a yes out.
import { startOfIndiaDay } from '../policy.mjs';
import { ask } from '../together.mjs';
import { managerOff, planNow } from './plans.mjs';
import { about, BLOCKED, findFree, isBlocked, MAY_REACH, notOwner } from './about.mjs';

const DAY = 86400_000, A_DAY = 2, REST = 30 * DAY, LETTERS = 20_000;
const KINDS = ['goal', 'plan', 'rule', 'test', 'freedom', 'specialist', 'step', 'note']; // note: a line for the notebook. The database has the same list
const show = (r) => ({ id: r.id, kind: r.kind, tool: r.tool, brandId: r.brand_id, topic: r.topic, content: JSON.parse(r.content_json), proof: JSON.parse(r.proof_json), customerId: r.customer_id, leadKey: r.lead_key, runId: r.run_id, state: r.state, madeAt: r.made_at, answeredAt: r.answered_at });
const own = (x) => x && typeof x === 'object' && !Array.isArray(x);

// tool: the agent it is about. topic: what it is about, from code and not from Claude, so the same thing is known again. Without one it is the content itself.
// { ok, id } or { error }
export function propose(b, { kind, tool, brandId = null, topic, content, proof = {}, customerId, leadKey, runId = null }) {
  if (!KINDS.includes(kind)) return { error: 'There is no proposal of this kind.' }; if (!own(content) || !own(proof)) throw new Error('a proposal needs its content and its proof as objects');
  if (kind === 'plan') content = { ...content, planId: planNow(b, brandId)?.id ?? null }; // the plan it is about. When another one is in force, a yes is refused
  const c = JSON.stringify(content), p = JSON.stringify(proof), t = String(topic ?? c).replace(/\s+/g, ' ').trim().toLowerCase(); if (!t) throw new Error('a proposal needs its topic'); if (c.length + p.length > LETTERS) return { error: 'This is too long for a proposal.' };
  return b.together(() => {
    const who = about(b, { customerId, leadKey }), now = b.now(), day = startOfIndiaDay(now); if (kind === 'step' && !who.customerId) return { error: 'A next step needs a customer.' }; if (isBlocked(b, who)) return BLOCKED;
    const before = ask(b, `SELECT state, answered_at FROM agent_proposals WHERE kind=?1 AND tool=?2 AND brand_id IS ?3 AND topic=?4 AND (customer_id=?5 OR lead_key=?6 OR (customer_id IS NULL AND lead_key IS NULL AND ?5 IS NULL AND ?6 IS NULL))`).all(kind, tool, brandId, t, who.customerId, who.leadKey);
    if (before.some(x => x.state === 'open')) return { error: 'This waits for an answer already.' }; if (before.some(x => x.state === 'no' && now - x.answered_at < REST)) return { error: 'The owner said no to this in the last 30 days.' };
    if (ask(b, 'SELECT COUNT(*) n FROM agent_proposals WHERE made_at>=? AND made_at<?').get(day, day + DAY).n >= A_DAY) return { error: `There were ${A_DAY} new proposals today already. Try again tomorrow.` };
    return { ok: true, id: Number(ask(b, 'INSERT INTO agent_proposals (kind,tool,brand_id,topic,content_json,proof_json,customer_id,lead_key,run_id,made_at) VALUES (?,?,?,?,?,?,?,?,?,?)').run(kind, tool, brandId, t, c, p, who.customerId, who.leadKey, runId, now).lastInsertRowid) };
  });
}
export const get = (b, id) => { const r = ask(b, 'SELECT * FROM agent_proposals WHERE id=?').get(Number(id) || 0); return r ? show(r) : null; };
// The Manager is off, so what it proposed rests until it is on again
const rests = (b, p) => p.tool === 'manager' && managerOff(b);
// What waits for the owner, oldest first
export const open = (b) => ask(b, `SELECT * FROM agent_proposals p WHERE p.state='open' AND ${MAY_REACH('p')} ORDER BY p.id`).all().filter(findFree(b)).filter(p => !rests(b, p)).map(show);

// carryOut(proposal) does what was proposed, in the same step. If it gives an { error } or breaks, the proposal stays open.
// An answer is final, so there is no Undo: the page asks first
export function answer(b, id, yes, user, carryOut) {
  const no = notOwner(b, user); if (no) return no; if (typeof yes !== 'boolean') return { error: 'Say yes or no.' }; if (yes && typeof carryOut !== 'function') throw new Error('a yes needs the code that carries it out');
  let bad = null; const NO = Symbol('no');
  try {
    return b.together(() => {
      const p = get(b, id); if (!p) return { error: "Can't find that proposal." }; if (p.state !== 'open') return { error: 'This was answered already.' }; if (rests(b, p)) return { error: 'Switch the Manager on first.' }; if (yes && isBlocked(b, p)) return BLOCKED;
      b.db.exec('SAVEPOINT answer');
      try {
        ask(b, 'UPDATE agent_proposals SET state=?, answered_by=?, answered_at=? WHERE id=?').run(yes ? 'yes' : 'no', user.id, b.now(), p.id); b.log({ userId: user.id, action: 'proposal answered', detail: { id: p.id, kind: p.kind, yes } });
        if (yes) { const r = carryOut(p); if (typeof r?.then === 'function') { r.then(null, () => {}); throw new Error('a proposal is carried out at once, never later'); } if (r?.error) { bad = r; throw NO; } }
        b.db.exec('RELEASE answer');
      } catch (e) { if (b.db.isTransaction) b.db.exec('ROLLBACK TO answer; RELEASE answer'); throw e; }
      return { ok: true, said: yes ? 'Approved' : 'Not now' };
    });
  } catch (e) { if (e !== NO) throw e; return { error: bad.error }; }
}
