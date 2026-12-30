import test from 'node:test';
import assert from 'node:assert/strict';
import { filterRows, furthest, rowHtml } from '../base/ui/customers.mjs';
import { changed, isLate, lastCall, nextStage, pageHtml, safeUrl, suggested } from '../base/ui/customer.mjs';
import { actions } from '../base/ui/find.mjs';

const NOW = Date.parse('2026-12-29T12:00:00+05:30'), HOSTILE = '<img src=x onerror=alert(1)>';

test('furthest status of all brands, or of the chosen one', () => {
  assert.equal(furthest({ 1: 'contacted', 2: 'interested' }), 'interested');
  assert.equal(furthest({ 1: 'lost', 2: 'new' }), 'new');
  assert.equal(furthest({ 1: 'lost' }), 'lost');
  assert.equal(furthest({ 1: 'client' }, 2), 'new');
  assert.equal(furthest({}), 'new');
});

test('filter by words, status, never and brand', () => {
  const list = [{ name: 'Sample Eye Care', area: 'Demo Peth', brands: { 1: 'new' } }, { name: 'Demo Salon', brands: { 2: 'client' } }, { name: 'Example Clinic', never: true, brands: {} }];
  const names = (f) => filterRows(list, f).map((c) => c.name);
  assert.deepEqual(names({ q: 'peth eye' }), ['Sample Eye Care']);
  assert.deepEqual(names({ status: 'never' }), ['Example Clinic']);
  assert.deepEqual(names({ status: 'new' }), ['Sample Eye Care']);
  assert.deepEqual(names({ brand: 2 }), ['Demo Salon', 'Example Clinic']);
});

test('late: a promised time after 15 minutes, a day once it has passed', () => {
  assert.equal(isLate({ when: 'at', dueAt: NOW - 16 * 60_000 }, NOW), true);
  assert.equal(isLate({ when: 'at', dueAt: NOW - 14 * 60_000 }, NOW), false);
  assert.equal(isLate({ when: 'day', dueAt: NOW - 11 * 3_600_000 }, NOW), false);
  assert.equal(isLate({ when: 'day', dueAt: NOW - 13 * 3_600_000 }, NOW), true);
  assert.equal(isLate(null, NOW), false);
});

test('only http and https become links', () => {
  assert.equal(safeUrl('example.com'), 'https://example.com/');
  assert.equal(safeUrl('http://example.com/a'), 'http://example.com/a');
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'file:///c:/x', '', null]) assert.equal(safeUrl(bad), null);
});

test('the wire, the suggested step, the last phone talk and what changed', () => {
  const wire = [{ tool: 'leader', done: true }, { tool: 'mailer', done: false }, { tool: 'caller', done: true }, { tool: 'maker', done: false }];
  assert.equal(nextStage(wire), 3);
  assert.equal(nextStage([{ done: true }]), -1);
  assert.equal(suggested([{ type: 'call', tool: 'caller' }, { type: 'sample', tool: 'maker' }], wire), 'sample');
  assert.equal(lastCall([{ what: 'note' }, { what: 'call', at: 2 }, { what: 'call', at: 1 }]).at, 2);
  assert.equal(lastCall([]), null);
  assert.deepEqual(changed({ name: 'Demo', area: null }, { name: 'Demo ', area: '', phone: '', city: 'Demo City' }), { city: 'Demo City' });
});

test('a row says the last thing, how far they are and the next step, with the face of its tool', () => {
  const c = { id: 7, name: 'Sample Clinic', area: 'Demo Peth', brands: { 1: 'interested' }, last: { what: 'call', at: NOW }, next: { type: 'quote', tool: 'quoter', when: 'day', dueAt: NOW } };
  const html = rowHtml(c, { now: NOW, current: true });
  for (const want of [/href="\/customers\/7"/, /aria-current="true"/, /Demo Peth\. Call, /, /Interested/, /Write quote, /, /var\(--quoter\)/, /class="lg/]) assert.match(html, want);
  const none = rowHtml({ ...c, last: null, next: null, area: null }, { now: NOW });
  assert.doesNotMatch(none, /class="lg|aria-current|undefined|null|Write quote/);
  assert.doesNotMatch(rowHtml({ ...c, never: true, next: null }, { now: NOW }), /class="lg/);
});

test('a hostile name stays text, in a row and on the page', () => {
  const row = rowHtml({ id: 1, name: HOSTILE, area: HOSTILE, brands: {}, next: { type: 'call', tool: 'caller', when: 'day', dueAt: NOW - 90_000_000 } }, { now: NOW });
  assert.ok(!row.includes('<img') && row.includes('Late'));
  const page = pageHtml({
    customer: { id: 1, name: HOSTILE, kind: HOSTILE, website: 'javascript:alert(1)', notes: HOSTILE, never: true, facts: {}, brands: {}, contacts: [{ id: 2, kind: 'phone', value: HOSTILE, person: HOSTILE, wrong: false }] },
    history: [{ what: 'call', at: NOW, said: HOSTILE, tool: 'caller' }], steps: [], wire: [], can: [{ type: 'call', tool: 'caller' }],
  }, { owner: false, brands: [{ id: 1, name: HOSTILE }], tools: [] }, 30, NOW);
  assert.ok(!page.includes('<img') && !page.includes('href="javascript'));
  assert.ok(!page.includes('data-a="step"') && !page.includes('data-a="allow"') && !page.includes('data-a="never"'));
  assert.ok(page.includes('Not checked'));
  assert.deepEqual([page.match(/<h2/g).length, page.includes('<h1')], [1, false]); // the page behind it has the h1
});

test('a number in Hindi digits can be called, and someone who said no has no link at all', () => {
  const page = (never) => pageHtml({ customer: { id: 1, name: 'Demo Shop', brands: {}, facts: {}, never, contacts: [{ id: 1, kind: 'phone', value: '९०००० २०००१' }, { id: 2, kind: 'email', value: 'demo@example.com' }] }, history: [], steps: [], wire: [], can: [] }, { brands: [], tools: [], owner: true });
  assert.match(page(false), /href="tel:9000020001"/); assert.match(page(false), /href="mailto:demo@example.com"/);
  assert.doesNotMatch(page(true), /tel:|mailto:/);
});

test('search offers a team member no settings but Look', () => {
  const ctx = { owner: false, tools: [] };
  assert.deepEqual(actions('settings', ctx).map((a) => a.id), ['look']);
  assert.equal(actions('quote', ctx)[0].type, 'quote');
});

test('with a brand chosen, the band counts the customers of that brand', async () => {
  const { show } = await import('../base/ui/customers.mjs'), el = { isConnected: true, innerHTML: ' ', querySelector: () => null, classList: { toggle() {} } };
  const customers = [{ id: 1, name: 'Demo Shop', brands: { 1: 'new' } }, { id: 2, name: 'Sample Gym', brands: { 2: 'new' } }, { id: 3, name: 'Sample Salon', brands: { 1: 'new' } }];
  for (const [brand, want] of [[0, '3 customers'], [1, '2 customers'], [2, '1 customer'], [3, 'No customers yet']]) {
    await show(el, '', { brand, brands: [1, 2, 3].map(id => ({ id, name: `Brand ${id}` })), title() {}, api: async () => ({ customers, doubles: 0 }) });
    assert.ok(el.innerHTML.includes(`${want}</h1>`), `${brand}: ${el.innerHTML.slice(0, 300)}`);
  }
});

test('an answer that comes after the person moved on changes nothing, also not the tab', async () => {
  for (const [page, sub] of [['customers', ''], ['customers', '3'], ['customers', 'doubles']]) {
    const { show } = await import(`../base/ui/${page}.mjs`), titles = [], el = { isConnected: true, innerHTML: 'as it was', querySelector: () => null };
    const ctx = { title: t => titles.push(t), api: async () => { el.isConnected = false; return { customer: { id: 3, name: 'Sample Clinic' }, customers: [] }; } };
    await show(el, sub, ctx); assert.deepEqual([titles, el.innerHTML], [[], 'as it was'], page);
  }
});
