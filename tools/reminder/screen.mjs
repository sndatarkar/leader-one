// Reminder's screens: tonight's message as it will be sent, whether everything works, and its part of Settings.
const STATE = { broken: ['Not working', 'late'], 'not checked': ['Not checked', 'warn'], works: ['Working', 'ok'] };
const DAYS = [[1, 'Monday'], [2, 'Tuesday'], [3, 'Wednesday'], [4, 'Thursday'], [5, 'Friday'], [6, 'Saturday'], [0, 'Sunday']];
const SENT = { waiting: 'On its way', sending: 'On its way', sent: 'Sent', unsure: 'Not sure it arrived', failed: 'Did not go', back: 'Not sent', left: 'Not sent' };
const KIND = { evening: 'Evening', morning: 'Morning', now: 'Sent by you' };

// What a person typed in Settings lives in S, so drawing again never loses it
export const S = { typed: null, open: new Set() }; // open: the old messages that were opened, because the page is drawn again each minute
const lang = t => (/[\u0900-\u097f]/.test(t ?? '') ? ' lang="mr"' : '');

// ---------- what is shown (pure) ----------
export function messageHtml(P, m, now) {
  const { esc, btn } = P, day = P.when(m.next ?? now, 'day', now), settings = '<a class="lnk" href="#settings/reminder">Settings</a>', can = m.ready && m.address;
  const when = !m.on ? `Reminder doesn't send now. Switch it on in ${settings}.` : m.next ? `It leaves ${m.next <= now ? can ? 'in a minute' : 'as soon as it can be sent' : esc(`${/^\d/.test(day) ? `on ${day}` : day.toLowerCase()} at ${P.time(m.next)}`)}. What changes until then changes here, too.` : `No day is chosen in ${settings}.`;
  return `<p class="s">${m.address ? `Sent by email to ${esc(m.address)}, and to nobody else.` : 'Sent by email, only to you.'}</p>`
    + `<div class="paper" style="margin-top:18px"><b class="big">${esc(m.subject)}</b><p${lang(m.text)}>${esc(m.text)}</p></div><p class="s" style="margin-top:14px">${when}</p>`
    + (m.address ? '' : P.msg('warn', 'It has no address yet', 'Save your email address to get this message.', btn('Add it', { href: '#settings/reminder' })))
    + (m.ready ? '' : P.msg('warn', 'The mailbox is not connected', 'Nothing can be sent until it is.', btn('Open settings', { href: '#settings/connections' })))
    + `<div class="acts">${btn('Send me one now', { a: 'now', kind: 'go', more: can ? '' : 'disabled' })}</div>`
    + (m.late.length ? `<h3 style="margin-top:26px">Late</h3>${m.late.map(j => P.row({ href: `#today/${encodeURIComponent(j.id)}`, tool: j.tool, title: j.title, line: j.line, time: P.when(j.dueAt, j.when, now), late: true })).join('')}` : '')
    + `<h3 style="margin-top:26px">Is everything working?</h3>${m.health.map(h => `<div class="set"><span class="g"><b>${esc(h.name)}</b>${h.why || h.fix ? `<span class="s">${esc([h.why, h.fix].filter(Boolean).join(' '))}</span>` : ''}</span>${P.chip(...(STATE[h.state] ?? STATE['not checked']))}</div>`).join('')}`
    + `<div class="fl" style="margin-top:12px">${btn('Look again', { a: 'look' })}</div>`
    + (m.sent.length ? `<h3 style="margin-top:26px">Sent before</h3>${m.sent.map(x => `<details data-d="${x.at}"${S.open.has(String(x.at)) ? ' open' : ''}><summary id="rm-sent-${x.at}" style="cursor:pointer;padding:8px 0">${esc(`${P.day(x.at, now)}, ${P.time(x.at)}. ${KIND[x.kind] ?? ''}. ${SENT[x.state] ?? 'Not checked'}`)}</summary><div class="paper"><b>${esc(x.subject)}</b><p${lang(x.text)}>${esc(x.text)}</p></div></details>`).join('')}` : '');
}
export const draftOf = s => ({ on: s.on, evening: s.evening, morningOn: s.morning !== '', morning: s.morning || '09:00', days: [...s.days], quiet: [...s.quiet], address: s.address, checks: s.checks });
export const settingsBody = d => ({ on: d.on, evening: d.evening, morning: d.morningOn ? d.morning : '', days: d.days, quiet: d.quiet, address: d.address.trim() });
export function settingsHtml(P, d) {
  const tick = (k, v, label, on) => `<label class="ck"><input type="checkbox" data-k="${k}" data-v="${P.esc(v)}"${on ? ' checked' : ''}><span>${P.esc(label)}</span></label>`;
  return `<form novalidate>${tick('on', '', 'Send me a message each evening', d.on)}${P.field({ id: 'rm-evening', label: 'In the evening at', type: 'time', value: d.evening, more: 'min="12:00" max="22:30"' })}`
    + `${tick('morningOn', '', 'Also in the morning, if something has a time before noon', d.morningOn)}${d.morningOn ? P.field({ id: 'rm-morning', label: 'In the morning at', type: 'time', value: d.morning, more: 'min="05:00" max="11:30"' }) : ''}`
    + P.field({ id: 'rm-address', label: 'Your email address', type: 'email', value: d.address, more: 'autocomplete="email" maxlength="200"' })
    + `<fieldset class="f"><legend>On these days</legend>${DAYS.map(([v, t]) => tick('days', v, t, d.days.includes(v))).join('')}<p class="err" id="rm-days-e" role="alert" hidden></p></fieldset>`
    + `<fieldset class="f"><legend>Tell me when one of these stops working</legend>${d.checks.map(c => tick('quiet', c.id, c.name, !d.quiet.includes(c.id))).join('')}</fieldset><p class="err" data-wrong role="alert" hidden></p>${P.btn('Save', { kind: 'go' })}</form>`;
}

// ---------- drawing and doing ----------
async function message(el, ctx, fresh) {
  const P = ctx.parts, stop = P.waiting(el), m = await ctx.api(`/api/reminder/message${fresh ? '?fresh=1' : ''}`);
  stop();
  if (!el.isConnected) return;
  el.innerHTML = m.error ? P.wrong(m.error) : messageHtml(P, m, Date.now());
  el.addEventListener?.('toggle', e => { const d = e.target.dataset?.d; if (d) e.target.open ? S.open.add(d) : S.open.delete(d); }, true);
  el.onclick = async e => {
    const t = e.target.closest('[data-a]');
    if (!t || t.disabled) return;
    if (t.dataset.a === 'again') return message(el, ctx);
    t.disabled = true; // one at a time
    if (t.dataset.a === 'now') await ctx.act('/api/reminder/send-now', {});
    if (!el.isConnected) return;
    await message(el, ctx, t.dataset.a === 'look');
    el.querySelector(`[data-a="${t.dataset.a}"]`)?.focus();
  };
}

async function settings(el, ctx) {
  const P = ctx.parts;
  if (!S.typed) {
    const stop = P.waiting(el), s = await ctx.api('/api/reminder/settings');
    stop();
    if (!el.isConnected) return;
    el.onclick = e => { if (e.target.closest('[data-a="again"]')) settings(el, ctx); };
    if (s.error) { el.innerHTML = P.wrong(s.error); return; }
    S.typed = draftOf(s);
  }
  const d = S.typed;
  el.innerHTML = settingsHtml(P, d);
  el.oninput = e => {
    const { id = '', value, checked, dataset: { k, v } } = e.target;
    if (id.startsWith('rm-')) d[id.slice(3)] = value;
    else if (k === 'on' || k === 'morningOn') d[k] = checked;
    else if (k === 'days') d.days = checked ? [...d.days, Number(v)] : d.days.filter(x => x !== Number(v));
    else if (k === 'quiet') d.quiet = checked ? d.quiet.filter(x => x !== v) : [...d.quiet, v];
    if (k === 'morningOn') { el.innerHTML = settingsHtml(P, d); el.querySelector('[data-k="morningOn"]').focus(); }
  };
  let saving = false;
  el.onsubmit = async e => {
    e.preventDefault();
    if (saving) return;
    saving = true;
    const r = await ctx.api('/api/reminder/settings', settingsBody(d));
    saving = false;
    for (const k of ['evening', 'morning', 'address', 'days']) P.fieldError(el, 'rm-' + k, '');
    const wrong = el.querySelector('[data-wrong]');
    if (wrong) wrong.hidden = true;
    if (!r.error) { S.typed = null; return P.toast(r.said ?? 'Saved'); }
    if (r.box) { P.fieldError(el, 'rm-' + r.box, r.error); if (r.box === 'days') el.querySelector('[data-k="days"]')?.focus(); return; }
    if (wrong) { wrong.textContent = r.error; wrong.hidden = false; }
  };
}

export default {
  noJobs: true,
  views: [{ id: 'message', name: 'Tonight\'s message', line: 'What it will say, and what works', show: message }],
  settings: { line: 'When it writes to you, and about what', show: settings },
};
