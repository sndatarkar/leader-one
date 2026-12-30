import test from 'node:test';
import assert from 'node:assert/strict';
import * as parts from '../base/ui/parts.mjs';
import { backTime, badBox, doneHtml, keyResult, laterTime, resultBody, S, settingsBody, settingsHtml, values, waUrl, work, workHtml } from '../tools/caller/screen.mjs';

const now = Date.parse('2026-12-29T15:00:00+05:30');
const call = (more = {}) => ({ id: 12, why: 'Asked us to call', line: null, note: null, tries: 0, customer: { id: 3, name: 'Sample Physio Care', kind: 'Physiotherapist', area: 'Sitabuldi' }, brand: { id: 1, name: 'Demo' },
  numbers: [{ id: 7, value: '90000 10005', person: null, mobile: true }], whatsapp: '919000010005', email: true, said: null, talk: null, language: 'mr',
  say: { mr: 'नमस्कार', hi: 'नमस्ते', en: 'Hello' }, message: { mr: 'संदेश', hi: 'संदेश', en: 'Message' }, from: 'standard', facts: ['No website found on Google.'], next: ['call', 'email', 'sample', 'quote'], ...more });
const env = { parts, name: 'Socket', tools: [{ id: 'mailer', on: true }, { id: 'caller', on: true }], now };
const html = (more, st = {}) => workHtml(call(more), st, env);

test('text from outside is escaped on the work side and in the calls done', () => {
  const bad = '<img src=x onerror=alert(1)>"';
  const out = html({ why: bad, line: bad, note: bad, customer: { id: 3, name: bad, kind: bad, area: bad }, numbers: [{ id: 7, value: bad, person: bad }], said: { at: now, text: bad, language: bad },
    say: { mr: bad, hi: bad, en: bad }, facts: [bad] }, { dialled: 7, note: bad, error: bad, panel: 'details', msg: { mr: bad } })
    + doneHtml(parts, { today: {}, week: {}, lastWeek: {}, lately: [{ customerId: 3, name: bad, result: bad, note: bad, at: now }] });
  assert.doesNotMatch(out, /<img/);
  assert.match(out, /&lt;img/);
});

test('number keys choose a result, but not while typing, with a dialog open or with ctrl', () => {
  const key = (more = {}) => ({ key: '6', target: { tagName: 'BODY' }, ...more });
  assert.equal(keyResult(key(), false), 'no_answer');
  assert.equal(keyResult(key({ key: '1', target: { tagName: 'BUTTON' } }), false), 'interested');
  for (const more of [{ target: { tagName: 'INPUT' } }, { target: { tagName: 'TEXTAREA' } }, { target: { tagName: 'SELECT' } }, { target: { isContentEditable: true } }, { ctrlKey: true }, { altKey: true }, { metaKey: true }, { repeat: true }, { key: '8' }])
    assert.equal(keyResult(key(more), false), '', JSON.stringify(more));
  assert.equal(keyResult(key(), true), '');
});

test('a call back may be later today, a time that has passed is refused, and moving is after today', () => {
  assert.deepEqual(backTime(parts, '2026-12-29', '16:00', now), { dueAt: Date.parse('2026-12-29T16:00:00+05:30'), when: 'at' });
  assert.deepEqual(backTime(parts, '2026-12-29', '', now), { dueAt: Date.parse('2026-12-29T00:00:00+05:30'), when: 'day' });
  assert.equal(backTime(parts, '2026-12-29', '14:00', now).error, 'Choose a time later than now.');
  assert.equal(backTime(parts, '2026-12-28', '', now).box, 'wd');
  assert.equal(laterTime(parts, '2026-12-29', '', now).box, 'wd');
  assert.equal(laterTime(parts, '2026-12-30', '', now).when, 'day');
});

test('the work side without a number, and without a mobile number', () => {
  const none = html({ numbers: [], whatsapp: null });
  assert.match(none, /No phone number/);
  assert.match(none, /Move to later/);
  assert.match(none, /data-v="never"/);
  assert.doesNotMatch(none, /data-v="no_answer"|cl-note/);
  const land = html({ whatsapp: null }, { panel: 'details' });
  assert.match(land, /WhatsApp needs a mobile number\./);
  assert.match(land, /data-a="email"/);
  assert.match(html({ whatsapp: null, email: false }, { panel: 'details' }), /href="\/customers\/3"[^>]*>Add a number or email/);
  assert.equal(waUrl('919000010005', 'a b&c'), 'https://wa.me/919000010005?text=a%20b%26c');
});

test('after Interested, the tools that are not here are named as reminders', () => {
  assert.match(html({}, { panel: 'yes' }), /Maker and Quoter are not here yet, so this is saved as a reminder in Today\./);
  assert.doesNotMatch(html({ next: ['call', 'email'] }, { panel: 'yes' }), /not here yet/);
});

// a page made of one element, enough for what work() does with it
async function open(more = {}, answer = {}) {
  const sent = [], el = { isConnected: true, innerHTML: '', querySelector: () => null, lastElementChild: { scrollIntoView() {} }, dataset: {} };
  S.jobs = {};
  await work(el, { id: 'step-12' }, { parts: { ...parts, waiting: () => () => {} }, name: 'Socket', tools: [], api: async () => call(more),
    act: async (path, body) => { await null; sent.push([path, body]); return answer; } });
  const click = (a, v) => el.onclick({ target: { closest: () => ({ dataset: { a, v } }) } });
  return { el, sent, click };
}

test('what each result sends, and a double click sends once', async () => {
  for (const id of ['later', 'no', 'no_answer', 'wrong']) {
    const { sent, click } = await open();
    await Promise.all([click('res', id), click('res', id)]);
    assert.deepEqual(sent, [['/api/caller/jobs/12/result', { result: id, note: undefined, contactId: 7 }]], 'always the number that was shown');
  }
  const { el, sent, click } = await open();
  await click('dial', '7');
  el.oninput({ target: { id: 'cl-note', value: ' Busy ' } });
  await click('res', 'interested');
  assert.equal(sent.length, 0, 'Interested asks what is next');
  await click('next', 'quote');
  assert.deepEqual(sent[0][1], { result: 'interested', note: 'Busy', contactId: 7, next: 'quote' });
  assert.deepEqual(resultBody('details', {}, { next: 'email' }), { result: 'details', note: undefined, contactId: undefined, next: 'email' });
});

test('a note outlives moving the call, and is there again after Undo', async () => {
  const { el, sent, click } = await open();
  el.oninput({ target: { id: 'cl-note', value: 'Ask for Asha' } });
  await click('res', 'later');
  assert.equal(sent[0][1].note, 'Ask for Asha');
  assert.deepEqual(S.jobs['step-12'], { note: 'Ask for Asha' });
});

test('a refused result keeps the note and says why', async () => {
  const { el, click } = await open({}, { error: 'No answer was saved for this call already.' });
  el.oninput({ target: { id: 'cl-note', value: 'Sample note' } });
  await click('res', 'no');
  assert.match(el.innerHTML, /role="alert"[^>]*>.*saved for this call already/);
  assert.match(el.innerHTML, /Sample note/);
});

test('settings are sent as they came, and a refusal finds its box', () => {
  const s = { target: 30, days: [1, 2, 3, 4, 5, 6], start: 10, end: 19, brands: [{ id: 1, name: 'Demo', say: { mr: 'अ', hi: 'ब', en: 'c' }, message: { mr: 'ड', hi: 'इ', en: 'f' } }] };
  assert.deepEqual(settingsBody(values(s), s.brands), s);
  assert.match(settingsHtml(parts, s, { 'cl-target': '45' }), /value="45"[\s\S]*10:00 am/);
  assert.equal(badBox('The number of calls a day is from 1 to 200.', values(s)), 'cl-target');
  assert.equal(badBox('The calling hours must end after they start.', values(s)), 'cl-end');
  assert.equal(badBox('Write a WhatsApp message in every language.', { ...values(s), 'cl-msg-1-hi': ' ' }), 'cl-msg-1-hi');
  assert.equal(badBox('Choose at least one day.', values(s)), '');
});
