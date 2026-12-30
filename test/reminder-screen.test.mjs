import assert from 'node:assert/strict';
import test from 'node:test';
import * as parts from '../base/ui/parts.mjs';
import screen, { draftOf, messageHtml, S, settingsBody, settingsHtml } from '../tools/reminder/screen.mjs';

const BAD = '<img src=x onerror=alert(1)>"', now = Date.parse('2026-12-30T17:00:00+05:30');
const m = (d = {}) => ({ subject: 'Socket needs you: 1 thing', text: 'Late: 1 call.', next: now + 90 * 60_000, on: true, address: 'owner@media.example', ready: true, health: [], late: [], sent: [], ...d }), html = (d) => messageHtml(parts, m(d), now);
const s = (d = {}) => ({ on: true, evening: '18:30', morning: '09:00', days: [1, 2], quiet: ['docker'], address: 'me@home.example', checks: [{ id: 'docker', name: 'Google Maps search' }, { id: 'disk', name: 'Space on the disk' }], ...d });
const page = (answers) => {
  const el = { isConnected: true, innerHTML: '', dataset: {}, errors: {}, querySelector: () => null }, calls = [];
  const api = async (url, body) => { calls.push([url, body]); return answers.shift() ?? {}; };
  const ctx = { parts: { ...parts, waiting: () => () => {}, fieldError: (_, id, t) => { el.errors[id] = t; }, toast: t => { el.toast = t; } }, api, act: api }; return { el, ctx, calls };
};

test('everything from the server is escaped', () => {
  const all = html({ subject: BAD, text: BAD, address: BAD, health: [{ id: 'x', name: BAD, state: 'broken', why: BAD, fix: BAD }], late: [{ id: BAD, tool: 'caller', title: BAD, line: BAD, dueAt: now, when: 'day' }], sent: [{ kind: 'evening', at: now, subject: BAD, text: BAD, state: 'sent' }] })
    + settingsHtml(parts, draftOf(s({ address: BAD, checks: [{ id: BAD, name: BAD }] }))); assert.doesNotMatch(all, /<img/); assert.match(all, /&lt;img/);
});
test('the message, when it leaves, and one main button that is off when nothing can be sent', () => {
  assert.match(html(), /Late: 1 call\./); assert.match(html(), /leaves today at 6:30 pm/); assert.match(html({ next: now }), /in a minute/); assert.match(html({ next: now, ready: false }), /leaves as soon as it can be sent/); assert.match(html({ next: now + 86_400_000 }), /leaves tomorrow at 5:00 pm/); assert.match(html({ next: Date.parse('2027-01-03T18:30:00+05:30') }), /leaves on 3 January 2027 at 6:30 pm/); assert.match(html({ on: false, next: null }), /doesn't send now/);
  assert.equal(html().match(/btn go/g).length, 1); assert.doesNotMatch(html(), /disabled/); assert.match(html({ ready: false }), /mailbox is not connected[\s\S]*disabled/); assert.match(html({ address: '' }), /no address yet[\s\S]*disabled/);
});
test('what is not checked is never shown as working', () => { const h = (state) => html({ health: [{ id: 'x', name: 'Backup', state }] }); assert.match(h('works'), /chip ok[\s\S]*Working/); for (const x of ['not checked', 'other']) assert.match(h(x), /chip warn[\s\S]*Not checked/); assert.match(h('broken'), /chip late[\s\S]*Not working/); assert.match(html({ sent: [{ kind: 'now', at: now, subject: 'a', text: 'b', state: null }] }), /Not checked/); });
test('sending one now happens once, and looking again really looks', async () => {
  const { el, ctx, calls } = page([m(), { ok: true }, m(), m()]); await screen.views[0].show(el, ctx); const b = { dataset: { a: 'now' } }, e = { target: { closest: () => b } }; await Promise.all([el.onclick(e), el.onclick(e)]);
  assert.equal(calls.filter(c => c[0].endsWith('send-now')).length, 1); await el.onclick({ target: { closest: () => ({ dataset: { a: 'look' } }) } }); assert.match(calls.at(-1)[0], /fresh=1/);
});
test('settings: what is ticked is what is saved, and a mistake stands beside its box', async () => {
  S.typed = null; const { el, ctx, calls } = page([s(), { error: 'No.', box: 'address' }, { ok: true, said: 'Saved' }]); await screen.settings.show(el, ctx); const put = (t) => el.oninput({ target: { dataset: {}, ...t } }), send = () => el.onsubmit({ preventDefault() {} });
  put({ id: 'rm-evening', value: '19:00' }); put({ checked: true, dataset: { k: 'days', v: '0' } }); put({ checked: false, dataset: { k: 'days', v: '1' } }); put({ checked: true, dataset: { k: 'quiet', v: 'docker' } }); put({ checked: false, dataset: { k: 'quiet', v: 'disk' } }); el.querySelector = () => ({ focus() {} }); put({ checked: false, dataset: { k: 'morningOn' } });
  await send(); assert.deepEqual(calls.at(-1)[1], { on: true, evening: '19:00', morning: '', days: [2, 0], quiet: ['disk'], address: 'me@home.example' }); assert.equal(el.errors['rm-address'], 'No.'); assert.ok(S.typed); await send(); assert.equal(el.toast, 'Saved'); assert.equal(S.typed, null); assert.equal(settingsBody(draftOf(s())).morning, '09:00');
});
