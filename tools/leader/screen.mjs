// Leader's screens: one find, all finds, searches, the search form and the backlink lists.
// What a person typed or opened lives in S, not in the page, so drawing again never loses it.
import { BOOKING, GRADES, PRIO, QUICK, SOCIAL, SORTS, STATUS, WEBGROUP, WEBKIND, GAPS, PARTS, backlinkRows, busyState, coverLines, downloadUrl, estimate, findCode, findJob, findsQuery, foundLine, gapWord, lines, num, place, labelWord, quickFilter, quickOf, quickOfBrands, rating, rowLine, searchBody, searchLine, searchProblems, stateWord, workLine, CHOSE, LINK_STATE, UNREAD } from './rules.mjs';

const API = '/api/leader/';
export const WAIT = { every: 3000 };
export const S = { f: {}, shown: 50, more: false, search: null, typed: {}, form: {}, repeat: {}, contacts: {}, sites: {}, sort: 'score', dir: 'desc' };
const at = key => `${API}finds/${encodeURIComponent(key)}`;
const web = u => /^https?:\/\//i.test(u ?? '');
const out = (P, url, words) => (web(url) ? `<a class="lnk" href="${P.esc(url)}" target="_blank" rel="noopener noreferrer">${P.esc(words || String(url).replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''))}</a>` : P.esc(url));
const lang = t => (/[\u0900-\u097f]/.test(t ?? '') ? ' lang="mr"' : '');
const options = map => Object.entries(map);
const any = (words, map) => [['', words], ...options(map)];
const when = (P, t) => (t ? `${P.day(t)}, ${P.time(t)}` : '');
const searchOptions = searches => [['', 'Any'], ...searches.map(x => [x.id, [x.name, x.city].filter(Boolean).join(', ')])];

function retry(el, P, error, again) {
  el.innerHTML = P.wrong(error);
  el.onclick = e => { if (e.target.closest('[data-a="again"]')) { e.stopPropagation(); again(); } };
}
// New HTML in a box, with the keyboard kept on the button it was on
function swap(box, html) {
  if (!box || box.was === html) return;
  const on = box.contains?.(document.activeElement) ? document.activeElement : null, key = on?.dataset?.a && `[data-a="${on.dataset.a}"]${on.dataset.v === undefined ? '' : `[data-v="${CSS.escape(on.dataset.v)}"]`}`;
  box.innerHTML = box.was = html;
  if (key) box.querySelector(key)?.focus({ preventScroll: true });
}
// Ask again every few seconds, while the page is open and something is running
function poll(el, load) {
  let timer, seq = 0;
  const run = async () => {
    clearTimeout(timer);
    const mine = ++seq, on = await load();
    if (on && mine === seq && el.isConnected) timer = setTimeout(() => el.isConnected && run(), WAIT.every);
  };
  return run;
}

// ---------- one find ----------
// The label as buttons, and each score with its parts
function scoresHtml(P, f, brands) {
  const { esc, btn } = P, ids = brands.map(b => Number(b.id)).filter(id => f.scores.some(s => s.brandId === id)).sort((x, y) => x - y), mine = JSON.stringify([...f.label].sort((x, y) => x - y));
  const pick = (words, v) => btn(words, { a: 'label', v: JSON.stringify(v), more: `aria-pressed="${JSON.stringify(v) === mine}"` });
  const points = p => (p.of ? `${p.got} of ${p.of}` : 'Not checked');
  return `<h3 style="margin-top:22px">For which brand</h3><div class="fl" role="group" aria-label="For which brand">${ids.map(id => pick(brands.find(b => Number(b.id) === id).name, [id])).join('')}${ids.length > 1 ? pick('Both', ids) : ''}${pick('No label', [])}</div>`
    + (f.labelBy === 'person' ? `<p class="s" style="margin-top:8px">A person chose this. New scores don't change it.</p><div class="fl">${btn('Let the scores decide', { a: 'label', v: 'null', kind: 'quiet' })}</div>` : '')
    + f.scores.map((s, i) => `<details${i ? '' : ' open'} style="margin-top:14px"><summary>${esc(s.score == null ? `${s.name}: not enough known, ${s.checked} of 100 points` : `${s.name} ${s.score}, from ${s.checked} of 100 points`)}</summary><dl>${(s.parts ?? []).map(p => `<div><dt>${esc(PARTS[p.id] ?? p.id)}</dt><dd>${points(p)}<br><span class="s">${esc(p.why)}</span></dd></div>`).join('')}</dl></details>`).join('');
}
export function findHtml(P, f, st = {}, brands = []) {
  const { esc, btn, field } = P;
  const dd = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  const copy = (v, what) => (v && !f.never ? ` ${btn('Copy', { a: 'copy', v, kind: 'quiet', more: `aria-label="Copy the ${what}"` })}` : '');
  const site = f.website ? `${out(P, f.website)}${f.webKind === 'free_site' ? `<br><span class="s">A free or social page${f.webName ? `: ${esc(f.webName)}` : ''}</span>` : f.webKind === 'own' ? '<br><span class="s">Their own website</span>' : ''}` : 'None found';
  const social = options(SOCIAL).flatMap(([name, words]) => (f.socials ?? []).filter(s => s.name === name && web(s.url)).map(s => out(P, s.url, words))).join(', ') || (f.hasSocial === 'NO' ? 'None found' : 'Not checked');
  const score = f.grade ? [PRIO[f.priority], `grade ${esc(f.grade)}`, `scored ${Number(f.score) || 0} out of 100`].filter(Boolean).join(', ') : 'Not scored yet.';
  const facts = [['Kind', esc(f.kind || 'Not found')], ['Area', `<span${lang(f.area)}>${esc(f.area || 'Not found')}</span>`], ['Rating', esc(rating(f) || 'No rating found')],
    ['Phone', f.phone ? esc(f.phone) + copy(f.phone, 'phone number') : 'Not found'], ['Email', f.email ? esc(f.email) + copy(f.email, 'email address') : 'Not found'],
    ['Website', site], ['Social media', social], ['Online booking', BOOKING[f.hasBooking] ?? 'Not checked'], ...(f.booking ? [['Booking page', out(P, f.booking)]] : []),
    ['Google Maps', f.mapsUrl ? out(P, f.mapsUrl, 'Open the map') : 'Not found'], ['Address', f.address ? `<span${lang(f.address)}>${esc(f.address)}</span>` : 'Not found'],
    ...(f.search ? [['From search', esc(f.search.name)]] : [])];
  let h = '<div class="ld-find">';
  h += `<h2 tabindex="-1"${lang(f.name)}>${esc(f.name)}</h2><p class="s">Found by Leader${f.foundAt ? ` on ${P.day(f.foundAt)}` : ''}${f.customerId ? '. Kept as a customer' : ''}${f.notFit ? '. Not a fit' : ''}</p>`;
  if (f.never) h += P.msg('late', 'Never contact', 'Nobody may call or write to this business.');
  h += `<p>${f.scores ? esc([labelWord(f), ...f.scores.filter(s => s.score != null).map(s => `${s.name} ${s.score}`)].filter((w, i, all) => all.length > 1 || w).join('. ')) : score}</p>`;

  const acts = [];
  if (f.notFit) acts.push(btn('Put back', { a: 'putback', kind: 'go' }));
  else if (!f.never && !f.customerId) acts.push(btn('Keep', { a: 'keep', kind: 'go' }));
  if (f.customerId) acts.push(btn('Open customer', { href: '/customers/' + encodeURIComponent(f.customerId) }));
  if (!f.notFit && !f.customerId) acts.push(btn('Not a fit', { a: 'no' }));
  if (!f.never && f.phone) acts.push(btn('Call ' + f.phone, { href: 'tel:' + String(f.phone).replace(/[^+\d]/g, '') }));
  if (!f.never && web(f.whatsapp)) acts.push(btn('WhatsApp', { href: f.whatsapp }));
  h += `<div class="acts">${acts.join('')}</div>`;

  h += `<dl style="margin-top:18px">${facts.map(([k, v]) => dd(k, v)).join('')}</dl>`;
  if (!f.email && !f.never && !f.customerId && !f.notFit) h += `<form novalidate data-f="email" style="margin-top:14px">${field({ id: 'ld-email', label: 'Add an email address you found', type: 'email', value: st.email ?? '', help: 'Then this business can get a first email.', more: 'maxlength="200" autocomplete="off"' })}<div class="fl">${btn('Add email address')}</div></form>`;
  if (f.scores) h += scoresHtml(P, f, brands);
  else if (f.why?.length) h += `<h3 style="margin-top:22px">Why it scored this way</h3><ul class="know">${f.why.map(w => `<li>${esc(w)}</li>`).join('')}</ul>`;
  const gaps = f.gaps ?? [];
  h += `<h3 style="margin-top:22px">What is missing</h3>${gaps.length ? `<div class="fl" style="gap:6px">${gaps.map(g => P.chip(gapWord(g))).join('')}</div>` : `<p class="s">${f.grade ? 'Nothing was found missing.' : 'Not checked'}</p>`}`;
  if (f.say && !f.never) h += `<h3 style="margin-top:22px">What to say</h3><div class="say"><p${lang(f.say)}>${esc(f.say)}</p></div><div class="fl" style="margin-top:10px">${btn('Copy the text', { a: 'copy', v: f.say })}</div>`;
  const v = { status: f.status || 'new', notes: f.notes ?? '', ...st };
  h += `<form novalidate data-f="save" style="margin-top:22px">${f.statusAtCustomer ? '<p class="s">Open the customer to change the status.</p>' : field({ id: 'ld-status', label: 'Status', value: v.status, options: options(STATUS) })}${field({ id: 'ld-notes', label: 'Note', type: 'textarea', value: v.notes, help: 'Such as who you spoke to.', more: `maxlength="4000"${lang(v.notes)}` })}<div class="fl">${btn('Save')}</div></form>`;
  return h + '</div>';
}

function askWhich(ctx, key, matches) {
  const P = ctx.parts;
  P.ask({
    title: 'Which customer is it?', yes: 'Keep',
    body: P.field({ id: 'ld-which', label: 'Customer', options: [...matches.map(m => [String(m.id), [m.name, m.area].filter(Boolean).join(', ')]), ['new', 'None of these: a new customer']] }),
    onYes: async form => {
      const v = form.querySelector('#ld-which').value;
      const r = await ctx.act(at(key) + '/keep', v === 'new' ? { asNew: true } : { customerId: Number(v) });
      return r.error;
    },
  });
}

// Draws one find into el and answers its buttons. leaves(a): does this action take it from the list beside it?
async function openFind(el, url, ctx, leaves = () => false) {
  const P = ctx.parts, stop = P.waiting(el), f = await ctx.api(url);
  stop();
  if (!el.isConnected) return;
  if (f.error) return retry(el, P, f.error, () => openFind(el, url, ctx, leaves));
  const { key } = f;
  el.innerHTML = findHtml(P, f, S.typed[key], ctx.brands ?? []);
  el.oninput = el.onchange = e => {
    if (!['ld-status', 'ld-notes', 'ld-email'].includes(e.target.id)) return;
    S.typed[key] = { ...S.typed[key], [e.target.id.slice(3)]: e.target.value };
  };
  el.onclick = async e => {
    const t = e.target.closest('[data-a]');
    if (!t) return;
    const { a, v } = t.dataset;
    if (a === 'copy') {
      try { await navigator.clipboard.writeText(v); P.toast('Copied'); } catch { P.toast('It was not copied. Mark the words and copy them.'); }
    } else if (a === 'keep') {
      const r = await ctx.act(at(key) + '/keep', {});
      if (r.matches) askWhich(ctx, key, r.matches);
    } else if (a === 'label') {
      await ctx.act(at(key) + '/label', { brands: JSON.parse(v) });
    } else if (a === 'no' || a === 'putback') {
      const back = leaves(a) && ctx.instead('/leader/all');
      const r = await ctx.act(`${at(key)}/${a === 'no' ? 'no' : 'back'}`, {});
      if (r.error && back) back();
    }
  };
  el.onsubmit = async e => {
    e.preventDefault();
    if (e.target.dataset.f === 'email') {
      const r = await ctx.act(at(key) + '/email', { email: el.querySelector('#ld-email').value });
      if (r.error) P.fieldError(el, 'ld-email', r.error); else if (S.typed[key]) delete S.typed[key].email;
      return;
    }
    const typed = S.typed[key], body = { status: el.querySelector('#ld-status')?.value ?? (f.status || 'new'), notes: el.querySelector('#ld-notes').value };
    delete S.typed[key];
    // a status nobody touched is not sent, or it would undo what someone else set meanwhile
    const r = await ctx.act(at(key) + '/save', body.status === (f.status || 'new') ? { notes: body.notes } : body);
    if (r.error) S.typed[key] = typed ?? body;
  };
}

export async function work(el, job, ctx) {
  await openFind(el, at(job.key), ctx);
}

export async function list(ctx) {
  const r = await ctx.api(API + 'new');
  return r.error ? { jobs: [], error: r.error } : { jobs: r.rows.map(findJob), total: r.total };
}

// ---------- all finds ----------
export function countsHtml(P, c, brands = []) {
  const { esc } = P, pairs = list => `<dl>${list.map(([k, n]) => `<div><dt>${esc(k)}</dt><dd>${num(n)}</dd></div>`).join('')}</dl>`;
  if (c.scores) return `<p class="s">${num(c.total)} finds. ${[...brands.filter(b => c.labels[b.id] != null).map(b => `${num(c.labels[b.id])} only for ${esc(b.name)}`), `${num(c.labels.both)} for both`, `${num(c.labels.none)} with no label`].join(', ')}. ${num(c.toCheck)} new to check, ${num(c.withEmail)} with email, ${num(c.noWebsite)} with no website, ${num(c.notFit)} not a fit.</p>`
    + `<details><summary>More counts</summary><h4>Most common kinds of business</h4>${c.kinds?.length ? pairs(c.kinds.map(k => [k.name || 'Not known', k.n])) : '<p class="s">None yet.</p>'}</details>`;
  return `<p class="s">${num(c.total)} finds. ${num(c.first)} to contact first, ${num(c.toCheck)} new to check, ${num(c.withEmail)} with email, ${num(c.noWebsite)} with no website, ${num(c.notFit)} not a fit.</p>`
    + `<details><summary>More counts</summary><h4>Who to contact</h4>${pairs(Object.entries(PRIO).map(([k, w]) => [w, c.priorities?.[k]]))}<h4>Grades</h4>${pairs(GRADES.map(g => ['Grade ' + g, c.grades?.[g]]))}<h4>Most common kinds of business</h4>${c.kinds?.length ? pairs(c.kinds.map(k => [k.name || 'Not known', k.n])) : '<p class="s">None yet.</p>'}</details>`;
}
export const rowsHtml = (P, rows, filtered) => (rows.length ? rows.map(r => P.row({ href: `/leader/all/${findCode(r.key)}`, mark: r.score ?? '', title: r.name, line: rowLine(r), time: r.rating ? `${r.rating} ★` : '', current: false })).join('')
  : P.empty('hello', filtered ? 'No finds match' : 'No finds yet', filtered ? 'Try All, or fewer filters.' : 'Search for businesses to start.', filtered ? '' : P.btn('Find businesses', { href: '/leader/find' })));

export function filtersHtml(P, f, searches, brands) {
  const s = (key, label, opts) => P.field({ id: 'ld-f-' + key, label, value: f[key] ?? '', options: opts });
  return P.field({ id: 'ld-f-q', label: 'Search', type: 'search', value: f.q ?? '', more: 'placeholder="Name, area, phone or email"' })
    + `<details${S.more ? ' open' : ''} data-d="more"><summary>More filters</summary><div class="fr">${s('sort', 'Sort by', options(SORTS))}${s('status', 'State', [...any('Any', STATUS), ['notfit', 'Not a fit']])}${brands ? s('brand', 'For which brand', [['', 'Any'], ...brands.map(b => [b.id, b.name]), ['both', 'Both'], ['none', 'No label']]) + P.field({ id: 'ld-f-min', label: 'Lowest score', type: 'number', value: f.min ?? '', more: 'min="1" max="100"' }) : s('priority', 'Priority', any('Any', PRIO)) + s('grade', 'Grade', [['', 'Any'], ...GRADES.map(g => [g, g])])}${s('gap', "What's missing", any('Anything', GAPS))}${s('webkind', 'Website type', any('Any', WEBKIND))}${s('webgroup', 'Free page type', any('Any', WEBGROUP))}${s('search', 'From search', searchOptions(searches))}<label class="ck"><input type="checkbox" id="ld-f-email"${f.email === '1' ? ' checked' : ''}><span>Has email</span></label></div></details>`;
}

async function allPage(el, ctx, code) {
  if (code) return openFind(el, `${API}find/${encodeURIComponent(code)}`, ctx, a => (a === 'no' ? S.f.status !== 'notfit' : S.f.status === 'notfit'));
  const P = ctx.parts, { esc, btn } = P;
  const sorts = () => (S.on ? quickOfBrands(ctx.brands) : QUICK), quick = () => Object.entries(sorts()).map(([k, [words]]) => btn(words, { a: 'quick', v: k, more: `aria-pressed="${quickOf(S.f, sorts()) === k}"` })).join('');
  el.innerHTML = `<div class="po ld"><div id="ld-counts"></div><div class="fl" role="group" aria-label="Quick filters" id="ld-quick">${quick()}</div><form novalidate id="ld-filters"></form>`
    + (ctx.owner ? '<div class="fl" id="ld-owner"></div><p class="s" role="status" id="ld-score"></p>' : '')
    + `<p class="s" role="status" id="ld-count"></p><div id="ld-rows"></div><div id="ld-more" class="fl"></div></div>`;
  const q = sel => el.querySelector(sel);
  let asked = 0, timer, rows = [], total = 0, searches = [];

  const owner = () => { const box = q('#ld-owner'); if (box) box.innerHTML = btn('Score all again', { a: 'score' }) + (S.f.status === 'notfit' ? '' : btn('Download CSV', { href: downloadUrl(S.f, 'csv') }) + btn('Download JSON', { href: downloadUrl(S.f, 'json') })); };
  const filters = () => { q('#ld-filters').innerHTML = filtersHtml(P, S.f, searches, S.on && ctx.brands); };
  const paint = () => {
    swap(q('#ld-rows'), rowsHtml(P, rows, Object.entries(S.f).some(([k, v]) => k !== 'sort' && v)));
    q('#ld-count').textContent = `${num(total)} ${total === 1 ? 'find' : 'finds'}${rows.length < total ? `, ${num(rows.length)} shown` : ''}`;
    swap(q('#ld-more'), rows.length < total ? btn('Show more', { a: 'moreRows' }) : '');
  };
  // from the top, or the next 50 after those shown
  const load = async more => {
    const n = ++asked, stop = more ? () => {} : P.waiting(q('#ld-rows'));
    let got = more ? rows : [], r;
    do {
      r = await ctx.api(`${API}finds${findsQuery(S.f, got.length)}`);
      if (n !== asked || !el.isConnected) return stop();
      if (r.error) { stop(); return P.toast(r.error); }
      if (!!r.scores !== !!S.on) { S.on = !!r.scores; for (const k of S.on ? ['grade', 'priority'] : ['brand', 'min']) S.f[k] = ''; if (!S.on && S.f.email === '0') S.f.email = ''; stop(); filters(); return changed(); } // the owner switched them on or back
      got = [...got, ...r.rows];
    } while (r.rows.length && got.length < Math.min(S.shown, r.total));
    stop();
    rows = got; total = r.total;
    q('#ld-rows').was = null;
    paint();
  };
  const changed = () => { S.shown = 50; q('#ld-quick').innerHTML = quick(); owner(); load(); };

  const scoring = poll(el, async () => {
    const w = await ctx.api(API + 'work');
    if (!el.isConnected || w.error) return false;
    if (q('#ld-score')) q('#ld-score').textContent = workLine('scoring', w.scoring);
    return !!w.scoring?.on;
  });

  el.addEventListener('toggle', e => { if (e.target.dataset?.d === 'more') S.more = e.target.open; }, true);
  el.onsubmit = e => e.preventDefault();
  el.oninput = e => {
    const id = e.target.id;
    if (!id?.startsWith('ld-f-')) return;
    const key = id.slice(5), value = key === 'email' ? (e.target.checked ? '1' : '') : e.target.value;
    if ((S.f[key] ?? '') === value) return;
    S.f[key] = value;
    clearTimeout(timer);
    timer = setTimeout(changed, key === 'q' ? 250 : 0);
  };
  el.onchange = el.oninput;
  el.onclick = async e => {
    const t = e.target.closest('[data-a]');
    if (!t) return;
    const { a, v } = t.dataset;
    if (a === 'quick') { S.f = quickFilter(S.f, v, sorts()); filters(); changed(); q(`[data-a="quick"][data-v="${v}"]`)?.focus(); }
    else if (a === 'moreRows') { const had = rows.length; S.shown = had + 50; await load(true); el.querySelectorAll('a.row')[had]?.focus(); }
    else if (a === 'score') P.ask({
      title: 'Score every find again?', body: '<p>This also checks their websites and can take a while.</p>', yes: 'Score all again',
      onYes: async () => { const r = await ctx.api(API + 'score', {}); if (r.error) return r.error; P.toast(r.said ?? 'Scoring started'); scoring(); },
    });
  };

  filters(); owner();
  ctx.api(API + 'counts').then(c => { if (el.isConnected && !c.error) q('#ld-counts').innerHTML = countsHtml(P, c, ctx.brands); });
  // only the choices change, so what someone is typing in the other boxes stays
  ctx.api(API + 'searches').then(r => {
    if (!el.isConnected || r.error) return;
    searches = r.rows;
    q('#ld-f-search').innerHTML = searchOptions(searches).map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(S.f.search ?? '') ? ' selected' : ''}>${esc(t)}</option>`).join('');
  });
  if (ctx.owner) scoring();
  await load();
}

// ---------- check website ----------
let waits = []; // the rows of the list, to open the next one after an answer
const siteHref = key => '/leader/website/' + findCode(key), unread = r => (Object.hasOwn(UNREAD, r) ? UNREAD[r] : 'Could not be read');
export const siteRowsHtml = (P, rows) => (rows.length ? rows.map(r => P.row({ href: siteHref(r.key), title: r.name, line: [r.old ? 'Waits more than a week' : '', unread(r.reason), place(r)].filter(Boolean).join('. '), late: r.old, current: false })).join('')
  : P.empty('done', 'Nothing to check', 'Websites that Leader can\'t read by itself come here.'));
// st: what is open and typed: { open: 'works' | 'address', lines, address }
export function siteHtml(P, r, st = {}) {
  const { esc, btn, field } = P, days = [r.first, r.last].filter(Boolean).map(t => P.day(t)).filter((d, i, all) => all.indexOf(d) === i);
  const pick = a => btn(CHOSE[a], { a, more: a === 'none' ? '' : `aria-expanded="${st.open === a}"` });
  const form = st.open === 'works' ? field({ id: 'ld-lines', label: 'A few lines from the website', type: 'textarea', value: st.lines ?? '', help: 'At least 80 characters. Claude writes from these. Phone numbers and email addresses are taken out.', more: `maxlength="5000" rows="6"${lang(st.lines)}` })
    : st.open === 'address' ? field({ id: 'ld-address', label: 'The right address', value: st.address ?? '', help: 'Such as sample.com. Leader opens it at once.', more: 'inputmode="url" autocomplete="off" spellcheck="false"' }) : '';
  return `<div class="ld-find"><h2 tabindex="-1"${lang(r.name)}>${esc(r.name)}</h2><p>${esc(place(r))}</p>`
    + P.msg('warn', unread(r.reason), days.length ? `Leader tried on ${days.join(' and ')}.` : '')
    + `<div class="acts">${web(r.website) ? btn('Open website', { href: r.website, kind: 'go' }) : ''}${web(r.mapsUrl) ? btn('Open on Google Maps', { href: r.mapsUrl }) : ''}</div>${r.address ? `<p class="s">${esc(r.address)}</p>` : ''}`
    + `<h3 style="margin-top:22px">What did you find?</h3><div class="fl">${pick('works')}${pick('address')}${pick('none')}${btn('Not a fit', { a: 'no' })}</div>`
    + (form ? `<form novalidate data-f="site" style="margin-top:14px">${form}<p class="err" id="ld-site-err" role="alert" hidden></p><div class="fl">${btn('Save')}</div></form>` : '')
    + (r.mail === false ? '<p class="s" style="margin-top:14px">Their email address is on the same domain, and it takes no email. With No working website they get no email.</p>' : '') + '</div>';
}
async function openSite(el, code, ctx) {
  const P = ctx.parts, stop = P.waiting(el), r = await ctx.api(`${API}site/${encodeURIComponent(code)}`);
  stop();
  if (!el.isConnected) return;
  if (r.error) return retry(el, P, r.error, () => openSite(el, code, ctx));
  const { key } = r, st = () => (S.sites[key] ??= {}), draw = () => { el.innerHTML = siteHtml(P, r, st()); };
  // The next one opens, unless the answer is refused
  const send = async (path, body) => {
    const i = waits.findIndex(x => x.key === key), next = waits[i + 1] ?? waits[i - 1], back = ctx.instead(next ? siteHref(next.key) : '/leader/website'), was = waits;
    waits = waits.filter(x => x.key !== key); // at once: the next answer may come before the new list does
    const a = await ctx.act(path, body);
    if (a.error) { back(); waits = was; } else delete S.sites[key];
    return a;
  };
  const answer = what => `${API}sites/${encodeURIComponent(key)}/${what}`;
  draw();
  el.oninput = e => { if (e.target.id === 'ld-lines') st().lines = e.target.value; if (e.target.id === 'ld-address') st().address = e.target.value; };
  el.onclick = async e => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'works' || a === 'address') {
      st().open = st().open === a ? '' : a;
      draw();
      (el.querySelector('#ld-lines, #ld-address') ?? el.querySelector(`[data-a="${a}"]`))?.focus();
    } else if (a === 'none') await send(answer('none'), {});
    else if (a === 'no') await send(at(key) + '/no', {});
  };
  el.onsubmit = async e => {
    e.preventDefault();
    const what = st().open, a = await send(answer(what), what === 'works' ? { lines: st().lines ?? '' } : { website: st().address ?? '' }), err = el.querySelector('#ld-site-err');
    if (a.error && err) { err.textContent = a.error; err.hidden = false; }
  };
}
async function sitesPage(el, ctx, code) {
  if (code) return openSite(el, code, ctx);
  const P = ctx.parts, stop = P.waiting(el), r = await ctx.api(API + 'sites');
  stop();
  if (!el.isConnected) return;
  if (r.error) return retry(el, P, r.error, () => sitesPage(el, ctx));
  waits = r.rows;
  el.innerHTML = `<div class="po ld"><p class="s" role="status">${r.total ? `${num(r.total)} ${r.total === 1 ? 'business waits' : 'businesses wait'}. Claude writes to them after someone has looked.` : ''}</p><div>${siteRowsHtml(P, r.rows)}</div></div>`;
}

// ---------- the search form ----------
// repeat: the same boxes make a search that comes back by itself
export function searchFormHtml(P, v, repeat, seconds) {
  const { field, btn, esc } = P, pre = repeat ? 'ld-r-' : 'ld-s-';
  const box = (k, label, more = {}) => field({ id: pre + k, label, value: v[k] ?? '', ...more });
  return `<form novalidate data-f="${repeat ? 'repeat' : 'find'}">${repeat ? box('name', 'Name') : ''}${box('city', 'City')}${box('areas', 'Areas, one on each line', { type: 'textarea', more: 'rows="6"' })}${box('kinds', 'Kinds of business, one on each line', { type: 'textarea', more: 'rows="4"' })}${box('most', 'Most results for each search', { type: 'number', more: 'min="1" max="500"' })}${box('hours', repeat ? 'Repeat every so many hours' : 'Repeat every so many hours, if you like', { type: 'number', more: 'min="1" max="720"', help: repeat ? undefined : 'Leave it empty to search once.' })}`
    + `<p class="s" role="status" id="${pre}est">${esc(estimate(lines(v.areas), lines(v.kinds), seconds))}</p><p class="err" id="${pre}err" role="alert" hidden></p><div class="fl">${btn(repeat ? 'Add repeat' : 'Find businesses', { kind: repeat ? '' : 'go' })}</div></form>`;
}
const formValues = d => ({ city: d.city ?? '', areas: (d.areas ?? []).join('\n'), kinds: (d.kinds ?? []).join('\n'), most: d.most ?? 30 });

// The boxes, the live words under them, and sending. done: what happens after it was accepted
function wireSearchForm(el, ctx, repeat, seconds, done) {
  const P = ctx.parts, pre = repeat ? 'ld-r-' : 'ld-s-', kept = repeat ? S.repeat : S.form;
  const values = form => Object.fromEntries([...form.querySelectorAll('input, textarea')].map(x => [x.id.slice(pre.length), x.value]));
  el.oninput = e => {
    if (!e.target.id?.startsWith(pre)) return;
    kept[e.target.id.slice(pre.length)] = e.target.value;
    const v = values(e.target.closest('form'));
    el.querySelector(`#${pre}est`).textContent = estimate(lines(v.areas), lines(v.kinds), seconds);
  };
  el.onsubmit = async e => {
    e.preventDefault();
    const form = e.target, v = values(form), bad = searchProblems(v, repeat), button = form.querySelector('[type=submit]'), err = form.querySelector(`#${pre}err`);
    for (const k of Object.keys(v)) P.fieldError(form, pre + k, '');
    for (const [k, text] of Object.entries(bad).reverse()) P.fieldError(form, pre + k, text); // the first one gets the keyboard
    err.hidden = true;
    if (Object.keys(bad).length || button.disabled) return;
    button.disabled = true;
    const body = searchBody(v), every = { ...body, hours: Number(v.hours) };
    const r = await ctx.api(API + (repeat ? 'repeats' : 'searches'), repeat ? { name: v.name.trim(), ...every } : body);
    button.disabled = false;
    if (r.error) { err.textContent = r.error; err.hidden = false; return; }
    let said = r.said ?? (repeat ? 'Repeat added' : 'Search added');
    if (!repeat && String(v.hours).trim()) {
      const again = await ctx.api(API + 'repeats', { name: body.kinds[0], ...every });
      if (again.error) said += `. The repeat was not added: ${again.error}`;
    }
    for (const k of Object.keys(kept)) delete kept[k];
    P.toast(said);
    done();
  };
}

async function findPage(el, ctx) {
  const P = ctx.parts, stop = P.waiting(el), d = await ctx.api(API + 'form');
  stop();
  if (!el.isConnected) return;
  if (d.error) return retry(el, P, d.error, () => findPage(el, ctx));
  el.innerHTML = `<div class="po ld">${searchFormHtml(P, { ...formValues(d), ...S.form }, false, d.seconds)}</div>`;
  wireSearchForm(el, ctx, false, d.seconds, () => ctx.go('/leader/searches'));
}

// ---------- searches and repeats ----------
// What Leader's agent does for the plan, or why nothing goes on. agent: its state as /api/base/agents gives it, asked only when it may not work
const PLAN = { plan: 'No plan', done: 'The plan had all its searches', left: 'All areas of the plan were searched', docker: 'Docker is closed', day: 'Enough for the plan today', busy: 'The plan waits for another search', working: 'Searching for the plan', soon: 'The next search of the plan starts soon', practice: 'This is the practice app' };
export function planHtml(P, x, agent, now, manager = true) {
  const rests = agent?.why === 'hours' && agent.until, title = x.why !== 'held' ? PLAN[x.why] ?? 'The plan' : agent?.state === 'off' ? "Leader's agent is off" : agent?.state === 'paused' ? "Leader's agent is paused" : rests ? `Leader's agent rests until ${P.when(agent.until, 'at', now).replace('Tomorrow', 'tomorrow')}` : "Leader's agent doesn't work now";
  const said = x.why === 'held' && x.next ? `Next: ${x.next.kinds.join(' and ')} in ${x.next.area}, ${x.next.city}.` : x.said.replace(/^Docker is closed\. /, ''), button = x.why === 'held' && !rests ? P.btn('Open Agents', { href: '/settings/agents' }) : manager && ['plan', 'done', 'left'].includes(x.why) ? P.btn('Open the plan', { href: '/manager/plan' }) : '';
  return `<h3>From the plan</h3>${P.msg(x.why === 'docker' ? 'warn' : '', title, said, button)}${x.of ? `<p class="s" style="margin-top:8px">${num(x.started)} of ${num(x.of)} searches of this plan started. What they find stands under New to check. You decide what to keep.</p>` : ''}<h3>All searches</h3>`;
}
export function searchesHtml(P, rows, open) {
  const { esc, btn } = P;
  if (!rows.length) return '<p class="s">No searches yet.</p>';
  return rows.map(s => {
    const name = [s.name, s.city].filter(Boolean).join(', '), about = w => `aria-label="${esc(w)} ${esc(name)}"`, go = !busyState(s.state) && s.done < s.total;
    const acts = [busyState(s.state) && s.state !== 'stopping' ? btn('Stop', { a: 'stop', v: s.id, more: about('Stop') }) : '', go ? btn(s.done ? 'Carry on' : 'Start', { a: 'start', v: s.id, more: about(s.done ? 'Carry on' : 'Start') }) : '',
      btn(open?.id === s.id ? 'Close' : 'Open', { a: 'search', v: s.id, more: `${about(open?.id === s.id ? 'Close' : 'Open')} aria-expanded="${open?.id === s.id}"` }), btn('Show its finds', { a: 'finds', v: s.id, more: about('Show the finds of') })].join('');
    return `<div class="paper" style="margin-bottom:10px;max-width:none"><p><b>${esc(name)}</b></p><p>${s.plan ? `${P.chip('From the plan', '', 'Date')} ` : ''}${P.chip(stateWord(s.state), s.state === 'done' ? 'ok' : s.state === 'failed' ? 'late' : s.state === 'docker' ? 'warn' : '')}</p><progress max="${Number(s.total) || 1}" value="${Number(s.done) || 0}" aria-label="${esc(name)}: searches done"></progress><p>${esc(searchLine(s))}</p><p class="s">${esc(foundLine(s))}${s.startedAt ? `. Started ${when(P, s.startedAt)}` : ''}</p><div class="fl" style="margin-top:8px">${acts}</div>${open?.id === s.id ? searchHtml(P, open) : ''}</div>`;
  }).join('');
}
export function searchHtml(P, s) {
  const { esc } = P;
  const cover = s.cover ? `<h4>How much of the city is covered</h4><dl>${coverLines(s.cover).map(([k, n]) => `<div><dt>${k}</dt><dd>${num(n)}</dd></div>`).join('')}</dl>` : '';
  const areas = s.areas?.length ? `<h4>By area</h4><div class="scroll"><table class="dt"><thead><tr><th>Area</th><th class="r">Found</th><th class="r">Searches done</th></tr></thead><tbody>${s.areas.map(a => `<tr><th scope="row">${esc(a.name)}</th><td class="r n">${num(a.found)}</td><td class="r n">${num(a.done)} of ${num(a.total)}</td></tr>`).join('')}</tbody></table></div>` : '';
  const failed = s.failed?.length ? `<h4>Failed steps</h4><ul class="know">${s.failed.map(f => `<li>${esc([f.kind, f.area].filter(Boolean).join(' in '))}: ${esc(f.error)}</li>`).join('')}</ul>` : '';
  return `<div style="margin-top:14px">${s.kinds?.length ? `<p class="s">${esc(s.kinds.join(', '))}. Most ${num(s.most)} for each search.</p>` : ''}${cover}${areas}${failed}</div>`;
}
export function repeatsHtml(P, rows) {
  const { esc, btn } = P;
  if (!rows.length) return '<p class="s">No repeats yet.</p>';
  return rows.map(r => `<div class="set"><div class="g"><b>${esc(r.name)}</b><span class="s">${esc([r.city, `${r.areas?.length ?? 0} ${r.areas?.length === 1 ? 'area' : 'areas'}, ${r.kinds?.length ?? 0} ${r.kinds?.length === 1 ? 'kind' : 'kinds'} of business`, `every ${r.hours} hours`].join(', '))}</span><span class="s">${r.on ? 'On' : 'Paused'}. Last run ${esc(when(P, r.lastAt) || 'not yet')}${r.on && r.nextAt ? `, next ${esc(when(P, r.nextAt))}` : ''}</span></div><div class="fl">${btn(r.on ? 'Pause' : 'Turn on', { a: 'on', v: r.id, more: `aria-label="${r.on ? 'Pause' : 'Turn on'} ${esc(r.name)}"` })}${btn('Delete', { a: 'delete', v: r.id, more: `aria-label="Delete ${esc(r.name)}"` })}</div></div>`).join('');
}

async function searchesPage(el, ctx) {
  const P = ctx.parts, { btn, field } = P, k = S.contacts;
  el.innerHTML = `<div class="po ld"><div id="ld-docker" role="status"></div>${ctx.owner ? '<div id="ld-plan" class="po" role="status"></div>' : ''}<div id="ld-list"></div>
<h3>Look for missing contact details</h3><p class="s">Visits the websites of finds with no email yet and checks again.</p>
<form novalidate data-f="contacts"><div class="fr">${field({ id: 'ld-c-grade', label: 'Grade', value: k.grade ?? '', options: [['', 'Any'], ...GRADES.map(g => [g, g])] })}${field({ id: 'ld-c-priority', label: 'Priority', value: k.priority ?? '', options: any('Any', PRIO) })}${field({ id: 'ld-c-limit', label: 'How many, up to 500', type: 'number', value: k.limit ?? 100, more: 'min="1" max="500"' })}</div><div class="fl">${btn('Find contact details')}</div></form><p role="status" id="ld-work"></p>
<h3>Repeats</h3><p class="s">A repeat runs while the app is running.</p><div id="ld-repeats"></div><details data-d="add"><summary>Add a repeat</summary><div id="ld-add"></div></details></div>`;
  const q = sel => el.querySelector(sel);
  let rows = [], open = null, repeats = [];

  const load = poll(el, async () => {
    const [s, w, one, plan] = await Promise.all([ctx.api(API + 'searches'), ctx.api(API + 'work'), S.search ? ctx.api(`${API}searches/${encodeURIComponent(S.search)}`) : null, ctx.owner ? ctx.api(API + 'plan') : null]);
    const agent = plan?.why === 'held' ? (await ctx.api('/api/base/agents')).agents?.find(a => a.tool === 'leader') : null;
    if (!el.isConnected) return false;
    if (s.error) { swap(q('#ld-list'), P.wrong(s.error)); return false; }
    rows = s.rows; open = one && !one.error ? one : null;
    if (plan && !plan.error) swap(q('#ld-plan'), planHtml(P, plan, agent, Date.now(), ctx.tools.some(t => t.id === 'manager' && t.on)));
    swap(q('#ld-docker'), s.docker === false && plan?.why !== 'docker' ? P.msg('warn', 'Docker is not running.', 'Open Docker Desktop, then the search starts by itself.') : '');
    swap(q('#ld-list'), searchesHtml(P, rows, open));
    q('#ld-work').textContent = workLine('contacts', w.contacts);
    return rows.some(x => busyState(x.state)) || !!w.contacts?.on;
  });
  const loadRepeats = async () => {
    const r = await ctx.api(API + 'repeats');
    if (!el.isConnected) return;
    repeats = r.rows ?? [];
    swap(q('#ld-repeats'), r.error ? P.wrong(r.error) : repeatsHtml(P, repeats));
  };

  const d = await ctx.api(API + 'form');
  if (!el.isConnected) return;
  const add = q('#ld-add'), values = { ...formValues(d.error ? {} : d), hours: 24, name: 'Daily refresh', ...S.repeat };
  if (d.scores) for (const id of ['grade', 'priority']) q('#ld-c-' + id).closest('.f').hidden = true;
  add.innerHTML = searchFormHtml(P, values, true, d.seconds);
  wireSearchForm(add, ctx, true, d.seconds, loadRepeats);
  q('[data-d="add"]').open = Object.keys(S.repeat).length > 0;

  el.addEventListener('input', e => { if (e.target.id?.startsWith('ld-c-')) k[e.target.id.slice(5)] = e.target.value; });
  el.addEventListener('submit', async e => {
    if (e.target.dataset.f !== 'contacts') return;
    e.preventDefault();
    const limit = Number(q('#ld-c-limit').value), ok = Number.isInteger(limit) && limit >= 1 && limit <= 500;
    P.fieldError(el, 'ld-c-limit', ok ? '' : 'Write a number from 1 to 500.');
    if (!ok) return;
    const r = await ctx.api(API + 'contacts', { ...(!q('#ld-c-grade').closest('.f').hidden && { grade: q('#ld-c-grade').value, priority: q('#ld-c-priority').value }), limit });
    if (r.error) return P.toast(r.error);
    P.toast(r.said ?? 'Looking for contact details');
    load();
  });
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-a]');
    if (!t) return;
    const { a, v } = t.dataset;
    if (a === 'again') { load(); loadRepeats(); }
    else if (a === 'start' || a === 'stop') ctx.act(`${API}searches/${encodeURIComponent(v)}/${a}`, {});
    else if (a === 'search') { S.search = String(S.search) === v ? null : Number(v); load(); }
    else if (a === 'finds') { S.f = { search: v }; S.more = true; S.shown = 50; ctx.go('/leader/all'); }
    else if (a === 'on') ctx.act(`${API}repeats/${encodeURIComponent(v)}/on`, { on: !repeats.find(x => String(x.id) === v)?.on });
    else if (a === 'delete') ctx.act(`${API}repeats/${encodeURIComponent(v)}/delete`, {});
  });
  await Promise.all([load(), loadRepeats()]);
}

// ---------- new scores: compare, and switch them on ----------
export function compareHtml(P, c) {
  const { esc, btn, field, msg } = P, name = id => c.brands.find(b => b.id === id)?.name, rows = [...c.brands.map(b => [b.id, `Only ${b.name}`]), ['both', 'Both'], ['none', 'No label'], ['unknown', 'Not enough known']];
  if (!c.at) return msg('warn', 'Leader has not scored the finds yet', 'It does that within an hour after a start. Then you see here what changes.');
  const line = r => [`${c.brands.map(b => `${b.name} ${r.scores[b.id] ?? 'not scored'}`).join(', ')}`, r.label.length > 1 ? 'Both' : name(r.label[0]) ?? 'No label', place(r)].filter(Boolean).join('. ');
  const list = (all, at, other) => all.map(r => P.row({ href: '/leader/all/' + findCode(r.key), mark: r[at], title: r.name || 'No name', line: `Place ${num(r[other])} ${other === 'was' ? 'with the old grades' : 'with the new scores'}. ${line(r)}`, current: false })).join('');
  return `${c.on ? msg('ok', 'The lists use the new scores', 'Nothing else changes when you go back.', btn('Go back to the old grades', { a: 'use', v: 'off' })) : msg('', 'The lists still use the old grades', 'Look at the changes below first. You can always go back.', btn('Use the new scores', { a: 'use', v: 'on', kind: 'go' }))}
<h3 style="margin-top:22px">How many each list gets</h3><p class="s">${num(c.total)} finds.</p><dl>${rows.map(([k, words]) => `<div><dt>${esc(words)}</dt><dd>${num(c.lists[k].all)}<br><span class="s">${num(c.lists[k].email)} with email</span></dd></div>`).join('')}</dl>
<h3 style="margin-top:22px">The lowest score for a label</h3><form novalidate data-f="limits"><div class="fr">${c.brands.map(b => field({ id: 'ld-from-' + b.id, label: b.name, type: 'number', value: b.from, more: 'min="1" max="100"' })).join('')}</div><div class="fl">${btn('Save')}</div></form>
<h3 style="margin-top:22px">On top with the new scores</h3><div>${list(c.next, 'place', 'was')}</div><h3 style="margin-top:22px">On top with the old grades</h3><div>${list(c.now, 'was', 'place')}</div>`;
}
async function scoresPage(el, ctx) {
  const P = ctx.parts, stop = P.waiting(el), c = await ctx.api(API + 'scores');
  stop();
  if (!el.isConnected) return;
  if (c.error) return retry(el, P, c.error, () => scoresPage(el, ctx));
  el.innerHTML = `<div class="po ld">${compareHtml(P, c)}</div>`;
  el.onclick = e => {
    const v = e.target.closest('[data-a="use"]')?.dataset.v;
    if (v) P.ask({ title: v === 'on' ? 'Use the new scores?' : 'Go back to the old grades?', body: `<p>${v === 'on' ? 'The lists of Leader get the new order, the labels and new filters, for everyone.' : 'The lists get their old order, grades and filters back. Labels that people chose are kept.'}</p>`, yes: v === 'on' ? 'Use the new scores' : 'Go back to the old grades', no: 'Not now', onYes: async () => (await ctx.act(API + 'scores/use', { on: v === 'on' })).error });
  };
  el.onsubmit = async e => {
    e.preventDefault();
    for (const b of c.brands) {
      const box = el.querySelector('#ld-from-' + b.id), from = Number(box.value), ok = Number.isInteger(from) && from >= 1 && from <= 100;
      P.fieldError(el, 'ld-from-' + b.id, ok ? '' : 'Write a number from 1 to 100.');
      if (!ok) return;
    }
    for (const b of c.brands) { const from = Number(el.querySelector('#ld-from-' + b.id).value); if (from !== b.from) { const r = await ctx.act(API + 'scores/limit', { brandId: b.id, from }); if (r.error) return; } }
  };
}

// ---------- bring a list: backlinks ----------
const COLS = [['score', 'Score'], ['state', 'Status'], ['domain', 'Website'], ['type', 'Type'], ['name', 'Name'], ['email', 'Email'], ['phone', 'Phone'], ['authority', 'Authority']];
export function backlinksHtml(P, rows, sort, dir) {
  const { esc, icon } = P;
  if (!rows.length) return '<p class="s">Nothing here yet. Choose a Semrush export above.</p>';
  const head = COLS.map(([k, w]) => `<th${sort === k ? ` aria-sort="${dir === 'asc' ? 'ascending' : 'descending'}"` : ''}><button type="button" data-a="sort" data-v="${k}">${w}${sort === k ? icon('Down') : ''}</button></th>`).join('');
  return `<div class="scroll"><table class="dt"><thead><tr>${head}<th>Why</th></tr></thead><tbody>${rows.map(r => `<tr><td class="n">${Number(r.score) || 0}</td><td>${esc(LINK_STATE[r.state] ?? 'Not checked')}</td><td>${web(r.url) ? out(P, r.url, r.domain) : esc(r.domain)}</td><td>${esc(r.type)}</td><td>${esc(r.name)}</td><td>${esc(r.email)}</td><td>${esc(r.phone)}</td><td class="n">${esc(r.authority || '')}</td><td style="min-width:260px">${esc(r.why)}</td></tr>`).join('')}</tbody></table></div>`;
}

// The reader of spreadsheets is ours, stored in the app, and loaded when a file is first chosen
const reader = () => window.XLSX ? Promise.resolve(window.XLSX) : new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = '/vendor/xlsx-0.20.3.min.js';
  s.onload = () => ok(window.XLSX);
  s.onerror = () => { s.remove(); no(new Error('not loaded')); };
  document.head.append(s);
});
async function readFile(f) {
  const XLSX = await reader(), data = await f.arrayBuffer();
  // a CSV as text, so names in Hindi arrive as they are written
  const book = /\.csv$/i.test(f.name) ? XLSX.read(new TextDecoder().decode(data), { type: 'string', raw: true }) : XLSX.read(data, { type: 'array' });
  return XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { header: 1, blankrows: false, defval: '' });
}

async function bringPage(el, ctx) {
  const P = ctx.parts, { btn } = P;
  el.innerHTML = `<div class="po ld"><button type="button" class="btn ld-drop" data-a="pick">Drop a Semrush export here, or click to choose one</button><p class="hint">Excel or CSV, with a “Source url” column.</p>
<input type="file" id="ld-file" accept=".xlsx,.xls,.csv" hidden><p role="status" id="ld-said"></p><p class="err" id="ld-file-err" role="alert" hidden></p><div class="fl" id="ld-acts"></div><p role="status" id="ld-look"></p><div id="ld-table"></div></div>`;
  const q = sel => el.querySelector(sel), say = t => { q('#ld-said').textContent = t; };
  let rows = [], total = 0, reading = false;

  const load = poll(el, async () => {
    const r = await ctx.api(`${API}backlinks?sort=${S.sort}&dir=${S.dir}`);
    if (!el.isConnected) return false;
    if (r.error) { swap(q('#ld-table'), P.wrong(r.error)); return false; }
    rows = r.rows; total = r.total;
    if (!reading) say(total ? `${num(total)} ${total === 1 ? 'website' : 'websites'}, ${num(r.waiting)} still to check${rows.length < total ? `. The first ${num(rows.length)} are shown` : ''}.` : 'Choose a file to begin.');
    q('#ld-look').textContent = workLine('backlinks', r.work);
    swap(q('#ld-acts'), (total ? btn('Find contact details', { a: 'look', kind: 'go', more: r.work?.on ? 'disabled' : '' }) + btn('Download CSV', { href: '/api/export.csv' }) + btn('Download JSON', { href: '/api/export.json' }) : '')
      + btn('Saved lists', { href: '/admin/lists' }) + (total ? btn('Clear all', { a: 'clear' }) : ''));
    swap(q('#ld-table'), backlinksHtml(P, rows, S.sort, S.dir));
    return !!r.work?.on;
  });

  const take = async file => {
    if (!file || reading) return;
    const wrong = t => { const e = q('#ld-file-err'); e.hidden = !t; e.textContent = t; };
    reading = true; wrong(''); say(`Reading ${file.name}`);
    try {
      const made = backlinkRows(await readFile(file));
      if (made.error) return wrong(made.error);
      for (let i = 0; i < made.rows.length; i += 5000) {
        say(`Adding ${num(Math.min(i + 5000, made.rows.length))} of ${num(made.rows.length)} rows`);
        const r = await ctx.api(API + 'backlinks/add', { rows: made.rows.slice(i, i + 5000) });
        if (r.error) return wrong(r.error);
      }
      P.toast('List added');
    } catch (e) {
      console.error(e);
      wrong("That file couldn't be read. Export it from Semrush again as Excel or CSV.");
    } finally {
      reading = false;
      say('');
      if (el.isConnected) load();
    }
  };

  const drop = q('.ld-drop');
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('hot'); };
  drop.ondragleave = () => drop.classList.remove('hot');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('hot'); take(e.dataTransfer.files[0]); };
  el.onchange = e => { if (e.target.id !== 'ld-file') return; take(e.target.files[0]); e.target.value = ''; };
  el.onclick = async e => {
    const t = e.target.closest('[data-a]');
    if (!t) return;
    const { a, v } = t.dataset;
    if (a === 'pick') q('#ld-file').click();
    else if (a === 'again') load();
    else if (a === 'sort') { S.dir = S.sort === v && S.dir === 'desc' ? 'asc' : 'desc'; S.sort = v; load(); }
    else if (a === 'look') { const r = await ctx.api(API + 'backlinks/look', {}); if (r.error) P.toast(r.error); load(); }
    else if (a === 'clear') P.ask({
      title: 'Clear all the lists?', body: '<p>Every website and contact detail in these lists is deleted. This can\'t be undone.</p>', yes: 'Clear all', kind: 'bad',
      onYes: async () => { const r = await ctx.api(API + 'backlinks/clear', {}); if (r.error) return r.error; P.toast(r.said ?? 'Cleared'); load(); },
    });
  };
  await load();
}

export default {
  band: ['find to check', 'finds to check'],
  start: { name: 'Find businesses', run: ctx => ctx.go('/leader/find') },
  views: [{ id: 'website', name: 'Check website', line: 'Websites Leader could not read', opens: true, show: sitesPage }, { id: 'all', name: 'All finds', line: 'Every business, with filters', opens: true, show: allPage }, { id: 'searches', name: 'Searches', line: 'Progress, repeats, contact details', show: searchesPage },
    { id: 'scores', name: 'New scores', line: 'Compare them, and switch them on', owner: true, show: scoresPage }, { id: 'bring', name: 'Bring a list', line: 'Backlink exports and saved lists', owner: true, show: bringPage }, { id: 'find', name: 'Find businesses', hidden: true, show: findPage }],
  list,
  work,
};
