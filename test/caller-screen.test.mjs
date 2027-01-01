import test from 'node:test';
import assert from 'node:assert/strict';
import * as parts from '../base/ui/parts.mjs';
import { backTime, badBox, detailsBody, doneHtml, keyResult, laterTime, onCall, resultBody, S, secondsOf, settingsBody, settingsHtml, values, waUrl, work, workHtml } from '../tools/caller/screen.mjs';

const now = Date.parse('2026-12-29T15:00:00+05:30');
const call = (more = {}) => ({ id: 12, why: 'Asked us to call', line: null, note: null, tries: 0, customer: { id: 3, name: 'Sample Physio Care', kind: 'Physiotherapist', area: 'Sitabuldi' }, brand: { id: 1, name: 'Demo' },
  numbers: [{ id: 7, value: '90000 10005', person: null, mobile: true }], whatsapp: '919000010005', email: true, said: null, talk: null, language: 'mr',
  say: { mr: 'नमस्कार', hi: 'नमस्ते', en: 'Hello' }, message: { mr: 'संदेश', hi: 'संदेश', en: 'Message' }, from: 'standard', facts: ['No website found on Google.'], next: ['call', 'email', 'sample', 'quote'],
  wrote: { at: Date.parse('2026-12-27T10:00:00+05:30'), left: 5 }, client: false, triedAt: null, pace: { used: 3, most: 40, stop: '', held: false, quiet: '' }, answers: [{ they: 'What does it cost?', say: 'It depends.' }], hours: { days: [1, 2, 3, 4, 5, 6], start: 10, end: 19 },
  about: { person: 'Asha', emails: ['hello@example.com'], website: null }, sofar: [], ...more });
S.open = () => {}; // no test opens a link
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
async function open(more = {}, answer = {}, { dial = { ok: true, link: 'tel:+919000010005', number: '90000 10005' }, change = { ok: true } } = {}) {
  const sent = [], el = { isConnected: true, innerHTML: '', querySelector: () => null, lastElementChild: { scrollIntoView() {} }, dataset: {} };
  S.jobs = {};
  await work(el, { id: 'step-12' }, { parts: { ...parts, waiting: () => () => {}, toast: () => {} }, name: 'Socket', tools: [], api: async (path, body) => { if (path.endsWith('/dial')) return dial; if (body) { await null; sent.push([path, body, 'api']); return change; } return call(more); },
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
  assert.deepEqual(sent[0][1], { result: 'interested', note: 'Busy', contactId: 7, seconds: 0, next: 'quote' });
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
  const s = { target: 30, most: 40, days: [1, 2, 3, 4, 5, 6], start: 10, end: 19, brands: [{ id: 1, name: 'Demo', say: { mr: 'अ', hi: 'ब', en: 'c' }, message: { mr: 'ड', hi: 'इ', en: 'f' }, answers: [{ they: 'Too costly', say: 'I see' }] }] };
  assert.deepEqual(settingsBody(values(s), s.brands), s);
  assert.match(settingsHtml(parts, s, { 'cl-target': '45' }), /value="45"[\s\S]*10:00 am/);
  assert.equal(badBox('The number of ordinary calls a day is from 1 to 30.', values(s)), 'cl-target');
  assert.equal(badBox('The number of calls in all is from the ordinary ones up to 40.', values(s)), 'cl-most');
  assert.equal(badBox('Write both what they say and your answer.', { ...values(s), 'cl-ans-1-0': '' }), 'cl-ans-1-0');
  assert.equal(badBox('An answer is too long. What they say: at most 120 letters. Your answer: at most 600.', { ...values(s), 'cl-they-1-0': 'a'.repeat(121) }), 'cl-they-1-0');
  assert.equal(badBox('The calling hours must end after they start.', values(s)), 'cl-end');
  assert.equal(badBox('Write a WhatsApp message in every language.', { ...values(s), 'cl-msg-1-hi': ' ' }), 'cl-msg-1-hi');
  assert.equal(badBox('Choose at least one day.', values(s)), '');
});

test('Call asks the server first, opens the link once, and starts the timer', async () => {
  const links = []; S.open = (l) => links.push(l);
  const { el, sent, click } = await open({}, {}, { dial: { ok: true, link: 'tel:+919000010005', number: '90000 10005' } });
  assert.deepEqual(links, [], 'opening a call never dials');
  await click('dial', '7'); assert.deepEqual(links, ['tel:+919000010005']); assert.match(el.innerHTML, /Since you pressed Call/); assert.match(el.innerHTML, /90000 10005/);
  await click('res', 'no'); assert.equal(typeof sent[0][1].seconds, 'number');
});
test('on a call: from the last press to Stop, a result or an hour', () => {
  assert.equal(onCall({}, 9), false); assert.equal(onCall({ a: { from0: 5 } }, 9), true); assert.equal(onCall({ a: { from0: 5, to0: 7 } }, 9), false); assert.equal(onCall({ a: { from0: 5 }, b: { from0: 6, to0: 7 } }, 9), false, 'the earlier one is over');
  assert.equal(onCall({ a: { from0: 5 } }, 5 + 3_600_000), false); assert.equal(onCall({ a: { note: 'Busy' } }, 9), false);
});
test('refused, or a second press: nothing opens', async () => {
  const links = []; S.open = (l) => links.push(l);
  for (const dial of [{ error: "Today's 40 calls are done." }, { ok: true, again: true }]) { const { click } = await open({}, {}, { dial }); await click('dial', '7'); }
  assert.deepEqual(links, []);
});
test('the timer stops, starts at zero for another number, and is nothing without a press', () => {
  assert.equal(secondsOf({}, now), undefined);
  assert.equal(secondsOf({ from0: now - 134_000 }, now), 134);
  assert.equal(secondsOf({ from0: now - 134_000, to0: now - 34_000 }, now), 100);
  assert.equal(secondsOf({ from0: now - 15_000_000 }, now), undefined, 'forgotten');
});
test('what stops a call stands in place of the button, and the number can still be read', () => {
  const pace = { used: 40, most: 40, stop: "Today's 40 calls are done.", held: false, quiet: '' }, out = html({ pace });
  assert.doesNotMatch(out, /data-a="dial"/); assert.match(out, /40 calls are done/); assert.match(out, /90000 10005/); assert.match(out, /data-a="copy"/);
  assert.match(workHtml(call({ pace: { ...pace, held: true } }), {}, { ...env, owner: true }), /data-a="carryon"/);
  assert.doesNotMatch(html({ pace: { ...pace, held: true } }), /data-a="carryon"/, 'only for the owner');
});
test('what the law allows is said, and a client is left alone', () => {
  assert.match(html(), /Wrote on 27 December( 2026)?\. 5 days left\./); assert.match(html({ wrote: { at: now, left: 1 } }), /1 day left\./);
  assert.match(html({ wrote: null }), /No written question in the last 7 days\. Email them first\./);
  assert.doesNotMatch(html({ wrote: null, client: true }) + html({ client: true }), /written question|Wrote on/);
  assert.match(html({ triedAt: now }), /Last try: 29 December( 2026)?, 3:00 pm/);
});
test('with only the number chosen the press is still written down, and no link opens', async () => {
  const links = [], store = {}; S.open = (l) => links.push(l); globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
  try {
    const { el, click } = await open(); await click('opens', 'number'); await click('dial', '7'); assert.deepEqual(links, []); assert.match(el.innerHTML, /Since you pressed Call/); assert.match(el.innerHTML, /Dial it on your phone\./);
    await click('opens', 'phone'); await click('dial', '7'); assert.equal(links.length, 1);
  } finally { delete globalThis.localStorage; S.open = () => {}; }
});
test('a number that is no link is dialled by hand', async () => {
  const links = []; S.open = (l) => links.push(l); const { el, click } = await open({}, {}, { dial: { ok: true, link: null, number: '90000 10005' } }); await click('dial', '7');
  assert.deepEqual(links, []); assert.match(el.innerHTML, /This number can't be opened\. Dial it on your phone\./); S.open = () => {};
});
test('Done lately shows the time from Call, and nothing where nobody pressed it', () => {
  const x = { customerId: 3, name: 'Sample', result: 'no', note: null, at: now }, out = (seconds) => doneHtml(parts, { today: {}, week: {}, lastWeek: {}, lately: [{ ...x, seconds }] });
  assert.match(out(134), /2:14/); assert.doesNotMatch(out(null), /0:00|null/); assert.match(out(0), /0:00/);
});
test('Stop stops the timer, and another number starts it again', async () => {
  const { el, click } = await open(); await click('dial', '7'); assert.match(el.innerHTML, /data-a="stop"/); await click('stop'); assert.doesNotMatch(el.innerHTML, /data-a="stop"/); assert.match(el.innerHTML, /data-timer/);
  await click('dial', '7'); assert.match(el.innerHTML, /data-a="stop"/);
});

test('unsaved details go first, then the result', async () => {
  const { el, sent, click } = await open(); el.oninput({ target: { id: 'cl-email', value: 'asha@example.com' } }); await click('res', 'later');
  assert.deepEqual(sent.map(([p]) => p), ['customers/3/change', '/api/caller/jobs/12/result']); assert.deepEqual(sent[0][1], { email: 'asha@example.com' });
});
test('refused details: no result, the reason, and nothing typed is lost', async () => {
  const { el, sent, click } = await open({}, {}, { change: { error: 'They are on the Never contact list.' } });
  el.oninput({ target: { id: 'cl-email', value: 'asha@example.com' } }); el.oninput({ target: { id: 'cl-note', value: 'Sample note' } }); await click('res', 'later');
  assert.equal(sent.filter(([p]) => p.endsWith('/result')).length, 0);
  for (const re of [/Never contact list/, /asha@example\.com/, /Sample note/]) assert.match(el.innerHTML, re);
});
test('Not interested, Wrong number and Never contact ask about unsaved details first', async () => {
  for (const id of ['no', 'wrong', 'never']) { const { el, sent, click } = await open(); el.oninput({ target: { id: 'cl-email', value: 'asha@example.com' } }); await click('res', id); assert.equal(sent.length, 0, id); assert.match(el.innerHTML, /Save the details too\?/); }
});
test('answers, names and notes with HTML in them are shown as text', () => {
  const bad = '<img src=x onerror=alert(1)>"';
  assert.doesNotMatch(html({ answers: [{ they: bad, say: bad }], about: { person: bad, emails: [bad], website: bad }, sofar: [{ at: now, tool: 'mailer', what: 'reply', text: bad, said: bad }] }, { ans: 0 }), /<img/);
});
test('Leave them out sends the result alone, and Save them sends both', async () => {
  for (const [a, paths] of [['leave', ['/api/caller/jobs/12/result']], ['keep', ['customers/3/change', '/api/caller/jobs/12/result']]]) {
    const { el, sent, click } = await open(); el.oninput({ target: { id: 'cl-email', value: 'asha@example.com' } }); await click('res', 'no'); await click(a); assert.deepEqual(sent.map(([p]) => p), paths, a);
  }
});
test('details are saved before the call is moved, and before WhatsApp opens', async () => {
  const { el, sent, click } = await open(); await click('res', 'details'); el.oninput({ target: { id: 'cl-person', value: 'Meera' } });
  const tab = { close() {} }; globalThis.window = { open: () => tab }; el.querySelector = () => ({ value: 'Hello', focus() {} }); try { await click('wa'); } finally { delete globalThis.window; }
  assert.deepEqual(sent.map(([p]) => p), ['customers/3/change', '/api/caller/jobs/12/result']);
});
test('only what was changed is sent', () => {
  const j = call(); assert.deepEqual(detailsBody(j, {}), {}); assert.deepEqual(detailsBody(j, { det: { person: 'Asha ', email: ' ', phone: '' , website: '' } }), {});
  assert.deepEqual(detailsBody(j, { det: { person: 'Meera', phone: '90000 10006', website: 'sample.example' } }), { person: 'Meera', phone: '90000 10006', website: 'sample.example' });
});
test('quick notes and quick times', async () => {
  const { el, sent, click } = await open(); el.oninput({ target: { id: 'cl-note', value: 'Busy' } }); await click('note', 'Asked the price'); assert.match(el.innerHTML, /Busy\. Asked the price/); assert.equal(S.jobs['step-12'].note, 'Busy. Asked the price');
  await click('res', 'back'); assert.match(html({}, { panel: 'back' }), /data-a="quick"[^>]*>In 1 hour/); await click('quick', '1798800000000');
  assert.deepEqual(sent[0][1], { result: 'back', note: 'Busy. Asked the price', contactId: 7, dueAt: 1798800000000, when: 'at' });
  const two = await open(); await two.click('res', 'interested'); await two.click('next', 'call'); await two.click('quick', '1798800000000'); assert.equal(two.sent[0][1].next, 'call'); assert.equal(two.sent[0][1].result, 'interested');
});
test('an answer opens and closes, and there is no heading without answers', async () => {
  const { el, click } = await open(); assert.doesNotMatch(el.innerHTML, /It depends\./); await click('ans', '0'); assert.match(el.innerHTML, /aria-expanded="true"[\s\S]*It depends\./); await click('ans', '0'); assert.doesNotMatch(el.innerHTML, /It depends\./);
  assert.doesNotMatch(html({ answers: [] }), /What they may say/);
});
test('the practice app says that nobody is called', async () => {
  const { el, click } = await open({}, {}, { dial: { ok: true, link: null, practice: true } }); await click('dial', '7'); assert.match(el.innerHTML, /This is the practice app, so nobody is called\./);
});
const two = { numbers: [{ id: 7, value: '90000 10005', person: null, mobile: true }, { id: 8, value: '90000 10006', person: null, mobile: true }] };
test('Wrong number is about the number that was called or copied, and is asked when nobody knows', async () => {
  const asked = await open(two); await asked.click('res', 'wrong'); assert.equal(asked.sent.length, 0); assert.match(asked.el.innerHTML, /Which number was wrong\?/); await asked.click('which', '8'); assert.equal(asked.sent[0][1].contactId, 8);
  const copied = await open(two); await copied.click('copy', '8'); await copied.click('res', 'wrong'); assert.equal(copied.sent[0][1].contactId, 8); assert.equal(S.jobs['step-12'].dialled, 8, 'and still known after Undo');
  const kept = await open(two); kept.el.oninput({ target: { id: 'cl-email', value: 'asha@example.com' } }); await kept.click('res', 'wrong'); await kept.click('leave'); await kept.click('which', '8');
  assert.deepEqual(kept.sent.map(([p]) => p), ['/api/caller/jobs/12/result'], 'left out stays left out');
});
test('with two boxes filled, the reason stands beside the refused one', async () => {
  const { el, click } = await open({}, {}, { change: { error: 'They are on the Never contact list.', field: 'email' } });
  el.oninput({ target: { id: 'cl-person', value: 'Meera' } }); el.oninput({ target: { id: 'cl-email', value: 'no@example.com' } }); await click('res', 'later');
  assert.match(el.innerHTML, /id="cl-email"[^>]*aria-invalid="true"/);
});
const saveForm = el => el.onsubmit({ preventDefault() {}, target: { matches: () => true } });
test('Save details leaves the rest of the page alone, and shares the lock with a result', async () => {
  const { el, sent, click } = await open(); el.oninput({ target: { id: 'cl-email', value: 'asha@example.com' } }); el.oninput({ target: { id: 'cl-note', value: 'Busy' } });
  const form = saveForm(el); await click('res', 'later'); await form;
  assert.deepEqual(sent.map(([p, , how]) => [p, how]), [['customers/3/change', 'api']], 'no new page, and one thing at a time'); assert.match(el.innerHTML, /Busy/);
  await click('res', 'later'); assert.equal(sent.length, 2);
});
test('a refusal goes when its box is emptied', async () => {
  const { el, click } = await open({}, {}, { change: { error: "This email address can't be used." } }); el.oninput({ target: { id: 'cl-email', value: 'x' } }); await click('res', 'interested'); assert.match(el.innerHTML, /can't be used|can&#39;t be used/);
  el.oninput({ target: { id: 'cl-email', value: '' } }); await click('res', 'interested'); assert.doesNotMatch(el.innerHTML, /be used/);
});
test('someone we promised to call is not to be emailed first', () => {
  assert.match(html({ wrote: null, promised: true }), /No written question in the last 7 days\.</); assert.doesNotMatch(html({ wrote: null, promised: true }), /Email them first/);
});
test('how it went stands right under the call, before what to say', () => {
  const out = html({ said: { at: now, text: 'Call after 11', language: 'en' } }), at = ['data-a="dial"', 'How did the call go?', 'What they last said', 'What to say', '>Details<', 'On this PC'].map(x => out.indexOf(x));
  assert.ok(at.every(x => x > 0)); assert.deepEqual(at, [...at].sort((a, b) => a - b));
});
