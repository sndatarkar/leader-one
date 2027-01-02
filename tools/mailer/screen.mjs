// Mailer's screens: one email or one reply on the work side, its pages, and its part of Settings.
// What a person typed or opened lives in S, not in the page, so drawing again never loses it.

import { meaningOf } from './rules.mjs';

export const S = { typed: {}, saving: {}, timers: {}, mail: {}, replies: {}, q: { write: '', sent: '' }, settings: {}, api: null };
const busy = new Set(); // one change for one email or reply at a time, also through a redraw
const API = '/api/mailer/';
const IST = 19_800_000, DAY = 86_400_000;
const MAKES = { call: 'caller', email: 'mailer', sample: 'maker', quote: 'quoter' };
const LABELS = [['interested', 'Interested'], ['later', 'Later'], ['no', 'Not interested'], ['stop', 'Asked to stop'], ['done', 'Done without an answer']];
const SKIPS = [['not a fit', 'Not a good fit for us'], ['wrong service', 'Wrong service for them'], ['bad draft', 'Nothing useful to say'], ['other', 'Another reason']];
const KIND = { three_pointers: 'Gives three pointers and offers a call', offer_notes: 'Offers the three notes', question: 'Only asks a question', other: 'Written another way' };
const RECORDS = { smtp: 'Sending mail', imap: 'Reading mail', spf: 'SPF record', dkim: 'DKIM record', dmarc: 'DMARC record' };

const cap = s => String(s ?? '').charAt(0).toUpperCase() + String(s ?? '').slice(1);
const web = u => /^https?:\/\//i.test(u ?? '');
const out = (P, url, words) => (web(url) ? `<a class="lnk" href="${P.esc(url)}" target="_blank" rel="noopener noreferrer">${P.esc(words)}</a>` : P.esc(url));
const lang = t => (/[\u0900-\u097f]/.test(t ?? '') ? ' lang="mr"' : '');
const at = (P, t) => `${P.day(t)}, ${P.time(t)}`;
const place = c => [c.kind, c.area].filter(Boolean).join(' in ');
const stars = c => (c.rating ? `${c.rating} ★${c.reviews == null ? '' : ` from ${Number(c.reviews).toLocaleString('en-IN')} reviews`}` : '');
const refUrl = (ref, what) => `${API}emails/${encodeURIComponent(ref)}${what ? '/' + what : ''}`;
const red = (P, text) => (text ? `<p class="err" role="alert" tabindex="-1">${P.icon('Warning')}${P.esc(text)}</p>` : '');

// ---------- one email (pure) ----------
const choosing = m => m.type === 'mail' && !!m.contacts;
export const fields = m => ({ ...(choosing(m) ? { contactId: m.contactId ?? m.contacts[0]?.id ?? null } : { to: m.to ?? '' }), subject: m.subject ?? '', body: m.body ?? '', ...S.typed[m.ref] });

const ahead = (P, m) => (m.dueAt > Date.now() ? `, it goes on ${P.day(m.dueAt)}` : '');
export function stateWords(P, m) {
  if (m.state === 'waiting') return m.holds ? `Waiting: ${m.holds}${ahead(P, m)}.` : 'Leaves as soon as it can, within a minute or two.';
  if (m.state === 'sending') return 'Sending now.';
  if (m.state === 'sent') return `${m.test ? 'Test sent to the owner' : 'Sent'}${m.sentAt ? ` ${at(P, m.sentAt)}` : ''}.`;
  if (m.state === 'failed') return `Not sent. ${cap(m.wrong ?? '')}`.trim();
  if (m.state === 'cancelled') return `Cancelled. ${cap(m.wrong ?? '')}`.trim();
  if (m.state === 'skipped') return 'Skipped.';
  return '';
}

// ---------- what the agent did with it (pure) ----------
// m.asked: { comments: newest first, why }. What askHtml draws
export function askOf({ comments = [], why } = {}) {
  const c = comments[0], comment = c?.text ?? '';
  if (c?.state === 'waits') return { state: 'waiting', comment, why };
  if (c?.state === 'working') return { state: 'writing', comment };
  if (c?.state === 'written' && !c.putBack) return { state: 'again', comment, earlier: c.before };
  return {};
}
const locked = m => askOf(m.asked).state === 'writing'; // nobody types in it or approves it meanwhile
// Somebody typed into the text from before, and another one stands there now. Their words stay in the box until they choose. st.base: the text that they typed into
// st.sent: what this page sent without hearing back. When one of those, or what stands in the box, is what stands there now, there is nothing to choose
const plainly = x => ['to', 'subject', 'body'].map(k => (k === 'body' ? String(x[k] ?? '').replace(/\r\n?/g, '\n') : String(x[k] ?? '').replace(/\s+/g, ' ').trim())).join('\n');
export const mustChoose = (m, st) => m.state === 'draft' && !!S.typed[m.ref] && m.version !== undefined && st.base !== undefined && st.base !== m.version && ![S.typed[m.ref], ...(st.sent ?? [])].some(x => plainly(x) === plainly(m));
// The text that stands there is known, so what somebody typed was typed into it
const settled = (m, st) => { if (S.typed[m.ref] && m.version !== undefined && !mustChoose(m, st)) st.base = m.version; };
function chooser(P, m) {
  return `<div class="po" id="ml-choose" tabindex="-1" style="margin:12px 0 18px">${P.msg('warn', 'There is a new version of this email', 'The box still has the words that you typed. Choose which text goes on.')}<div class="say">${(S.typed[m.ref].to ?? m.to) !== m.to ? `<p>To: ${P.esc(m.to)}</p>` : ''}<p${lang(m.subject)}>${P.esc(m.subject)}</p><p${lang(m.body)}>${P.esc(m.body)}</p></div><div class="fl">${P.btn('Use the new version', { a: 'newer' })}${P.btn('Keep my words', { a: 'mine' })}</div></div>`;
}
const chips = (P, m) => [m.agent && P.writtenByChip(cap(m.agent)), locked(m) ? P.chip('Being written again', '', 'Time') : m.check !== undefined && P.checkedChip(m.check)].filter(Boolean).join(' ');

function claudeHtml(P, c, edit, open, agent) {
  const { esc, btn } = P, segment = c.tier === 'segment';
  const list = items => `<ol class="know">${items.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`;
  let h = '';
  if (c.insight) h += `<p><b>${segment ? 'Common problem in their business:' : 'What it noticed:'}</b> ${esc(c.insight)}${c.tier === 'personal' && c.score != null ? ` <span class="s">(${esc(c.score)} of 12)</span>` : ''}</p>`;
  if (c.why) h += `<p>${c.insight ? '<b>Its guess:</b> ' : ''}${esc(c.why)}</p>`;
  h += c.quotes?.length ? `<p>It read this on their website:</p>${list(c.quotes)}<p class="s">Open the website and check it is still true before you approve.</p>`
    : `<p class="s">${segment ? 'It is not based on their website, so it could suit any business of this type.' : 'There was no website to read, so it used only the Google Maps listing.'}</p>`;
  if (c.critique) h += `<p><b>Why this version:</b> ${esc(c.critique)}</p>`;
  if (c.notes?.length) {
    if (c.ending === 'three_pointers') {
      const read = c.notes.filter(n => n.quote);
      h += `<h3>What each pointer is based on</h3>${read.length ? `<p class="s">Words from their website. Check they are still there before you approve.</p>${list(read.map(n => n.quote))}` : '<p class="s">General advice for this type of business. Nothing was read on their website.</p>'}`;
    } else {
      h += `<h3>Three notes for them</h3><p class="s">${c.ending === 'offer_notes' ? 'This email offers these. If they say yes, check them against the website and send them as your reply.' : 'This email does not offer these. You can still send them in a reply.'}</p>${list(c.notes.map(n => n.note))}${btn('Copy the notes', { a: 'copy' })}`;
    }
  }
  if (edit && c.alternate) h += `<p><b>Other subject:</b> ${esc(c.alternate)}</p>${btn('Use this subject', { a: 'alt' })}`;
  if (edit) h += (c.versions ?? []).map((v, i) => `<details data-d="v${i}"${open.has('v' + i) ? ' open' : ''}><summary>Another version: ${esc(v.subject)}</summary><div class="say"><p${lang(v.body)}>${esc(v.body)}</p></div>${btn('Use this version', { a: 'version', v: i })}</details>`).join('');
  return `<details data-d="claude"${open.has('claude') ? ' open' : ''}><summary>${agent ? 'What it is based on' : 'Written by Claude, and why'}</summary><div class="po">${h}</div></details>`;
}

export function emailHtml(m, st, env) {
  const P = env.parts, { esc, btn, field } = P, c = m.customer ?? {}, f = fields(m), edit = m.state === 'draft', lock = edit && locked(m), shut = lock ? ' readonly' : '', choose = edit && !lock && mustChoose(m, st);
  const open = st.open ?? new Set(), name = c.name || m.to || 'Deleted customer';
  let h = '';
  h += `<h2 tabindex="-1">${edit ? 'Email to' : 'Email for'} ${esc(name)}</h2>`;
  h += `<p>${m.brand ? `For ${esc(m.brand)}. ` : ''}${place(c) ? `${esc(place(c))}. ` : ''}${c.id != null ? `<a class="lnk" href="/customers/${encodeURIComponent(c.id)}">Open customer</a>` : ''}</p>`;
  h += `<p class="s">Rating: ${esc(stars(c) || 'Not checked')}. Website: ${c.website ? out(P, c.website, 'Open website') : 'none saved'}.${c.mapsUrl ? ` ${out(P, c.mapsUrl, 'Open Google Maps')}` : ''}${c.phone ? ` Phone: ${esc(c.phone)}` : ''}</p>`;
  if (c.seen) h += `<p class="s">Our automatic check found: ${esc(c.seen)}. It can be wrong, so open the website before you mention any of this.</p>`;
  h += [m.line, m.note].filter(Boolean).map(x => `<p>${esc(x)}</p>`).join('');
  if ((m.type === 'first' || m.type === 'followup') && m.number > 1) {
    h += `<h3>Email ${Number(m.number)} of 4</h3><p>${m.dueAt ? `Due ${esc(P.day(m.dueAt))}. ` : ''}They have not answered. Give them something new, and leave out that they did not reply.</p>`;
  }
  h += (m.earlier ?? []).map((e, i) => `<details data-d="e${i}"${open.has('e' + i) ? ' open' : ''}><summary>Email ${Number(e.number ?? i + 1)}, sent ${esc(P.day(e.at))}: ${esc(e.subject)}</summary><div class="say"><p${lang(e.body)}>${esc(e.body)}</p></div></details>`).join('');
  if (edit && chips(P, m)) h += `<p class="fl" id="ml-chips" style="margin:12px 0">${chips(P, m)}</p>`;
  if (m.claude) h += claudeHtml(P, m.claude, edit && !lock && !choose, open, m.agent);
  if (choose) h += chooser(P, m);
  if (edit) {
    if (m.wrong) h += P.msg('warn', 'This email came back to you', cap(m.wrong).replace(/\.?$/, '.'));
    const to = choosing(m) ? !m.contacts.length ? P.msg('warn', 'This customer has no email address', 'Add one on their page first.') : field({ id: 'ml-contact', label: 'To', value: f.contactId, options: m.contacts.map(x => [x.id, [x.person, x.value].filter(Boolean).join(', ')]) })
      : field({ id: 'ml-to', label: 'To', value: f.to, more: `maxlength="200"${shut}` });
    h += `<form novalidate class="po">${to}${field({ id: 'ml-subj', label: 'Subject', value: f.subject, more: `maxlength="300" data-leaves${shut}` })}${field({ id: 'ml-body', label: 'Message', type: 'textarea', value: f.body, more: `maxlength="10000" rows="14" data-leaves${lang(f.body)}${shut}` })}</form>`;
    h += `<p class="s" id="ml-saved" role="status">${esc(st.unsaved ? `Not saved. ${st.unsaved}` : lock ? 'You can type again when it is done, or after Stop.' : choose ? 'Not saved yet. Choose a text above.' : 'Changes are saved as you type.')}</p>`;
    if (m.asked && !choose) h += m.asked.no && !['waiting', 'writing'].includes(askOf(m.asked).state) ? `<p class="s">${esc(m.asked.no)}</p>` : P.askHtml(askOf(m.asked));
  } else {
    if (m.state === 'unsure') h += P.msg('warn', 'Was it sent?', 'Look in the Sent folder in Gmail. Is this email there?');
    else h += P.msg(m.state === 'failed' || m.state === 'cancelled' ? 'late' : m.state === 'sent' ? 'ok' : 'info', stateWords(P, m), '');
    h += `<p class="s">To: ${esc(m.to)}</p><p><b>${esc(m.subject)}</b></p>`;
  }
  h += `<h3>How it will look</h3>${st.preview ? `<iframe class="paper" id="ml-frame" title="Preview of the email" sandbox="" width="100%" height="380" srcdoc="${esc(st.preview)}"></iframe>`
    : `<iframe class="paper" id="ml-frame" title="Preview of the email" sandbox="" width="100%" height="380"></iframe>`}<p class="s" id="ml-nopreview" hidden>The preview did not load. ${btn('Try again', { a: 'preview' })}</p>`;
  h += red(P, st.error);
  if (edit) {
    h += `<div id="ml-warn">${st.warnings ? `${st.warnings.map(w => P.msg('warn', w, '')).join('')}<label class="ck"><input type="checkbox" id="ml-ack"${st.ack ? ' checked' : ''}><span>I checked this and it is right</span></label>` : ''}</div>`;
    if (m.live === false || (m.live === undefined && env.status && !env.status.live)) h += '<p class="s">Test mode: approved emails go to the owner\'s own address, not to them.</p>';
    h += `<div class="acts stay">${btn('Approve', { a: 'approve', kind: 'go', more: lock || choose ? 'disabled' : '' })}${btn('Skip', { a: 'skip' })}${btn('Never contact', { a: 'never' })}</div>`;
  } else if (m.state === 'waiting') h += `<div class="acts stay">${btn('Take back', { a: 'back' })}</div>`;
  else if ((m.state === 'failed' || m.state === 'cancelled') && m.ref[0] !== 'o') h += // o: another tool wrote it, so there is no draft here
    `<div class="acts stay">${btn('Back to drafts', { a: 'back' })}${btn('Close', { a: 'close' })}</div>`;
  else if (m.state === 'unsure') h += `<div class="acts stay">${btn('Yes, it was sent', { a: 'settle', v: 'yes', kind: 'go' })}${btn('No, back to drafts', { a: 'settle', v: 'no' })}</div>`;
  return h;
}

// ---------- one reply (pure) ----------
export const going = j => j.items.filter(i => i.from === 'us' && (i.status === 'approved' || i.status === 'sending')).pop();
// only for our own words: a link in theirs could say one thing and open another
const linked = (P, t) => P.esc(t).replace(/\[([^\][\n]{1,80})\]\((https:\/\/[^\s<>()]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

export function callTime(P, date, time, now) {
  if (!date || date < new Date(now + IST).toISOString().slice(0, 10)) return { box: 'ml-day', error: 'Choose today or a later day.' };
  const dueAt = P.toTime(date, time || '00:00');
  if (time && !(dueAt > now)) return { box: 'ml-time', error: 'Choose a time later than now.' };
  return { dueAt, when: time ? 'at' : 'day' };
}

// invite: the line Claude wrote for this business. It speaks about the notes, so it fits only once they have them
export function offerCall(text, booking, notes, invite = '', items = []) {
  const shared = notes?.length && [text, ...items.filter(i => i.from === 'us').map(i => i.body ?? '')].some(t => t.includes(notes[0].slice(0, 40)));
  const say = shared ? invite || 'If you would like to go through these together, [schedule it here].' : 'If it is easier to talk this through, [schedule it here] at a time that suits you.';
  return `${text.trimEnd() || 'Hello,'}\n\n${say.replace(/\[([^\]]+)\]/, (_, w) => `[${w}](${booking})`)}`;
}
export const notesText = notes => 'Hello,\n\nHere are the three notes.\n\n' + notes.map((x, i) => `${i + 1}. ${x}`).join('\n\n');

function notHere(P, next, tools) {
  const names = next.filter(t => MAKES[t] && !tools.some(x => x.id === MAKES[t] && x.on)).map(t => cap(MAKES[t]));
  if (!names.length) return '';
  const all = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)} are` : `${names[0]} is`;
  return `<p class="s">${P.esc(all)} not here yet, so this is saved as a reminder in Today.</p>`;
}

// What the agent says they mean. A label that a person gave wins, and once an answer is leaving it is over
const meant = j => (j.label === 'unsure' && !going(j) && meaningOf(j.suggestion?.meaning)) || null;
const dayOpen = (j, st) => !!j.later && (st.later ?? meant(j)?.id === 'later');
// Which button is green: Send answer once something is written, else the one that fits what they mean, else the step Claude suggests, else Call. Never two. '' is none
export function greenOne(j, st) {
  if (st.call) return 'save';
  if (dayOpen(j, st)) return String(st.body ?? j.draft ?? '').trim() ? 'send' : 'save'; // Send answer saves the day too
  const fits = { none: '', save: null, use: j.suggestion?.text ? 'use' : null, sample: j.next.includes('sample') ? 'sample' : '' }, m = meant(j)?.green, green = m && m in fits ? fits[m] : m ?? null;
  if (green !== null && !String(st.body ?? j.draft ?? '').trim()) return green;
  const open = j.label !== 'stop', step = (open && [j.suggestion?.next, 'call'].find(t => j.next.includes(t))) || '';
  if (open && !going(j) && (!step || String(st.body ?? j.draft ?? '').trim())) return 'send';
  return step;
}

// What Claude suggests. It only stands here: a person puts it into the box, and sends it
function suggested(P, s, green, meaning, tools) {
  if (!s || (s.none && ['later', 'careful'].includes(meaning))) return '';
  if (s.step === 'sample') return `<div class="po"><p>${tools.some(t => t.id === 'maker' && t.on) ? 'Maker has it. You look at it before it leaves.</p><p><a class="lnk" href="/maker">Open Maker</a>' : 'Maker is off, so this stands in Today as a reminder.'}</p>${s.fixed ? '' : `<div class="fl">${P.btn('Take back', { a: 'stepback' })}</div>`}</div>`;
  const by = s.agent ? cap(s.agent) : 'Claude', step = s.step ? P.STEP[s.step] ?? s.step : '';
  if (s.none && meaning === 'yes') return ''; // the sample was the answer, and it was taken back
  if (s.none) return `<div class="po">${P.msg('info', 'No answer needed', s.none)}<p class="s">${by} thinks so. You decide below.</p></div>`;
  const theirs = s.language === 'mr' || s.language === 'hi';
  return `<div class="po"><h3>Suggested</h3>${s.agent ? `<p>${P.writtenByChip(by)}</p>` : ''}<div class="say"><p${theirs ? ` lang="${s.language}"` : ''}>${P.esc(s.text)}</p></div>${theirs ? `<p class="s">In English: ${P.esc(s.english)}</p>` : ''}<p class="s">${s.agent ? '' : 'Claude wrote this. '}Nothing is sent before you press Send answer.</p>${s.next && !step ? `<p class="s">It suggests next: ${P.esc(P.STEP[s.next] ?? s.next)}.</p>` : ''}<div class="fl">${P.btn('Use this', { a: 'use', kind: green === 'use' ? 'go' : '' })}</div>${step ? `<div class="fl"><span>${P.esc(by)} put this in Today, because they ask for it: ${P.esc(step)}</span>${P.btn('Take back', { a: 'stepback' })}</div>` : ''}</div>`;
}

// What it means, above everything that can be done. It only says so: the buttons are a person's
function meaningHtml(P, j, m) {
  const s = j.suggestion, words = s.meaningWords ? `<p class="s">They wrote: "<span${lang(s.meaningWords)}>${P.esc(s.meaningWords)}</span>"</p>` : '', who = `${s.agent ? cap(s.agent) : 'Claude'} thinks so. You decide.`;
  if (m.id === 'careful') return `<h3>${P.esc(m.name)}</h3><div class="po">${words}${P.msg('warn', 'It reads like anger, a complaint or the law', s.none || 'Nothing was written for it.')}</div>`;
  return `<h3>Reads like</h3><p><b>${P.esc(m.name)}</b></p>${words}<p class="s">${m.id === 'booked' ? 'Look in your calendar before you put this away. ' : ''}${who}</p>`;
}
const iso = ts => new Date(ts + IST).toISOString().slice(0, 10);
function laterHtml(P, j, st, now, green) {
  const why = j.later.found ? '' : 'No day found, so 30 days. ';
  return `<form novalidate class="f" data-f="later" style="margin-top:12px">${P.field({ id: 'ml-back', label: 'Write to them again on', type: 'date', value: st.back ?? iso(j.later.dueAt), help: `${why}They come back in Today, with a text ready.${going(j) ? '' : ' Send answer saves this day too.'}`, more: `min="${iso(now + DAY)}" max="${iso(now + 366 * DAY)}"` })}${j.call ? `<p class="s">The call on ${P.esc(at(P, j.call))} stays.</p>` : ''}<div class="fl">${P.btn('Save', { kind: green === 'save' ? 'go' : '' })}${P.btn('Go back', { a: 'nolater' })}</div></form>`;
}

export function replyHtml(j, st, env) {
  const P = env.parts, { esc, btn, field } = P, c = j.customer ?? {}, stopped = j.label === 'stop', onWay = going(j);
  const open = st.open ?? new Set(), green = greenOne(j, st), body = st.body ?? j.draft ?? '', m = meant(j), day = !st.call && !stopped && dayOpen(j, st) ? laterHtml(P, j, st, env.now, green) : '';
  let h = '';
  h += `<h2 tabindex="-1">Reply from ${esc(c.name || j.from)}</h2>`;
  h += `<p>${j.brand ? `About ${esc(j.brand)}. ` : ''}${place(c) ? `${esc(place(c))}. ` : ''}${c.id != null ? `<a class="lnk" href="/customers/${encodeURIComponent(c.id)}">Open customer</a>` : ''}</p>`;
  h += `<p class="s">${esc(j.from)}, ${esc(at(P, j.at))}.${c.website ? ` ${out(P, c.website, 'Open website')}` : ''}${c.mapsUrl ? ` ${out(P, c.mapsUrl, 'Open Google Maps')}` : ''}${c.phone ? ` Phone: ${esc(c.phone)}` : ''}</p>`;
  if (j.test) h += P.msg('info', 'This is a test.', 'Your answer comes to the owner, and nothing changes for the business.');
  h += `<h3>What they said</h3><div class="say"><p${lang(j.said)}>${esc(j.said)}</p></div>`;
  const note = i => (i.from !== 'us' ? '' : i.status === 'approved' || i.status === 'sending' ? ', leaving in a minute or two' : i.status === 'failed' || i.status === 'cancelled' ? `, not sent: ${i.error || 'cancelled'}` : i.status === 'unsure' ? ', check Gmail to see if it was sent' : '');
  const item = i => `<div class="f"><p class="s">${esc(i.from === 'us' ? 'You' : c.name || j.from)}, ${esc(at(P, i.at))}${esc(note(i))}</p><div class="say"><p${lang(i.body)}>${i.from === 'us' ? linked(P, i.body) : esc(i.body)}</p></div></div>`;
  const older = j.items.length > 3 ? j.items.slice(0, -2) : [];
  h += `<h3>The whole talk</h3>${older.length ? `<details data-d="older"${open.has('older') ? ' open' : ''}><summary>Earlier messages (${older.length})</summary>${older.map(item).join('')}</details>` : ''}${j.items.slice(older.length).map(item).join('')}`;
  if (j.notes?.length) h += `<details data-d="notes"${open.has('notes') ? ' open' : ''}><summary>${j.ending === 'three_pointers' ? 'The notes they already got' : 'Three notes for them'}</summary><ol class="know">${j.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ol></details>`;
  h += red(P, st.error);
  if (m) h += meaningHtml(P, j, m) + (m.id === 'later' ? day : '');
  if (stopped) h += P.msg('late', 'They asked us to stop', 'Nobody can email them from here.');
  else if (onWay) h += `<p>Your answer is on its way.</p>${onWay.status === 'approved' ? `<div class="acts">${btn('Take back', { a: 'back' })}</div>` : ''}`;
  else {
    h += `<form novalidate class="po" data-f="answer">${suggested(P, j.suggestion, green, m?.id, env.tools)}${field({ id: 'ml-answer', label: 'Your answer', type: 'textarea', value: body, help: 'Your signature is added at the end.', more: `maxlength="10000" rows="8" placeholder="Hello,"${lang(body)}` })}<div class="fl">${btn('Send answer', { a: 'send', kind: green === 'send' ? 'go' : '' })}${web(j.booking) ? btn('Offer a call', { a: 'book' }) : ''}${j.notes?.length && j.ending !== 'three_pointers' ? btn('Put in the three notes', { a: 'notes' }) : ''}</div></form>`;
    if (j.notes?.length && j.ending === 'offer_notes') h += '<p class="s">Your email offered them three notes. Check them against the website before you send.</p>';
  }
  h += `<h3>What did they mean?</h3><div class="fl" role="group" aria-label="What did they mean">${LABELS.map(([v, t]) => btn(t, { a: 'label', v, kind: green === v ? 'go' : '', more: v === 'done' ? '' : `aria-pressed="${j.label === v}"` })).join('')}</div>${m?.id === 'later' ? '' : day}`;
  if (!stopped && j.next.length) {
    h += `<h3>What happens next?</h3><div class="fl">${j.next.map(t => btn(P.STEP[t] ?? t, { a: 'next', v: t, kind: green === t ? 'go' : '' })).join('')}</div>${notHere(P, j.next, env.tools)}`;
    if (st.call) {
      const today = new Date(env.now + IST).toISOString().slice(0, 10), first = new Date(env.now + IST + DAY).toISOString().slice(0, 10);
      h += `<h3>When do they want a call?</h3><form novalidate class="f" data-f="call"><div class="fr">${field({ id: 'ml-day', label: 'Day', type: 'date', value: st.date ?? first, more: `min="${today}"` })}${field({ id: 'ml-time', label: 'Time (you can leave it empty)', type: 'time', value: st.time })}</div><div class="fl">${btn('Save', { kind: 'go' })}${btn('Go back', { a: 'nocall' })}</div></form>`;
    }
  }
  return h;
}

// ---------- the pages (pure) ----------
export function statusWords(s) {
  if (s.paused) return `Sending is paused. ${s.pausedReason ?? ''}`.trim();
  return s.live ? `Real sending is on: ${Number(s.sent)} of ${Number(s.cap)} sent today.${s.held ? ' The limit is not growing now, because 3 or more of the last 50 emails came back.' : ''}` : 'Test mode: emails go to the owner only.';
}

const NONE = {
  write: ['No business to write to', 'Try another search, or find more businesses.'],
  waiting: ['Nothing is waiting to send', 'Approved emails wait here until they leave.'],
  sent: ['Nothing sent yet', 'Emails that left are listed here.'],
  done: ['No answered replies yet', 'Replies you have dealt with are listed here.'],
};

export function rowsHtml(P, list, rows, q = '') {
  if (!rows.length) return q ? P.empty('done', 'Nothing found', 'Try another name or area.') : P.empty('hello', ...NONE[list]);
  return rows.map(r => {
    const thing = o => P.row({ href: `/mailer/${list}/${encodeURIComponent(r.ref ?? r.id)}`, mark: list === 'done' || r.type === 'reply' ? 'Reply' : r.type === 'mail' ? '' : P.nth(r.number), current: false, ...o });
    // no email yet, so it has no address: its key can hold a name
    if (list === 'write') return P.row({ a: 'open', v: r.key, title: r.name, line: [place(r), stars(r), r.email].filter(Boolean).join(', ') });
    if (list === 'waiting') {
      const words = r.state === 'sending' ? 'Sending now' : r.state === 'unsure' ? 'Check Gmail to see if it was sent' : r.holds ? `Waiting: ${r.holds}${ahead(P, r)}` : 'Leaves within a minute or two';
      return thing({ title: r.name || r.to, line: `${words}. ${r.subject}` });
    }
    if (list === 'sent') return thing({ title: r.name || r.to, line: `${r.test ? 'Test, sent to the owner. ' : ''}${r.subject}`, time: r.sentAt ? P.day(r.sentAt) : '' });
    const label = LABELS.find(([v]) => v === r.label)?.[1] ?? (r.label === 'auto' ? 'Automatic reply' : '');
    return thing({ title: r.name || r.from, line: [r.test && 'Test', label, r.start || r.subject].filter(Boolean).join('. '), time: P.day(r.at) });
  }).join('');
}

export function resultsHtml(P, j) {
  const rows = j.rows.filter(r => r.sent || r.ending === 'three_pointers');
  if (!rows.some(r => r.sent)) return P.empty('hello', 'Nothing to count yet', 'Send some emails to businesses first.');
  const of = (n, r) => `${Number(n)}${r.sent ? ` <span class="s">(${Math.round(100 * n / r.sent)}%)</span>` : ''}`;
  return `<p>${j.enough ? 'You have sent enough emails to judge the results.' : `Too early to judge. Send ${Number(j.need)} emails to businesses before you decide.`}</p><div class="scroll"><table class="dt"><thead><tr><th scope="col">How the email ends</th><th scope="col">Sent</th><th scope="col">Replied</th><th scope="col">Interested</th><th scope="col">Asked to stop</th></tr></thead><tbody>${rows.map(r => `<tr><th scope="row">${P.esc(KIND[r.ending] ?? r.ending)}</th><td class="n">${Number(r.sent)}</td><td class="n">${of(r.replied, r)}</td><td class="n">${of(r.interested, r)}</td><td class="n">${of(r.stopped, r)}</td></tr>`).join('')}</tbody></table></div><p class="s">Each business counts once. Automatic replies are left out${j.tests ? `, and so ${j.tests === 1 ? 'is your 1 test email' : `are your ${Number(j.tests)} test emails`}` : ''}. Mark replies as Interested so they count.</p>`;
}

// ---------- settings (pure) ----------
const BOXES = [['senderName', 'Sender name', 'maxlength="80"'], ['legalName', 'Business name', 'maxlength="120"'], ['address', 'Postal address', 'maxlength="300"'],
  ['signature', 'Signature, one detail on each line', 'maxlength="400" rows="5"', 'textarea'], ['services', 'What you offer, one on each line', 'maxlength="2000" rows="6"', 'textarea'],
  ['voice', 'Messages you wrote, so Claude can copy your style', 'maxlength="8000" rows="6"', 'textarea', 'Paste 3 to 5 messages. Take out names and phone numbers first.'],
  ['proof', 'Work you have really done, one on each line', 'maxlength="4000" rows="5"', 'textarea', 'Claude may mention it, so write only what is true.'],
  ['booking', 'Your booking page, where people pick a time to talk', 'maxlength="300" spellcheck="false"'], ['testAddress', 'Send test emails to', '', 'email']];

export const settingsBody = v => Object.fromEntries(BOXES.map(([k]) => [k, String(v[k] ?? '')]));

export function checksHtml(P, checks) {
  return Object.entries(checks).map(([k, c]) => P.msg(c.ok ? 'ok' : 'late', `${RECORDS[k] ?? k}: ${c.ok ? 'OK' : 'needs fixing'}`, c.ok ? '' : c.detail ?? '')).join('');
}
export function liveHtml(P, items, ticks = {}) {
  const ready = items.every(i => i.ok) && ticks.understood && ticks.rules;
  const box = (id, words) => `<label class="ck"><input type="checkbox" id="ml-${id}"${ticks[id] ? ' checked' : ''}><span>${words}</span></label>`;
  return `<h3 tabindex="-1">Send to real businesses?</h3>${items.map(i => P.msg(i.ok ? 'ok' : 'late', `${i.name}: ${i.ok ? 'OK' : 'needs fixing'}`, i.ok ? '' : i.detail ?? '')).join('')}<p>Once this is on:</p><ul class="know"><li>Every email you approve goes to the business, not to you.</li><li>At most 20 a day at first, Monday to Saturday, 10 AM to 6 PM.</li><li>Anything already approved goes back to your drafts, so nothing leaves by surprise.</li><li>You can switch back to test mode at any time.</li></ul>${box('understood', 'I understand that emails I approve will go to real businesses')}${box('rules', 'I have checked the rules on emailing businesses in India')}<div class="fl">${P.btn('Turn on real sending', { a: 'live', more: ready ? '' : 'disabled' })}${P.btn('Keep test mode', { a: 'keep' })}</div>`;
}

export function settingsHtml(P, s, typed = {}) {
  const v = { ...s, ...typed }, status = s.status ?? {};
  const mail = !s.connected ? P.msg('warn', 'No mailbox yet', 'Add it and its app password to the .env file.')
    : status.problem ? P.msg('late', 'The mailbox has a problem', status.problem)
      : P.msg('ok', 'The mailbox is connected', status.checked ? `Replies last checked ${at(P, status.checked)}.` : 'Replies have not been checked yet.');
  return `<h3>${s.live ? 'Real sending is on' : 'Test mode is on'}</h3><p>${s.live ? 'Emails you approve go to businesses.' : 'Every email comes to you, never to a business.'}</p><div class="fl">${s.live ? P.btn('Switch back to test mode', { a: 'testmode' }) : P.btn('Turn on real sending', { a: 'livecheck' })}</div><div id="ml-live" class="po"></div>`
    + `<h3>Mailbox</h3>${mail}<p class="s">The password is not asked here. It stands in the .env file.</p><div class="fl">${P.btn('Check connection', { a: 'check' })}${P.btn('Send me a test email', { a: 'testmail' })}</div><div id="ml-checks" class="po" role="status"></div>`
    + `<h3>Your details</h3><form novalidate>${BOXES.map(([id, label, more, type, help]) => P.field({ id, label, value: v[id], type: type || 'text', help, more })).join('')}<p class="err" data-wrong role="alert" hidden></p>${P.btn('Save', { kind: 'go', more: 'id="ml-save"' })}</form>`;
}

// ---------- drawing and doing ----------
// The typed words of one email, saved in the order they were typed
export function save(m, api) {
  clearTimeout(S.timers[m.ref]);
  const t = S.typed[m.ref];
  if (!t) return S.saving[m.ref] ?? Promise.resolve();
  const st = (S.mail[m.ref] ??= {});
  if (mustChoose(m, st)) return Promise.resolve({ error: 'Choose which text goes on first.' });
  const snap = JSON.stringify(t), body = { ...t };
  return (S.saving[m.ref] = (S.saving[m.ref] ?? Promise.resolve()).then(async () => {
    const before = st.sent ?? [], said = { ...body, ...(st.base !== undefined && { version: st.base }), ...(before.length && { sent: before }) }; // asked now, because the save before this one gave another version
    st.sent = [...before, body].slice(-5);
    const r = await api(refUrl(m.ref, 'save'), said);
    st.unsaved = r.error || '';
    if (!r.error) {
      st.sent = [];
      Object.assign(m, body, r.version !== undefined && { version: r.version });
      if (r.version !== undefined) st.base = r.version; // whoever typed on meanwhile typed into these words
      m.check = S.typed[m.ref] && JSON.stringify(S.typed[m.ref]) !== snap ? undefined : r.check; // only what the app says about the words that stand there
      if (JSON.stringify(S.typed[m.ref]) === snap) delete S.typed[m.ref];
    }
    return r;
  }));
}
if (typeof window !== 'undefined') window.addEventListener('beforeunload', e => {
  const left = Object.keys(S.typed);
  if (Object.values(S.replies).some(r => r.body?.trim()) || Object.keys(S.settings).length) e.preventDefault(); // these are only here until they are sent or saved
  if (!left.length || !S.api) return;
  for (const ref of left) S.api(refUrl(ref, 'save'), { ...S.typed[ref], version: S.mail[ref]?.base, sent: S.mail[ref]?.sent });
  e.preventDefault();
});

// A folded part that was opened stays open when the page is drawn again
function keepOpen(el, st) {
  st.open ??= new Set();
  el.addEventListener?.('toggle', e => { const d = e.target.dataset?.d; if (d) e.target.open ? st.open.add(d) : st.open.delete(d); }, true);
}
const clear = el => { el.onclick = el.oninput = el.onchange = el.onsubmit = null; if (el.leave) el.leave = null; };

function retry(el, P, error, again) {
  el.innerHTML = P.wrong(error);
  el.onclick = e => { if (e.target.closest('[data-a="again"]')) again(); };
}

function email(el, m, ctx, o) {
  const P = ctx.parts, ref = m.ref, st = (S.mail[ref] ??= {});
  S.api = ctx.api;
  let asked = 0, timer;
  const focus = sel => el.querySelector(sel)?.focus();
  const draw = () => {
    const asking = el.querySelector('#askc-t')?.value; // what somebody is asking for stays, whatever is drawn again around it
    el.innerHTML = emailHtml(m, st, { parts: P, status: o.status });
    if (!m.asked || m.state !== 'draft') return;
    const id = m.asked.comments[0]?.id, comments = '/api/base/agents/comments';
    P.askOn(el, {
      key: `mailer ${ref}`,
      send: async text => { const r = S.typed[ref] ? await save(m, ctx.api) : {}; return r.error ? r : ctx.act(comments, { tool: 'mailer', ref, text }); }, // it starts from the words that stand there
      back: () => ctx.act(`${comments}/${id}/back`),
      stop: () => ctx.act(`${comments}/${id}/back`), // what the run saves after this is refused
      earlier: async () => { const r = S.typed[ref] ? await save(m, ctx.api) : {}; return r.error ? P.toast(r.error) : ctx.act(`${comments}/${id}/earlier`); },
    });
    if (asking && askOf(m.asked).state !== 'writing') { el.querySelector('[data-ask="open"]')?.click(); const box = el.querySelector('#askc-t'); if (box) box.value = asking; }
  };
  // Another text stands there now. What somebody typed stays in the box, and they choose
  async function renew(words = '') {
    const fresh = await ctx.api(refUrl(ref));
    if (!el.isConnected) return;
    if (fresh.error || fresh.state !== 'draft') {
      if (!S.typed[ref]) return ctx.refresh();
      st.unsaved = fresh.error || 'This email is no longer a draft. Copy your words if you need them.';
      return draw();
    }
    clearTimeout(S.timers[ref]);
    Object.assign(m, { check: undefined }, fresh); // an answer leaves out what isn't known
    st.unsaved = ''; st.warnings = undefined; st.ack = false;
    settled(m, st);
    const at = document.activeElement?.id, inside = el.contains(document.activeElement), choose = mustChoose(m, st);
    if (choose) P.toast('There is a new version. Your words are still in the box'); else if (words) P.toast(words);
    draw(); preview();
    if (choose) { el.querySelector('#ml-choose')?.scrollIntoView({ block: 'nearest' }); focus('#ml-choose'); } else if (inside) (at && document.getElementById(at) ? document.getElementById(at) : el.querySelector('.askc button, h2'))?.focus({ preventScroll: true });
    if (!choose && S.typed[ref] && !locked(m)) keep(); // the run left the text as it was, so their words can be saved now
  }
  // While a comment waits or is worked on, the page looks by itself what became of it. It asks for the comment and not for the email, because opening that is counted
  const watch = () => {
    if (!['waiting', 'writing'].includes(askOf(m.asked).state)) return;
    setTimeout(async () => {
      if (!el.isConnected) return;
      const r = await ctx.api(`/api/base/agents/comments?tool=mailer&ref=${encodeURIComponent(ref)}`);
      if (!el.isConnected) return;
      if (!r.error) { r.no = m.asked.no; if (r.why !== null && r.no) r.why = r.no; }
      const was = askOf(m.asked), now = r.error ? was : askOf(r);
      if (now.state !== was.state || now.comment !== was.comment || now.why !== was.why) {
        if (now.state === 'again' || (was.state === 'writing' && now.state !== 'waiting')) { // other words may stand there now
          await renew(now.state === 'again' ? 'The email was written again' : '');
          if (!el.isConnected) return;
        } else {
          m.asked = r;
          const at = document.activeElement?.id, inside = el.contains(document.activeElement);
          draw();
          if (inside) (at && document.getElementById(at) ? document.getElementById(at) : el.querySelector('.askc button, h2'))?.focus({ preventScroll: true });
        }
      }
      watch();
    }, 3000);
  };
  const preview = async () => {
    const n = ++asked, r = await ctx.api(refUrl(ref, 'preview'), { body: fields(m).body });
    if (n !== asked || !el.isConnected) return; // a newer one was asked for
    const lost = el.querySelector('#ml-nopreview'), frame = el.querySelector('#ml-frame');
    if (lost) lost.hidden = !r.error;
    if (r.error) return;
    st.preview = r.html;
    if (frame) frame.srcdoc = r.html;
  };
  const keep = async () => {
    const r = await save(m, ctx.api), line = el.isConnected && el.querySelector('#ml-saved');
    if (r?.newer && el.isConnected) return renew();
    if (line && r) line.textContent = r.error ? `Not saved. ${r.error}` : 'Saved';
    labels();
  };
  const labels = () => { const at = el.querySelector('#ml-chips'), now = chips(P, m); if (at && at.was !== now) at.innerHTML = at.was = now; }; // the same labels drawn again would look like a change to Start the day
  const drawn = el.querySelector('#ml-chips'); if (drawn) drawn.was = chips(P, m);
  const typed = (key, value) => {
    if (!S.typed[ref]) st.base = m.version;
    S.typed[ref] = { ...fields(m), [key]: value };
    st.warnings = undefined; st.ack = false; st.error = '';
    m.check = undefined; labels(); // it was checked with the words from before
    const warn = el.querySelector('#ml-warn');
    if (warn) warn.innerHTML = '';
    clearTimeout(S.timers[ref]); clearTimeout(timer);
    if (!mustChoose(m, st)) S.timers[ref] = setTimeout(keep, 1000);
    if (key === 'body') timer = setTimeout(preview, 600);
  };

  // a change that leaves this email: out of the view first, back into it when refused
  async function change(what, body) {
    if (busy.has(ref)) return {};
    busy.add(ref);
    let r;
    try {
      clearTimeout(S.timers[ref]);
      if (what === 'approve') await S.saving[ref];
      else if (m.state === 'draft') await save(m, ctx.api); // so Undo brings back the words as typed
      o.leave?.();
      r = await ctx.act(refUrl(ref, what), typeof body === 'function' ? body() : body);
    } finally { busy.delete(ref); }
    if (r.newer && el.isConnected) { o.stay?.(); st.error = ''; await renew(); return r; }
    if (r.error) {
      if (r.version !== undefined) st.base = m.version = r.version; // refused, but the words are saved
      o.stay?.();
      st.error = r.warnings ? '' : r.error;
      st.warnings = r.warnings; st.ack = false;
      if (el.isConnected) { draw(); focus(r.warnings ? '#ml-ack' : '.err[tabindex]'); }
    } else {
      st.error = ''; st.warnings = undefined;
      if (what === 'approve') delete S.typed[ref];
    }
    return r;
  }
  const use = words => {
    Object.entries(words).forEach(([k, v]) => typed(k, v));
    draw(); focus('#ml-subj'); P.toast('Version changed'); preview();
  };

  clear(el);
  keepOpen(el, st);
  el.oninput = el.onchange = e => {
    const { id, value, checked } = e.target;
    if (id === 'ml-ack') { st.ack = checked; return; }
    const key = { 'ml-to': 'to', 'ml-contact': 'contactId', 'ml-subj': 'subject', 'ml-body': 'body' }[id];
    if (!key) return;
    const v = key === 'contactId' ? Number(value) : value;
    if (fields(m)[key] !== v) typed(key, v);
  };
  P.onLeave(el, () => { if (S.typed[ref] && !mustChoose(m, st)) keep(); });
  el.onsubmit = e => e.preventDefault(); // Enter in a box must not send
  el.onclick = async e => {
    const t = e.target.closest('[data-a]');
    if (!t) return;
    const { a, v } = t.dataset;
    if (a === 'preview') return preview();
    if (a === 'newer') { delete S.typed[ref]; st.base = undefined; st.sent = []; draw(); preview(); return focus('#ml-body'); }
    if (a === 'mine') { st.base = m.version; st.sent = []; draw(); preview(); focus('#ml-body'); return keep(); }
    if (a === 'alt') return use({ subject: m.claude.alternate });
    if (a === 'version') { const { subject, body } = m.claude.versions[v]; return use({ subject, body }); }
    if (a === 'copy') {
      try { await navigator.clipboard.writeText(m.claude.notes.map((n, i) => `${i + 1}. ${n.note}`).join('\n\n')); P.toast('Notes copied'); }
      catch { P.toast('Not copied. Select the notes and copy them.'); }
      return;
    }
    if (a === 'approve') { const words = fields(m), ack = st.warnings && st.ack; return change('approve', () => ({ ...words, ...(m.version !== undefined && { version: S.typed[ref] ? st.base : m.version }), ...(m.due != null && { due: m.due }), ...(st.sent?.length && { sent: st.sent }), ...(ack && { warningsAck: true }) })); }
    if (a === 'back') return change('back', {});
    if (a === 'close') return change('skip', { reason: 'did not go' });
    if (a === 'settle') return change('settle', { sent: v === 'yes' });
    if (a === 'skip') return P.ask({
      title: 'Why skip this one?', yes: 'Skip',
      body: SKIPS.map(([val, words], i) => `<label class="ck"><input type="radio" name="why" value="${val}"${i ? '' : ' checked'}><span>${words}</span></label>`).join(''),
      onYes: async form => (await change('skip', { reason: form.querySelector('[name="why"]:checked').value })).error,
    });
    if (a === 'never') return P.ask({
      title: `Never contact ${m.customer?.name || m.to}?`, body: '<p>No tool will call, email or remind them, for any brand.</p>', yes: 'Never contact', kind: 'bad',
      onYes: async () => (await change('never', {})).error,
    });
  };
  settled(m, st);
  draw(); watch();
  if (S.typed[ref] && m.state === 'draft' && !mustChoose(m, st)) S.timers[ref] = setTimeout(keep, 1000);
  return preview();
}

function reply(el, j, ctx, o) {
  const P = ctx.parts, id = j.id, key = 'r' + id, url = `${API}replies/${encodeURIComponent(id)}/`;
  let st = (S.replies[id] ??= {});
  const focus = sel => el.querySelector(sel)?.focus();
  const env = () => ({ parts: P, tools: ctx.tools, now: Date.now() });
  const draw = () => { el.innerHTML = replyHtml(j, st, env()); };
  const text = () => st.body ?? j.draft ?? '';
  const put = body => { st.body = body; draw(); focus('#ml-answer'); };

  async function change(path, body, sent) {
    if (busy.has(key)) return {};
    busy.add(key);
    const kept = st;
    if (sent) S.replies[id] = { open: st.open }; // the words have left the box; a refusal puts them back
    let r;
    try { r = await ctx.act(path, body); } finally { busy.delete(key); }
    if (r.error) {
      st = S.replies[id] = kept;
      st.error = r.error;
      if (el.isConnected) { draw(); focus('.err[tabindex]'); }
    } else { kept.error = ''; kept.call = false; delete kept.later; }
    return r;
  }
  const label = v => change(url + 'label', { label: v });
  // The day in the open box, or null with the reason under it
  const backDay = () => {
    const day = el.querySelector('#ml-back').value, ok = day >= iso(Date.now() + DAY) && day <= iso(Date.now() + 366 * DAY);
    P.fieldError(el, 'ml-back', ok ? '' : 'Choose a day from tomorrow on, at most a year away.'); return ok ? P.toTime(day, '00:00') : null;
  };

  clear(el);
  keepOpen(el, st);
  el.oninput = e => {
    const { id: box, value } = e.target;
    if (box === 'ml-day') st.date = value;
    if (box === 'ml-time') st.time = value;
    if (box === 'ml-back') st.back = value;
    if (box !== 'ml-answer') return;
    st.body = value;
    const green = greenOne(j, st); // the colour moves without drawing again, so the cursor stays
    el.querySelector('[data-a="send"]')?.classList.toggle('go', green === 'send'); el.querySelector('[data-f="later"] .btn')?.classList.toggle('go', green === 'save');
    for (const t of j.next) el.querySelector(`[data-a="next"][data-v="${t}"]`)?.classList.toggle('go', green === t);
    for (const b of el.querySelectorAll?.('[data-a="label"], [data-a="use"]') ?? []) b.classList.toggle('go', green === (b.dataset.v ?? 'use'));
  };
  el.onsubmit = e => {
    e.preventDefault();
    if (e.target.dataset.f === 'later') {
      const dueAt = backDay(), go = () => change(url + 'later', { dueAt }); if (!dueAt) return;
      if (!text().trim()) return go();
      return P.ask({ title: 'Save the day without sending your answer?', body: '<p>Your answer is not sent yet. Send answer sends it, and saves the day too.</p>', yes: 'Save the day', onYes: () => go() });
    }
    if (e.target.dataset.f !== 'call') return;
    const date = el.querySelector('#ml-day').value, time = el.querySelector('#ml-time').value, t = callTime(P, date, time, Date.now());
    ['ml-day', 'ml-time'].forEach(box => P.fieldError(el, box, t.box === box ? t.error : ''));
    if (!t.error) return change(url + 'next', { type: 'call', dueAt: t.dueAt, when: t.when });
  };
  el.onclick = async e => {
    const t = e.target.closest('[data-a]');
    if (!t) return;
    const { a, v } = t.dataset;
    if (a === 'send') {
      if (!text().trim()) return P.fieldError(el, 'ml-answer', 'Write your answer first.');
      const day = !st.call && dayOpen(j, st), back = day && backDay(); if (day && !back) return;
      return change(url + 'send', { body: text(), ...(day && { back }) }, true);
    }
    if (a === 'back') return change(refUrl(/^\d+$/.test(going(j).id) ? 'm' + going(j).id : going(j).id, 'back'), {});
    if (a === 'book') {
      if (text().includes(j.booking)) return P.toast('The call is already in your answer.');
      put(offerCall(text(), j.booking, j.notes, j.invite, j.items));
      return P.toast('Added. In the email, only the words in [ ] show, as a link.');
    }
    if (a === 'notes') {
      if (!text().trim()) return put(notesText(j.notes));
      return P.ask({ title: 'Replace what you wrote with the three notes?', yes: 'Replace', onYes: () => put(notesText(j.notes)) });
    }
    if (a === 'use') {
      const words = j.suggestion.text, use = () => { put(words); P.toast('The suggestion is in your answer'); };
      if (!text().trim() || text() === words) return use();
      return P.ask({
        title: 'Replace what you wrote with the suggestion?', yes: 'Replace',
        // the closing dialog gives the focus back to "Use this", so it goes to the box after that
        onYes: form => { use(); form.closest('dialog').addEventListener('close', () => focus('#ml-answer'), { once: true }); },
      });
    }
    if (a === 'stepback') return change(url + 'step-back', {});
    if (a === 'label') {
      if (v === 'later' && j.later) { st.later = true; st.call = false; draw(); return focus('#ml-back'); }
      if (v !== 'stop') return label(v);
      return P.ask({
        title: `Never email ${j.customer?.name || j.from} again?`, body: '<p>This also blocks their phone number.</p>', yes: 'Asked to stop', kind: 'bad',
        onYes: async () => (await label('stop')).error,
      });
    }
    if (a === 'next') {
      if (v !== 'call') return change(url + 'next', { type: v });
      st.call = true; st.later = false; draw(); return focus('#ml-day');
    }
    if (a === 'nolater') { st.later = false; draw(); return focus('[data-a="label"][data-v="later"]'); }
    if (a === 'nocall') { st.call = false; draw(); return focus('[data-a="next"][data-v="call"]'); }
  };
  draw();
}

const show = (el, data, ctx, o) => (data.kind === 'reply' ? reply(el, data, ctx, o) : email(el, data, ctx, o));

export async function work(el, job, ctx) {
  el.dataset.kept = ''; // the words live in S, so the list may be drawn again each minute
  const P = ctx.parts, stop = P.waiting(el);
  const [data, status] = await Promise.all([ctx.api(`${API}jobs/${encodeURIComponent(job.id)}/open`, {}), ctx.api(API + 'status')]);
  stop();
  if (!el.isConnected) return;
  if (data.error) return retry(el, P, data.error, () => work(el, job, ctx));
  return show(el, data, ctx, { status: status.error ? null : status });
}

// ---------- the pages ----------
const PLACEHOLDER = { write: 'Name, area or type', sent: 'Name or address' };

async function openThing(name, el, id, ctx) {
  const P = ctx.parts, stop = P.waiting(el);
  let back;
  const data = await (name === 'done' ? ctx.api(`${API}jobs/reply-${encodeURIComponent(id)}/open`, {}) : ctx.api(refUrl(id)));
  const status = data.kind === 'email' ? await ctx.api(API + 'status') : {};
  stop();
  if (!el.isConnected) return;
  if (data.error) return retry(el, P, data.error, () => openThing(name, el, id, ctx));
  return show(el, data, ctx, { status: status.error ? null : status, leave: () => { back = ctx.instead(`/mailer/${name}`); }, stay: () => back?.() });
}

async function listPage(name, el, ctx, id) {
  el.dataset.kept = '';
  const P = ctx.parts;
  if (id) return openThing(name, el, id, ctx);
  const searching = name === 'write' || name === 'sent';
  const bar = name === 'waiting' ? '<div id="ml-status"></div>' : searching ? P.field({ id: 'ml-q', label: 'Search', type: 'search', value: S.q[name], more: `placeholder="${PLACEHOLDER[name]}"` }) : '';
  el.innerHTML = `${bar}<div id="ml-rows"></div>`;
  const box = () => el.querySelector('#ml-rows') ?? el;
  let asked = 0, timer, status;
  const load = async () => {
    const n = ++asked, q = searching ? S.q[name].trim() : '', stop = P.waiting(box());
    const j = await ctx.api(`${API}lists/${name}${q ? `?q=${encodeURIComponent(q)}` : ''}`);
    stop();
    if (n !== asked || !el.isConnected) return;
    if (j.error) { box().innerHTML = P.wrong(j.error); return; }
    box().innerHTML = rowsHtml(P, name, j.rows, q);
    const line = name === 'waiting' && el.querySelector('#ml-status');
    status = j.status;
    if (line && status) {
      const button = !status.paused ? P.btn('Pause sending for everybody', { a: 'pause', more: 'id="ml-pause"' }) : ctx.owner ? P.btn('Resume sending', { a: 'resume', more: 'id="ml-pause"' }) : '<span class="s">Only the owner can resume sending.</span>';
      line.innerHTML = `<p role="status">${P.esc(statusWords(status))}</p>${status.problem ? P.msg('late', 'The mailbox has a problem', status.problem) : ''}<div class="acts">${button}</div>`;
    }
  };
  el.oninput = e => {
    if (e.target.id !== 'ml-q') return;
    S.q[name] = e.target.value;
    clearTimeout(timer);
    timer = setTimeout(load, 250);
  };
  el.onclick = async e => {
    const t = e.target.closest('[data-a]');
    if (!t) return;
    const { a, v } = t.dataset;
    if (a === 'again') return load();
    if (a === 'open') { // makes the email, or finds the one that is there, and opens it
      const at = globalThis.location?.pathname, r = await ctx.api(API + 'write', { key: v });
      if (!el.isConnected || globalThis.location?.pathname !== at) return; // the person went on meanwhile
      if (r.error) return P.toast(r.error);
      return ctx.go(`/mailer/write/${r.ref}`);
    }
    if (a === 'pause' || a === 'resume') return ctx.act(API + a, {});
  };
  await load();
}

async function works(el, ctx) {
  const P = ctx.parts, stop = P.waiting(el), j = await ctx.api(API + 'results');
  stop();
  if (!el.isConnected) return;
  if (j.error) return retry(el, P, j.error, () => works(el, ctx));
  el.innerHTML = `<div class="po">${resultsHtml(P, j)}</div>`;
}

// ---------- settings ----------
async function settings(el, ctx) {
  const P = ctx.parts, stop = P.waiting(el), s = await ctx.api(API + 'settings');
  stop();
  if (!el.isConnected) return;
  clear(el);
  if (s.error) return retry(el, P, s.error, () => settings(el, ctx));
  el.innerHTML = settingsHtml(P, s, S.settings);
  let items = [];
  const ticks = {};
  const paint = sel => {
    el.querySelector('#ml-live').innerHTML = items.length ? liveHtml(P, items, ticks) : '';
    el.querySelector(sel)?.focus();
  };
  el.oninput = e => {
    const { id, value, checked } = e.target;
    if (id === 'ml-understood' || id === 'ml-rules') { ticks[id.slice(3)] = checked; return paint('#' + id); }
    if (BOXES.some(([k]) => k === id)) S.settings[id] = value;
  };
  el.onsubmit = async e => {
    e.preventDefault();
    const form = e.target, wrong = form.querySelector('[data-wrong]');
    wrong.hidden = true;
    const typed = S.settings, body = settingsBody({ ...s, ...typed });
    S.settings = {};
    const r = await ctx.act(API + 'settings', body);
    if (!r.error) return;
    S.settings = typed;
    wrong.textContent = r.error;
    wrong.hidden = false;
  };
  el.onclick = async e => {
    const t = e.target.closest('[data-a]');
    if (!t || t.disabled) return;
    const { a } = t.dataset;
    if (a === 'testmode') return P.ask({
      title: 'Switch back to test mode?', body: '<p>Emails you approve come to you again, not to businesses. Emails that are waiting to leave go back to your drafts.</p>', yes: 'Switch to test mode',
      onYes: async () => (await ctx.act(API + 'test-mode', {})).error,
    });
    if (a === 'testmail') return ctx.act(API + 'test-email', {});
    if (a === 'check') {
      const box = el.querySelector('#ml-checks');
      box.innerHTML = '<p>Checking your mailbox and domain.</p>';
      const r = await ctx.api(API + 'check', {});
      box.innerHTML = r.error ? P.msg('late', 'That did not work', r.error) : checksHtml(P, r.checks);
    }
    if (a === 'livecheck') {
      el.querySelector('#ml-live').innerHTML = '<p role="status">Checking your mailbox and domain.</p>';
      const r = await ctx.api(API + 'live/check', {});
      if (r.error) { el.querySelector('#ml-live').innerHTML = P.msg('late', 'That did not work', r.error); return; }
      items = r.items; ticks.understood = ticks.rules = false; paint('#ml-live h3');
    }
    if (a === 'keep') { items = []; paint(); el.querySelector('[data-a="livecheck"]')?.focus(); }
    if (a === 'live') {
      const r = await ctx.act(API + 'live', { understood: true, rules: true });
      if (r.error && r.items) { items = r.items; paint('#ml-live h3'); }
    }
  };
}

const page = (id, name, line) => ({ id, name, line, opens: true, show: (el, ctx, thing) => listPage(id, el, ctx, thing) });

export default {
  band: ['email waits for you', 'emails wait for you'],
  start: { name: 'Write email', choose: 'customer', step: 'email' },
  views: [page('write', 'To write', 'Businesses with no email yet'), page('waiting', 'Waiting to send', 'Approved, not gone yet'), page('sent', 'Sent', 'What has left'),
    page('done', 'Answered', 'Replies you dealt with'), { id: 'works', name: 'What works', line: 'Which emails get replies', show: works }],
  work,
  settings: { line: 'Sender, signature, test or real sending', show: settings },
};
