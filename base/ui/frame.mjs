// The frame: the menu, the addresses, ctx, and keeping the person's place. Each page draws into its own <main>
import { foundHtml, questionHtml, questionOn, runLine, stateLine } from './agents.mjs';
import * as drafts from './ask.mjs';
import * as parts from './parts.mjs';
import { PAGES, TOOL_IDS, address, inView, isPage, parse, settle, takes } from './address.mjs';
import { barHtml, menuHtml, startOf } from './menu.mjs';
import { closePane, dueKey, newReplies, promisesDue, toggleFull } from './today.mjs';
import { before, flip, follow, listen, out, pressed, tick } from './life.mjs';

const { esc, btn, own, toast, wrong } = parts;
let ctx, here = '', jobs = [], left = '', open = false; // left: the job that was just closed. open: a phone's menu
const screens = {}; // of each tool that is on, for its pages and its main action in the menu
const $ = s => document.querySelector(s);
const ids = () => ctx.tools.map(t => t.id);

// The same change asked twice while the first is still on its way is sent once
const flying = new Map();
function once(key, fn) {
  if (!flying.has(key)) flying.set(key, fn().finally(() => flying.delete(key)));
  return flying.get(key);
}

async function request(url, body, method) {
  try {
    const r = await fetch(url, body === undefined && !method ? undefined : { method: method || 'POST', headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (r.status === 401) { location.reload(); return { error: 'Sign in again.' }; }
    const data = await r.json();
    return r.ok || data.error ? data : { ...data, error: 'That did not work. Try again.' };
  } catch {
    return { error: 'No answer from the app. Check that it is still running, then try again.' };
  }
}

function api(path, body, method) {
  const url = path.startsWith('/api/') ? path : '/api/base/' + path, from = location.pathname;
  if (body === undefined && !method) return request(url);
  // did: where the person last did something that counts. "Start the day" asks for it
  return once(`${method || 'POST'} ${url} ${JSON.stringify(body)}`, async () => { const r = await request(url, body, method); if (!r.error && !/\/(open|save|preview|undo)$/.test(url)) ctx.did.set(from, Date.now()); return r; });
}

function act(path, body = {}) {
  const button = pressed();
  return once(`act ${path} ${JSON.stringify(body)}`, async () => {
    const data = await api(path, body);
    if (data.error) { toast(data.error); return data; }
    const undo = data.undo && (async () => { const r = await api('undo', { token: data.undo }); toast(r.error || r.said); await refresh(); });
    if (data.said) toast(data.said, { undo: undo || undefined });
    await tick(button, data.said);
    await refresh();
    return data;
  });
}

// An address with or without / or #. What is not a page of ours, such as /old, is loaded
function go(at) {
  const to = '/' + String(at).replace(/^[#/]/, '');
  if (!isPage(to, ids())) { location.href = to; return; }
  if (to === location.pathname) { route(); return; }
  history.pushState(null, '', to);
  setTimeout(arrive); // after the code that asked for it, because some tools still tidy up
}

// The address becomes this one, without a step in the history and without a drawing. For an action that takes the open thing from its list: the drawing after it then shows this.
// It gives back what puts the old address back when the action was refused, unless the person went on meanwhile
function instead(at) {
  const was = location.pathname, stands = () => $('#app .pane')?.dataset.job === was;
  if (!stands()) return () => {}; // the person went on before the action began
  history.replaceState(null, '', at);
  return () => { if (location.pathname === at && stands()) history.replaceState(null, '', was); };
}

function arrive() { document.getElementById('ask').close(); route(); } // the browser's Back closes an open question

function title(text) { document.title = text ? `${text} | ${ctx.name}` : ctx.name; }

const isFolded = () => { try { return localStorage.getItem('fold') === '1'; } catch { return false; } };

function menu() {
  const app = $('#app'), nav = $('#menu');
  if (!nav) return;
  const { page, sub } = parse(location.pathname, ids()), folded = isFolded() && !matchMedia('(max-width: 820px)').matches;
  const s = { name: ctx.name, user: ctx.user, owner: ctx.owner, brands: ctx.brands, brand: ctx.brand, tools: ctx.tools, jobs, screens, page, sub, folded, open };
  app.style.cssText = own(TOOL_IDS.includes(page) ? page : 'socket');
  app.classList.toggle('fold', folded);
  app.classList.toggle('menu', open);
  const key = keyOf(document.activeElement), top = nav.querySelector('.mid')?.scrollTop ?? 0;
  const html = menuHtml(s); if (nav.was !== html) flip(nav, () => { nav.innerHTML = nav.was = html; }); // the same menu drawn again would swallow a click that has just begun
  $('#bar').innerHTML = barHtml(s);
  nav.querySelector('.mid').scrollTop = top;
  if (key && document.activeElement === document.body) app.querySelector(`#menu ${key}, #bar ${key}`)?.focus({ preventScroll: true });
}

// A tool whose screen does not load stays in the menu without its pages
async function loadScreens(only) {
  await Promise.all(ctx.tools.filter(t => t.on && !screens[t.id] && (!only || t.id === only)).map(async t => { try { screens[t.id] = (await import(`/tools/${encodeURIComponent(t.id)}/screen.mjs`)).default; } catch (e) { console.error(e); } }));
  menu();
}

function phoneMenu(on) {
  open = on;
  menu();
  $(on ? '#menu a' : '#tools')?.focus();
}

// The details: closing them goes back to the list, and to the row they came from
function shut() {
  const main = $('#app main');
  const went = drafts.leave(main.querySelector('.pane')), id = openId(parse(location.pathname, ids()).sub), job = jobs.some(j => j.id === id);
  if (!went) return;
  if (went.typed) (job ? counts() : Promise.resolve()).then(() => drafts.sayKept(!job || jobs.some(j => j.id === id)));
  left = main.querySelector('.pane').dataset.job;
  out(main.querySelector('.pane'));
  closePane(main);
  go(address(main.dataset.page, main.dataset.view)); // the page of a tool it was opened on, or the list
}

function keyOf(el) {
  if (!el || el === document.body || !el.getAttribute) return '';
  if (el.id) return '#' + CSS.escape(el.id);
  for (const name of ['data-a', 'href']) {
    const v = el.getAttribute(name);
    if (v !== null) return `[${name}="${CSS.escape(v)}"]` + (el.dataset.v === undefined ? '' : `[data-v="${CSS.escape(el.dataset.v)}"]`);
  }
  return '';
}

let known; // the replies that stood there when the app was opened, and those that were said since
async function counts() {
  const data = await api('today');
  if (data.error) return false;
  counted(data.jobs);
  return true;
}
function counted(list) {
  jobs = list;
  known ??= new Set(newReplies(jobs, new Set(), 0).map(j => address(j.tool, j.id)));
  menu();
}

const viewAt = (page, sub) => screens[page]?.views?.find(v => inView(v, sub))?.id ?? '';
async function toolPage(el, id, sub) {
  await (await import('./tool.mjs')).show(el, sub, ctx, id);
}

const ROWS = ':is(.list, .view)';
// Every drawing gets a new <main>. An answer that comes after the person has moved on lands in one that is gone
async function draw(moved, done) {
  const old = $('#app main'), { page, sub } = parse(location.pathname, ids()), was = old?.querySelector('.pane')?.dataset.job ?? left;
  const same = old && old.dataset.page === page, again = !moved, view = viewAt(page, sub), from = old?.path;
  const active = document.activeElement, key = old?.contains(active) ? keyOf(active) : '', inList = active?.closest?.('.list, .view') ? ROWS + ' ' : '', inWork = !!active?.closest?.('.work');
  left = '';
  const stood = before(old, done);
  const places = same ? ['.page', '.list', '.work:not(.view)'].map(s => [s, old.querySelector(s)?.scrollTop || 0]) : [];
  const el = document.createElement('main');
  el.dataset.page = page;
  el.path = location.pathname;
  if (same) { // what was there stays until the new drawing is ready, but never the details that were closed
    const page = old.querySelector('.page'), pane = old.querySelector('.pane'), live = moved && view && page?.live === view;
    if (live) { el.append(page); if (pane) el.append(pane.cloneNode(true)); } else el.innerHTML = old.innerHTML;
    el.className = old.className; el.dataset.view = old.dataset.view ?? '';
    if (!sub || sub === view || view !== el.dataset.view) { el.querySelector('.pane')?.remove(); el.classList.remove('open', 'full'); }
  }
  if (page === 'setup') el.style.gridColumn = '1 / -1';
  const app = $('#app');
  if (old) old.replaceWith(el); else app.append(el);
  if (page === 'setup') { $('#menu')?.remove(); $('#bar')?.remove(); app.className = ''; app.style.cssText = own('socket'); }
  else if (!$('#menu')) { el.insertAdjacentHTML('beforebegin', '<nav id="menu" aria-label="Menu"></nav>'); el.insertAdjacentHTML('afterend', '<nav id="bar" aria-label="Main pages"></nav>'); }
  const other = () => moved || location.pathname !== from; // also after a result: the job is done and the next one is open, from its top
  const keep = () => places.forEach(([s, y]) => { const box = el.querySelector(s); if (box && (s === '.list' || (s === '.page' ? el.dataset.view === old.dataset.view : !other()))) box.scrollTop = y; });
  keep();
  const stop = follow(el, (moved || done) && stood, { other: !same || view !== viewAt(old.dataset.page, parse(old.path, ids()).sub), stand: keep }); // the look each minute moves nothing
  menu();
  title(page[0].toUpperCase() + page.slice(1));
  if (PAGES.includes(page)) el.dataset.view = page === 'today' || (page === 'customers' && /^\d+$/.test(sub)) ? '' : sub; // what is open beside a list is the same page
  if (page !== 'setup' && !(page === 'today' && /^start(\/|$)/.test(sub))) counts(); // "Start the day" brings the list itself, so it is made once
  try {
    if (PAGES.includes(page)) await (await import(`./${page}.mjs`)).show(el, sub, ctx);
    else await toolPage(el, page, sub);
  } catch (e) {
    console.error(e);
    el.className = '';
    el.innerHTML = `<div class="page"><section class="card pad">${wrong('This page did not open.')}</section></div>`;
    el.querySelector('[data-a="again"]')?.addEventListener('click', () => draw(false));
  }
  el.path = location.pathname;
  stop();
  if (!el.isConnected) return;
  keep();
  if (other()) el.querySelector('.row[aria-current]')?.scrollIntoView({ block: 'nearest' }); // after Next, or a result, the open row may stand further down
  if (document.activeElement && document.activeElement !== document.body && (again || el.contains(document.activeElement))) return;
  if ($('dialog[open]')) return;
  if (again) { if (key || done || other()) ((key && (el.querySelector(inList + key) ?? el.querySelector(key))) || (inWork || done || other() ? el.querySelector('.pane h2, .work h2') : null) || el.querySelector('h1'))?.focus({ preventScroll: true }); return; }
  const row = was && !el.querySelector('.pane') && el.querySelector(`${ROWS} [href="${CSS.escape(was)}"]`);
  if (row && row.checkVisibility()) return row.focus();
  (el.querySelector('.pane h2, .day.open .work h2') ?? el.querySelector('h1'))?.focus({ preventScroll: true });
}

function route() {
  const to = settle(location.pathname, location.hash, ids()); // an old address with # becomes the new one, without a step in the history
  if (to !== location.pathname) history.replaceState(null, '', to);
  here = location.pathname;
  open = false;
  scrollTo(0, 0);
  return draw(true);
}

async function refresh() {
  here = location.pathname;
  await draw(false, true);
}

const typing = () => document.activeElement?.matches?.('input, textarea, select, [contenteditable="true"]');

// The job that is open, by the address. In "Start the day" it stands after start/
const openId = sub => sub.replace(/^start\//, '');

// Says which replies came since the last look. A message with a button is never pushed away: then they wait for the next look
function sayReplies() {
  const { page, sub } = parse(location.pathname, ids()), open = jobs.find(j => j.id === openId(sub) && ['today', j.tool].includes(page));
  if (open) known.add(address(open.tool, open.id)); // they are reading it
  const came = $('#live [data-t]') ? [] : newReplies(jobs, known, ctx.brand), at = came.map(j => address(j.tool, j.id)), [one] = came;
  if (!one) return [];
  at.forEach(x => known.add(x));
  toast(came.length > 1 ? `${came.length} replies came` : 'A reply came', { open: () => go(came.length === 1 ? at[0] : came.every(j => j.tool === one.tool) ? address(one.tool) : '/today') });
  return came;
}

const formOpen = () => [...$('#app main')?.querySelectorAll('form, input, textarea, select') ?? []].some(x => !x.closest('[data-kept]')); // data-kept: what is typed there outlives a new drawing

async function everyMinute() {
  if (document.visibilityState !== 'visible' || typing() || $('dialog[open]')) return;
  const at = here;
  if (!await counts()) return;
  if (typing() || $('dialog[open]')) return;
  const main = $('#app main'), page = main?.dataset.page, came = sayReplies();
  // a form that is open is someone in the middle of something
  if (at !== here || (page !== 'today' && !TOOL_IDS.includes(page)) || formOpen()) return;
  await draw(false);
  for (const j of came) for (const base of ['today', j.tool]) { const r = $(`.list [href="${CSS.escape(address(base, j.id))}"]`); r?.style.setProperty('--new', `var(--${j.tool})`); r?.classList.add('new'); }
}

// "A promised call is due". What was said is kept for a day, so other tabs and a reload don't say it again
const saidHere = new Map(), waits = new Set(); // waits: due while the person was busy, so said later, also after the 15 minutes
function saidDue() {
  try { for (const [k, at] of Object.entries(JSON.parse(localStorage.getItem('dueSaid')) ?? {})) saidHere.set(k, at); } catch { /* no storage, or not ours */ }
  for (const [k, at] of saidHere) if (!(Date.now() - at < 86_400_000)) saidHere.delete(k);
  return saidHere;
}
function markDue(due, on) {
  const said = saidDue();
  for (const j of due) { if (on) said.set(dueKey(j), Date.now()); else said.delete(dueKey(j)); waits[on ? 'delete' : 'add'](dueKey(j)); }
  try { localStorage.setItem('dueSaid', JSON.stringify(Object.fromEntries(said))); } catch { /* no storage */ }
}
// Other tabs are asked first: one where they are on a call holds the message back, and the one in front says it itself
const tabs = new BroadcastChannel('due');
let taken = false;
tabs.onmessage = e => { if (e.data !== '?') taken = true; else if (ctx?.onCall?.() || document.hasFocus()) tabs.postMessage('busy'); };
async function otherTab() {
  taken = false; tabs.postMessage('?');
  await new Promise(r => setTimeout(r, 150));
  return taken;
}
async function dueCalls() {
  const data = await fetch('/api/base/today').then(r => (r.ok ? r.json() : null)).catch(() => null); // not api(): when the sign-in has ended it loads the page again, and someone may be typing
  if (!data?.jobs) return;
  const find = () => { const said = saidDue(); return [...new Set([...data.jobs.filter(j => waits.has(dueKey(j)) && !said.has(dueKey(j))), ...promisesDue(data.jobs, said, Date.now(), ctx.brand)])]; };
  if (!find().length) return;
  const other = await otherTab(), due = find(), front = document.hasFocus(), seen = document.visibilityState === 'visible', win = !front && parts.inWindows();
  if (!due.length) return;
  if (other || !(seen || win) || ctx.onCall?.() || (seen && $('#live [data-t]')) || (front && (typing() || $('dialog[open]')))) return due.forEach(j => waits.add(dueKey(j)));
  const { sub } = parse(location.pathname, ids()), fresh = due.filter(j => !(front && j.id === openId(sub))); // what is open in front of them needs no message
  markDue(due, true);
  if (!fresh.length) return;
  const text = fresh.length > 1 ? `${fresh.length} promised calls are due` : 'A promised call is due', show = () => go(fresh.length > 1 ? address(fresh[0].tool) : address(fresh[0].tool, fresh[0].id));
  if (seen) toast(text, { open: show });
  if (win) try { // no name: others may see the screen
    const note = new Notification(text);
    note.onclick = () => { window.focus(); note.close(); if ($('dialog[open]') || formOpen()) markDue(fresh, false); else show(); }; // something typed is open: the page says it again when they are done
  } catch { /* a phone's browser has none */ }
}

async function runStart(id) {
  const start = startOf(screens[id], ctx.owner);
  if (start) await (await import('./tool.mjs')).runStart(start, ctx);
}

async function search(choose) {
  (await import('./find.mjs')).openFind(ctx, choose);
}

async function load() {
  const s = await api('start');
  if (s.error) return s;
  let brand = 0;
  try { brand = Number(localStorage.getItem('brand')) || 0; } catch { /* no storage */ }
  Object.assign(ctx, { user: s.user, owner: s.user.role === 'owner', brands: s.brands, tools: s.tools, doubles: s.doubles, brand: s.brands.some(b => Number(b.id) === brand) ? brand : 0 });
  return s;
}

async function boot() {
  document.addEventListener('submit', e => e.preventDefault()); // a form whose page is being replaced has nobody left to handle it, and the browser would load the page anew
  ctx = {
    name: document.querySelector('meta[name="app"]').content, parts: { ...parts, ...drafts, foundHtml, questionHtml, questionOn, runLine, stateLine }, api, act, go, instead, counted, shut, did: new Map(), menu: () => loadScreens(), refresh, title, here: () => parse(location.pathname, ids()),
    reload: async () => { const s = await load(); if (s.error) return toast(s.error); await refresh(); loadScreens(); },
    setBrand(id) {
      ctx.brand = Number(id) || 0;
      try { localStorage.setItem('brand', ctx.brand); } catch { /* no storage */ }
      refresh();
    },
  };
  const s = await load();
  if (s.error) {
    $('#app').innerHTML = `<main style="grid-column:1/-1"><div class="page"><section class="card pad"><h1 tabindex="-1">${esc(ctx.name)} did not start</h1><p>${esc(s.error)}</p>${btn('Try again', { a: 'retry', kind: 'go' })}</section></div></main>`;
    $('#app [data-a="retry"]').onclick = () => location.reload();
    return;
  }
  // the second click of a double click must not reach the button that has just taken the first one's place
  document.addEventListener('click', e => { if (e.detail > 1 && e.target.closest('button')) { e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener('keydown', e => { if (e.repeat && e.key === 'Enter' && e.target.closest('button, a')) e.preventDefault(); }, true); // Enter held on Save must not go on to press Approve
  document.addEventListener('click', e => {
    const at = s => e.target.closest(s);
    if (at('nav [data-a="search"]')) search();
    else if (at('#menu [data-a="start"]')) runStart(at('[data-v]').dataset.v);
    else if (at('#fold')) { try { localStorage.setItem('fold', isFolded() ? '0' : '1'); } catch { /* no storage */ } menu(); }
    else if (at('#tools')) phoneMenu(!open);
    else if (at('#pane-full')) toggleFull($('#app main'));
    else if (at('#pane-shut')) shut();
    else if (open && at('#menu a, #bar a')) { open = false; menu(); } // also the page you are on already
  });
  document.addEventListener('change', e => { if (e.target.id === 'brand') ctx.setBrand(e.target.value); });
  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k') return;
    e.preventDefault();
    if (!$('dialog[open]') && $('#app main')?.dataset.page !== 'setup') search();
  });
  // Esc closes what lies on top. A tool that used it itself says so with preventDefault
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented || $('dialog[open]')) return;
    if (open) return phoneMenu(false);
    if (!e.target.closest?.('input:not([type=checkbox], [type=radio]), textarea, select, [contenteditable="true"]') && $('#app .pane')) shut();
  });
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href]'), what = a ? takes(e, a, location.href, ids()) : '';
    if (what) e.preventDefault();
    if (what === 'go') go(new URL(a.href).pathname);
  });
  listen();
  addEventListener('popstate', arrive);
  setInterval(dueCalls, 60_000); // apart from the next one, which rests while the tab is behind others
  setInterval(everyMinute, 60_000);
  loadScreens(ctx.here().page); // the others wait until the page stands
  await route();
  loadScreens();
}

if (typeof window !== 'undefined') boot();
