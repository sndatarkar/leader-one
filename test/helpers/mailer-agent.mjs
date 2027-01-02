// A reply that waits, and a run of Mailer's agent that may answer it. Nothing here starts Claude.
import assert from 'node:assert/strict';
import { claim, end } from '../../base/agents/runs.mjs';
import { allTools, makeTools } from '../../base/tools.mjs';
import { mailOffice } from './mail.mjs';

const MIN = 60_000, DAY = 86_400_000, only = (await allTools()).found.filter(f => f.id === 'mailer');
export const good = (r) => { assert.equal(r.error, undefined, r.error); return r; }, fails = (r, re) => assert.match(r?.error ?? 'no error', re);
export const ANSWER = { answer_needed: true, language: 'en', text: 'Thank you for writing. May I call you to hear what you need?' };

export function replyOffice(d = {}) {
  const w = mailOffice(d); let n = 0;
  // somebody who got an email three days ago and answered a minute ago. more: of the find, and what the reply has besides
  const replied = (body = 'What does it cost?', { lead = {}, ...more } = {}) => {
    const key = w.lead({ outreach_status: 'replied', name: `Sample Dental ${++n}`, ...lead }), x = { subject: 'Re: Hi', received_at: w.clock.t - MIN, label: 'unsure', test: 0, ...more }; w.message(key, { sent_at: w.clock.t - 3 * DAY }); w.b.customers.fill();
    const id = Number(w.db.prepare(`INSERT INTO replies (lead_key,message_id,from_email,body,history_id,${Object.keys(x)}) VALUES (?,?,(SELECT email FROM gmaps_leads WHERE key=?),?,0,${Object.keys(x).map(() => '?')})`).run(key, `<r${n}@x>`, key, body, ...Object.values(x)).lastInsertRowid);
    return { key, id, customer: w.of('leader', key) };
  };
  const run = (r) => { const going = claim(w.b, { tool: 'mailer', kind: 'answer', lane: 'work', refs: [`reply:${r.id}`] }); assert.ok(going, 'a run is going'); const c = makeTools({ O: w.O, found: only, now: w.clock.now, outside: {}, log() {}, run: going.id }).claude; return { call: (name, args) => c.call(name, args), stop: () => end(w.b, going.id, { state: 'done' }) }; };
  // what the agent says about a reply
  const says = async (r, d) => { const x = run(r), y = await x.call('save_answer', { id: r.id, ...d }); x.stop(); return y; };
  const open = (r, as) => w.post(`/jobs/reply-${r.id}/open`, {}, as), steps = () => w.b.next.open({ user: w.gita });
  return { ...w, replied, run, says, open, steps };
}
