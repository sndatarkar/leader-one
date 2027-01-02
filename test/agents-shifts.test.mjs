// Agents that work in shifts: when one is open, what it used, and that each belongs to one brand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nextShift, shiftNow, wrongShifts } from '../base/agents/rules.mjs';
import { OFFLINE, usedBetween } from '../base/agents/runs.mjs';
import { makeOffice } from './helpers/base.mjs';

const DAY = 86400_000, WED = Date.parse('2027-01-05T18:30:00Z'), at = (h, m = 0, day = 0) => WED + day * DAY + (h * 60 + m) * 60_000; // Wednesday 6 January, 0:00 in India
const LIST = [{ brandId: 2, days: [0, 3, 4, 5, 6], from: 600, to: 750, runs: 8, checks: 3 }, { brandId: 1, days: [0, 3, 4, 5, 6], from: 900, to: 1050, runs: 8, checks: 3 }];

// ---------- the rules ----------
test('which shift is open, and until when a run may start', () => {
  assert.equal(shiftNow(LIST, at(9, 59)), null);
  assert.deepEqual(shiftNow(LIST, at(10)), { ...LIST[0], start: at(10), end: at(12, 30), mayStart: true });
  assert.equal(shiftNow(LIST, at(12, 15) - 1).mayStart, true); assert.equal(shiftNow(LIST, at(12, 15)).mayStart, false);
  assert.equal(shiftNow(LIST, at(12, 30)), null); assert.equal(shiftNow(LIST, at(15)).brandId, 1);
  for (const day of [5, 6]) assert.equal(shiftNow(LIST, at(11, 0, day)), null, 'Monday and Tuesday');
  assert.equal(shiftNow(LIST, at(11, 0, 4)).brandId, 2, 'Sunday'); assert.equal(shiftNow([], at(11)), null);
});
test('which shift comes next', () => {
  assert.equal(nextShift(LIST, at(9)).start, at(10)); assert.equal(nextShift(LIST, at(10)).start, at(15), 'the one that is open began already'); assert.equal(nextShift(LIST, at(18)).start, at(10, 0, 1));
  assert.deepEqual(nextShift(LIST, at(18, 0, 4)), { ...LIST[0], start: at(10, 0, 7), end: at(12, 30, 7) }, 'from Sunday evening to Wednesday'); assert.equal(nextShift([], at(10)), null);
  assert.equal(nextShift([{ ...LIST[0], days: [3] }], at(10)).start, at(10, 0, 7), 'once a week');
  assert.equal(nextShift([...LIST].reverse(), at(9)).brandId, 2, 'by time, not by their order');
});
test('what is wrong with shifts', () => {
  assert.equal(wrongShifts(LIST), null); assert.equal(wrongShifts([]), null);
  for (const [bad, re] of [[null, /list/], [[null], /brand/], [[{ ...LIST[0], brandId: 'x' }], /brand/], [[{ ...LIST[0], days: [7] }], /days/], [[{ ...LIST[0], days: [] }], /days/], [[{ ...LIST[0], to: 615 }], /30 minutes/], [[{ ...LIST[0], runs: 0 }], /runs/], [[{ ...LIST[0], checks: 31 }], /checks/], [[LIST[0], { ...LIST[1], from: 740 }], /same time/]]) assert.match(wrongShifts(bad), re);
  assert.equal(wrongShifts([LIST[0], { ...LIST[1], from: 750, to: 900 }]), null, 'one right after the other');
  assert.equal(wrongShifts([LIST[0], { ...LIST[1], days: [1], from: 600, to: 750 }]), null, 'the same hours on other days');
});

// ---------- what was used ----------
test('what a shift used', () => {
  const { b, db } = makeOffice(), run = (kind, started, { tool = 'shifter', state = 'done', error = null, tokens = 100 } = {}) => db.prepare('INSERT INTO agent_runs (lane,tool,kind,state,started_at,ended_at,error,tokens) VALUES (?,?,?,?,?,?,?,?)').run('work', tool, kind, state, started, started + 1, error, tokens);
  assert.deepEqual(usedBetween(b, 'shifter', at(10), at(12, 30)), { kinds: {}, runs: 0, tokens: 0 });
  run('find', at(10)); run('find', at(11)); run('find', at(12), { state: 'failed', tokens: null }); run('check', at(11, 30));
  run('find', at(10) - 1); run('find', at(12, 30)); run('find', at(11, 5), { state: 'stopped', error: OFFLINE }); run('find', at(11, 10), { tool: 'writer' });
  assert.deepEqual(usedBetween(b, 'shifter', at(10), at(12, 30)), { kinds: { find: 3, check: 1 }, runs: 4, tokens: 300 });
});
test('the history knows what is online and what was fixed on a website, without a customer', () => {
  const { b, owner } = makeOffice(); for (const what of ['content', 'site_fix']) assert.ok(b.history.add({ brandId: 2, tool: 'creater', what, text: 'Sample page', user: owner }).id);
  const n = JSON.stringify(b.history.count({ from: 0, to: b.now() + 1, brandId: 2, user: owner })); assert.match(n, /content/); assert.match(n, /site_fix/); assert.doesNotMatch(JSON.stringify(b.history.count({ from: 0, to: b.now() + 1, brandId: 1, user: owner })), /site_fix/);
});
