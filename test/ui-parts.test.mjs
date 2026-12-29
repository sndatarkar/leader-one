import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WHAT as words } from '../base/history.mjs';
import { ART, FACE } from '../base/ui/logos.mjs';
import * as p from '../base/ui/parts.mjs';

const BAD = '"><img src=x onerror=alert(1)>';

test('every part escapes the text it is given', () => {
  const all = [p.btn(BAD, { a: BAD, v: BAD }), p.chip(BAD, BAD), p.msg(BAD, BAD, BAD), p.row({ a: BAD, v: BAD, tool: BAD, title: BAD, line: BAD, time: BAD }),
    p.row({ href: BAD, title: BAD }), p.empty(BAD, BAD, BAD), p.wrong(BAD), p.field({ id: 'a', label: BAD, value: BAD, help: BAD }),
    p.field({ id: 'b', label: 'x', type: 'textarea', value: BAD }), p.field({ id: 'c', label: 'x', options: [[BAD, BAD]] }),
    p.historyLine({ at: 0, tool: BAD, what: BAD, text: BAD, said: BAD, language: BAD, by: BAD }, BAD), p.statusChip(BAD), p.mod(BAD), p.lockup(BAD, 30)];
  for (const html of all) assert.ok(!html.includes('<img'), html);
  assert.ok(p.btn('x', { href: 'javascript:alert(1)' }).includes('href="#"'));
  assert.ok(p.row({ href: '//example.com', title: 'x' }).includes('href="#"'));
  assert.match(p.btn('x', { href: 'https://example.com' }), /rel="noopener noreferrer" target="_blank"/);
});

test('their words are shown as their words, in their language', () => {
  assert.match(p.historyLine({ at: 0, tool: 'mailer', what: 'reply', said: 'उद्या फोन करा', language: 'mr' }, 'Mailer'), /class="say"><p lang="mr">उद्या/);
});

test('dates and money the way India writes them, whatever the time zone of the PC', () => {
  const was = process.env.TZ;
  for (const zone of ['Asia/Kolkata', 'America/Los_Angeles', 'Pacific/Auckland']) {
    process.env.TZ = zone;
    const now = Date.parse('2026-12-29T10:00:00+05:30'), at = p.toTime('2026-12-29', '16:30');
    assert.equal(at, Date.parse('2026-12-29T11:00:00Z'));
    assert.equal(p.day(at, now), '29 December');
    assert.equal(p.day(p.toTime('2027-01-01', '00:10'), now), '1 January 2027');
    assert.equal(p.time(at), '4:30 pm');
    assert.equal(p.time(p.toTime('2026-12-29', '00:05')), '12:05 am');
  }
  if (was === undefined) delete process.env.TZ; else process.env.TZ = was;
  assert.equal(p.money(12345600), '₹1,23,456');
  assert.equal(p.money(50), '₹0.50');
  assert.ok(Number.isNaN(p.toTime('', '')) && Number.isNaN(p.toTime('2027-02-31', '10:00')));
});

test('when: at, after, by, day, and late', () => {
  const now = p.toTime('2026-12-29', '12:00'), t = (d, time, w) => p.when(p.toTime(d, time), w, now);
  assert.equal(t('2026-12-29', '16:30', 'at'), '4:30 pm');
  assert.equal(t('2026-12-29', '11:00', 'after'), 'After 11:00 am');
  assert.equal(t('2026-12-29', '18:00', 'by'), 'By 6:00 pm');
  assert.equal(t('2026-12-29', '00:00', 'day'), 'Today');
  assert.equal(t('2026-12-28', '16:00', 'at'), 'Yesterday, 4:00 pm');
  assert.equal(t('2026-12-30', '09:00', 'day'), 'Tomorrow');
  assert.equal(t('2026-12-20', '09:00', 'by'), '20 December, by 9:00 am');
});

test('every tool has a drawing awake and asleep, and Socket its five moods', () => {
  const tools = ['leader', 'prospector', 'poster', 'listener', 'mailer', 'caller', 'maker', 'quoter', 'reporter', 'reminder'];
  assert.deepEqual(Object.keys(ART).sort(), [...tools].sort());
  for (const tool of tools) { assert.notEqual(p.mod(tool), p.mod(tool, 28, true), tool); assert.ok(!p.mod(tool).includes('undefined'), tool); }
  assert.deepEqual(Object.keys(FACE), ['hello', 'busy', 'done', 'need', 'off']);
});

test('every word of the history has a name', () => {
  for (const word of words) assert.ok(p.WHAT[word], word);
});
