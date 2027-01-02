// Listener's screens: the jobs, adding a question, the problems, all questions, and its part of Settings.
// Nothing here reads a website or posts anything: on X a person presses Reply. What a person typed or opened lives in S, so drawing again never loses it.
import { checkOnX, checkReply, CLOSED, FOUND_IN, KEEP, LIMITS, mayCopy, MAY, readLink, replyLink, RESULTS, SKIPS, X } from './rules.mjs';

const IST = 19_800_000, DAY = 86_400_000;
const API = '/api/listener/';
const CHOICES = [['yes', 'Yes'], ['ask', 'Only if they ask'], ['no', 'No']];
const CHECK_ICON = { stop: 'Warning', note: 'Info', ok: 'Done' };
const NUMBERS = [['hour', 'Time to look, as an hour from 6 to 20'], ['days', 'Days until a question is too late'], ['result', 'Days until "Did they answer you?"'],
  ['times', 'Times a problem is asked before it is a job'], ['perDay', 'Replies in one day']];

const fresh = () => ({ link: '', asked: '', place: '', placeTyped: false, brandId: '', wantsReply: true, count: false, problem: '', idea: false });
export const S = { ui: {}, typed: {}, new: fresh(), settings: null, reading: null, problem: null };
const busy = new Set(); // one change for one thing at a time, also through a redraw

export const outside = {
  copy: text => navigator.clipboard.writeText(text),
  open: link => { const w = window.open(link, '_blank'); if (w) w.opener = null; return !!w; },
  // the frame's own search, which can also add a customer
  search: () => document.querySelector('nav [data-a="search"]')?.click(),
  focus: sel => document.querySelector(sel)?.focus(),
};

// ---------- what is shown (pure) ----------
const lang = t => (/[\u0900-\u097f]/.test(t ?? '') ? ' lang="mr"' : '');
const web = url => /^https?:\/\//i.test(url ?? ''); // a link from outside is only used when it is one of the web
const out = (P, url, words) => (web(url) ? `<a class="lnk" href="${P.esc(url)}" target="_blank" rel="noopener noreferrer">${P.esc(words)}</a>` : '');
const india = t => new Date(t + IST).toISOString().slice(0, 10);
const errorLine = (P, text) => (text ? `<p class="err" role="alert" tabindex="-1">${P.icon('Warning')}${P.esc(text)}</p>` : '');
const withError = (P, html, id, text) => (text ? html.replace(`id="${id}-e" role="alert" hidden>`, `id="${id}-e" role="alert">${P.icon('Warning')}${P.esc(text)}`) : html);
const datalist = (P, id, names) => `<datalist id="${id}">${names.map(n => `<option value="${P.esc(n)}"></option>`).join('')}</datalist>`;

const wordsOf = (j, typed) => ({ text: typed?.text ?? j.text, linkOk: typed?.linkOk ?? j.linkOk, ...(j.x && { toolOk: typed?.toolOk ?? j.x.toolOk }) });
export function checksFor(j, typed) {
  const d = { ...wordsOf(j, typed), may: j.place.may, names: j.names, today: j.today, perDay: j.perDay, ...(j.x && { rivals: j.x.rivals, used: j.x.used, pitched: j.x.pitched, rival: j.x.foundIn === 'competitors', rivalsToday: j.x.rivalsToday, mention: j.x.foundIn === 'mentions' }) }, check = j.x ? checkOnX : checkReply, stops = more => check({ ...d, ...more }).filter(c => c.kind === 'stop').length;
  return { list: check(d), hasLink: stops({ linkOk: false }) !== stops({ linkOk: true }), hasPitch: !!j.x && stops({ toolOk: false }) !== stops({ toolOk: true }) };
}
const by = who => (who === 'claude' ? 'Claude' : who.charAt(0).toUpperCase() + who.slice(1));
const ago = (t, now) => { const m = Math.max(0, Math.floor((now - t) / 60_000)), h = Math.floor(m / 60), d = Math.floor(h / 24), say = (n, x) => `${n} ${x}${n === 1 ? '' : 's'} ago`; return d ? say(d, 'day') : h ? say(h, 'hour') : m ? `${m} min ago` : 'just now'; };
const checkItems = (P, list) => list.map(c => `<li class="${c.kind}">${P.icon(CHECK_ICON[c.kind])}<span>${P.esc(c.text)}</span></li>`).join('');

function mayHtml(P, j, st) {
  const place = P.esc(j.place.name), choose = back => `<div class="acts">${CHOICES.map(([v, t]) => P.btn(t, { a: 'may', v })).join('')}${back ? P.btn('Go back', { a: 'back', v: 'may' }) : ''}</div>`;
  if (!j.place.may) {
    if (!j.may.place) return '<p class="s">The owner chooses this after reading the rules there.</p>';
    return `<h3>May you name your business in ${place}?</h3><p class="s">This is your first question from there. Read its rules, then choose.</p>${choose(false)}`;
  }
  if (st.panel === 'may') return `<h3>May you name your business in ${place}?</h3>${choose(true)}`;
  return `<p class="s">${P.esc(MAY[j.place.may])}${j.may.place ? ` ${P.btn('Change', { a: 'change-may', kind: 'quiet', more: 'aria-label="Change what this place allows"' })}` : ''}</p>`;
}

function laterForm(P, st, now) {
  const first = india(now + DAY);
  return `<form novalidate class="f" data-f="later">${P.field({ id: 'ls-day', label: 'Move to which day?', type: 'date', value: st.date ?? first, more: `min="${first}" max="${india(now + KEEP * DAY)}"` })}<div class="fl">${P.btn('Save', { kind: 'go' })}${P.btn('Go back', { a: 'back', v: 'later' })}</div></form>`;
}

function replyHtml(P, j, st, env) {
  const { esc, btn } = P, owner = j.may.copy;
  const notYours = '<p class="s">The owner posts the replies.</p>';
  if (j.state === 'copied') {
    const words = st.manual
      ? `<textarea class="in" id="ls-copy" rows="7" aria-label="Your reply" readonly${lang(j.text)}>\n${esc(j.text)}</textarea><p role="status">Press Ctrl + C to copy</p>`
      : `<div class="paper"${lang(j.text)}><p>${esc(j.text)}</p></div>`;
    const said = j.x && !j.fromBackup ? `X has the reply filled in. Check that it shows ${esc(j.x.account)}, then press Reply there.` : j.fromBackup ? 'This came back from an old copy. Did you post a reply to this question since?' : st.manual ? 'Copy the reply. Paste it there and post it yourself.' : 'The reply is copied. Paste it there and post it yourself.';
    if (!owner) return `<h3>Your reply</h3>${words}${notYours}`;
    const open = !st.blocked || !web(j.link) ? '' : j.x ? btn('Reply on X', { href: replyLink(j.link, j.text), kind: 'go' }) : btn('Open the question', { href: j.link, kind: 'go' });
    return `<h3>Your reply</h3>${words}<p>${said}</p><div class="acts stay">${open}${btn('Yes, I posted it', { a: 'yes', kind: open ? '' : 'go' })}${btn('Not yet', { a: 'no' })}${j.fromBackup ? '' : btn(j.x ? 'Open X again' : 'Copy it again', { a: 'recopy' })}</div>`;
  }
  const w = wordsOf(j, env.typed), { list, hasLink, hasPitch } = checksFor(j, env.typed), stop = list.find(c => c.kind === 'stop');
  const claude = j.claude && j.claude !== w.text ? `<p class="s" style="margin-top:12px">${j.agent ? P.writtenByChip(by(j.agent)) : 'Claude wrote this'}</p><div class="say"><p${lang(j.claude)}>${esc(j.claude)}</p></div><div class="fl">${btn('Use this reply', { a: 'use' })}</div>` : '';
  let h = `<h3><label for="ls-reply">Your reply</label></h3>${j.by && j.text === w.text ? `<p id="ls-by">${P.writtenByChip(by(j.by))}</p>` : ''}`
    + `<p class="hint" id="ls-hint"${w.text.trim() ? ' hidden' : ''}>${j.claudeNo ? 'Claude has nothing useful to say here. ' : 'Ask Claude to "answer my questions", or write it here. '}${j.x ? 'One or two lines, and the joke last.' : 'The answer first, then how to do it.'}</p>`
    + `<textarea class="in" id="ls-reply" rows="7" maxlength="${LIMITS.reply}" aria-describedby="ls-hint ls-saved"${lang(w.text)}>\n${esc(w.text)}</textarea>`
    + `<p class="s" id="ls-saved" role="status">${esc(st.saveError ?? '')}</p>${claude}`
    + `<ul class="checks" id="ls-checks" aria-live="polite">${checkItems(P, list)}</ul>`
    + `<div id="ls-linkwrap"${hasLink ? '' : ' hidden'}><label class="ck"><input type="checkbox" id="ls-linkok"${w.linkOk ? ' checked' : ''}><span>They asked for the link</span></label></div>`
    + (j.x ? `<div id="ls-toolwrap"${hasPitch ? '' : ' hidden'}><label class="ck"><input type="checkbox" id="ls-toolok"${w.toolOk ? ' checked' : ''}><span>They asked for a tool</span></label></div>` : '');
  if (st.panel === 'later') return h + laterForm(P, st, env.now);
  const copy = owner ? btn(j.x ? 'Reply on X' : 'Copy reply and open the question', { a: 'copy', kind: 'go', more: `aria-describedby="ls-why"${stop ? ' disabled' : ''}` }) : '';
  if (owner) h += `<p class="s" id="ls-why">${esc(stop?.text ?? '')}</p>`;
  h += `<div class="acts stay">${copy}${btn('Skip', { a: 'skip' })}${j.x ? (j.x.mayQuiet ? btn('Never this person again', { a: 'never' }) : '') : btn('Move to later', { a: 'later' })}</div>`;
  return h + (!owner ? notYours : j.x ? `<p class="s">Check that X shows ${esc(j.x.account)} before you press Reply.</p>` : '');
}

function moreHtml(P, j, st) {
  const { esc, btn } = P;
  let h = `<h3>What else should come of it?</h3>`;
  if (st.panel === 'problem') {
    h += `<form novalidate data-f="problem">${withError(P, P.field({ id: 'ls-problem', label: 'Name of the problem', value: st.name ?? j.problem?.name ?? '', more: 'list="ls-problems" autocomplete="off"' }), 'ls-problem', st.bad)}${datalist(P, 'ls-problems', j.problems)}<div class="fl">${btn('Save')}${btn('Go back', { a: 'back', v: 'problem' })}</div></form>`;
  } else if (j.problem) {
    h += `<p>Counted: <span${lang(j.problem.name)}>${esc(j.problem.name)}</span> (${Number(j.problem.count)}) ${btn('Change', { a: 'problem', kind: 'quiet', more: 'aria-label="Change the problem"' })}</p>`;
  } else h += `<div class="fl">${btn('Count it as a problem', { a: 'problem' })}</div>`;
  if (j.ideaAt) return h + '<p style="margin-top:12px">Poster has the idea</p>';
  return h + `<div class="fl" style="margin-top:12px">${btn('Give Poster the idea', { a: 'idea', more: j.problem ? '' : 'aria-describedby="ls-noidea" disabled' })}</div>${j.problem ? '' : '<p class="s" id="ls-noidea">Name the problem first. That is what Poster gets.</p>'}`;
}

function doneHtml(P, j) {
  const { esc, btn } = P, posted = j.state === 'posted';
  const what = posted ? `You replied on ${P.day(j.postedAt)}.${j.result ? ` ${RESULTS[j.result]}.` : ''}`
    : j.why === 'skipped' ? `Skipped: ${SKIPS[j.skipReason] ?? CLOSED[j.skipReason] ?? 'Another reason'}.` : j.why === 'late' ? 'Too late' : 'Counted';
  return `<p style="margin-top:18px">${esc(what)}</p>${j.problem ? `<p class="s">Problem: <span${lang(j.problem.name)}>${esc(j.problem.name)}</span> (${Number(j.problem.count)})</p>` : ''}`
    + ((posted || !j.by) && j.text ? `<h3>${posted ? 'Your reply' : 'What you wrote'}</h3><div class="paper"${lang(j.text)}><p>${esc(j.text)}</p></div>` : '')
    + (j.x ? (j.x.mayQuiet ? `<div class="acts">${btn('Never this person again', { a: 'never' })}</div>` : '') : posted ? '' : `<div class="acts">${btn('Put it back on the list', { a: 'again-list' })}</div>`);
}

// env: { now, typed }
export function questionHtml(P, j, st, env) {
  const { esc } = P, closed = j.state === 'posted' || j.state === 'closed';
  const asked = j.askedGone ? '<p class="s">The words were deleted.</p>' : `<div class="say"><p${lang(j.asked)}>${esc(j.asked)}</p></div>`;
  return `<h2 tabindex="-1"${lang(j.title)}>${esc(j.title)}</h2><p class="s">${j.x ? `X, posted ${ago(j.x.at, env.now)}. ${esc(FOUND_IN[j.x.foundIn] ?? '')}` : `${esc(j.place.name)}, added ${P.day(j.at, env.now)}. ${esc(j.brand.name)}`}</p><p>${out(P, j.link, j.x ? 'Open the post' : 'Open the question')}</p>`
    + (closed || j.x ? '' : mayHtml(P, j, st))
    + `<h3 style="margin-top:22px">${j.x ? 'What they wrote' : 'What they asked, in our words'}</h3>${asked}${errorLine(P, st.error)}`
    + (closed ? doneHtml(P, j) : replyHtml(P, j, st, env) + moreHtml(P, j, st));
}

export function lookHtml(P, j, st, now) {
  const { esc, btn } = P;
  let h = `<h2 tabindex="-1">Look for new questions</h2>${errorLine(P, st.error)}`;
  if (!j.searches.length) {
    h += j.owner ? `<p>Save your first search in Settings</p><div class="fl">${btn('Open Settings', { href: '/settings/listener' })}</div>` : '<p>Ask the owner to save a search.</p>';
  } else {
    h += '<p class="s">Each search opens in your browser, newest first. Found a good one? Add it here.</p><h3 style="margin-top:22px">Your searches</h3>';
    h += j.searches.map(x => `<div class="set"><div class="g"><b>${esc(x.name)}</b><span class="s">${esc(x.brand)}. ${x.openedAt ? `Opened ${P.day(x.openedAt, now)}` : 'Not opened yet'}</span></div>${web(x.link) ? btn('Open search', { a: 'opened', v: x.id, href: x.link, more: `aria-label="Open search: ${esc(x.name)}"` }) : ''}</div>`).join('');
  }
  return h + `<div class="acts stay">${btn('Add a question', { a: 'add', kind: 'go' })}${btn('Finished looking', { a: 'looked' })}</div>`;
}

export const todoLine = j => `${j.name}, asked ${j.count} times. ${j.links.map(l => l.link).join(' ')}`;
const placesHtml = (P, j) => `<ul class="know">${j.places.map(p => `<li>${p.n === 1 ? 'Once' : `${Number(p.n)} times`} in ${P.esc(p.name)}</li>`).join('')}</ul>`;
const linksHtml = (P, j) => `<ul>${j.links.map(l => `<li>${out(P, l.link, `Question in ${l.place}, ${P.day(l.at)}`)}</li>`).join('')}</ul>`;

export function problemHtml(P, j, st) {
  const { esc, btn } = P;
  const manual = st.manual ? `<label for="ls-copy">For your to-do list</label><textarea class="in" id="ls-copy" rows="4" readonly>\n${esc(todoLine(j))}</textarea><p role="status">Press Ctrl + C to copy</p>` : '';
  return `<h2 tabindex="-1">The same problem, ${Number(j.count)} times</h2><p${lang(j.name)}>${esc(j.name)}</p><p class="s">${j.first ? `First seen on ${P.day(j.first)}. ` : ''}${esc(j.brand)}</p><h3 style="margin-top:22px">Where it was asked</h3>${placesHtml(P, j)}${linksHtml(P, j)}${errorLine(P, st.error)}${manual}<div class="acts stay">${btn('Give Poster the idea', { a: 'done', v: 'idea', kind: 'go' })}${btn('Copy for your to-do list', { a: 'todo' })}${btn('Not now', { a: 'done', v: 'not' })}</div>`;
}

export function resultHtml(P, j, st) {
  const { esc, btn } = P;
  const head = `<h2 tabindex="-1">Did they answer you?</h2><p class="s">You replied in ${esc(j.place.name)} on ${P.day(j.postedAt)}.</p><p>${out(P, j.link, 'Open the question')}</p>${errorLine(P, st.error)}`;
  if (j.result) return `${head}<p>${esc(RESULTS[j.result])}</p>`;
  return `${head}<div class="acts stay">${btn('They signed up', { a: 'result', v: 'signup', kind: 'go' })}${btn('We talked', { a: 'result', v: 'talk' })}${btn('No answer', { a: 'result', v: 'none' })}</div>`;
}

export function newHtml(P, data, f, st) {
  const { esc, btn } = P, bad = st.bad ?? {};
  const box = (key, o) => withError(P, P.field({ id: 'ls-' + key, ...o, more: `${o.more ?? ''}${bad.box === key ? ' aria-invalid="true"' : ''}` }), 'ls-' + key, bad.box === key ? bad.error : '');
  const tick = (id, words, on) => `<label class="ck"><input type="checkbox" id="${id}"${on ? ' checked' : ''}><span>${words}</span></label>`;
  const brandId = data.brands.length === 1 ? data.brands[0].id : f.brandId;
  const problems = data.brands.find(b => String(b.id) === String(brandId))?.problems ?? [];
  const had = st.had ? `<div class="fl" style="margin-bottom:18px">${btn('Open that question', { a: 'had' })}${st.had.again ? btn('Put it back on the list', { a: 'again-add' }) : ''}</div>` : '';
  return `<form novalidate data-f="add">${box('link', { label: 'Link to the question', type: 'url', value: f.link, more: 'autocomplete="off" placeholder="https://"' })}${had}`
    + box('asked', { label: 'What they asked, in your own words. Leave out names.', type: 'textarea', value: f.asked, more: `rows="4" maxlength="${LIMITS.asked}"${lang(f.asked)}` })
    + box('place', { label: 'Where they asked it', value: f.place, more: `list="ls-places" maxlength="${LIMITS.place}" autocomplete="off"` })
    + datalist(P, 'ls-places', data.places.map(p => p.name))
    + box('brand', { label: 'Which brand can help?', value: brandId, options: [...(data.brands.length > 1 ? [['', 'Choose a brand']] : []), ...data.brands.map(b => [b.id, b.name])] })
    + `<fieldset style="border:0;padding:0;min-width:0;margin-bottom:18px"><legend class="lab">What should come of it?</legend>${tick('ls-reply', 'A reply', f.wantsReply)}${tick('ls-count', 'Count it as a problem', f.count)}`
    + `<p class="err" id="ls-reply-e" role="alert"${bad.box === 'reply' ? `>${P.icon('Warning')}${esc(bad.error)}` : ' hidden>'}</p>`
    + `<div id="ls-counted"${f.count ? '' : ' hidden'}>${box('problem', { label: 'Name of the problem', value: f.problem, more: `list="ls-problems" maxlength="${LIMITS.problem}" autocomplete="off"` })}${datalist(P, 'ls-problems', problems)}${tick('ls-idea', 'Give Poster the idea', f.idea)}</div></fieldset>`
    + `${errorLine(P, bad.box ? '' : bad.error)}${btn('Add question', { kind: 'go' })}</form>`;
}

export function problemsHtml(P, d, open, detail) {
  const { esc } = P;
  const list = d.problems.length ? d.problems.map(p => {
    const shown = p.id === open;
    return `<button type="button" class="row" data-a="problem-row" data-v="${Number(p.id)}" aria-expanded="${shown}"><span class="g"><b${lang(p.name)}>${esc(p.name)}</b><span class="s">${esc(p.brand)}. Last asked ${P.day(p.last)}</span></span><span class="n">${Number(p.count)} ${p.count === 1 ? 'time' : 'times'}</span></button>`
      + (shown && detail ? `<div style="padding:8px 14px">${detail.error ? P.wrong(detail.error) : placesHtml(P, detail) + linksHtml(P, detail)}</div>` : '');
  }).join('') : '<p class="s">No problem is counted yet.</p>';
  const many = (n, one, more) => `${Number(n)} ${n === 1 ? one : more}`;
  const places = d.places.map(p => `<div class="set"><div class="g"><b>${esc(p.name)}</b><span class="s">${esc(MAY[p.may] ?? 'Nobody has chosen what it allows.')}</span><span class="s">${many(p.replies, 'reply', 'replies')}, ${many(p.talks, 'talk', 'talks')}, ${many(p.signups, 'signup', 'signups')}</span></div></div>`).join('');
  return `<h3>What people keep asking for</h3>${list}<h3 style="margin-top:22px">Where it works</h3>${d.early ? `<p class="s">Too early to judge. Wait for ${Number(d.enough)} replies.</p>` : ''}${places || '<p class="s">No places yet.</p>'}`;
}

const came = r => (r.state === 'posted' ? ['Posted', RESULTS[r.result]].filter(Boolean).join(', ')
  : r.state === 'closed' ? { skipped: 'Skipped', late: 'Too late', counted: 'Counted' }[r.why]
    : { write: 'Needs a reply', ready: 'Reply ready', copied: 'Copied, not posted yet' }[r.state]);
const MARK = { write: 'Reply', ready: 'Ready', copied: 'Check', posted: 'Posted', closed: 'Closed' };
export function askedHtml(P, rows) {
  if (!rows.length) return P.empty('hello', 'No questions yet', 'Questions you add are listed here.');
  return rows.map(r => `<a class="row" href="/listener/asked/${Number(r.id)}"><span class="mk">${MARK[r.state] ?? ''}</span><span class="g"><b class="cut"${lang(r.title)}>${P.esc(r.title)}</b><span class="s cut">${P.esc(`${r.place}. ${came(r) ?? ''}`)}</span></span><time class="n">${P.day(r.at)}</time>${P.icon('Next')}</a>`).join('');
}

// ---------- settings (pure) ----------
export const draftOf = s => ({ ...Object.fromEntries(NUMBERS.map(([k]) => [k, s[k]])), searches: s.searches.map(({ name, link, brandId }) => ({ name, link, brandId })), brands: s.brands.map(({ id, name, names }) => ({ id, name, names })) });
export const settingsBody = d => ({ ...Object.fromEntries(NUMBERS.map(([k]) => [k, String(d[k]).trim() ? Number(d[k]) : null])),
  searches: d.searches.map(x => ({ name: x.name, link: x.link, brandId: Number(x.brandId) })), brands: d.brands.map(b => ({ id: b.id, names: b.names })) });
export function settingsHtml(P, d) {
  const { esc, btn } = P;
  const brands = [...(d.brands.length > 1 ? [['', 'Choose a brand']] : []), ...d.brands.map(b => [b.id, b.name])];
  const search = (x, i) => `<fieldset style="border:0;padding:0;min-width:0;margin-bottom:12px"><legend class="lab">Search ${i + 1}</legend>${P.field({ id: `ls-search-${i}-name`, label: 'Name', value: x.name, more: `maxlength="${LIMITS.search}"` })}${P.field({ id: `ls-search-${i}-link`, label: 'Link of the search', type: 'url', value: x.link })}${P.field({ id: `ls-search-${i}-brand`, label: 'Brand', value: x.brandId, options: brands })}${btn('Remove', { a: 'remove', v: i, more: `aria-label="Remove search ${i + 1}${x.name ? `, ${esc(x.name)}` : ''}"` })}</fieldset>`;
  return `<form novalidate><h3>Saved searches</h3>${d.searches.map(search).join('')}${d.searches.length < LIMITS.searches ? `<p style="margin-bottom:18px">${btn('Add a search', { a: 'add-search' })}</p>` : ''}`
    + `<h3>Numbers</h3>${NUMBERS.map(([k, label]) => P.field({ id: 'ls-' + k, label, type: 'number', value: d[k] })).join('')}`
    + `<h3>Your names</h3>${d.brands.map(b => P.field({ id: `ls-names-${Number(b.id)}`, label: `Other names people use for ${b.name}`, value: b.names, help: 'With commas between them.' })).join('')}`
    + `<p class="err" data-wrong role="alert" hidden></p>${btn('Save', { kind: 'go' })}</form>`;
}

// Its second part: what Listener reads on X by itself
const HOURS = [['morning', 'First look, as an hour from 6 to 20'], ['evening', 'Second look, as an hour from 6 to 20']];
export const readingOf = x => ({ on: x.on, now: x.now, accounts: x.accounts.map(a => '@' + a).join('\n'), topics: x.topics.join('\n'), rivals: x.rivals.map(r => r.name + (r.account ? ` @${r.account}` : '')).join('\n'), voice: x.voice, morning: x.morning, evening: x.evening });
export const readingBody = d => ({ accounts: d.accounts, topics: d.topics, rivals: d.rivals, voice: d.voice, ...Object.fromEntries(HOURS.map(([k]) => [k, String(d[k]).trim() ? Number(d[k]) : null])) });
export function readingHtml(P, d, now) {
  const { esc } = P, { why, last, rupees, account, unknown } = d.now, box = (k, label, rows, help) => P.field({ id: 'lx-' + k, label, type: 'textarea', value: d[k], help, more: `rows="${rows}"` });
  return `<section style="margin-top:32px"><h3>Posts on X</h3><div class="set"><div class="g"><b>Read X for me</b><span class="s">Twice a day, Monday to Saturday, as ${esc(account)}. You press Reply yourself.</span></div><label class="tog"><input type="checkbox" role="switch" data-a="reading" aria-label="Read X for me"${d.on ? ' checked' : ''}></label></div><p class="err" id="lx-on-e" role="alert" hidden></p>`
    + (why ? P.msg(d.on ? 'late' : 'warn', d.on ? 'It can\'t read now' : 'It can\'t read yet', why) : '') + `<p class="s" style="margin:12px 0 18px">${last ? `Last look ${esc(P.day(last.at, now))}, ${esc(P.time(last.at))}: ${last.error ? esc(last.error) : `${Number(last.found)} new ${last.found === 1 ? 'post' : 'posts'}`}. ` : 'It has not looked yet. '}Reading cost ₹${Math.round(rupees)} this month.${unknown?.length ? ` Posts that mention you are left out until ${esc(unknown.join(' and '))} was connected once in Poster, so your own posts are never offered.` : ''}</p>`
    + `<form novalidate data-f="reading">${box('accounts', 'Accounts', 6, `One on each line, at most ${X.most.accounts}, such as @sample.`)}${box('rivals', 'Competitors', 4, `One on each line, at most ${X.most.rivals}, with their account after the name. Their own posts are left out.`)}${box('topics', 'Topics', 6, `A few words on each line, at most ${X.most.topics}. Used when few people talk about a competitor.`)}`
    + HOURS.map(([k, label]) => P.field({ id: 'lx-' + k, label, type: 'number', value: d[k] })).join('') + `${box('voice', 'How the brand answers', 14, 'Claude follows this for posts on X.')}<p class="err" data-wrong role="alert" hidden></p>${P.btn('Save what to read')}</form></section>`;
}

// ---------- drawing and doing ----------
function undoable(P, ctx, r, more = {}) {
  const undo = r.undo && (async () => { const u = await ctx.api('undo', { token: r.undo }); P.toast(u.error ?? u.said ?? 'Undone'); await ctx.refresh(); });
  P.toast(r.said, { ...more, undo: undo || undefined });
}

// One thing to do: a job, or a question opened from All questions
async function mount(el, ctx, url) {
  el.dataset.kept = ''; // what was typed lives in S, so the list may be drawn again each minute
  const P = ctx.parts, stop = P.waiting(el);
  let j = await ctx.api(API + url);
  stop();
  if (!el.isConnected) return;
  if (j.error) {
    el.innerHTML = P.wrong(j.error);
    el.onclick = e => { if (e.target.closest('[data-a="again"]')) mount(el, ctx, url); };
    return;
  }
  const kind = j.kind ?? 'question', id = kind === 'look' ? 'look' : `${kind}-${j.id}`;
  const st = () => (S.ui[id] ??= {});
  const focus = sel => el.querySelector(sel)?.focus();
  const q = `${API}questions/${encodeURIComponent(j.id)}`;
  const draw = () => {
    const a = typeof document === 'undefined' ? null : document.activeElement, mine = a && el.contains?.(a);
    const key = !mine ? '' : a.id ? '#' + a.id : a.dataset?.a ? `[data-a="${a.dataset.a}"]${a.dataset.v === undefined ? '' : `[data-v="${a.dataset.v}"]`}` : '';
    el.innerHTML = kind === 'look' ? lookHtml(P, j, st(), Date.now()) : kind === 'problem' ? problemHtml(P, j, st()) : kind === 'result' ? resultHtml(P, j, st())
      : questionHtml(P, j, st(), { now: Date.now(), typed: S.typed[j.id] });
    if (key) focus(key);
  };

  // ----- the reply box -----
  const typed = () => (S.typed[j.id] ??= wordsOf(j));
  function live() {
    const { list, hasLink, hasPitch } = checksFor(j, S.typed[j.id]), stopped = !mayCopy(list), html = checkItems(P, list);
    const box = el.querySelector('#ls-checks'), wrap = el.querySelector('#ls-linkwrap'), hint = el.querySelector('#ls-hint'), why = el.querySelector('#ls-why'), copy = el.querySelector('[data-a="copy"]');
    if (box && box.innerHTML !== html) box.innerHTML = html; // read out only when it changed
    if (wrap) wrap.hidden = !hasLink;
    const tool = el.querySelector('#ls-toolwrap'), chip = el.querySelector('#ls-by'); if (tool) tool.hidden = !hasPitch; if (chip) chip.hidden = wordsOf(j, S.typed[j.id]).text !== j.text;
    if (hint) hint.hidden = !!wordsOf(j, S.typed[j.id]).text.trim();
    if (why) why.textContent = list.find(c => c.kind === 'stop')?.text ?? '';
    if (copy) copy.disabled = stopped;
  }
  // saves by itself; nothing is drawn again, so the cursor and the button being clicked stay
  function save() {
    const t = S.typed[j.id];
    if (!t || j.state === 'copied') return st().saving;
    const sent = JSON.stringify(t);
    return (st().saving = (async () => {
      const r = await ctx.api(`${q}/reply`, t);
      if (r.ok) {
        j = { ...j, ...r };
        if (JSON.stringify(S.typed[j.id]) === sent) delete S.typed[j.id];
      }
      st().saveError = r.ok ? r.back ?? '' : `Not saved. ${r.error} Your words are still in the box.`;
      if (r.ok) el.dataset.kept = ''; else delete el.dataset.kept; // then nothing is drawn over words that are only here
      const line = el.querySelector('#ls-saved');
      if (line) line.textContent = st().saveError || 'Saved';
    })());
  }

  // ----- actions -----
  // an action that changes the list: the app draws the page again
  // keep: what is open and typed beside it stays
  async function act(path, body, keep) {
    if (busy.has(id)) return {};
    busy.add(id);
    const was = st();
    S.ui[id] = keep ? { ...was, error: '', bad: '' } : {};
    let r;
    try { r = await ctx.act(path, body); } finally { busy.delete(id); }
    if (r.error) {
      S.ui[id] = { ...was, error: r.box ? '' : r.error, bad: r.box ? r.error : '' };
      if (el.isConnected) { draw(); focus(r.box ? '#ls-problem' : '.err[tabindex]'); }
    } else if (!keep) delete S.ui[id];
    return r;
  }
  const open = (panel, sel) => { st().panel = panel; st().error = ''; st().bad = ''; draw(); focus(sel); };

  async function copy(body) {
    if (busy.has(id)) return;
    busy.add(id);
    try {
      await st().saving;
      const r = await ctx.api(`${q}/copied`, body);
      if (!r.ok) { st().error = r.error; draw(); return focus('.err[tabindex]'); }
      j = { ...j, ...r };
      delete S.typed[j.id];
      let taken = true; // on X the words go along in the link, so nothing has to be pasted
      if (!j.x) try { await outside.copy(r.text); } catch { taken = false; }
      const to = j.x ? replyLink(j.link, r.text) : j.link;
      Object.assign(st(), { error: '', manual: !taken, blocked: !taken || !(web(to) && outside.open(to)) });
      draw();
      if (taken) return focus('h2'); // not onto "Yes, I posted it": a second Enter would say so
      el.querySelector('#ls-copy')?.focus();
      el.querySelector('#ls-copy')?.select();
    } finally { busy.delete(id); }
  }

  async function answer(result) {
    if (result !== 'talk') return act(`${q}/result`, { result });
    if (busy.has(id)) return;
    busy.add(id);
    try {
      const r = await ctx.api(`${q}/result`, { result });
      if (!r.ok) { st().error = r.error; draw(); return focus('.err[tabindex]'); }
      delete S.ui[id]; await ctx.refresh();
      undoable(P, ctx, r, { open: outside.search, openText: 'Add a customer' });
    } finally { busy.delete(id); }
  }

  function backAgain() {
    if (!j.askedGone) return act(`${q}/again`, {});
    return P.ask({
      title: 'Put it back on the list', yes: 'Put it back',
      body: P.field({ id: 'ls-words', label: 'What they asked, in your own words. Leave out names.', type: 'textarea', more: `rows="4" maxlength="${LIMITS.asked}"` }),
      onYes: async form => (await act(`${q}/again`, { asked: form.querySelector('#ls-words').value })).error,
    });
  }

  el.onclick = async e => {
    const t = e.target.closest('[data-a]');
    if (!t || t.disabled) return;
    const { a, v } = t.dataset;
    if (kind === 'look') {
      if (a === 'add') return ctx.go('listener/new');
      if (a === 'looked') return act(`${API}looked`, {});
      if (a !== 'opened') return;
      // the link itself opens the search; here it is only noted
      const x = j.searches.find(s => String(s.id) === String(v)), r = await ctx.api(`${API}searches/${encodeURIComponent(v)}/opened`, { link: x.link });
      if (r.ok) x.openedAt = Date.now();
      st().error = r.ok ? '' : r.error;
      return draw();
    }
    if (kind === 'problem') {
      const url = `${API}problems/${encodeURIComponent(j.id)}/done`;
      if (a === 'done') return act(url, { how: v });
      if (a === 'todo') {
        try { await outside.copy(todoLine(j)); } catch { st().manual = true; draw(); el.querySelector('#ls-copy')?.select(); return focus('#ls-copy'); }
        return act(url, { how: 'todo' });
      }
      return;
    }
    if (kind === 'result') {
      if (a === 'result') return answer(v);
      return;
    }
    if (a === 'may') return act(`${API}places/${encodeURIComponent(j.place.id)}`, { may: v }, st().panel !== 'may');
    if (a === 'change-may') return open('may', '[data-a="may"]');
    if (a === 'later') return open('later', '#ls-day');
    if (a === 'problem') return open('problem', '#ls-problem');
    if (a === 'back') { delete st().name; delete st().date; return open('', `[data-a="${v === 'may' ? 'change-may' : v}"]`); }
    if (a === 'use') {
      Object.assign(typed(), { text: j.claude });
      const saving = save();
      draw(); focus('#ls-reply');
      return saving;
    }
    if (a === 'copy') return copy({ ...wordsOf(j, S.typed[j.id]), text: el.querySelector('#ls-reply')?.value ?? wordsOf(j, S.typed[j.id]).text });
    if (a === 'recopy') return copy({ text: j.text, linkOk: j.linkOk, ...(j.x && { toolOk: j.x.toolOk }) });
    if (a === 'never') { await st().saving; return act(`${q}/quiet`, {}); }
    if (a === 'yes' || a === 'no') return act(`${q}/posted`, { yes: a === 'yes' });
    if (a === 'idea') return act(`${q}/idea`, {});
    if (a === 'again-list') return backAgain();
    if (a === 'skip') {
      await save();
      return P.ask({
        title: 'Why skip this one?', yes: 'Skip',
        body: Object.entries(SKIPS).filter(([val]) => !j.x || val !== 'rules').map(([val, words], i) => `<label class="ck"><input type="radio" name="why" value="${P.esc(val)}"${i ? '' : ' checked'}><span>${P.esc(words)}</span></label>`).join(''),
        onYes: async form => (await act(`${q}/skip`, { reason: form.querySelector('[name="why"]:checked').value })).error,
      });
    }
  };
  el.oninput = e => {
    const { id: box, value, checked } = e.target;
    if (box === 'ls-reply') { typed().text = value; live(); }
    else if (box === 'ls-linkok') { typed().linkOk = checked; live(); }
    else if (box === 'ls-toolok') { typed().toolOk = checked; live(); }
    else if (box === 'ls-problem') st().name = value;
    else if (box === 'ls-day') st().date = value;
  };
  el.onchange = e => { const k = { 'ls-linkok': 'linkOk', 'ls-toolok': 'toolOk' }[e.target.id]; if (k) { typed()[k] = e.target.checked; live(); return save(); } };
  ctx.parts.onLeave(el, e => { if (e.target.id === 'ls-reply') return save(); });
  el.onsubmit = async e => {
    e.preventDefault();
    if (st().panel === 'problem') return act(`${q}/problem`, { name: el.querySelector('#ls-problem')?.value ?? st().name ?? '' });
    if (st().panel !== 'later') return;
    const date = el.querySelector('#ls-day').value, ok = date > india(Date.now());
    P.fieldError(el, 'ls-day', ok ? '' : 'Choose a day after today.');
    if (!ok) return;
    await save();
    return act(`${q}/later`, { dueAt: P.toTime(date, '00:00') });
  };
  draw();
}

export const work = (el, job, ctx) => mount(el, ctx, `jobs/${encodeURIComponent(job.id)}`);

// ---------- Add a question ----------
async function addPage(el, ctx) {
  el.dataset.kept = '';
  const P = ctx.parts, stop = P.waiting(el), data = await ctx.api(API + 'new');
  stop();
  if (!el.isConnected) return;
  if (data.error) {
    el.innerHTML = P.wrong(data.error);
    el.onclick = e => { if (e.target.closest('[data-a="again"]')) addPage(el, ctx); };
    return;
  }
  const st = {}, focus = sel => el.querySelector(sel)?.focus();
  const draw = () => { el.innerHTML = newHtml(P, data, S.new, st); };
  const show = id => ctx.go(`listener/asked/${id}`);
  const brandId = () => (data.brands.length === 1 ? data.brands[0].id : Number(S.new.brandId) || null);

  async function send(path, body) {
    if (busy.has('add')) return;
    busy.add('add');
    let r;
    try { r = await ctx.api(path, body); } finally { busy.delete('add'); }
    if (!r.ok) {
      st.bad = { box: r.box, error: r.error };
      if (r.id) st.had = { id: r.id, again: r.again };
      draw();
      return focus(r.box ? `#ls-${r.box}` : '.err[tabindex]');
    }
    const id = r.id ?? st.had?.id;
    S.new = fresh();
    await ctx.refresh(); // the new one is in the list, and the form is empty again
    undoable(P, ctx, r, { open: () => (r.job ? ctx.go('listener/' + r.job) : show(id)) });
    outside.focus('#ls-link'); // one look often finds several
  }

  el.oninput = el.onchange = e => {
    const { id, value, checked } = e.target, f = S.new;
    if (id === 'ls-link') {
      f.link = value;
      st.had = null;
      if (f.placeTyped) return;
      f.place = readLink(value).place ?? '';
      const box = el.querySelector('#ls-place');
      if (box) box.value = f.place;
    } else if (id === 'ls-asked') f.asked = value;
    else if (id === 'ls-place') { f.place = value; f.placeTyped = !!value; }
    else if (id === 'ls-brand') {
      f.brandId = value;
      const list = el.querySelector('#ls-problems');
      if (list) list.innerHTML = (data.brands.find(b => String(b.id) === value)?.problems ?? []).map(n => `<option value="${P.esc(n)}"></option>`).join('');
    } else if (id === 'ls-reply') f.wantsReply = checked;
    else if (id === 'ls-count') {
      f.count = checked;
      const more = el.querySelector('#ls-counted');
      if (more) more.hidden = !checked;
    } else if (id === 'ls-problem') f.problem = value;
    else if (id === 'ls-idea') f.idea = checked;
  };
  el.onsubmit = e => {
    e.preventDefault();
    const f = S.new;
    st.bad = null; st.had = null;
    return send(API + 'questions', { link: f.link, asked: f.asked, place: f.place, brandId: brandId(), wantsReply: f.wantsReply, problem: f.count ? f.problem : '', idea: f.count && f.idea });
  };
  el.onclick = e => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'had') return show(st.had.id);
    if (a === 'again-add') return send(`${API}questions/${encodeURIComponent(st.had.id)}/again`, { asked: S.new.asked, brandId: brandId(), problem: S.new.count ? S.new.problem : '', idea: S.new.count && S.new.idea });
  };
  draw();
}

// ---------- Problems ----------
async function problemsPage(el, ctx) {
  el.dataset.kept = '';
  const P = ctx.parts, stop = P.waiting(el), d = await ctx.api(API + 'problems');
  stop();
  if (!el.isConnected) return;
  let detail = null;
  const load = async () => (S.problem ? ctx.api(`${API}problems/${encodeURIComponent(S.problem)}`) : null);
  const draw = () => { el.innerHTML = d.error ? P.wrong(d.error) : problemsHtml(P, d, S.problem, detail); };
  el.onclick = async e => {
    const t = e.target.closest('[data-a]');
    if (!t) return;
    if (t.dataset.a === 'again') return problemsPage(el, ctx);
    if (t.dataset.a !== 'problem-row') return;
    const id = Number(t.dataset.v);
    S.problem = S.problem === id ? null : id;
    detail = await load();
    draw();
    el.querySelector(`[data-a="problem-row"][data-v="${id}"]`)?.focus();
  };
  if (!d.error) detail = await load();
  draw();
}

// ---------- All questions ----------
async function askedPage(el, ctx, id) {
  el.dataset.kept = '';
  if (id) return mount(el, ctx, `questions/${encodeURIComponent(id)}`);
  const P = ctx.parts, stop = P.waiting(el), r = await ctx.api(API + 'questions');
  stop();
  if (!el.isConnected) return;
  el.innerHTML = r.error ? P.wrong(r.error) : askedHtml(P, r.rows);
  el.onclick = e => { if (e.target.closest('[data-a="again"]')) askedPage(el, ctx); };
}

// ---------- settings ----------
async function settings(el, ctx) {
  const P = ctx.parts;
  el.onclick = el.oninput = el.onchange = el.onsubmit = null;
  const now = async () => { const s = await ctx.api(API + 'settings'); if (!s.error) { S.reading.on = s.x.on; S.reading.now = s.x.now; } }; // what it says about reading, without touching what is being typed
  if (S.settings) { await now(); if (!el.isConnected) return; } else {
    const stop = P.waiting(el), s = await ctx.api(API + 'settings');
    stop();
    if (!el.isConnected) return;
    if (s.error) {
      el.innerHTML = P.wrong(s.error);
      el.onclick = e => { if (e.target.closest('[data-a="again"]')) settings(el, ctx); };
      return;
    }
    S.settings = draftOf(s); S.reading = readingOf(s.x);
  }
  const d = S.settings, x = S.reading, focus = sel => el.querySelector(sel)?.focus();
  const draw = () => { el.innerHTML = settingsHtml(P, d) + readingHtml(P, x, Date.now()); };
  let saving = false;
  el.oninput = el.onchange = e => {
    const { id, value } = e.target, search = id.match(/^ls-search-(\d+)-(name|link|brand)$/), names = id.match(/^ls-names-(\d+)$/), read = id.match(/^lx-(accounts|topics|rivals|voice|morning|evening)$/);
    if (search) d.searches[search[1]][search[2] === 'brand' ? 'brandId' : search[2]] = value;
    else if (read) x[read[1]] = value;
    else if (names) d.brands.find(b => b.id === Number(names[1])).names = value;
    else if (NUMBERS.some(([k]) => 'ls-' + k === id)) d[id.slice(3)] = value;
  };
  el.onclick = e => {
    const t = e.target.closest('[data-a]');
    if (!t) return;
    const { a, v } = t.dataset;
    if (a === 'reading') return turn(t);
    if (a === 'add-search') {
      d.searches.push({ name: '', link: '', brandId: d.brands.length === 1 ? d.brands[0].id : '' });
      draw(); focus(`#ls-search-${d.searches.length - 1}-name`);
    } else if (a === 'remove') {
      d.searches.splice(Number(v), 1);
      draw(); focus('[data-a="add-search"]');
    }
  };
  // the switch shows what the app says, never what was only clicked
  async function turn(t) {
    const on = t.checked; t.checked = x.on; if (saving) return;
    saving = true;
    const r = await ctx.api(API + 'x/on', { on });
    await now(); saving = false;
    if (!el.isConnected) return;
    draw(); focus('[data-a="reading"]');
    if (r.ok) return P.toast(r.said);
    const wrong = el.querySelector('#lx-on-e'); wrong.textContent = r.error; wrong.hidden = false;
  }
  el.onsubmit = async e => {
    e.preventDefault();
    if (saving) return;
    saving = true;
    const reading = e.target.dataset?.f === 'reading', r = await ctx.api(API + (reading ? 'x' : 'settings'), reading ? readingBody(x) : settingsBody(d));
    saving = false;
    const wrong = e.target.querySelector?.('[data-wrong]') ?? el.querySelector('[data-wrong]');
    if (wrong) wrong.hidden = true;
    if (r.ok) { if (!reading) S.settings = null; return P.toast(r.said ?? 'Saved'); }
    if (r.box) return P.fieldError(el, (reading ? 'lx-' : 'ls-') + r.box, r.error);
    if (wrong) { wrong.textContent = r.error; wrong.hidden = false; }
  };
  draw();
}

export default {
  band: ['question to answer', 'questions to answer'],
  start: { name: 'Add a question', run: ctx => ctx.go('listener/new') },
  views: [{ id: 'new', name: 'Add a question', line: 'One you found online', show: addPage }, { id: 'problems', name: 'Problems', line: 'What people keep asking for', show: problemsPage },
    { id: 'asked', name: 'All questions', line: 'What came of each one', opens: true, show: askedPage }],
  work,
  settings: { line: 'Your searches, posts on X, and your names', show: settings },
};
