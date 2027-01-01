// The menu, the tabs of a tool's pages, and the bar of a phone: only their HTML, made from plain data. frame.mjs handles the clicks
import { address, inView } from './address.mjs';
import { esc, icon, mod, own, socket } from './parts.mjs';
import { brandJobs, isDue, total, viewRows } from './today.mjs';

const GROUPS = ['Find', 'Talk', 'Sell', 'Keep'];

// The pages of a tool that this person may see: "To do", then its own. A tool that never has work starts with its first page
export function pagesOf(id, screen, owner) {
  if (!screen) return [];
  const own = viewRows(screen.views ?? [], owner).map(v => ({ id: v.id, name: v.name, opens: v.opens, href: address(id, v.id) }));
  if (!screen.noJobs) return [{ id: '', name: 'To do', href: address(id) }, ...own];
  return own.map((p, i) => (i ? p : { ...p, id: '', href: address(id) }));
}
// Its main action, for who may
export const startOf = (screen, owner) => (screen?.start && (owner || !screen.start.owner) ? screen.start : undefined);

// Which page this is: a job stands on "To do", and a hidden page is none of them
function pageAt(pages, screen, sub) {
  return pages.find(p => inView(p, sub)) ?? ((screen?.views ?? []).some(v => v.id === sub && v.hidden) ? undefined : pages[0]);
}
const links = (pages, at, cls) => pages.map((p, i) => `<a${cls ? ` class="${cls}" id="${cls}${i}"` : ''} href="${esc(p.href)}"${p === at ? ' aria-current="page"' : ''}>${esc(p.name)}</a>`).join('');

export function tabsHtml(id, name, screen, sub, owner) {
  const pages = pagesOf(id, screen, owner);
  return pages.length > 1 ? `<nav class="subs" aria-label="Pages of ${esc(name)}">${links(pages, pageAt(pages, screen, sub))}</nav>` : '';
}

// s: { name, user, owner, brands, brand, tools, jobs, screens, page, sub, folded, open }
export function menuHtml(s) {
  const due = brandJobs(s.jobs, s.brand).filter(isDue);
  const item = ({ id, name, art, n = 0, start, tool = 'socket' }) => `<div class="it${s.page === id ? ' on' : ''}" style="${own(tool)}"><a href="/${esc(id)}"${s.page === id ? ` aria-current="${tool === 'socket' ? 'page' : 'true'}"` : ''}${s.folded ? ` title="${esc(name)}"` : ''}>${art}<span class="t">${esc(name)}</span>${n ? `<span class="sr">, ${n} waiting</span>` : ''}</a>${start ? `<button type="button" class="add" data-a="start" data-v="${esc(id)}" aria-label="${esc(start.name)}" title="${esc(start.name)}">${icon('Add')}</button>` : ''}<em class="n" aria-hidden="true">${n || ''}</em></div>`;
  const tool = t => {
    const screen = s.screens[t.id], n = total(due.filter(j => j.tool === t.id)), pages = s.page === t.id ? pagesOf(t.id, screen, s.owner) : [];
    return item({ id: t.id, tool: t.id, name: t.name, art: mod(t.id, 18, !n), n, start: startOf(screen, s.owner) }) + links(pages, pageAt(pages, screen, s.sub), 'su');
  };
  const lead = s.tools.filter(t => t.on && t.group === 'lead').map(tool).join(''); // under Today, without a heading
  const groups = GROUPS.map(g => {
    const list = s.tools.filter(t => t.on && String(t.group).toLowerCase() === g.toLowerCase());
    return list.length ? `<h3>${g}</h3>${list.map(tool).join('')}` : '';
  }).join('');
  const letters = String(s.user.name || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase(), fold = s.folded ? 'Open the menu' : 'Fold the menu';
  return `<div class="hat">${socket(24, 'hello')}<span>${esc(s.name)}</span><button type="button" class="find" data-a="search" aria-label="Search, Control K" title="Search, Ctrl K">${icon('Search')}<span>Search</span><em>Ctrl K</em></button><button type="button" id="fold" aria-label="${fold}" title="${fold}">${icon('Fold')}</button></div>
<div class="mid">${item({ id: 'today', name: 'Today', art: icon('Date'), n: total(due) })}${lead}${item({ id: 'customers', name: 'Customers', art: icon('Person') })}${groups}</div>
<div class="foot">${item({ id: 'settings', name: 'Settings', art: icon('Settings') })}
<div class="who"><span class="av" aria-hidden="true">${esc(letters)}</span><span><b>${esc(s.user.name)}</b><select id="brand" aria-label="Show brand"${s.folded ? ' title="Show brand"' : ''}><option value="0">All brands</option>${s.brands.map(b => `<option value="${esc(b.id)}"${Number(b.id) === s.brand ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></span></div></div>`;
}

// A phone: the open tool shows its face and name on the button that opens the menu
export function barHtml(s) {
  const t = s.tools.find(x => x.id === s.page), at = id => (s.page === id && !s.open ? ' aria-current="page"' : '');
  const n = total(brandJobs(s.jobs, s.brand).filter(j => isDue(j) && j.tool === t?.id));
  return `<a href="/today"${at('today')}>${icon('Date')}<span>Today</span></a><a href="/customers"${at('customers')}>${icon('Person')}<span>Customers</span></a>`
    + `<button type="button" id="tools" aria-expanded="${!!s.open}"${t && !s.open ? ' aria-current="true"' : ''}>${t ? mod(t.id, 22, !n) : socket(22)}<span class="cut">${esc(t?.name ?? 'Tools')}</span>${t ? '<span class="sr">, all tools</span>' : ''}</button>`
    + `<button type="button" data-a="search">${icon('Search')}<span>Search</span></button>`;
}
