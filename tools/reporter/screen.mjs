// Reporter's screens: one report or our week on the work side, the clients, and its part of Settings.
// What a person typed or opened lives in S, not in the page, so drawing again never loses it.
import { BODY, claims, EXTRAS, LIMITS, NUMBERS, SUBJECT } from './rules.mjs';

const IST = 19_800_000, DAY = 86_400_000, API = '/api/reporter/';
const SKIPS = [['not this month', 'Not this month'], ['leaving', 'They are leaving'], ['other', 'Another reason']];
const WORDS = ['did', 'next', 'subject', 'body'];
const COLUMNS = [['name', 'Name', LIMITS.name], ['last', 'Last month', LIMITS.value], ['now', 'Now', LIMITS.value], ['from', 'Where it is from', LIMITS.from]];
const WEEKS = [['now', 'This week'], ['last', 'Last week'], ['four', 'The 4 weeks before']];
const HOURS = Array.from({ length: 15 }, (_, i) => [i + 6, `${(i + 6) % 12 || 12} ${i + 6 < 12 ? 'am' : 'pm'}`]);
const LOOKING = 'Looking. This takes up to a minute.';

export const S = { jobs: {}, typed: {} };
const busy = new Set(); // one change for one report at a time, also through a redraw
export const files = {
  save(href, name) { const a = document.createElement('a'); a.href = href; a.download = name; a.click(); },
};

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
const india = t => new Date(t + IST).toISOString().slice(0, 10);
const lang = t => (/[\u0900-\u097f]/.test(t ?? '') ? ' lang="mr"' : '');
const contactOf = (j, st) => j.contacts.find(c => c.id === st.contactId) ?? j.contacts[0];
const open = j => j.state === 'draft';

const clean = (k, v) => (k === 'subject' ? v.replace(/\s+/g, ' ') : v.replace(/\r\n?/g, '\n')).trim();
export const lines = extras => extras.map(x => Object.fromEntries(COLUMNS.map(([k]) => [k, String(x[k] ?? '').replace(/\s+/g, ' ').trim()]))).filter(x => Object.values(x).some(Boolean));
// What the boxes of "Type a number yourself" hold before anyone types
export function typedNumbers(j, now) {
  const r = j.numbers.rating.now, v = j.numbers.reviews.now, typed = r.typed ? r : v.typed ? v : null;
  return { rating: r.typed ? String(r.value) : '', reviews: v.typed ? String(v.value) : '', on: india(typed ? typed.at : now) };
}
// What is typed and not saved yet, as the server takes it
export function pending(j, st, now = Date.now(), all = true) {
  const out = {};
  if (j.may.write) {
    for (const k of WORDS) if (st.typed?.[k] !== undefined && clean(k, st.typed[k]) !== j[k]) out[k] = st.typed[k];
    if (st.extras) {
      const x = lines(st.extras); // a line still being typed has no name yet
      if (JSON.stringify(x) !== JSON.stringify(j.extras) && (all || x.every(l => l.name))) out.extras = x;
    }
    if (j.numbers && st.nums) {
      const was = typedNumbers(j, now), v = { ...was, ...st.nums }, day = v.on !== was.on;
      const send = ['rating', 'reviews'].filter(k => v[k].trim() && (day || v[k].trim() !== was[k]));
      if (send.length) out.typed = { ...Object.fromEntries(send.map(k => [k, v[k].trim()])), on: v.on };
    }
  }
  return out;
}
// What stood in each box when somebody began to type in it, and the boxes where other words stand now
export const wasOf = (st, body) => Object.fromEntries(Object.keys(body).filter(k => st.base?.[k] !== undefined).map(k => [k, st.base[k]]));
export const clashes = (j, st) => { const typed = pending(j, st); return Object.keys(typed).filter(k => st.base?.[k] !== undefined && JSON.stringify(st.base[k]) !== JSON.stringify(j[k])); };
const NAMES = { did: 'What we did', next: 'What comes next', subject: 'Subject', body: 'Email', extras: 'Other numbers' };
export const chooseHtml = (P, j, st) => { const all = clashes(j, st); return !all.length ? '' : `<div class="po" style="margin-top:18px">${P.msg('warn', 'Somebody changed this report', 'The boxes still have what you typed. Choose which words go on.')}<div class="say">${all.map(k => `<p><b>${NAMES[k]}</b></p><p style="white-space:pre-line"${lang(JSON.stringify(j[k]))}>${P.esc(k === 'extras' ? j.extras.map(x => `${x.name}: ${x.now}`).join('\n') || 'None' : j[k] || 'Nothing')}</p>`).join('')}</div><div class="fl">${P.btn('Use the new version', { a: 'newer' })}${P.btn('Keep my words', { a: 'mine' })}</div></div>`; };
export const approveBody = (j, st) => (j.byHand ? { made: j.made, byHand: true } : { made: j.made, contactId: contactOf(j, st)?.id, subject: j.subject, body: j.body });

const word = (j, st, k) => st.typed?.[k] ?? j[k] ?? '';
const fold = (st, id, title, inside, shut = true) => `<details data-d="${id}"${st.open?.[id] ?? !shut ? ' open' : ''}><summary style="cursor:pointer;font-weight:600">${title}</summary><div class="po" style="margin-top:12px">${inside}</div></details>`;
const limit = (max, more = '') => `maxlength="${max}"${more}`;
const read = (P, title, text, l) => `<h3>${title}</h3><p style="white-space:pre-line"${l}>${P.esc(text || 'Nothing written yet.')}</p>`;

export function claudeHtml(P, j) {
  if (!j.claude || !open(j)) return '';
  const l = ` lang="${P.esc(j.lang)}"`, chips = chipsOf(P, 'Reporter', j.claude), lock = writing(j.claude.asked);
  return `${chips ? `<p class="fl" style="margin:0 0 12px">${chips}</p>` : ''}<div class="say">${read(P, 'Claude wrote: what we did', j.claude.did, l)}${read(P, 'What comes next', j.claude.next, l)}</div>${j.may.write ? `<div class="fl" style="margin-top:12px">${P.btn('Use these words', { a: 'use', more: lock ? 'disabled' : '' })}</div>${askPart(P, j.claude.asked)}` : ''}`;
}
export function claimHtml(P, j, st) {
  const found = claims(word(j, st, 'did'), word(j, st, 'next'));
  return found.length ? P.msg('warn', `${found.map(w => `"${w}"`).join(', ')}: can you show that?`, '') : '';
}
function extrasHtml(P, j, st) {
  const list = st.extras ?? j.extras;
  if (!j.may.write) return list.length ? list.map(x => `<p${lang(x.name)}>${P.esc(`${x.name}. Last month: ${x.last || 'not known'}. Now: ${x.now || 'not known'}. From: ${x.from || 'not said'}.`)}</p>`).join('') : '<p class="s">None.</p>';
  return list.map((x, i) => `<div class="po" data-g="x${i}"><div class="fr">${COLUMNS.map(([k, label, max]) => P.field({ id: `rp-x${i}-${k}`, label, value: x[k], more: limit(max) + lang(x[k]) })).join('')}</div><div class="fl">${P.btn('Take line out', { a: 'takeline', v: i, more: `aria-label="Take out line ${i + 1}"` })}</div></div>`).join('')
    + (list.length < EXTRAS ? `<div class="fl">${P.btn('Add a line', { a: 'addline' })}</div>` : '');
}
function numbersHtml(P, j, st, now) {
  const v = { ...typedNumbers(j, now), ...st.nums }, why = [...new Set(NUMBERS.map(k => j.numbers[k].now.value == null && j.numbers[k].now.why).filter(Boolean))];
  const look = st.looking ? `<p class="s" role="status">${LOOKING}</p>` : `<p class="s">Look again takes up to a minute.</p>`;
  return `${why.map(w => `<p class="s">${P.esc(w)}</p>`).join('')}${j.may.write ? `<div class="fr" data-g="num">${P.field({ id: 'rp-rating', label: 'Google rating', value: v.rating, more: 'inputmode="decimal" maxlength="3"' })}${P.field({ id: 'rp-reviews', label: 'Reviews on Google', value: v.reviews, more: 'inputmode="numeric" maxlength="9"' })}${P.field({ id: 'rp-on', label: 'Day you looked', type: 'date', value: v.on, more: `min="${india(now - 31 * DAY)}" max="${india(now)}"` })}</div>` : ''}${open(j) ? `<div class="fl">${P.btn('Look again', { a: 'look', more: st.looking ? 'disabled' : '' })}</div>${look}` : ''}`;
}
export const sheetHtml = (P, j, st) => (j.html
  ? `<div class="rp-sheet"><iframe title="The report" sandbox="allow-same-origin" srcdoc="${P.esc(j.html)}"></iframe></div>`
  : `<p>The numbers are not there yet.</p>${st.looking ? `<p class="s" role="status">${LOOKING}</p>` : ''}<div class="fl">${P.btn('Look now', { a: 'look', more: st.looking ? 'disabled' : '' })}</div>`);
const oldHtml = (j, st, now) => (j.html && Object.keys(pending(j, st, now)).length ? '<p class="s" role="status">Save to see the new page</p>' : '');

// The boxes a person types in, each by itself, so one that changed on the server is drawn again and the others keep their cursor
const wrap = (id, inside) => `<div id="rp-${id}" style="display:contents">${inside}</div>`;
function boxes(P, j, st, now) {
  const { esc } = P, l = ` lang="${esc(j.lang)}"`, box = (k, label, max, more) => P.field({ id: 'rp-' + k, label, type: k === 'subject' ? undefined : 'textarea', value: word(j, st, k), more: limit(max, more + l) });
  return {
    'box-did': j.may.write ? box('did', 'What we did', LIMITS.did, ' rows="4"') : read(P, 'What we did', j.did, l),
    'box-next': j.may.write ? box('next', 'What comes next', LIMITS.next, ' rows="4"') : read(P, 'What comes next', j.next, l),
    'box-extras': extrasHtml(P, j, st),
    'box-nums': j.numbers ? numbersHtml(P, j, st, now) : '',
    'box-to': j.byHand ? '' : j.contacts.length > 1 ? P.field({ id: 'rp-to', label: 'To', value: contactOf(j, st).id, options: j.contacts.map(x => [x.id, [x.person, x.value].filter(Boolean).join(', ')]) })
      : `<p>To ${esc(contactOf(j, st)?.value)}</p>`,
    'box-subject': j.may.write ? box('subject', 'Subject', SUBJECT, '') : `<b class="big"${l}>${esc(j.subject)}</b>`,
    'box-body': j.may.write ? box('body', 'Email', BODY, ' rows="8"') : `<p style="white-space:pre-line"${l}>${esc(j.body)}</p>`,
    test: j.test && !j.byHand ? P.msg('info', 'Test mode: this comes to you, not to the client.', '') : '',
  };
}

// The one main button: Save while something typed isn't saved, otherwise Approve. It changes by itself, so the others stay under the pointer
export function goHtml(P, j, st, now) {
  if (Object.keys(pending(j, st, now)).length) return P.btn('Save', { a: 'save', kind: 'go' });
  return open(j) && j.may.approve && j.made ? P.btn(j.byHand ? 'Approve and save the PDF' : 'Approve', { a: 'approve', kind: 'go' }) : '';
}
const errorHtml = (P, st) => (st.error ? `<p class="err" role="alert" tabindex="-1">${P.icon('Warning')}${P.esc(st.error)}</p>` : '');
function footHtml(P, j, st, now) {
  const { btn } = P;
  const rest = open(j) ? btn('Skip', { a: 'skip' }) + btn('Move to later', { a: 'later' }) : btn('Go back', { a: 'back' });
  const note = st.panel === 'later' ? laterForm(P, st, now)
    : !open(j) ? '<p class="s">Changing something takes the approval back.</p>'
      : j.may.approve ? '' : '<p class="s">The owner approves reports.</p>';
  return `<div id="rp-error">${errorHtml(P, st)}</div><div class="acts stay"><span id="rp-go" style="display:contents">${goHtml(P, j, st, now)}</span>${rest}</div>${note}`;
}
function laterForm(P, st, now) {
  const first = india(now + DAY);
  return `<h3>Move to when?</h3><form novalidate class="f" data-f="later"><div class="fr">${P.field({ id: 'wd', label: 'Day', type: 'date', value: st.date ?? first, more: `min="${first}"` })}${P.field({ id: 'wt', label: 'Time, if it matters', type: 'time', value: st.time })}</div><div class="fl">${P.btn('Move', {})}${P.btn('Do not move', { a: 'back' })}</div></form>`;
}

export function workHtml(j, st, env) {
  const P = env.parts, now = env.now, { esc, btn } = P, c = j.customer, l = ` lang="${esc(j.lang)}"`;
  let h = `<h2 tabindex="-1">Report for ${esc(c.name)}</h2><p>${esc(j.brand.name)}. <a class="lnk" href="/customers/${encodeURIComponent(c.id)}">Open customer</a></p>`;
  h += [j.step?.line, j.step?.note].filter(Boolean).map(x => `<p class="s">${esc(x)}</p>`).join('');
  const sheet = `<div id="rp-old">${oldHtml(j, st, now)}</div><div id="rp-page">${sheetHtml(P, j, st)}</div>`;

  if (!open(j) && !(j.state === 'approved' && st.panel === 'change')) {
    const error = errorHtml(P, st);
    const pdf = kind => btn('Save the PDF', { a: 'pdf', kind });
    if (j.state === 'approved' && j.how === 'by hand') h += `<p><b>Send this PDF yourself</b></p>${error}<div class="acts">${pdf('')}${btn('I sent it', { a: 'sentbyhand', kind: 'go' })}${btn('Change', { a: 'change' })}${btn('Skip', { a: 'skip' })}</div>`;
    else if (j.state === 'unsure') h += `<p><b>Was this email sent? Please look in the Sent folder of the mailbox</b></p>${error}<div class="acts">${btn('Yes, it was sent', { a: 'settle', v: 'yes', kind: 'go' })}${btn('No', { a: 'settle', v: 'no' })}</div>`;
    else if (j.state === 'sent') h += `<p role="status">${j.how === 'by hand' ? 'Sent by hand' : 'Sent by email'}${j.sentAt ? ` on ${esc(P.day(j.sentAt))}` : ''}.</p>${error}<div class="acts">${pdf('go')}</div>`;
    else h += `<p role="status">${esc({ approved: 'Approved. It leaves within a minute or two.', waiting: 'Approved. It leaves within a minute or two.', sending: 'Sending now.', skipped: 'Skipped.' }[j.state] ?? '')}</p>${error}`;
    return h + sheet;
  }

  if (j.error) h += P.msg('late', `It did not go: ${j.error}`, '');
  const promised = j.promised ? `<p class="s"${lang(j.promised)}>Last time you wrote: ${esc(j.promised)}</p>` : '';
  const all = boxes(P, j, st, now), put = id => wrap(id, all[id]);
  h += `<div id="rp-choose" tabindex="-1">${chooseHtml(P, j, st)}</div><form novalidate class="po" data-f="words" style="margin-top:18px">`;
  h += put('box-did') + promised + put('box-next');
  h += `</form><div class="po" style="margin:18px 0"><div id="rp-claude">${claudeHtml(P, j)}</div><div id="rp-claim">${claimHtml(P, j, st)}</div></div><form novalidate class="po">`; // what somebody asks for is a form of its own, and one can't stand inside another
  h += fold(st, 'other', 'Other numbers', put('box-extras'));
  if (j.numbers) h += fold(st, 'typed', 'Type a number yourself', put('box-nums'), j.numbers.rating.now.value != null);
  h += `</form><h3 style="margin-top:22px">The page</h3>${sheet}<h3 style="margin-top:22px">Who gets it</h3><div class="po">${j.byHand ? `<p>${esc(j.why)}</p>` : put('box-to') + fold(st, 'email', 'The email', j.may.write ? put('box-subject') + put('box-body') : `<div class="paper">${put('box-subject')}${put('box-body')}</div>`) + put('test')}</div><p class="s" style="margin-top:14px"><small>If a number falls, the report shows that too.</small></p>`;
  return h + footHtml(P, j, st, now);
}

// ---------- our week (pure) ----------
export function weekHtml(P, w) {
  const { esc } = P, said = x => `${x.n}${x.paise === undefined ? '' : `, ${P.money(x.paise)}`}`;
  const counted = w.whole ? '' : `<p class="s">${w.began == null ? 'Nothing has been counted yet.' : `Counted since ${esc(P.day(w.began))}. Older weeks aren't in here.`}</p>`;
  return `<p>Since Monday, ${esc(P.day(w.from))}</p>${counted}<table class="dt rp-week"><thead><tr><td></td>${[...WEEKS.map(x => x[1]), 'Last week compared'].map(t => `<th scope="col">${t}</th>`).join('')}</tr></thead><tbody>${w.rows.map(r => `<tr><th scope="row">${esc(r.name)}</th>${WEEKS.map(([k, t]) => `<td class="n" data-l="${t}">${esc(said(r[k]))}</td>`).join('')}<td data-l="Last week compared">${esc(r.says)}</td></tr>`).join('')}</tbody></table>`;
}

// ---------- clients (pure) ----------
export function clientsHtml(P, rows, owner) {
  if (!rows.length) return P.empty('hello', 'Nobody is a client yet.', 'When someone becomes a client, their reports are listed here.');
  const { esc, btn, day } = P;
  return rows.map(r => {
    const v = `${r.id}-${r.brandId}`, of = `${r.name}, ${r.brand}`;
    const line = [r.brand, r.next ? `Next report ${day(r.next)}` : 'No reports', r.last ? `Last sent ${day(r.last.at)}` : ''].filter(Boolean).join('. ');
    const pdf = r.last?.file ? btn('PDF', { a: 'pdf', v: r.last.id, more: `aria-label="Save the last PDF of ${esc(of)}"` }) : '';
    const turn = owner ? btn(r.state === 'on' ? 'Stop reports' : 'Start reports', { a: r.state === 'on' ? 'stoprep' : 'startrep', v, more: `aria-label="${r.state === 'on' ? 'Stop' : 'Start'} reports for ${esc(of)}"` }) : '';
    return `<div class="set"><div class="g"><b><a class="lnk" href="/customers/${encodeURIComponent(r.id)}"${lang(r.name)}>${esc(r.name)}</a></b><span class="s">${esc(line)}</span></div>${pdf}${turn}</div>`;
  }).join('');
}

// ---------- settings (pure) ----------
export function settingsHtml(P, s, typed = {}) {
  const v = { ...s, ...typed };
  return `<form novalidate>${P.field({ id: 'rp-hour', label: 'Reports are made at', value: v.hour, options: HOURS.some(h => h[0] === v.hour) ? HOURS : [...HOURS, [v.hour, `${v.hour}:00`]] })}<label class="ck"><input type="checkbox" id="rp-team"${v.teamWrites ? ' checked' : ''}><span>Team members may write the words</span></label><p class="err" data-wrong role="alert" hidden></p>${P.btn('Save', { kind: 'go' })}</form>`;
}

// ---------- one report: drawing and doing ----------
export async function work(el, job, ctx) {
  if (job.type === 'week') return weekWork(el, ctx);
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
  const st = S.jobs[job.id] ??= {};
  st.open ??= {};
  const url = () => `${API}reports/${encodeURIComponent(j.id)}`;
  const focus = sel => { const x = el.querySelector(sel); x?.focus(); return x; };
  const active = () => (typeof document === 'undefined' ? null : document.activeElement);
  const keyOf = a => (!a ? '' : a.id ? '#' + a.id : a.dataset?.a ? `[data-a="${a.dataset.a}"]${a.dataset.v === undefined ? '' : `[data-v="${a.dataset.v}"]`}` : a.dataset?.ask ? `[data-ask="${a.dataset.ask}"]` : '');
  // what each changing part shows now, so it is only touched when it differs
  let shown = {};
  const parts = now => ({ choose: chooseHtml(P, j, st), claude: claudeHtml(P, j), claim: claimHtml(P, j, st), old: oldHtml(j, st, now), page: sheetHtml(P, j, st), error: errorHtml(P, st), go: goHtml(P, j, st, now), ...boxes(P, j, st, now) });
  // the cursor goes back to where it was, in the same box
  const keep = (a, other) => {
    const key = keyOf(a), from = a.selectionStart, to = a.selectionEnd;
    return () => { const x = (key && focus(key)) || focus(other); if (x && typeof from === 'number' && x.value === a.value) x.setSelectionRange(from, to); };
  };
  const draw = () => {
    const a = active(), back = a && el.contains?.(a) ? keep(a, 'h2') : null, now = Date.now(), again = ask.hold();
    el.innerHTML = workHtml(j, st, { parts: P, now });
    shown = parts(now);
    again(); back?.();
  };
  // only what is different is drawn again, so typing goes on in the other boxes
  const paint = () => {
    if (!el.querySelector('#rp-go')) return draw();
    const a = active();
    for (const [id, html] of Object.entries(parts(Date.now()))) {
      const box = shown[id] === html ? null : el.querySelector('#rp-' + id);
      if (!box) continue;
      const back = a && box.contains?.(a) ? keep(a, id === 'claude' ? '.askc button, .askc summary' : '.acts .btn') : null, again = id === 'claude' ? ask.hold() : null;
      box.innerHTML = shown[id] = html;
      again?.(); back?.();
    }
  };
  // what a person typed is in its box already
  const inBoxes = () => { for (const [id, html] of Object.entries(boxes(P, j, st, Date.now()))) shown[id] = html; };

  // saves what is typed, one after the other. Resolves to the mistake, or ''
  function save(all = true) {
    st.chain = (st.chain ?? Promise.resolve()).then(async () => {
      const body = pending(j, st, Date.now(), all);
      if (!Object.keys(body).length) return '';
      if (clashes(j, st).length) return 'Choose first'; // the page asks it above the boxes
      const typed = { ...st.typed }, extras = JSON.stringify(st.extras), nums = JSON.stringify(st.nums);
      const r = await ctx.api(url(), { ...body, was: wasOf(st, body) });
      if (r.newer) { const now = await ctx.api(`${API}jobs/${encodeURIComponent(n)}`); if (!el.isConnected) return r.error; if (now.error && !now.id) { ctx.refresh(); return r.error; } j = now; draw(); focus('#rp-choose'); return r.error; }
      if (r.error && !r.id) { st.error = r.error; st.box = r.box; if (el.isConnected) paint(); return r.error; }
      for (const k of Object.keys(body)) if (st.typed?.[k] === typed[k]) delete st.typed?.[k];
      if (body.extras && JSON.stringify(st.extras) === extras && lines(st.extras).length === st.extras.length) delete st.extras;
      for (const k of Object.keys(st.base ?? {})) if (k === 'extras' ? !st.extras : st.typed?.[k] === undefined) delete st.base[k]; else if (k in body) st.base[k] = r[k]; // what they typed since goes on from their own save
      if (body.typed && JSON.stringify(st.nums) === nums) delete st.nums;
      const kind = () => `${j.state} ${j.byHand} ${!!j.numbers}`, was = kind(), to = contactOf(j, st)?.value, mail = [j.subject, j.body];
      j = r; st.error = ''; st.box = '';
      if (was !== kind()) st.panel = '';
      // someone else's email or address is never approved unseen
      if (open(j) && !j.byHand && (contactOf(j, st)?.value !== to || ['subject', 'body'].some((k, i) => !(k in body) && j[k] !== mail[i]))) { st.error = 'The email or its address was changed meanwhile. Read it again before you approve.'; st.open.email = true; if (el.isConnected) draw(); return ''; }
      if (el.isConnected) (was === kind() ? paint : draw)();
      return '';
    });
    return st.chain;
  }
  // Other words are offered now. What a person typed stands in their own boxes, which the agent never changes
  async function renew(again) {
    const now = await ctx.api(`${API}jobs/${encodeURIComponent(n)}`);
    if (!el.isConnected) return;
    if (now.error && !now.id) return ctx.refresh();
    j = now;
    if (again) P.toast('The words were written again');
    paint();
  }
  const ask = asking(el, ctx, 'reporter', { d: () => (j.claude?.asked ? Object.assign(j.claude, { ref: `r${j.id}` }) : null), save: () => save(), renew, redraw: paint });
  // an action that ends or moves the job
  async function send(path, body) {
    if (st.looking) { st.error = 'It still looks at the numbers. Try again in a moment.'; paint(); focus('.err[tabindex]'); return { error: st.error }; }
    if (busy.has(job.id)) return {};
    busy.add(job.id);
    const { panel } = st;
    let r;
    st.panel = st.error = ''; // now, because ctx.act draws the next screen before it answers. What is typed and not saved stays for an Undo
    try { r = await ctx.act(path, body); } finally { busy.delete(job.id); }
    if (!r.error) return r;
    st.panel = panel; st.error = r.error;
    if (!el.isConnected) return r;
    const now = await ctx.api(`${API}jobs/${encodeURIComponent(n)}`); // it may have changed since it was drawn
    if (!el.isConnected) return r;
    if (!now.error || now.id) j = now;
    draw(); focus('.err[tabindex]');
    return r;
  }
  // the look goes on when the page is drawn again, so whichever page is there when it ends shows it
  async function lookAgain() {
    if (st.looking || busy.has(job.id) || await save() || st.looking) return;
    st.error = '';
    st.looking = ctx.api(`${url()}/look-again`, {}).finally(() => { st.looking = null; });
    paint();
    return looked(st.looking);
  }
  async function looked(look) {
    const r = await look, had = !!j.numbers;
    if (r.id) j = r; else st.error = r.error;
    if (!el.isConnected) return;
    (had === !!j.numbers ? paint : draw)();
    const a = active();
    if (a && a !== document.body) return; // they went on working
    if (st.error) focus('.err[tabindex]'); else focus('[data-a="look"]') ?? focus('h2');
  }
  async function savePdf() {
    const r = await ctx.api(`${url()}/pdf`);
    if (r.error) return P.toast(r.error);
    files.save(r.src, r.name);
  }
  const panel = (name, sel) => { st.panel = name; st.error = ''; draw(); focus(sel); };
  const began = k => { if (k === 'extras' ? !st.extras : st.typed?.[k] === undefined) (st.base ??= {})[k] = j[k]; };
  const extras = () => { began('extras'); return (st.extras ??= j.extras.map(x => ({ ...x }))); };

  el.onclick = async e => {
    const t = e.target.closest('[data-a]');
    if (!t || t.disabled) return;
    const { a, v } = t.dataset;
    if (a === 'save') {
      const error = await save();
      if (!el.isConnected) return;
      if (!error) return focus('[data-a="approve"]') ?? focus('#rp-did');
      if (clashes(j, st).length) return focus('#rp-choose');
      const id = { did: 'rp-did', next: 'rp-next', subject: 'rp-subject', body: 'rp-body', typed: 'rp-rating', extras: 'rp-x0-name' }[st.box];
      return focus('#' + id) ?? focus('.err[tabindex]');
    }
    if (a === 'approve') {
      await st.chain;
      if (Object.keys(pending(j, st)).length) return save(); // never a yes to words that are not in the page
      const byHand = j.byHand, at = url(), r = await send(`${at}/approve`, approveBody(j, st));
      if (byHand && r.ok) await savePdf();
      return;
    }
    if (a === 'newer') { for (const k of clashes(j, st)) { if (k === 'extras') delete st.extras; else delete st.typed[k]; delete st.base[k]; } draw(); return focus('#rp-did'); }
    if (a === 'mine') { for (const k of clashes(j, st)) st.base[k] = j[k]; draw(); focus('#rp-did'); return save(); }
    if (a === 'use') { began('did'); began('next'); st.typed = { ...st.typed, did: j.claude.did, next: j.claude.next }; draw(); focus('#rp-did'); return save(); }
    if (a === 'addline') {
      extras().push({ name: '', last: '', now: '', from: '' });
      st.open.other = true; draw();
      return focus(`#rp-x${st.extras.length - 1}-name`);
    }
    if (a === 'takeline') { extras().splice(Number(v), 1); draw(); focus('[data-a="addline"]'); return save(false); }
    if (a === 'look') return lookAgain();
    if (a === 'pdf') return savePdf();
    if (a === 'sentbyhand') return send(`${url()}/sent-by-hand`, {});
    if (a === 'settle') return send(`${url()}/settle`, { sent: v === 'yes' });
    if (a === 'change') return panel('change', '#rp-did');
    if (a === 'later') return panel('later', '#wd');
    if (a === 'back') {
      if (st.panel === 'later') return panel('', '[data-a="later"]');
      st.typed = {}; delete st.extras; delete st.nums; delete st.base;
      return panel('', '[data-a="change"]');
    }
    if (a === 'skip') return P.ask({
      title: 'Why skip this one?', yes: 'Skip',
      body: SKIPS.map(([val, words], i) => `<label class="ck"><input type="radio" name="why" value="${val}"${i ? '' : ' checked'}><span>${words}</span></label>`).join(''),
      onYes: async form => (await send(`${url()}/skip`, { reason: form.querySelector('[name="why"]:checked').value })).error,
    });
  };
  el.oninput = el.onchange = e => {
    const { id = '', value } = e.target, line = id.match(/^rp-x(\d+)-(\w+)$/), k = id.slice(3);
    if (id === 'wd') return void (st.date = value);
    if (id === 'wt') return void (st.time = value);
    if (id === 'rp-to') return void (st.contactId = Number(value));
    if (line) extras()[line[1]][line[2]] = value;
    else if (WORDS.includes(k)) { began(k); (st.typed ??= {})[k] = value; }
    else if (['rating', 'reviews', 'on'].includes(k)) (st.nums ??= {})[k] = value;
    else return;
    st.error = '';
    inBoxes(); paint();
  };
  // a box saves when it is left. A line or the typed numbers save when all of it is left
  P.onLeave(el, e => {
    const id = e.target.id ?? '', group = x => x?.closest?.('[data-g]')?.dataset.g;
    if (!id.startsWith('rp-') || (group(e.target) && group(e.target) === group(e.relatedTarget))) return;
    for (const k of ['rating', 'reviews']) if (st.nums?.[k]?.trim() === '') { delete st.nums[k]; delete shown['box-nums']; paint(); } // a report has a number or "not checked", never an empty box
    return save(false);
  });
  el.onsubmit = e => {
    e.preventDefault();
    if (st.panel !== 'later') return save();
    const date = el.querySelector('#wd').value, time = el.querySelector('#wt').value;
    const ok = date > india(Date.now());
    P.fieldError(el, 'wd', ok ? '' : 'Choose a day after today.');
    if (ok) return send(`steps/${encodeURIComponent(n)}/move`, { dueAt: P.toTime(date, time || '00:00'), when: time ? 'at' : 'day' });
  };
  // Enter in a one line box saves, as in any form
  el.onkeydown = e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.id?.startsWith('rp-')) { e.preventDefault(); return save(); } };
  el.addEventListener?.('toggle', e => { const d = e.target.dataset?.d; if (d) st.open[d] = e.target.open; }, true);
  draw(); ask.watch();
  if (st.looking) looked(st.looking);
}

// ---------- our week ----------
async function showWeek(box, ctx) {
  const P = ctx.parts, stop = P.waiting(box), w = await ctx.api(API + 'week');
  stop();
  if (!box.isConnected) return false;
  box.innerHTML = w.error ? P.wrong(w.error) : weekHtml(P, w);
  box.onclick = e => { if (e.target.closest('[data-a="again"]')) showWeek(box, ctx); };
  return !w.error;
}
async function weekWork(el, ctx) {
  el.innerHTML = `<h2 tabindex="-1">Our week</h2><div></div><div class="acts"></div>`;
  const box = el.querySelector('div') ?? el;
  if (!await showWeek(box, ctx)) return;
  const done = el.querySelector('.acts'); // it stays until a person has read it
  if (done) { done.innerHTML = ctx.parts.btn('Done', { a: 'seen', kind: 'go' }); done.onclick = e => { if (e.target.closest('[data-a="seen"]')) ctx.act(API + 'week/seen', {}); }; }
}

// ---------- clients ----------
async function clients(el, ctx) {
  const P = ctx.parts, stop = P.waiting(el), r = await ctx.api(API + 'clients');
  stop();
  if (!el.isConnected) return;
  el.innerHTML = r.error ? P.wrong(r.error) : clientsHtml(P, r.rows, ctx.owner);
  el.onclick = async e => {
    const t = e.target.closest('[data-a]');
    if (!t || t.disabled) return;
    const { a, v } = t.dataset;
    if (a === 'again') return clients(el, ctx);
    if (a === 'pdf') {
      const out = await ctx.api(`${API}reports/${encodeURIComponent(v)}/pdf`);
      return out.error ? P.toast(out.error) : files.save(out.src, out.name);
    }
    const [id, brandId] = String(v).split('-').map(Number), path = which => `${API}clients/${id}/${which}`;
    if (a === 'startrep') return ctx.act(path('start'), { brandId });
    if (a === 'stoprep') return P.ask({
      title: `Stop reports for ${r.rows.find(x => x.id === id && x.brandId === brandId)?.name}?`,
      body: '<p>A report that is open is closed.</p>', yes: 'Stop reports',
      onYes: async () => (await ctx.act(path('stop'), { brandId })).error,
    });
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
  el.oninput = e => {
    if (e.target.id === 'rp-hour') S.typed.hour = Number(e.target.value);
    if (e.target.id === 'rp-team') S.typed.teamWrites = e.target.checked;
  };
  el.onsubmit = async e => {
    e.preventDefault();
    const form = e.target, button = form.querySelector('[type="submit"]'), wrong = form.querySelector('[data-wrong]');
    if (button.disabled) return;
    wrong.hidden = true;
    button.disabled = true;
    const r = await ctx.api(API + 'settings', { hour: Number(form.querySelector('#rp-hour').value), teamWrites: form.querySelector('#rp-team').checked });
    button.disabled = false;
    if (!r.error) { S.typed = {}; return P.toast(r.said ?? 'Saved'); }
    wrong.textContent = r.error;
    wrong.hidden = false;
  };
}

export default {
  band: ['report to look at', 'reports to look at'],
  start: { name: 'Make a report', choose: 'customer', step: 'report' },
  views: [
    { id: 'clients', name: 'Clients', line: 'Who gets a report, and when', show: clients },
    { id: 'week', name: 'Our week', line: 'What we did this week', owner: true, show: showWeek },
  ],
  work,
  settings: { line: 'When reports are made, and who may write', show: settings },
};
