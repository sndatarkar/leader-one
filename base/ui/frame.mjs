// The frame: the menu, the addresses, ctx, and keeping the person's place. Each page draws into its own <main>
import * as parts from './parts.mjs';
import { brandJobs, isDue } from './today.mjs';

const { esc, icon, btn, mod, socket, toast, wrong } = parts;
const TOOL_IDS = ['leader', 'prospector', 'poster', 'listener', 'mailer', 'caller', 'maker', 'quoter', 'reporter', 'reminder'];
const PAGES = ['today', 'customers', 'settings', 'setup'];

// Old addresses whose page has moved into this frame
const MOVED = { dashboard: '#today', people: '#settings/people', 'poster-week': '#poster/calendar', 'poster-posted': '#poster/results', 'poster-settings': '#settings/poster', emails: '#mailer', replies: '#mailer', 'mail-settings': '#settings/mailer', leads: '#leader/all', scrape: '#leader/searches', backlinks: '#leader/bring', prospects: '#prospector', 'prospects-emails': '#prospector/emails', 'prospects-import': '#prospector/bring', 'prospects-settings': '#settings/prospector' };

export function oldAddress(hash) {
  const a = String(hash || '').replace(/^#/, '');
  return Object.hasOwn(MOVED, a) ? MOVED[a] : null;
}

export function parse(hash, more = []) {
  const [page, ...rest] = String(hash || '').replace(/^#/, '').split('/');
  if (!PAGES.includes(page) && !TOOL_IDS.includes(page) && !more.includes(page)) return { page: 'today', sub: '' };
  let sub = rest.join('/');
  try { sub = decodeURIComponent(sub); } catch { /* kept as typed */ }
  return { page, sub };
}

const GROUPS = ['Find', 'Talk', 'Sell', 'Keep'];
let ctx, here = '', jobs = [];
const $ = s => document.querySelector(s);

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
  const url = path.startsWith('/api/') ? path : '/api/base/' + path;
  if (body === undefined && !method) return request(url);
  return once(`${method || 'POST'} ${url} ${JSON.stringify(body)}`, () => request(url, body, method));
}

function act(path, body = {}) {
  return once(`act ${path} ${JSON.stringify(body)}`, async () => {
    const data = await api(path, body);
    if (data.error) { toast(data.error); return data; }
    const undo = data.undo && (async () => { const r = await api('undo', { token: data.undo }); toast(r.error || r.said); await refresh(); });
    if (data.said) toast(data.said, { undo: undo || undefined });
    await refresh();
    return data;
  });
}

function go(address) {
  const a = String(address);
  if (a.startsWith('/')) { location.href = a; return; }
  const hash = '#' + a.replace(/^#/, '');
  if (location.hash === hash) route(); else location.hash = hash;
}

function title(text) { document.title = text ? `${text} | ${ctx.name}` : ctx.name; }

function menu() {
  const nav = $('#app nav');
  if (!nav) return;
  const page = parse(location.hash, ctx.tools.map(t => t.id)).page;
  const due = brandJobs(jobs, ctx.brand).filter(isDue);
  const cur = p => (page === p ? ' aria-current="page"' : '');
  const count = n => `<em class="n">${n || ''}</em>`;
  const link = t => {
    const n = due.filter(j => j.tool === t.id).length;
    return `<a href="#${esc(t.id)}"${cur(t.id)}>${mod(t.id, 18, !n)}<span>${esc(t.name)}</span>${count(n)}</a>`;
  };
  const groups = GROUPS.map(g => {
    const list = ctx.tools.filter(t => t.on && String(t.group).toLowerCase() === g.toLowerCase());
    return list.length ? `<h3>${g}</h3>${list.map(link).join('')}` : '';
  }).join('');
  const key = keyOf(document.activeElement), top = nav.scrollTop;
  nav.innerHTML = `<div class="logo">${socket(24, 'hello')}<span>${esc(ctx.name)}</span></div>
<button type="button" class="find" data-a="search" aria-label="Search, Control K">${icon('Search')}<span>Search</span><em>Ctrl K</em></button>
<a class="td" href="#today"${cur('today')}><span>Today</span>${count(due.length)}</a>
<a class="td" href="#customers"${cur('customers')}><span>Customers</span></a>${groups}
<div class="foot"><a href="#settings"${cur('settings')}>${icon('Settings')}<span>Settings</span></a>
<div class="who"><span class="av">${esc(String(ctx.user.name || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase())}</span><span><b>${esc(ctx.user.name)}</b>
<select id="brand" aria-label="Show brand"><option value="0">All brands</option>${ctx.brands.map(b => `<option value="${esc(b.id)}"${Number(b.id) === ctx.brand ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></span></div></div>`;
  nav.scrollTop = top;
  if (key && document.activeElement === document.body) nav.querySelector(key)?.focus({ preventScroll: true });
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

async function counts() {
  const data = await api('today');
  if (data.error) return false;
  jobs = data.jobs;
  menu();
  return true;
}

async function toolPage(el, id, sub) {
  await (await import('./tool.mjs')).show(el, sub, ctx, id);
}

// Every drawing gets a new <main>. An answer that comes after the person has moved on lands in one that is gone
async function draw(moved) {
  const old = $('#app main'), { page, sub } = parse(location.hash, ctx.tools.map(t => t.id));
  const same = old && old.dataset.page === page, again = !moved;
  const active = document.activeElement, key = old?.contains(active) ? keyOf(active) : '', inWork = !!active?.closest?.('.work');
  const places = same ? ['.list', '.work', '.cust'].map(s => [s, old.querySelector(s)?.scrollTop || 0]) : [];
  const el = document.createElement('main');
  el.dataset.page = page;
  if (same) el.innerHTML = old.innerHTML; // what was there stays until the new drawing is ready
  if (page === 'setup') el.style.gridColumn = '1 / -1';
  const app = $('#app'), nav = app.querySelector('nav');
  if (page === 'setup') nav?.remove(); else if (!nav) app.prepend(document.createElement('nav'));
  if (old) old.replaceWith(el); else app.append(el);
  const at = location.hash; // another one after the drawing: the job is done and the next one is open, from its top
  const keep = () => places.forEach(([s, y]) => { const box = el.querySelector(s); if (box && (s === '.list' || !(moved || location.hash !== at))) box.scrollTop = y; });
  keep();
  menu();
  title(page[0].toUpperCase() + page.slice(1));
  if (page !== 'setup') counts();
  try {
    if (PAGES.includes(page)) await (await import(`./${page === 'customers' && /^\d+$/.test(sub) ? 'customer' : page}.mjs`)).show(el, sub, ctx);
    else await toolPage(el, page, sub);
  } catch (e) {
    console.error(e);
    el.innerHTML = wrong('This page did not open.');
    el.querySelector('[data-a="again"]')?.addEventListener('click', () => draw(false));
  }
  if (!el.isConnected) return;
  keep();
  if (document.activeElement && document.activeElement !== document.body && (again || el.contains(document.activeElement))) return;
  if ($('dialog[open]')) return;
  if (again) { if (key) (el.querySelector(key) ?? (inWork ? el.querySelector('.work h2') : null) ?? el.querySelector('h1'))?.focus({ preventScroll: true }); return; }
  const h = (sub && el.querySelector('.work h2')) || el.querySelector('h1');
  h?.focus({ preventScroll: true });
}

function route() {
  const old = oldAddress(location.hash);
  if (old) history.replaceState(null, '', old);
  here = location.hash;
  scrollTo(0, 0);
  return draw(true);
}

async function refresh() {
  here = location.hash;
  await draw(false);
}

const typing = () => document.activeElement?.matches?.('input, textarea, select, [contenteditable="true"]');

async function everyMinute() {
  if (document.visibilityState !== 'visible' || typing() || $('dialog[open]')) return;
  const at = here;
  if (!await counts()) return;
  const main = $('#app main'), page = main?.dataset.page;
  // a form that is open is someone in the middle of something
  if (at !== here || (page !== 'today' && !TOOL_IDS.includes(page)) || typing() || $('dialog[open]') || [...main.querySelectorAll('form, input, textarea, select')].some(x => !x.closest('[data-kept]'))) return; // data-kept: what is typed there outlives a new drawing
  draw(false);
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
  ctx = {
    name: document.querySelector('meta[name="app"]').content, parts, api, act, go, menu, refresh, title,
    reload: async () => { const s = await load(); if (s.error) toast(s.error); else await refresh(); },
    setBrand(id) {
      ctx.brand = Number(id) || 0;
      try { localStorage.setItem('brand', ctx.brand); } catch { /* no storage */ }
      refresh();
    },
  };
  const s = await load();
  if (s.error) {
    $('#app').innerHTML = `<main style="grid-column:1/-1"><h1 tabindex="-1">${esc(ctx.name)} did not start</h1><p>${esc(s.error)}</p>${btn('Try again', { a: 'retry', kind: 'go' })}</main>`;
    $('#app [data-a="retry"]').onclick = () => location.reload();
    return;
  }
  // the second click of a double click must not reach the button that has just taken the first one's place
  document.addEventListener('click', e => { if (e.detail > 1 && e.target.closest('button')) { e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener('keydown', e => { if (e.repeat && e.key === 'Enter' && e.target.closest('button, a')) e.preventDefault(); }, true); // Enter held on Save must not go on to press Approve
  document.addEventListener('click', e => { if (e.target.closest('nav [data-a="search"]')) search(); });
  document.addEventListener('change', e => { if (e.target.id === 'brand') ctx.setBrand(e.target.value); });
  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k') return;
    e.preventDefault();
    if (!$('dialog[open]') && $('#app main')?.dataset.page !== 'setup') search();
  });
  addEventListener('hashchange', () => { document.getElementById('ask').close(); route(); }); // the browser's Back closes an open question
  setInterval(everyMinute, 60_000);
  await route();
}

if (typeof window !== 'undefined') boot();
