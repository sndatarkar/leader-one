// The page of a new tool: its own jobs from Today's list, and one action at the top right
import { esc, btn, own, lockup, msg, empty } from './parts.mjs';
import { board, isDue } from './today.mjs';

// The words in the browser's tab: the page of the tool, or only the tool. Never a customer
export function tabName(name, views, sub, owner) {
  const view = views?.find(v => v.id === sub && (owner || !v.owner));
  return view ? `${view.name}, ${name}` : name;
}

export async function show(el, sub, ctx, id) {
  const tool = ctx.tools.find(t => t.id === id), name = tool?.name || id.charAt(0).toUpperCase() + id.slice(1);
  let screen, broken = !tool || !tool.on;
  if (!broken) {
    try { screen = (await import(`/tools/${encodeURIComponent(id)}/screen.mjs`)).default; } catch (e) { console.error(e); broken = true; }
  }
  if (!el.isConnected) return;
  ctx.title(tabName(name, screen?.views, sub, ctx.owner));
  if (broken) {
    const why = !tool ? `${name} is not here yet.` : !tool.on ? tool.why || `${name} is switched off.` : `${name} could not start.`;
    el.innerHTML = `<div class="cust"><div class="pad"><h1 tabindex="-1">${esc(name)}</h1>${msg('warn', why, '', btn('Open Settings', { href: '/settings' }))}</div></div>`;
    return;
  }
  const start = screen.start?.owner && !ctx.owner ? null : screen.start, action = kind => (start ? btn(start.name, { a: 'start', kind }) : '');
  await board(el, sub, ctx, {
    base: id,
    filter: j => j.tool === id,
    pick: true,
    views: screen.views,
    list: screen.list,
    style: ` style="${own(id)}"`,
    head: (now, today) => `<h1 tabindex="-1" aria-label="${esc(name)}">${lockup(id, 34)}</h1>${action('')}<p class="s">${esc(tool.job)}</p>${today.notes?.[id] ? `<p class="s">${esc(today.notes[id])}</p>` : ''}`,
    blank: () => '',
    after: (jobs, blank, view) => (jobs.length || view || screen.noJobs ? '' : empty('done', `Nothing waiting in ${name}`, tool.job, action(jobs.some(isDue) ? '' : 'go'))),
  });
  if (!el.isConnected) return;
  el.addEventListener('click', async e => {
    if (!e.target.closest('[data-a="start"]')) return;
    if (start.choose !== 'customer') return start.run?.(ctx);
    // ponytail: a screen says what choosing does with start.step or start.pick; without them the customer's page opens
    (await import('./find.mjs')).openFind(ctx, { title: start.name, pick: async c => (start.step ? (await import('./customer.mjs')).openStep(ctx, c.id, start.step) : start.pick ? start.pick(c, ctx) : ctx.go('customers/' + c.id)) });
  });
}
