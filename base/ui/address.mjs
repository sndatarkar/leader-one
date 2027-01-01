// The addresses of the pages: /mailer/sent. The page and server.mjs both use these rules, so nothing here may touch the page or the disk
export const TOOL_IDS = ['manager', 'leader', 'prospector', 'poster', 'listener', 'mailer', 'caller', 'maker', 'quoter', 'reporter', 'reminder'];
export const PAGES = ['today', 'customers', 'settings', 'setup'];

// The addresses from before Socket: /#leads
const MOVED = { dashboard: '/today', people: '/settings/people', 'poster-week': '/poster/calendar', 'poster-posted': '/poster/results', 'poster-settings': '/settings/poster', emails: '/mailer', replies: '/mailer', 'mail-settings': '/settings/mailer', leads: '/leader/all', scrape: '/leader/searches', backlinks: '/leader/bring', prospects: '/prospector', 'prospects-emails': '/prospector/emails', 'prospects-import': '/prospector/bring', 'prospects-settings': '/settings/prospector' };

export const address = (page, sub = '', id = '') => `/${page}${sub ? '/' + encodeURIComponent(sub) : ''}${id === '' ? '' : '/' + encodeURIComponent(id)}`;
// Is this the page of a tool, or a thing on it, such as /mailer/sent/m12? view: { id, opens }
export const inView = (view, sub) => view.id === sub || (!!view.opens && sub.startsWith(view.id + '/'));

const decode = (part) => { try { return decodeURIComponent(part); } catch { return part; } }; // what can't be read is kept as typed
// Split first, then decode, because a part can hold a slash. An address nobody knows is Today
export function parse(at, more = []) {
  const [page, ...rest] = String(at || '').replace(/^[#/]/, '').replace(/\/$/, '').split('/');
  return [...PAGES, ...TOOL_IDS, ...more].includes(page) ? { page, sub: rest.map(decode).join('/') } : { page: 'today', sub: '' };
}

// Is this the address of a page? The sign-in sends people to it, so no //, no .. and no line break may get through: only what encodeURIComponent leaves
export function isPage(path, ids) {
  if (path === '/') return true;
  if (typeof path !== 'string' || path.length > 500 || path.split('/').some(part => /^(\.|%2e){1,2}$/i.test(part))) return false;
  const m = path.match(/^\/([a-z][a-z0-9]*)(?:\/[\w.!~*'()%-]+)*\/?$/);
  return !!m && [...PAGES, ...ids].includes(m[1]);
}

// The address that should stand there. Only at / does what follows the # say where to go
export function settle(path, hash, more = []) {
  if (path !== '/') return path;
  const old = String(hash || '').replace(/^#/, ''), { page, sub } = parse(old, more);
  return Object.hasOwn(MOVED, old) ? MOVED[old] : address(page, sub);
}

// A click on a link: 'go' changes the page, 'stay' does nothing because it is the page you are on, and '' leaves it to the browser
export function takes(click, link, here, ids) {
  if (click.defaultPrevented || click.button || click.ctrlKey || click.metaKey || click.shiftKey || click.altKey || link.target || link.download) return '';
  const to = new URL(link.href, here), at = new URL(here);
  if (to.origin !== at.origin || !isPage(to.pathname, ids)) return '';
  return to.pathname === at.pathname ? 'stay' : 'go';
}
