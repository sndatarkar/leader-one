// When an agent may start, without a database or a clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gathered, HOURS, inHours, mayStart, opensAt } from '../base/agents/rules.mjs';

const at = (s) => Date.parse(`${s}+05:30`), MINUTE = 60_000, NOON = at('2027-01-04T12:00:00'); // a Monday

test('hours: Monday to Saturday from 8:30 to 18:30 in India', () => {
  for (const [when, yes] of [['2027-01-04T08:29:59', false], ['2027-01-04T08:30:00', true], ['2027-01-04T18:29:59', true], ['2027-01-04T18:30:00', false], ['2027-01-09T12:00:00', true], ['2027-01-10T12:00:00', false], ['2027-01-04T00:00:00', false]]) assert.equal(inHours(at(when), HOURS), yes, when);
  assert.deepEqual(HOURS, { days: [1, 2, 3, 4, 5, 6], from: 510, to: 1110 }); assert.equal(inHours(at('2027-01-10T03:00:00'), 'always'), true); assert.equal(inHours(NOON), true); assert.equal(inHours(at('2027-01-10T12:00:00'), { days: [0], from: 720, to: 721 }), true);
});
test('when the hours open next', () => {
  for (const [now, next] of [['2027-01-04T07:00:00', '2027-01-04T08:30:00'], ['2027-01-04T18:30:00', '2027-01-05T08:30:00'], ['2027-01-09T19:00:00', '2027-01-11T08:30:00'], ['2027-01-10T12:00:00', '2027-01-11T08:30:00']]) assert.equal(opensAt(at(now), HOURS), at(next), now);
  assert.equal(opensAt(NOON, { days: [1], from: 510, to: 600 }), at('2027-01-11T08:30:00'), 'the same day, a week later');
});
test('gathered: the newest waits two minutes, or the oldest four', () => {
  assert.equal(gathered([], NOON), false); assert.equal(gathered([NOON - 119_999], NOON), false); assert.equal(gathered([NOON - 120_000], NOON), true);
  assert.equal(gathered([NOON - 200_000, NOON - 1000], NOON), false); const each = [0, 1, 2, 3, 4].map(m => NOON + m * MINUTE); // a new one every minute
  assert.equal(gathered(each.slice(0, 4), NOON + 3 * MINUTE), false); assert.equal(gathered(each, NOON + 4 * MINUTE), true);
});
test('why not, or null', () => {
  const ON = { on_at: 1, paused_at: null, runs_a_day: 12 }, may = (state = {}, d = {}) => mayStart({ state: { ...ON, ...state }, now: NOON, counts: { agent: 11, all: 59 }, limitedUntil: 0, ...d });
  assert.equal(may(), null); assert.equal(may({ on_at: null }), 'off'); assert.equal(may({ paused_at: 5 }), 'paused'); assert.equal(may({}, { now: at('2027-01-10T12:00:00') }), 'hours'); assert.equal(may({ hours: 'always' }, { now: at('2027-01-10T12:00:00') }), null);
  assert.equal(may({}, { counts: { agent: 12, all: 12 } }), 'agent-limit'); assert.equal(may({ runs_a_day: 30 }, { counts: { agent: 12, all: 12 } }), null); assert.equal(may({}, { counts: { agent: 0, all: 60 } }), 'day-limit');
  assert.equal(may({}, { limitedUntil: NOON + 1 }), 'plan-limit'); assert.equal(may({}, { limitedUntil: NOON }), null); assert.equal(may({}, { counts: undefined }), null, 'not counted yet');
});
