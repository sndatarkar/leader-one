// "Start the day", /today/start: what waits now, one thing at a time, in the order the server gives. It is another way through the list of Today, never a second list:
// each thing is drawn by the same screen, and what is dealt with is gone from both. Which ones were left for later is known only in this browser, for this day.
import { STEP, band, btn, esc, icon, mod, own, row, socket, when, wrong } from './parts.mjs';
import { address } from './address.mjs';
import { stateLine } from './agents.mjs';
import { leave, sayKept } from './ask.mjs';
import { brandJobs, dateOf, doneHtml, drawWork, timeOf, toolName, total } from './today.mjs';

const MINUTE = 60_000, LONG = 3 * MINUTE, CALM = 800, MORNINGS = 7; // CALM: milliseconds
const PARTS = { answers: 'Customers who wait', quotes: 'Quotes and invoices', today: 'Late, or with a time', questions: 'Questions for you', proposals: 'Proposals', drafts: 'Drafts to approve', rest: 'Also for today' };
const at = (id) => address('today', 'start', id);

// ---------- where the person is (pure) ----------
// One stop for each item of the server: a job of Today, or a proposal, which the Manager's screen draws
export const stopOf = (x) => ({ part: x.part, ...(x.job ?? { id: `proposal-${x.proposal.id}`, tool: 'manager', type: 'proposal', brandId: x.proposal.brandId, customerId: x.proposal.customerId, title: 'A proposal', proposal: x.proposal }) });
// was: the place from before, or nothing. want: the id in the address. { st, cur }: the place now, and the stop to show, or null at the end.
// did: the ids of what something was done with in this tab, or true for the open one. leave: the id of the one that was just left, also when a new day began meanwhile.
// st: { on: the day, done: { id: part }, left: [id], open: { id, part, i: its place }, at, ms }. What was open and is gone after something was done here was dealt with. Gone without that, somebody else did it, and it isn't counted, and what Undo brought back was not
export function walk(was, { on, stops, want = '', now, did = true, leave: off }) {
  const st = was?.on === on ? { ...was, done: { ...was.done } } : { on, done: {}, left: [], open: off ? was?.open ?? null : null, at: 0, ms: 0 }, here = new Set(stops.map(x => x.id));
  if (off) st.left = [...new Set([...st.left, off])];
  st.parts = Object.fromEntries([...Object.entries(was?.parts ?? {}), ...(st.open ? [[st.open.id, st.open.part]] : [])].slice(-50)); // what was open in this tab: a slow yes may come back after the person went on
  for (const id of did === true ? [st.open?.id] : did || []) if (id && !here.has(id) && st.parts[id]) st.done[id] = st.parts[id];
  for (const id of Object.keys(st.done)) if (here.has(id)) delete st.done[id];
  st.left = st.left.filter(id => here.has(id));
  if (st.at) st.ms += Math.min(Math.max(0, now - st.at), LONG); // longer than that they did something else
  // The next one below what was dealt with or left, so somebody who began with the drafts stays there. After the last it begins at the top again
  const free = x => !st.left.includes(x.id), from = st.open && !(here.has(st.open.id) && !st.left.includes(st.open.id)) ? st.open.i ?? 0 : 0;
  const cur = stops.find(x => x.id === want) ?? stops.slice(from).find(free) ?? stops.find(free) ?? null;
  st.open = cur && { id: cur.id, part: cur.part, i: stops.indexOf(cur) }; st.at = cur ? now : 0;
  return { st, cur };
}
// How long as many things took before, in words. '' until there are seven mornings to go by: [{ on, n, ms }]
export function takes(mornings, n) {
  if (mornings.length < MORNINGS || !n) return ''; const each = mornings.map(m => m.ms / m.n).sort((a, b) => a - b), min = Math.max(1, Math.round(each[Math.floor(each.length / 2)] * n / MINUTE));
  return `About ${min} ${min === 1 ? 'minute' : 'minutes'}, going by your last ${mornings.length} mornings`;
}
// When there is a reason to look again
export function comeBack(jobs, now) {
  const next = jobs.filter(j => j.when === 'at' && j.dueAt > now && dateOf(j.dueAt) === dateOf(now)).sort((a, b) => a.dueAt - b.dueAt)[0]; if (next) return `${when(next.dueAt, 'at', now)}: ${next.title}${STEP[next.type] ? `, ${STEP[next.type].toLowerCase()}` : ''}.`;
  const later = jobs.filter(j => j.group === 'later').sort((a, b) => a.dueAt - b.dueAt)[0]; return later ? `The next thing is for ${when(later.dueAt, 'day', now).replace('Tomorrow', 'tomorrow')}. A reply shows up in Today by itself.` : 'Nothing has a day yet. A reply shows up in Today by itself.';
}

// ---------- kept in this browser ----------
// ponytail: another browser starts the day anew. That loses nothing, because what was dealt with is known to the app
const memory = new Map(), read = (key) => { try { return JSON.parse(localStorage.getItem(key)) ?? memory.get(key); } catch { return memory.get(key); } }, write = (key, v) => { memory.set(key, v); try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* no storage */ } };
// What is open belongs to the tab: two tabs go their own ways, and share what was done and left
const tabOf = (ctx) => { try { return JSON.parse(sessionStorage.getItem(`open-${ctx.user.id}`)) ?? memory.get('open') ?? {}; } catch { return memory.get('open') ?? {}; } }, setTab = (ctx, v) => { memory.set('open', v); try { sessionStorage.setItem(`open-${ctx.user.id}`, JSON.stringify(v)); } catch { /* no storage */ } };
const dayKey = (ctx) => `day-${ctx.user.id}`, pastKey = (ctx) => `mornings-${ctx.user.id}`, past = (ctx) => { const list = read(pastKey(ctx)); return Array.isArray(list) ? list.filter(m => m?.n > 0 && m.ms > 0) : []; };
// For the band of Today: the words of its button, and how long it may take
export function invite(ctx, n, now) { const st = read(dayKey(ctx)), begun = st?.on === dateOf(now) && (Object.keys(st.done).length || st.left.length); return { button: btn(begun ? 'Go on with the day' : 'Start the day', { href: '/today/start' }), line: takes(past(ctx), n) }; }

// ---------- what is shown (pure) ----------
const num = (n) => n.toLocaleString('en-IN');
export function wayHtml(stops, st, cur) {
  return Object.entries(PARTS).map(([part, name]) => {
    const mine = stops.filter(x => x.part === part), n = total(mine), on = cur?.part === part; if (!n && !Object.values(st.done).includes(part)) return '';
    const first = mine.find(x => !st.left.includes(x.id)) ?? mine[0], inside = `${n ? '' : icon('Done')}<span>${name}</span>${n ? `<em class="n">${num(n)}<span class="sr"> left</span></em>` : '<span class="sr">, done</span>'}`;
    return `<li class="${on ? 'on' : n ? '' : 'ok'}">${first && !on ? `<a href="${esc(at(first.id))}">${inside}</a>` : `<span${on ? ' aria-current="step"' : ''}>${inside}</span>`}</li>`;
  }).join('');
}
// more: how many stand folded behind these, and come up when there is room
export function shellHtml({ stops, st, cur, more, name, now }) {
  const done = Object.keys(st.done).length, left = total(stops), far = `${done ? `${num(done)} done, ` : ''}${num(left)} left`; // the same number as on Today
  return `<section class="pane br" style="${own('socket')}" data-job="${esc(at(cur.id))}" aria-label="Start the day"><header class="hd"><span class="mod">${socket(34, 'hello')}</span><div class="g"><h1 tabindex="-1">Start the day</h1><span class="s n">${far}</span></div>${btn('Leave it for now', { a: 'br-leave' })}${btn('Stop here', { href: '/today' })}</header>`
    + `<span class="br-bar" aria-hidden="true"><i style="width:${Math.round(100 * done / (done + left + more))}%"></i></span><p class="br-say" role="status"></p><div class="br-in"><div class="work" style="${own(cur.face ?? cur.tool)}"></div><nav class="br-way" aria-label="Parts of the day"><ol>${wayHtml(stops, st, cur)}</ol>${more ? `<p class="s">${num(more)} more ${more === 1 ? 'draft comes' : 'drafts come'} up after these.</p>` : ''}<ul class="br-keys s"><li><kbd>Ctrl</kbd> <kbd>Enter</kbd> green button</li><li><kbd>→</kbd> leave it for now</li><li><kbd>Esc</kbd> stop here</li></ul></nav></div></section>`
    + `<template>${`<p class="br-who">${mod(cur.face ?? cur.tool, 24)}<b>${esc(name)}</b>${timeOf(cur, now) ? `<span class="${cur.group === 'late' ? 'lt' : 's'} n">${esc(timeOf(cur, now))}</span>` : ''}${st.left.includes(cur.id) ? '<span class="s">You left this for later</span>' : ''}</p>`}</template>`;
}
const many = (n) => `${num(n)} ${n === 1 ? 'thing' : 'things'}`;
// agents: null for a team member, because the owner runs them
export function endHtml({ stops, st, jobs, agents, done, tools, now }) {
  const n = Object.keys(st.done).length, left = total(stops), on = (agents?.agents ?? []).filter(a => a.state !== 'off');
  const team = !agents ? '' : agents.error ? '<p class="s">This did not load. Look in Settings, Agents.</p>' : on.length ? `<ul class="br-team">${on.map(a => { const [pic, text, kind = ''] = stateLine(a, now); return `<li>${mod(a.tool, 28, a.state !== 'working')}<div class="g"><b>${esc(a.name)}</b><p class="ag-now ${kind}">${icon(pic)}<span>${esc(text)}</span></p></div></li>`; }).join('')}</ul>` : `<p>No agent is on, so nothing is written by itself. Every tool works without them.</p><div class="acts">${btn('Look at the agents', { href: '/settings/agents' })}</div>`;
  return `<div class="page">${band({ tool: 'socket', name: 'Start the day', title: left ? `${many(left)} left for later` : n ? 'All done' : 'Nothing waits for you', line: n ? `You dealt with ${many(n)} today.` : left ? 'Go through them now, or come back at any time.' : 'Everything that waited is dealt with.', button: btn('Back to Today', { href: '/today' }), asleep: !left })}`
    + (left ? `<section class="card list" aria-label="Left for later"><h2>Left for later <span class="n">${num(left)}</span></h2><div class="acts">${btn('Go through them now', { a: 'br-again', kind: 'go' })}</div>${stops.map(x => row({ href: at(x.id), tool: x.face ?? x.tool, title: x.title, line: x.line || STEP[x.type] || '', time: x.dueAt ? when(x.dueAt, x.when, now) : x.time, late: x.group === 'late', current: false })).join('')}</section>` : '')
    + `<div class="beside"><div class="side2"><section class="card pad"><h2>When to come back</h2><p>${esc(comeBack(jobs, now))}</p></section>${team && `<section class="card pad"><h2>What your team does</h2>${team}</section>`}</div><div class="side2">${doneHtml(done, tools)}</div></div></div>`;
}

// ---------- one rule: nothing acts before it can have been read ----------
// People approve real emails here. In the job, and in the small window it opens, no button and no form works in the first CALM milliseconds after the job was drawn, after any part of it was drawn anew,
// and after the last press. What only opens something (details, plain links) works at once, and so does what stands around the job: Leave, Stop and Undo. It looks at the page and not at words, so no tool has to do anything for it
let last = 0, mine = false, sent = null, down = null, early = -Infinity; // early: the last press that was refused. last: when it was drawn or pressed. mine: Ctrl + Enter presses by itself. sent: the form whose button was just let through. down: where the mouse went down in time
const PLACES = '#app .br .work, #ask', TYPING = 'input, textarea, select, [contenteditable="true"]', ACTS = 'button, a[data-a], input[type="submit"], input[type="button"]', NOTES = '[role="status"], [aria-live]'; // NOTES: "Saved" and the like, which change while somebody types
const day = () => document.querySelector('#app .br'), now0 = () => performance.now(), soon = () => now0() - last < CALM;
const say = (text) => { const w = document.querySelector('#ask[open] [data-wrong]'), p = day()?.querySelector('.br-say'); if (w) { w.textContent = text; w.hidden = !text; } else if (p) p.textContent = text; };
const EARLY = 'Too early: this has just come up or changed. Look at it, then press again.';
function stop(e) { e.preventDefault(); e.stopImmediatePropagation(); last = early = now0(); say(EARLY); }
function guard(e) {
  if (mine || !day() || !e.target.closest?.(PLACES)) return;
  if (e.type === 'submit') { const own = sent === e.target; sent = null; if (own) return; return soon() ? stop(e) : void (last = now0()); } // own: its button was pressed and let through
  const b = e.target.closest(ACTS); if (!b || b.disabled || b.matches('[data-no]')) return;
  // A click counts from when the mouse went down: a box that is left in the same moment may draw a part of the job anew
  if (soon() && !(e.detail && down === b)) return stop(e);
  last = now0(); down = null; say(''); sent = b.type === 'submit' ? b.form : null; if (sent) setTimeout(() => { sent = null; });
}
// A tool may take number keys as results
function digits(e) {
  if (!/^\d$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey || !day() || e.target.closest?.(TYPING) || document.querySelector('dialog[open]')) return;
  if (soon()) stop(e); else last = now0();
}
// What was drawn anew, seen by the elements themselves: the same words in a new button are a new button
const fresh = (m) => !m.target.closest?.(NOTES) && !m.target.parentElement?.closest(NOTES) && (m.type === 'childList' ? [...m.addedNodes].some(n => n.nodeType === 1) || (m.addedNodes.length > 0 && !!m.target.closest?.('button')) : m.type === 'attributes' ? m.attributeName === 'open' ? m.target.id === 'ask' : m.target.matches(ACTS) || m.target.querySelector(ACTS) : !!m.target.parentElement?.closest('button'));
const eye = typeof MutationObserver === 'undefined' ? null : new MutationObserver(list => { if (list.some(fresh)) last = now0(); });

const MAY = /^(Approve|Save|Send|Answer|Ask|Make|Write|Open|Copy|Call|Add|Set|Look|Find|Keep|Put|Choose|Use)\b/; // what the app itself does. "They said yes", "I sent it" and "Done" say what happened elsewhere, so a person presses those themselves
function keys(e) {
  const pane = day(); if (!pane || e.defaultPrevented || document.querySelector('dialog[open]')) return;
  if (e.key === 'ArrowRight') { if (!(e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) && !e.target.closest?.(`${TYPING}, .scroll`)) { e.preventDefault(); pane.querySelector('[data-a="br-leave"]')?.click(); } return; }
  if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey)) return;
  if (soon() || e.repeat) return stop(e);
  e.preventDefault(); last = now0(); say('');
  const press = (run) => { mine = true; try { run(); } finally { mine = false; } }, go = [...pane.querySelectorAll('.work .btn.go')].filter(b => b.checkVisibility()), one = go[0], words = one?.textContent.trim(), box = e.target.closest?.(TYPING), tab = one ? `Go to "${words}" with Tab, then press Enter.` : 'Press Tab to leave the box.';
  if (box && !box.matches('.br .work [data-leaves]')) { // data-leaves: a tool marks a box whose words are what the green button sends
    const send = [...box.form?.querySelectorAll('button[type="submit"]') ?? []].find(b => !b.disabled && b.checkVisibility());
    if (send) press(() => box.form.requestSubmit(send)); else say(`Ctrl Enter does nothing in this box. ${tab}`); return;
  }
  if (go.length > 1) return say(`There are ${go.length} green buttons here, so Ctrl Enter does nothing. Click the one you mean, or go to it with Tab.`);
  if (!one || one.disabled) return say('There is no green button to press now.');
  if (!MAY.test(words)) return say(`"${words}" says what happened outside the app, so Ctrl Enter does not press it. Click it, or go to it with Tab and press Enter.`);
  const r = one.getBoundingClientRect(), w = pane.querySelector('.work').getBoundingClientRect();
  if (r.top < w.top - 1 || r.bottom > w.bottom + 1) { one.scrollIntoView({ block: 'nearest' }); return say(`The green button is "${words}". Press once more to use it.`); }
  press(() => one.click());
}
if (typeof document !== 'undefined') {
  for (const type of ['click', 'submit']) addEventListener(type, guard, true); addEventListener('keydown', digits, true); document.addEventListener('keydown', keys); // on the window, so before every tool
  addEventListener('pointerdown', e => { down = soon() ? null : e.target.closest?.(ACTS) ?? null; }, true);
  document.addEventListener('visibilitychange', () => { last = now0(); });
}

// ---------- doing ----------
export async function show(el, sub, ctx) {
  const plain = (html) => { el.className = ''; el.innerHTML = `<div class="page">${band({ tool: 'socket', name: 'Start the day', low: true })}<section class="card pad">${html}</section></div>`; };
  const data = await ctx.api('briefing'); if (!el.isConnected) return;
  if (data.error) { plain(wrong(data.error)); el.onclick = e => { if (e.target.closest('[data-a="again"]')) ctx.refresh(); }; return; }
  const all = data.items.map(stopOf); ctx.counted(all.filter(x => !x.proposal || ctx.tools.some(t => t.id === 'manager' && t.on)).map(x => (x.proposal ? { ...x, group: 'approve' } : x)));
  const now = data.now, kept = read(dayKey(ctx)), tab = tabOf(ctx), was = { ...kept, open: tab.open ?? null, at: tab.at ?? 0, parts: tab.parts }, want = sub.slice('start/'.length), stops = brandJobs(all, ctx.brand), did = [...ctx.did.keys()].filter(x => x.startsWith('/today/start/')).map(x => decodeURIComponent(x.split('/').pop()));
  const { st: { open, at: since, parts, ...st }, cur } = walk(was, { on: dateOf(now), stops, want, now, did, leave: tab.leave }), moved = was.open && was.open.id !== cur?.id && was.open.id === want;
  // What is gone was counted. What still stands there after an action may go by somebody else's hand, so it is soon forgotten
  for (const [x, t] of ctx.did) if (x === at(cur?.id ?? '') || Date.now() - t > 10_000 || !stops.some(y => at(y.id) === x)) ctx.did.delete(x);
  write(dayKey(ctx), st); setTab(ctx, { open, at: since, parts });
  if (tab.typed) sayKept(all.some(x => x.id === tab.leave)); if (want !== (cur?.id ?? '')) history.replaceState(null, '', at(cur?.id ?? '')); // the one it named is dealt with
  if (!cur) return theEnd(el, ctx, st, stops, data);
  el.className = 'open full'; el.innerHTML = shellHtml({ stops, st, cur, more: ctx.brand ? 0 : data.more ?? 0, name: cur.name ?? toolName(ctx, cur.tool), now });
  const pane = el.querySelector('.br'), work = el.querySelector('.work'), head = el.querySelector('template'); last = now0(); eye.disconnect(); if (last - early < 2 * CALM) say(EARLY); /* it was pressed while this one was still on its way */ for (const x of [work, document.getElementById('ask')]) eye.observe(x, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'hidden', 'open'] });
  pane.addEventListener('click', e => {
    const off = e.target.closest('[data-a="br-leave"]'), stop = e.target.closest('.hd a'); if (!off && !stop) return;
    if (stop) { e.preventDefault(); return ctx.shut(); }
    const went = leave(pane); if (went) { setTab(ctx, { ...tabOf(ctx), leave: cur.id, typed: went.typed }); ctx.go('/today/start'); }
  });
  work.append(head.content); head.remove(); const box = document.createElement('div'); work.append(box);
  if (cur.proposal && !ctx.tools.some(t => t.id === 'manager' && t.on)) box.innerHTML = `<h2 tabindex="-1">A proposal waits</h2><p>The Manager shows proposals, and it is switched off.</p><div class="acts">${btn('Open Settings', { href: '/settings' })}</div>`;
  else await drawWork(box, cur, ctx, now, stops);
  if (moved && el.isConnected) el.querySelector('.pane h2')?.focus({ preventScroll: true });
}

async function theEnd(el, ctx, st, stops, { now, later }) {
  const n = Object.keys(st.done).length, list = past(ctx); if (n) write(pastKey(ctx), [...list.filter(m => m.on !== st.on), { on: st.on, n, ms: st.ms }].slice(-30));
  const [agents, done] = await Promise.all([ctx.owner ? ctx.api('agents') : null, ctx.api('done-today' + (ctx.brand ? `?brand=${Number(ctx.brand)}` : ''))]); if (!el.isConnected) return;
  el.className = ''; el.innerHTML = endHtml({ stops, st, jobs: brandJobs([...stops, ...later], ctx.brand), agents, done, tools: ctx.tools, now });
  el.onclick = e => { if (e.target.closest('[data-a="br-again"]')) { write(dayKey(ctx), { ...st, left: [] }); ctx.go('/today/start/' + encodeURIComponent(stops[0].id)); } };
  if (document.activeElement === document.body) el.querySelector('h1')?.focus({ preventScroll: true });
}
