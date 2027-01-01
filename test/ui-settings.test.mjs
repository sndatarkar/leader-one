// The words and choices of Settings and first-time setup. No browser and no server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partsFor, partFor, toolRow, peopleHtml, neverHtml, backupLine, backupHtml, connectHtml, brandsHtml, pricesHtml, priceFields, toolParts } from '../base/ui/settings.mjs';
import { stepHtml, firstCustomers } from '../base/ui/setup.mjs';

const BAD = '<img src=x onerror=alert(1)>', AT = Date.parse('2026-12-29T16:30:00+05:30');

test('the owner sees every part, a team member only Look', () => {
  assert.deepEqual(partsFor(true).map(p => p[0]), ['tools', 'agents', 'brands', 'people', 'never', 'connect', 'backup', 'look']);
  assert.deepEqual(partsFor(false).map(p => p[0]), ['look']);
  assert.equal(partFor('', true), 'tools');
  assert.equal(partFor('', false), 'look');
  assert.equal(partFor('nothing', false), 'look');
  assert.equal(partFor('people', false), null);
});

test('a tool\'s own settings are the owner\'s, and a broken screen costs only its part', async t => {
  t.mock.method(console, 'error', () => {});
  const tools = ['poster', 'broken', 'plain', 'off'].map(id => ({ id, name: id, on: id !== 'off' }));
  const more = await toolParts(tools, async id => {
    if (id === 'broken') throw new Error('no');
    return { default: id === 'plain' ? {} : { settings: { line: 'L', show() {} } } };
  });
  assert.deepEqual(more.map(p => p[0]), ['poster']);
  assert.equal(partFor('poster', true, more), 'poster');
  assert.equal(partFor('poster', false, more), null);
  assert.equal(partsFor(false, more).length, 1);
  assert.match(connectHtml([]), /\/settings\/mailer[\s\S]*\/settings\/poster/);
});

test('a tool that could not start keeps its switch and says why', () => {
  const t = { id: 'mailer', name: 'Mailer', job: 'Writes emails', on: true };
  assert.doesNotMatch(toolRow(t), /Couldn't start/);
  assert.match(toolRow({ ...t, why: BAD }), /role="switch"/);
  assert.match(toolRow({ ...t, why: BAD }), /Couldn't start[\s\S]*<details>/);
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
    + brandsHtml([{ id: 1, name: BAD, city: BAD, languages: ['mr'], customers: 2 }]) + pricesHtml({ id: 1, name: BAD }, [{ id: 'a', name: BAD, pricePaise: 5, taxRate: 18, sac: BAD, on: true }, { id: 'b', name: BAD, pricePaise: 5, taxRate: 18, sac: '', on: false }]) + priceFields({ id: 'a', name: BAD, sac: BAD, on: true }, [0])
    + backupHtml({ first: { ok: false, at: AT, message: BAD }, folder: BAD, list: [{ day: BAD, name: BAD, command: BAD }] })
    + toolRow({ id: 'leader', name: BAD, job: BAD, on: true });
  assert.doesNotMatch(html, /<img/);
  assert.doesNotMatch(html, /data-a="remove"/); // fixed stays
});

test('Prospector appears only for a person who has it', () => {
  assert.doesNotMatch(connectHtml([]), /prospect/i);
  assert.match(connectHtml([{ id: 'prospector' }]), /\/settings\/prospector/);
  assert.doesNotMatch(firstCustomers([]), /Bring a list|Find businesses/);
  assert.match(firstCustomers([{ id: 'leader', on: true }, { id: 'prospector', on: true }]), /\/leader[\s\S]*\/prospector\/bring/);
});

test('setup counts its steps and escapes the business', () => {
  const ctx = { name: 'Demo App', brands: [{ id: 1, name: BAD, city: '', languages: ['en'] }], tools: [] };
  for (const n of [1, 2, 3, 4]) assert.match(stepHtml(n, ctx), new RegExp(`Step ${n} of 4`));
  assert.doesNotMatch(stepHtml(1, ctx), /<img/);
});

test('the price list says that prices are before GST, and only a brand with quotes has one', () => {
  const html = pricesHtml({ id: 1, name: 'Sample' }, [{ id: 'a', name: 'Website', pricePaise: 2000000, taxRate: 18, sac: '998314', on: true }, { id: 'b', name: 'Old one', pricePaise: 150, taxRate: 0, sac: '', on: false }]);
  assert.match(html, /before GST/); assert.match(html, /₹20,000, GST 18%, SAC 998314/); assert.match(html, /Not in use[\s\S]*Old one[\s\S]*₹1\.50, GST 0%</); assert.match(html, /data-v="1:"/);
  assert.match(priceFields({ id: 'a', name: 'X', pricePaise: 2000050, taxRate: 0, on: false }, [0, 18]), /value="20,000\.50"[\s\S]*value="0" selected/);
  const b = brandsHtml([{ id: 1, name: 'A', quotes: true, languages: [] }, { id: 2, name: 'B', languages: [] }]); assert.match(b, /id="prices-1"/); assert.doesNotMatch(b, /id="prices-2"/);
});
