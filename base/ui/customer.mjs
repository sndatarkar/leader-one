// One customer: what is next, how far they have come, everything so far and their details. Also the dialogs for them.
import { isLate } from './customers.mjs';
import { STEP, ask, btn, chip, day, esc, field, fieldError, historyLine, icon, mod, msg, own, row, statusChip, toTime, toast, waiting, when, wrong } from './parts.mjs';

const LANG = { en: 'English', hi: 'Hindi', mr: 'Marathi' };
const REASONS = ['Asked us to call', 'Website enquiry', 'Referral', 'Already knows us'];
const FIELDS = [['name', 'Business name'], ['kind', 'Kind of business'], ['area', 'Area'], ['address', 'Address'], ['city', 'City'], ['state', 'State'], ['website', 'Website'], ['language', 'Speaks'],
  ['phone', 'New phone number'], ['email', 'New email address'], ['person', 'Person to ask for'], ['gstin', 'GST number'], ['billingAddress', 'Billing address']];
const indiaToday = () => new Date(Date.now() + 19_800_000).toISOString().slice(0, 10);

// ---------- pure ----------
// Only http and https. A bare domain gets https
export function safeUrl(url) {
  const s = String(url ?? '').trim(); if (!s) return null;
  try { const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`); return ['http:', 'https:'].includes(u.protocol) && u.hostname.includes('.') ? u.href : null; } catch { return null; }
}
// History is newest first
// A call that reached nobody is in the history too, and isn't a talk. The same words as in base/history.mjs
export const lastCall = (history = []) => history.find((h) => h.what === 'call' && !h.test && !/^(No answer|Wrong number)/.test(h.text ?? '')) ?? null;
// The first stage after the last one done, or -1
export function nextStage(wire = []) { const last = wire.reduce((a, s, i) => (s.done ? i : a), -1); return last + 1 < wire.length ? last + 1 : -1; }
export const suggested = (can = [], wire = []) => (can.find((c) => c.tool === wire[nextStage(wire)]?.tool) ?? can[0])?.type ?? null;
// What differs from how it was. New phone and email are added, so they count when filled
export const changed = (before, after) => Object.fromEntries(Object.entries(after).map(([k, v]) => [k, String(v).trim()]).filter(([k, v]) => v !== String(before[k] ?? '').trim()));

// ---------- saving ----------
// POST, then the small message with Undo. An error comes back to the caller, so the dialog stays open
export async function save(ctx, path, body) {
  const r = await ctx.api(path, body);
  if (!r.error) {
    toast(r.said ?? 'Saved', r.undo ? { undo: async () => { const u = await ctx.api('undo', { token: r.undo }); toast(u.error ?? u.said ?? 'Undone'); return ctx.refresh(); } } : {});
    await ctx.refresh(); // before the dialog closes, so the cursor goes back to the same button
  }
  return r;
}
const val = (form, id) => form.querySelector('#' + id)?.value.trim() ?? '';
const brandName = (ctx, id) => ctx.brands.find((b) => b.id === Number(id))?.name ?? '';
const brandField = (ctx, ids, value) => (ids.length > 1 ? field({ id: 'bd', label: 'Brand', value: String(value ?? ids[0]), options: ids.map((id) => [String(id), brandName(ctx, id)]) }) : '');
const brandOfForm = (form, ids) => Number(val(form, 'bd') || ids[0]);
const preferred = (ctx, ids) => (ids.includes(ctx.brand) ? ctx.brand : ids[0]);

// ---------- dialogs ----------
// A mistake is said beside the box; the dialog stays open
const beside = (form, id, text) => { fieldError(form, id, text); return 'Nothing was saved. See the marked box.'; };
function stepDialog(ctx, customer, can, type) {
  const entries = can.filter((c) => c.type === type), ids = entries.map((c) => c.brandId), first = preferred(ctx, ids);
  const entry = (id) => entries.find((c) => c.brandId === id) ?? entries[0], today = indiaToday(), name = STEP[type] ?? type;
  const why = entries.some((c) => c.why) ? `<div id="whybox"${entry(first).why ? '' : ' hidden'}>${field({ id: 'wy', label: 'Why do you call?', options: [['', 'Choose a reason'], ...REASONS.map((r) => [r, r])] })}${field({ id: 'wo', label: 'Or in your own words' })}</div>` : '';
  const reminder = entries.some((c) => c.reminder) ? `<p class="s" id="rem"${entry(first).reminder ? '' : ' hidden'}>This is saved as a reminder in Today.</p>` : '';
  ask({
    title: `${name}: ${customer.name}`, yes: 'Save',
    body: brandField(ctx, ids, first) + field({ id: 'sd', label: 'Day', type: 'date', value: today, more: `min="${today}"` }) + field({ id: 'st', label: 'Time (you can leave it empty)', type: 'time' }) + why + field({ id: 'sn', label: 'Note', type: 'textarea' }) + reminder,
    onYes: async (form) => {
      const d = val(form, 'sd'), t = val(form, 'st'), brandId = brandOfForm(form, ids), c = entry(brandId), reason = val(form, 'wo') || val(form, 'wy');
      if (!d || d < today) return beside(form, 'sd', 'Choose today or a later day.');
      if (c.why && !reason) return beside(form, 'wy', 'Say why you call.');
      const r = await save(ctx, `customers/${customer.id}/step`, { type, brandId: brandId || undefined, dueAt: toTime(d, t || '00:00'), when: t ? 'at' : 'day', note: val(form, 'sn') || undefined, why: c.why ? reason : undefined });
      return r.error;
    },
  });
  document.getElementById('bd')?.addEventListener('change', (e) => {
    const c = entry(Number(e.target.value)), w = document.getElementById('whybox'), m = document.getElementById('rem');
    if (w) w.hidden = !c.why;
    if (m) m.hidden = !c.reminder;
  });
}

// The dialog for one step of one customer, also used by Search
export async function openStep(ctx, customerId, type) {
  const data = await ctx.api(`customers/${Number(customerId)}`), name = STEP[type] ?? type;
  if (data.error) return toast(data.error);
  if (data.customer.never) return toast('They are on the Never contact list.');
  if (type === 'call' && !data.can.some((c) => c.type === type)) return toast(!data.customer.contacts.some((x) => !x.wrong && x.kind !== 'email') ? 'Add a phone number first.' : Object.values(data.customer.brands).some((x) => x.status === 'lost') ? 'They said no. If they want to talk again, change their status first.' : `${name} isn't possible for ${data.customer.name}.`);
  if (!data.can.some((c) => c.type === type)) return toast(`${name} isn't possible for ${data.customer.name}.`);
  stepDialog(ctx, data.customer, data.can, type);
}

function detailsDialog(ctx, c) {
  const person = c.contacts.find((x) => !x.wrong && x.person)?.person;
  const before = { ...c, person, phone: '', email: '' };
  const langs = [['', 'Not checked'], ...Object.entries(LANG), ...(c.language && !LANG[c.language] ? [[c.language, c.language]] : [])];
  ask({
    title: 'Change details', yes: 'Save details',
    body: FIELDS.map(([k, label]) => field({ id: 'd-' + k, label, value: before[k] ?? '', options: k === 'language' ? langs : undefined, help: k === 'phone' || k === 'email' ? 'The old one stays until you mark it as wrong.' : undefined })).join(''),
    onYes: async (form) => {
      const body = changed(before, Object.fromEntries(FIELDS.map(([k]) => [k, val(form, 'd-' + k)])));
      FIELDS.forEach(([k]) => fieldError(form, 'd-' + k, ''));
      if (!Object.keys(body).length) return;
      const r = await save(ctx, `customers/${c.id}/change`, body);
      if (!r.error) return;
      const k = /person/i.test(r.error) ? 'person' : /name/i.test(r.error) ? 'name' : /GST/.test(r.error) ? 'gstin' : /website/i.test(r.error) ? 'website' : null;
      return k ? beside(form, 'd-' + k, r.error) : r.error;
    },
  });
}

function noteDialog(ctx, c) {
  const ids = ctx.brands.map((b) => b.id);
  ask({
    title: 'Add note', yes: 'Save note',
    body: brandField(ctx, ids, preferred(ctx, ids)) + field({ id: 'nt', label: 'Note', type: 'textarea' }),
    onYes: async (form) => {
      if (!val(form, 'nt')) return beside(form, 'nt', 'Write something first.');
      return (await save(ctx, `customers/${c.id}/note`, { text: val(form, 'nt'), brandId: brandOfForm(form, ids) })).error;
    },
  });
}

function statusDialog(ctx, c) {
  const ids = ctx.brands.map((b) => b.id);
  ask({
    title: 'Change status', yes: 'Save status',
    body: brandField(ctx, ids, preferred(ctx, ids)) + field({ id: 'ss', label: 'Status', options: [['interested', 'Interested'], ['client', 'Client'], ['lost', 'Lost']] }),
    onYes: async (form) => (await save(ctx, `customers/${c.id}/status`, { brandId: brandOfForm(form, ids), status: val(form, 'ss') })).error,
  });
}

function stopDialog(ctx, c) {
  const ids = ctx.brands.map((b) => b.id).filter((id) => !c.brands[id]?.emailsStopped);
  ask({
    title: 'Stop emails', yes: 'Stop emails',
    body: '<p>No more emails are suggested or sent on their own. You can still write one yourself.</p>' + brandField(ctx, ids, preferred(ctx, ids)) + field({ id: 'sw', label: 'Why (you can leave it empty)' }),
    onYes: async (form) => (await save(ctx, `customers/${c.id}/stop-emails`, { brandId: brandOfForm(form, ids), why: val(form, 'sw') })).error,
  });
}

function neverDialog(ctx, c) {
  ask({
    title: `Never contact ${c.name}?`, yes: 'Never contact', kind: 'bad',
    body: '<p>No tool will call, email or remind them, for any brand.</p>' + field({ id: 'nw', label: 'Why (you can leave it empty)' }),
    onYes: async (form) => (await save(ctx, `customers/${c.id}/never`, { why: val(form, 'nw') })).error,
  });
}

// ---------- the page ----------
const fact = (label, value) => `<div><dt>${label}</dt><dd class="n">${value}</dd></div>`;
const NOT = 'Not checked';

const digits = (v) => String(v).replace(/[०-९]/g, (d) => d.charCodeAt(0) - 0x966).replace(/[^\d+]/g, '');

// Someone on the Never contact list has no link to press
function contactHtml(x, never) {
  const email = x.kind === 'email', v = esc(x.value);
  const shown = x.wrong ? `<s>${v}</s> ${chip(email ? 'Wrong address' : 'Wrong number', 'late', 'Warning')}`
    : never ? v : `<a class="lnk" href="${email ? 'mailto:' : 'tel:'}${esc(email ? encodeURI(x.value) : digits(x.value))}">${v}</a> ${btn(email ? 'Wrong address' : 'Wrong number', { a: 'wrong', v: x.id, kind: 'quiet' })}`;
  return `<div><dt>${email ? 'Email' : x.kind === 'whatsapp' ? 'WhatsApp' : 'Phone'}${x.person ? `, ${esc(x.person)}` : ''}</dt><dd class="n" style="overflow-wrap:anywhere">${shown}</dd></div>`;
}

export function pageHtml({ customer: c, history, steps, wire, can }, ctx, older = 30, now = Date.now()) {
  const good = suggested(can, wire), call = lastCall(history), job = steps[0], next = c.never ? -1 : nextStage(wire);
  const types = [...new Set(can.map((x) => x.type))];
  const rating = c.facts?.rating, reviews = c.facts?.reviews, url = safeUrl(c.website);
  const site = c.website ? (url ? `<a class="lnk" href="${esc(url)}" rel="noopener noreferrer" target="_blank">${esc(c.website)}</a>` : esc(c.website))
    : c.facts?.website ? esc(c.facts.website.value === 'none on Google' ? 'None on Google' : c.facts.website.value) : NOT;
  const stoppable = ctx.brands.some((b) => !c.brands[b.id]?.emailsStopped);
  return `<div class="cust"><header class="top"><div class="g"><h1 tabindex="-1" style="overflow-wrap:anywhere">${esc(c.name)}</h1><p class="s">${esc([c.kind, c.area].filter(Boolean).join(' in ') || 'Kind and area not checked')}</p></div>`
    + (c.never ? '' : `<div class="acts">${types.map((t) => btn(STEP[t] ?? t, { a: 'step', v: t, kind: t === good ? 'go' : '' })).join('')}</div>`) + '</header>'
    + (c.never ? msg('late', 'Never contact', 'No tool will call, email or remind them.', ctx.owner ? btn('Allow again', { a: 'allow' }) : '') : '')
    + `<ol class="wire" aria-label="How far this customer has come">${wire.map((s, i) => `<li class="${s.done ? '' : 'todo '}${i === next ? 'next' : ''} ${!s.done && i !== next ? 'no' : ''}" style="${own(s.tool)};--w:var(--${esc(s.tool)})">${mod(s.tool, 38, !s.done && i !== next)}<b>${esc(s.name)}</b><small class="n">${s.done && s.at ? esc(day(s.at)) : s.done ? 'Done' : s.skipped ? 'Skipped' : 'Not yet'}</small></li>`).join('')}</ol>`
    + `<div class="two"><section>`
    + (job && !c.never ? `<h3>Next</h3>${row({ href: `/today/step-${job.id}`, tool: job.tool, title: STEP[job.type] ?? job.type, line: job.line ?? job.note, time: when(job.dueAt, job.when, now), late: isLate(job, now) })}` : '')
    + `<h3>Last phone talk</h3><p>${call ? `<b>${esc(day(call.at))}</b>. ${esc([call.text, call.said].filter(Boolean).join('. ') || 'Nothing was written down.')}` : 'No phone talk yet.'}</p>`
    + `<h3>Everything so far</h3>${history.length ? history.slice(0, older).map((h) => historyLine(h, ctx.tools.find((t) => t.id === h.tool)?.name)).join('') : '<p class="s">Nothing yet.</p>'}`
    + (history.length > older ? `<p>${btn('Show older', { a: 'older' })}</p>` : '')
    + `</section><aside class="side"><h3>Contact</h3><dl>${c.contacts.length ? c.contacts.map((x) => contactHtml(x, c.never)).join('') : fact('Phone and email', 'None saved')}</dl>`
    + `<h3>Business</h3><dl>${fact('Google rating', rating ? `${esc(rating.value)}${reviews ? ` from ${esc(reviews.value)}` : ''}` : NOT)}${fact('Website', site)}`
    + ctx.brands.map((b) => fact(esc(b.name), `${statusChip(c.brands[b.id]?.status ?? 'new', c.never)}${c.brands[b.id]?.emailsStopped ? ' ' + chip('Emails stopped', 'warn', 'Blocked') : ''}`)).join('')
    + fact('Speaks', esc(LANG[c.language] ?? c.language ?? NOT))
    + (c.address ? fact('Address', esc(c.address)) : '') + (c.gstin ? fact('GST number', esc(c.gstin)) : '') + (c.notes ? fact('Notes', esc(c.notes)) : '') + '</dl>'
    + `<div class="fl" style="flex-wrap:wrap">${btn('Change details', { a: 'details', icon: 'Edit' })}${btn('Add note', { a: 'note', icon: 'Note' })}${btn('Change status', { a: 'status' })}${!c.never && stoppable ? btn('Stop emails', { a: 'stop' }) : ''}</div>`
    + (c.never ? '' : `<p style="margin-top:28px">${btn('Never contact', { a: 'never', icon: 'Blocked', kind: 'quiet' })}</p>`)
    + '</aside></div></div>';
}

let shown = { id: null, n: 30 };

export async function show(el, sub, ctx) {
  el.onclick = el.oninput = null;
  const at = location.pathname, stop = waiting(el), id = Number(sub) || 0;
  if (shown.id !== id) shown = { id, n: 30 };
  const data = await ctx.api(`customers/${id}`);
  stop();
  if (location.pathname !== at) return;
  if (data.error) {
    ctx.title('Customer');
    el.innerHTML = `<div class="cust"><div class="pad"><h1 tabindex="-1">Customer</h1>${wrong(data.error)}<p><a class="lnk" href="/customers">Back to Customers</a></p></div></div>`;
    el.onclick = (e) => { if (e.target.closest('[data-a="again"]')) show(el, sub, ctx); };
    return;
  }
  const c = data.customer;
  ctx.title(c.name);
  el.innerHTML = pageHtml(data, ctx, shown.n);
  el.onclick = (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const { a, v } = b.dataset;
    if (a === 'step') stepDialog(ctx, c, data.can, v);
    else if (a === 'older') { shown.n += 30; ctx.refresh(); }
    else if (a === 'wrong') ctx.act(`contacts/${Number(v)}/wrong`, {});
    else if (a === 'allow') ctx.act(`customers/${c.id}/allow`, {});
    else ({ details: detailsDialog, note: noteDialog, status: statusDialog, stop: stopDialog, never: neverDialog })[a]?.(ctx, c);
  };
}
