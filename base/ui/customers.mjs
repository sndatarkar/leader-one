// The list of all customers with the open one beside it, and the page of possible doubles.
import { STEP, WHAT, ask, band, btn, chip, day, empty, esc, field, icon, mod, statusChip, waiting, when, wrong } from './parts.mjs';
import { drawCustomer, isLate } from './customer.mjs';
import { addCustomer } from './find.mjs';
import { closePane, nearHtml, paneShell, shape } from './today.mjs';

const FAR = ['lost', 'new', 'contacted', 'replied', 'interested', 'client'];
const STATUS = [['', 'Every status'], ['new', 'New'], ['contacted', 'Contacted'], ['replied', 'Replied'], ['interested', 'Interested'], ['client', 'Client'], ['lost', 'Lost'], ['never', 'Never contact']];
const WHY = { phone: 'phone number', email: 'email address', website: 'website' };

// The status of the chosen brand, or the furthest of all. Lost only when nothing else is left
export function furthest(brands = {}, brand = 0) {
  if (brand) return brands[brand] ?? 'new';
  return Object.values(brands).sort((a, b) => FAR.indexOf(b) - FAR.indexOf(a))[0] ?? 'new';
}
// By words in any order, by status and by the chosen brand
export function filterRows(list, { q = '', status = '', brand = 0 } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter((c) => {
    if (brand && Object.keys(c.brands ?? {}).length && !c.brands[brand]) return false;
    if (status && (status === 'never' ? !c.never : c.never || furthest(c.brands, brand) !== status)) return false;
    const text = [c.name, c.kind, c.area, c.city].join(' ').toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

export function rowHtml(c, { brand = 0, now = Date.now(), current } = {}) {
  const late = isLate(c.next, now), n = c.next, line = [c.area, c.last && `${WHAT[c.last.what] ?? c.last.what}, ${day(c.last.at)}`].filter(Boolean).join('. ');
  return `<a class="row cu${late ? ' late' : ''}" href="/customers/${Number(c.id)}"${current ? ' aria-current="true"' : ''}>${n ? mod(n.tool) : `<span class="mod">${icon(c.never ? 'Blocked' : 'Person')}</span>`}<span class="g"><b class="cut">${esc(c.name)}</b>${line ? `<span class="s cut">${esc(line)}</span>` : ''}</span>`
    + `${statusChip(furthest(c.brands, brand), c.never)}<time class="n">${n ? `${late ? 'Late. ' : ''}${esc(STEP[n.type] ?? n.type)}, ${esc(when(n.dueAt, n.when, now))}` : ''}</time>${icon('Next')}</a>`;
}

const FAILED = 'The list did not load';
const top = (title, button = '', line) => band({ tool: 'socket', name: 'Customers', title, line, button, face: title !== FAILED });
const seen = { q: '', status: '', shown: 100 }; // kept over a refresh, and while someone is open
const at = (c) => (c ? `/customers/${Number(c.id)}` : '');

export async function show(el, sub, ctx) {
  el.onclick = el.oninput = null;
  const boxes = [['#cq', 'q'], ['#cs', 'status']].map(([css, k]) => [el.querySelector(css), k]).filter(([box]) => box);
  for (const [box, k] of boxes) box.value = seen[k];
  if (boxes.length) el.oninput = (e) => { const k = boxes.find(([box]) => box === e.target)?.[1]; if (k) seen[k] = e.target.value; }; // the old drawing stands until the answer is there, and letters typed meanwhile count
  if (sub === 'doubles') return showDoubles(el, ctx);
  const id = /^\d+$/.test(sub) ? Number(sub) : 0, stop = el.innerHTML ? () => {} : waiting(el);
  const [data, one] = await Promise.all([ctx.api('customers'), id ? ctx.api(`customers/${id}`) : null]);
  stop();
  if (!el.isConnected) return;
  ctx.title(id ? one.customer?.name ?? 'Customer' : 'Customers');
  const all = data.customers ?? [], find = () => filterRows(all, { ...seen, brand: ctx.brand }), here = (c) => c.id === id || one?.customer?.ids?.includes(c.id);
  let rows = find();
  const typing = boxes.some(([box, k]) => k === 'q' && box === document.activeElement);
  const near = () => { const i = rows.findIndex(here); return i < 0 ? ['', ''] : [at(rows[i - 1]), at(rows[i + 1])]; };
  seen.shown = Math.max(seen.shown, Math.ceil((rows.findIndex(here) + 1) / 100) * 100); // whoever is open stands in the list, also after Next

  const only = ctx.brand ? `${ctx.brands.find((b) => Number(b.id) === ctx.brand)?.name ?? ''} only` : '', add = btn('Add a customer', { a: 'add', icon: 'Add' }), n = Number(data.doubles?.length ?? data.doubles) || 0, mine = filterRows(all, { brand: ctx.brand }).length;
  el.innerHTML = `<div class="page">${data.error ? top(FAILED) : top(mine ? `${mine.toLocaleString('en-IN')} ${mine === 1 ? 'customer' : 'customers'}` : 'No customers yet', add, only)}${data.error ? `<section class="card pad">${wrong(data.error)}</section>` : `<section class="card list" aria-label="Customers">`
    + (n ? `<p class="note"><span>${n === 1 ? 'One customer may be here twice.' : `${n} customers may be here twice.`}</span><a class="lnk" href="/customers/doubles">Look at ${n === 1 ? 'it' : 'them'}</a></p>` : '')
    + (all.length ? `<div class="fr bar">${field({ id: 'cq', label: 'Find in this list', value: seen.q })}${field({ id: 'cs', label: 'Status', value: seen.status, options: STATUS })}</div><div id="cl"></div>`
      : empty('hello', 'Nothing here yet', 'Start with the people you want to reach.')) + '</section>'}</div>`;
  if (id) {
    const [before, after] = near();
    el.insertAdjacentHTML('beforeend', paneShell({ tool: 'socket', name: 'Customer', href: `/customers/${id}`, before, after }));
    drawCustomer(el.querySelector('.pane .work'), one, ctx);
    shape(el);
  } else closePane(el);

  const list = () => {
    const box = el.querySelector('#cl'); if (!box) return;
    box.innerHTML = rows.length
      ? rows.slice(0, seen.shown).map((c) => rowHtml(c, { brand: ctx.brand, current: !!id && here(c) })).join('') + (rows.length > seen.shown ? `<p class="none">${btn('Show 100 more', { a: 'more' })}</p>` : '')
      : empty('hello', 'Nothing found', 'Try other words or another status.', btn('Show all', { a: 'all' }));
  };
  list();
  if (typing) { const box = el.querySelector('#cq'); box?.focus({ preventScroll: true }); box?.setSelectionRange(seen.q.length, seen.q.length); }
  const again = () => {
    seen.shown = 100; rows = find(); list();
    const box = el.querySelector('.near'); if (box) box.innerHTML = nearHtml(...near());
  };
  el.oninput = (e) => {
    if (e.target.id === 'cq') seen.q = e.target.value;
    else if (e.target.id === 'cs') seen.status = e.target.value;
    else return;
    again();
  };
  el.onclick = (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'add') addCustomer(ctx);
    if (a === 'again') ctx.refresh();
    if (a === 'more') { seen.shown += 100; list(); }
    if (a === 'all') { Object.assign(seen, { q: '', status: '' }); el.querySelector('#cq').value = ''; el.querySelector('#cs').value = ''; again(); }
  };
}

async function showDoubles(el, ctx) {
  const stop = waiting(el), { pairs, error } = await ctx.api('doubles'), page = (title, inside) => `<div class="page">${top(title)}<section class="card pad">${inside}</section></div>`;
  stop();
  if (!el.isConnected) return;
  ctx.title('Possible doubles');
  closePane(el);
  if (error) {
    el.innerHTML = page(FAILED, wrong(error));
    el.onclick = (e) => { if (e.target.closest('[data-a="again"]')) ctx.refresh(); };
    return;
  }
  el.innerHTML = page('The same customer twice?', '<p class="s"><a class="lnk" href="/customers">Back to Customers</a></p>'
    + (pairs.length ? pairs.map((p, i) => `<section class="fl" style="align-items:stretch;flex-wrap:wrap;border-bottom:1px solid var(--line);padding:18px 0">`
      + p.customers.map((c) => `<div style="flex:1 1 220px;min-width:0"><a class="lnk" href="/customers/${Number(c.id)}">${esc(c.name)}</a><p class="s">${esc(c.area ?? 'Area not checked')}</p></div>`).join('')
      + `<div style="flex:1 0 100%">${chip('Same ' + p.why.map((w) => WHY[w] ?? w).join(' and '), 'warn', 'Info')}</div>${btn('Same customer', { a: 'join', v: i })}${btn('Different', { a: 'apart', v: i })}</section>`).join('')
      : empty('done', 'No doubles', 'Nothing here needs a look.', '')));
  el.onclick = (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const [x, y] = pairs[b.dataset.v]?.customers ?? []; if (!x) return;
    if (b.dataset.a === 'apart') ctx.act('apart', { a: x.id, b: y.id });
    if (b.dataset.a === 'join') ask({
      title: 'Join them into one customer?', yes: 'Join',
      body: field({ id: 'jk', label: 'Which name should stay?', options: [x, y].map((c) => [String(c.id), [c.name, c.area].filter(Boolean).join(', ')]) }),
      onYes: async (form) => { const keep = Number(form.querySelector('#jk').value); return (await ctx.act('join', { keep, other: keep === x.id ? y.id : x.id })).error; },
    });
  };
}
