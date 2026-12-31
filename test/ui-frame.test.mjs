import test from 'node:test';
import assert from 'node:assert/strict';
import { newReplies, promisesDue, viewRows, viewFor, isDue, brandJobs, groupJobs, nextJob, tomorrow, afterToday } from '../base/ui/today.mjs';
import { tabName } from '../base/ui/tool.mjs';

const j = (id, group, more = {}) => ({ id, group, ...more });
const list = [j('a', 'late'), j('b', 'approve'), j('c', 'today'), j('d', 'later'), j('e', 'folded', { folded: 'Quiet ones' })];

test('grouping and counting', () => {
  assert.deepEqual(groupJobs(list).map(g => [g.label, g.jobs.length, g.folded]), [['Late', 1, false], ['Waiting for your approval', 1, false], ['Today', 1, false], ['Later', 1, true], ['Quiet ones', 1, true]]);
  assert.equal(list.filter(isDue).length, 3);
  const two = [j('x', 'today', { brandId: 1 }), j('y', 'today', { brandId: 2 }), j('z', 'today')];
  assert.deepEqual(brandJobs(two, 1).map(x => x.id), ['x', 'z']);
  assert.equal(brandJobs(two, 0).length, 3);
  assert.equal(brandJobs(two, 1, 'y').length, 3);
});

test('which job is next', () => {
  const without = id => list.filter(x => x.id !== id);
  assert.equal(nextJob(list, without('a'), 'a'), 'b');
  assert.equal(nextJob(list, without('c'), 'c'), 'a');
  assert.equal(nextJob(list, [j('b', 'later'), j('c', 'today')], 'b'), 'c');
  assert.equal(nextJob(list, [j('d', 'later')], 'a'), '');
  const shut = [j('a', 'later'), j('b', 'folded'), j('c', 'folded')];
  assert.equal(nextJob([j('a', 'folded'), ...shut.slice(1)], shut, 'a', true), 'b', 'folded calls go on with the next folded one');
  assert.equal(nextJob(list, shut, 'a'), '');
});

test('a tool\'s own views', () => {
  const views = [{ id: 'calendar' }, { id: 'money', owner: true }, { id: 'write', hidden: true, owner: true }];
  const ids = owner => viewRows(views, owner).map(v => v.id);
  assert.deepEqual(ids(true), ['calendar', 'money']);
  assert.deepEqual(ids(false), ['calendar']);
  const open = (sub, noJobs, owner = true) => viewFor(views, sub, owner, noJobs)?.id;
  assert.equal(open(''), undefined, 'nothing is open by itself');
  assert.equal(open('step-4'), undefined, 'a job is not a page');
  assert.equal(open('write'), 'write');
  assert.equal(open('money', false, false), 'money'); // named: the page then refuses it
  assert.equal(open('', true), 'calendar', 'a tool that never has work opens its first page');
  assert.equal(viewFor([views[1]], '', false, true), undefined);
  assert.equal(viewFor([{ id: 'sent', opens: true }], 'sent/m12', true)?.id, 'sent');
});

test('a promised call is said at its time, once, and only a promise', () => {
  const now = Date.parse('2026-12-29T15:00:00+05:30'), p = (id, min, d = {}) => ({ id, tool: 'caller', type: 'call', when: 'at', promised: true, brandId: 1, dueAt: now + min * 60_000, ...d });
  const jobs = [p('a', 0), p('b', 1), p('c', -14), p('d', -16), p('e', -5, { when: 'day', promised: false }), p('f', -5, { type: 'email' }), p('g', -5, { promised: false })], ids = (...x) => promisesDue(jobs, ...x).map(y => y.id);
  assert.deepEqual(ids(new Set(), now, 0), ['a', 'c'], 'also not an ordinary call that was moved to a time'); assert.deepEqual(ids(new Set(), now, 2), [], 'only of the brand that is chosen');
  assert.deepEqual(ids(new Set([`a ${now}`]), now, 0), ['c']); assert.deepEqual(ids(new Set([`a ${now - 1}`]), now, 0), ['a', 'c'], 'again when it was moved, because the time is part of the key');
});

test('move to later takes only a day after today, in India', () => {
  const now = Date.parse('2026-12-29T20:00:00Z'); // already the 30th in India
  assert.equal(tomorrow(now), '2026-12-31');
  assert.equal(afterToday('2026-12-30', now), false);
  assert.equal(afterToday('2026-12-31', now), true);
  assert.equal(afterToday('', now), false);
});

test('a reply that came is one that waits now and did not stand there before', () => {
  const r = (id, more) => ({ id, tool: 'mailer', type: 'reply', group: 'today', brandId: 1, ...more }), all = [r('reply-1'), r('reply-2'), r('reply-1', { tool: 'prospector', brandId: 2 }), r('reply-3', { group: 'folded', folded: 'Answers to your tests' }), { ...r('step-4'), type: 'call' }];
  const ids = (known, brand) => newReplies(all, new Set(known), brand).map(j => `${j.tool} ${j.id}`);
  assert.deepEqual(ids([], 0), ['mailer reply-1', 'mailer reply-2', 'prospector reply-1']);
  assert.deepEqual(ids(['/mailer/reply-1'], 0), ['mailer reply-2', 'prospector reply-1']);
  assert.deepEqual(ids(['/mailer/reply-1'], 1), ['mailer reply-2']);
});

test('the tab says where you are', () => {
  const views = [{ id: 'sent', name: 'Sent' }, { id: 'money', name: 'Money', owner: true }];
  assert.deepEqual(['', 'sent', 'reply-214', 'money'].map(sub => tabName('Mailer', views, sub, false)), ['Mailer', 'Sent, Mailer', 'Mailer', 'Mailer']);
  assert.equal(tabName('Mailer', views, 'money', true), 'Money, Mailer');
  assert.equal(tabName('Mailer', [{ id: 'sent', name: 'Sent', opens: true }], 'sent/m12', true), 'Sent, Mailer');
  assert.equal(tabName('Mailer', undefined, '', true), 'Mailer');
});
