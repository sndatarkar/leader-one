// The one version of each part. Text given to a part is escaped here; extraHtml, body and buttonsHtml are HTML made by the caller.
import { ART, FACE, PLATE } from './logos.mjs';

const MARKS = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => MARKS[c]);

const UI = {Search:'<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L20.500 20.500"/>',Add:'<path d="M12 4.500v15M4.500 12h15"/>',Close:'<path d="M6 6l12 12M18 6L6 18"/>',Done:'<path d="M4.500 12.500l5 5L19.500 7"/>',Call:'<path d="M5 4.500h3.500l1.800 4.500-2.300 1.700a12 12 0 0 0 5.300 5.300l1.700-2.300 4.500 1.800V19a1.500 1.500 0 0 1-1.500 1.500C10.500 20.500 3.500 13.500 3.500 6A1.500 1.500 0 0 1 5 4.500z"/>',Email:'<rect x="3.500" y="5.500" width="17" height="13" rx="3"/><path d="M4.500 8l7.500 5.500L19.500 8"/>',Date:'<rect x="4" y="5.500" width="16" height="14.500" rx="3"/><path d="M4 10.500h16M8.500 3.500v3.500M15.500 3.500v3.500"/>',Time:'<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',Edit:'<path d="M4.500 19.500l1-4.500L16 4.500l3.500 3.500L9 18.500z"/>',Delete:'<path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l1 12.500h9l1-12.500"/>',Copy:'<rect x="8.500" y="8.500" width="11.500" height="11.500" rx="2.500"/><path d="M15.500 5.500V5A1.500 1.500 0 0 0 14 3.500H5.500A2 2 0 0 0 3.500 5.500V14A1.500 1.500 0 0 0 5 15.500h.5"/>',Undo:'<path d="M8.500 4.500L4 9l4.500 4.500M4.500 9H14a5.500 5.500 0 0 1 0 11H9"/>',Settings:'<path d="M4 7.500h9M18.500 7.500H20M4 16.500h1.500M11 16.500h9"/><circle cx="15.800" cy="7.500" r="2.600"/><circle cx="8.200" cy="16.500" r="2.600"/>',More:'<path d="M5.500 12h.01M12 12h.01M18.500 12h.01" stroke-width="3.800"/>',Warning:'<path d="M12 4l9 15.500H3zM12 10v4M12 16.700h.01"/>',Info:'<circle cx="12" cy="12" r="8.500"/><path d="M12 11.500v4.500M12 8h.01"/>',Note:'<path d="M5 4.500h14v10l-5 5H5zM13.500 19.500v-5.500H19"/>',Download:'<path d="M12 4v11M7.500 10.500L12 15l4.500-4.500M4.500 19.500h15"/>',Show:'<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.600"/>',Lock:'<rect x="5" y="10.500" width="14" height="9.500" rx="2.500"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>',Person:'<circle cx="12" cy="8" r="3.800"/><path d="M4.500 20c.5-4 3.500-6 7.500-6s7 2 7.500 6"/>',Link:'<path d="M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',Down:'<path d="M6 9l6 6 6-6"/>',Fold:'<rect x="4" y="5" width="16" height="14" rx="3"/><path d="M9.500 5v14"/>',Full:'<path d="M14 4.500h5.500V10M10 19.500H4.500V14M19 5l-6 6M5 19l6-6"/>',Small:'<path d="M13 5.500V11h5.500M11 18.500V13H5.500M13.500 10.500L20 4M10.500 13.500L4 20"/>',Back:'<path d="M14.500 5.500L8 12l6.500 6.500"/>',Next:'<path d="M9.500 5.500L16 12l-6.500 6.500"/>',Blocked:'<circle cx="12" cy="12" r="8.500"/><path d="M6 6l12 12"/>'};
export const icon = (name) => (Object.hasOwn(UI, name) ? `<svg class="ui" viewBox="0 0 24 24" aria-hidden="true">${UI[name]}</svg>` : '');

// Only our own pages, the web, phone and email
const link = (href) => {
  const h = String(href).trim(), web = /^https?:/i.test(h);
  const ok = web || /^(#|\/(?![\/\\])|mailto:|tel:)/i.test(h);
  return ` href="${esc(ok ? h : '#')}"${web ? ' rel="noopener noreferrer" target="_blank"' : ''}`;
};
const data = (a, v) => (a ? ` data-a="${esc(a)}"` : '') + (v === undefined ? '' : ` data-v="${esc(v)}"`);

export function btn(text, { a, v, kind = '', icon: pic, href, more = '' } = {}) {
  const cls = ['btn', kind, pic && !text ? 'icon' : ''].filter(Boolean).join(' ');
  const inside = (pic ? icon(pic) : '') + esc(text), attrs = `class="${esc(cls)}"${data(a, v)}${more ? ` ${more}` : ''}`;
  if (href !== undefined && href !== null) return `<a ${attrs}${link(href)}>${inside}</a>`;
  // Without data-a it is the button of a form
  return `<button ${/\btype=/.test(more) ? '' : `type="${a ? 'button' : 'submit'}" `}${attrs}>${inside}</button>`;
}

const MARK = { ok: 'Done', warn: 'Warning', late: 'Warning' };
export const chip = (text, kind = '', iconName) => `<span class="chip ${esc(kind)}">${icon(iconName ?? MARK[kind] ?? 'Info')}${esc(text)}</span>`;
export const msg = (kind, title, text, extraHtml = '') =>
  `<div class="msg ${esc(kind)}">${icon(MARK[kind] ?? 'Info')}<div class="g"><b>${esc(title)}</b>${esc(text)}</div>${extraHtml}</div>`;

// fn runs when a person leaves a box inside el. Null takes it away. A browser has no el.onfocusout, so this is the way to say it
export function onLeave(el, fn) {
  if (el.leave === undefined) el.addEventListener?.('focusout', e => el.leave?.(e));
  el.leave = fn;
}

// ---------- logos ----------
const svg = (inside, size) => `<svg class="lg" viewBox="0 0 48 48" width="${Number(size)}" height="${Number(size)}" aria-hidden="true">${inside}</svg>`;
const known = (tool) => Object.hasOwn(ART, tool);
// A tool's four colours: its logo, its words, a filled ground, and the words on that
export const own = (tool) => (known(tool) || tool === 'socket' ? `--c:var(--${tool});--cw:var(--${tool}-w);--b:var(--${tool}-b);--bi:var(--${tool}-i)` : '--c:var(--soft);--cw:var(--soft);--b:var(--line);--bi:var(--ink)');
export const socket = (size = 30, mood = 'hello') => svg(PLATE + (FACE[mood] ?? FACE.hello), size);
// What the base itself did has Socket's face
export const mod = (tool, size = 28, asleep) => `<span class="mod" style="${own(tool)}">${known(tool) ? svg(ART[tool](asleep), size) : socket(size)}</span>`;

// ---------- the band ----------
// At the top of every page, in the colour of its tool. at: the page of the tool. low: only the name. face false: we don't know whether work waits
export function band({ tool, name, at, title, line, button = '', face = true, asleep, low }) {
  if (low) return `<header class="band low" style="${own(tool)}"><h1 tabindex="-1">${esc(name)}</h1>${line ? `<p>${esc(line)}</p>` : ''}${button}</header>`;
  const art = known(tool) ? svg(ART[tool](asleep), 158) : socket(158, asleep ? 'done' : 'hello');
  return `<header class="band" style="${own(tool)}"><p class="at">${esc(name)}${at ? `<span>/ ${esc(at)}</span>` : ''}</p><h1 tabindex="-1"><span class="sr">${esc(name)}: </span>${esc(title)}</h1>${line ? `<p>${esc(line)}</p>` : ''}${button}${face ? `<span class="face" aria-hidden="true">${art}</span>` : ''}</header>`;
}

// ---------- lists, empty, wrong ----------
// mark: one short word that says what it is, on a tool's own page. On Today and Customers the logo of the tool stands there
export function row({ href, a, v, tool, mark, title, line, time, late, current }) {
  const cls = `class="row${late ? ' late' : ''}"${current ? ' aria-current="true"' : ''}${data(a, v)}`;
  const inside = `${tool ? mod(tool) : String(mark ?? '') ? `<span class="mk">${esc(String(mark).slice(0, 6))}</span>` : ''}<span class="g"><b class="cut">${esc(title)}</b>${line ? `<span class="s cut">${esc(line)}</span>` : ''}</span>${time ? `<time class="n">${esc(time)}</time>` : ''}${current === undefined ? '' : icon('Next')}`;
  return href ? `<a ${cls}${link(href)}>${inside}</a>` : `<button type="button" ${cls}>${inside}</button>`;
}
export const nth = (n) => ['1st', '2nd', '3rd'][n - 1] ?? `${n}th`;
export const empty = (mood, title, text, buttonsHtml = '') => `<div class="st">${socket(72, mood)}<b>${esc(title)}</b><span class="s">${esc(text)}</span>${buttonsHtml}</div>`;
export const wrong = (text) => msg('late', 'That did not work', text, btn('Try again', { a: 'again' }));

// ---------- boxes to type in ----------
export function field({ id, label, value, type = 'text', help, options, more = '' }) {
  const i = esc(id), about = `aria-describedby="${help ? `${i}-h ` : ''}${i}-e"`, attrs = `class="in" id="${i}" name="${i}" ${about}${more ? ` ${more}` : ''}`;
  const box = options ? `<select ${attrs}>${options.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(value ?? '') ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`
    : type === 'textarea' ? `<textarea ${attrs}>\n${esc(value)}</textarea>`
      : `<input type="${esc(type)}" ${attrs} value="${esc(value)}">`;
  return `<div class="f"><label for="${i}">${esc(label)}</label>${box}${help ? `<p class="hint" id="${i}-h">${esc(help)}</p>` : ''}<p class="err" id="${i}-e" role="alert" hidden></p></div>`;
}
export function fieldError(root, id, text) {
  const box = root.querySelector(`[id="${id}"]`), err = root.querySelector(`[id="${id}-e"]`);
  if (err) { err.hidden = !text; err.innerHTML = text ? icon('Warning') + esc(text) : ''; }
  if (!box) return;
  if (text) { box.setAttribute('aria-invalid', 'true'); box.focus(); } else box.removeAttribute('aria-invalid');
}

// ---------- waiting, dialog, small message ----------
export function waiting(el) {
  const lines = '<div class="sk"><i></i><i style="width:55%"></i></div>'.repeat(4);
  const t = setTimeout(() => { el.innerHTML = `<div class="wait" role="status"><span class="sr">Loading</span>${lines}</div>`; }, 400);
  return () => { clearTimeout(t); el.querySelector('.wait')?.remove(); };
}

// Where the cursor goes when what it was on is gone: the open details, else the page
export const heading = () => document.querySelector('#app .pane h2') ?? document.querySelector('#app h1');

export function ask({ title, body = '', yes, kind = 'go', no = 'Go back', onYes }) {
  const d = document.getElementById('ask'), back = document.activeElement;
  d.innerHTML = `<form novalidate><h3 id="askh">${esc(title)}</h3>${body}<p class="err" data-wrong role="alert" hidden></p><div class="fl">${btn(yes, { kind })}${btn(no, { more: `type="button" data-no${kind === 'bad' ? ' autofocus' : ''}` })}</div></form>`;
  const form = d.querySelector('form'), go = form.querySelector('[type=submit]'), err = form.querySelector('[data-wrong]');
  let busy = false;
  form.querySelector('[data-no]').onclick = () => d.close();
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return; // a double click sends once
    busy = true; go.disabled = true; err.hidden = true;
    let said;
    try { said = await onYes?.(form); } catch { said = 'That did not work. Try again.'; }
    busy = false; go.disabled = false;
    if (form !== d.firstElementChild) return; // onYes opened another dialog
    if (said === true) return; // said beside its box already
    if (said) { err.innerHTML = icon('Warning') + esc(said); err.hidden = false; } else d.close();
  };
  // The page may have been drawn again meanwhile: then the same button in it, or its title
  const same = back?.dataset?.a && `[data-a="${CSS.escape(back.dataset.a)}"]${back.dataset.v === undefined ? '' : `[data-v="${CSS.escape(back.dataset.v)}"]`}`;
  d.onclose = () => { if (!d.open) (back?.isConnected ? back : (same && document.querySelector(`#app ${same}`)) || heading())?.focus(); };
  if (!d.open) d.showModal();
  (form.querySelector('[autofocus]') ?? form.querySelector('input,select,textarea') ?? go).focus();
}

let timer;
export function toast(text, { undo, open, openText = 'Open' } = {}) {
  const live = document.getElementById('live');
  clearTimeout(timer);
  live.innerHTML = text ? `<span class="toast">${esc(text)}<span>${open ? `<button type="button" data-t="open">${esc(openText)}</button>` : ''}${undo ? '<button type="button" data-t="undo">Undo</button>' : ''}</span>${undo ? '<i></i>' : ''}</span>` : '';
  if (!text) return;
  for (const [name, run] of [['open', open], ['undo', undo]]) {
    const b = live.querySelector(`[data-t="${name}"]`);
    if (b) b.onclick = async () => { toast(''); await run(); if (document.activeElement === document.body) heading()?.focus({ preventScroll: true }); };
  }
  timer = setTimeout(() => toast(''), 10000);
}

// Says one thing more. A message with a button stays, because Undo has only 10 seconds
export function also(text) {
  const t = document.querySelector('#live .toast');
  if (!t?.querySelector('[data-t]')) toast(text); else if (!t.firstChild.data.includes(text)) t.firstChild.data += `. ${text}`;
}

// Did this person ask, in this browser, to see due calls in Windows too?
export const inWindows = () => { try { return localStorage.getItem('dueWindows') === '1' && Notification.permission === 'granted'; } catch { return false; } };

// ---------- words ----------
export const STEP = { call: 'Call', email: 'Write email', sample: 'Make sample', quote: 'Write quote', quote_answer: 'Ask about the quote', invoice: 'Ask about the invoice', report: 'Make report', idea: 'Idea' };
export const WHAT = { email_sent: 'Email sent', reply: 'They replied', call: 'Call', interested: 'Interested', sample_sent: 'Sample sent', quote_sent: 'Quote sent', quote_yes: 'Said yes to the quote', quote_no: 'Said no to the quote', paid: 'Paid', client: 'Became a client', lost: 'Lost', report_sent: 'Report sent', post: 'Post', online_reply: 'Reply online', talk: 'Talk', signup: 'Signed up', content: 'Put online', site_fix: 'Fixed on the website', note: 'Note', never: 'Never contact' };
// Bad news and notes have a plain icon, never a face
const PLAIN = { never: 'Blocked', lost: 'Close', quote_no: 'Close', note: 'Note' };
// What was done today: whose face, and the words for one and for several
export const DONE = {
  email_sent: ['mailer', 'email sent', 'emails sent'], reply: ['mailer', 'reply came in', 'replies came in'], call: ['caller', 'call', 'calls'], interested: ['caller', 'interested', 'interested'],
  sample_sent: ['maker', 'sample sent', 'samples sent'], quote_sent: ['quoter', 'quote sent', 'quotes sent'], quote_yes: ['quoter', 'yes to a quote', 'said yes to a quote'], quote_no: ['', 'no to a quote', 'said no to a quote'],
  paid: ['quoter', 'payment', 'payments'], client: ['reporter', 'new client', 'new clients'], lost: ['', 'lost', 'lost'], report_sent: ['reporter', 'report sent', 'reports sent'],
  post: ['poster', 'post', 'posts'], online_reply: ['listener', 'reply online', 'replies online'], talk: ['listener', 'talk', 'talks'], signup: ['listener', 'signed up', 'signed up'], content: ['creater', 'piece put online', 'pieces put online'], site_fix: ['creater', 'fix seen live', 'fixes seen live'], note: ['', 'note', 'notes'], never: ['', 'never to contact again', 'never to contact again'],
};
export const doneLine = (what, n) => {
  const [tool, one, more] = Object.hasOwn(DONE, what) ? DONE[what] : ['', 'other thing', 'other things'];
  return `<li>${tool ? mod(tool, 24) : `<span class="mod">${icon(PLAIN[what] ?? 'Done')}</span>`}<span class="n">${n.toLocaleString('en-IN')} ${n === 1 ? one : more}</span></li>`;
};
const LANG = { marathi: 'mr', hindi: 'hi', english: 'en' };

export function historyLine(h, toolName) {
  const lang = LANG[String(h.language ?? '').toLowerCase()] ?? (/^[a-z]{2}(-[a-z]+)?$/i.test(h.language ?? '') ? h.language : /[\u0900-\u097f]/.test(h.said ?? '') ? 'mr' : '');
  const face = Object.hasOwn(PLAIN, h.what) ? `<span class="mod">${icon(PLAIN[h.what])}</span>` : mod(h.tool, 36);
  const who = [toolName, h.by && `by ${h.by}`].filter(Boolean).join(', ');
  return `<div class="ev" style="--x:var(--${known(h.tool) ? h.tool : 'line'})">${face}<div><div class="h"><b>${esc(WHAT[h.what] ?? h.what)}</b><time class="n">${day(h.at)}</time></div>${who ? `<p class="s">${esc(who)}</p>` : ''}${h.amountPaise != null ? `<p class="n">${money(h.amountPaise)}</p>` : ''}${h.text && h.text !== WHAT[h.what] ? `<p class="words">${esc(h.text)}</p>` : ''}${h.said ? `<div class="say"><p${lang ? ` lang="${esc(lang)}"` : ''}>${esc(h.said)}</p></div>` : ''}${h.test ? chip('Test') : ''}</div></div>`;
}
const STATUS = { new: ['New', '', 'Person'], contacted: ['Contacted', '', 'Email'], replied: ['Replied', 'warn', 'Email'], interested: ['Interested', 'ok', 'Done'], client: ['Client', 'ok', 'Done'], lost: ['Lost', '', 'Close'] };
export function statusChip(status, never) {
  if (never) return chip('Never contact', 'late', 'Blocked');
  const s = String(status || 'new').toLowerCase();
  return chip(...(Object.hasOwn(STATUS, s) ? STATUS[s] : [status, '', 'Info']));
}

// ---------- time and money, in India's way ----------
const IST = 19_800_000, DAY = 86_400_000; // India has no summer time
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const india = (ts) => new Date(ts + IST);
export function day(ts, now = Date.now()) {
  const d = india(ts);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${d.getUTCFullYear() === india(now).getUTCFullYear() ? '' : ` ${d.getUTCFullYear()}`}`;
}
export function time(ts) {
  const d = india(ts), h = d.getUTCHours();
  return `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
// when: 'at', 'after', 'by' or 'day'
export function when(dueAt, when, now = Date.now()) {
  const x = Math.floor((dueAt + IST) / DAY) - Math.floor((now + IST) / DAY);
  const on = x === 0 ? '' : x === -1 ? 'Yesterday' : x === 1 ? 'Tomorrow' : day(dueAt, now);
  if (when === 'day') return on || 'Today';
  const at = `${when === 'after' ? 'after ' : when === 'by' ? 'by ' : ''}${time(dueAt)}`;
  return on ? `${on}, ${at}` : at[0].toUpperCase() + at.slice(1);
}
export function toTime(date, time) {
  const t = Date.parse(`${date}T${time || '00:00'}:00+05:30`);
  return Number.isFinite(t) && india(t).toISOString().slice(0, 10) === date ? t : NaN;
}
// "20,000" or "₹1,499.50" as paise. Null when it is no amount
export function paiseOf(text) { const m = String(text ?? '').trim().replace(/^₹\s*/, '').replace(/,/g, '').match(/^(\d{1,9})(?:\.(\d{1,2}))?$/); return m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : null; }
export const money = (paise) => `${paise < 0 ? '-' : ''}₹${(Math.abs(paise) / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
