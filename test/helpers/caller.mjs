// Caller in an office with invented customers: what the tests of the list, the results and the pace share.
import assert from 'node:assert/strict';
import { allTools, makeTools } from '../../base/tools.mjs';
import { makeOffice, RAJ } from './base.mjs';

export const { found, all: TOOLS } = await allTools(), DAY = 86_400_000, at = (s) => Date.parse(s + '+05:30');
// Wednesday 23 December 2026, 11:30 in India
export function office(only = found) {
  const w = makeOffice(), said = [], tools = makeTools({ O: w.O, found: only, now: w.clock.now, log: (...a) => said.push(a.join(' ')) }), b = tools.base; let n = 0;
  const ask = async (as, method, p, body = {}) => { const r = await tools.answer(as, method, new URL('http://localhost/api/caller' + p), async () => JSON.stringify(body)); return [r.code, r.data]; };
  const person = (d = {}) => { n++; return w.add({ name: `Sample Clinic ${n}`, phone: `90000 ${20000 + n}`, email: `hello@sample${n}.example.com`, ...d }).id; };
  const call = (id, d = {}) => { const r = b.next.add({ type: 'call', customerId: id, brandId: RAJ, dueAt: w.clock.t, when: 'day', line: 'Wants a website', fill: { why: 'They asked us to call' }, user: w.owner, ...d }); assert.ok(r.id, r.error); return r.id; };
  const save = (step, d, as = w.gita) => ask(as, 'POST', `/jobs/${step}/result`, d), jobs = (as = w.gita) => tools.today(as).filter(j => j.tool === 'caller');
  const steps = (id) => b.next.open({ user: w.owner }).filter(s => s.customerId === id), status = (id, brand = RAJ) => b.customers.get(id, w.owner).brands[brand];
  const lines = (id) => b.history.of(id, w.owner).filter(h => h.what === 'call').map(h => h.text);
  const press = (step, contactId, as = w.gita) => ask(as, 'POST', `/jobs/${step}/dial`, { contactId });
  return { ...w, b, tools, ask, person, call, press, save, jobs, steps, status, lines, said };
}
