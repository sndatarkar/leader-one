import assert from 'node:assert/strict';
import test from 'node:test';
import { evening, isTime, morning, nextAt, START, summary } from '../tools/reminder/rules.mjs';

const at = (s) => Date.parse(`2026-12-${s}+05:30`), NOW = at('21T18:30'), job = (type, group, d = {}) => ({ type, group, count: 1, name: null, dueAt: NOW, when: 'day', ...d }), h = (id, state, fix = null) => ({ id, name: id, state, fix });
const say = (d) => evening({ jobs: [], health: [], told: [], now: NOW, name: 'Socket', ...d });

test('things are counted by kind, and at most three of a kind get their names', () => {
  assert.equal(summary([job('call', 'late', { name: 'Demo Gym' })]), '1 call (Demo Gym)'); assert.equal(summary([job('post', 'approve', { count: 3 }), job('quote', 'approve', { name: 'Sample Clinic' })]), '3 posts, 1 quote (Sample Clinic)');
  assert.equal(summary(Array.from({ length: 4 }, () => job('email', 'today', { name: 'Demo' }))), '4 emails'); assert.equal(summary([job('email', 'today', { name: 'Demo' }), job('email', 'today')]), '2 emails'); assert.equal(summary([job('constructor', 'today')]), '1 other step');
  assert.equal(summary([job('proposal', 'approve'), job('proposal', 'approve'), job('plan', 'today'), job('ask', 'today', { name: 'Demo Gym' })]), '2 proposals, 1 goal or plan to set, 1 question from an agent (Demo Gym)');
  assert.match(summary(['call', 'email', 'reply', 'sample', 'quote', 'invoice', 'post'].map(t => job(t, 'today'))), /, 3 more$/);
});
test('the evening message says what is late, what waits for a yes, what is open, and tomorrow', () => {
  const m = say({ jobs: [job('call', 'late'), job('post', 'approve', { count: 2 }), job('sample', 'today'), job('call', 'later', { dueAt: at('22T10:00'), name: 'Demo Gym' }), job('call', 'later', { dueAt: at('23T10:00') })], health: [h('X', 'works'), h('Docker', 'broken', 'Open Docker.')] });
  assert.equal(m.subject, 'Socket needs you: 5 things'); assert.deepEqual(m.text.split('\n'), ['Late: 1 call.', 'Waiting for your approval: 2 posts.', 'Still open today: 1 sample.', 'Tomorrow: 1 call (Demo Gym).', 'Not working: Docker. Open Docker.', 'Working: X.']);
});
test('nothing to do is one line, and what was not checked is never called fine', () => {
  assert.deepEqual(say({ health: [h('X', 'works')] }), { subject: 'Socket: nothing waits for you', text: 'Nothing waits for you.' });
  const m = say({ health: [h('X', 'works'), h('Backup', 'not checked')] }); assert.match(m.subject, /not everything was checked/); assert.match(m.text, /Not checked: Backup/); assert.match(m.text, /Working: X/);
});
test('a fault that is over is told as working again, and twenty faults still fit in 12 lines', () => {
  assert.match(say({ health: [h('X', 'works')], told: ['X'] }).text, /Working again: X\.$/); assert.doesNotMatch(say({ health: [h('X', 'broken')], told: ['X'] }).text, /again/);
  const all = say({ jobs: [job('call', 'late'), job('call', 'approve'), job('call', 'today'), job('call', 'later', { dueAt: at('22T10:00') })], health: [...Array.from({ length: 20 }, (_, i) => h(`f${i}`, 'broken')), h('a', 'not checked'), h('b', 'works'), h('c', 'works')], told: ['b'] }).text.split('\n'); assert.equal(all.length, 12); assert.match(all.join('\n'), /And 16 more that don't work/);
});
test("the tools' own lines come last, and go first when there is no room", () => {
  const team = ['Goal: 3 of 5 new clients.', 'Left by themselves today: 12.', '2 proposals wait.'], health = (n) => Array.from({ length: n }, (_, i) => ({ id: `h${i}`, name: `Sample ${i}`, state: 'broken', fix: null }));
  assert.deepEqual(say({ team }).text.split('\n'), ['Nothing waits for you.', ...team]); assert.equal(say({ team }).subject, say({}).subject); const full = say({ team, health: health(10) }).text.split('\n'); assert.equal(full.length, 12); assert.equal(full.at(-1), team[0]); assert.equal(say({ team, health: health(20) }).text, say({ health: health(20) }).text);
});
test('the morning message is only for what has a time before noon', () => {
  const m = (jobs, now = at('21T09:00')) => morning({ jobs, now, name: 'Socket' }); assert.equal(m([job('call', 'today', { dueAt: at('21T09:00') })]), null); assert.equal(m([job('call', 'today', { when: 'at', dueAt: at('21T12:00') })]), null);
  assert.equal(m([job('call', 'today', { when: 'after', dueAt: at('21T11:00') }), job('call', 'today', { when: 'at', dueAt: at('21T10:30'), name: 'Demo Gym' })]).text, 'Before noon today:\n10:30: call (Demo Gym)\nAfter 11:00: call');
});
test('a message goes at its time, late when the PC was off, and never after 23:00', () => {
  const is = (t, s = START, kind = 'evening') => isTime(s, kind, at(t)); assert.deepEqual(['21T18:29', '21T18:30', '21T22:59', '21T23:00'].map(t => is(t)), [false, true, true, false]); assert.equal(is('21T19:00', { ...START, on: false }), false); assert.equal(is('21T19:00', { ...START, days: [0] }), false); assert.equal(is('20T19:00', { ...START, days: [0] }), true);
  assert.deepEqual(['21T08:59', '21T09:00', '21T12:00'].map(t => is(t, START, 'morning')), [false, true, false]); assert.equal(is('21T09:00', { ...START, morning: '' }, 'morning'), false);
  assert.equal(nextAt(START, at('21T10:00'), false), at('21T18:30')); assert.equal(nextAt(START, at('21T19:00'), true), at('22T18:30')); assert.equal(nextAt({ ...START, days: [0] }, at('21T10:00'), false), at('27T18:30')); assert.equal(nextAt({ ...START, on: false }, NOW, false), null);
});
