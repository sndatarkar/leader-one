import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, oldAddress } from '../base/ui/frame.mjs';
import { viewRows, viewFor, isDue, brandJobs, groupJobs, nextJob, tomorrow, afterToday } from '../base/ui/today.mjs';

test('addresses', () => {
  assert.deepEqual(parse(''), { page: 'today', sub: '' });
  assert.deepEqual(parse('#nonsense/3'), { page: 'today', sub: '' });
  assert.deepEqual(parse('#customers/12'), { page: 'customers', sub: '12' });
  assert.deepEqual(parse('#settings/people'), { page: 'settings', sub: 'people' });
  assert.deepEqual(parse('#caller/a%20b'), { page: 'caller', sub: 'a b' });
  assert.deepEqual(parse('#today/%'), { page: 'today', sub: '%' });
  assert.equal(parse('#adder', ['adder']).page, 'adder');
});

test('old addresses', () => {
  assert.equal(oldAddress('#dashboard'), '#today');
  assert.equal(oldAddress('#people'), '#settings/people');
  assert.equal(oldAddress('#prospects-import'), '/old#prospects-import');
  assert.equal(oldAddress('#poster-week'), '#poster/calendar');
  assert.equal(oldAddress('#poster-posted'), '#poster/results');
  assert.equal(oldAddress('#poster-settings'), '#settings/poster');
  for (const [was, to] of [['emails', '#mailer'], ['replies', '#mailer'], ['mail-settings', '#settings/mailer']]) assert.equal(oldAddress(was), to);
  assert.equal(oldAddress('#poster/calendar'), null);
  assert.equal(oldAddress('#poster'), null);
  assert.equal(oldAddress('#today'), null);
});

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
  const open = (sub, job, small, owner = true) => viewFor(views, sub, owner, job, small)?.id;
  assert.equal(open('', undefined, false), 'calendar'); // wide, nothing waits
  assert.equal(open('', j('a', 'late'), false), undefined);
  assert.equal(open('', undefined, true), undefined); // a phone shows the list only
  assert.equal(open('write', undefined, true), 'write');
  assert.equal(open('money', undefined, false, false), 'money'); // named: the page then refuses it
  assert.equal(viewFor([views[1]], '', false, undefined, false), undefined);
});

test('move to later takes only a day after today, in India', () => {
  const now = Date.parse('2026-12-29T20:00:00Z'); // already the 30th in India
  assert.equal(tomorrow(now), '2026-12-31');
  assert.equal(afterToday('2026-12-30', now), false);
  assert.equal(afterToday('2026-12-31', now), true);
  assert.equal(afterToday('', now), false);
});
