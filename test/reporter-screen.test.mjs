import test from 'node:test';
import assert from 'node:assert/strict';
import * as parts from '../base/ui/parts.mjs';
import screen, { approveBody, clientsHtml, files, pending, S, settingsHtml, typedNumbers, weekHtml, work, workHtml } from '../tools/reporter/screen.mjs';

const NOW = Date.parse('2027-01-03T15:00:00+05:30'), long = 'नमुना डेंटल क्लिनिक, a very long name to see where the text ends on a small screen';
const num = (value, more = {}) => ({ first: null, last: null, now: { value, at: NOW, ...more } });
const sample = (more = {}) => ({ id: 4, state: 'draft', how: null, error: null, did: 'Kept the website running.', next: '', extras: [], numbers: { from: 0, to: NOW, rating: num(4.3), reviews: num(71), website: num('none on Google') },
  html: '<p title="x">Page</p>', made: 'm1', subject: 'Your report', body: 'Hello', lang: 'en', step: { id: 12, line: 'Monthly report', note: null }, customer: { id: 3, name: 'Sample Strength Gym' }, brand: { id: 1, name: 'Demo' },
  contacts: [{ id: 7, value: 'hello@strength.example', person: null }], byHand: false, why: null, test: false, claude: null, promised: null, may: { approve: true, write: true }, ...more });
const html = (more, st = {}) => workHtml(sample(more), st, { parts, now: NOW });
const team = { may: { approve: false, write: true } };

test('a draft: heading, one main button, the page in a closed frame, and what the person wrote last time', () => {
  const out = html({ promised: 'A booking page', test: true });
  assert.match(out, /Report for Sample Strength Gym/);
  assert.match(out, /Last time you wrote: A booking page/);
  assert.match(out, /<iframe title="The report" sandbox="allow-same-origin" srcdoc="&lt;p title=&quot;x&quot;&gt;/);
  assert.match(out, /To hello@strength\.example/);
  assert.match(out, /Test mode: this comes to you, not to the client\./);
  assert.match(out, /If a number falls, the report shows that too\./);
  assert.equal(out.match(/class="btn go"/g).length, 1);
  assert.match(out, />Approve<\/button>.*>Skip<\/button>.*>Move to later<\/button>/);
  assert.match(out, /data-d="typed">/);
  assert.match(html({ numbers: { ...sample().numbers, rating: num(null, { why: 'Docker is closed.' }) } }), /data-d="typed" open>[\s\S]*Docker is closed\./);
  const none = html({ numbers: null, html: null, made: null });
  assert.match(none, /The numbers are not there yet\.[\s\S]*Look now/);
  assert.doesNotMatch(none, /data-a="approve"|Type a number yourself/);
});

test('Save takes the place of Approve while something typed is not saved', () => {
  const out = html({}, { typed: { did: 'New words' } });
  assert.match(out, /class="btn go" data-a="save">Save</);
  assert.doesNotMatch(out, /data-a="approve"/);
  assert.match(out, /Save to see the new page/);
  assert.equal(out.match(/class="btn go"/g).length, 1);
  assert.deepEqual(pending(sample(), { typed: { did: ' Kept the website running. ' } }, NOW), {});
});

test('words that claim a cause are asked about, and Claude is only offered', () => {
  assert.match(html({ did: 'More calls because of us' }), /&quot;because of&quot;: can you show that\?/);
  assert.match(html({ claude: { did: 'Claude did', next: 'Claude next' } }), /Claude did[\s\S]*Use these words/);
});

test('a team member sees no Approve, and without the right to write sees words and no boxes', () => {
  const out = html(team);
  assert.match(out, /The owner approves reports\./);
  assert.doesNotMatch(out, /data-a="approve"/);
  const read = html({ may: { approve: false, write: false }, extras: [{ name: 'Clicks', last: '10', now: '12', from: 'Search Console' }] });
  assert.doesNotMatch(read, /<textarea|<input|data-a="(save|addline)"/);
  assert.match(read, /Kept the website running\./);
  assert.match(read, /Clicks\. Last month: 10\. Now: 12\. From: Search Console\./);
});

test('by hand, and the states after the yes', () => {
  const hand = html({ byHand: true, why: 'No email address, so you get a file to send yourself.', contacts: [] });
  assert.match(hand, /Approve and save the PDF/);
  assert.match(hand, /No email address/);
  assert.doesNotMatch(hand, /rp-subject/);
  assert.match(html({ state: 'approved', how: 'by hand', byHand: true, contacts: [] }), /Send this PDF yourself[\s\S]*Save the PDF[\s\S]*I sent it[\s\S]*Change/);
  assert.match(html({ state: 'unsure' }), /Was this email sent\? Please look in the Sent folder of the mailbox[\s\S]*Yes, it was sent[\s\S]*>No</);
  for (const [state, words] of [['waiting', 'leaves within'], ['sending', 'Sending now'], ['sent', 'Sent by email']]) {
    const out = html({ state, how: 'email' });
    assert.match(out, new RegExp(words));
    assert.doesNotMatch(out, /data-a="(approve|skip|save)"|<textarea/);
  }
  assert.match(html({ error: 'No such mailbox' }), /It did not go: No such mailbox/);
});

test('everything from the server is escaped, and a long Marathi name stays whole', () => {
  const bad = '<img src=x onerror=alert(1)>"';
  const all = { customer: { id: 3, name: bad }, brand: { id: 1, name: bad }, did: bad, next: bad, subject: bad, body: bad, html: bad, promised: bad, error: bad, lang: bad, claude: { did: bad, next: bad },
    extras: [{ name: bad, last: bad, now: bad, from: bad }], step: { id: 1, line: bad, note: bad }, contacts: [{ id: 1, value: bad, person: bad }, { id: 2, value: bad, person: null }], numbers: { ...sample().numbers, rating: num(null, { why: bad }) } };
  const out = html(all, { error: bad }) + html({ ...all, may: { approve: false, write: false } }) + html({ ...all, byHand: true, why: bad }) + html({ state: 'sent', customer: { id: 3, name: bad }, html: bad }, { error: bad })
    + weekHtml(parts, { from: NOW, began: NOW, whole: false, rows: [{ what: 'call', name: bad, now: { n: 1 }, last: { n: 1 }, four: { n: 1 }, says: bad }] })
    + clientsHtml(parts, [{ id: 1, brandId: 1, name: bad, brand: bad, state: 'on', next: NOW, last: null }], true);
  assert.doesNotMatch(out, /<img src=x/);
  assert.match(out, /&lt;img/);
  assert.match(html({ customer: { id: 3, name: long } }), new RegExp(`Report for ${long}`));
});

test('typed numbers: only what changed goes, with its day', () => {
  assert.deepEqual(typedNumbers(sample(), NOW), { rating: '', reviews: '', on: '2027-01-03' });
  assert.deepEqual(pending(sample(), { nums: { rating: '4,4' } }, NOW).typed, { rating: '4,4', on: '2027-01-03' });
  assert.equal(pending(sample(), { nums: { on: '2027-01-01' } }, NOW).typed, undefined);
  const had = sample({ numbers: { ...sample().numbers, rating: num(4.4, { typed: 'Sample 2' }) } });
  assert.deepEqual(pending(had, { nums: { rating: '4.4', reviews: '80' } }, NOW).typed, { reviews: '80', on: '2027-01-03' });
});

test('approve sends what the server last answered, by email or by hand', () => {
  assert.deepEqual(approveBody(sample(), {}), { made: 'm1', contactId: 7, subject: 'Your report', body: 'Hello' });
  assert.deepEqual(approveBody(sample({ byHand: true }), {}), { made: 'm1', byHand: true });
  assert.deepEqual(approveBody(sample({ contacts: [{ id: 7 }, { id: 8 }] }), { contactId: 8 }).contactId, 8);
});

// a page made of one element, enough for what work() does with it
async function open(more = {}, { saved, act = { ok: true }, job = { id: 'step-12', type: 'report' } } = {}) {
  S.jobs = {};
  const sent = [], got = [], el = { isConnected: true, innerHTML: '', dataset: {}, querySelector: () => null };
  const ctx = { parts: { ...parts, waiting: () => () => {} }, owner: true,
    api: async (path, body) => {
      got.push([path, body]);
      if (path.endsWith('/pdf')) return { src: 'data:pdf', name: 'Report.pdf' };
      if (path.endsWith('/week')) return { from: NOW, began: NOW, whole: true, rows: [{ what: 'paid', name: 'Paid', now: { n: 1, paise: 1200000 }, last: { n: 0, paise: 0 }, four: { n: 0, paise: 0 }, says: 'Too early to judge' }] };
      if (body) return saved ?? sample({ ...more, ...body, made: 'm2' });
      return sample(more);
    },
    act: async (path, body) => { await null; sent.push([path, body]); return act; } };
  await work(el, job, ctx);
  const click = (a, v) => el.onclick({ target: { closest: () => ({ dataset: { a, v } }) } });
  const type = (id, value) => el.oninput({ target: { id, value } });
  const leave = id => el.leave({ target: { id }, relatedTarget: null });
  return { el, sent, got, click, type, leave, posts: () => got.filter(g => g[1]) };
}

test('a box saves when it is left, and approve sends the new answer, once for a double click', async () => {
  const p = await open();
  p.type('rp-did', 'Better words.');
  await p.leave('rp-did');
  assert.deepEqual(p.posts(), [['/api/reporter/reports/4', { did: 'Better words.', was: { did: 'Kept the website running.' } }]]);
  await Promise.all([p.click('approve'), p.click('approve')]);
  assert.deepEqual(p.sent, [['/api/reporter/reports/4/approve', { made: 'm2', contactId: 7, subject: 'Your report', body: 'Hello' }]]);
});

test('approve pressed on typed words saves them first and approves nothing', async () => {
  const p = await open();
  p.type('rp-did', 'Not saved yet');
  await p.click('approve');
  assert.equal(p.sent.length, 0);
  assert.deepEqual(p.posts()[0][1], { did: 'Not saved yet', was: { did: 'Kept the website running.' } });
  const refused = await open({}, { saved: { error: 'What we did: use at most 600 letters.', box: 'did' } });
  refused.type('rp-did', 'Kept');
  await refused.click('approve');
  assert.equal(refused.sent.length, 0);
  assert.match(refused.el.innerHTML, /use at most 600 letters\./);
  assert.match(refused.el.innerHTML, />\nKept<\/textarea>/);
});

test('by hand: approve, then the PDF is saved; refused saves nothing', async () => {
  const saved = [], was = files.save;
  files.save = (src, name) => saved.push([src, name]);
  try {
    const no = await open({ byHand: true, contacts: [] }, { act: { error: 'They are on Never contact.' } });
    await no.click('approve');
    assert.equal(saved.length, 0);
    assert.match(no.el.innerHTML, /They are on Never contact\./);
    const yes = await open({ byHand: true, contacts: [] });
    await yes.click('approve');
    assert.deepEqual(yes.sent[0][1], { made: 'm1', byHand: true });
    assert.deepEqual(saved, [['data:pdf', 'Report.pdf']]);
  } finally { files.save = was; }
});

test('lines, Claude words, look again and the other answers are posted', async () => {
  const p = await open();
  await p.click('addline');
  p.type('rp-x0-from', 'Search Console');
  await p.leave('rp-x0-from');
  assert.equal(p.posts().length, 0, 'a line without a name waits');
  p.type('rp-x0-name', 'Clicks');
  await p.leave('rp-x0-name');
  assert.deepEqual(p.posts()[0][1], { extras: [{ name: 'Clicks', last: '', now: '', from: 'Search Console' }], was: { extras: [] } });
  const claude = await open({ claude: { did: 'Claude did', next: 'Claude next' } });
  await claude.click('use');
  assert.deepEqual(claude.posts()[0][1], { did: 'Claude did', next: 'Claude next', was: { did: 'Kept the website running.', next: '' } });
  const look = await open();
  await look.click('look');
  assert.deepEqual(look.posts()[0], ['/api/reporter/reports/4/look-again', {}]);
  const hand = await open({ state: 'approved', how: 'by hand' });
  await hand.click('sentbyhand');
  assert.deepEqual(hand.sent[0], ['/api/reporter/reports/4/sent-by-hand', {}]);
  const unsure = await open({ state: 'unsure' });
  await unsure.click('settle', 'no');
  assert.deepEqual(unsure.sent[0], ['/api/reporter/reports/4/settle', { sent: false }]);
  const later = await open();
  await later.click('later');
  later.el.querySelector = s => (s === '#wd' ? { value: '2999-01-02' } : s === '#wt' ? { value: '' } : null);
  await later.el.onsubmit({ preventDefault() {} });
  assert.deepEqual(later.sent[0], ['steps/12/move', { dueAt: Date.parse('2999-01-02T00:00:00+05:30'), when: 'day' }]);
});

test('while it looks, nothing is approved or skipped, and a click says why', async () => {
  const p = await open();
  S.jobs['step-12'].looking = new Promise(() => {});
  await p.click('approve');
  assert.equal(p.sent.length, 0);
  assert.match(p.el.innerHTML, /It still looks at the numbers/);
  S.jobs['step-12'].looking = null;
  await p.click('approve');
  assert.equal(p.sent.length, 1);
});

test('an email or address that someone else changed is shown and said, not approved unseen', async () => {
  for (const other of [{ subject: 'Other words' }, { body: 'Other words' }, { contacts: [{ id: 9, value: 'new@strength.example', person: null }] }]) {
    const p = await open({}, { saved: sample({ next: 'Mine', made: 'm2', ...other }) });
    p.type('rp-next', 'Mine');
    await p.leave('rp-next');
    assert.match(p.el.innerHTML, /was changed meanwhile[\s\S]*Approve</);
    assert.match(p.el.innerHTML, /data-d="email" open/);
    assert.match(p.el.innerHTML, /Other words|new@strength/);
  }
});

test('approved by hand can still be skipped', () => assert.match(html({ state: 'approved', how: 'by hand', byHand: true, contacts: [] }), /data-a="skip"/));

test('our week: money, a short history, and it stays until a person says Done', async () => {
  const p = await open({}, { job: { id: 'week', type: 'week' } });
  assert.deepEqual(p.got.map(g => g[0]), ['/api/reporter/week']);
  assert.match(p.el.innerHTML, /data-l="This week">1, ₹12,000/);
  assert.match(p.el.innerHTML, /Since Monday, 3 January/);
  assert.match(weekHtml(parts, { from: NOW, began: NOW, whole: false, rows: [] }), /Counted since 3 January.*Older weeks aren't in here\./);
});

test('clients: next day or none, the last PDF, and only the owner starts or stops', () => {
  const rows = [{ id: 3, brandId: 1, name: 'Sample Bakery', brand: 'Demo', state: 'on', next: NOW, last: { id: 9, at: NOW, how: 'email', file: true } }, { id: 4, brandId: 1, name: long, brand: 'Demo', state: 'off', next: null, last: null }];
  const out = clientsHtml(parts, rows, true);
  assert.match(out, /href="\/customers\/3"/);
  assert.match(out, /Next report 3 January/);
  assert.match(out, /No reports/);
  assert.match(out, /data-a="pdf" data-v="9"/);
  assert.match(out, /data-a="stoprep" data-v="3-1"[\s\S]*data-a="startrep" data-v="4-1"/);
  assert.doesNotMatch(clientsHtml(parts, rows, false), /data-a="(start|stop)rep"/);
  assert.match(clientsHtml(parts, [], true), /Nobody is a client yet\./);
  assert.ok(!/data-a="(start|add)"/.test(out + html()), 'those names belong to the frame');
});

test('settings and what the tool says about itself', () => {
  const out = settingsHtml(parts, { hour: 10, teamWrites: true });
  assert.match(out, /<option value="10" selected>10 am<\/option>/);
  assert.match(out, /<option value="20">8 pm<\/option>/);
  assert.match(out, /id="rp-team" checked[\s\S]*Team members may write the words/);
  assert.deepEqual(screen.start, { name: 'Make a report', choose: 'customer', step: 'report' });
  assert.deepEqual(screen.views.map(v => [v.id, !!v.owner]), [['clients', false], ['week', true]]);
});
