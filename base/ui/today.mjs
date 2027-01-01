// Today: a band, the list, and the details of one job beside it. A tool's page is the same board with only its own jobs
import { DONE, STEP, esc, band, btn, doneLine, icon, mod, row, own, empty, wrong, field, fieldError, msg, day, when, toTime } from './parts.mjs';
import { address, inView } from './address.mjs';
import { questionHtml, questionOn } from './agents.mjs';

export const isDue = j => j.group === 'late' || j.group === 'approve' || j.group === 'today';
const isFolded = j => j.group === 'folded';
const isNew = j => j.group === 'new'; // rows a tool shows on its own page only, never in Today
export const brandJobs = (jobs, brand, keep) => jobs.filter(j => !brand || !j.brandId || Number(j.brandId) === brand || j.id === keep);

// A row that stands for several, such as "12 emails to read", counts as 12. The menu, the band and Today all count this way
export const total = jobs => jobs.reduce((n, j) => n + (Number(j.count) > 0 ? Number(j.count) : 1), 0);

// The sentence of the band and the line under it. words: what one is called, and several
export const bandTitle = ({ n, words = ['thing waits here', 'things wait here'], none = 'Nothing waits here', failed }) => (failed ? 'The list did not load' : n ? `${n.toLocaleString('en-IN')} ${words[n === 1 ? 0 : 1]}` : none);
export function bandLine({ note, job = '', folded = 0 }) {
  if (!folded) return note || job;
  return `${note ? note.replace(/\.$/, '') + '. ' : ''}${folded} more ${folded === 1 ? 'stands' : 'stand'} folded below`;
}

// What an agent asks stands in the list as a job too. tool is no tool, so it counts for Today and not as an email or a call. face: who asks
export const askJob = q => { const name = q.asker ?? q.toolName; return { id: `ask-${q.id}`, tool: 'ask', face: q.asker ? 'checker' : q.tool, name, type: 'ask', group: 'today', customerId: q.customerId, title: q.name ?? q.find ?? `${name} has a question`, line: `${name} asks: ${q.question}`, dueAt: q.at, when: 'day', question: q }; };
// The jobs of Today with those questions. missing: the questions did not load
export async function loadJobs(ctx) {
  const [data, asked] = await Promise.all([ctx.api('today'), ctx.api('agents/questions')]);
  return data.error ? data : { ...data, jobs: groupJobs([...(asked?.questions ?? []).map(askJob), ...(data.jobs ?? [])]).flatMap(g => g.jobs), missing: !!asked?.error };
}

const LABEL = { late: 'Late', approve: 'Waiting for your approval', today: 'Today', new: 'New to check', later: 'Later' };
// The groups of the list in order. Folded jobs are gathered under their own words
export function groupJobs(jobs) {
  const out = Object.entries(LABEL).map(([key, label]) => ({ key, label, jobs: jobs.filter(j => j.group === key), folded: key === 'later' }));
  for (const j of jobs.filter(x => x.group === 'folded')) {
    const label = j.folded || 'More';
    let g = out.find(x => x.key === 'folded' && x.label === label);
    if (!g) out.push(g = { key: 'folded', label, jobs: [], folded: true });
    g.jobs.push(j);
  }
  return out.filter(g => g.jobs.length);
}

// Replies that wait now and were not known. known: their addresses
export const newReplies = (jobs, known, brand) => brandJobs(jobs, brand).filter(j => j.type === 'reply' && isDue(j) && !known.has(address(j.tool, j.id)));

// Calls promised for a time that has just come, up to 15 minutes ago, and that were not said yet. said: their dueKeys
export const dueKey = j => `${j.id} ${j.dueAt}`;
export const promisesDue = (jobs, said, now, brand) => brandJobs(jobs, brand).filter(j => j.type === 'call' && j.promised && j.dueAt <= now && now - j.dueAt <= 15 * 60_000 && !said.has(dueKey(j)));

// ---------- Today ----------
export const firstDue = jobs => groupJobs(jobs).flatMap(g => g.jobs).find(isDue);
export function lateLine(jobs) { const n = total(jobs.filter(j => j.group === 'late')); return n ? `${n} ${n === 1 ? 'is' : 'are'} late` : ''; }
// One for each tool that has due work. Plain reminders of a tool that is off stand in the list only
export function tilesHtml(jobs, tools) {
  const busy = tools.filter(t => t.on).map(t => [t, total(jobs.filter(j => isDue(j) && j.tool === t.id))]).filter(x => x[1]);
  return busy.length ? `<nav class="tiles" aria-label="Tools with work">${busy.map(([t, n]) => `<a href="${esc(address(t.id))}" style="${own(t.id)}">${mod(t.id, 34)}<b class="n">${n.toLocaleString('en-IN')}</b><span class="cut">${esc(t.name)}</span></a>`).join('')}</nav>` : '';
}
// What works by itself. The words come from the tools
export function runningHtml({ rows = [], error }) {
  return `<section class="card did now"><h2>Running now</h2>${error ? '<p class="s">This did not load. It comes back by itself.</p>'
    : rows.length ? `<ul>${rows.map(r => `<li><div><b>${esc(r.name)}</b><p class="s">${esc(r.line)}</p></div>${r.button ? btn(r.button.label, { a: 'run', v: r.button.path, more: `aria-label="${esc(`${r.button.label}: ${r.name}`)}"` }) : ''}</li>`).join('')}</ul>` : '<p class="s">Nothing is running.</p>'}</section>`;
}
// The count comes from the history. Prospector's emails and Leader's finds never stand there
export function doneHtml({ done, error }, tools) {
  const rows = Object.entries(done ?? {}).filter(x => x[1] > 0), order = Object.keys(DONE), at = what => (order.indexOf(what) + 1 || 99);
  const not = ['prospector', 'leader'].map(id => tools.find(t => t.id === id && t.on)?.name).filter(Boolean);
  return `<section class="card did"><h2>Done today</h2>${error ? '<p class="s">This did not load. It comes back by itself.</p>'
    : rows.length ? `<ul>${rows.sort((a, b) => at(a[0]) - at(b[0])).map(x => doneLine(...x)).join('')}</ul>` : '<p class="s">Nothing yet.</p>'}${!error && not.length ? `<p class="s">${esc(not.join(' and '))} ${not.length > 1 ? 'are' : 'is'} not counted here.</p>` : ''}</section>`;
}

// The jobs before and after this one, in the order the list shows them
export function neighbours(jobs, id) {
  const ids = groupJobs(jobs).flatMap(g => g.jobs).map(j => j.id), at = ids.indexOf(id);
  return at < 0 ? ['', ''] : [ids[at - 1] ?? '', ids[at + 1] ?? ''];
}

// After the job `id` is dealt with: the next one still due below it, else the first one due. folded: then the same among the folded ones
export function nextJob(before, after, id, folded = false) {
  const below = before.slice(before.findIndex(j => j.id === id) + 1);
  const open = j => isDue(j) || isNew(j);
  for (const ok of folded ? [open, isFolded] : [open]) {
    const now = after.filter(j => ok(j) && j.id !== id), next = below.map(j => now.find(n => n.id === j.id)).find(Boolean) || now[0];
    if (next) return next.id;
  }
  return '';
}

export const dateOf = ts => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(ts);
export const tomorrow = now => dateOf(now + 86_400_000);
export const afterToday = (date, now) => !!date && date > dateOf(now);

// A step without words of its own says what to do
const lineOf = j => j.line || STEP[j.type] || '';
const cap = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const narrow = () => matchMedia('(max-width: 820px)').matches;

// A tool's own pages. Hidden ones open by their address only
export const viewRows = (views, owner) => views.filter(v => !v.hidden && (owner || !v.owner));
// The page the address names. A tool that never has work of its own opens its first one
export const viewFor = (views, sub, owner, noJobs) => views.find(v => inView(v, sub)) || (noJobs ? viewRows(views, owner)[0] : undefined);

let last = { base: '', id: '', brand: 0, jobs: [] };
const opened = new Set(); // folded groups the person opened

// totals: how many there are of a group, when the list shows only the first of them
export function listHtml(jobs, cur, base, now, totals = {}) {
  const one = j => row({ href: address(base, j.id), ...(base === 'today' ? { tool: j.face ?? j.tool } : { mark: j.mark }), title: j.title, line: lineOf(j), time: j.dueAt ? when(j.dueAt, j.when, now) : j.time, late: j.group === 'late', current: cur?.id === j.id });
  return groupJobs(jobs).map(g => {
    const rows = g.jobs.map(one).join(''), head = `${esc(g.label)} <span class="n">${totals[g.key] ?? total(g.jobs)}</span>`;
    if (!g.folded) return `<h2 class="${g.key === 'late' ? 'lt' : ''}">${head}</h2>${rows}`;
    const open = opened.has(g.label) || g.jobs.some(j => j.id === cur?.id);
    return `<details data-g="${esc(g.label)}"${open ? ' open' : ''}><summary>${head}</summary>${rows}</details>`;
  }).join('');
}

export const toolName = (ctx, id) => ctx.tools.find(t => t.id === id)?.name || cap(id);
const customerButton = job => (job.customerId ? btn('Open customer', { href: '/customers/' + encodeURIComponent(job.customerId) }) : '');
const said = job => (job.said ? `<h3>What they said</h3><div class="say"><p>${esc(job.said)}</p></div>` : '');

// Why a step is only a reminder: in the tool's own words, or else because the tool is off or not built
export const whyPlain = (job, tool, here) => job.why || `${tool} ${here ? 'is switched off' : 'is not here yet'}, so this is a plain reminder.`;

function moveForm(job, now) {
  const min = tomorrow(now);
  return `<h3>Move to when?</h3><form novalidate class="f">${field({ id: 'wd', label: 'Day', type: 'date', value: min, more: `min="${min}"` })}${field({ id: 'wt', label: 'Time, if it matters', type: 'time' })}<div class="fl"><button class="btn go">Save</button>${btn('Go back', { a: 'back' })}</div></form>`;
}

// The details beside the list. Full page only changes the shape, so a half-filled form stays
let full = false;
export function shape(main) {
  const pane = !!main.querySelector('.pane');
  main.classList.toggle('open', pane);
  main.classList.toggle('full', pane && full); // never without details: it hides the page behind them
  const b = main.querySelector('#pane-full');
  if (b) { b.innerHTML = icon(full ? 'Small' : 'Full'); b.setAttribute('aria-pressed', full); }
}
export function toggleFull(main) { full = !full; shape(main); }
// Closed work is gone at once: no key may do anything for a job that is no longer on the screen
export function closePane(main) { main.querySelector('.pane')?.remove(); full = false; last.id = ''; shape(main); }

// The top of the details, also for a customer. href: its own address. before and after: the addresses beside it, '' when there is none
const paneKey = (id, name, pic, to) => btn('', { icon: pic, href: to || undefined, more: `id="pane-${id}" aria-label="${name}" title="${name}"${to ? '' : ` type="button"${to === '' ? ' disabled' : ''}`}` });
export const nearHtml = (before, after) => paneKey('back', 'Previous', 'Back', before) + paneKey('next', 'Next', 'Next', after);
export const paneShell = ({ tool, name, time, href, before, after }) => `<section class="pane" style="${own(tool)}" data-job="${esc(href)}" aria-label="Details"><header class="hd">${mod(tool, 34)}<div class="g"><b>${esc(name)}</b>${time ? `<span class="s n">${esc(time)}</span>` : ''}</div><span class="near">${nearHtml(before, after)}</span>${paneKey('full', 'Full page', 'Full')}${paneKey('shut', 'Close', 'Close')}</header><div class="work"></div></section>`;

export const timeOf = (job, now) => [job.group === 'late' && 'Late', job.dueAt ? when(job.dueAt, job.when, now) : job.time].filter(Boolean).join(', ');
function paneHtml(job, jobs, ctx, base, now) {
  const [before, after] = neighbours(jobs, job.id).map(id => id && address(base, id));
  return paneShell({ tool: job.face ?? job.tool, name: job.name ?? toolName(ctx, job.tool), time: timeOf(job, now), href: address(base, job.id), before, after });
}

// The draft that a question is about, among these jobs
const draftJob = (q, jobs) => (q.words ? jobs.find(j => j.tool === q.tool && (q.customerId ? j.customerId === q.customerId : j.title === q.find)) : undefined);
// One job, drawn into the details. jobs: those around it
export async function drawWork(box, job, ctx, now, jobs = []) {
  if (job.question) { const near = draftJob(job.question, jobs); box.innerHTML = questionHtml(job.question, near && { href: address(...(ctx.here().sub.startsWith('start/') ? ['today', 'start', near.id] : ['today', near.id])), name: toolName(ctx, job.question.tool) }); return questionOn(box, job.question, ctx); }
  const tool = toolName(ctx, job.tool);
  const head = `<h2 tabindex="-1">${esc(job.title)}</h2>${lineOf(job) ? `<p>${esc(lineOf(job))}</p>` : ''}`;

  if (job.reminder) {
    const why = `<p class="s">${esc(whyPlain(job, tool, ctx.tools.some(t => t.id === job.tool)))}</p>`;
    const body = moving => `${head}${job.note ? `<p>${esc(job.note)}</p>` : ''}${said(job)}${why}${moving ? moveForm(job, now) : `<div class="acts">${btn('Done', { a: 'done', kind: 'go' })}${btn('Move to later', { a: 'later' })}${customerButton(job)}</div>`}`;
    const step = 'steps/' + encodeURIComponent(String(job.id).replace(/^step-/, ''));
    box.innerHTML = body(false);
    box.onclick = e => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'done') ctx.act(step + '/done', {});
      if (a === 'later') { box.innerHTML = body(true); box.querySelector('#wd')?.focus(); }
      if (a === 'back') { box.innerHTML = body(false); box.querySelector('[data-a="later"]')?.focus(); }
    };
    box.onsubmit = e => {
      e.preventDefault();
      const date = box.querySelector('#wd').value, time = box.querySelector('#wt').value;
      const ok = afterToday(date, Date.now());
      fieldError(box, 'wd', ok ? '' : 'Choose a day after today.');
      if (ok) ctx.act(step + '/move', { dueAt: toTime(date, time || '00:00'), when: time ? 'at' : 'day' });
    };
    return;
  }

  const inner = document.createElement('div');
  box.append(inner);
  try {
    const screen = (await import(`/tools/${encodeURIComponent(job.tool)}/screen.mjs`)).default;
    await screen.work(inner, job, ctx);
  } catch (e) {
    console.error(e);
    inner.innerHTML = `<h2 tabindex="-1">${esc(job.title)}</h2><p role="alert">${esc(tool)} could not show this job. Try again, or look in Settings.</p><div class="acts">${btn('Open Settings', { href: '/settings' })}${customerButton(job)}</div>`;
  }
}

// The open thing among the rows that stand on the page: its row, and the ones before and after it
function markOpen(page) {
  const pane = page.closest('main')?.querySelector('.pane'), open = pane?.dataset.job, rows = [...page.querySelectorAll('.view a.row')], at = rows.findIndex(r => r.getAttribute('href') === open);
  rows.forEach((r, i) => (i === at ? r.setAttribute('aria-current', 'true') : r.removeAttribute('aria-current')));
  const near = pane?.querySelector('.near'), html = nearHtml(...[at - 1, at + 1].map(i => (at < 0 ? '' : rows[i]?.getAttribute('href') ?? '')));
  if (near && near.was !== html) near.innerHTML = near.was = html;
}

// A page of a tool, and one of its things in the details. Going from one thing to the next draws only the details: the page keeps its rows, its filters and its place
async function drawPage(el, view, id, ctx, base, head) {
  let page = el.querySelector('.page'), list;
  el.querySelector('.pane')?.remove();
  if (page?.live !== view.id) {
    el.innerHTML = `<div class="page">${head()}<section class="card work view" aria-label="${esc(view.name)}"></section></div>`;
    page = el.querySelector('.page');
    if (view.opens) {
      page.live = view.id;
      new MutationObserver(() => markOpen(page)).observe(page.querySelector('.view'), { childList: true, subtree: true });
    }
    list = () => drawView(page.querySelector('.view'), view, ctx);
  }
  const allowed = id && (!view.owner || ctx.owner);
  if (allowed) el.insertAdjacentHTML('beforeend', paneShell({ tool: base, name: view.name, href: address(base, view.id, id), before: '', after: '' }));
  else full = false;
  shape(el); markOpen(page);
  const box = el.querySelector('.pane .work');
  await Promise.all([list?.(), allowed && drawView(box, view, ctx, id).then(() => {
    if (!box.querySelector('h2')) box.firstElementChild?.insertAdjacentHTML('afterbegin', '<h2 tabindex="-1">This did not open</h2>');
  })]);
}

async function drawView(box, view, ctx, id) {
  if (view.owner && !ctx.owner) { box.innerHTML = msg('warn', 'This page is not here.', 'Only the owner can open it.'); return; }
  const inner = document.createElement('div');
  box.append(inner);
  try {
    await view.show(inner, ctx, id);
  } catch (e) {
    console.error(e);
    inner.innerHTML = `<p role="alert">${esc(view.name)} did not open. Try again, or look in Settings.</p><div class="acts">${btn('Open Settings', { href: '/settings' })}</div>`;
  }
}

// spec: base (the page's address), band({ n, folded, failed, view, data }) gives its HTML, tabs (HTML under it), filter, list (a tool's own rows, in the group "New to check": async, gives { jobs, total, error }),
// aside(ctx): async, HTML that stands beside the list. order(a, b): sorts the jobs within each group (late, approve, today and so on). views (a tool's own pages; with opens, show(el, ctx, id) draws one thing of the page, with one h2, and its rows are links to address(tool, page, id)), noJobs (it has only those), after(jobs) below the rows, pick (after a job the next one may also be a new or a folded one)
export async function board(el, sub, ctx, spec) {
  const at = viewFor(spec.views || [], sub, ctx.owner, spec.noJobs), thing = at?.opens ? sub.slice(at.id.length + 1) : '';
  if (at?.opens && el.querySelector('.page')?.live === at.id) { el.dataset.view = at.id; return drawPage(el, at, thing, ctx, spec.base); }
  const [data, extra, aside = ''] = await Promise.all([loadJobs(ctx), spec.list?.(ctx).catch(e => { console.error(e); return { error: 'The new ones did not load. Try again.' }; }), spec.aside?.(ctx)]);
  if (!el.isConnected) return;
  const { base } = spec, now = data.now ??= Date.now(), small = narrow(), view = at;
  // With an order of its own, the jobs stand as the list shows them, so that Previous, Next and the next job follow it too
  const mine = keep => { const all = [...brandJobs(data.jobs || [], ctx.brand, keep).filter(spec.filter || (() => true)), ...(extra?.jobs || [])]; return spec.order ? groupJobs(all.sort(spec.order)).flatMap(g => g.jobs) : all; };
  const jobs = mine(sub), counted = mine();
  const bandHtml = () => spec.band({
    n: total(counted.filter(isDue)) + (extra?.total ?? total(counted.filter(isNew))), folded: total(counted.filter(isFolded)), failed: !!(data.error || extra?.error), view, data, jobs: counted }) + (spec.tabs || '');
  el.dataset.view = view?.id || '';

  if (view) {
    if (sub && !inView(view, sub)) history.replaceState(null, '', address(base));
    last.id = '';
    return drawPage(el, view, thing, ctx, base, bandHtml);
  }
  if (data.error) {
    el.innerHTML = `<div class="page">${bandHtml()}<section class="card pad">${wrong(data.error)}</section></div>`;
    shape(el);
    el.onclick = e => { if (e.target.closest('[data-a="again"]')) ctx.refresh(); };
    return;
  }

  let id = sub, advanced = false;
  if (sub && last.id === sub && last.base === base && last.brand === ctx.brand) {
    const was = last.jobs.find(j => j.id === sub), is = jobs.find(j => j.id === sub);
    const now = j => j && (isDue(j) || isNew(j) || isFolded(j)); // a call that folds while it is open stays open
    if (now(was) && !now(is)) { advanced = true; id = small ? '' : nextJob(last.jobs, jobs, sub, spec.pick || isFolded(was)); }
  }
  const cur = jobs.find(j => j.id === id);
  if (sub !== (cur?.id || '')) history.replaceState(null, '', address(base, cur?.id)); // the one it named is done or gone
  last = { base, id: cur?.id || '', brand: ctx.brand, jobs };
  if (!cur) full = false;

  if (!cur) await spec.blank?.();
  if (!el.isConnected) return;
  const rows = listHtml(jobs, cur, base, now, { new: extra?.total }) + spec.after(jobs);
  el.innerHTML = `<div class="page">${bandHtml()}${extra?.error ? `<section class="card pad">${msg('warn', extra.error, '')}</section>` : ''}${data.missing && base === 'today' ? `<section class="card pad">${msg('warn', 'The questions of the agents did not load.', 'The page tries again by itself.')}</section>` : ''}${aside ? '<div class="beside">' : ''}${rows ? `<section class="card list" aria-label="To do">${rows}</section>` : ''}${aside ? `${aside}</div>` : ''}</div>${cur ? paneHtml(cur, jobs, ctx, base, now) : ''}`;
  shape(el);
  el.addEventListener('toggle', e => { const g = e.target.dataset?.g; if (g) e.target.open ? opened.add(g) : opened.delete(g); }, true);
  if (cur) await drawWork(el.querySelector('.pane .work'), cur, ctx, now, jobs);
  if (advanced && el.isConnected) (el.querySelector('.pane h2') ?? el.querySelector('h1'))?.focus({ preventScroll: true });
}

export async function show(el, sub, ctx) {
  const day1 = await import('./briefing.mjs'); if (sub === 'start' || sub.startsWith('start/')) return day1.show(el, sub, ctx);
  let first = false;
  const brand = ctx.brand ? `, ${ctx.brands.find(b => Number(b.id) === ctx.brand)?.name || ''} only` : '';
  await board(el, sub, ctx, {
    base: 'today',
    band: ({ n, failed, data, jobs }) => { const go = ctx.owner && n && !failed && day1.invite(ctx, n, data.now); return band({ tool: 'socket', name: 'Today', title: bandTitle({ n, failed, words: ['thing waits for you', 'things wait for you'], none: 'Nothing waits for you' }),
      button: go ? go.button : n && !failed ? btn('Open the first one', { href: address('today', firstDue(jobs).id) }) : '',
      line: `${lateLine(jobs) ? `${lateLine(jobs)}. ` : ''}${new Intl.DateTimeFormat('en-IN', { weekday: 'long', timeZone: 'Asia/Kolkata' }).format(data.now)}, ${day(data.now)}${brand}${go?.line ? `. ${go.line}` : ''}`, face: !failed, asleep: !n }) + (failed ? '' : tilesHtml(jobs, ctx.tools)); },
    aside: async () => { const [running, done] = await Promise.all([ctx.api('running'), ctx.api('done-today' + (ctx.brand ? `?brand=${Number(ctx.brand)}` : ''))]); return `<div class="side2">${runningHtml(running)}${doneHtml(done, ctx.tools)}</div>`; },
    // the empty words stand in the list, so a phone shows them too
    blank: async () => { const d = await ctx.api('customers'); first = !d.error && !d.customers.length; },
    after: jobs => {
      if (jobs.some(isDue)) return '';
      const leader = ctx.tools.find(t => t.id === 'leader' && t.on);
      const find = leader ? btn('Find businesses', { href: '/leader', kind: first ? 'go' : '' }) : '';
      if (first && !jobs.length) return empty('hello', 'Nothing here yet', 'Start with the people you want to reach.', find + btn('Add a customer', { a: 'add', kind: leader ? '' : 'go' }));
      const next = jobs.filter(j => j.group === 'later').sort((a, b) => a.dueAt - b.dueAt)[0];
      return empty('done', 'All done for today', next ? `The next one is on ${day(next.dueAt)}.` : 'Nothing is waiting for you.', find);
    },
  });
  if (!el.isConnected) return;
  el.addEventListener('click', async e => {
    if (e.target.closest('[data-a="add"]')) (await import('./find.mjs')).addCustomer(ctx);
    const run = e.target.closest('[data-a="run"]'); if (run) ctx.act(run.dataset.v);
  });
}
