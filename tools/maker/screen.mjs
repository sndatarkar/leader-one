// Maker's screens: one sample on the work side, the samples made, and its part of Settings.
// What a person typed or opened lives in S, not in the page, so drawing again never loses it.
import { BODY, FIELDS, LANGUAGE, LIMITS, LOOKS, SERVICES, SUBJECT } from './rules.mjs';

const IST = 19_800_000, DAY = 86_400_000;
const API = '/api/maker/';
const SKIPS = [['not wanted', 'They do not want a website'], ['has one', 'They already have a website'], ['not now', 'Not the right time'], ['other', 'Another reason']];
const STATES = { draft: 'To approve', approved: 'To send by hand', waiting: 'Waiting to send', sending: 'Sending now', unsure: 'Check if it was sent', sent: 'Sent', skipped: 'Skipped' };
const KEYS = [...Object.keys(FIELDS), 'subject', 'body'];
const NAMES = { ...FIELDS, subject: 'Subject', body: 'Email' };
const MAX = { ...LIMITS, subject: SUBJECT, body: BODY };
const MUST = ['heading', 'subject', 'body']; // a sample or an email without these says nothing

export const S = { jobs: {}, pics: {}, typed: {} };
export const WAIT = { slow: 400, every: 3000 };
const busy = new Set(); // one change for one sample at a time, also through a redraw

// ---------- Ask for changes. The same lines stand in Maker, Quoter, Reporter and Caller, because a screen may load only its own files and gets the parts from the frame ----------
const COMMENTS = '/api/base/agents/comments';
// asked: { comments: newest first, why, no }. What askHtml draws
export function askOf({ comments = [], why } = {}) {
  const c = comments[0], comment = c?.text ?? '';
  if (c?.state === 'waits') return { state: 'waiting', comment, why };
  if (c?.state === 'working') return { state: 'writing', comment };
  if (c?.state === 'written' && !c.putBack) return { state: 'again', comment, earlier: c.before };
  return {};
}
export const writing = asked => askOf(asked).state === 'writing'; // nobody types in it or approves it meanwhile
const askPart = (P, asked) => (!asked ? '' : asked.no && !['waiting', 'writing'].includes(askOf(asked).state) ? `<p class="s">${P.esc(asked.no)}</p>` : P.askHtml(askOf(asked)));
const chipsOf = (P, name, x) => [x.agent && P.writtenByChip(name), writing(x.asked) ? P.chip('Being written again', '', 'Time') : x.check !== undefined && P.checkedChip(x.check)].filter(Boolean).join(' ');
// d(): { ref, asked } of what the agent can write again, or null. save(): what was typed goes first, so the agent starts from it. Resolves to the mistake, or ''.
// renew(said): other words may stand there now. redraw(): only the comment is different
function asking(el, ctx, tool, { d, save = async () => '', renew, redraw }) {
  const P = ctx.parts, mine = el.asking = {}, act = what => ctx.act(`${COMMENTS}/${d().asked.comments[0]?.id}/${what}`);
  const on = () => {
    if (!d()?.asked) return;
    P.askOn(el, { key: `${tool} ${d().ref}`,
      send: async text => { const error = await save(); return error ? { error } : ctx.act(COMMENTS, { tool, ref: d().ref, text }); },
      back: () => act('back'),
      stop: () => act('back'), // what the run saves after this is refused
      earlier: async () => { const error = await save(); return error ? P.toast(error) : act('earlier'); },
    });
    // the last buttons stay in view and would lie over the new box
    el.querySelector('.askc')?.addEventListener?.('click', e => { if (e.target.closest('[data-ask="open"]')) el.querySelector('.askc form')?.scrollIntoView({ block: 'center' }); });
  };
  // A drawing takes the box away, so what somebody is asking for goes into the new one
  const hold = () => {
    const text = el.querySelector('#askc-t')?.value;
    return () => {
      on();
      if (!text || writing(d()?.asked)) return;
      el.querySelector('[data-ask="open"]')?.click();
      const box = el.querySelector('#askc-t');
      if (box) box.value = text;
    };
  };
  // While a comment waits or is worked on, the page looks by itself what became of it. It asks for the comment and not for the whole job, because opening that is counted
  const watch = () => {
    if (!['waiting', 'writing'].includes(askOf(d()?.asked ?? undefined).state)) return;
    setTimeout(async () => {
      const here = () => el.isConnected && el.asking === mine && d()?.asked;
      if (!here()) return;
      const x = d(), r = await ctx.api(`${COMMENTS}?tool=${tool}&ref=${encodeURIComponent(x.ref)}`);
      if (!here()) return;
      const was = askOf(x.asked);
      if (!r.error) { r.no = x.asked.no; if (r.why !== null && r.no) r.why = r.no; }
      const now = r.error ? was : askOf(r);
      if (now.state === 'again' || (was.state === 'writing' && now.state !== 'writing' && now.state !== 'waiting')) await renew(now.state === 'again');
      else if (now.state !== was.state || now.comment !== was.comment || now.why !== was.why) { x.asked = r; redraw(); }
      watch();
    }, 3000);
  };
  return { hold, watch };
}

// ---------- what is shown and sent (pure) ----------
const lookName = id => LOOKS.find(l => l.id === id)?.name ?? id;
const attr = l => (l === 'mr' || l === 'hi' ? ` lang="${l}"` : '');
const langOfText = t => (/[\u0900-\u097f]/.test(t ?? '') ? ' lang="mr"' : '');
// A sample that answers an email goes to the address they wrote from. When that one isn't known here, a person chooses
const contactOf = (j, st) => j.contacts.find(c => c.id === (st.contactId || j.answer?.contactId)) ?? (j.answer && j.contacts.length > 1 ? undefined : j.contacts[0]);
const india = t => new Date(t + IST).toISOString().slice(0, 10);

// The boxes of Change as they are now
export function current(j) {
  const w = j.words ?? {}, v = Object.fromEntries(Object.keys(FIELDS).map(k => [k, w[k]?.text ?? '']));
  v.services = (w.services ?? []).map(s => s.text).join('\n');
  return { ...v, subject: j.subject ?? '', body: j.body ?? '' };
}
const lines = t => String(t).split('\n').map(x => x.trim()).filter(Boolean);
export function check(v) {
  const out = {};
  for (const k of KEYS) {
    if (k === 'services') {
      const list = lines(v[k]);
      if (list.length > SERVICES) out[k] = `Keep to ${SERVICES} services.`;
      else if (list.some(x => x.length > LIMITS.service)) out[k] = `Keep each service to ${LIMITS.service} letters.`;
    } else if (MUST.includes(k) && !String(v[k]).trim()) out[k] = `${NAMES[k]} can't be empty.`;
    else if (String(v[k]).trim().length > MAX[k]) out[k] = `Keep it to ${MAX[k]} letters.`;
  }
  return out;
}
// Only what a person changed is sent, so every other word keeps its source and follows the customer
export function changes(j, typed) {
  const now = current(j), words = {}, out = {};
  for (const k of KEYS) {
    if (typed[k] === undefined || typed[k].trim() === now[k].trim()) continue;
    if (k === 'subject' || k === 'body') out[k] = typed[k].trim();
    else words[k] = k === 'services' ? lines(typed[k]) : typed[k].trim();
  }
  if (Object.keys(words).length) out.words = words;
  return out;
}
export const approveBody = (j, st, made) => (j.byHand ? { made, byHand: true } : { made, contactId: contactOf(j, st)?.id, subject: j.subject, body: j.body });
export const fileName = (j, which) => `Sample for ${String(j.customer.name).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 80)}, ${which}.png`;

export function picsHtml(P, j, pics) {
  const { esc } = P;
  if (pics.state === 'ok') {
    const heading = j.words?.heading?.text, said = which => `${which} picture of the sample website for ${j.customer.name}, ${lookName(j.look)} look.${heading ? ` Heading: ${heading}` : ''}`;
    const shot = (v, which, style) => `<button type="button" data-a="big" data-v="${v}" aria-label="Open the ${v} picture large" style="${style};padding:0;min-width:0"><img src="${esc(pics[v])}" alt="${esc(said(which))}" style="display:block;width:100%;height:auto;border:1px solid var(--line);border-radius:10px"></button>`;
    return `<div class="fl" style="align-items:flex-start">${shot('laptop', 'Laptop', 'flex:1 1 260px')}${shot('phone', 'Phone', 'flex:0 1 120px')}</div>`;
  }
  if (pics.state === 'error') return P.wrong(pics.error);
  const words = pics.state === 'waits' ? pics.waits : pics.state === 'slow' ? 'Making the pictures.' : '';
  return `<p class="s" role="status" style="min-height:120px">${esc(words)}</p>`;
}

function whenForm(P, st, now) {
  const first = india(now + DAY);
  return `<h3>Move to when?</h3><form novalidate class="f" data-f="later"><div class="fr">${P.field({ id: 'wd', label: 'Day', type: 'date', value: st.date ?? first, more: `min="${first}"` })}${P.field({ id: 'wt', label: 'Time, if it matters', type: 'time', value: st.time })}</div><div class="fl">${P.btn('Save', { kind: 'go' })}${P.btn('Go back', { a: 'back' })}</div></form>`;
}

// Somebody typed into the words from before, and other ones stand there now. Theirs stay in the boxes until they choose
export const mustChoose = (j, st) => st.panel === 'edit' && Object.keys(st.typed ?? {}).length > 0 && st.base !== undefined && j.version !== undefined && st.base !== j.version;
const chooser = (P, j) => { const now = current(j); return `<div class="po" id="mk-choose" tabindex="-1">${P.msg('warn', 'There is a new version of these words', 'The boxes still have what you typed. Choose which words go on.')}<div class="say">${['heading', 'line', 'services', 'subject', 'body'].filter(k => now[k]).map(k => `<p style="white-space:pre-line"${attr(j.words?.lang)}>${P.esc(now[k])}</p>`).join('')}</div><div class="fl">${P.btn('Use the new version', { a: 'newer' })}${P.btn('Keep my words', { a: 'mine' })}</div></div>`; };
function changeForm(P, j, st) {
  const v = { ...current(j), ...st.typed }, w = j.words ?? {}, bad = st.bad ?? {};
  const source = k => (k === 'services' ? [...new Set((w.services ?? []).map(s => s.source))].join('; ') : w[k]?.source);
  const box = k => {
    const area = k === 'services' || k === 'body';
    const html = P.field({ id: 'mk-' + k, label: k === 'services' ? `Services, one on each line, up to ${SERVICES}` : NAMES[k], type: area ? 'textarea' : 'text', value: v[k], help: source(k) || undefined,
      more: `${area ? `rows="${k === 'body' ? 8 : SERVICES}"` : ''}${langOfText(v[k]) || attr(w.lang)}${bad[k] ? ' aria-invalid="true"' : ''}` });
    return bad[k] ? html.replace(`id="mk-${k}-e" role="alert" hidden>`, `id="mk-${k}-e" role="alert">${P.icon('Warning')}${P.esc(bad[k])}`) : html;
  };
  return `<h3>Change the sample</h3>${mustChoose(j, st) ? chooser(P, j) : ''}<form novalidate class="po" data-f="change">${KEYS.filter(k => k !== 'subject' || !j.answer).map(box).join('')}<div class="fl">${P.btn('Save', { kind: 'go' })}${P.btn('Go back', { a: 'back' })}</div></form>`;
}

export function workHtml(j, st, pics, env) {
  const P = env.parts, { esc, btn } = P, c = j.customer, draft = j.state === 'draft', lock = draft && writing(j.asked), edit = st.panel === 'edit' && !lock, chips = draft ? chipsOf(P, 'Maker', j) : '';
  const at = [c.kind, c.area].filter(Boolean).join(' in '), lang = attr(j.words?.lang);
  const need = pics.state === 'ok' && !st.saving && !lock ? '' : ' disabled';
  const pictured = (text, a, kind = '') => btn(text, { a, kind, more: `data-need${need}` });
  let h = `<h2 tabindex="-1">Sample for ${esc(c.name)}</h2><p>${at ? `${esc(at)}. ` : ''}<a class="lnk" href="/customers/${encodeURIComponent(c.id)}">Open customer</a></p>`;
  h += [j.step?.line, j.step?.note].filter(Boolean).map(x => `<p class="s">${esc(x)}</p>`).join('');
  if (chips) h += `<p class="fl" style="margin:12px 0">${chips}</p>`;
  if (j.test) h += P.msg('info', 'Test mode: this goes to the owner, not to the customer.', '');
  if (draft && j.error) h += P.msg('late', `It did not go: ${j.error}`, '');
  if (draft) {
    const chosen = st.look ?? j.look;
    h += `<fieldset style="border:0;padding:0;min-width:0;margin-top:18px"><legend class="lab">Look</legend><div class="fl" style="gap:4px 18px">${LOOKS.map(l => `<label class="ck"><input type="radio" name="mk-look" id="mk-look-${l.id}" value="${l.id}"${l.id === chosen ? ' checked' : ''}${lock ? ' disabled' : ''}><span>${esc(l.name)}</span></label>`).join('')}</div></fieldset>`;
  }
  h += `<div id="mk-pics" style="margin-top:14px">${picsHtml(P, j, pics)}</div>`;
  if (draft && !edit && j.by === 'claude') { // so a person sees at once what each line rests on
    const w = j.words, all = [w.heading, w.line, ...w.services].filter(x => x?.source?.startsWith('Claude'));
    if (all.length) h += `<h3 style="margin-top:22px">What Claude wrote, and from what</h3>${all.map(x => `<p style="margin-top:6px"${lang}>${esc(x.text)}<br><span class="s">${esc(x.source.replace(/^Claude, from: /, ''))}</span></p>`).join('')}`;
  }
  h += `<dialog id="mk-big" aria-label="The picture, large" style="max-width:min(96vw,1100px);max-height:94vh;padding:14px"><img alt="" style="display:block;max-width:100%;max-height:calc(94vh - 100px);margin:0 auto"><div class="fl" style="margin-top:12px">${btn('Close', { a: 'closebig' })}</div></dialog>`;
  const error = st.error ? `<p class="err" role="alert" tabindex="-1">${P.icon('Warning')}${esc(st.error)}</p>` : '';
  if (edit) return h + error + changeForm(P, j, st);

  h += `<h3 style="margin-top:22px">${j.byHand ? 'Words to send with them' : 'The email'}</h3>`;
  if (!j.byHand) {
    const to = contactOf(j, st);
    if (j.answer) h += '<p class="s">It goes as the answer to their email.</p>';
    if (draft && j.answer && !j.answer.contactId) h += P.msg('warn', 'The address they wrote from is not on their page', 'Check where the sample goes, or add their address on the customer page first.');
    h += j.contacts.length > 1 && draft ? P.field({ id: 'mk-to', label: 'To', value: to?.id ?? '', options: [...(to ? [] : [['', 'Choose an address']]), ...j.contacts.map(x => [x.id, [x.person, x.value].filter(Boolean).join(', ')])] })
      : to ? `<p class="s">To ${esc(to.value)}</p>` : '';
  }
  h += `<div class="paper"${lang}>${j.byHand ? '' : `<b class="big">${esc(j.subject)}</b>`}<p>${esc(j.body)}</p></div>`;
  if (draft) h += askPart(P, j.asked);
  h += error;

  if (draft) {
    h += `<div class="acts stay">${pictured(j.byHand ? 'Approve and save pictures' : 'Approve', 'approve', 'go')}${btn('Change', { a: 'change', more: lock ? 'disabled' : '' })}${btn('Skip', { a: 'skip' })}${btn('Move to later', { a: 'later' })}</div>`;
    h += st.panel === 'later' ? whenForm(P, st, env.now)
      : `<p class="s">${j.byHand ? `${j.why ? esc(j.why) + ' ' : ''}Nothing is put online.` : `${contactOf(j, st) ? `Goes to ${esc(contactOf(j, st).value)} as two pictures` : 'Choose an address first'}. Nothing is put online.`}</p>`;
  } else if (j.state === 'approved') {
    h += `<p style="margin-top:18px"><b>Send the two pictures yourself, for example on WhatsApp</b></p><div class="acts stay">${btn('I sent them', { a: 'sentbyhand', kind: 'go' })}${pictured('Save the pictures again', 'save')}${btn('Change', { a: 'change' })}${btn('Skip', { a: 'skip' })}</div>`;
  } else if (j.state === 'unsure') {
    h += `<p style="margin-top:18px"><b>Was this email sent? Please look in the Sent folder of the mailbox</b></p><div class="acts stay">${btn('Yes, it was sent', { a: 'settle', v: 'yes', kind: 'go' })}${btn('No', { a: 'settle', v: 'no' })}</div>`;
  } else {
    const words = { waiting: 'Approved. It leaves within a minute or two.', sending: 'Sending now.', sent: j.how === 'by hand' ? 'Sent by hand.' : 'Sent by email.', skipped: 'Skipped.' }[j.state] ?? '';
    h += `<p role="status" style="margin-top:18px">${esc(words)}</p>`;
  }
  return h;
}

export function samplesHtml(P, rows) {
  if (!rows.length) return P.empty('hello', 'No samples yet', 'Samples you make are listed here.');
  return rows.map(r => {
    const how = r.state === 'sent' && r.how ? ` by ${r.how === 'by hand' ? 'hand' : 'email'}` : '';
    const line = [lookName(r.look), `${STATES[r.state] ?? r.state}${how}`, r.at ? P.day(r.at) : ''].filter(Boolean).join(', ');
    return `<div class="set"><div class="g"><b><a class="lnk" href="/customers/${encodeURIComponent(r.customerId)}">${P.esc(r.name)}</a></b><span class="s">${P.esc(line)}</span></div>${r.client ? P.btn('Save the page', { a: 'export', v: r.id, more: `aria-label="Save the page of ${P.esc(r.name)}"` }) : ''}</div>`;
  }).join('');
}

// ---------- settings (pure) ----------
const boxId = (kind, brand, lang) => `mk-${kind}-${Number(brand)}-${lang}`;
const LANGS = Object.entries(LANGUAGE);
export function values(s) {
  const v = { 'mk-days': s.days };
  for (const b of s.brands) for (const [l] of LANGS) { v[boxId('subject', b.id, l)] = b.subject[l]; v[boxId('body', b.id, l)] = b.body[l]; }
  return v;
}
export function settingsBody(v, brands) {
  const words = (kind, id) => Object.fromEntries(LANGS.map(([l]) => [l, String(v[boxId(kind, id, l)] ?? '')]));
  return { days: Number(v['mk-days']), brands: brands.map(b => ({ id: b.id, name: b.name, subject: words('subject', b.id), body: words('body', b.id) })) };
}
// The first box with a mistake, or null
export function settingsCheck(v) {
  for (const [id, value] of Object.entries(v)) {
    if (id === 'mk-days') { if (!(Number.isInteger(Number(value)) && Number(value) >= 1)) return { id, error: 'Write a number of days, 1 or more.' }; continue; }
    const max = id.startsWith('mk-subject-') ? SUBJECT : BODY, text = String(value).trim();
    if (!text) return { id, error: 'This can\'t be empty.' };
    if (text.length > max) return { id, error: `Keep it to ${max} letters.` };
  }
  return null;
}
export function settingsHtml(P, s, typed = {}) {
  const v = { ...values(s), ...typed };
  const box = (kind, b, l, label) => P.field({ id: boxId(kind, b.id, l), label, type: kind === 'body' ? 'textarea' : 'text', value: v[boxId(kind, b.id, l)], more: `lang="${l}"${kind === 'body' ? ' rows="7"' : ''}` });
  return `<form novalidate>${P.field({ id: 'mk-days', label: 'Days until "Did they see it?"', type: 'number', value: v['mk-days'], more: 'min="1"' })}<p class="s">{name} becomes the customer's name.</p>${s.brands.map(b => `<h3>${P.esc(b.name)}</h3>${LANGS.map(([l, t]) => box('subject', b, l, `Subject in ${t}`) + box('body', b, l, `Email in ${t}`)).join('')}`).join('')}<p class="err" data-wrong role="alert" hidden></p>${P.btn('Save', { kind: 'go' })}</form>`;
}

// ---------- drawing and doing ----------
export const files = {
  save(href, name) { const a = document.createElement('a'); a.href = href; a.download = name; a.click(); },
};

export async function work(el, job, ctx) {
  el.dataset.kept = ''; // what was typed lives in S, so the list may be drawn again each minute
  const P = ctx.parts, n = String(job.id).replace(/^step-/, '');
  const stop = P.waiting(el);
  let j = await ctx.api(`${API}jobs/${encodeURIComponent(n)}`);
  stop();
  if (!el.isConnected) return;
  if (j.error && !j.id) {
    el.innerHTML = P.wrong(j.error);
    el.onclick = e => { if (e.target.closest('[data-a="again"]')) work(el, job, ctx); };
    return;
  }
  let st = S.jobs[job.id] ??= {}, pics = { state: 'loading' }, asked = 0;
  const url = `${API}samples/${encodeURIComponent(j.id)}`;
  const focus = sel => el.querySelector(sel)?.focus();
  const draw = () => {
    const a = typeof document === 'undefined' ? null : document.activeElement, mine = a && el.contains?.(a);
    const key = !mine ? '' : a.id ? '#' + a.id : a.dataset?.a ? `[data-a="${a.dataset.a}"]` : a.closest?.('.askc') ? '.askc button, .askc summary' : '', again = ask.hold();
    el.innerHTML = workHtml(j, st, pics, { parts: P, now: Date.now() });
    again();
    if (key) focus(key);
  };
  // only the pictures and the buttons that need them change, so the cursor and an open picture stay
  const paint = () => {
    const box = el.querySelector('#mk-pics');
    if (!box) return draw();
    box.innerHTML = picsHtml(P, j, pics);
    el.querySelectorAll('[data-need]').forEach(b => { b.disabled = pics.state !== 'ok' || !!st.saving || writing(j.asked); });
  };

  async function load(again = false, mixed = false) {
    const mine = ++asked, gone = () => mine !== asked || !el.isConnected;
    const have = S.pics[j.id];
    if (have && j.made && have.made === j.made) { pics = have; return paint(); }
    if (!again) { pics = { state: 'loading' }; paint(); }
    const slow = setTimeout(() => { if (!gone() && pics.state === 'loading') { pics = { state: 'slow' }; paint(); } }, WAIT.slow);
    const got = {};
    for (const which of ['laptop', 'phone']) { // one after the other: the first call makes both
      const r = await ctx.api(`${url}/${which}`);
      if (gone()) return clearTimeout(slow);
      if (r.error || r.waits) {
        clearTimeout(slow);
        pics = r.error ? { state: 'error', error: r.error } : { state: 'waits', waits: r.waits };
        paint();
        if (r.waits) setTimeout(() => { if (!gone()) load(true); }, WAIT.every);
        return;
      }
      got[which] = r;
    }
    clearTimeout(slow);
    // what is approved is what both pictures show
    if (got.laptop.made !== got.phone.made) {
      if (!mixed) return load(true, true);
      pics = { state: 'error', error: 'The sample changed while the pictures were made.' };
    } else pics = S.pics[j.id] = { state: 'ok', made: got.laptop.made, laptop: got.laptop.src, phone: got.phone.src };
    paint();
  }

  // saves a change and shows the sample as the app gives it back
  async function save(body) {
    const r = await ctx.api(url, body);
    if (!r.error || r.id) { if (st.base === j.version) st.base = r.version; j = r; return ''; } // their own save is no other version
    if (r.newer) { await renew(); return r.error; }
    if (r.box) st.bad = { [r.box]: r.error }; // said beside that box
    return r.error;
  }
  // Other words stand there now. What somebody typed stays in the boxes, and they choose
  async function renew(again) {
    const now = await ctx.api(`${API}jobs/${encodeURIComponent(n)}`);
    if (!el.isConnected) return;
    if (now.error && !now.id) return ctx.refresh();
    j = now; st.error = '';
    const choose = mustChoose(j, st);
    if (choose || again) P.toast(choose ? 'There is a new version. Your words are still in the boxes' : 'The words were written again');
    draw();
    if (choose) focus('#mk-choose');
    load();
  }
  const ask = asking(el, ctx, 'maker', { d: () => (j.asked ? Object.assign(j, { ref: `s${j.id}` }) : null), renew, redraw: () => draw() });
  async function change(body) {
    if (busy.has(job.id)) return;
    busy.add(job.id);
    st.saving = true; st.error = ''; st.bad = {}; asked++;
    el.querySelectorAll?.('button').forEach(b => { if (b.type === 'submit') b.disabled = true; });
    const error = await save(body).finally(() => { busy.delete(job.id); st.saving = false; });
    if (!el.isConnected) return;
    if (error && mustChoose(j, st)) return focus('#mk-choose');
    if (error) {
      const box = Object.keys(st.bad ?? {})[0];
      st.error = box ? '' : error; draw(); focus(box ? '#mk-' + box : '.err[tabindex]');
      return load();
    }
    Object.assign(st, { panel: '', typed: {}, bad: {} });
    draw(); focus('[data-a="change"]');
    el.querySelector('#mk-pics')?.scrollIntoView?.({ block: 'start' }); // the new pictures come before the yes
    return load();
  }
  // each arrow key is a change, so the last chosen look wins
  async function look(id) {
    st.look = id;
    if (busy.has(job.id)) return;
    busy.add(job.id);
    st.saving = true; st.error = ''; asked++;
    pics = { state: 'slow' }; paint();
    let want;
    try {
      do { want = st.look; st.error = await save({ look: want }); } while (!st.error && st.look !== want);
    } finally { busy.delete(job.id); st.saving = false; delete st.look; }
    if (!el.isConnected) return;
    draw();
    return load();
  }
  // an action that ends or moves the job
  async function send(path, body) {
    if (busy.has(job.id)) return {};
    busy.add(job.id);
    let r;
    try { r = await ctx.act(path, body); } finally { busy.delete(job.id); }
    if (!r.error) { delete S.jobs[job.id]; return r; }
    st.error = r.error;
    if (!el.isConnected) return r;
    const now = await ctx.api(`${API}jobs/${encodeURIComponent(n)}`); // it may have changed since it was drawn
    if (!el.isConnected) return r;
    if (!now.error || now.id) j = now;
    draw(); focus('.err[tabindex]'); load();
    return r;
  }
  const savePictures = shown => ['laptop', 'phone'].forEach(w => files.save(shown[w], fileName(j, w)));
  const open = (panel, sel) => { st.panel = panel; st.error = ''; draw(); focus(sel); };

  el.onclick = async e => {
    const t = e.target.closest('[data-a]');
    if (!t || t.disabled) return;
    const { a, v } = t.dataset;
    if (a === 'again') return load();
    if (a === 'big') {
      const d = el.querySelector('#mk-big'), img = d.querySelector('img');
      img.src = pics[v]; img.alt = t.querySelector('img').alt;
      d.onclose = () => focus(`[data-a="big"][data-v="${v}"]`);
      return d.showModal();
    }
    if (a === 'closebig') return el.querySelector('#mk-big').close();
    if (a === 'change') { st.base = j.version; return open('edit', '#mk-heading'); }
    if (a === 'newer') { st.typed = {}; st.bad = {}; st.base = j.version; draw(); return focus('#mk-heading'); }
    if (a === 'mine') { st.base = j.version; draw(); return focus('#mk-heading'); }
    if (a === 'later') return open('later', '#wd');
    if (a === 'back') { const was = st.panel; st.typed = {}; st.bad = {}; return open('', `[data-a="${was === 'later' ? 'later' : 'change'}"]`); }
    if (a === 'approve') {
      const shown = pics;
      if (shown.state !== 'ok' || st.saving) return;
      const byHand = j.byHand, r = await send(`${url}/approve`, approveBody(j, st, shown.made));
      if (byHand && r.ok) savePictures(shown);
      return;
    }
    if (a === 'save') { if (pics.state === 'ok') savePictures(pics); return; }
    if (a === 'sentbyhand') return send(`${url}/sent-by-hand`, {});
    if (a === 'settle') return send(`${url}/settle`, { sent: v === 'yes' });
    if (a === 'skip') return P.ask({
      title: 'Why skip this one?', yes: 'Skip',
      body: SKIPS.map(([val, words], i) => `<label class="ck"><input type="radio" name="why" value="${val}"${i ? '' : ' checked'}><span>${words}</span></label>`).join(''),
      onYes: async form => (await send(`${url}/skip`, { reason: form.querySelector('[name="why"]:checked').value })).error,
    });
  };
  el.oninput = e => {
    const { id, value } = e.target;
    if (id === 'wd') st.date = value;
    else if (id === 'wt') st.time = value;
    else if (KEYS.includes(id?.slice(3))) (st.typed ??= {})[id.slice(3)] = value;
  };
  el.onchange = e => {
    const { id, name, value } = e.target;
    if (name === 'mk-look') return look(value);
    if (id === 'mk-to') { st.contactId = Number(value); draw(); }
  };
  el.onsubmit = e => {
    e.preventDefault();
    if (st.panel === 'later') {
      const date = el.querySelector('#wd').value, time = el.querySelector('#wt').value;
      const ok = date > india(Date.now());
      P.fieldError(el, 'wd', ok ? '' : 'Choose a day after today.');
      if (ok) return send(`steps/${encodeURIComponent(n)}/move`, { dueAt: P.toTime(date, time || '00:00'), when: time ? 'at' : 'day' });
      return;
    }
    st.bad = check({ ...current(j), ...st.typed });
    const wrong = Object.keys(st.bad)[0];
    if (wrong) { draw(); return focus('#mk-' + wrong); }
    const body = changes(j, st.typed ?? {});
    if (!Object.keys(body).length) { st.typed = {}; return open('', '[data-a="change"]'); }
    if (mustChoose(j, st)) return focus('#mk-choose');
    return change(j.version === undefined ? body : { ...body, version: st.base ?? j.version });
  };
  draw(); ask.watch();
  load(); // not awaited: an action ends when the next job shows, not when its pictures are made
}

// ---------- Samples ----------
async function samples(el, ctx) {
  const P = ctx.parts, stop = P.waiting(el), r = await ctx.api(API + 'samples');
  stop();
  if (!el.isConnected) return;
  el.innerHTML = r.error ? P.wrong(r.error) : `<p class="s" id="mk-saved" role="status"></p>${samplesHtml(P, r.rows)}`;
  el.onclick = async e => {
    const t = e.target.closest('[data-a]');
    if (!t || t.disabled) return;
    if (t.dataset.a === 'again') return samples(el, ctx);
    t.disabled = true;
    const out = await ctx.api(`${API}samples/${encodeURIComponent(t.dataset.v)}/export`, {});
    t.disabled = false;
    if (out.error) return P.toast(out.error);
    P.toast(out.said);
    el.querySelector('#mk-saved').textContent = `${out.said} in ${out.folder}`; // stays, so the folder can be found
  };
}

// ---------- settings ----------
async function settings(el, ctx) {
  const P = ctx.parts, stop = P.waiting(el), s = await ctx.api(API + 'settings');
  stop();
  if (!el.isConnected) return;
  el.onclick = e => { if (e.target.closest('[data-a="again"]')) settings(el, ctx); };
  if (s.error) { el.innerHTML = P.wrong(s.error); return; }
  el.innerHTML = settingsHtml(P, s, S.typed);
  el.oninput = e => { if (e.target.id) S.typed[e.target.id] = e.target.value; };
  el.onsubmit = async e => {
    e.preventDefault();
    const form = e.target, button = form.querySelector('[type="submit"]'), wrong = form.querySelector('[data-wrong]');
    if (button.disabled) return;
    const v = Object.fromEntries([...form.querySelectorAll('input, textarea')].map(x => [x.id, x.value]));
    Object.keys(v).forEach(id => P.fieldError(form, id, ''));
    wrong.hidden = true;
    const bad = settingsCheck(v);
    if (bad) return P.fieldError(form, bad.id, bad.error);
    button.disabled = true;
    const r = await ctx.api(API + 'settings', settingsBody(v, s.brands));
    button.disabled = false;
    if (!r.error) { S.typed = {}; return P.toast(r.said ?? 'Saved'); }
    wrong.textContent = r.error;
    wrong.hidden = false;
  };
}

export default {
  band: ['sample to look at', 'samples to look at'],
  start: { name: 'Make a sample', choose: 'customer', step: 'sample' },
  views: [{ id: 'samples', name: 'Samples', line: 'What you made, and what was sent', show: samples }],
  work,
  settings: { line: 'The email with a sample', show: settings },
};
