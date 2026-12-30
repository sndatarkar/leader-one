// The page of a tool: its band, its own jobs from Today's list, and its pages
import { band, btn, msg } from './parts.mjs';
import { inView } from './address.mjs';
import { startOf, tabsHtml } from './menu.mjs';
import { bandLine, bandTitle, board } from './today.mjs';

// The words in the browser's tab: the page of the tool, or only the tool. Never a customer
export function tabName(name, views, sub, owner) {
  const view = views?.find(v => inView(v, sub) && (owner || !v.owner));
  return view ? `${view.name}, ${name}` : name;
}

// The main action of a tool, from its band or from the menu
export async function runStart(start, ctx) {
  if (start.choose !== 'customer') return start.run?.(ctx);
  // ponytail: a screen says what choosing does with start.step or start.pick; without them the customer's page opens
  (await import('./find.mjs')).openFind(ctx, { title: start.name, pick: async c => (start.step ? (await import('./customer.mjs')).openStep(ctx, c.id, start.step) : start.pick ? start.pick(c, ctx) : ctx.go('customers/' + c.id)) });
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
    el.className = '';
    el.innerHTML = `<div class="page">${band({ tool: id, name, low: true })}<section class="card pad">${msg('warn', why, '', btn('Open Settings', { href: '/settings' }))}</section></div>`;
    return;
  }
  const start = startOf(screen, ctx.owner), button = start ? btn(start.name, { a: 'start', icon: 'Add' }) : '';
  await board(el, sub, ctx, {
    base: id,
    filter: j => j.tool === id,
    pick: true,
    views: screen.views,
    noJobs: screen.noJobs,
    list: screen.list,
    tabs: tabsHtml(id, name, screen, sub, ctx.owner),
    band: ({ n, folded, failed, view, data }) => band({ tool: id, name, button, face: !failed, asleep: !n && !screen.noJobs,
      ...(view?.owner && !ctx.owner ? { title: name, line: tool.job } : view ? { at: screen.noJobs ? '' : view.name, title: view.name, line: view.line } : { title: bandTitle({ n, failed, words: screen.band }), line: bandLine({ note: data.notes?.[id], job: tool.job, folded }) }) }),
    after: () => '',
  });
  if (!el.isConnected) return;
  el.addEventListener('click', e => { if (e.target.closest('[data-a="start"]')) runStart(start, ctx); });
}
