// Today: the list on the left, the job's work on the right. A tool's page is the same board with only its own jobs
import { STEP, esc, btn, row, own, lockup, empty, wrong, field, fieldError, msg, day, when, toTime } from './parts.mjs';
import { address } from './address.mjs';

export const isDue = j => j.group === 'late' || j.group === 'approve' || j.group === 'today';
const isFolded = j => j.group === 'folded';
const isNew = j => j.group === 'new'; // rows a tool shows on its own page only, never in Today
export const brandJobs = (jobs, brand, keep) => jobs.filter(j => !brand || !j.brandId || Number(j.brandId) === brand || j.id === keep);

// A row that stands for several, such as "12 emails to read", counts as 12. The menu, the band and Today all count this way
export const total = jobs => jobs.reduce((n, j) => n + (Number(j.count) > 0 ? Number(j.count) : 1), 0);

// The sentence of the band and the line under it. words: what one is called, and several
export const bandTitle = ({ n, words, none = 'Nothing waits here', failed }) => (failed ? 'The list did not load' : n ? `${n.toLocaleString('en-IN')} ${words[n === 1 ? 0 : 1]}` : none);
export function bandLine({ note, job = '', folded = 0 }) {
  if (!folded) return note || job;
  return `${note ? note.replace(/\.$/, '') + '. ' : ''}${folded} more ${folded === 1 ? 'stands' : 'stand'} folded below`;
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

const india = ts => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(ts);
export const tomorrow = now => india(now + 86_400_000);
export const afterToday = (date, now) => !!date && date > india(now);

// A step without words of its own says what to do
const lineOf = j => j.line || STEP[j.type] || '';
const cap = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const narrow = () => matchMedia('(max-width: 820px)').matches;

// A tool's own views, under its jobs. Hidden ones open by their address only
export const viewRows = (views, owner) => views.filter(v => !v.hidden && (owner || !v.owner));
// The view in the work side: the one the address names, else on a wide window the first one when no job is open
export const viewFor = (views, sub, owner, job, small) => views.find(v => v.id === sub) || (job || small ? undefined : viewRows(views, owner)[0]);

let last = { base: '', id: '', brand: 0, jobs: [] };
const opened = new Set(); // folded groups the person opened

// totals: how many there are of a group, when the list shows only the first of them
export function listHtml(jobs, cur, base, now, totals = {}) {
  const one = j => row({ href: address(base, j.id), tool: j.tool, title: j.title, line: lineOf(j), time: j.dueAt ? when(j.dueAt, j.when, now) : j.time, late: j.group === 'late', current: cur?.id === j.id });
  return groupJobs(jobs).map(g => {
    const rows = g.jobs.map(one).join(''), head = `${esc(g.label)} <span class="n">${totals[g.key] ?? total(g.jobs)}</span>`;
    if (!g.folded) return `<h2 class="${g.key === 'late' ? 'lt' : ''}">${head}</h2>${rows}`;
    const open = opened.has(g.label) || g.jobs.some(j => j.id === cur?.id);
    return `<details data-g="${esc(g.label)}"${open ? ' open' : ''}><summary>${head}</summary>${rows}</details>`;
  }).join('');
}

const toolName = (ctx, id) => ctx.tools.find(t => t.id === id)?.name || cap(id);
const customerButton = job => (job.customerId ? btn('Open customer', { href: '/customers/' + encodeURIComponent(job.customerId) }) : '');
const said = job => (job.said ? `<h3>What they said</h3><div class="say"><p>${esc(job.said)}</p></div>` : '');

// Why a step is only a reminder: in the tool's own words, or else because the tool is off or not built
export const whyPlain = (job, tool, here) => job.why || `${tool} ${here ? 'is switched off' : 'is not here yet'}, so this is a plain reminder.`;

function moveForm(job, now) {
  const min = tomorrow(now);
  return `<h3>Move to when?</h3><form novalidate class="f">${field({ id: 'wd', label: 'Day', type: 'date', value: min, more: `min="${min}"` })}${field({ id: 'wt', label: 'Time, if it matters', type: 'time' })}<div class="fl"><button class="btn go">Save</button>${btn('Go back', { a: 'back' })}</div></form>`;
}

// One job, drawn into the work side
async function drawWork(box, job, ctx, base, now) {
  const tool = toolName(ctx, job.tool), back = `<a class="btn bk" href="/${esc(base)}">Back to the list</a>`;
  const head = `${back}${lockup(job.tool, 36)}<h2 tabindex="-1">${esc(job.title)}</h2>${lineOf(job) ? `<p>${esc(lineOf(job))}</p>` : ''}`;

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

  box.innerHTML = back;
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

async function drawView(box, view, ctx, base) {
  const back = `<a class="btn bk" href="/${esc(base)}">Back to the list</a>`;
  if (view.owner && !ctx.owner) { box.innerHTML = back + msg('warn', 'This page is not here.', ''); return; }
  box.innerHTML = `${back}<h2 tabindex="-1">${esc(view.name)}</h2>`;
  const inner = document.createElement('div');
  box.append(inner);
  try {
    await view.show(inner, ctx);
  } catch (e) {
    console.error(e);
    inner.innerHTML = `<p role="alert">${esc(view.name)} did not open. Try again, or look in Settings.</p><div class="acts">${btn('Open Settings', { href: '/settings' })}</div>`;
  }
}

// spec: list (a tool's own rows, in the group "New to check": async, gives { jobs, total, error }), views (a tool's own, see viewFor), base (the page's address), filter, head(now, today's answer), blank(all jobs) for an empty work side, after(jobs, blank, view) below the rows, pick (opens the first job even when nothing is due)
export async function board(el, sub, ctx, spec) {
  const [data, extra] = await Promise.all([ctx.api('today'), spec.list?.(ctx).catch(e => { console.error(e); return { error: 'The new ones did not load. Try again.' }; })]);
  if (!el.isConnected) return;
  if (data.error) {
    el.innerHTML = wrong(data.error);
    el.onclick = e => { if (e.target.closest('[data-a="again"]')) ctx.refresh(); };
    return;
  }
  const { base, now = data.now } = spec, small = narrow();
  const jobs = [...brandJobs(data.jobs, ctx.brand, sub).filter(spec.filter || (() => true)), ...(extra?.jobs || [])];
  const views = spec.views || [], asked = views.some(v => v.id === sub);
  let id = sub, advanced = false;
  if (last.base === base && last.brand === ctx.brand && last.id && (!sub || sub === last.id)) {
    const was = last.jobs.find(j => j.id === last.id), is = jobs.find(j => j.id === last.id);
    const now = j => j && (isDue(j) || isNew(j) || isFolded(j)); // a call that folds while it is open stays open
    if (now(was) && !now(is)) { advanced = true; id = small ? '' : nextJob(last.jobs, jobs, last.id, spec.pick || isFolded(was)); }
  }
  const cur = asked ? undefined : jobs.find(j => j.id === id) || (small ? undefined : jobs.find(isDue) || (spec.pick ? jobs.find(isNew) || jobs.find(isFolded) || jobs[0] : undefined));
  const view = viewFor(views, sub, ctx.owner, cur, small), rows = viewRows(views, ctx.owner);
  if (sub && !asked && sub !== (advanced ? id : cur?.id)) history.replaceState(null, '', address(base));
  if (advanced && id) history.replaceState(null, '', address(base, id));
  last = { base, id: cur?.id || '', brand: ctx.brand, jobs };

  const blank = cur || view ? '' : await spec.blank(jobs, now);
  if (!el.isConnected) return;
  el.innerHTML = `<div class="day${view ? ' wide' : ''}${asked || (cur && (sub || advanced) && id) ? ' open' : ''}"><section class="list"${spec.style || ''}><header>${spec.head(now, data)}</header>${extra?.error ? msg('warn', extra.error, '') : ''}${listHtml(jobs, cur, base, now, { new: extra?.total })}${spec.after(jobs, blank, view)}${rows.length ? `<h2>Pages</h2>${rows.map(v => row({ href: address(base, v.id), title: v.name, line: v.line, current: view === v })).join('')}` : ''}</section>${cur
    ? `<section class="work" style="${own(cur.tool)}" aria-label="Selected job"></section>`
    : `<section class="work plain"${view ? ` aria-label="${esc(view.name)}"` : ''}></section>`}</div>`;
  el.addEventListener('toggle', e => { const g = e.target.dataset?.g; if (g) e.target.open ? opened.add(g) : opened.delete(g); }, true);
  if (!cur && !view) return;
  const box = el.querySelector('.work');
  await (cur ? drawWork(box, cur, ctx, base, now) : drawView(box, view, ctx, base));
  if (advanced && el.isConnected) (small ? el.querySelector('h1') : box.querySelector('h2'))?.focus({ preventScroll: true });
}

export async function show(el, sub, ctx) {
  let first = false;
  await board(el, sub, ctx, {
    base: 'today',
    head: now => `<h1 tabindex="-1">Today</h1><span class="s">${esc(new Intl.DateTimeFormat('en-IN', { weekday: 'long', timeZone: 'Asia/Kolkata' }).format(now))}, ${esc(day(now))}${ctx.brand ? `, ${esc(ctx.brands.find(b => Number(b.id) === ctx.brand)?.name || '')} only` : ''}</span>`,
    // the empty words stand in the list, so a phone shows them too
    blank: async () => { const d = await ctx.api('customers'); first = !d.error && !d.customers.length; return ''; },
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
  });
}
