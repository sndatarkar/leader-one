// "Start the day", /today/start: what waits now, one thing at a time, in the order the server gives. It is another way through the list of Today, never a second list:
// each thing is drawn by the same screen, and what is dealt with is gone from both. Which ones were left for later is known only in this browser, for this day.
import { STEP, band, btn, day, esc, icon, mod, msg, own, row, socket, when, wrong } from './parts.mjs';
import { address } from './address.mjs';
import { stateLine } from './agents.mjs';
import { askJob, brandJobs, dateOf, doneHtml, drawWork, timeOf, toolName, total } from './today.mjs';

const MINUTE = 60_000, LONG = 3 * MINUTE, CALM = 800, MORNINGS = 7;
const PARTS = { answers: 'Customers who wait', quotes: 'Quotes and invoices', today: 'Late, or with a time', questions: 'Questions for you', proposals: 'Proposals', drafts: 'Drafts to approve', rest: 'Also for today' };
const at = (id) => address('today', 'start', id);

// ---------- where the person is (pure) ----------
// One stop for each item of the server: a job of Today, a question, or a proposal, which the Manager's screen draws
export const stopOf = (x) => ({ part: x.part, ...(x.job ?? (x.question ? askJob(x.question) : { id: `proposal-${x.proposal.id}`, tool: 'manager', type: 'proposal', brandId: x.proposal.brandId, customerId: x.proposal.customerId, title: 'A proposal', proposal: x.proposal })) });
// was: the place from before, or nothing. want: the id in the address. { st, cur }: the place now, and the stop to show, or null at the end.
// st: { on: the day, done: { id: part }, left: [id], open: { id, part, i: its place }, at, ms }. What was open and is gone was dealt with, and what Undo brought back was not
export function walk(was, { on, stops, want = '', now }) {
  const st = was?.on === on ? { ...was, done: { ...was.done } } : { on, done: {}, left: [], open: null, at: 0, ms: 0 }, here = new Set(stops.map(x => x.id));
  if (st.open && !here.has(st.open.id)) st.done[st.open.id] = st.open.part;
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
    + `<span class="br-bar" aria-hidden="true"><i style="width:${Math.round(100 * done / (done + left + more))}%"></i></span><div class="br-in"><div class="work" style="${own(cur.face ?? cur.tool)}"></div><nav class="br-way" aria-label="Parts of the day"><ol>${wayHtml(stops, st, cur)}</ol>${more ? `<p class="s">${num(more)} more ${more === 1 ? 'draft comes' : 'drafts come'} up after these.</p>` : ''}<ul class="br-keys s"><li><kbd>Ctrl</kbd> <kbd>Enter</kbd> green button</li><li><kbd>→</kbd> leave it for now</li><li><kbd>Esc</kbd> stop here</li></ul></nav></div></section>`
    + `<template>${`<p class="br-who">${mod(cur.face ?? cur.tool, 24)}<b>${esc(name)}</b>${timeOf(cur, now) ? `<span class="${cur.group === 'late' ? 'lt' : 's'} n">${esc(timeOf(cur, now))}</span>` : ''}${st.left.includes(cur.id) ? '<span class="s">You left this for later</span>' : ''}</p>`}</template>`;
}
const many = (n) => `${num(n)} ${n === 1 ? 'thing' : 'things'}`;
export function endHtml({ stops, st, jobs, agents, done, tools, now }) {
  const n = Object.keys(st.done).length, left = total(stops), on = (agents.agents ?? []).filter(a => a.state !== 'off');
  const team = agents.error ? '<p class="s">This did not load. Look in Settings, Agents.</p>' : on.length ? `<ul class="br-team">${on.map(a => { const [pic, text, kind = ''] = stateLine(a, now); return `<li>${mod(a.tool, 28, a.state !== 'working')}<div class="g"><b>${esc(a.name)}</b><p class="ag-now ${kind}">${icon(pic)}<span>${esc(text)}</span></p></div></li>`; }).join('')}</ul>` : `<p>No agent is on, so nothing is written by itself. Every tool works without them.</p><div class="acts">${btn('Look at the agents', { href: '/settings/agents' })}</div>`;
  return `<div class="page">${band({ tool: 'socket', name: 'Start the day', title: left ? `${many(left)} left for later` : n ? 'All done' : 'Nothing waits for you', line: n ? `You dealt with ${many(n)} today.` : left ? 'Go through them now, or come back at any time.' : 'Everything that waited is dealt with.', button: btn('Back to Today', { href: '/today' }), asleep: !left })}`
    + (left ? `<section class="card list" aria-label="Left for later"><h2>Left for later <span class="n">${num(left)}</span></h2><div class="acts">${btn('Go through them now', { a: 'br-again', kind: 'go' })}</div>${stops.map(x => row({ href: at(x.id), tool: x.face ?? x.tool, title: x.title, line: x.line || STEP[x.type] || '', time: x.dueAt ? when(x.dueAt, x.when, now) : x.time, late: x.group === 'late', current: false })).join('')}</section>` : '')
    + `<div class="beside"><div class="side2"><section class="card pad"><h2>When to come back</h2><p>${esc(jobs ? comeBack(jobs, now) : 'The list did not load, so look in Today.')}</p></section><section class="card pad"><h2>What your team does</h2>${team}</section></div><div class="side2">${doneHtml(done, tools)}</div></div></div>`;
}

// ---------- doing ----------
let drawn = { id: '', at: 0 };
function keys(e) {
  const pane = document.querySelector('#app .br'); if (!pane || e.defaultPrevented || e.repeat || document.querySelector('dialog[open]')) return;
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault(); if (Date.now() - drawn.at < CALM) return; // a second press was meant for the one before
    const go = [...pane.querySelectorAll('.work .btn.go:not(:disabled)')].filter(b => b.checkVisibility()); if (go.length === 1) go[0].click();
  } else if (e.key === 'ArrowRight' && !(e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) && !e.target.closest?.('input, textarea, select, [contenteditable="true"], .scroll')) { e.preventDefault(); pane.querySelector('[data-a="br-leave"]').click(); }
}

export async function show(el, sub, ctx) {
  const plain = (html) => { el.className = ''; el.innerHTML = `<div class="page">${band({ tool: 'socket', name: 'Start the day', low: true })}<section class="card pad">${html}</section></div>`; };
  if (!ctx.owner) return plain(msg('warn', 'This page is for the owner.', 'Your own list is in Today.', btn('Open Today', { href: '/today' })));
  const data = await ctx.api('briefing'); if (!el.isConnected) return;
  if (data.error) { plain(wrong(data.error)); el.onclick = e => { if (e.target.closest('[data-a="again"]')) ctx.refresh(); }; return; }
  const now = data.now, was = read(dayKey(ctx)), want = sub.slice('start/'.length), stops = brandJobs(data.items.map(stopOf), ctx.brand), { st, cur } = walk(was, { on: dateOf(now), stops, want, now }), moved = was?.open && was.open.id !== cur?.id && was.open.id === want;
  write(dayKey(ctx), st); if (want !== (cur?.id ?? '')) history.replaceState(null, '', at(cur?.id ?? '')); // the one it named is dealt with
  if (!cur) return theEnd(el, ctx, st, stops, now);
  el.className = 'open full'; el.innerHTML = shellHtml({ stops, st, cur, more: ctx.brand ? 0 : data.more ?? 0, name: cur.name ?? toolName(ctx, cur.tool), now });
  if (drawn.id !== cur.id) drawn = { id: cur.id, at: Date.now() };
  document.addEventListener('keydown', keys); // the same function is added once
  el.querySelector('[data-a="br-leave"]').onclick = () => { const s = read(dayKey(ctx)); write(dayKey(ctx), { ...s, left: [...new Set([...s.left, cur.id])] }); ctx.go('/today/start'); };
  const work = el.querySelector('.work'), head = el.querySelector('template'); work.append(head.content); head.remove(); const box = document.createElement('div'); work.append(box);
  if (cur.proposal && !ctx.tools.some(t => t.id === 'manager' && t.on)) box.innerHTML = `<h2 tabindex="-1">A proposal waits</h2><p>The Manager shows proposals, and it is switched off.</p><div class="acts">${btn('Open Settings', { href: '/settings' })}</div>`;
  else await drawWork(box, cur, ctx, now, stops);
  if (moved && el.isConnected) el.querySelector('.pane h2')?.focus({ preventScroll: true });
}

async function theEnd(el, ctx, st, stops, now) {
  const n = Object.keys(st.done).length, list = past(ctx); if (n) write(pastKey(ctx), [...list.filter(m => m.on !== st.on), { on: st.on, n, ms: st.ms }].slice(-30));
  const [today, agents, done] = await Promise.all([ctx.api('today'), ctx.api('agents'), ctx.api('done-today' + (ctx.brand ? `?brand=${Number(ctx.brand)}` : ''))]); if (!el.isConnected) return;
  el.className = ''; el.innerHTML = endHtml({ stops, st, jobs: today.error ? null : brandJobs(today.jobs, ctx.brand), agents, done, tools: ctx.tools, now });
  el.onclick = e => { if (e.target.closest('[data-a="br-again"]')) { write(dayKey(ctx), { ...st, left: [] }); ctx.go('/today/start/' + encodeURIComponent(stops[0].id)); } };
  if (document.activeElement === document.body) el.querySelector('h1')?.focus({ preventScroll: true });
}
