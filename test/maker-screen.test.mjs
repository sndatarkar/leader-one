import test from 'node:test';
import assert from 'node:assert/strict';
import * as parts from '../base/ui/parts.mjs';
import screen, { approveBody, changes, check, current, fileName, files, picsHtml, S, samplesHtml, settingsBody, settingsCheck, settingsHtml, values, WAIT, work, workHtml } from '../tools/maker/screen.mjs';

const long = 'नमुना डेंटल क्लिनिक, a very long name to see where the text ends on a small screen';
const sample = (more = {}) => ({ id: 4, state: 'draft', how: null, error: null, look: 'gym', by: 'standard', made: 'm1', off: null, test: false, byHand: false, why: null,
  words: { lang: 'mr', heading: { text: 'या, सुरुवात करा', source: 'Standard words' }, line: { text: 'Gym in Sadar', source: 'Google, 9 December 2026' }, services: [{ text: 'Weights', source: 'Typed by Sample 2' }], hours: null, area: { text: 'Sadar', source: 'Google, 9 December 2026' }, phone: null },
  subject: 'Sample subject', body: 'Hello', step: { id: 12, line: 'Asked for a sample', note: null }, customer: { id: 3, name: 'Demo Fitness Club', kind: 'Gym', area: 'Sadar' }, brand: { id: 1, name: 'Demo' },
  contacts: [{ id: 7, value: 'hello@fitness.example', person: null }], ...more });
const ok = { state: 'ok', made: 'm1', laptop: 'data:image/png;base64,AA', phone: 'data:image/png;base64,BB' };
const env = { parts, now: Date.parse('2026-12-29T15:00:00+05:30') };
const html = (more, st = {}, pics = ok) => workHtml(sample(more), st, pics, env);
const order = (out, words) => words.map(w => out.indexOf(`>${w}</button>`));
const sorted = xs => xs.every((x, i) => x >= 0 && (!i || x > xs[i - 1]));

test('the buttons of a draft are in the order of DESIGN, and the line under them says where it goes', () => {
  const out = html();
  assert.ok(sorted(order(out, ['Approve', 'Change', 'Skip', 'Move to later'])));
  assert.match(out, /Goes to hello@fitness\.example as two pictures\. Nothing is put online\./);
  assert.match(out, /Sample for Demo Fitness Club/);
  assert.match(out, /Gym in Sadar\. <a class="lnk" href="\/customers\/3">Open customer/);
  assert.match(out, /id="mk-look-gym" value="gym" checked/);
  assert.match(out, /<div class="paper" lang="mr">/);
  assert.match(out, /alt="Phone picture of the sample website for Demo Fitness Club, Gym and classes look/);
});

test('approve waits for both pictures, and test mode and a failed send are said', () => {
  assert.match(html({}, {}, { state: 'slow' }), /data-a="approve" data-need disabled/);
  assert.doesNotMatch(html(), /disabled/);
  assert.match(html({}, {}, { state: 'slow' }), /Making the pictures\./);
  assert.match(html({ test: true }), /Test mode: this goes to the owner, not to the customer\./);
  assert.match(html({ error: 'No such mailbox' }), /It did not go: No such mailbox/);
  assert.match(picsHtml(parts, sample(), { state: 'waits', waits: 'Waits for the search' }), /Waits for the search/);
  assert.match(picsHtml(parts, sample(), { state: 'error', error: 'Chrome did not start.' }), /Chrome did not start\..*Try again/);
});

test('by hand, the states after approval, and two addresses', () => {
  const hand = html({ byHand: true, why: 'There is no email address.', contacts: [] });
  assert.match(hand, /Approve and save pictures/);
  assert.match(hand, /There is no email address\./);
  assert.doesNotMatch(hand, /The email<\/h3><p class="s">To/);
  const approved = html({ state: 'approved', byHand: true, contacts: [] });
  assert.match(approved, /Send the two pictures yourself, for example on WhatsApp/);
  assert.ok(sorted(order(approved, ['I sent them', 'Save the pictures again', 'Change'])));
  assert.doesNotMatch(approved, /mk-look/);
  const unsure = html({ state: 'unsure' });
  assert.match(unsure, /Was this email sent\? Please look in the Sent folder of the mailbox/);
  assert.match(unsure, /Yes, it was sent/);
  for (const [state, words] of [['waiting', 'leaves within'], ['sending', 'Sending now'], ['sent', 'Sent by email'], ['skipped', 'Skipped']]) {
    const out = html({ state });
    assert.match(out, new RegExp(words));
    assert.doesNotMatch(out, /data-a="(approve|change|skip)"/);
  }
  assert.match(html({ contacts: [{ id: 7, value: 'a@x.example', person: 'Sample One' }, { id: 8, value: 'b@x.example', person: null }] }, { contactId: 8 }), /<select[^>]*>.*<option value="8" selected>b@x\.example<\/option>.*Goes to b@x\.example/s);
});

test('text from outside is escaped, and a long Marathi name stays whole', () => {
  const bad = '<img src=x onerror=alert(1)>"';
  const w = { text: bad, source: bad };
  const more = { customer: { id: 3, name: bad, kind: bad, area: bad }, subject: bad, body: bad, why: bad, byHand: true, contacts: [], step: { id: 1, line: bad, note: bad }, error: bad,
    words: { lang: 'en', heading: w, line: w, services: [w], hours: w, area: w, phone: w } };
  const out = html(more) + html(more, { panel: 'edit', typed: { line: bad }, bad: { line: bad }, error: bad })
    + samplesHtml(parts, [{ id: 1, customerId: 3, name: bad, look: bad, state: bad, how: null, at: 0, client: true }]);
  assert.doesNotMatch(out, /<img src=x/);
  assert.match(out, /&lt;img/);
  assert.match(html({ customer: { id: 3, name: long, kind: null, area: null } }), new RegExp(`Sample for ${long}`));
  assert.equal(fileName(sample(), 'laptop'), 'Sample for Demo Fitness Club, laptop.png');
  assert.equal(fileName(sample({ customer: { name: 'A/B: "C"' } }), 'phone'), 'Sample for A B   C, phone.png');
});

test('Change shows the source of each word, keeps what was typed and says a mistake beside the box', () => {
  const out = html({}, { panel: 'edit', typed: { heading: 'x'.repeat(71) }, bad: check({ ...current(sample()), heading: 'x'.repeat(71) }) });
  assert.match(out, /Google, 9 December 2026/);
  assert.match(out, /Typed by Sample 2/);
  assert.match(out, /Keep it to 70 letters\./);
  assert.match(out, new RegExp('x'.repeat(71)));
  assert.doesNotMatch(out, /data-a="approve"/);
  assert.deepEqual(check(current(sample())), {});
  assert.ok(check({ ...current(sample()), services: 'a\n'.repeat(7) }).services);
  assert.ok(check({ ...current(sample()), services: 'y'.repeat(41) }).services);
  assert.ok(check({ ...current(sample()), subject: ' ' }).subject);
});

test('only what a person changed is sent', () => {
  assert.deepEqual(changes(sample(), {}), {});
  assert.deepEqual(changes(sample(), { heading: 'या, सुरुवात करा' }), {});
  assert.deepEqual(changes(sample(), { hours: ' 6 to 10 ', services: 'Weights\n\n Yoga ', body: 'Hi' }), { words: { services: ['Weights', 'Yoga'], hours: '6 to 10' }, body: 'Hi' });
});

test('approve sends what the pictures said, by email or by hand', () => {
  assert.deepEqual(approveBody(sample(), {}, 'm9'), { made: 'm9', contactId: 7, subject: 'Sample subject', body: 'Hello' });
  assert.deepEqual(approveBody(sample({ byHand: true }), {}, 'm9'), { made: 'm9', byHand: true });
});

const pictured = () => new Promise(r => setImmediate(r)); // the pictures come after the job is shown
// a page made of one element, enough for what work() does with it
async function open(more = {}, { pics = which => ({ src: 'data:' + which, made: 'seen' }), act = { ok: true }, saved } = {}) {
  S.jobs = {}; S.pics = {};
  const sent = [], got = [], el = { isConnected: true, innerHTML: '', dataset: {}, querySelector: () => null, querySelectorAll: () => [] };
  const ctx = { parts: { ...parts, waiting: () => () => {} }, tools: [],
    api: async (path, body) => {
      got.push([path, body]);
      if (body) return saved ?? sample({ ...more, made: 'm2' });
      const which = path.split('/').pop();
      return which === 'laptop' || which === 'phone' ? pics(which, got) : sample(more);
    },
    act: async (path, body) => { await null; sent.push([path, body]); return act; } };
  await work(el, { id: 'step-12' }, ctx); await pictured();
  const click = (a, v) => el.onclick({ target: { closest: () => ({ dataset: { a, v } }) } });
  return { el, sent, got, click };
}

test('approve sends the made of the pictures that were seen, once for a double click', async () => {
  const { el, sent, got, click } = await open();
  assert.deepEqual(got.map(g => g[0]), ['/api/maker/jobs/12', '/api/maker/samples/4/laptop', '/api/maker/samples/4/phone']);
  assert.match(el.innerHTML, /src="data:laptop"/);
  await Promise.all([click('approve'), click('approve')]);
  assert.deepEqual(sent, [['/api/maker/samples/4/approve', { made: 'seen', contactId: 7, subject: 'Sample subject', body: 'Hello' }]]);
});

test('by hand: approve, then save both pictures; refused saves nothing', async () => {
  const saved = [], was = files.save;
  files.save = (href, name) => saved.push([href, name]);
  try {
    let page = await open({ byHand: true, contacts: [] }, { act: { error: 'They are on Never contact.' } });
    await page.click('approve');
    assert.equal(saved.length, 0);
    assert.match(page.el.innerHTML, /They are on Never contact\./);
    page = await open({ byHand: true, contacts: [] });
    await page.click('approve');
    assert.deepEqual(page.sent[0][1], { made: 'seen', byHand: true });
    assert.deepEqual(saved, [['data:laptop', 'Sample for Demo Fitness Club, laptop.png'], ['data:phone', 'Sample for Demo Fitness Club, phone.png']]);
    await page.click('save');
    assert.equal(saved.length, 4);
  } finally { files.save = was; }
});

test('pictures that differ are not approvable, and a waiting search is asked again until the page is left', async () => {
  const mixed = await open({}, { pics: which => ({ src: 'data:' + which, made: which }) });
  assert.match(mixed.el.innerHTML, /The sample changed while the pictures were made\./);
  await mixed.click('approve');
  assert.equal(mixed.sent.length, 0);
  const was = WAIT.every;
  WAIT.every = 5;
  try {
    let tries = 0;
    const page = await open({ made: null }, { pics: which => (++tries < 2 ? { waits: 'Waits for the search' } : { src: 'data:' + which, made: 'm3' }) });
    assert.match(page.el.innerHTML, /Waits for the search/);
    await new Promise(r => setTimeout(r, 40));
    assert.match(page.el.innerHTML, /src="data:phone"/);
    const left = await open({ made: null }, { pics: () => ({ waits: 'Waits for the search' }) });
    left.el.isConnected = false;
    const count = left.got.length;
    await new Promise(r => setTimeout(r, 40));
    assert.equal(left.got.length, count);
  } finally { WAIT.every = was; }
});

test('a new look, a change, the other answers and a move are posted', async () => {
  const look = await open();
  await look.el.onchange({ target: { name: 'mk-look', value: 'salon' } });
  assert.deepEqual(look.got.find(g => g[1]), ['/api/maker/samples/4', { look: 'salon' }]);

  const form = await open();
  await form.click('change');
  form.el.oninput({ target: { id: 'mk-heading', value: 'New heading' } });
  await form.el.onsubmit({ preventDefault() {} });
  assert.deepEqual(form.got.find(g => g[1]), ['/api/maker/samples/4', { words: { heading: 'New heading' } }]);
  assert.equal(form.sent.length, 0);

  const hand = await open({ state: 'approved', byHand: true });
  await hand.click('sentbyhand');
  assert.deepEqual(hand.sent[0], ['/api/maker/samples/4/sent-by-hand', {}]);
  const unsure = await open({ state: 'unsure' });
  await unsure.click('settle', 'no');
  assert.deepEqual(unsure.sent[0], ['/api/maker/samples/4/settle', { sent: false }]);

  const later = await open();
  await later.click('later');
  later.el.querySelector = s => (s === '#wd' ? { value: '2999-01-02' } : s === '#wt' ? { value: '' } : null);
  await later.el.onsubmit({ preventDefault() {} });
  assert.deepEqual(later.sent[0], ['steps/12/move', { dueAt: Date.parse('2999-01-02T00:00:00+05:30'), when: 'day' }]);
});

test('the list of samples saves the page only for a client', () => {
  const row = { id: 9, stepId: 1, customerId: 3, name: 'Sample Bakery', look: 'food', state: 'sent', how: 'by hand', at: Date.now(), client: false };
  assert.match(samplesHtml(parts, [row]), /Shop and food, Sent by hand/);
  assert.doesNotMatch(samplesHtml(parts, [row]), /Save the page/);
  assert.match(samplesHtml(parts, [{ ...row, client: true }]), /Save the page/);
  assert.match(samplesHtml(parts, []), /No samples yet/);
});

test('settings: every brand and language, what was typed is kept, and mistakes are found', () => {
  const s = { days: 3, brands: [{ id: 1, name: 'Demo', subject: { mr: 'a', hi: 'b', en: 'c' }, body: { mr: 'd', hi: 'e', en: 'f' } }] };
  const out = settingsHtml(parts, s, { 'mk-days': '5' });
  assert.match(out, /Email in Marathi/);
  assert.match(out, /value="5"/);
  assert.match(out, /\{name\} becomes the customer's name\./);
  assert.deepEqual(settingsBody(values(s), s.brands), s);
  assert.equal(settingsCheck(values(s)), null);
  assert.equal(settingsCheck({ ...values(s), 'mk-days': '0' }).id, 'mk-days');
  assert.equal(settingsCheck({ ...values(s), 'mk-body-1-hi': ' ' }).id, 'mk-body-1-hi');
  assert.deepEqual(screen.start, { name: 'Make a sample', choose: 'customer', step: 'sample' });
});

test('a refusal about one box is said beside it, and the typed words stay', async () => {
  const page = await open({}, { saved: { error: 'Heading: use at most 70 letters.', box: 'heading' } });
  await page.click('change');
  page.el.oninput({ target: { id: 'mk-heading', value: 'Typed heading' } });
  await page.el.onsubmit({ preventDefault() {} });
  assert.match(page.el.innerHTML, /value="Typed heading"/);
  assert.match(page.el.innerHTML, /id="mk-heading-e" role="alert">.*use at most 70 letters\./);
});

// the frame draws the job again while the approval is still on its way back
test('a page drawn again during an action has its buttons ready', async () => {
  S.jobs = {}; S.pics = {};
  const el = () => ({ isConnected: true, innerHTML: '', dataset: {}, querySelector: () => null, querySelectorAll: () => [] });
  const first = el(), again = el(), approved = { state: 'approved', byHand: true, contacts: [] };
  let now = sample({ byHand: true, contacts: [] });
  const ctx = { parts: { ...parts, waiting: () => () => {} }, api: async path => (/laptop|phone$/.test(path) ? { src: 'data:x', made: 'm1' } : now),
    act: async () => { now = sample(approved); await work(again, { id: 'step-12' }, ctx); return { ok: true }; } };
  await work(first, { id: 'step-12' }, ctx); await pictured();
  const was = files.save;
  files.save = () => {};
  try { await first.onclick({ target: { closest: () => ({ dataset: { a: 'approve' } }) } }); } finally { files.save = was; }
  await pictured();
  assert.match(again.innerHTML, /Save the pictures again/);
  assert.doesNotMatch(again.innerHTML, /disabled/);
});

test('showing a job does not wait for its pictures, so a dialog closes and the next button answers at once', async () => {
  S.jobs = {}; S.pics = {};
  const el = { isConnected: true, innerHTML: '', dataset: {}, querySelector: () => null, querySelectorAll: () => [] };
  const never = new Promise(() => {}), ctx = { parts: { ...parts, waiting: () => () => {} }, api: path => (/laptop|phone$/.test(path) ? never : sample()) };
  assert.equal(await Promise.race([work(el, { id: 'step-12' }, ctx).then(() => 'shown'), new Promise(r => setTimeout(r, 500, 'waits'))]), 'shown');
});

test('what Claude wrote is shown with what it rests on, before the yes', async () => {
  const words = { ...sample().words, services: [{ text: 'Morning yoga', source: 'Claude, from: Asked about morning yoga <b>' }] };
  const { el } = await open({ by: 'claude', words });
  assert.match(el.innerHTML, /What Claude wrote, and from what[\s\S]*Morning yoga<br><span class="s">Asked about morning yoga &lt;b&gt;/);
  assert.doesNotMatch((await open()).el.innerHTML, /What Claude wrote/);
});

test('a sample that answers their email says so, keeps the subject of that talk, and asks for the address when theirs is not known', () => {
  const two = [{ id: 7, value: 'hello@fitness.example', person: null }, { id: 8, value: 'asha@fitness.example', person: 'Asha' }], known = { subject: 'Re: Hi', answer: { contactId: 8 }, contacts: two }, other = { ...known, answer: { contactId: null } };
  const out = html(known); assert.match(out, /It goes as the answer to their email\./); assert.match(out, /<option value="8" selected>/); assert.match(out, /Goes to asha@fitness\.example/); assert.doesNotMatch(out, /is not on their page/); assert.deepEqual(approveBody(sample(known), {}, 'm1'), { made: 'm1', contactId: 8, subject: 'Re: Hi', body: 'Hello' });
  assert.equal(approveBody(sample(known), { contactId: 7 }, 'm1').contactId, 7); assert.match(html({ ...known, state: 'waiting' }), /To asha@fitness\.example/);
  const ask = html(other); assert.match(ask, /The address they wrote from is not on their page/); assert.match(ask, /<option value="" selected>Choose an address</); assert.match(ask, /Choose an address first\. Nothing is put online\./); assert.equal(approveBody(sample(other), {}, 'm1').contactId, undefined);
  const one = html({ ...other, contacts: two.slice(0, 1) }); assert.match(one, /is not on their page/); assert.match(one, /Goes to hello@fitness\.example/);
  const edit = html(known, { panel: 'edit' }); assert.doesNotMatch(edit, /mk-subject/); assert.match(edit, /mk-body/); assert.match(html({}, { panel: 'edit' }), /mk-subject/); assert.doesNotMatch(html(), /answer to their email/);
});
