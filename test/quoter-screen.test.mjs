import test from 'node:test';
import assert from 'node:assert/strict';
import * as parts from '../base/ui/parts.mjs';
import screen, { files, listHtml, pending, quoteHtml, S, saveBody, settingsBody, settingsHtml, settingsValues, sumsOf, work, workHtml } from '../tools/quoter/screen.mjs';

const NOW = Date.parse('2027-01-03T15:00:00+05:30'), DAY = 86_400_000, long = 'नमुना डेंटल क्लिनिक, a very long name to see where the text ends on a small screen';
const line = (more = {}) => ({ priceId: 'a', name: 'Sample website', qty: 1, pricePaise: 500000, taxRate: 18, sac: '', fullPaise: 500000, discountPaise: 0, netPaise: 500000, own: false, gone: false, ...more });
const mine = line({ priceId: null, own: true, name: 'Sample photos', qty: 2, pricePaise: 100000, fullPaise: 200000, netPaise: 200000 });
const sample = (more = {}) => ({ kind: 'quote', id: 4, state: 'draft', error: null, customer: { id: 3, name: 'Sample Gym' }, brand: { id: 1, name: 'Demo' }, step: { id: 12, line: 'Write the quote', note: null, dueAt: NOW },
  lines: [line()], fullPaise: 500000, discountPaise: 0, netPaise: 500000, discount: 0, prices: [{ id: 'a', name: 'Sample website', pricePaise: 500000 }, { id: 'b', name: 'Sample hosting', pricePaise: 120050 }], noPrices: false, taxes: [0, 5, 18, 40],
  stateName: 'Maharashtra', gstin: '', address: 'Sample Road', validUntil: NOW + 14 * DAY, terms: 'Half in advance.', subject: 'Your quote', body: 'Hello', seen: 'p1', problem: null,
  contacts: [{ id: 7, value: 'hello@gym.example', person: null }], byHand: false, why: null, test: false, number: null, totalPaise: null, file: false, lookFirst: false, sentAt: null, answer: null, answeredAt: null, whyNot: null, replaces: null,
  text: null, mail: null, mailsSent: [], invoice: null, may: { approve: true, ownLine: true, invoice: true }, client: false, ...more });
const team = { taxes: [], text: null, may: { approve: false, ownLine: false, invoice: false } };
const html = (more, st = {}) => workHtml(sample(more), st, { parts, now: NOW });
const approved = { state: 'approved', text: 'Quote for Sample Gym\nBefore GST: 5,000' }, issued = { state: 'issued', number: 'S-1', totalPaise: 590000, file: true };
const sent = { kind: 'quote_answer', state: 'sent', number: 'S-1', totalPaise: 590000, file: true, sentAt: NOW - 4 * DAY, mailsSent: [NOW - DAY], mail: { id: 1, subject: 'Re: quote', body: 'Did you see it?', by: 'claude', state: 'draft', error: null } };
const mains = out => (out.match(/class="btn go"/g) ?? []).length;

test('a draft: items, sums, folds, one main button and Skip and Move to later', () => {
  const out = html({ test: true, replaces: 'S-0' });
  for (const re of [/Quote for Sample Gym/, /Open customer/, /This replaces quote S-0\./, /Sample website, ₹5,000/, /aria-label="How many of Sample website"/, /Add your own line/, /Before GST<\/b>/, /GST is added in Papertrail\./, /Valid until 17 January 2027\./,
    /data-d="terms">.*The terms/, /Change them in Settings/, /data-d="email">.*The email/, /Test mode: this comes to you, not to the customer\./, /It gets its number after you approve it\./, />Approve<\/button>.*>Skip<\/button>.*>Move to later<\/button>/]) assert.match(out, re);
  assert.doesNotMatch(out, /qt-qty-b/);
  assert.equal(mains(out), 1);
  const off = html({ problem: { error: 'Write the billing address.', box: 'address' }, address: '' });
  assert.match(off, /id="qt-problem">Write the billing address\./);
  assert.match(off, /data-a="approve" disabled/);
  assert.doesNotMatch(off, /role="alert">/);
  assert.match(html({ byHand: true, why: 'There is no email address, so you send the quote yourself.' }), /so you send the quote yourself/);
  assert.doesNotMatch(html({ byHand: true, why: 'x' }), /qt-subject/);
});

test('a team member: asks, sees no terms link, no prices to add, and the own line as text', () => {
  const out = html({ ...team, lines: [mine] });
  assert.match(out, /Ask for approval[\s\S]*The owner approves quotes\./);
  assert.match(out, /Sample photos, ₹1,000[\s\S]*qt-own-qty/);
  assert.doesNotMatch(out, /qt-own-name"|qt-own-price|data-a="(approve|addown|takeown)"|settings\/quoter/);
  const asking = html({ ...team, state: 'asking' });
  assert.match(asking, /The owner sees it in Today\./);
  assert.equal(mains(asking), 0);
  assert.match(html({ ...team, noPrices: true, prices: [], lines: [] }), /There is no price list yet\.[\s\S]*Ask the owner to add prices\./);
  assert.match(html({ noPrices: true, prices: [], lines: [] }), /href="\/settings\/brands">Add prices/);
  assert.match(html({ ...team, ...approved, text: null }), /The owner makes it in Papertrail\.[\s\S]*Before GST/);
  assert.doesNotMatch(html({ ...team, ...approved, text: null }), /data-a=/);
});

test('everything from the server is escaped, and a long Marathi name stays whole', () => {
  const bad = '<img src=x onerror=alert(1)>"';
  const all = { customer: { id: 3, name: bad }, brand: { id: 1, name: bad }, step: { id: 1, line: bad, note: bad }, lines: [line({ name: bad, gone: true }), { ...mine, name: bad, sac: bad }], prices: [{ id: 'b', name: bad, pricePaise: 100 }],
    gstin: bad, address: bad, terms: bad, subject: bad, body: bad, error: bad, why: bad, number: bad, text: bad, whyNot: bad, replaces: bad, contacts: [{ id: 1, value: bad, person: bad }, { id: 2, value: bad, person: null }] };
  const out = [all, { ...all, byHand: true }, { ...all, ...team }, { ...all, ...approved, text: bad }, { ...all, ...issued, number: bad }, { ...all, ...sent, number: bad, mail: { ...sent.mail, subject: bad, body: bad, error: bad } },
    { ...all, kind: 'invoice', invoice: { number: bad, dueAt: NOW } }].map(x => html(x, { error: bad })).join('')
    + quoteHtml(parts, sample({ ...all, answer: 'no', answeredAt: NOW })) + listHtml(parts, [{ id: 1, name: bad, number: bad, state: bad, netPaise: 100, at: NOW }]) + settingsHtml(parts, { days: 14, asks: [3], before: 2, brands: [{ id: 1, name: bad, terms: bad }] });
  assert.doesNotMatch(out, /<img/);
  assert.match(html({ customer: { id: 3, name: long } }), new RegExp(`Quote for ${long}`));
});

test('the sums follow what is in the boxes, and keep the last good ones dimmed', () => {
  const st = { typed: { 'on-b': true, 'qty-b': '2', discount: '10' } };
  assert.equal(sumsOf(parts, sample(), st).netPaise, 666090);
  assert.match(html({}, st), /Discount 10%[\s\S]*-₹740\.10[\s\S]*₹6,660\.90/);
  st.typed['qty-b'] = '';
  assert.equal(sumsOf(parts, sample(), st), null);
  assert.match(html({}, st), /opacity:\.5/);
  assert.equal(sumsOf(parts, sample(), { own: { name: '', qty: '1', price: '', tax: '', sac: '' } }).netPaise, 500000);
});

test('what save sends, and when nothing is unsaved', () => {
  assert.equal(pending(parts, sample({ lines: [line(), mine] }), {}), null);
  assert.equal(pending(parts, sample(), { typed: { address: ' Sample  Road ', subject: 'Your quote ' } }), null);
  assert.deepEqual(saveBody(parts, sample({ lines: [line(), mine] }), { typed: { gstin: '27abcde1234f1z5' } }), { items: [{ priceId: 'a', qty: 1 }, { own: true, name: 'Sample photos', qty: 2, pricePaise: 100000, taxRate: 18, sac: '' }], discount: 0, state: 'Maharashtra', gstin: '27ABCDE1234F1Z5', address: 'Sample Road' });
  assert.equal(pending(parts, sample(), { typed: { body: 'New words' } }).body, 'New words');
  assert.equal('subject' in pending(parts, sample(), { typed: { body: 'New words' } }), false);
  const half = { own: { name: 'Sample film', qty: '1', price: '', tax: '', sac: '' } };
  assert.equal(pending(parts, sample(), half, false), null);
  assert.equal(pending(parts, sample(), half).items[1].pricePaise, null);
  assert.equal(pending(parts, sample({ lines: [line(), line({ priceId: 'z', gone: true })] }), {}), null);
});

// a page made of one element, enough for what work() does with it
async function open(more = {}, { saved, act = { ok: true }, job = 'step-12', found = {} } = {}) {
  S.jobs = {};
  const got = [], done = [], went = [], el = { isConnected: true, innerHTML: '', dataset: {}, querySelector: s => found[s] ?? null };
  const ctx = { parts: { ...parts, waiting: () => () => {}, toast: () => {}, ask: o => done.push(['ask', o]) }, owner: true, go: a => went.push(a),
    api: async (path, body) => {
      got.push([path, body]);
      if (path.endsWith('/pdf')) return { src: 'data:pdf', name: 'Quote S-1.pdf' };
      if (body) return saved ?? { ...sample(more), ok: true };
      return sample(more);
    },
    act: async (path, body) => { await null; done.push([path, body]); return act; } };
  await work(el, { id: job }, ctx);
  const click = (a, v) => el.onclick({ target: { closest: () => ({ dataset: { a, v } }) } });
  const type = (id, value, extra = {}) => el.oninput({ target: { id, value, ...extra } });
  const leave = id => el.leave({ target: { id }, relatedTarget: null });
  return { el, got, done, went, click, type, leave, posts: () => got.filter(g => g[1]) };
}

test('after a change and a new yes, the old number, total and PDF are gone from the page', async () => {
  const was = { ...files }; files.read = async () => 'data:x';
  try {
    const p = await open(approved); p.type('qt-number', 'S-1'); p.type('qt-total', '5900'); await p.el.onchange({ target: { id: 'qt-pdf', files: [{ name: 'S-1.pdf', size: 100 }] } });
    const kept = S.jobs['step-12'], open2 = async (seen) => { const el = { isConnected: true, innerHTML: '', dataset: {}, querySelector: () => null }; await work(el, { id: 'step-12' }, { parts: { ...parts, waiting: () => () => {} }, api: async () => sample({ ...approved, seen }) }); return el.innerHTML; };
    assert.match(await open2('p1'), /S-1\.pdf/); assert.equal(kept.number, 'S-1'); assert.doesNotMatch(await open2('p2'), /S-1/); assert.equal(kept.pdf, undefined);
  } finally { Object.assign(files, was); }
});
test('the second click of a double click on Save never approves, and an old copy warns', async () => {
  const p = await open(); await p.el.onclick({ detail: 2, target: { closest: () => ({ dataset: { a: 'approve' } }) } }); assert.equal(p.done.length, 0);
  assert.match(workHtml(sample({ lookFirst: true }), {}, { parts, now: NOW }), /came back with an old copy[\s\S]*Papertrail/);
});

test('a box saves when it is left, untouched words are not sent, approve sends what the server answered, once', async () => {
  const p = await open({}, { saved: { ...sample({ seen: 'p2', discount: 5 }), ok: true } });
  assert.equal(p.got[0][0], '/api/quoter/jobs/12');
  p.type('qt-discount', '5');
  await p.leave('qt-discount');
  assert.deepEqual(p.posts(), [['/api/quoter/quotes/4', { items: [{ priceId: 'a', qty: 1 }], discount: 5, state: 'Maharashtra', gstin: '', address: 'Sample Road' }]]);
  await Promise.all([p.click('approve'), p.click('approve')]);
  assert.deepEqual(p.done, [['/api/quoter/quotes/4/approve', { seen: 'p2' }]]);
  const t = await open(team);
  await t.click('ask');
  assert.deepEqual(t.done, [['/api/quoter/quotes/4/ask', { seen: 'p1' }]]);
});

test('approve on unsaved words saves first; a mistake stands beside its box and the words stay', async () => {
  const p = await open({}, { saved: { error: 'Use at most 400 letters.', box: 'address' } });
  p.type('qt-address', 'Sample Lane');
  await p.click('approve');
  assert.equal(p.done.length, 0);
  assert.equal(p.posts().length, 1);
  const q = await open({}, { saved: { error: 'Choose a state from the list.', box: 'state' } });
  q.type('qt-address', 'Sample Lane');
  await q.click('save');
  const st = S.jobs['step-12'];
  const out = workHtml(sample(), st, { parts, now: NOW });
  assert.match(out, /aria-invalid="true" id="qt-state"/);
  assert.match(out, /id="qt-state-e" role="alert">.*Choose a state from the list\./);
  assert.equal(out.match(/Choose a state from the list/g).length, 1);
  assert.match(out, />\nSample Lane<\/textarea>/);
});

test('ticks, the own line and a gone line', async () => {
  const p = await open();
  p.type('qt-on-b', 'on', { checked: true });
  await p.leave('qt-on-b');
  assert.deepEqual(p.posts()[0][1].items, [{ priceId: 'a', qty: 1 }, { priceId: 'b', qty: 1 }]);
  const own = await open();
  await own.click('addown');
  own.type('qt-own-name', 'Sample film');
  await own.leave('qt-own-name');
  assert.equal(own.posts().length, 0, 'half a line waits');
  own.type('qt-own-price', '5,000');
  own.type('qt-own-tax', '18');
  await own.leave('qt-own-tax');
  assert.deepEqual(own.posts()[0][1].items[1], { own: true, name: 'Sample film', qty: 1, pricePaise: 500000, taxRate: 18, sac: '' });
  const gone = await open({ lines: [line(), line({ priceId: 'z', name: 'Sample old', gone: true })] });
  assert.match(gone.el.innerHTML, /Sample old isn&#39;t in the price list any more[\s\S]*Take it out/);
  await gone.click('takegone');
  assert.deepEqual(gone.posts()[0][1].items, [{ priceId: 'a', qty: 1 }]);
});

test('approved: copy, what number sends, checks before sending, and the PDF stays through a redraw', async () => {
  const was = { ...files }, area = { select: () => { area.selected = true; } }, status = {};
  files.read = async () => 'data:application/pdf;base64,JVBERi0=';
  try {
    const p = await open(approved, { found: { '#qt-text': area, '#qt-copied': status } });
    for (const re of [/Make it in Papertrail/, /readonly/, /accept="application\/pdf,\.pdf"/, />Send the quote<[\s\S]*>I sent it myself<[\s\S]*>Change the quote<[\s\S]*>Skip</, /It leaves by email a moment later\./]) assert.match(p.el.innerHTML, re);
    assert.equal(mains(p.el.innerHTML), 1);
    files.copy = async () => {};
    await p.click('copy');
    assert.equal(status.textContent, 'Copied');
    files.copy = async () => { throw new Error('no'); };
    await p.click('copy');
    assert.equal(status.textContent, 'Press Ctrl + C to copy');
    assert.ok(area.selected);
    await p.click('number');
    assert.match(p.el.innerHTML, /id="qt-number-e" role="alert">/);
    p.type('qt-number', ' S-1 ');
    p.type('qt-total', '4,000');
    await p.click('number');
    assert.match(p.el.innerHTML, /This is less than ₹5,000/);
    p.type('qt-total', '5,900');
    await p.click('number');
    assert.match(p.el.innerHTML, /Choose the PDF from Papertrail\./);
    await p.el.onchange({ target: { id: 'qt-pdf', files: [{ name: 'big.pdf', size: 11 * 1024 * 1024 }] } });
    assert.match(p.el.innerHTML, /This PDF is larger than 10 MB\./);
    await p.el.onchange({ target: { id: 'qt-pdf', files: [{ name: 'S-1.pdf', size: 100 }] } });
    assert.equal(p.done.length, 0);
    const again = { ...S.jobs['step-12'] };
    assert.match(workHtml(sample(approved), again, { parts, now: NOW }), /value=" S-1 "[\s\S]*value="5,900"[\s\S]*Chosen: S-1\.pdf/);
    await Promise.all([p.click('number'), p.click('number')]);
    assert.deepEqual(p.done, [['/api/quoter/quotes/4/number', { seen: 'p1', number: 'S-1', totalPaise: 590000, pdf: 'data:application/pdf;base64,JVBERi0=', contactId: 7 }]]);
    assert.equal(S.jobs['step-12'].number, undefined);
    const no = await open(approved, { act: { error: 'Another quote has this number already.', box: 'number' } });
    no.type('qt-number', 'S-1');
    no.type('qt-total', '5900');
    await no.click('numberhand');
    assert.deepEqual(no.done[0][1], { seen: 'p1', number: 'S-1', totalPaise: 590000, byHand: true });
    assert.match(no.el.innerHTML, /value="S-1"[\s\S]*Another quote has this number already\./);
    const hand = await open({ ...approved, byHand: true, why: 'No email address.' });
    assert.doesNotMatch(hand.el.innerHTML, /data-a="number"/);
    assert.match(hand.el.innerHTML, /No email address\.[\s\S]*class="btn go" data-a="numberhand"/);
    await hand.click('takeback');
    assert.deepEqual(hand.done[0], ['/api/quoter/quotes/4/take-back', {}]);
  } finally { Object.assign(files, was); }
});

test('it has a number, it is on its way, or it is unsure', async () => {
  assert.match(html(issued), /Quote S-1 has not left yet\.[\s\S]*data-a="send"[\s\S]*Save the PDF[\s\S]*Change the quote/);
  assert.match(html({ ...issued, error: 'No such mailbox' }), /It did not go: No such mailbox/);
  assert.match(html({ ...issued, byHand: true }), /class="btn go" data-a="sentbyhand">I sent it</);
  assert.doesNotMatch(html({ ...issued, ...team }), /data-a="(send|takeback)"/);
  assert.match(html({ ...issued, lookFirst: true }), /This came back with an old copy[\s\S]*It was sent[\s\S]*It was not sent, send it now/);
  assert.doesNotMatch(html({ ...issued, ...team, lookFirst: true }), /sendlooked|It was sent|Save the PDF/);
  assert.match(html({ state: 'waiting' }), /Stop it/);
  assert.doesNotMatch(html({ state: 'waiting', ...team }), /Stop it/);
  assert.match(html({ state: 'unsure' }), /Was this email sent\? Please look in the Sent folder of the mailbox[\s\S]*>Yes<[\s\S]*>No</);
  const p = await open({ ...issued, lookFirst: true });
  await p.click('sendlooked');
  await p.click('sentbyhand');
  await p.click('settle', 'no');
  assert.deepEqual(p.done, [['/api/quoter/quotes/4/send', { contactId: 7, looked: true }], ['/api/quoter/quotes/4/sent-by-hand', {}], ['/api/quoter/quotes/4/settle', { sent: false }]]);
});

test('asking about it: yes, no with why, the email, and a new version', async () => {
  const p = await open(sent, { act: { ok: true, job: 'step-20' } });
  for (const re of [/Ask Sample Gym about the quote/, /Quote S-1, ₹5,900 with GST, sent on 30 December/, /Valid until 17 January 2027/, /Asked on 2 January/, /Sample website x 1/, /class="btn go" data-a="yes">They said yes/, /Claude wrote this/, />Approve and send</]) assert.match(p.el.innerHTML, re);
  assert.equal(mains(p.el.innerHTML), 1);
  assert.match(html({ ...sent, state: 'ran out' }), /It ran out on 17 January 2027/);
  assert.match(html({ ...sent, mail: null, why: 'They stopped emails.' }), /They stopped emails\./);
  assert.match(html({ ...sent, mail: { ...sent.mail, state: 'waiting' } }), /On its way/);
  await p.click('approvemail');
  await p.click('yes');
  await p.click('newversion');
  assert.deepEqual(p.done, [['/api/quoter/quotes/4/mail/approve', { subject: 'Re: quote', body: 'Did you see it?', contactId: 7 }], ['/api/quoter/quotes/4/answer', { answer: 'yes' }], ['/api/quoter/quotes/4/new-version', {}]]);
  assert.deepEqual(p.went, ['quoter/step-20']);
  await p.click('no');
  await p.done[3][1].onYes({ querySelector: () => ({ value: 'Too high' }) });
  assert.deepEqual(p.done[4], ['/api/quoter/quotes/4/answer', { answer: 'no', why: 'Too high' }]);
  const m = await open(sent);
  m.type('qt-mail-body', 'Shall we start?');
  await m.click('approvemail');
  assert.equal(m.done.length, 0);
  assert.deepEqual(m.posts(), [['/api/quoter/quotes/4/mail', { subject: 'Re: quote', body: 'Shall we start?' }]]);
});

test('the invoice: its number and day, then paid', async () => {
  const inv = { kind: 'invoice', state: 'accepted', number: 'S-1', totalPaise: 590000 };
  const p = await open(inv);
  assert.match(p.el.innerHTML, /Make the invoice for Sample Gym[\s\S]*They said yes to quote S-1, ₹5,900 with GST\.[\s\S]*Number of the invoice[\s\S]*To be paid by/);
  p.type('qt-number', 'I-1');
  p.type('qt-due', '2999-01-02');
  await p.click('invoice');
  assert.deepEqual(p.done[0], ['/api/quoter/quotes/4/invoice', { number: 'I-1', dueAt: Date.parse('2999-01-02T00:00:00+05:30') }]);
  const i = await open({ ...inv, invoice: { number: 'I-1', dueAt: Date.parse('2020-12-31T00:00:00+05:30'), paidAt: null } });
  assert.match(i.el.innerHTML, /<p class="lt">Invoice I-1, to be paid by 31 December 2020<\/p>[\s\S]*It was paid/);
  await i.click('paid');
  assert.deepEqual(i.done[0], ['/api/quoter/quotes/4/paid', {}]);
});

test('later, and a job that is gone', async () => {
  const p = await open();
  await p.click('later');
  p.el.querySelector = s => (s === '#wd' ? { value: '2999-01-02' } : s === '#wt' ? { value: '' } : null);
  await p.el.onsubmit({ preventDefault() {} });
  assert.deepEqual(p.done[0], ['steps/12/move', { dueAt: Date.parse('2999-01-02T00:00:00+05:30'), when: 'day' }]);
  const el = { isConnected: true, dataset: {}, querySelector: () => null };
  await work(el, { id: 'step-1' }, { parts: { ...parts, waiting: () => () => {} }, api: async () => ({ error: 'This was already done.' }) });
  assert.match(el.innerHTML, /This was already done\./);
});

test('all quotes: a row opens one, read only', async () => {
  const rows = [{ id: 4, name: 'Sample Gym', number: null, state: 'draft', totalPaise: null, netPaise: 500000, at: NOW }, { id: 3, name: long, number: 'S-1', state: 'ran out', totalPaise: 590000, netPaise: 500000, at: NOW }];
  assert.match(listHtml(parts, rows), /No number yet\. ₹5,000 before GST\. Being written[\s\S]*S-1\. ₹5,900 with GST\. Ran out/);
  const asks = [{ ...rows[0], state: 'asking' }]; assert.match(listHtml(parts, asks, true), /class="mk">Look</); assert.match(listHtml(parts, asks), /class="mk">Wait</);
  assert.match(listHtml(parts, []), /No quotes yet[\s\S]*Write one from a customer&#39;s page\./);
  const got = [], done = [], went = [], el = { isConnected: true, dataset: {}, querySelector: () => null };
  const ctx = { parts: { ...parts, waiting: () => () => {} }, go: a => went.push(a), act: async (path, body) => { done.push([path, body]); return { ok: true, job: 'step-30' }; },
    api: async path => { got.push(path); return path.endsWith('/quotes') ? { rows } : sample({ ...sent, state: 'declined', answer: 'no', answeredAt: NOW, whyNot: 'Too high', error: 'x' }); } };
  await screen.views[0].show(el, ctx);
  assert.match(el.innerHTML, /href="\/quoter\/quotes\/4"/);
  const click = (a, v) => el.onclick({ target: { closest: () => ({ dataset: { a, v } }) } });
  await screen.views[0].show(el, ctx, '4');
  assert.equal(got.at(-1), '/api/quoter/quotes/4');
  assert.match(el.innerHTML, /<h2 tabindex="-1">Quote S-1 for Sample Gym[\s\S]*They said no on[\s\S]*Too high[\s\S]*Save the PDF[\s\S]*Make a new version/);
  await click('newversion');
  assert.deepEqual(done, [['/api/quoter/quotes/4/new-version', {}]]);
  assert.deepEqual(went, ['quoter/step-30']);
});

test('settings, and what the tool says about itself', () => {
  const s = { days: 14, asks: [3, 7], before: 2, brands: [{ id: 1, name: 'Demo', terms: 'Half first.' }] };
  assert.match(settingsHtml(parts, s), /value="3, 7"[\s\S]*Terms for Demo[\s\S]*Half first\.[\s\S]*Prices are in <a class="lnk" href="\/settings\/brands">Brands/);
  assert.deepEqual(settingsBody(settingsValues(s, { asks: '2 5,9', before: '', 'terms-1': 'All first.' })), { days: 14, asks: [2, 5, 9], before: null, brands: [{ id: 1, terms: 'All first.' }] });
  assert.deepEqual(screen.start, { name: 'Write a quote', choose: 'customer', step: 'quote' });
  assert.deepEqual(screen.views.map(v => [v.id, v.name, v.line]), [['quotes', 'All quotes', 'Every quote, and what came of it']]);
  assert.equal(screen.settings.line, 'How long a quote is valid, and when to ask');
});
