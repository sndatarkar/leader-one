// Caller's screens: one call on the work side, what was called lately, and its part of Settings.
// What a person typed or opened lives in S, not in the page, so drawing again never loses it.
import { addNote, clockOf, NOTES, quickTimes, RESULTS } from './rules.mjs';

const IST = 19_800_000, DAY = 86_400_000;
const LANGS = [['mr', 'Marathi'], ['hi', 'Hindi'], ['en', 'English']];
const CODE = { marathi: 'mr', hindi: 'hi', english: 'en', mr: 'mr', hi: 'hi', en: 'en' };
const MAKES = { call: 'caller', email: 'mailer', sample: 'maker', quote: 'quoter' }; // the tool behind each next step
const WEEK = [[1, 'Monday'], [2, 'Tuesday'], [3, 'Wednesday'], [4, 'Thursday'], [5, 'Friday'], [6, 'Saturday'], [0, 'Sunday']];

export const S = { lang: '', jobs: {}, typed: {}, open: link => { location.href = link; } }; // open: hands the number to Windows. Tests put their own here
try { S.lang = localStorage.getItem('clLang') || ''; } catch { /* no storage */ }
// On this PC, Call opens Phone Link, unless this person chose only the number
export const opensPhone = () => { try { return localStorage.getItem('clOpens') !== 'number'; } catch { return true; } };
const sending = new Set(); // one result for one job at a time, also through a redraw

const india = t => new Date(t + IST).toISOString().slice(0, 10);
const cap = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);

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
export const langOf = (j, st) => st.lang || (CODE[j.language] ?? (S.lang || 'mr'));

export function resultBody(result, st, more = {}) {
  return { result, note: st.note?.trim() || undefined, contactId: st.dialled, ...more };
}

// Since Call was pressed, up to Stop or now. Undefined when nobody pressed it, or when it was forgotten for 4 hours
export function secondsOf(st, now) {
  if (st.from0 === undefined) return undefined;
  const s = Math.max(0, Math.floor(((st.to0 ?? now) - st.from0) / 1000));
  return s > 14_400 ? undefined : s;
}

// Is the person on a call? The last one that was pressed counts, until Stop, a result, or an hour, because Stop is easily forgotten
export function onCall(jobs, now) {
  const last = Object.values(jobs).filter(x => x.from0 !== undefined).sort((a, b) => b.from0 - a.from0)[0];
  return !!last && last.to0 === undefined && now - last.from0 < 3_600_000;
}

// The details to save: only what was changed. An email or a number is added, so an empty box there means nothing
const BOXES = [['person', 'cl-person', 'Person'], ['email', 'cl-email', 'Another email'], ['phone', 'cl-number', 'Another number'], ['website', 'cl-web', 'Website']];
export function detailsBody(j, st) {
  const out = {};
  for (const [k] of BOXES) {
    const v = st.det?.[k]?.trim();
    if (v !== undefined && v !== (k in j.about ? j.about[k] ?? '' : '')) out[k] = v;
  }
  return out;
}
// The box a refusal is about, '' when it isn't clear
function detailBox({ error, field }, body) {
  const about = [[/email/, 'email'], [/phone number/, 'phone'], [/website/, 'website']].find(([re, k]) => re.test(error) && k in body)?.[1], only = Object.keys(body);
  const k = field ?? about ?? (only.length === 1 ? only[0] : '');
  return BOXES.find(x => x[0] === k)?.[1] ?? '';
}

// The result a key chooses, '' when it chooses none
export function keyResult(e, dialogOpen) {
  if (dialogOpen || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return '';
  if (e.target?.isContentEditable || /^(input|textarea|select)$/i.test(e.target?.tagName ?? '')) return '';
  return RESULTS.find(r => r.key && String(r.key) === e.key)?.id ?? '';
}

// When to call back. A day without a time may be today
export function backTime(P, date, time, now) {
  if (!date || date < india(now)) return { box: 'wd', error: 'Choose today or a later day.' };
  const dueAt = P.toTime(date, time || '00:00');
  if (time && !(dueAt > now)) return { box: 'wt', error: 'Choose a time later than now.' };
  return { dueAt, when: time ? 'at' : 'day' };
}
export function laterTime(P, date, time, now) {
  if (!date || date <= india(now)) return { box: 'wd', error: 'Choose a day after today.' };
  return { dueAt: P.toTime(date, time || '00:00'), when: time ? 'at' : 'day' };
}

export const waUrl = (number, message) => `https://wa.me/${String(number).replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;

const say = (P, text, lang, day) => `<div class="say"><p${lang ? ` lang="${P.esc(lang)}"` : ''}>${P.esc(text)}</p>${day ? `<small>${P.esc(day)}</small>` : ''}</div>`;

function whenForm(P, st, now, hours) {
  const later = st.panel === 'later', first = india(later ? now + DAY : now);
  const quick = later ? [] : quickTimes(now, hours);
  return `${quick.length ? `<div class="fl" role="group" aria-label="Quick times">${quick.map(x => P.btn(x.label, { a: 'quick', v: x.dueAt })).join('')}</div>` : ''}<form novalidate class="f"><div class="fr">${P.field({ id: 'wd', label: 'Day', type: 'date', value: st.date ?? first, more: `min="${first}"` })}${P.field({ id: 'wt', label: later ? 'Time, if it matters' : 'Time (you can leave it empty)', type: 'time', value: st.time })}</div><div class="fl">${P.btn('Save', { kind: 'go' })}${P.btn('Go back', { a: 'back' })}</div></form>`;
}

function notHere(P, next, tools) {
  const names = next.filter(t => MAKES[t] && !tools.some(x => x.id === MAKES[t] && x.on)).map(t => cap(MAKES[t]));
  if (!names.length) return '';
  const all = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)} are` : `${names[0]} is`;
  return `<p class="s">${P.esc(all)} not here yet, so this is saved as a reminder in Today.</p>`;
}

function answer(j, st, env) {
  const P = env.parts, { esc, btn } = P, lang = langOf(j, st), back = btn('Go back', { a: 'back' });
  if (st.panel === 'yes') return `<p>Good. What happens next?</p><div class="fl">${j.next.map(t => btn(P.STEP[t] ?? t, { a: 'next', v: t })).join('')}${back}</div>${notHere(P, j.next, env.tools)}`;
  if (st.panel === 'back' || st.panel === 'nextcall') return `<p>When do they want a call?</p>${whenForm(P, st, env.now, j.hours)}`;
  if (st.panel === 'keep') return `<p>You typed new details. Save the details too?</p><div class="fl">${btn('Save them', { a: 'keep', kind: 'go' })}${btn('Leave them out', { a: 'leave' })}${back}</div>`;
  if (st.panel === 'which') return `<p>Which number was wrong?</p><div class="fl">${j.numbers.map(n => btn(n.value, { a: 'which', v: n.id })).join('')}${back}</div>`;
  if (st.panel === 'details') {
    if (j.whatsapp) return `${P.field({ id: 'cl-msg', label: 'Message', type: 'textarea', value: st.msg?.[lang] ?? j.message[lang], more: `lang="${lang}"` })}<p class="s">WhatsApp opens with this message. You press send there.</p><div class="acts">${btn('Open WhatsApp', { a: 'wa', kind: 'go' })}${back}</div>`;
    const way = j.email ? btn('Write email', { a: 'email' }) : btn('Add a number or email', { href: '/customers/' + encodeURIComponent(j.customer.id) });
    return `${P.msg('warn', 'WhatsApp needs a mobile number.', '', way)}<div class="acts">${back}</div>`;
  }
  return `<div class="res">${RESULTS.filter(r => r.key).map(r => `<button type="button" class="btn" data-a="res" data-v="${esc(r.id)}">${esc(r.name)}<kbd>${esc(r.key)}</kbd></button>`).join('')}<button type="button" class="btn no" data-a="res" data-v="never">Never contact</button></div>`;
}

// Pressing Call, or why not. The number always stands there, to dial by hand
function callHtml(j, st, env) {
  const P = env.parts, { esc, btn } = P, { pace } = j, seconds = secondsOf(st, env.now), first = !st.panel || st.panel === 'later';
  const now = st.practice ? 'This is the practice app, so nobody is called.' : !opensPhone() ? 'Dial it on your phone.' : st.noLink ? "This number can't be opened. Dial it on your phone." : 'Phone Link opens with this number. If it waits there, press Call in it. If it does not open, dial the number on your phone.';
  let h = pace.stop ? P.msg('warn', pace.stop, '', pace.held && env.owner ? btn('Carry on', { a: 'carryon' }) : '') : '';
  h += `<div class="acts">${pace.stop ? '' : j.numbers.map((n, i) => btn(`Call ${n.value}`, { a: 'dial', v: n.id, icon: 'Call', kind: !i && first ? 'go' : '' })).join('')}${btn('Move to later', { a: 'later' })}</div>`;
  h += j.numbers.map(n => `<div class="fl"><span class="dial n">${esc(n.value)}</span>${btn('Copy number', { a: 'copy', v: n.id, icon: 'Copy' })}${n.person ? `<span>Ask for ${esc(n.person)}</span>` : ''}</div>`).join('');
  if (seconds !== undefined) h += `<div class="fl"><span>Since you pressed Call <b class="n" data-timer>${clockOf(seconds)}</b></span>${st.to0 === undefined ? btn('Stop', { a: 'stop' }) : ''}</div><p class="s">${now}</p>`;
  return h + (pace.quiet ? `<p class="s">${esc(pace.quiet)}</p>` : '');
}
// A box for a detail. Its refusal is drawn with it, so it outlives a new drawing
function detail(P, st, id, more) {
  const box = P.field({ id, ...more, more: `autocomplete="off"${st.bad?.id === id ? ' aria-invalid="true"' : ''}` });
  return st.bad?.id === id ? box.replace('role="alert" hidden></p>', () => `role="alert">${P.icon('Warning')}${P.esc(st.bad.text)}</p>`) : box;
}
const short = s => (String(s ?? '').length > 200 ? `${String(s).slice(0, 200).trimEnd()}…` : s); // a long email would fill the screen

export function workHtml(j, st, env) {
  const P = env.parts, { esc, btn } = P, c = j.customer, lang = langOf(j, st), panel = st.panel || '';
  const at = [c.kind, c.area].filter(Boolean).join(' in '), here = '/customers/' + encodeURIComponent(c.id), first = j.numbers[0], d = st.det ?? {};
  // 1: the call
  let h = `<h2 tabindex="-1">Call ${esc(c.name)}</h2><p>${at ? `${esc(at)}. ` : ''}<a class="lnk" href="${esc(here)}">Open customer</a></p>`;
  h += [...new Set([j.why, j.line, j.note].filter(Boolean))].map(x => `<p class="s">${esc(x)}</p>`).join('');
  if (!j.client) h += `<p class="s">${j.wrote ? `Wrote on ${P.day(j.wrote.at)}. ${j.wrote.left} ${j.wrote.left === 1 ? 'day' : 'days'} left.` : `No written question in the last 7 days.${j.promised ? '' : ' Email them first.'}`}</p>`;
  if (j.triedAt) h += `<p class="s">Last try: ${P.day(j.triedAt)}, ${P.time(j.triedAt)}</p>`;
  h += first ? callHtml(j, st, env) : P.msg('warn', 'No phone number', 'Add it to the customer first.', btn('Open customer', { href: here })) + `<div class="acts">${btn('Move to later', { a: 'later' })}</div>`;
  if (panel === 'later') h += `<h3>Move to when?</h3>${whenForm(P, st, env.now, j.hours)}`;
  const chips = j.lines ? chipsOf(P, 'Caller', j.lines) : '';
  // 3: what to say. How it went stands before it, in reach beside the list
  let talk = '';
  if (j.said?.text) talk = `<h3>What they last said</h3>${say(P, j.said.text, CODE[String(j.said.language).toLowerCase()] ?? (/[\u0900-\u097f]/.test(j.said.text) ? 'mr' : ''), P.day(j.said.at))}`;
  else if (j.talk?.text) talk = `<h3>Last phone talk</h3>${say(P, j.talk.text, '', P.day(j.talk.at))}`;
  talk += `<h3>What to say</h3><div class="fl" role="group" aria-label="Language">${LANGS.map(([v, t]) => btn(t, { a: 'lang', v, more: `aria-pressed="${v === lang}"` })).join('')}</div>${say(P, j.say[lang], lang)}${chips ? `<p class="fl" style="margin:8px 0">${chips}</p>` : ''}<p class="s">${j.from === 'claude' ? `${chips ? 'It rests on' : 'Claude wrote this from'} what ${esc(env.name)} knows. Read it before you say it.` : 'This is your standard opening.'}</p>${askPart(P, j.lines?.asked)}`;

  // 2: how it went. Without a number there is nothing to report, only Never contact
  let went = `<h3>How did the call go?</h3>${st.error ? `<p class="err" role="alert" tabindex="-1">${P.icon('Warning')}${esc(st.error)}</p>` : ''}`;
  if (!first) went += panel === 'keep' ? answer(j, st, env) : `<div class="acts">${btn('Never contact', { a: 'res', v: 'never' })}</div>`;
  else went += answer(j, st, env) + P.field({ id: 'cl-note', label: 'Note, if you want to add one', type: 'textarea', value: st.note }) + `<div class="fl" role="group" aria-label="Quick notes">${NOTES.map(x => btn(x, { a: 'note', v: x, icon: 'Add' })).join('')}</div>`;

  // 4: details, and what they may say
  const known = j.about.emails.length ? `Saved: ${j.about.emails.join(', ')}` : '';
  let about = `<h3>Details</h3><form novalidate data-details>${BOXES.map(([k, id, label]) => detail(P, st, id, { label: k === 'email' && !known ? 'Email' : k === 'phone' && !first ? 'Number' : label, value: d[k] ?? j.about[k] ?? '', type: { email: 'email', phone: 'tel' }[k], help: k === 'email' ? known : '' })).join('')}${btn('Save details')}</form>`;
  if (j.answers.length) about += `<h3>What they may say</h3><div class="asks">${j.answers.map((x, i) => `<div>${btn(x.they, { a: 'ans', v: i, icon: st.ans === i ? 'Down' : 'Next', more: `aria-expanded="${st.ans === i}"` })}${st.ans === i ? say(P, x.say) : ''}</div>`).join('')}</div>`;

  // 5: what happened so far, and this PC
  let far = j.sofar.length ? `<h3>So far</h3>${j.sofar.map(x => P.historyLine({ ...x, text: short(x.text), said: short(x.said) }, env.tools.find(y => y.id === x.tool)?.name)).join('')}` : '';
  if (j.facts.length) far += `<h3>Good to know</h3><ul class="know">${j.facts.map(f => `<li>${esc(f)}</li>`).join('')}</ul>`;
  far += `<h3>On this PC, Call opens</h3><div class="fl" role="group" aria-label="On this PC, Call opens">${[['phone', 'Phone Link'], ['number', 'Only the number']].map(([v, text]) => btn(text, { a: 'opens', v, more: `aria-pressed="${(v === 'phone') === opensPhone()}"` })).join('')}</div>`;
  far += `<h3>When a promised call is due</h3><p class="s">${esc(env.name)} says so while it is open in your browser.</p><div class="fl">${btn('Also show it in Windows', { a: 'windows', more: `aria-pressed="${P.inWindows()}"` })}</div>`;
  return `<div class="clw"><div class="clg"><section>${h}</section><section data-went>${went}</section><section>${talk}</section><section>${about}</section><section>${far}</section></div></div>`;
}

export function doneHtml(P, j) {
  if (!j.lately.length) return P.empty('hello', 'No calls yet', 'Your calls are listed here once you save a result.');
  const line = (name, x) => `<tr><th scope="row">${name}</th><td class="n">${Number(x.calls)}</td><td class="n">${Number(x.answered)}</td><td class="n">${Number(x.interested)}</td></tr>`;
  return `<div class="scroll"><table class="dt"><thead><tr><th scope="col">When</th><th scope="col">Calls</th><th scope="col">Answered</th><th scope="col">Interested</th></tr></thead><tbody>${line('Today', j.today)}${line('This week', j.week)}${line('Last week', j.lastWeek)}</tbody></table></div>${j.early ? '<p class="s">Too early to judge</p>' : ''}<h3>Last calls</h3>${j.lately.map(x => P.row({ href: '/customers/' + encodeURIComponent(x.customerId), title: x.name, line: [RESULTS.find(r => r.id === x.result)?.name ?? x.result, x.note, x.seconds != null && `${clockOf(x.seconds)} since Call`].filter(Boolean).join('. '), time: `${P.day(x.at)}, ${P.time(x.at)}` })).join('')}`;
}

// ---------- settings (pure) ----------
const PAIRS = [0, 1, 2, 3, 4, 5, 6, 7];
const boxId = (kind, brand, lang) => `cl-${kind}-${Number(brand)}-${lang}`;
export function values(s) {
  const v = { 'cl-target': s.target, 'cl-most': s.most, 'cl-start': s.start, 'cl-end': s.end };
  for (const [d] of WEEK) v['cl-day-' + d] = s.days.includes(d);
  for (const b of s.brands) for (const i of PAIRS) { v[boxId('they', b.id, i)] = b.answers[i]?.they ?? ''; v[boxId('ans', b.id, i)] = b.answers[i]?.say ?? ''; }
  for (const b of s.brands) for (const [l] of LANGS) { v[boxId('say', b.id, l)] = b.say[l]; v[boxId('msg', b.id, l)] = b.message[l]; }
  return v;
}
export function settingsBody(v, brands) {
  const words = (kind, id) => Object.fromEntries(LANGS.map(([l]) => [l, String(v[boxId(kind, id, l)] ?? '')]));
  const pairs = id => PAIRS.map(i => ({ they: String(v[boxId('they', id, i)] ?? ''), say: String(v[boxId('ans', id, i)] ?? '') })).filter(x => x.they.trim() || x.say.trim());
  return { target: Number(v['cl-target']), most: Number(v['cl-most']), days: WEEK.map(([d]) => d).filter(d => v['cl-day-' + d]), start: Number(v['cl-start']), end: Number(v['cl-end']),
    brands: brands.map(b => ({ id: b.id, name: b.name, say: words('say', b.id), message: words('msg', b.id), answers: pairs(b.id) })) };
}
// which box a refusal is about, '' when it is about none in particular
export function badBox(error, v) {
  if (/calls in all/.test(error)) return 'cl-most';
  if (/calls a day/.test(error)) return 'cl-target';
  if (/both what they say/.test(error)) return Object.keys(v).find(k => /^cl-(they|ans)-/.test(k) && !String(v[k]).trim() && String(v[k.replace(/^cl-(they|ans)/, (_, x) => (x === 'ans' ? 'cl-they' : 'cl-ans'))]).trim()) ?? '';
  if (/answer is too long/.test(error)) return Object.keys(v).find(k => String(v[k]).trim().length > (/^cl-they-/.test(k) ? 120 : /^cl-ans-/.test(k) ? 600 : Infinity)) ?? '';
  if (/calling hours/.test(error)) return 'cl-end';
  const kind = /opening/.test(error) ? 'say' : /WhatsApp message/.test(error) ? 'msg' : '';
  const long = /too long/.test(error);
  if (!kind && !long) return '';
  return Object.keys(v).find(k => (long ? /^cl-(say|msg)-/.test(k) && String(v[k]).trim().length > 1000 : k.startsWith(`cl-${kind}-`) && !String(v[k]).trim())) ?? '';
}

export function settingsHtml(P, s, typed) {
  const { esc, field, btn } = P, v = { ...values(s), ...typed };
  const hour = h => `${h % 12 || 12}:00 ${h % 24 < 12 ? 'am' : 'pm'}`;
  const hours = (id, label, from) => field({ id, label, value: v[id], options: Array.from({ length: 24 }, (_, i) => [i + from, hour(i + from)]) });
  const area = (kind, b, l, label) => field({ id: boxId(kind, b.id, l), label, type: 'textarea', value: v[boxId(kind, b.id, l)], more: `lang="${l}" maxlength="1000"` });
  return `<form novalidate>${field({ id: 'cl-target', label: 'Ordinary calls a day', type: 'number', value: v['cl-target'], more: 'min="1" max="30"' })}${field({ id: 'cl-most', label: 'Calls in all, with the promised ones', type: 'number', value: v['cl-most'], more: 'min="1" max="40"', help: 'For each person who calls. 30 and 40 are the most, to keep your number safe.' })}<div class="fr">${hours('cl-start', 'From', 0)}${hours('cl-end', 'To', 1)}</div><div class="f" role="group" aria-labelledby="cl-days"><span class="lab" id="cl-days">Days</span><div class="fl">${WEEK.map(([d, t]) => `<label class="ck"><input type="checkbox" id="cl-day-${d}"${v['cl-day-' + d] ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div></div><p class="s">{name} becomes the customer's name and {brand} yours.</p>${s.brands.map(b => `<h3>${esc(b.name)}</h3>${LANGS.map(([l, t]) => area('say', b, l, `Opening in ${t}`) + area('msg', b, l, `WhatsApp message in ${t}`)).join('')}<h3>What they may say to ${esc(b.name)}</h3><p class="s">Read each answer before you use it. Empty ones are left out.</p>${PAIRS.map(i => field({ id: boxId('they', b.id, i), label: `They say, ${i + 1}`, value: v[boxId('they', b.id, i)], more: 'maxlength="120"' }) + field({ id: boxId('ans', b.id, i), label: `Your answer, ${i + 1}`, type: 'textarea', value: v[boxId('ans', b.id, i)], more: 'maxlength="600"' })).join('')}`).join('')}<p class="err" data-wrong role="alert" hidden></p>${btn('Save', { kind: 'go' })}</form>`;
}

// ---------- drawing and doing ----------
// One listener for the number keys, whatever was drawn last
let keys = null, ticking = null;
if (typeof document !== 'undefined') document.addEventListener('keydown', e => keys?.(e));

export async function work(el, job, ctx) {
  el.dataset.kept = ''; // a note, a day or a message lives in S, so the list may be drawn again each minute
  const P = ctx.parts, n = String(job.id).replace(/^step-/, ''), url = `/api/caller/jobs/${encodeURIComponent(n)}`;
  const stop = P.waiting(el);
  let j = await ctx.api(url);
  stop();
  if (!el.isConnected) return;
  if (j.error) {
    el.innerHTML = P.wrong(j.error);
    el.onclick = e => { if (e.target.closest('[data-a="again"]')) work(el, job, ctx); };
    return;
  }
  ctx.onCall = () => onCall(S.jobs, Date.now()); // the frame's message for a promised call waits for it
  const drawn = Date.now();
  let st = S.jobs[job.id] ??= {};
  const focus = sel => el.querySelector(sel)?.focus();
  // Other lines stand there now. What a person typed in the message stays
  const ask = asking(el, ctx, 'caller', { d: () => (j.lines?.asked ? Object.assign(j.lines, { ref: `call:${j.id}` }) : null), redraw: () => draw(), renew: async again => {
    const now = await ctx.api(url);
    if (!el.isConnected) return;
    if (now.error) return ctx.refresh();
    j = now;
    if (again) P.toast('The lines were written again');
    draw();
  } });
  const draw = () => { // someone may be typing: the cursor stays where it is
    const a = typeof document === 'undefined' ? null : document.activeElement, id = a?.id && el.contains(a) ? a.id : '', at = id ? [a.selectionStart, a.selectionEnd] : [], again = ask.hold(), asks = a?.closest?.('.askc') && el.contains(a);
    el.innerHTML = workHtml(j, st, { parts: P, name: ctx.name, tools: ctx.tools, owner: ctx.owner, now: Date.now() });
    again();
    if (asks && !id) return el.querySelector('.askc button, .askc summary')?.focus({ preventScroll: true });
    const box = id && el.querySelector(`#${CSS.escape(id)}`);
    if (!box) return;
    box.focus({ preventScroll: true });
    if (at[0] != null) box.setSelectionRange(...at); // null in an email or a date box
  };
  clearInterval(ticking);
  ticking = setInterval(() => { // only the text, so nothing typed or focused is touched
    if (!el.isConnected) return clearInterval(ticking);
    const box = el.querySelector('[data-timer]'), s = secondsOf(st, Date.now());
    if (box && s !== undefined) box.textContent = clockOf(s);
  }, 1000);
  ticking.unref?.(); // a test ends without waiting for it

  // Typed and not saved yet: saved first, or the reason stands beside its box and nothing goes on
  async function saveDetails() {
    const body = detailsBody(j, st);
    st.bad = undefined;
    if (!Object.keys(body).length) return true;
    const r = await ctx.api(`customers/${encodeURIComponent(j.customer.id)}/change`, body);
    if (r.error) return refused(r, body);
    for (const k of Object.keys(body)) if (st.det?.[k]?.trim() === body[k]) delete st.det[k]; // typed on meanwhile: that stays
    const now = await ctx.api(url);
    if (!now.error) j = now;
    return r;
  }
  function refused(r, body) {
    const { error } = r, id = detailBox(r, body);
    Object.assign(st, { bad: id ? { id, text: error } : undefined, error: id ? '' : error });
    if (el.isConnected) { draw(); focus(id ? `#${id}` : '.err[tabindex]'); }
    return false;
  }

  // saved: only the note and the number are kept, for Undo or the same call later. Refused: everything typed is still there
  async function send(path, body, leave) {
    if (sending.has(job.id)) return {};
    sending.add(job.id);
    try { if (!leave && !await saveDetails()) return { error: st.bad?.text ?? st.error }; } finally { sending.delete(job.id); }
    sending.add(job.id);
    const kept = st;
    S.jobs[job.id] = { note: st.note, ...(st.dialled && { dialled: st.dialled }) };
    let r;
    try { r = await ctx.act(path, body); } finally { sending.delete(job.id); }
    if (r.error) {
      st = S.jobs[job.id] = kept;
      st.error = r.error;
      if (el.isConnected) { draw(); focus('.err[tabindex]'); }
    }
    return r;
  }
  const result = (id, more, leave) => {
    if (id === 'wrong' && st.dialled === undefined && j.numbers.length > 1) { st.leave = leave; return open('which', '[data-a="res"][data-v="wrong"]'); } // a guess could lose their good number
    const seconds = secondsOf(st, Date.now()); return send(url + '/result', resultBody(id, { ...st, dialled: st.dialled ?? j.numbers[0]?.id }, { ...(seconds !== undefined && { seconds }), ...more }), leave);
  };
  const open = (panel, from) => {
    Object.assign(st, { panel, from, date: undefined, time: undefined, error: '' });
    draw();
    focus(panel === 'yes' ? '[data-a="next"]' : panel === 'keep' ? '[data-a="keep"]' : panel === 'which' ? '[data-a="which"]' : panel === 'details' ? '#cl-msg, [data-a="email"], .msg a' : '#wd');
    if (panel !== 'later') el.querySelector('[data-went]')?.scrollIntoView({ block: 'nearest' }); // a key works from the top of the page too
  };
  const never = leave => P.ask({
    title: `Never contact ${j.customer.name}?`, body: '<p>No tool will call, email or remind them, for any brand.</p>', yes: 'Never contact', kind: 'bad',
    onYes: async () => (await result('never', {}, leave)).error,
  });
  const choose = async id => {
    const from = `[data-a="res"][data-v="${id}"]`;
    if (sending.has(job.id)) return;
    if (st.from0 !== undefined) st.to0 ??= Date.now(); // the call is over once they say how it went
    const typed = Object.keys(detailsBody(j, st)).length;
    if (typed && ['no', 'wrong', 'never'].includes(id)) { st.then = id; return open('keep', from); }
    if (typed && ['interested', 'details', 'back'].includes(id)) { // first, so what comes next knows the new address
      sending.add(job.id);
      try { if (!await saveDetails()) return; } finally { sending.delete(job.id); }
      if (!el.isConnected) return;
    }
    if (id === 'interested') return open('yes', from);
    if (id === 'details') return open('details', from);
    if (id === 'back') return open('back', from);
    return id === 'never' ? never() : result(id);
  };

  const callBack = t => result(st.panel === 'back' ? 'back' : 'interested', { ...t, ...(st.panel === 'nextcall' && { next: 'call' }) });
  el.onclick = async e => {
    const t = e.target.closest('[data-a]');
    if (!t) return;
    const { a, v } = t.dataset;
    if (a === 'dial') { // a person pressed it. Nothing else calls this, also not when the next call opens
      const r = await ctx.api(url + '/dial', { contactId: Number(v) }); // the pace, never contact, or done by someone else since this page was drawn
      if (r.again) return;
      if (r.error) {
        P.toast(r.error);
        const now = await ctx.api(url);
        if (!el.isConnected) return;
        if (now.error) return ctx.refresh();
        j = now; draw(); return focus('[data-a="copy"]');
      }
      Object.assign(st, { dialled: Number(v), from0: Date.now(), to0: undefined, noLink: !r.link, practice: r.practice });
      if (r.link && opensPhone()) S.open(r.link);
      if (!el.isConnected) return;
      draw(); return focus(`[data-a="dial"][data-v="${Number(v)}"]`);
    }
    if (a === 'stop') { st.to0 = Date.now(); draw(); return focus('[data-a="dial"]'); }
    if (a === 'carryon') return ctx.act('/api/caller/carry-on');
    if (a === 'opens') {
      try { localStorage.setItem('clOpens', v); } catch { /* no storage */ }
      draw(); return focus(`[data-a="opens"][data-v="${v}"]`);
    }
    if (a === 'windows') {
      const on = !P.inWindows();
      try { // the browser asks only the first time
        if (on && await Notification.requestPermission() !== 'granted') throw 0;
        localStorage.setItem('dueWindows', on ? '1' : '0');
      } catch { P.toast("Your browser doesn't allow messages from this page. Allow them in its settings, then try again."); }
      if (!el.isConnected) return document.querySelector('[data-a="windows"]')?.setAttribute('aria-pressed', P.inWindows()); // the page was drawn again while the browser asked
      draw(); return focus('[data-a="windows"]');
    }
    if (a === 'ans') { const i = Number(v); st.ans = st.ans === i ? undefined : i; draw(); return focus(`[data-a="ans"][data-v="${i}"]`); }
    if (a === 'note') { st.note = addNote(st.note, v); draw(); return focus(`[data-a="note"][data-v="${v}"]`); }
    if (a === 'quick') return callBack({ dueAt: Number(v), when: 'at' });
    if (a === 'keep' || a === 'leave') { const leave = a === 'leave'; if (st.then !== 'never') return result(st.then, {}, leave); return never(leave); }
    if (a === 'which') { st.dialled = Number(v); return result('wrong', {}, st.leave); }
    if (a === 'copy') {
      st.dialled = Number(v); // dialled by hand
      try { await navigator.clipboard.writeText(j.numbers.find(x => x.id === Number(v)).value); P.toast('Number copied'); }
      catch { P.toast('Not copied. Select the number and copy it.'); }
      return;
    }
    if (a === 'lang') {
      st.lang = S.lang = v;
      try { localStorage.setItem('clLang', v); } catch { /* no storage */ }
      draw(); return focus(`[data-a="lang"][data-v="${v}"]`);
    }
    if (a === 'later') return open('later', '[data-a="later"]');
    if (a === 'back') { const { from } = st; st.panel = ''; draw(); return focus(from); }
    if (a === 'res') return choose(v);
    if (a === 'next') return v === 'call' ? open('nextcall', st.from) : result('interested', { next: v });
    if (a === 'email') return result('details', { next: 'email' });
    if (a === 'wa') {
      if (sending.has(job.id)) return;
      const tab = window.open('', '_blank'), to = waUrl(j.whatsapp, el.querySelector('#cl-msg').value); // inside the click, or the browser blocks it
      if (!tab) { st.error = 'Your browser blocked WhatsApp. Allow pop-ups for this page, then try again.'; draw(); return focus('.err[tabindex]'); }
      tab.opener = null;
      let r = {};
      try { r = await result('details'); } finally { if (r.ok) tab.location = to; else tab.close(); } // refused, such as Never contact a moment ago: then nobody is written to
      return;
    }
  };
  el.oninput = e => {
    const { id, value } = e.target;
    if (id === 'cl-note') st.note = value;
    if (id === 'wd') st.date = value;
    if (id === 'wt') st.time = value;
    const k = BOXES.find(x => x[1] === id)?.[0];
    if (k) { (st.det ??= {})[k] = value; if (st.bad?.id === id) st.bad = undefined; }
    if (id === 'cl-msg') (st.msg ??= {})[langOf(j, st)] = value;
  };
  el.onsubmit = async e => {
    e.preventDefault();
    if (e.target.matches('[data-details]')) {
      if (sending.has(job.id)) return;
      if (!Object.keys(detailsBody(j, st)).length) return P.toast('Nothing new to save');
      sending.add(job.id);
      let r;
      try { r = await saveDetails(); } finally { sending.delete(job.id); }
      if (!r) return;
      if (el.isConnected) draw(); // not the whole page: they are still talking and typing
      return P.toast(r.said, { undo: r.undo && (async () => { const x = await ctx.api('undo', { token: r.undo }); P.toast(x.error || x.said); await ctx.refresh(); }) });
    }
    const later = st.panel === 'later', date = el.querySelector('#wd').value, time = el.querySelector('#wt').value;
    const t = (later ? laterTime : backTime)(P, date, time, Date.now());
    ['wd', 'wt'].forEach(id => P.fieldError(el, id, t.box === id ? t.error : ''));
    if (t.error) return;
    const { dueAt, when } = t;
    if (later) return send(`steps/${encodeURIComponent(n)}/move`, { dueAt, when });
    return callBack({ dueAt, when });
  };
  keys = e => {
    if (!el.isConnected || !el.checkVisibility() || sending.size || Date.now() - drawn < 700 || !j.numbers.length || // a key tapped twice is not a result for the next person
      (st.panel && st.panel !== 'later')) return;
    const id = keyResult(e, !!document.querySelector('dialog[open]'));
    if (id) { e.preventDefault(); choose(id); }
  };
  draw(); ask.watch();
}

// ---------- Done lately ----------
async function done(el, ctx) {
  const P = ctx.parts, stop = P.waiting(el), j = await ctx.api('/api/caller/numbers');
  stop();
  if (!el.isConnected) return;
  el.innerHTML = j.error ? P.wrong(j.error) : doneHtml(P, j);
  el.onclick = e => { if (e.target.closest('[data-a="again"]')) done(el, ctx); };
}

// ---------- settings ----------
async function settings(el, ctx) {
  const P = ctx.parts, stop = P.waiting(el), s = await ctx.api('/api/caller/settings');
  stop();
  if (!el.isConnected) return;
  el.onclick = e => { if (e.target.closest('[data-a="again"]')) settings(el, ctx); };
  if (s.error) { el.innerHTML = P.wrong(s.error); return; }
  el.innerHTML = settingsHtml(P, s, S.typed);
  const box = e => e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  el.oninput = el.onchange = e => { if (e.target.id) S.typed[e.target.id] = box(e); };
  el.onsubmit = async e => {
    e.preventDefault();
    const form = e.target, button = form.querySelector('[type="submit"]'), wrong = form.querySelector('[data-wrong]');
    if (button.disabled) return;
    button.disabled = true;
    const v = Object.fromEntries([...form.querySelectorAll('input, select, textarea')].map(x => [x.id, x.type === 'checkbox' ? x.checked : x.value]));
    Object.keys(v).forEach(id => P.fieldError(form, id, ''));
    wrong.hidden = true;
    const r = await ctx.api('/api/caller/settings', settingsBody(v, s.brands));
    button.disabled = false;
    if (!r.error) { S.typed = {}; return P.toast(r.said ?? 'Saved'); }
    const id = badBox(r.error, v);
    if (id) return P.fieldError(form, id, r.error);
    wrong.textContent = r.error;
    wrong.hidden = false;
  };
}

export default {
  band: ['call to make', 'calls to make'],
  start: { name: 'Call', choose: 'customer', step: 'call' },
  views: [{ id: 'done', name: 'Done lately', line: 'Your last calls, and how many', show: done }],
  work,
  settings: { line: 'Calls a day, calling hours, what to say', show: settings },
};
