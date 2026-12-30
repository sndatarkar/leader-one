// The list of all customers, and the page of possible doubles.
import { STEP, WHAT, ask, band, btn, chip, day, empty, esc, field, icon, statusChip, waiting, when, wrong } from './parts.mjs';
import { addCustomer } from './find.mjs';

const FAR = ['lost', 'new', 'contacted', 'replied', 'interested', 'client'];
const STATUS = [['', 'Every status'], ['new', 'New'], ['contacted', 'Contacted'], ['replied', 'Replied'], ['interested', 'Interested'], ['client', 'Client'], ['lost', 'Lost'], ['never', 'Never contact']];
const WHY = { phone: 'phone number', email: 'email address', website: 'website' };

// The status of the chosen brand, or the furthest of all. Lost only when nothing else is left
export function furthest(brands = {}, brand = 0) {
  if (brand) return brands[brand] ?? 'new';
  return Object.values(brands).sort((a, b) => FAR.indexOf(b) - FAR.indexOf(a))[0] ?? 'new';
}
const indiaDay = (ts) => new Date(ts + 19_800_000).toISOString().slice(0, 10);
export const isLate = (next, now = Date.now()) => !!next && (next.when === 'at' ? now > next.dueAt + 900_000 : indiaDay(next.dueAt) < indiaDay(now));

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

export function rowHtml(c, brand = 0, now = Date.now()) {
  const late = isLate(c.next, now), n = c.next;
  return `<tr><td><a class="lnk" href="/customers/${Number(c.id)}">${esc(c.name)}</a></td><td>${esc(c.area ?? '')}</td><td>${statusChip(furthest(c.brands, brand), c.never)}</td>`
    + `<td>${c.last ? `${esc(WHAT[c.last.what] ?? c.last.what)}, ${esc(day(c.last.at))}` : ''}</td>`
    + `<td class="${late ? 'lt' : ''}">${n ? `${late ? 'Late. ' : ''}${esc(STEP[n.type] ?? n.type)}, ${esc(when(n.dueAt, n.when, now))}` : ''}</td></tr>`;
}

const FAILED = 'The list did not load';
const page = (title, button, inside, line) => `<div class="page">${band({ tool: 'socket', name: 'Customers', title, line, button, face: title !== FAILED })}<section class="card pad">${inside}</section></div>`;
const seen = { q: '', status: '', shown: 100 }; // kept over a refresh

export async function show(el, sub, ctx) {
  el.onclick = el.oninput = null;
  const stop = waiting(el), doubles = sub === 'doubles';
  const data = await ctx.api(doubles ? 'doubles' : 'customers');
  stop();
  if (!el.isConnected) return;
  ctx.title(doubles ? 'Possible doubles' : 'Customers');
  if (data.error) {
    el.innerHTML = page(FAILED, '', wrong(data.error));
    el.onclick = (e) => { if (e.target.closest('[data-a="again"]')) show(el, sub, ctx); };
    return;
  }
  if (doubles) return showDoubles(el, data.pairs, ctx);

  const all = data.customers, only = ctx.brand ? `${ctx.brands.find((b) => Number(b.id) === ctx.brand)?.name ?? ''} only` : '', add = btn('Add a customer', { a: 'add', icon: 'Add' }), n = Number(data.doubles?.length ?? data.doubles) || 0, mine = filterRows(all, { brand: ctx.brand }).length;
  el.innerHTML = page(mine ? `${mine.toLocaleString('en-IN')} ${mine === 1 ? 'customer' : 'customers'}` : 'No customers yet', add, (n ? `<p class="fl" style="margin-bottom:18px">${icon('Warning')} ${n === 1 ? 'One customer may be here twice.' : `${n} customers may be here twice.`} <a class="lnk" href="/customers/doubles">Look at ${n === 1 ? 'it' : 'them'}</a></p>` : '')
    + (all.length ? `<div class="fl">${field({ id: 'cq', label: 'Find in this list', value: seen.q })}${field({ id: 'cs', label: 'Status', value: seen.status, options: STATUS })}</div><div id="cl"></div>`
      : empty('hello', 'Nothing here yet', 'Start with the people you want to reach.')), only);

  const list = () => {
    const box = el.querySelector('#cl'); if (!box) return;
    const rows = filterRows(all, { ...seen, brand: ctx.brand });
    box.innerHTML = rows.length
      ? `<div class="scroll"><table class="dt"><thead><tr><th>Business</th><th>Area</th><th>How far</th><th>Last</th><th>Next step</th></tr></thead><tbody>${rows.slice(0, seen.shown).map((c) => rowHtml(c, ctx.brand)).join('')}</tbody></table></div>`
        + (rows.length > seen.shown ? `<p class="fl">${btn('Show 100 more', { a: 'more' })}</p>` : '')
      : empty('hello', 'Nothing found', 'Try other words or another status.', btn('Show all', { a: 'all' }));
  };
  list();
  el.oninput = (e) => {
    if (e.target.id === 'cq') seen.q = e.target.value;
    else if (e.target.id === 'cs') seen.status = e.target.value;
    else return;
    seen.shown = 100; list();
  };
  el.onclick = (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'add') addCustomer(ctx);
    if (a === 'more') { seen.shown += 100; list(); }
    if (a === 'all') { Object.assign(seen, { q: '', status: '', shown: 100 }); el.querySelector('#cq').value = ''; el.querySelector('#cs').value = ''; list(); }
  };
}

function showDoubles(el, pairs, ctx) {
  el.innerHTML = page('The same customer twice?', '', '<p class="s"><a class="lnk" href="/customers">Back to Customers</a></p>'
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
