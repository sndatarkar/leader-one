// Prospector's screens: one person, all websites, emails, bringing a list and its settings.
// What a person typed or opened lives in S, not in the page, so drawing again never loses it.
import { CHECKS, COLS, DECISIONS, DETAILS, GROUPS, LABELS, SIGNS, WHY, example, greenOne, importBody, importLabel, mailLine, many, num, readGrid, rowLine, siteJob, stepWords, visibleSheets } from './rules.mjs';

const API = '/api/prospector/';
export const S = { typed: {}, saving: {}, found: {}, copied: {}, tpl: {}, folds: new Set(), stay: null, later: 0, f: {}, shown: 100, tab: 'now', step: {}, bring: null, settings: {}, templates: {}, timer: 0 };
const busy = new Set(); // one change for one person at a time, also through a redraw

const web = u => /^https?:\/\//i.test(u ?? '');
const out = (P, url, words) => (web(url) ? `<a class="lnk" href="${P.esc(url)}" target="_blank" rel="noopener noreferrer">${P.esc(words ?? url)}</a>` : P.esc(words ?? url));
const lang = t => (/[\u0900-\u097f]/.test(t ?? '') ? ' lang="mr"' : '');
const at = (P, t) => `${P.day(t)}, ${P.time(t)}`;
const entries = o => Object.entries(o);
const cap = s => String(s ?? '').charAt(0).toUpperCase() + String(s ?? '').slice(1);
const red = (P, t) => `<p class="err">${P.icon('Warning')}${P.esc(t)}</p>`;

function retry(el, P, error, again) {
  el.innerHTML = P.wrong(error);
  el.onclick = e => { if (e.target.closest('[data-a="again"]')) { e.stopPropagation(); again(); } };
}

// ---------- what the agent did with an email (pure) ----------
// asked: { comments: newest first, why }. What askHtml draws. In what is kept {{first_name}} stands for the name, because the agent doesn't get it
export function askOf({ comments = [], why } = {}, name = '') {
  const c = comments[0], comment = c?.text ?? '';
  if (c?.state === 'waits') return { state: 'waiting', comment, why };
  if (c?.state === 'working') return { state: 'writing', comment };
  if (c?.state === 'written' && !c.putBack) return { state: 'again', comment, earlier: Object.fromEntries(entries(c.before ?? {}).map(([k, v]) => [k, v.replaceAll('{{first_name}}', name)])) };
  return {};
}
const locked = m => askOf(m?.asked).state === 'writing'; // nobody types in it or approves it meanwhile
// Somebody typed into the text from before, and another one stands there now. Their words stay until they choose. typed.version: of the text that they typed into
const mustChoose = (m, typed) => typed?.id === m?.id && typed?.version !== undefined && m?.version !== undefined && typed.version !== m.version && (typed.subject !== m.subject || typed.body !== m.body);
function chooser(P, m) {
  return `<div class="po" id="pr-choose" tabindex="-1" style="margin:12px 0 18px">${P.msg('warn', 'There is a new version of this email', 'The box still has the words that you typed. Choose which text goes on.')}<div class="say"><p${lang(m.subject)}>${P.esc(m.subject)}</p><p${lang(m.body)}>${P.esc(m.body)}</p></div><div class="fl">${P.btn('Use the new version', { a: 'newer' })}${P.btn('Keep my words', { a: 'mine' })}</div></div>`;
}

// ---------- one person (pure) ----------
function findingsHtml(P, d) {
  const { esc } = P;
  const sign = ([k, words]) => {
    const f = d.findings[k] ?? [];
    return `<div class="f"><p><b>${words}:</b> ${f.length ? esc([...new Set(f.map(x => x.value))].join(', ')) : '<span class="s">Unknown</span>'}</p>${f.map(x => `<div class="say"><p${lang(x.quote)}>${esc(x.quote)}</p><small>${out(P, x.page_url, 'Open page')}</small></div>`).join('')}</div>`;
  };
  return `<h3>What the website shows</h3>${d.target_url ? `<p class="f"><b>Links to, says Semrush:</b> ${out(P, d.target_url)}</p>` : ''}${entries(SIGNS).map(sign).join('')}`;
}

function decideHtml(P, d, typed, green) {
  const { esc, btn, field } = P;
  const v = { group: d.group ?? '', pitch: d.pitch.chosen ? d.pitch.key : '', city: d.city ?? '', note: d.note ?? '', ...typed };
  const found = d.pitch.options.find(o => o[0] === d.pitch.found)?.[1] ?? '';
  return `<h3>Your decision</h3><form novalidate class="po" data-f="decide">`
    + field({ id: 'pr-group', label: 'Group', value: v.group, options: [['', 'Not chosen'], ...entries(GROUPS).map(([k, w]) => [k, `${k}: ${w}`])], help: d.suggestedGroup && !d.group ? `Payment by hand was found, so this may be group ${d.suggestedGroup}.` : undefined })
    + field({ id: 'pr-pitch', label: 'Pitch', value: v.pitch, options: [['', `Automatic: ${found}`], ...d.pitch.options], help: d.pitch.why })
    + field({ id: 'pr-city', label: 'City', value: v.city, more: 'maxlength="60"' })
    + field({ id: 'pr-note', label: 'Note', type: 'textarea', value: v.note, help: 'Emails and phone numbers are taken out of notes.', more: `maxlength="1000"${lang(v.note)}` })
    + `<div class="fl">${['fits', 'maybe', 'no', 'blocked'].map(k => btn(DECISIONS[k], { a: 'decide', v: k, kind: k === 'fits' && green === 'fits' ? 'go' : '', more: `aria-pressed="${d.decision === k}"` })).join('')}</div>`
    + `<p class="s">${esc(d.decision === 'new' ? 'Press Enter to save the note without deciding.' : 'Press your choice again to save changes.')}</p></form>`;
}

function goingHtml(P, g, green) {
  if (g.state === 'queued') return `<div class="fl">${P.btn('Take it back', { a: 'cancel', v: g.id })}</div>`;
  if (g.state === 'unsure') return `<div class="fl">${P.btn('Yes, it was sent', { a: 'settle', v: g.id, kind: green === 'settle' ? 'go' : '' })}${P.btn('No', { a: 'unsettle', v: g.id })}</div>`;
  return '';
}

function repliesHtml(P, d, st, env, green) {
  const { esc, btn, field } = P, blocked = d.decision === 'blocked', halted = d.sequence.state === 'halted';
  let greenUsed = false;
  const list = [...d.replies].sort((a, b) => (b.id === env.first) - (a.id === env.first));
  return `<h3>Replies</h3>` + list.map(r => {
    const a = d.answers.findLast(x => x.reply_id === r.id), ask = !blocked && !r.handled_at && !['auto', 'stop'].includes(r.label), can = d.mail.ready && (d.mail.live ? !r.test : !!r.test);
    let h = `<div class="f"><p class="s">${esc(r.from_email)}, ${esc(at(P, r.received_at))}</p><div class="fl">${r.test ? P.chip('Test') : ''}${Object.hasOwn(LABELS, r.label) ? P.chip(LABELS[r.label], r.label === 'interested' ? 'ok' : r.label === 'stop' ? 'late' : '') : ''}</div><div class="say"><p${lang(r.body)}>${esc(r.body)}</p></div>`;
    if (ask) h += `<div class="fl" role="group" aria-label="What did they mean">${['interested', 'later', 'no'].map(k => btn(LABELS[k], { a: 'label', v: `${r.id}:${k}` })).join('')}</div>`;
    if (!blocked && !halted && !['auto', 'stop'].includes(r.label) && (!a || a.state === 'failed')) {
      if (can) {
        const text = st.ans?.[r.id] ?? a?.body ?? '', go = green === 'answer' && !greenUsed;
        greenUsed ||= go;
        h += `${a ? red(P, a.error) : ''}<form novalidate class="po">${field({ id: 'pr-ans-' + r.id, label: 'Your answer', type: 'textarea', value: text, more: `maxlength="10000" rows="6"${lang(text)}` })}<div class="fl">${btn(d.mail.live ? 'Send answer' : 'Send a test answer', { a: 'answer', v: r.id, kind: go ? 'go' : '' })}</div></form>`;
      } else h += '<p class="s">Answer this one from your mailbox.</p>';
    }
    if (a && a.state !== 'failed') h += `<p class="s">${a.state === 'sent' ? `You answered, ${esc(at(P, a.sent_at))}` : a.state === 'unsure' ? 'Not sure whether this left' : 'Your answer is waiting to be sent'}</p><div class="say"><p${lang(a.body)}>${esc(a.body)}</p></div>${goingHtml(P, a, green)}`;
    return h + '</div>';
  }).join('');
}

function claudeHtml(P, d, open, folded, edit) {
  const { esc, btn } = P, c = open.claude;
  let h = `<p><b>Pitch:</b> ${esc(d.pitch.options.find(o => o[0] === c.pitch)?.[1])}</p><p><b>What it noticed:</b> ${esc(c.insight)}</p>${(c.quotes ?? []).map(q => `<div class="say"><p${lang(q)}>${esc(q)}</p></div>`).join('')}<p>${esc(c.why)}</p>`;
  if (edit && open.status === 'draft' && c.versions?.length) h += `<details data-d="v"${folded('v')}><summary>Two other versions</summary>${c.versions.map((v, i) => `<p><b>${esc(v.subject)}</b></p><div class="say"><p${lang(v.body)}>${esc(v.body)}</p></div>${btn('Use this one', { a: 'version', v: i })}`).join('')}</details>`;
  return `<details data-d="claude"${folded('claude')}><summary>${open.agent ? 'What it is based on' : 'Written by Claude, and why'}</summary><div class="po">${h}</div></details>`;
}

// what was asked about the draft, or why the agent can't have it
function askPart(P, open, c) { const asked = askOf(open.asked, c?.first_name ?? ''); return open.asked.no && !['waiting', 'writing'].includes(asked.state) ? `<p class="s">${P.esc(open.asked.no)}</p>` : P.askHtml(asked); }

// contact details and the emails, only after "Fits"
function contactHtml(P, d, st, env, green) {
  const { esc, btn, field } = P, s = d.sequence, c = d.contact, open = d.emails.find(e => e.id === s.open_id), sent = d.emails.filter(e => e.status === 'sent'), halted = s.state === 'halted';
  const draft = open?.status === 'draft', lock = draft && locked(open), choose = draft && !lock && mustChoose(open, st.mail);
  const folded = k => (env.folds?.has(`${d.id}:${k}`) ? ' open' : ''), go = k => (green === k ? 'go' : '');
  let h = `<h3>Contact details</h3>`;
  if (c) {
    h += `<dl><div><dt>Email</dt><dd>${esc(c.email)}</dd></div><div><dt>Found on</dt><dd>${out(P, c.source_url, String(c.source_url ?? '').replace(/^https?:\/\//, ''))}</dd></div><div><dt>Confirmed</dt><dd>${esc(c.confirmed_by)}, ${esc(P.day(c.found_at))}</dd></div></dl>`;
    const v = { ...c, ...st.details };
    if (!halted) h += `<form novalidate class="po" data-f="details">${DETAILS.map(([k, label, eg, max]) => field({ id: 'pr-' + k, label, value: v[k] ?? '', more: `maxlength="${max}" autocomplete="off" placeholder="For example: ${esc(eg)}"${lang(v[k])}` })).join('')}<div class="fl">${btn('Save details')}</div></form>`;
  }
  const f = env.found;
  if (f && !halted) {
    h += f.found.length ? `<p>Published on their website. Choose the right one:</p>${f.found.map((x, i) => `<div class="set"><div><b>${esc(x.email)}</b><span class="s">${esc(x.where)}, ${out(P, x.page_url, 'open page')}</span></div>${btn('Use this one', { a: 'email', v: i, more: `aria-label="Use ${esc(x.email)}"` })}</div>`).join('')}${f.note ? P.msg('warn', 'The search stopped early.', f.note) : ''}`
      : `<p>${f.hidden ? 'The website hides its email address from programs, so it was left alone.' : 'No email is published in the contact page, about page or footer.'}${f.note ? ' ' + esc(f.note) : ''}</p>`;
  }
  if ((!c || (!sent.length && !open?.copied_at) || s.state === 'bounced') && s.state !== 'expired' && !halted) h += `<div class="fl">${btn(c ? 'Look again' : 'Find published email', { a: 'find', kind: go('find') })}</div>`;
  if (halted) h += P.msg('warn', s.why || 'No more emails go out.', '');
  if (!c && !sent.length) return h;

  // an email that waits to be read or sent comes before the details it was made from
  const details = h, order = email => (open ? email + details : details + email);
  h = '';
  h += `<h3>Email${s.max ? ` (${Number(s.sent)} of ${Number(s.max)} sent)` : ''}</h3>`;
  h += sent.map(e => `<details data-d="s${e.number}"${folded('s' + e.number)}><summary>Email ${Number(e.number)}, sent ${esc(P.day(e.sent_at))}</summary>${e.body ? `<p><b>${esc(e.subject)}</b></p><div class="say"><p${lang(e.body)}>${esc(e.body)}</p></div>` : '<p class="s">The text was deleted.</p>'}</details>`).join('');
  if (halted) return order(h);
  if (s.state === 'replied') h += `<p>They replied, so no more emails go out.</p><div class="fl">${btn('That was a mistake', { a: 'said', v: 'undo' })}</div>`;
  else if (s.state === 'bounced') h += P.msg('warn', 'The email address does not work.', 'Press Look again to choose another one.');
  else if (s.state === 'answer' && d.replies.some(r => !r.test)) h += '<p>They replied, so no more emails of the sequence go out.</p>';
  else if (s.state === 'expired') h += '<p>Six months passed without a reply, so their details were deleted.</p>';
  else if (s.state === 'done') h += '<p>That was the last email for this person.</p>';
  else {
    if (s.due_at) h += `<p>Email ${Number(s.number)} is ${s.due_at > env.now ? `due on ${esc(P.day(s.due_at))}. You can write it now.` : 'due.'}</p>`;
    if (!c) h += '<p>Find their email again to write the next one.</p>';
    else if (!open || (draft && !lock)) {
      const t = env.templates ?? [];
      h += `${field({ id: 'pr-tpl', label: `Template for email ${Number(s.number)}`, value: env.tpl, options: t.length ? t.map(x => [x.id, x.name]) : [['', 'No template for this email yet']] })}<div class="fl">${btn(open ? 'Start again' : 'Write draft', { a: 'draft', kind: go('draft') })}</div>`;
    }
    if (!open) h += `<p class="s">Or let Claude write it for this person. In the Claude app, ask: Write the prospect emails in ${esc(env.name)}.</p><div class="fl">${btn('Copy the request', { a: 'copytext', v: `Write the prospect emails in ${env.name}.` })}</div>`;
    if (draft && (open.agent || lock)) h += `<p class="fl" style="margin:12px 0">${open.agent ? P.writtenByChip(cap(open.agent)) : ''}${lock ? P.chip('Being written again', '', 'Time') : ''}</p>`;
    if (open?.claude) h += claudeHtml(P, d, open, folded, !lock && !choose);
    if (choose) h += chooser(P, open);
    if (draft) {
      const v = { subject: open.subject ?? '', body: open.body ?? '', ...(st.mail?.id === open.id && st.mail) }, shut = lock ? ' readonly' : '';
      h += `<form novalidate class="po" data-f="mail">${field({ id: 'pr-subj', label: 'Subject', value: v.subject, more: `maxlength="300"${lang(v.subject)}${shut}` })}${field({ id: 'pr-body', label: 'Message', type: 'textarea', value: v.body, more: `maxlength="10000" rows="12"${lang(v.body)}${shut}` })}</form>`;
      if (lock) h += '<p class="s" role="status">You can type again when it is done, or after Stop.</p>';
      if (open.asked && !choose) h += `<div data-asked>${askPart(P, open, c)}</div>`;
    }
    const g = open?.going, waiting = ['queued', 'sending', 'unsure'].includes(g?.state);
    if (open?.status === 'approved' && waiting) {
      h += `<p>${g.state === 'unsure' ? 'The app could not tell whether this email left. Look in the Sent folder in Gmail. Is it there?' : g.test ? 'Your test is on its way.' : `Waiting to be sent${d.mail.paused ? '. Sending is paused' : ''}. Emails leave one at a time, Monday to Saturday, 10 am to 6 pm.`}</p>${goingHtml(P, g, green)}`;
    } else if (open?.status === 'approved') {
      if (g?.state === 'failed') h += red(P, g.error);
      else if (g?.test && g.state === 'sent') h += `<p>Test sent to ${esc(d.mail.testAddress)}, ${esc(at(P, g.sent_at))}.</p>`;
      h += `<p><b>${esc(open.subject)}</b></p><p>Approved. ${open.copied_at ? 'Copied, so mark it as sent once it left your mailbox.' : d.mail.ready ? (d.mail.live ? 'Send it from here, or copy it into your own mailbox.' : 'The app is in test mode, so it sends this only to you. To write to the person, copy it into your mailbox.') : 'Copy it, send it from your mailbox, then mark it as sent.'}</p>`;
      const cp = env.copied;
      if (cp) h += `<dl><div><dt>To</dt><dd>${esc(cp.to)} ${btn('Copy', { a: 'copytext', v: cp.to, kind: 'quiet', more: 'aria-label="Copy the address"' })}</dd></div><div><dt>Subject</dt><dd>${esc(cp.subject)} ${btn('Copy', { a: 'copytext', v: cp.subject, kind: 'quiet', more: 'aria-label="Copy the subject"' })}</dd></div></dl>`;
      h += `<div class="acts stay">${d.mail.ready && !open.copied_at ? btn(d.mail.live ? 'Send' : 'Send me a test', { a: 'send', kind: go('send') }) : ''}${btn('Copy email', { a: 'copy', kind: go('copy') })}${btn('Mark as sent', { a: 'sent', kind: go('sent') })}${open.copied_at ? '' : btn('Back to draft', { a: 'back' })}</div><p class="s">Once copied, it counts as written. Make later changes in your mailbox.</p>`;
    }
    if (open) h += `<h3>How it will look</h3><iframe class="paper" id="pr-frame" title="How the email will look" sandbox="" width="100%" height="380"></iframe>`;
    if (draft && !lock && !choose) h += `<div class="acts stay">${btn('Approve', { a: 'approve', kind: go('approve') })}</div>`;
    h += `<p class="s">${Number(d.today)} of ${Number(d.cap)} new people today.</p>`;
  }
  if ((sent.length || open?.copied_at) && !['replied', 'expired', 'answer'].includes(s.state)) h += `<div class="fl">${btn('They replied', { a: 'said', v: 'replied' })}${btn('They said no', { a: 'said', v: 'no' })}</div>`;
  return order(h);
}

// env: now, name, templates, tpl, found, copied, folds, first (the reply to show first)
export function personHtml(P, d, st = {}, env = {}) {
  const { esc, btn } = P, green = greenOne(d), c = d.check, blocked = d.decision === 'blocked', fits = d.decision === 'fits';
  let h = `<div class="ld-find po"><h2 tabindex="-1">${out(P, d.url, d.website)}</h2>`;
  h += `<p class="s">${esc([DECISIONS[d.decision], d.group && `Group ${d.group}`, d.city, d.reviewer && `Reviewed by ${d.reviewer}`].filter(Boolean).join(', '))}</p>`;
  if (blocked) h += P.msg('late', 'Do not contact', 'This person is never written to again.');
  const check = c.status === 'waiting' ? (['no', 'blocked'].includes(d.decision) ? 'Not checked, because it is not a fit.' : 'Waiting to be checked.') : c.status === 'by_hand' ? `Check by hand. ${c.note ?? ''}` : `Checked on ${P.day(c.at)}.`;
  h += `${c.status === 'by_hand' ? P.msg('warn', check, '') : `<p>${esc(check)}</p>`}${c.again && !blocked ? `<div class="fl">${btn('Check again', { a: 'recheck' })}</div>` : ''}`;
  if (d.suggested && d.decision === 'new') h += P.msg('info', 'This looks like a fit.', 'Calendly, prices in rupees and signs of India were all found. Read the proof, then decide.');
  const replies = d.replies.length ? repliesHtml(P, d, st, env, green) : '';
  if (env.first) h += replies;
  if (fits) h += contactHtml(P, d, st, env, green);
  if (!env.first) h += replies;
  h += findingsHtml(P, d);
  if (!blocked) h += decideHtml(P, d, st.decide, green);
  if (!fits && !blocked) h += `<h3>Contact details</h3><p class="s">Choose Fits first. Only then is a published email looked for.</p>`;
  h += `<h3>Delete</h3><p class="s">Removes everything about this person. A coded copy of their email and the website stay, so nobody writes to them again. Backups keep the details for up to 7 more days of use.</p><div class="fl">${btn('Delete this person', { a: 'delete' })}</div>`;
  return h + '</div>';
}

// ---------- doing things to one person ----------
const typedOf = id => (S.typed[id] ??= {});
// Save what is being typed (details and draft) before anything else happens. In the order it was typed
// only: 'mail' from the timer, which never takes a name that is still being typed
export function keep(d, api, P, only) {
  if (only !== 'details') clearTimeout(S.timer);
  const id = d.id;
  return (S.saving[id] = (S.saving[id] ?? Promise.resolve()).then(async () => {
    const t = S.typed[id];
    if (!t) return true;
    for (const key of ['details', 'mail']) {
      const v = t[key];
      if (!v || (only && only !== key)) continue;
      if (key === 'mail' && mustChoose(d.emails.find(e => e.id === v.id), v)) { d.newer = true; return false; } // the page is drawn again, and asks
      const snap = JSON.stringify(v), body = key === 'mail' ? { subject: v.subject, body: v.body } : { ...v };
      const r = await api(API + (key === 'mail' ? `emails/${v.id}/save` : `people/${id}/details`), key === 'mail' && v.version !== undefined ? { ...body, version: v.version } : body);
      if (r.newer) d.newer = true;
      if (r.name !== undefined && t.details) { t.details.first_name = r.name; d.newer = true; } // refused while an email waits: the saved name stands there again, so everything else can go on
      if (r.error) { P.toast(r.error); return false; }
      Object.assign((key === 'mail' ? d.emails.find(e => e.id === v.id) : d.contact) ?? {}, body);
      if (key === 'mail' && r.version !== undefined) { const m = d.emails.find(e => e.id === v.id); if (m) m.version = r.version; }
      if (t[key] && JSON.stringify(t[key]) === snap) delete t[key]; else if (key === 'mail' && t.mail && r.version !== undefined) t.mail.version = r.version; // whoever typed on meanwhile typed into these words
    }
    return true;
  }));
}
// While a mouse button is held nothing is drawn: a click needs the same button where it was pressed and where it was let go
let held = null;
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => { let go; held = { done: new Promise(r => { go = r; }), go }; }, true);
  for (const up of ['pointerup', 'pointercancel']) window.addEventListener(up, () => { const h = held; held = null; if (h) setTimeout(h.go); }, true); // the click itself comes first
}
const letGo = async () => { while (held) await held.done; };
if (typeof window !== 'undefined') window.addEventListener('beforeunload', e => {
  if (Object.values(S.typed).some(t => t.mail || t.details || t.decide || Object.values(t.ans ?? {}).some(Boolean)) || Object.keys(S.settings).length || Object.keys(S.templates).length) e.preventDefault();
});

const copyText = async (P, v) => { try { await navigator.clipboard.writeText(v); P.toast('Copied'); } catch { P.toast('It was not copied. Mark the words and copy them.'); } };

// Draws one person into el and answers their buttons. o: first, approved(d), leave(choice), stay()
export async function openPerson(el, id, ctx, o = {}) {
  const P = ctx.parts, gone = () => !el.isConnected;
  const stop = P.waiting(el), d = await ctx.api(API + 'people/' + encodeURIComponent(id));
  stop();
  if (gone()) return;
  if (d.error) return retry(el, P, d.error, () => openPerson(el, id, ctx, o));
  const again = () => openPerson(el, id, ctx, o);
  const open = () => d.emails.find(e => e.id === d.sequence.open_id);
  let templates = [];
  if (d.decision === 'fits' && d.contact && d.sequence.state !== 'halted' && (!open() || open().status === 'draft')) {
    const s = await ctx.api(API + 'settings');
    if (gone()) return;
    templates = (s.templates ?? []).filter(t => t.number === d.sequence.number);
  }
  const st = typedOf(d.id);
  // words typed for an email or an address that is gone
  if (st.mail && (st.mail.id !== d.sequence.open_id || open()?.status !== 'draft')) delete st.mail;
  if (!d.contact) delete st.details;

  let asked = 0, previewTimer;
  const preview = async () => {
    const m = open();
    if (!m || !el.querySelector('#pr-frame')) return;
    const n = ++asked, r = await ctx.api(`${API}emails/${m.id}/preview`, { body: st.mail?.body ?? m.body ?? '' });
    const frame = el.querySelector('#pr-frame');
    if (n !== asked || !el.isConnected || !r.html || !frame) return;
    frame.srcdoc = r.html.replace('margin:0;padding:0;', 'margin:0;padding:0 20px;');
  };
  const comments = '/api/base/agents/comments';
  const draw = () => {
    const asking = el.querySelector('#askc-t')?.value; // what somebody is asking for stays, whatever is drawn again around it
    el.innerHTML = personHtml(P, d, st, { first: o.first, now: Date.now(), name: ctx.name, templates, tpl: S.tpl[d.id], found: S.found[d.id], copied: S.copied[d.id], folds: S.folds });
    preview();
    bindAsk(asking);
  };
  const bindAsk = asking => {
    const m = open(), id = m?.asked?.comments[0]?.id;
    if (!m?.asked) return;
    P.askOn(el, {
      send: async text => (await kept() ? ctx.act(comments, { tool: 'prospector', ref: `e${m.id}`, text }) : { error: 'Your words are not saved yet.' }), // it starts from the words that stand there
      back: () => ctx.act(`${comments}/${id}/back`),
      stop: () => ctx.act(`${comments}/${id}/back`), // what the run saves after this is refused
      earlier: async () => { if (await kept()) { const r = await ctx.act(`${comments}/${id}/earlier`); if (r?.error) P.toast(r.error); } },
    });
    if (asking && !locked(m)) { el.querySelector('[data-ask="open"]')?.click(); const box = el.querySelector('#askc-t'); if (box) box.value = asking; }
  };

  // one thing at a time, with the buttons off while it runs
  const run = async work => {
    if (busy.has(d.id)) return;
    busy.add(d.id);
    const at = globalThis.document?.activeElement, off = [...el.querySelectorAll('button:not([disabled])')];
    off.forEach(b => { b.disabled = true; });
    try { return await work(); } finally { off.forEach(b => { b.disabled = false; }); if (at?.isConnected && document.activeElement === document.body) at.focus(); busy.delete(d.id); }
  };
  const act = (path, body) => ctx.act(API + path, body);
  // Another text stands there now: it is shown, and words somebody typed stay in the box until they choose
  const renew = async words => {
    const inside = el.contains(document.activeElement);
    await again();
    if (!el.isConnected) return;
    const to = el.querySelector('#pr-choose');
    if (to) to.scrollIntoView({ block: 'nearest' });
    if (to || inside) (to ?? el.querySelector('.askc button') ?? el.querySelector('h2'))?.focus({ preventScroll: true });
    if (words) P.toast(to ? 'There is a new version. Your words are still in the box' : words);
  };
  const kept = async only => { const name = d.contact?.first_name, ok = await keep(d, ctx.api, P, only); if (ok && only === 'details' && name !== d.contact?.first_name && !gone()) await askedAnew(); if (only) await letGo(); if (d.newer && !gone() && !(only && busy.has(d.id))) { d.newer = false; await renew(); } return ok; };
  // The same email, with what is said under it now. Words, cursor and focus stay
  const put = asked => {
    const m = open(), inside = el.contains(document.activeElement) && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName), at = document.activeElement?.id, start = document.activeElement?.selectionStart;
    m.asked = asked;
    draw();
    const back = at && el.querySelector('#' + CSS.escape(at));
    if (back) { back.focus({ preventScroll: true }); if (start != null && !back.readOnly) try { back.setSelectionRange(start, start); } catch { /* not a box with a cursor */ } } else if (inside) (el.querySelector('.askc button') ?? el.querySelector('h2'))?.focus({ preventScroll: true });
  };
  // Another first name can change whether the agent may have this email. Only that part is drawn again
  const askedAnew = async () => { const m = open(), r = m?.asked && await ctx.api(`${API}people/${d.id}`), now = r?.emails?.find(e => e.id === m.id)?.asked; await letGo(); if (!now || gone() || turn !== el.turn || open() !== m) return;
    const part = el.querySelector('[data-asked]'), inside = part?.contains(document.activeElement), asking = part?.querySelector('#askc-t')?.value; if (!part || (now.no === m.asked.no && part.querySelector('form'))) return;
    m.asked = now; part.innerHTML = askPart(P, m, d.contact); bindAsk(asking); if (inside) (part.querySelector('textarea, button') ?? el.querySelector('h2'))?.focus({ preventScroll: true });
  };
  // While a comment waits or is worked on, the page looks by itself what became of it. It asks for the comment and not for the person, because opening an email is counted
  const turn = el.turn = (el.turn ?? 0) + 1;
  const watch = () => setTimeout(async () => {
    const m = open(), was = askOf(m?.asked);
    if (gone() || turn !== el.turn || !['waiting', 'writing'].includes(was.state)) return;
    const r = await ctx.api(`${comments}?tool=prospector&ref=e${m.id}`);
    await letGo();
    if (gone() || turn !== el.turn) return;
    const now = r.error ? was : askOf(r);
    if (now.state === 'again' || (was.state === 'writing' && now.state !== 'writing')) return renew(now.state === 'again' ? 'The email was written again' : '');
    if (now.state !== was.state || now.comment !== was.comment || (now.why !== was.why && !m.asked.no)) {
      put({ ...r, no: m.asked.no, why: m.asked.no ?? r.why });
    }
    watch();
  }, 3000);
  // something that takes the person out of the list: gone first, back when refused
  const leaving = async (path, body) => {
    const typed = S.typed[d.id];
    o.leave?.(); delete S.typed[d.id];
    const r = await act(path, body);
    if (r.error) { o.stay?.(); S.typed[d.id] = typed; }
    return r;
  };
  const decide = choice => run(async () => {
    if (choice !== 'blocked' && !await kept()) return;
    const v = sel => el.querySelector(sel)?.value ?? '';
    const body = { decision: choice, group: v('#pr-group'), pitch: v('#pr-pitch'), city: v('#pr-city'), note: v('#pr-note') };
    const send = async more => {
      const typed = st.decide, stays = choice === 'fits' || choice === d.decision;
      delete st.decide;
      if (!stays) o.leave?.(choice);
      const r = await act(`people/${d.id}/decide`, { ...body, ...more });
      if (r.error) { st.decide = typed; if (!stays) o.stay?.(); }
      return r;
    };
    if (choice === 'blocked') return P.ask({ title: `Never contact ${d.website}?`, body: '<p>Saved details are deleted. This can\'t be undone.</p>', yes: 'Do not contact', kind: 'bad', onYes: async () => (await send()).error });
    const r = await send();
    if (r.confirm) {
      P.toast('');
      P.ask({ title: 'Delete the saved details?', body: `<p>${P.esc(r.error)} This can't be undone.</p>`, yes: 'Delete and save', kind: 'bad', onYes: async () => (await send({ removeDetails: true })).error });
    }
  });

  el.addEventListener?.('toggle', e => { const k = e.target.dataset?.d; if (k) e.target.open ? S.folds.add(`${d.id}:${k}`) : S.folds.delete(`${d.id}:${k}`); }, true);
  el.oninput = el.onchange = e => {
    const { id: box, value } = e.target;
    if (!box?.startsWith('pr-')) return;
    const key = box.slice(3);
    if (['group', 'pitch', 'city', 'note'].includes(key)) st.decide = { ...st.decide, [key]: value };
    else if (key === 'tpl') S.tpl[d.id] = value;
    else if (key.startsWith('ans-')) (st.ans ??= {})[key.slice(4)] = value;
    else if (DETAILS.some(([k]) => k === key)) st.details = Object.fromEntries(DETAILS.map(([k]) => [k, el.querySelector('#pr-' + k).value]));
    else if (key === 'subj' || key === 'body') {
      const from = st.mail?.version ?? open()?.version, next = { id: d.sequence.open_id, ...(from !== undefined && { version: from }), subject: el.querySelector('#pr-subj').value, body: el.querySelector('#pr-body').value };
      if (st.mail?.subject === next.subject && st.mail?.body === next.body) return; // change comes after input
      st.mail = next;
      clearTimeout(S.timer); clearTimeout(previewTimer);
      S.timer = setTimeout(() => kept('mail'), 700);
      previewTimer = setTimeout(preview, 700);
    }
  };
  P.onLeave(el, e => { if (st.details && DETAILS.some(([k]) => 'pr-' + k === e.target?.id)) kept('details'); });
  el.onsubmit = e => {
    e.preventDefault(); // Enter must never send
    const form = e.target.dataset.f;
    if (form === 'decide') decide(d.decision);
    if (form === 'details') run(async () => { if (await kept()) { P.toast('Saved'); await again(); } });
  };
  el.onclick = async e => {
    const t = e.target.closest('[data-a]');
    if (!t || t.disabled) return;
    const { a, v } = t.dataset, m = open();
    if (a === 'copytext') return copyText(P, v);
    if (a === 'decide') return decide(v);
    if (a === 'newer') { delete st.mail; draw(); return el.querySelector('#pr-body')?.focus(); }
    if (a === 'mine') { st.mail.version = m.version; draw(); el.querySelector('#pr-body')?.focus(); return kept(); }
    if (a === 'version') {
      const x = m.claude.versions[v];
      st.mail = { id: m.id, ...(m.version !== undefined && { version: m.version }), subject: x.subject, body: x.body };
      draw(); el.querySelector('#pr-subj')?.focus(); P.toast('Version changed');
      return kept();
    }
    if (a === 'delete') return P.ask({
      title: `Delete everything about ${d.website}?`, body: '<p>This can\'t be undone, and nobody can write to them again.</p>', yes: 'Delete for good', kind: 'bad',
      onYes: () => run(async () => (await leaving(`people/${d.id}/delete`, { sure: true })).error),
    });
    if (a === 'said' && v === 'no') return P.ask({
      title: 'Add this person to the do-not-contact list?', body: '<p>Their details are deleted. This can\'t be undone.</p>', yes: 'They said no', kind: 'bad',
      onYes: () => run(async () => (await leaving(`people/${d.id}/reply`, { said: 'no' })).error),
    });
    if (a === 'label') {
      const [rid, label] = v.split(':'), real = !d.replies.find(r => r.id === Number(rid))?.test;
      if (label === 'no' && real) return P.ask({
        title: 'Add this person to the do-not-contact list?', body: '<p>Their details are deleted. This can\'t be undone.</p>', yes: 'Not interested', kind: 'bad',
        onYes: () => run(async () => (await leaving(`replies/${rid}/label`, { label })).error),
      });
      return run(async () => { if (await kept()) await act(`replies/${rid}/label`, { label }); });
    }
    return run(async () => {
      if (a === 'find') {
        t.textContent = 'Reading their website, about 30 seconds';
        const r = await ctx.api(`${API}people/${d.id}/find-email`, {});
        if (r.error) { t.textContent = d.contact ? 'Look again' : 'Find published email'; return P.toast(r.error); }
        S.found[d.id] = r;
        if (!gone() && await kept()) { await again(); if (document.activeElement === document.body) el.querySelector('[data-a="email"],[data-a="find"]')?.focus(); }
        return;
      }
      if (!await kept()) return;
      if (a === 'recheck') return act(`people/${d.id}/recheck`);
      if (a === 'email') {
        const found = S.found[d.id];
        delete S.found[d.id];
        const r = await act(`people/${d.id}/email`, { email: found.found[v].email });
        if (r.error) S.found[d.id] = found;
        return;
      }
      if (a === 'draft') return act(`people/${d.id}/draft`, { template: el.querySelector('#pr-tpl').value, ...(m && { version: m.version }) });
      if (a === 'said') return act(`people/${d.id}/reply`, { said: v });
      if (a === 'approve') {
        const r = await act(`emails/${m.id}/approve`, { subject: m.subject ?? '', body: m.body ?? '', version: m.version });
        if (r.version !== undefined) m.version = r.version;
        if (r.newer && !gone()) await renew();
        if (!r.error) o.approved ? o.approved(d) : document.querySelector('.ld-find .btn.go')?.focus(); // the step after it is higher on the page
        return;
      }
      if (a === 'back') return act(`emails/${m.id}/back`);
      if (a === 'sent') return act(`emails/${m.id}/sent`);
      if (a === 'cancel') return act(`outbox/${v}/cancel`);
      if (a === 'settle' || a === 'unsettle') return act(`outbox/${v}/settle`, { sent: a === 'settle' });
      if (a === 'send') {
        if (d.mail.live) return P.ask({
          title: `Send this email to ${d.contact.email}?`, yes: 'Send',
          onYes: async () => { S.later = d.id; const r = await act(`emails/${m.id}/send`, { live: true, version: m.version }); if (r.changed || r.newer) await again(); return r.error; },
        });
        S.later = d.id; // the email has usually left a few seconds after Undo is over
        const r = await act(`emails/${m.id}/send`, { live: false, version: m.version });
        if (r.changed || r.newer) await again();
        return;
      }
      if (a === 'answer') {
        const body = el.querySelector('#pr-ans-' + v).value;
        if (!body.trim()) return P.fieldError(el, 'pr-ans-' + v, 'Write your answer first.');
        const answer = async () => {
          const had = st.ans;
          delete st.ans; S.later = d.id;
          const r = await act(`replies/${v}/answer`, { body });
          if (r.error) st.ans = had;
          return r.error;
        };
        if (d.mail.live) return P.ask({ title: 'Send this answer?', yes: 'Send answer', onYes: answer });
        return answer();
      }
      if (a === 'copy') {
        const r = await ctx.api(`${API}emails/${m.id}/copy`, {});
        if (r.error) return P.toast(r.error);
        let ok = true;
        try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([r.html], { type: 'text/html' }), 'text/plain': new Blob([r.text], { type: 'text/plain' }) })]); }
        catch { try { await navigator.clipboard.writeText(r.text); } catch { ok = false; } }
        S.copied[d.id] = r;
        P.toast(ok ? 'Email copied. Paste it in a new message.' : "The browser didn't allow copying. Click on the page and try again.");
        if (!gone()) await again();
      }
    });
  };
  draw(); watch();
  if (st.mail && !locked(open()) && !mustChoose(open(), st.mail)) { clearTimeout(S.timer); S.timer = setTimeout(() => !gone() && kept('mail'), 1000); } // what could not be saved while it was written again
  if (S.later === d.id) {
    S.later = 0;
    setTimeout(() => { const t = S.typed[d.id]; if (!gone() && !t?.mail && !t?.details && !el.contains(document.activeElement)) again(); }, 16_000);
  }
}

// ---------- the board ----------
export async function list(ctx) {
  const r = await ctx.api(API + 'people?decision=new');
  if (r.error) return { jobs: [], error: r.error };
  const jobs = r.rows.map(siteJob);
  // The one being worked on stays after it left the list, because the email or the answer comes next
  const open = ctx.here().sub;
  if (open && S.stay && open !== S.stay.id) S.stay = null;
  if (S.stay && !jobs.some(j => j.id === S.stay.id)) {
    const today = S.stay.id.startsWith('reply-') ? await ctx.api('today') : null;
    if (!today?.jobs?.some(j => j.id === S.stay.id)) jobs.push({ ...S.stay, group: 'folded', folded: 'Open now', approve: false, dueAt: undefined });
  }
  return { jobs, total: r.total };
}

// The drafts to read, or the emails that may not have arrived: one person after the other
async function queue(el, job, ctx) {
  const P = ctx.parts, stop = P.waiting(el), r = await ctx.api(API + 'emails?tab=now');
  stop();
  if (!el.isConnected) return;
  if (r.error) return retry(el, P, r.error, () => queue(el, job, ctx));
  const rows = r.rows.filter(x => x.state === (job.id === 'drafts' ? 'draft' : 'unsure')), was = S.step[job.id] ?? { i: 0 };
  if (!rows.length) { el.innerHTML = `<h2 tabindex="-1">${P.esc(job.title)}</h2><p>Nothing is left here.</p>`; return; }
  const found = rows.findIndex(x => x.id === was.id), i = found < 0 ? Math.min(was.i, rows.length - 1) : found, id = rows[i].id;
  S.step[job.id] = { id, i };
  el.innerHTML = `<div class="fl"${rows.length < 2 ? ' hidden' : ''}><p>${i + 1} of ${rows.length}</p>${i ? P.btn('Previous', { a: 'step', v: -1 }) : ''}${i < rows.length - 1 ? P.btn('Next', { a: 'step', v: 1 }) : ''}</div><div></div>`;
  const [bar, box] = el.children;
  bar.onclick = e => {
    const t = e.target.closest('[data-a="step"]');
    if (!t) return;
    const n = i + Number(t.dataset.v);
    S.step[job.id] = { id: rows[n].id, i: n };
    queue(el, job, ctx);
  };
  // sending is a step of its own, so the person stays open after the approval. Not in "Start the day", where the next thing comes by itself
  await openPerson(box, id, ctx, { approved: d => { const at = ctx.here(); if (at.page === 'today' && /^start(\/|$)/.test(at.sub)) return; S.stay = { id: 'site-' + d.id, tool: 'prospector', title: d.website, line: 'Approved' }; ctx.go('/prospector/site-' + d.id); } });
}

export async function work(el, job, ctx) {
  el.dataset.kept = ''; // the words live in S, so the list may be drawn again each minute
  if (job.id === 'drafts' || job.id === 'problems') return queue(el, job, ctx);
  const [, kind, id, reply] = job.id.match(/^(site|reply)-(\d+)(?:-(\d+))?$/);
  S.stay = job;
  await openPerson(el, Number(id), ctx, { first: kind === 'reply' ? Number(reply) : 0, leave: () => { S.stay = null; }, stay: () => { S.stay = job; } });
}

// ---------- all websites ----------
export const rowsHtml = (P, rows, filtered) => (rows.length ? rows.map(r => P.row({ href: `/prospector/all/${Number(r.id)}`, mark: r.group, title: r.website, line: rowLine(r), current: false })).join('')
  : P.empty('hello', filtered ? 'No websites match' : 'No websites yet', filtered ? 'Try fewer filters.' : 'Bring a Semrush export to start.', filtered ? '' : P.btn('Bring a list', { href: '/prospector/bring' })));

export function filtersHtml(P, f, j = {}) {
  const s = (key, label, any, opts) => P.field({ id: 'pr-f-' + key, label, value: f[key] ?? '', options: [['', any], ...opts] });
  return P.field({ id: 'pr-f-q', label: 'Find a website', type: 'search', value: f.q ?? '' })
    + `<div class="fr">${s('decision', 'Decision', 'Any decision', entries(DECISIONS).map(([k, w]) => [k, j.counts ? `${w} (${j.counts[k]})` : w]))}${s('group', 'Group', 'Any group', entries(GROUPS).map(([k, w]) => [k, `${k}: ${w}`]))}${s('city', 'City', 'Any city', (j.cities ?? []).map(c => [c, c]))}${s('reviewer', 'Reviewer', 'Any reviewer', (j.reviewers ?? []).map(r => [r.id, r.name]))}${s('check', 'Website check', 'Any check', entries(CHECKS))}</div>`;
}
export const findQuery = (f, offset = 0) => {
  const q = new URLSearchParams();
  for (const k of ['q', 'decision', 'group', 'city', 'reviewer', 'check']) if (f[k]) q.set(k, String(f[k]).trim());
  if (offset) q.set('offset', offset);
  return q.size ? '?' + q : '';
};

// One person, opened from a page. After Maybe or Not a fit the next one opens; another end of it goes back to the page
function onPage(page, el, id, ctx) {
  const list = `/prospector/${page}`;
  let back;
  return openPerson(el, id, ctx, {
    leave: choice => { back = ctx.instead(((choice === 'maybe' || choice === 'no') && el.closest('.pane')?.querySelector('#pane-next')?.getAttribute('href')) || list); },
    stay: () => back?.(),
  });
}

async function allPage(el, ctx, id) {
  const P = ctx.parts, { btn } = P;
  el.dataset.kept = '';
  if (id) return onPage('all', el, id, ctx);
  el.innerHTML = `<div class="po ld"><form novalidate id="pr-filters">${filtersHtml(P, S.f)}</form><div class="fl"><p class="s" role="status" id="pr-count"></p><span id="pr-checks"></span></div><div id="pr-rows"></div><div id="pr-more" class="fl"></div></div>`;
  const q = sel => el.querySelector(sel);
  let asked = 0, timer, poll, rows = [], total = 0, checks = { on: true, waiting: 0 };
  const paint = () => {
    q('#pr-rows').innerHTML = rowsHtml(P, rows, !!findQuery(S.f));
    q('#pr-more').innerHTML = rows.length < total ? btn('Show more', { a: 'more' }) : '';
  };
  const load = async (more, quiet) => {
    clearTimeout(poll);
    const n = ++asked, stop = more || quiet ? () => {} : P.waiting(q('#pr-rows'));
    let got = more ? rows : [], r;
    do {
      r = await ctx.api(`${API}people${findQuery(S.f, got.length)}`);
      if (n !== asked || !el.isConnected) return stop();
      if (r.error) { stop(); return P.toast(r.error); }
      got = [...got, ...r.rows];
    } while (r.rows.length && got.length < Math.min(S.shown, r.total));
    stop();
    rows = got; total = r.total; checks = r.checks;
    // only the choices change, so what someone is typing stays
    const fresh = document.createElement('div');
    fresh.innerHTML = filtersHtml(P, S.f, r);
    for (const k of ['decision', 'city', 'reviewer']) {
      const box = q('#pr-f-' + k), now = fresh.querySelector('#pr-f-' + k);
      if (box && now && box.innerHTML !== now.innerHTML) box.innerHTML = now.innerHTML;
    }
    q('#pr-count').textContent = `${many(total, 'website')}${checks.waiting ? `, ${num(checks.waiting)} waiting to be checked` : ''}${rows.length < total ? `, ${num(rows.length)} shown` : ''}`;
    q('#pr-checks').innerHTML = checks.waiting || !checks.on ? btn(checks.on ? 'Pause checks' : 'Resume checks', { a: 'checks' }) : '';
    paint();
    if (checks.on && checks.waiting && rows.length <= 100) poll = setTimeout(() => el.isConnected && load(false, true), 20_000);
  };
  q('#pr-filters').onsubmit = e => e.preventDefault();
  q('#pr-filters').oninput = q('#pr-filters').onchange = e => {
    const id = e.target.id;
    if (!id?.startsWith('pr-f-')) return;
    const key = id.slice(5);
    if ((S.f[key] ?? '') === e.target.value) return;
    S.f[key] = e.target.value; S.shown = 100;
    clearTimeout(timer);
    timer = setTimeout(load, key === 'q' ? 250 : 0);
  };
  q('#pr-more').onclick = async e => { if (e.target.closest('[data-a="more"]')) { const had = rows.length; S.shown = had + 100; await load(true); el.querySelectorAll('a.row')[had]?.focus(); } };
  q('#pr-checks').onclick = async e => {
    const t = e.target.closest('[data-a="checks"]');
    if (!t || t.disabled) return;
    t.disabled = true;
    await ctx.act(API + 'checks', { on: !checks.on });
    t.disabled = false;
  };
  await load();
}

// ---------- emails ----------
const TABS = { now: ['To do', 'Nothing to do now. People show here once you choose Fits and save their email.'], later: ['Later', 'No email is waiting for its day.'], done: ['Finished', 'Nobody is finished yet.'] };
export function emailsHtml(P, j, m, tab, owner) {
  const { esc, btn } = P;
  const pause = !m.ready ? '' : !m.paused ? btn('Pause sending', { a: 'pause' }) : owner ? btn('Resume sending', { a: 'resume' }) : '<span class="s">Only the owner can resume sending.</span>';
  const rows = j.rows.map(r => P.row({ href: `/prospector/emails/${Number(r.id)}`, mark: P.nth(Math.min(r.number, r.max)), current: false, title: r.website, line: `${r.group ? `Group ${r.group}` : 'Group not chosen'}. Email ${Math.min(r.number, r.max)} of ${r.max}. ${stepWords(r, P.day)}` })).join('');
  return `<p>${esc(j.today)} of ${esc(j.cap)} new people today</p>${m.paused || m.live ? P.msg('warn', mailLine(m), '') : `<p role="status">${esc(mailLine(m))}</p>`}${m.problem ? P.msg('late', 'The mailbox has a problem', m.problem) : ''}<div class="fl">${pause}${btn('Sending settings', { href: owner ? '/settings/prospector' : '/prospector/settings' })}</div>`
    + `<div class="fl" role="group" aria-label="Which emails">${entries(TABS).map(([k, [w]]) => btn(j.counts[k] ? `${w} ${j.counts[k]}` : w, { a: 'tab', v: k, more: `aria-pressed="${k === tab}"` })).join('')}</div>${rows || `<p class="s">${TABS[tab][1]}</p>`}`;
}
async function emailsPage(el, ctx, id) {
  const P = ctx.parts;
  el.dataset.kept = '';
  if (id) return onPage('emails', el, id, ctx);
  const tab = S.tab, stop = P.waiting(el), [j, m] = await Promise.all([ctx.api(API + 'emails?tab=' + tab), ctx.api(API + 'mail')]);
  stop();
  if (!el.isConnected || tab !== S.tab) return;
  if (j.error || m.error) return retry(el, P, j.error || m.error, () => emailsPage(el, ctx));
  el.innerHTML = `<div class="po">${emailsHtml(P, j, m, tab, ctx.owner)}</div>`;
  el.onclick = async e => {
    const t = e.target.closest('[data-a]');
    if (!t || t.disabled) return;
    const { a, v } = t.dataset;
    if (a === 'tab') { S.tab = v; await emailsPage(el, ctx); el.querySelector(`[data-a="tab"][data-v="${v}"]`)?.focus(); }
    if (a === 'pause' || a === 'resume') { t.disabled = true; await ctx.act(API + 'mail/' + a, {}); t.disabled = false; }
  };
}

// ---------- bring a list ----------
export function colsHtml(P, b) {
  return COLS.map(([k, label, hint]) => P.field({ id: 'pr-col-' + k, label: hint ? `${label} (${hint})` : label, value: typeof b.col[k] === 'string' ? 'all:' + b.col[k] : b.col[k],
    options: [[-1, k === 'site' ? 'Choose a column' : 'Not in this file'], ...b.head.map((h, i) => [i, h || 'Column ' + (i + 1)]), ...(k === 'status' ? ['Maybe', 'Not a fit'].map(x => ['all:' + x, `${x}, for the whole sheet`]) : [])],
    help: example(b.grid, b.col[k], k) || undefined })).join('');
}
export function planHtml(P, r, noTarget) {
  const { esc } = P, ex = k => (r.examples[k] ?? []).map(esc).join('<br>');
  const line = (name, n, k) => `<tr><th scope="row">${name}</th><td class="r n">${num(n)}</td><td>${ex(k)}</td></tr>`;
  return (noTarget ? P.msg('warn', 'This file has no page they link to.', 'The app can\'t tell yet who has their own Calendly page. Every website is kept until it is checked.') : '')
    + `<div class="scroll"><table class="dt"><thead><tr><th>Rows</th><th class="r">Count</th><th>Examples</th></tr></thead><tbody>${line('New websites', r.added, 'added')}${entries(WHY).filter(([k]) => r.skipped[k]).map(([k, w]) => line('Skipped: ' + w, r.skipped[k], k)).join('')}</tbody></table></div>`
    + (r.decided ? `<p>Decisions kept from the file: ${num(r.decided.maybe)} Maybe, ${num(r.decided.no)} Not a fit.</p>` : '')
    + (r.blocking ? `<p>${r.blocking === 1 ? 'One website goes' : `${num(r.blocking)} websites go`} on the do-not-contact list for good.</p>` : '');
}

// The reader of spreadsheets is ours, stored in the app, and loaded when this page opens
const reader = () => window.XLSX ? Promise.resolve(window.XLSX) : new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = '/vendor/xlsx-0.20.3.min.js';
  s.onload = () => ok(window.XLSX);
  s.onerror = () => { s.remove(); no(new Error('not loaded')); };
  document.head.append(s);
});
const NO_READER = "The part that reads spreadsheets didn't load. Reload the page.";

async function bringPage(el, ctx) {
  const P = ctx.parts, { btn, esc } = P;
  el.dataset.kept = '';
  el.innerHTML = `<div class="po ld"><button type="button" class="btn ld-drop" data-a="pick">Drop a Semrush export here, or click to choose one</button><p class="hint">Backlinks or Referring Domains, as Excel or CSV.</p>
<input type="file" id="pr-file" accept=".xlsx,.xls,.csv" hidden><p class="err" id="pr-wrong" role="alert" hidden></p><div id="pr-step" class="po"></div></div>`;
  const q = sel => el.querySelector(sel);
  const wrong = t => { const e = q('#pr-wrong'); e.hidden = !t; e.textContent = t || ''; };
  let turn = 0; // an answer about earlier columns is ignored

  const plan = async () => {
    const b = S.bring, n = ++turn, box = q('#pr-plan'), go = q('[data-a="addlist"]');
    go.disabled = true; go.textContent = 'Import'; wrong('');
    if (b.col.site === -1) { box.innerHTML = '<p>Choose the column that holds the website address.</p>'; return; }
    box.innerHTML = '<p>Counting…</p>';
    const r = await ctx.api(API + 'import/preview', { rows: importBody(b.grid, b.col) });
    if (n !== turn || !el.isConnected || b !== S.bring) return;
    if (r.error) { box.innerHTML = red(P, r.error); return; }
    box.innerHTML = planHtml(P, r, b.col.target === -1);
    go.textContent = importLabel(r);
    go.disabled = !r.added && !r.blocking;
  };
  const draw = focus => {
    const b = S.bring, box = q('#pr-step');
    if (!b) { box.innerHTML = ''; turn++; return; }
    box.innerHTML = `<h3>Match the columns</h3>${b.sheets.length > 1 ? P.field({ id: 'pr-sheet', label: 'Sheet', value: b.sheet, options: b.sheets.map(n => [n, n]) }) : ''}<p class="s">${esc(b.file)}, ${many(b.grid.length, 'row')}</p><div class="fr">${colsHtml(P, b)}</div><h3>What will be imported</h3><div id="pr-plan" class="po" aria-live="polite"></div><div class="acts">${btn('Import', { a: 'addlist', kind: 'go', more: 'disabled' })}${btn('Cancel', { a: 'cancel' })}</div>`;
    if (focus) q(focus)?.focus();
    plan();
  };
  // one sheet at a time, so a person decides which list goes in
  const sheet = name => Object.assign(S.bring, { sheet: name }, readGrid(window.XLSX.utils.sheet_to_json(S.bring.book.Sheets[name], { header: 1, blankrows: false, defval: '' }), name));
  const take = async file => {
    if (!file) return;
    S.bring = null; draw(); wrong('');
    try {
      const XLSX = await reader(), data = await file.arrayBuffer();
      // a CSV as text, so names in Hindi and dates arrive as they are written
      const book = /\.csv$/i.test(file.name) ? XLSX.read(new TextDecoder().decode(data), { type: 'string', raw: true }) : XLSX.read(data, { type: 'array' });
      const sheets = visibleSheets(book);
      S.bring = { file: file.name, book, sheets };
      sheet(sheets[0]);
    } catch (e) {
      console.error(e);
      S.bring = null;
      return wrong(window.XLSX ? "That file couldn't be read. Export it from Semrush again as Excel or CSV." : NO_READER);
    }
    if (S.bring.sheets.length < 2 && !S.bring.grid.length) { S.bring = null; return wrong('That file has no rows.'); }
    if (el.isConnected) draw();
  };

  const drop = q('.ld-drop');
  drop.ondragover = drop.ondragenter = e => { e.preventDefault(); drop.classList.add('hot'); };
  drop.ondragleave = () => drop.classList.remove('hot');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('hot'); take(e.dataTransfer.files[0]); };
  el.onchange = e => {
    const { id, value } = e.target;
    if (id === 'pr-file') { take(e.target.files[0]); e.target.value = ''; }
    else if (id === 'pr-sheet') { sheet(value); draw('#pr-sheet'); }
    else if (id?.startsWith('pr-col-')) { S.bring.col[id.slice(7)] = value.startsWith('all:') ? value.slice(4) : Number(value); draw('#' + id); }
  };
  el.onclick = async e => {
    const t = e.target.closest('[data-a]');
    if (!t || t.disabled) return;
    const { a } = t.dataset;
    if (a === 'pick') q('#pr-file').click();
    if (a === 'cancel') { S.bring = null; draw(); wrong(''); drop.focus(); }
    if (a === 'addlist') {
      t.disabled = true;
      const b = S.bring, r = await ctx.api(API + 'import', { file: b.file, rows: importBody(b.grid, b.col) });
      if (r.error) { t.disabled = false; return wrong(r.error); }
      S.bring = null; S.f = {};
      P.toast(r.added ? `Imported ${many(r.added, 'website')}` : 'Added to the do-not-contact list');
      ctx.go('/prospector');
    }
  };
  draw();
  reader().catch(() => wrong(NO_READER));
}

// ---------- settings ----------
const SENDER = [['senderName', 'Sender name', 'maxlength="80"'], ['business', 'Business name', 'maxlength="120"'], ['address', 'Postal address', 'maxlength="300"', 'textarea'],
  ['signature', 'Signature, one detail on each line', 'maxlength="400"', 'textarea'], ['testAddress', 'Send test emails to', 'spellcheck="false"', 'email']];
const RECORDS = { smtp: 'Sending', imap: 'Reading replies', spf: 'SPF', dkim: 'DKIM', dmarc: 'DMARC' };

export const itemsHtml = (P, items) => items.map(i => P.msg(i.ok ? 'ok' : 'late', `${i.name}: ${i.ok ? 'OK' : 'needs fixing'}`, i.detail ?? '')).join('');
export function liveHtml(P, items, ticks = {}) {
  const ready = items.every(i => i.ok) && ticks.understood && ticks.allowed;
  const box = (k, words) => `<label class="ck"><input type="checkbox" id="pr-${k}"${ticks[k] ? ' checked' : ''}><span>${words}</span></label>`;
  return `<h3 tabindex="-1">Send to real people?</h3>${itemsHtml(P, items)}<p>Once this is on:</p><ul class="know"><li>Every email you send from Prospector goes to the person, not to you.</li><li>They leave one at a time, Monday to Saturday, 10 am to 6 pm, at most 20 new people a day.</li><li>You can switch back to test mode at any time.</li></ul>${box('understood', 'I understand that these emails go to real people')}${box('allowed', 'Google has confirmed in writing that personal emails like these are allowed from this mailbox')}<div class="fl">${P.btn('Turn on real sending', { a: 'live', more: ready ? '' : 'disabled' })}${P.btn('Keep test mode', { a: 'keep' })}</div>`;
}

export function templateHtml(P, t, typed, open) {
  const { esc, btn, field } = P, k = t.id ?? 'new', v = { name: '', number: 1, subject: '', body: '', ...t, ...typed }, pre = `pr-t-${k}-`;
  return `<details data-d="t${k}"${open ? ' open' : ''}><summary>${t.id ? `${esc(t.name)} (email ${Number(t.number)})` : 'Add a template'}</summary><form novalidate class="po" data-t="${k}">`
    + field({ id: pre + 'name', label: 'Name', value: v.name, more: 'maxlength="80"' })
    + field({ id: pre + 'number', label: 'For', value: v.number, options: [1, 2, 3].map(n => [n, `Email ${n}`]) })
    + field({ id: pre + 'subject', label: 'Subject', value: v.subject, more: `maxlength="200"${lang(v.subject)}` })
    + field({ id: pre + 'body', label: 'Message', type: 'textarea', value: v.body, more: `maxlength="5000" rows="8"${lang(v.body)}` })
    + `<p class="err" data-wrong role="alert" hidden></p><div class="fl">${btn(t.id ? 'Save template' : 'Add template')}${t.id ? btn('Delete', { a: 'remove', v: t.id, more: `aria-label="Delete the template ${esc(t.name)}"` }) : ''}</div></form></details>`;
}

export const logHtml = (P, rows) => (rows.length ? `<div class="scroll"><table class="dt"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Website</th></tr></thead><tbody>${rows.map(r => `<tr><td class="n">${P.esc(at(P, r.ts))}</td><td>${P.esc(r.name || 'The app')}</td><td>${P.esc(cap(String(r.action).replace(/^prospects? /, '')))}</td><td>${P.esc(r.website)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="s">Nothing yet.</p>');

export function settingsHtml(P, s, { owner, typed = {}, templates = {}, folds = new Set() } = {}) {
  const { esc, btn, field } = P, m = s.mail, v = { ...s.sender, ...typed };
  const mail = !m.ready ? P.msg('warn', 'No mailbox yet', 'Add MEET_SMTP_USER and MEET_SMTP_PASS to the .env file in the app\'s folder.')
    : m.problem ? P.msg('late', 'The mailbox has a problem', m.problem) : `<p class="s">${m.lastOkAt ? `Replies last read ${esc(at(P, m.lastOkAt))}.` : 'Replies have not been read yet.'}</p>`;
  const pause = !m.ready ? '' : !m.paused ? btn('Pause sending', { a: 'pause' }) : owner ? btn('Resume sending', { a: 'resume' }) : '<span class="s">Only the owner can resume sending.</span>';
  const mode = owner && m.ready ? (m.live ? btn('Switch back to test mode', { a: 'testmode' }) : btn('Turn on real sending', { a: 'livecheck' })) : '';
  return `<h3>Sending</h3><p role="status">${esc(mailLine(m))}</p>${mail}<div class="fl">${pause}${m.ready ? btn('Check connection', { a: 'check' }) : ''}${mode}</div><div id="pr-checked" class="po" role="status"></div><div id="pr-live" class="po"></div>`
    + `<h3>Who the emails come from</h3><p class="s">The business name, address and a line on how to stop emails are added to every email.</p><form novalidate class="po" data-f="sender">`
    + SENDER.filter(([k]) => owner || k !== 'testAddress').map(([k, label, more, type]) => field({ id: 'pr-set-' + k, label, value: v[k] ?? '', type: type ?? 'text', more })).join('')
    + (owner ? '' : `<p class="s">Test emails go to ${esc(v.testAddress || 'nobody yet')}. Only the owner can change this.</p>`)
    + `<p class="err" data-wrong role="alert" hidden></p><div class="fl">${btn('Save', { kind: 'go' })}</div></form>`
    + `<h3>Templates</h3><p class="s">Fields you can use: ${esc(s.fields.map(f => `{{${f}}}`).join(', '))}</p>`
    + [...s.templates, {}].map(t => templateHtml(P, t, templates[t.id ?? 'new'], folds.has('t' + (t.id ?? 'new')))).join('')
    + '<h3>Who did what</h3><div id="pr-log"></div>';
}

async function settings(el, ctx) {
  const P = ctx.parts, stop = P.waiting(el);
  el.dataset.kept = '';
  const s = await ctx.api(API + 'settings');
  stop();
  if (!el.isConnected) return;
  if (s.error) return retry(el, P, s.error, () => settings(el, ctx));
  el.innerHTML = `<div class="po">${settingsHtml(P, s, { owner: ctx.owner, typed: S.settings, templates: S.templates, folds: S.folds })}</div>`;
  const q = sel => el.querySelector(sel);
  let items = [];
  const ticks = {};
  const paint = sel => {
    q('#pr-live').innerHTML = items.length ? liveHtml(P, items, ticks) : '';
    if (sel) q(sel)?.focus();
  };
  const boxes = form => Object.fromEntries([...form.querySelectorAll('input, textarea, select')].map(x => [x.id.replace(/^pr-(set|t-\w+)-/, ''), x.value]));
  el.addEventListener?.('toggle', e => { const k = e.target.dataset?.d; if (k) e.target.open ? S.folds.add(k) : S.folds.delete(k); }, true);
  el.oninput = e => {
    const { id, value, checked } = e.target;
    if (id === 'pr-understood' || id === 'pr-allowed') { ticks[id.slice(3)] = checked; return paint('#' + id); }
    if (id.startsWith('pr-set-')) S.settings[id.slice(7)] = value;
    else if (id.startsWith('pr-t-')) { const form = e.target.closest('form'); S.templates[form.dataset.t] = boxes(form); }
  };
  el.onsubmit = async e => {
    e.preventDefault();
    const form = e.target, send = form.querySelector('[type=submit]'), err = form.querySelector('[data-wrong]');
    if (!send || send.disabled) return;
    send.disabled = true; err.hidden = true;
    let r, back;
    if (form.dataset.f === 'sender') {
      const typed = { ...S.settings };
      S.settings = {};
      back = () => { S.settings = typed; };
      r = await ctx.act(API + 'settings', { ...s.sender, ...typed });
    } else {
      const k = form.dataset.t, typed = S.templates[k], body = boxes(form);
      delete S.templates[k];
      back = () => { if (typed) S.templates[k] = typed; };
      r = await ctx.act(API + (k === 'new' ? 'templates' : `templates/${k}/save`), { ...body, number: Number(body.number) });
    }
    send.disabled = false;
    if (r.error) { back(); err.textContent = r.error; err.hidden = false; }
  };
  el.onclick = async e => {
    const t = e.target.closest('[data-a]');
    if (!t || t.disabled) return;
    const { a, v } = t.dataset;
    if (a === 'keep') { items = []; paint(); return q('[data-a="livecheck"]')?.focus(); }
    if (a === 'testmode') return P.ask({
      title: 'Switch back to test mode?', body: '<p>Emails come to you again, not to people. Emails that are waiting to leave go back to be approved again.</p>', yes: 'Switch to test mode',
      onYes: async () => (await ctx.act(API + 'mail/test-mode', {})).error,
    });
    if (a === 'remove') return P.ask({
      title: 'Delete this template?', body: '<p>This can\'t be undone.</p>', yes: 'Delete', kind: 'bad',
      onYes: async () => { const r = await ctx.api(`${API}templates/${v}/delete`, {}); if (r.error) return r.error; delete S.templates[v]; P.toast('Template deleted'); await ctx.refresh(); },
    });
    t.disabled = true;
    try {
      if (a === 'pause' || a === 'resume') await ctx.act(API + 'mail/' + a, {});
      if (a === 'check') {
        q('#pr-checked').innerHTML = '<p>Checking your mailbox and domain.</p>';
        const r = await ctx.api(API + 'mail/check', {});
        q('#pr-checked').innerHTML = r.error ? P.msg('late', 'That did not work', r.error) : itemsHtml(P, entries(RECORDS).filter(([k]) => r.checks[k]).map(([k, name]) => ({ ...r.checks[k], name })));
      }
      if (a === 'livecheck') {
        q('#pr-live').innerHTML = '<p role="status">Checking your mailbox and domain.</p>';
        const r = await ctx.api(API + 'mail/live/check', {});
        if (r.error) { q('#pr-live').innerHTML = P.msg('late', 'That did not work', r.error); return; }
        items = r.items; ticks.understood = ticks.allowed = false; paint('#pr-live h3');
      }
      if (a === 'live') {
        const r = await ctx.act(API + 'mail/live', { understood: true, allowed: true });
        if (r.error && r.items) { items = r.items; paint('#pr-live h3'); }
      }
    } finally { t.disabled = false; }
  };
  const log = await ctx.api(API + 'log');
  if (el.isConnected) q('#pr-log').innerHTML = log.error ? P.msg('late', 'That did not work', log.error) : logHtml(P, log.rows);
}

export default {
  band: ['person to check', 'people to check'],
  start: { name: 'Bring a list', run: ctx => ctx.go('/prospector/bring') },
  views: [{ id: 'all', name: 'All websites', line: 'Every website, with filters', opens: true, show: allPage }, { id: 'emails', name: 'Emails', line: 'To do, later, finished', opens: true, show: emailsPage },
    { id: 'bring', name: 'Bring a list', line: 'A Semrush export', show: bringPage }, { id: 'settings', name: 'Settings', hidden: true, show: settings }],
  list,
  work,
  settings: { line: 'Sender, templates, test or real sending', show: settings },
};
