import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as ask from '../base/ui/ask.mjs';
import * as parts from '../base/ui/parts.mjs';
import { whyPlain } from '../base/ui/today.mjs';
import screen, { callTime, emailHtml, greenOne, offerCall, replyHtml, resultsHtml, rowsHtml, S, settingsBody, settingsHtml, liveHtml, stateWords, statusWords, work } from '../tools/mailer/screen.mjs';

const now = Date.parse('2026-12-29T15:00:00+05:30');
const customer = (more = {}) => ({ id: 4, name: 'Sample Dental Care', kind: 'Dentist', area: 'Sitabuldi', phone: '90000 10005', website: 'https://dental.example.com', mapsUrl: null, rating: 4.5, reviews: 120, ...more });
const mail = (more = {}) => ({ kind: 'email', ref: 'm12', type: 'first', number: 1, state: 'draft', test: false, customer: customer(), to: 'hello@dental.example.com', contacts: null, contactId: null,
  subject: 'A sample subject', body: 'A sample message', wrong: null, holds: null, sentAt: null, dueAt: null, line: null, note: null, earlier: [], claude: null, ...more });
const talk = (more = {}) => ({ kind: 'reply', id: 9, from: 'hello@hair.example.com', test: false, label: 'unsure', at: now, customer: customer({ name: 'Demo Hair Lounge', status: 'replied' }),
  said: 'Tell me more', subject: 'Re: hello', items: [{ from: 'them', id: 1, at: now, subject: 'Re', body: 'Tell me more', status: null, error: null }], draft: '', booking: 'https://book.example.com', notes: [], ending: '', next: ['call', 'sample', 'quote'], ...more });
const env = { parts, tools: [{ id: 'caller', on: true }], now };
const greens = html => (html.match(/class="btn go"/g) ?? []).length;
const bad = '<img src=x onerror=alert(1)>"';

test('text from outside is escaped everywhere, and only web addresses become links', () => {
  const claude = { why: bad, insight: bad, tier: 'personal', score: 9, critique: bad, quotes: [bad], notes: [{ note: bad, quote: bad }], versions: [{ shape: bad, subject: bad, body: bad }], alternate: bad, ending: 'offer_notes' };
  const c = customer({ name: bad, kind: bad, area: bad, phone: bad, website: 'javascript:alert(1)', mapsUrl: 'data:text/html,x' });
  const all = emailHtml(mail({ customer: c, to: bad, subject: bad, body: bad, line: bad, note: bad, claude, number: 2, earlier: [{ number: 1, subject: bad, body: bad, at: now }] }), { warnings: [bad], error: bad, preview: bad }, env)
    + emailHtml(mail({ state: 'failed', wrong: bad, customer: c, to: bad }), {}, env)
    + replyHtml(talk({ from: bad, said: bad, customer: c, notes: [bad], items: [{ from: 'us', id: 2, at: now, body: `[x](javascript:alert(1)) ${bad}`, status: 'failed', error: bad }], draft: bad, booking: 'javascript:alert(1)' }), {}, env)
    + rowsHtml(parts, 'write', [{ key: bad, name: bad, kind: bad, area: bad, email: bad }]) + rowsHtml(parts, 'done', [{ id: 1, name: bad, from: bad, subject: bad, start: bad, at: now, label: bad }])
    + settingsHtml(parts, { connected: true, senderName: bad, signature: bad, status: { problem: bad } });
  assert.doesNotMatch(all, /<img/);
  assert.match(all, /&lt;img/);
  assert.doesNotMatch(all, /href="(javascript|data):/);
  assert.doesNotMatch(all, /data-a="book"/);
});

test('the preview frame may run nothing', () => {
  const html = emailHtml(mail(), { preview: '<p>Hi</p>' }, env);
  assert.match(html, /<iframe [^>]*sandbox=""/);
  assert.doesNotMatch(html, /allow-/);
});

test('an email has at most one green button, and each state says where it stands', () => {
  assert.equal(greens(emailHtml(mail(), {}, env)), 1);
  assert.equal(greens(emailHtml(mail({ state: 'unsure' }), {}, env)), 1);
  for (const state of ['waiting', 'sending', 'sent', 'failed', 'cancelled', 'skipped']) {
    const html = emailHtml(mail({ state }), {}, env);
    assert.equal(greens(html), 0, state);
    assert.doesNotMatch(html, /data-a="approve"|id="ml-body"/, state);
  }
  assert.match(stateWords(parts, mail({ state: 'waiting', holds: 'outside sending hours' })), /outside sending hours/);
  assert.match(stateWords(parts, mail({ state: 'sent', test: true })), /^Test sent to the owner/);
  assert.match(emailHtml(mail({ state: 'waiting' }), {}, env), /data-a="back"/);
  assert.match(emailHtml(mail(), {}, { ...env, status: { live: false } }), /owner's own address/);
  assert.match(emailHtml(mail({ customer: customer({ rating: null }) }), {}, env), /Rating: Not checked/);
});

test('an email that did not go can go back to drafts or be closed. One another tool wrote has no draft here', async () => {
  for (const [ref, state] of [['m12', 'failed'], ['m12', 'cancelled'], ['d5', 'failed']]) {
    const html = emailHtml(mail({ ref, state, wrong: 'The address was refused.' }), {}, env);
    assert.match(html, /The address was refused[\s\S]*Back to drafts[\s\S]*Close/);
    const { el, acts, click } = await open(mail({ ref, state, wrong: 'The address was refused.' }));
    assert.match(el.innerHTML, /Back to drafts/);
    await click('back'); await click('close');
    assert.deepEqual(acts, [[`/api/mailer/emails/${ref}/back`, {}], [`/api/mailer/emails/${ref}/skip`, { reason: 'did not go' }]]);
  }
  assert.doesNotMatch(emailHtml(mail({ state: 'sent' }), {}, env), /Back to drafts|data-a="close"/);
  for (const state of ['failed', 'cancelled']) assert.doesNotMatch(emailHtml(mail({ ref: 'o7', state, wrong: 'The address was refused.' }), {}, env), /Back to drafts|data-a="close"/);
});

test('a draft says why it came back, and what our own check saw', () => {
  assert.match(emailHtml(mail({ wrong: 'their address was changed after the approval' }), {}, env), /came back to you[\s\S]*Their address was changed after the approval/);
  assert.doesNotMatch(emailHtml(mail(), {}, env), /came back to you|automatic check/);
  const html = emailHtml(mail({ customer: customer({ seen: `no website, ${bad}` }) }), {}, env);
  assert.match(html, /Our automatic check found: no website, &lt;img[\s\S]*It can be wrong, so open the website before you mention any of this\./);
});

test('an email to somebody we know goes to one of their addresses', () => {
  const one = mail({ ref: 'd5', type: 'mail', contacts: [{ id: 7, value: 'a@example.com', person: 'Demo' }], contactId: 7 });
  assert.match(emailHtml(one, {}, env), /id="ml-contact"[\s\S]*Demo, a@example\.com/);
  const none = emailHtml({ ...one, contacts: [], contactId: 7 }, {}, env);
  assert.match(none, /no email address/); assert.doesNotMatch(none, /id="ml-to"|id="ml-contact"/);
});

test('a reply has one green button in every state', () => {
  const going = [{ from: 'us', id: 3, at: now, body: 'ok', status: 'approved' }];
  const cases = [[talk(), {}, 'call'], [talk(), { body: 'Hello' }, 'send'], [talk({ next: ['sample'] }), {}, 'send'], [talk({ items: going }), {}, 'call'], [talk(), { call: true }, 'save']];
  for (const [j, st, one] of cases) {
    assert.equal(greenOne(j, st), one);
    assert.equal(greens(replyHtml(j, st, env)), 1, one);
  }
  const stop = replyHtml(talk({ label: 'stop' }), {}, env);
  assert.equal(greens(stop), 0);
  assert.doesNotMatch(stop, /ml-answer|data-a="next"/);
  assert.match(replyHtml(talk(), {}, env), /Maker and Quoter are not here yet/);
});

test('a call needs today or later, and the booking sentence is added', () => {
  assert.equal(callTime(parts, '2026-12-29', '14:00', now).box, 'ml-time');
  assert.equal(callTime(parts, '2026-12-28', '', now).box, 'ml-day');
  assert.deepEqual(callTime(parts, '2026-12-30', '', now), { dueAt: Date.parse('2026-12-30T00:00:00+05:30'), when: 'day' });
  assert.match(offerCall('', 'https://book.example.com', []), /^Hello,\n\n.*\[schedule it here\]\(https:\/\/book\.example\.com\)/);
  const book = 'https://book.example.com', notes = ['Put your timings on Google'], invite = 'Shall we look at your timings? [Pick a time].', theirs = [{ from: 'them', body: notes[0] }], ours = [{ from: 'us', body: `1. ${notes[0]}` }];
  assert.match(offerCall('Here: Put your timings on Google', book, notes, invite), /Shall we look at your timings\? \[Pick a time\]\(https:/);
  assert.match(offerCall('', book, notes, invite, ours), /Shall we look/);
  assert.doesNotMatch(offerCall('', book, notes, invite, theirs), /Shall we look/);
  assert.match(offerCall('', book, notes, '', ours), /go through these together/);
});

test('empty lists, sending words and results say what is so', () => {
  for (const list of ['write', 'waiting', 'sent', 'done']) assert.match(rowsHtml(parts, list, []), /class="st"/);
  assert.match(rowsHtml(parts, 'write', [], 'zzz'), /Nothing found/);
  assert.match(rowsHtml(parts, 'sent', [{ ref: 'm12', name: 'Sample Gym', to: 'a@example.com', subject: 'Hi', number: 2, type: 'followup', sentAt: 1 }]), /href="\/mailer\/sent\/m12"[^>]*><span class="mk">2nd</);
  assert.match(rowsHtml(parts, 'done', [{ id: 9, name: 'Sample Gym', from: 'a@example.com', subject: 'Hi', at: 1 }]), /href="\/mailer\/done\/9"/);
  assert.doesNotMatch(rowsHtml(parts, 'write', [{ key: 'maps/Sample Gym', name: 'Sample Gym' }]), /href=/, 'its key can hold a name, so it never stands in an address');
  assert.match(statusWords({ paused: true, pausedReason: 'Too many bounces.' }), /paused\. Too many/);
  assert.match(statusWords({ live: true, sent: 3, cap: 20 }), /3 of 20 sent today\.$/); assert.match(statusWords({ live: true, sent: 3, cap: 20, held: true }), /not growing now, because 3 or more/);
  assert.match(resultsHtml(parts, { rows: [], enough: false, need: 100 }), /Nothing to count yet/);
  assert.match(resultsHtml(parts, { rows: [{ ending: 'question', sent: 4, replied: 1, interested: 0, stopped: 0 }], enough: false, need: 100, tests: 1 }), /Too early to judge[\s\S]*\(25%\)[\s\S]*1 test email/);
});

test('a plain reminder gives the reason of its tool, or says that the tool is off or not here', () => {
  assert.equal(whyPlain({ why: "Mailer can't send from this mailbox yet." }, 'Mailer', true), "Mailer can't send from this mailbox yet.");
  assert.match(whyPlain({}, 'Caller', true), /^Caller is switched off/);
  assert.match(whyPlain({}, 'Maker', false), /^Maker is not here yet/);
});

test('settings go back the way they came, typed words stay, and real sending needs both ticks', () => {
  const s = { connected: true, live: false, senderName: 'Sample Sender', legalName: 'Demo Co', address: 'Nagpur', signature: 'Thank you', testAddress: 'me@example.com', services: 'Websites', voice: 'Hi', proof: 'Demo', booking: 'https://book.example.com', status: {} };
  const { connected, live, status, ...body } = s;
  assert.deepEqual(settingsBody(s), body);
  assert.match(settingsHtml(parts, s, { senderName: 'Typed Name' }), /value="Typed Name"/);
  const items = [{ name: 'Mailbox', ok: true }];
  assert.match(liveHtml(parts, items, {}), /data-a="live" disabled/);
  assert.doesNotMatch(liveHtml(parts, items, { understood: true, rules: true }), /disabled/);
  assert.match(liveHtml(parts, [{ name: 'SPF', ok: false, detail: 'Add the record.' }], { understood: true, rules: true }), /disabled/);
  assert.equal(screen.start.step, 'email');
});

// a page without a browser: the handlers are called as a click or a key would
async function open(data, answer = { ok: true }) {
  const acts = [], saves = [], el = { isConnected: true, innerHTML: '', dataset: {}, querySelector: () => null };
  Object.assign(S, { typed: {}, saving: {}, timers: {}, mail: {}, replies: {} });
  const own = { ...parts, waiting: () => () => {}, toast: () => {} };
  await work(el, { id: 'email-12' }, {
    parts: own, tools: [],
    api: async (url, body) => {
      if (url.endsWith('/open')) return data;
      if (url.endsWith('/save')) { saves.push(body); return { ok: true }; }
      return url.endsWith('/preview') ? { html: '<p>x</p>' } : { live: true };
    },
    act: async (path, body) => { await null; acts.push([path, body]); return answer; },
  });
  const click = (a, v) => el.onclick({ target: { closest: () => ({ dataset: { a, v } }) } });
  const type = (id, value) => el.oninput({ target: { id, value, checked: value } });
  return { el, acts, saves, click, type, parts: own };
}

test('a double click approves once, with the words as they were typed', async () => {
  const { acts, click, type } = await open(mail());
  type('ml-body', 'New words');
  await Promise.all([click('approve'), click('approve')]);
  assert.deepEqual(acts, [['/api/mailer/emails/m12/approve', { to: 'hello@dental.example.com', subject: 'A sample subject', body: 'New words' }]]);
  assert.equal(S.typed.m12, undefined);
});

test('warnings show a tick box, the typed words stay, and the tick is sent', async () => {
  const { el, acts, click, type } = await open(mail(), { error: 'Check this first.', warnings: ['It names a price.'] });
  type('ml-subj', 'Typed subject');
  await click('approve');
  assert.match(el.innerHTML, /It names a price[\s\S]*id="ml-ack"/);
  assert.match(el.innerHTML, /value="Typed subject"/);
  type('ml-ack', true);
  await click('approve');
  assert.equal(acts[1][1].warningsAck, true);
  type('ml-subj', 'Changed again');
  await click('approve');
  assert.equal(acts[2][1].warningsAck, undefined, 'new words need a new tick');
  clearTimeout(S.timers.m12);
});

test('typed words are saved when the person leaves the box', async () => {
  const { el, saves, type } = await open(mail({ type: 'mail', contacts: [{ id: 7, value: 'a@example.com', person: null }, { id: 8, value: 'b@example.com', person: 'Demo' }], contactId: 7 }));
  type('ml-contact', '8');
  el.leave();
  await S.saving.m12;
  assert.deepEqual(saves, [{ contactId: 8, subject: 'A sample subject', body: 'A sample message' }]);
  assert.equal(S.typed.m12, undefined);
});

test('a refused answer stays in the box, and a sent one leaves it', async () => {
  const no = await open(talk(), { error: 'The mailbox is not connected.' });
  no.type('ml-answer', 'My typed answer');
  await no.click('send');
  assert.match(no.el.innerHTML, /role="alert"[^>]*>.*not connected/);
  assert.match(no.el.innerHTML, /My typed answer/);
  const yes = await open(talk());
  yes.type('ml-answer', 'My typed answer');
  await Promise.all([yes.click('send'), yes.click('send')]);
  assert.deepEqual(yes.acts, [['/api/mailer/replies/9/send', { body: 'My typed answer' }]]);
  assert.deepEqual(S.replies[9].body, undefined);
});

test('the notes are called sent only when they were, and a link in their words stays plain', () => {
  const j = more => replyHtml(talk({ notes: ['One', 'Two', 'Three'], said: '[Open customer](https://evil.example/login)', ...more }), {}, env);
  assert.match(j({ ending: 'three_pointers' }), /The notes they already got/);
  const offered = j({ ending: 'offer_notes' });
  assert.match(offered, /Three notes for them/);
  assert.match(offered, /Check them against the website before you send/);
  assert.doesNotMatch(offered, /already got|href="https:\/\/evil/);
});

// ---------- what a reply means ----------
const FIRST_MARCH = Date.parse('2027-03-01T00:00+05:30'), dayEnv = { ...env, parts: { ...parts, ...ask }, now: Date.parse('2026-12-29T15:00:00+05:30') };
const meant = (meaning, more = {}) => talk({ later: { dueAt: FIRST_MARCH, found: true }, call: null, suggestion: { agent: 'mailer', meaning, meaningWords: 'in March', none: 'No answer is needed.' }, ...more });
const answered = (meaning) => meant(meaning, { suggestion: { agent: 'mailer', meaning, meaningWords: 'x', text: 'Thank you', language: 'en', next: null } });
test('the button that fits the meaning is green, and never two', () => {
  for (const [meaning, one] of [['later', 'save'], ['no', 'no'], ['stop', 'stop'], ['booked', 'done'], ['careful', ''], ['interested', 'call']]) { assert.equal(greenOne(meant(meaning), {}), one, meaning); assert.equal(greens(replyHtml(meant(meaning), {}, dayEnv)), one ? 1 : 0, meaning); }
  for (const meaning of ['question', 'worry', 'other']) { const j = answered(meaning); for (const [st, one] of [[{}, 'use'], [{ body: 'Hello' }, 'send'], [{ call: true }, 'save'], [{ later: true }, 'save'], [{ later: true, body: 'Hello' }, 'send']]) { assert.equal(greenOne(j, st), one, meaning); assert.equal(greens(replyHtml(j, st, dayEnv)), 1, `${meaning} ${one}`); } }
  for (const meaning of ['careful', 'no', 'booked']) { assert.equal(greenOne(meant(meaning), { body: 'Sorry' }), 'send'); assert.equal(greens(replyHtml(meant(meaning), { body: 'Sorry' }, dayEnv)), 1); }
  assert.equal(greenOne(meant('later'), { later: false }), 'call', 'after Go back it is as without a meaning'); assert.equal(greenOne(meant('no', { suggestion: { meaning: 'question', meaningWords: 'x', none: 'None' } }), {}), 'call', 'nothing to use');
});
test('each meaning has its name and their words on the page, and a label that a person gave wins', () => {
  for (const [meaning, name] of [['interested', 'Interested'], ['question', 'Asks something'], ['worry', 'Has a worry'], ['later', 'Later'], ['other', 'Someone else'], ['booked', 'Has booked'], ['no', 'No'], ['stop', 'Stop']]) { const html = replyHtml(meant(meaning), {}, dayEnv); assert.match(html, new RegExp(`Reads like</h3><p><b>${name}</b>`), meaning); assert.match(html, /They wrote: "<span>in March</); }
  const careful = replyHtml(meant('careful'), {}, dayEnv); assert.match(careful, /<h3>Read this yourself<\/h3>[\s\S]*in March[\s\S]*anger, a complaint or the law/); assert.doesNotMatch(careful, /Reads like<|No answer needed/);
  for (const more of [{ label: 'interested' }, { label: 'stop' }, { items: [{ from: 'us', id: 3, at: now, body: 'ok', status: 'approved' }] }, { suggestion: null }]) assert.doesNotMatch(replyHtml(meant('later', more), {}, dayEnv), /Reads like|ml-back/);
});
test('Later shows its day, says when none was found, and names a promised call', () => {
  const html = replyHtml(meant('later'), {}, dayEnv); assert.match(html, /id="ml-back"[^>]*value="2027-03-01"|value="2027-03-01"[^>]*id="ml-back"/); assert.match(html, /min="2026-12-30"/); assert.match(html, /max="2027-12-30"/); assert.doesNotMatch(html, /No day found|The call on/);
  assert.match(replyHtml(meant('later', { later: { dueAt: FIRST_MARCH, found: false } }), {}, dayEnv), /No day found, so 30 days/); assert.match(replyHtml(meant('later', { call: now }), {}, dayEnv), /The call on 29 December[^<]* stays/); assert.match(replyHtml(meant('later'), { back: '2027-04-05' }, dayEnv), /value="2027-04-05"/, 'what was typed stays');
  const byHand = replyHtml(talk({ later: { dueAt: FIRST_MARCH, found: false }, call: null }), { later: true }, dayEnv); assert.match(byHand, /ml-back/); assert.doesNotMatch(byHand, /Reads like/); assert.doesNotMatch(replyHtml(talk({ later: { dueAt: FIRST_MARCH, found: false } }), {}, dayEnv), /ml-back/);
});
test('their words are escaped here too, also in Marathi and very long', () => { const html = replyHtml(meant('later', { suggestion: { meaning: 'later', meaningWords: bad, none: bad } }), {}, dayEnv); assert.doesNotMatch(html, /<img/); assert.match(replyHtml(meant('later', { suggestion: { meaning: 'later', meaningWords: 'मार्चमध्ये लिहा' } }), {}, dayEnv), /They wrote: [^<]*<span lang="mr">/); });
test('Later by hand opens the day, Go back closes it, and Save sends the day', async () => {
  const x = await open(talk({ later: { dueAt: FIRST_MARCH, found: false }, call: null }), { ok: true });
  await x.click('label', 'later'); assert.match(x.el.innerHTML, /ml-back/); assert.deepEqual(x.acts, []); await x.click('nolater'); assert.doesNotMatch(x.el.innerHTML, /ml-back/); await x.click('label', 'later'); x.type('ml-back', '2027-03-01'); await x.click('next', 'call'); assert.match(x.el.innerHTML, /ml-day/); assert.doesNotMatch(x.el.innerHTML, /ml-back/, 'one box at a time');
  await x.click('label', 'later'); assert.match(x.el.innerHTML, /value="2027-03-01"/); const box = { value: '2027-03-01', closest: () => null, setAttribute() {}, removeAttribute() {}, focus() {} }; x.el.querySelector = (q) => (q === '#ml-back' ? box : null); const save = () => x.el.onsubmit({ preventDefault() {}, target: { dataset: { f: 'later' } } });
  for (const value of ['', '2020-01-01']) { box.value = value; await save(); assert.deepEqual(x.acts, []); } box.value = '2027-03-01'; await save(); assert.deepEqual(x.acts, [['/api/mailer/replies/9/later', { dueAt: FIRST_MARCH }]]);
  const test_ = await open(talk({ later: null, call: null })); await test_.click('label', 'later'); assert.deepEqual(test_.acts, [['/api/mailer/replies/9/label', { label: 'later' }]], 'without a day there is nothing to choose');
});
test('with the day open, Send answer saves it too, and Save asks first when an answer stands in the box', async () => {
  assert.equal(greenOne(meant('later'), { body: 'Hello' }), 'send'); assert.match(replyHtml(meant('later'), {}, dayEnv), /Send answer saves this day too/);
  const box = { value: '2027-03-01', closest: () => null, setAttribute() {}, removeAttribute() {}, focus() {} }, x = await open(talk({ later: { dueAt: FIRST_MARCH, found: true }, call: null }), { ok: true }); let asked = null; x.parts.ask = (q) => { asked = q; };
  await x.click('label', 'later'); x.el.querySelector = (q) => (q === '#ml-back' ? box : null); x.type('ml-answer', 'Hello there'); await x.el.onsubmit({ preventDefault() {}, target: { dataset: { f: 'later' } } }); assert.deepEqual(x.acts, []); assert.match(asked.title, /without sending/);
  box.value = ''; await x.click('send'); assert.deepEqual(x.acts, [], 'no day, no answer'); box.value = '2027-03-01'; await x.click('send'); assert.deepEqual(x.acts, [['/api/mailer/replies/9/send', { body: 'Hello there', back: FIRST_MARCH }]]);
});
test('every screen loads only files that the app gives to a browser', () => {
  for (const id of fs.readdirSync(new URL('../tools/', import.meta.url))) { const at = new URL(`../tools/${id}/`, import.meta.url), read = (f) => fs.existsSync(new URL(f, at)) ? fs.readFileSync(new URL(f, at), 'utf8') : ''; for (const f of ['screen.mjs', 'rules.mjs']) assert.deepEqual([...read(f).matchAll(/^import .* from '(\.\/[^']+)'/gm)].map(m => m[1]).filter(x => x !== './rules.mjs'), [], `${id}/${f}`); }
});
