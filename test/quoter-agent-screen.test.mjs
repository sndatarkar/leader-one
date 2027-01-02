import test from 'node:test';
import assert from 'node:assert/strict';
import * as ask from '../base/ui/ask.mjs';
import * as parts from '../base/ui/parts.mjs';
import { askOf, mustChoose, pendingMail, quoteHtml, S, work, workHtml } from '../tools/quoter/screen.mjs';

const NOW = Date.parse('2027-01-03T15:00:00+05:30');
const price = (id, name) => ({ id, name, pricePaise: 500000 });
const line = (priceId, name) => ({ priceId, name, qty: 1, pricePaise: 500000, taxRate: 18, sac: '', fullPaise: 500000, discountPaise: 0, netPaise: 500000, own: false, gone: false });
const chosen = (more = {}) => ({ at: NOW, items: [{ id: 'a', because: 'they want a website', check: true }], missing: [], ...more });
const sample = (more = {}) => ({ kind: 'quote', id: 4, state: 'draft', error: null, customer: { id: 3, name: 'Sample Gym' }, brand: { id: 1, name: 'Demo' }, step: null,
  lines: [line('a', 'Sample website')], fullPaise: 500000, discountPaise: 0, netPaise: 500000, discount: 0, prices: [price('a', 'Sample website'), price('b', 'Sample hosting')], noPrices: false, taxes: [18],
  stateName: 'Maharashtra', gstin: '', address: 'Sample Road', validUntil: NOW, terms: '', subject: 'Your quote', body: 'Hello', seen: 'p1', problem: null,
  contacts: [], byHand: false, why: null, test: false, number: null, totalPaise: null, file: false, lookFirst: false, sentAt: null, answer: null, answeredAt: null, whyNot: null, replaces: null,
  text: null, mail: null, mailsSent: [], invoice: null, may: { approve: true, ownLine: true, invoice: true }, chosen: chosen(), gstProblem: null, ...more });
const html = more => workHtml(sample(more), {}, { parts, now: NOW });

test('the quote says who chose, why, and what to check', () => {
  const out = html();
  assert.match(out, /<h3>Items<\/h3><div id="qt-p-chosen"[^>]*>[\s\S]*Chosen by the agent<\/b>The reason stands under each item\./);
  assert.match(out, /Because: “they want a website”/);
  assert.match(out, /<span class="chip warn"><svg[^>]*>.*?<\/svg>Check the number<\/span>/);
  assert.match(out, /aria-label="How many of Sample website\. Check the number"/);
  const sure = html({ chosen: chosen({ items: [{ id: 'a', because: 'they want a website', check: false }] }) });
  assert.match(sure, /Because:/);
  assert.match(sure, /aria-label="How many of Sample website"/);
  assert.doesNotMatch(sure, /Check the number|Missing from this quote/);
  assert.match(quoteHtml(parts, sample()), /<p class="s">Chosen by the agent<\/p>/);
  for (const none of [null, undefined, chosen({ items: [], missing: ['Sample film'] })]) assert.doesNotMatch(quoteHtml(parts, sample({ chosen: none })), /Chosen by the agent/);
  assert.doesNotMatch(html({ chosen: undefined, gstProblem: undefined }), /Chosen by the agent|Because:|class="msg/);
});

test('what is missing stands there, also without items', () => {
  const out = html({ lines: [], chosen: chosen({ items: [], missing: ['Sample film', 'Sample song'] }) });
  assert.match(out, /class="msg warn">.*Missing from this quote<\/b><span>Sample film, Sample song<\/span>/);
  assert.doesNotMatch(out, /Chosen by the agent|Because:/);
});

test('a wrong GST number is said before any item is chosen', () => {
  assert.match(html({ lines: [], chosen: null, gstProblem: 'A GST number has 15 letters.' }), /<h3>Items<\/h3>[\s\S]*Check their GST number<\/b>A GST number has 15 letters\.[\s\S]*qt-on-a/);
});

test('a reason is escaped, and a Marathi one has its lang', () => {
  const bad = '<img src=x onerror=alert(1)>';
  assert.match(html({ lines: [], chosen: null, addressProblem: 'Use at most 400 letters.' }), /Check their address<\/b>Use at most 400 letters\./);
  const out = html({ gstProblem: bad, addressProblem: bad, chosen: chosen({ items: [{ id: 'a', because: bad, check: true }], missing: [bad] }) });
  assert.doesNotMatch(out, /<img/);
  assert.match(out, /Because: “&lt;img/);
  const mr = html({ chosen: chosen({ items: [{ id: 'a', because: 'त्यांना वेबसाइट हवी', check: false }], missing: ['नमुना चित्रफीत'] }) });
  assert.match(mr, /<p class="s" style="overflow-wrap:anywhere;margin:-16px 0 8px" lang="mr">Because: “त्यांना वेबसाइट हवी”<\/p>/);
  assert.match(mr, /<span lang="mr">नमुना चित्रफीत<\/span>/);
});

test('a team member sees it too', () => {
  const out = html({ taxes: [], may: { approve: false, ownLine: false, invoice: false } });
  for (const re of [/Chosen by the agent/, /Because: “they want a website”/, /Check the number<\/span>/]) assert.match(out, re);
});

test('an unticked item has no reason', () => {
  const out = workHtml(sample(), { typed: { 'on-a': false } }, { parts, now: NOW });
  assert.doesNotMatch(out, /Because:|Check the number/);
  assert.doesNotMatch(html({ lines: [] }), /Because:/);
});

test('after a save it is gone, without drawing the page again, and the cursor stays', async () => {
  S.jobs = {};
  const box = () => ({ innerHTML: 'as drawn', contains: () => true });
  const found = { '#qt-p-chosen': box(), '#qt-p-row-a': box() }, cursor = [];
  found['#qt-qty-a'] = { value: '2', focus: () => cursor.push('focus'), setSelectionRange: (a, b) => cursor.push(a, b) };
  const el = { isConnected: true, innerHTML: '', dataset: {}, contains: () => true, querySelector: s => found[s] ?? null };
  const after = sample({ lines: [{ ...line('a', 'Sample website'), qty: 2 }], chosen: null, seen: 'p2' });
  await work(el, { id: 'step-12' }, { parts: { ...parts, waiting: () => () => {} }, api: async (path, body) => (body ? { ...after, ok: true } : sample()) });
  const drawn = el.innerHTML;
  globalThis.document = { activeElement: { id: 'qt-qty-a', value: '2', selectionStart: 1, selectionEnd: 1 } };
  try {
    el.oninput({ target: { id: 'qt-qty-a', value: '2' } });
    await el.leave({ target: { id: 'qt-qty-a' }, relatedTarget: null });
  } finally { delete globalThis.document; }
  assert.equal(el.innerHTML, drawn);
  assert.equal(found['#qt-p-chosen'].innerHTML, '');
  assert.match(found['#qt-p-row-a'].innerHTML, /value="2"/);
  assert.doesNotMatch(found['#qt-p-row-a'].innerHTML, /Because:|Check the number/);
  assert.deepEqual(cursor.slice(-3), ['focus', 1, 1]);
});

// ---------- the email that asks about a quote ----------
const P = { ...parts, ...ask };
const mail = (more = {}) => ({ id: 7, subject: 'Your quote', body: 'Did you look at it?', by: 'claude', state: 'draft', error: null, version: 1, agent: 'quoter', check: null, asked: { comments: [], why: null, no: null }, ...more });
const asks = (m, st = {}) => workHtml(sample({ kind: 'quote_answer', state: 'sent', number: 'S1', totalPaise: 590000, sentAt: NOW, chosen: null, mail: mail(m) }), st, { parts: P, now: NOW });
const said = (state, more = {}) => ({ comments: [{ id: 3, text: 'Make it shorter', state, before: null, putBack: false, ...more }], why: null, no: null });

test("the quote names Quoter's agent when a run chose the items", () => assert.match(html({ chosenBy: 'quoter' }), /Chosen by Quoter&#39;s agent<\/b>/));
test('the email says who wrote it, whether it was checked, and offers Ask for changes', () => {
  assert.match(asks(), /Written by Quoter[\s\S]*Not checked yet[\s\S]*Approve and send[\s\S]*Ask for changes/);
  assert.match(asks({ check: { holds: false, why: '<b>' } }), /Wrong: &lt;b&gt;/);
  assert.match(asks({ agent: null, check: undefined }), /Claude wrote this/);
  assert.doesNotMatch(asks({ by: 'person', agent: null, check: undefined }), /Claude wrote|Written by|class="chip/);
  assert.match(asks({ asked: { comments: [], why: null, no: 'This text holds a price' } }), /This text holds a price/);
  assert.doesNotMatch(asks({ asked: { comments: [], why: null, no: 'This text holds a price' } }), /Ask for changes/);
});
test('nobody types or approves while it is written again, and the answer buttons still work', () => {
  const h = asks({ asked: said('working') });
  assert.match(h, /Being written again[\s\S]*data-ask="stop"/);
  assert.equal((h.match(/ readonly/g) ?? []).length, 2);
  assert.match(h, /data-a="approvemail"[^>]*disabled/);
  assert.doesNotMatch(h, /data-a="(yes|no)"[^>]*disabled/);
  assert.match(asks({ asked: { ...said('waits'), why: "Quoter's agent is off." } }), /Make it shorter[\s\S]*agent is off\.[\s\S]*Take back/);
  assert.match(asks({ asked: said('written', { before: { subject: 'Old', body: 'The old words' } }) }), /Written again[\s\S]*The old words[\s\S]*Put it back/);
  for (const c of [said('written', { putBack: true }), said('closed'), undefined]) assert.deepEqual(askOf(c), {});
});
test('words typed into the text from before wait for a choice', () => {
  const j = sample({ kind: 'quote_answer', state: 'sent', mail: mail({ version: 2 }) }), st = { mail: { body: 'My own words' }, mailBase: 1 };
  assert.equal(mustChoose(j, st), true); assert.equal(pendingMail(j, st).version, 1);
  const h = workHtml({ ...j, totalPaise: 1, sentAt: NOW }, st, { parts: P, now: NOW });
  assert.match(h, /There is a new version[\s\S]*Did you look at it\?[\s\S]*Keep my words[\s\S]*My own words/); assert.match(h, /data-a="approvemail"[^>]*disabled/); assert.doesNotMatch(h, /Ask for changes/);
  assert.equal(mustChoose(j, { mail: { body: 'My own words' }, mailBase: 2 }), false);
});
