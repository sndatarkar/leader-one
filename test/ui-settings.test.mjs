// The words and choices of Settings and first-time setup. No browser and no server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partsFor, partFor, toolRow, peopleHtml, neverHtml, backupLine, backupHtml, connectHtml, brandsHtml, toolParts } from '../base/ui/settings.mjs';
import { stepHtml, firstCustomers } from '../base/ui/setup.mjs';

const BAD = '<img src=x onerror=alert(1)>', AT = Date.parse('2026-12-29T16:30:00+05:30');

test('the owner sees every part, a team member only Look', () => {
  assert.deepEqual(partsFor(true).map(p => p[0]), ['tools', 'brands', 'people', 'never', 'connect', 'backup', 'look']);
  assert.deepEqual(partsFor(false).map(p => p[0]), ['look']);
  assert.equal(partFor('', true), 'tools');
  assert.equal(partFor('', false), 'look');
  assert.equal(partFor('nothing', false), 'look');
  assert.equal(partFor('people', false), null);
});

test('a tool\'s own settings are the owner\'s, and a broken screen costs only its part', async t => {
  t.mock.method(console, 'error', () => {});
  const tools = ['poster', 'broken', 'plain', 'off', 'aged'].map(id => ({ id, name: id, on: id !== 'off', old: id === 'aged' }));
  const more = await toolParts(tools, async id => {
    if (id === 'broken') throw new Error('no');
    return { default: id === 'plain' ? {} : { settings: { line: 'L', show() {} } } };
  });
  assert.deepEqual(more.map(p => p[0]), ['poster']);
  assert.equal(partFor('poster', true, more), 'poster');
  assert.equal(partFor('poster', false, more), null);
  assert.equal(partsFor(false, more).length, 1);
  assert.match(connectHtml([{ id: 'poster', old: false }]), /#settings\/poster/);
  assert.match(connectHtml([{ id: 'poster', old: true }]), /\/old#poster-settings/);
});

test('an old tool has no switch', () => {
  const t = { id: 'mailer', name: 'Mailer', job: 'Writes emails', on: true, old: true };
  assert.doesNotMatch(toolRow(t), /role="switch"/);
  assert.match(toolRow(t), /once it has moved/);
  assert.match(toolRow({ ...t, old: false, why: BAD }), /role="switch"/);
  assert.match(toolRow({ ...t, old: false, why: BAD }), /Couldn't start[\s\S]*<details>/);
});

test('people are worded for the person reading', () => {
  const html = peopleHtml([{ id: 1, username: 'olive', name: 'Demo Olive', role: 'owner', active: true, prospects: true }, { id: 2, username: 'tara', name: BAD, role: 'gtm_engineer', active: false, prospects: false }], 1);
  assert.match(html, /Demo Olive \(You\)/);
  assert.match(html, /Owner\./);
  assert.match(html, /Team member\. Username tara\. Login off\./);
  assert.doesNotMatch(html, /GTM Engineer|<img/);
  assert.equal(html.match(/data-a="active"/g).length, 1); // never your own login
});

test('backups are worded, with a failure never shown as success', () => {
  assert.equal(backupLine(null, 'Saved', 'No backup yet.'), 'No backup yet.');
  assert.match(backupLine({ ok: true, at: AT }, 'Saved', ''), /^Saved 29 December.*4:30 pm\.$/);
  assert.match(backupLine({ ok: false, at: AT, message: 'Disk full.' }, 'Saved', ''), /^Disk full\. Tried/);
  const html = backupHtml({ first: null, folder: '', second: null, list: [{ day: '2026-12-28', name: 'leads-2026-12-28.db', upgrade: false, command: 'npm run restore 2026-12-28' }] });
  assert.match(html, /npm run restore 2026-12-28/);
  assert.match(html, /quit the Claude app/);
});

test('text from the server is never markup', () => {
  const html = neverHtml({ customers: [{ id: 3, name: BAD, area: BAD, at: AT, why: BAD }], others: [{ id: 4, value: BAD, reason: BAD, at: AT, fixed: true }] })
    + brandsHtml([{ id: 1, name: BAD, city: BAD, languages: ['mr'], customers: 2 }])
    + backupHtml({ first: { ok: false, at: AT, message: BAD }, folder: BAD, list: [{ day: BAD, name: BAD, command: BAD }] })
    + toolRow({ id: 'leader', name: BAD, job: BAD, on: true });
  assert.doesNotMatch(html, /<img/);
  assert.doesNotMatch(html, /data-a="remove"/); // fixed stays
});

test('Prospector appears only for a person who has it', () => {
  assert.doesNotMatch(connectHtml([]), /prospect/i);
  assert.match(connectHtml([{ id: 'prospector' }]), /\/old#prospects-settings/);
  assert.doesNotMatch(firstCustomers([]), /Bring a list|Find businesses/);
  assert.match(firstCustomers([{ id: 'leader', href: '/old#dashboard', on: true }]), /old#dashboard/);
});

test('setup counts its steps and escapes the business', () => {
  const ctx = { name: 'Demo App', brands: [{ id: 1, name: BAD, city: '', languages: ['en'] }], tools: [] };
  for (const n of [1, 2, 3, 4]) assert.match(stepHtml(n, ctx), new RegExp(`Step ${n} of 4`));
  assert.doesNotMatch(stepHtml(1, ctx), /<img/);
});
