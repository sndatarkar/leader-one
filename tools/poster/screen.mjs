// Poster's screens in the new frame: the calendar, Results, Write post, the gathered jobs from Today, and its part of Settings.
// What a person typed, ticked or opened lives in S, not in the page, so drawing again never loses it.
import { istDay, xLength } from './rules.mjs';

const KIND = { story: 'Story', joke: 'Joke', question: 'Question', tip: 'Tip', numbers: 'Numbers', product: 'Product change', news: 'News', research: 'Research' };
const MINE = ['story', 'joke', 'question', 'tip', 'numbers']; // a person may write these. The others need a source or a released change
const NO = ['not true', 'not funny', 'not us', 'too late'];
const STATE = { posted: ['Posted', 'ok', 'Done'], going: ['Going out', '', 'Time'], checking: ['Being checked', '', 'Info'], needs: ['Needs you', 'warn', 'Warning'], onx: ['Scheduled on X', '', 'Date'],
  byhand: ['Put it on X yourself', 'warn', 'Info'], missing: ['Not found on X', 'late', 'Warning'], sent: ['Look on X', 'late', 'Warning'], problem: ['Not posted', 'late', 'Close'], dropped: ['Dropped', '', 'Close'] };
const SHOW = { posted: ['posted'], coming: ['going', 'byhand', 'checking', 'onx'], needs: ['needs', 'problem', 'sent', 'missing'], dropped: ['dropped'] };
const FAILED = ['problem', 'missing', 'sent']; // did not go out
const RESULTS = ['views', 'likes', 'replies', 'saves'];
const IST = 19_800_000, DAY = 86_400_000;

export const S = { cur: null, open: {}, ticks: {}, err: {}, said: {}, gone: null, week: 0, acc: 'both', mode: 'week', show: 'all', idea: '', extra: '', count: null, data: {}, write: {}, typed: {}, emptied: '', pics: {}, asks: {}, asking: null, seen: new Set() };
// pics: the picture of each post, as it was shown. asks: what somebody is asking for. asking: whose box is open. seen: the posts a person has had in front of them
try { S.acc = localStorage.getItem('poAcc') || 'both'; S.mode = localStorage.getItem('poMode') || 'week'; } catch { /* no storage */ }
const keep = (k, v) => { try { localStorage.setItem(k, v); } catch { /* no storage */ } };

const cap = s => String(s ?? '').charAt(0).toUpperCase() + String(s ?? '').slice(1);
const num = n => Number(n).toLocaleString('en-IN');
const plus = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * DAY).toISOString().slice(0, 10);
const monday = (now, week) => { const d = istDay(now); return plus(d, 7 * week - (new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7); };
const local = t => new Date(t + IST).toISOString().slice(0, 16); // India time, as a datetime-local box takes it
const weekday = d => new Intl.DateTimeFormat('en-IN', { weekday: 'long', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'));
const dayOf = (P, d) => P.day(P.toTime(d, '12:00'));
const at = (P, t) => `${P.day(t)}, ${P.time(t)}`;
const rs = (P, usd, rate) => P.money(Math.round(usd * rate * 100));

// ---------- the rules of what is shown (pure) ----------
const proven = (p, i) => p.check?.facts?.[i]?.holds === true; // Claude found it true, so nobody has to tick it
export const ready = attention => attention.filter(p => p.state === 'needs' && p.status === 'draft' && !p.alone && !p.check?.wrong && !p.check?.sensitive && p.confirm.every((_, i) => proven(p, i)));
export const filterPosts = (posts, acc, show) => posts.filter(p => (acc === 'both' || p.voice === acc) && (!SHOW[show] || SHOW[show].includes(p.state)));
const jobOf = p => (FAILED.includes(p.state) ? 'problems' : p.state === 'byhand' ? 'byhand' : 'posts');
export const jobPosts = (attention, job) => attention.filter(p => jobOf(p) === (/(problems|byhand)$/.exec(job)?.[1] ?? 'posts'));
// What the agent was asked for, as askHtml draws it
export function askOf({ comments = [], why } = {}) {
  const c = comments[0], comment = c?.text ?? '';
  if (c?.state === 'waits') return { state: 'waiting', comment, why };
  if (c?.state === 'working') return { state: 'writing', comment };
  return c?.state === 'written' && !c.putBack ? { state: 'again', comment, earlier: c.before } : {};
}
// What the second agent found in exactly these words. Null: nobody checked them yet
export const checkOf = p => { const why = p.check && (p.check.wrong || p.check.facts.find(f => !f.holds)?.note); return p.check ? { holds: !why, why } : null; };
const pictured = p => !p.drawn || S.pics[p.id]?.made === p.drawn.made; // the picture that stands there now was shown

// The buttons of a post with nothing being typed: [action, words, kind, disabled]
export function buttons(p, { owner, x, ticked = true, seen = true }) {
  if (askOf(p.asked).state === 'writing') return []; // nobody changes or approves it meanwhile
  const draft = p.status === 'draft', sendingOff = p.status === 'approved';
  const live = (draft || sendingOff) && !p.postedAt && !p.postingAt;
  const retime = owner && live && p.state !== 'dropped' ? ['retime', p.held ? 'Time on X' : 'Change time'] : null;
  const hold = !owner || p.postingAt ? null : p.held ? ['release', 'Let the app post it'] : x?.accounts?.[p.voice]?.connected ? ['hold', 'Already scheduled on X'] : null;
  const list = draft ? [owner && ['approve', !ticked ? 'Approve once checked' : seen ? 'Approve' : 'Approve once the picture is there', 'go', !ticked || !seen], ['edit', 'Edit', owner ? '' : 'go'], retime, owner && ['skip', 'Skip'], hold, p.drawn && ['savepic', 'Save picture', '', !seen], p.drawn && ['nopic', 'Take the picture out']]
    : sendingOff ? [p.drawn && ['savepic', 'Save picture', 'go', !seen], ['copy', 'Copy words', p.drawn ? '' : 'go'], ['openx', 'Open in X'], ['posted', 'Mark as posted'], retime, owner && ['back', 'Back to draft'], owner && !p.postingAt && ['skip', 'Stop this post'], hold].map(b => b && b[0] === 'copy' && !p.drawn ? ['copy', 'Copy', 'go'] : b)
      : p.postedAt ? [RESULTS.every(k => p[k] == null) ? ['numbers', 'Enter results', p.due ? 'go' : ''] : ['numbers', 'Change results']] : [];
  return list.filter(Boolean);
}

const chipOf = (P, s) => (STATE[s] ? P.chip(...STATE[s]) : '');
const ticksOf = p => { let t = S.ticks[p.id]; if (t?.version !== p.version) { t = S.ticks[p.id] = new Set(); t.version = p.version; } return t; }; // changed words need checking again
const costLine = (P, p, rate) => (p.cost == null ? '' : p.cost ? `X cost ${rs(P, p.cost, rate)}` : 'X cost nothing');
const outside = (P, url, words) => (/^https?:\/\//i.test(url || '') ? `<a class="lnk" href="${P.esc(url)}" target="_blank" rel="noopener noreferrer">${P.esc(words)}</a>` : P.esc(url || ''));
const copyable = (P, t) => `<button type="button" class="lnk po-copy" title="Copy" data-a="copy" data-c="${P.esc(t)}">${P.esc(t)}</button>`;
const count = text => `<p class="s n" data-count>${xLength(text)} of 280</p>`;
const warn = (P, text) => P.msg('warn', '', text);
// The picture as it will be on X, or why it isn't there yet
function pictureHtml(P, p) {
  const { esc, btn } = P, x = S.pics[p.id], up = x?.made === p.drawn.made, name = 'The picture of this post';
  return `<figure data-pic="${Number(p.id)}" style="margin:0;display:grid;gap:8px;justify-items:start">${up ? `<button type="button" data-a="big" data-v="${Number(p.id)}" aria-label="Open the picture large" style="padding:0;border:0;background:none;cursor:zoom-in;max-width:100%"><img src="${esc(x.src)}" alt="${esc(p.drawn.description)}" style="display:block;width:min(100%,360px);height:auto;border-radius:10px;border:1px solid var(--line)"></button><figcaption class="s">For people who can't see it: ${esc(p.drawn.description)}</figcaption>`
    : x?.error ? `<p class="err" role="alert">${P.icon('Warning')}${esc(x.error)}</p>${btn('Try again', { a: 'pic', v: p.id, more: `aria-label="${name}: try again"` })}` : `<p class="s" role="status">${esc(x?.waits ? `${x.waits}. The picture comes after it.` : 'Making the picture. That takes a few seconds.')}</p>`}</figure>`;
}

// ---------- one post ----------
export function card(p, env) {
  const P = env.parts, { esc, btn, field, msg } = P, { owner, name } = env;
  const id = p.id, o = S.open[id], draft = p.status === 'draft', live = p.status === 'approved', now = env.now ?? Date.now();
  const newer = o?.mode === 'edit' && !o.saving && o.seen !== p.version; // another text stands there since they began to type: theirs goes over it only when they say so
  if (newer) { o.theirs = p.text + (p.firstReply ? `\n\nFirst reply: ${p.firstReply}` : ''); }
  const ticks = ticksOf(p), ticked = p.confirm.every((_, i) => proven(p, i) || ticks.has(i)), when = p.when ?? p.at;
  const phrase = p.postedAt ? `Posted ${at(P, p.postedAt)}` : p.state === 'dropped' ? '' : !when ? (draft || live ? 'No time yet' : '') : `${({ going: 'Goes out', byhand: 'Put it on X', onx: 'On X', missing: 'Was due on X', sent: 'Sent for' })[p.state] || 'Planned for'} ${at(P, when)}`;
  const src = p.source ? `${p.source.name ? esc(p.source.name) + ', ' : ''}${/^\d{4}-\d\d-\d\d$/.test(p.source.date || '') ? esc(dayOf(P, p.source.date)) : esc(p.source.date || 'undated')}. ${outside(P, p.source.url, 'Open source')}` : '';
  const f = (key, label, more = '', extra = {}) => field({ id: `po-${id}-${key}`, label, value: o?.[key], more: `data-f="${key}" ${more}`, ...extra });
  const b = (a, words, kind = '', off) => btn(words, { a, v: id, kind, more: off ? 'disabled' : '' });
  let h = `<div class="fl"><b>${esc(cap(p.voice))}</b><span>${esc(KIND[p.kind] ?? p.kind)}</span>${p.postedAt ? '' : chipOf(P, p.state)}<span class="n">${esc(phrase)}</span>${p.postedAt && p.url ? outside(P, p.url, 'Open on X') : ''}</div>`;
  const mine = p.agent && !p.edited, ask = askOf(p.asked), writing = ask.state === 'writing';
  if (mine && draft) h += `<div class="fl">${P.writtenByChip(cap(p.agent))}${writing ? '' : P.checkedChip(checkOf(p))}</div>`;
  if (src || (draft && p.expiresAt)) h += `<p class="s">${src}${draft && p.expiresAt ? ` Post before ${esc(at(P, p.expiresAt))}.` : ''}</p>`;
  if (p.state === 'checking') h += `<p class="s">Claude is checking this post.${owner ? ' You can still approve it now.' : ''}</p>`;
  if (p.dropped) h += warn(P, `Dropped: ${p.dropped}`);
  if (draft && p.check?.sensitive) h += warn(P, `Waits for the owner: ${p.check.sensitive}`);
  if (!p.postedAt && p.check?.wrong && !(mine && draft)) h += msg('late', '', `Claude found a problem: ${p.check.wrong}`);
  if (o?.mode === 'edit') {
    if (o.theirs) h += `<div><p class="s">It now says:</p><p class="po-words">${esc(o.theirs)}</p></div>`;
    h += f('text', 'The post', '', { type: 'textarea' }) + count(o.text) + f('firstReply', 'First reply, for a link');
  } else h += `<p class="po-words">${esc(p.text)}</p>`;
  if (p.drawn) h += pictureHtml(P, p);
  if (live && p.state === 'byhand') h += P.msg('info', 'Put this one on X yourself', `${name} can't send a picture to X yet, so this post waits for you. Save the picture, open X, and post both. Then mark it as posted.`);
  if (o?.mode !== 'edit' && !p.postedAt) {
    const reply = p.firstReply || p.source?.url;
    if (reply) h += `<p class="s">First reply: ${copyable(P, reply)}</p>`;
    if (p.picture) h += `<p class="s">Picture: ${esc(p.picture)}</p>`;
    if (p.confirm.length) h += `<div><p class="s">${draft && p.confirm.some((_, i) => !proven(p, i)) ? 'Check before approving:' : 'Facts in this post:'}</p>${p.confirm.map((c, i) => {
      const fact = p.check?.facts?.[i], note = fact?.note ? `<span class="s">Claude: ${esc(fact.note)}</span>` : '';
      if (proven(p, i)) return `<div class="po-fact"><p>${esc(c)}</p><p class="s">${P.chip('Checked by Claude', 'ok')} ${fact.proof ? outside(P, fact.proof, 'Proof') + '. ' : ''}${esc(fact.note || '')}</p></div>`;
      return draft && owner ? `<label class="ck"><input type="checkbox" data-tick="${i}"${ticks.has(i) ? ' checked' : ''}><span>${esc(c)} ${note}</span></label>` : `<div class="po-fact"><p>${esc(c)}</p>${note}</div>`;
    }).join('')}</div>`;
    h += p.warnings.map(w => warn(P, w.message)).join('') + `<p class="s n">${Number(p.length)} of 280</p>`;
  }
  if (p.postedAt && now - p.postedAt < 2 * DAY && (p.firstReply || p.source?.url)) h += `<p class="s">First reply, to add on X: ${copyable(P, p.firstReply || p.source.url)}</p>`;
  if (!p.postedAt && p.held) h += `<p class="s">Scheduled on X by hand, so ${esc(name)} won't post it. Mark it as posted once it's out.</p>`;
  if (live && p.xError) h += warn(P, `This didn't go to X: ${p.xError} To change it, move it back to draft.`);
  if (live && p.postingAt) h += warn(P, `${name} sent this to X at ${at(P, p.postingAt)} and is waiting to hear that it's out. Look on X. If it's there, mark it as posted. If not, move it back to draft.`);
  const c = p.community || {};
  if (c.at) h += `<p class="s">In the community since ${esc(at(P, c.at))}. ${outside(P, c.url, 'Open it')}.${draft || live ? ' Edit, skip or delete it there too: changes here stay here.' : ''}</p>`;
  else if (c.error) h += warn(P, `The community refused this: ${c.error}${draft ? ' Edit it to try again.' : ''}`);
  else if (c.byItself && env.community?.on) h += '<p class="s">Nothing to check, so this goes to the community without approval. Skip it to stop that.</p>';
  const timeForm = cancel => `${field({ id: `po-${id}-when`, type: 'datetime-local', label: `${p.held ? 'Time on X' : 'Goes out at'}, India time`, value: o?.when ?? (p.at ? local(p.at) : ''), more: 'data-f="when"' })}<div class="fl">${b('time', 'Save time', 'go')}${cancel ? b('close', 'Cancel') : ''}</div>`;
  const askTime = owner && p.held && !p.at && !o && (draft || live) && !p.postingAt && p.state !== 'dropped';
  if (askTime) h += warn(P, 'When is it set to go out on X?') + timeForm(false);
  if (p.cost != null) h += `<p class="s n">${esc(costLine(P, p, env.rate))}</p>`;
  if (S.said[id]) h += warn(P, S.said[id]);
  if (S.err[id]) h += `<p class="err" role="alert">${P.icon('Warning')}${esc(S.err[id])}</p>`;
  if (o?.mode === 'edit') h += newer ? `<div class="fl" role="group" aria-label="Which text goes on">${b('close', 'Use the new version', 'go')}${b('mine', 'Keep my words')}</div>` : `<div class="fl">${b('save', 'Save', 'go')}${b('close', 'Cancel')}</div>`;
  else if (o?.mode === 'time') h += timeForm(true);
  else if (o?.mode === 'skip') h += `<div class="fl" role="group" aria-label="Why skip it"><span>Why?</span>${NO.map(r => btn(cap(r), { a: 'no', v: id, more: `data-why="${r}"` })).join('')}${b('close', 'Cancel')}</div>`;
  else if (o?.mode === 'posted') h += f('url', 'Link of the post on X, if you have it', 'placeholder="https://x.com/"') + `<div class="fl">${b('done', 'Mark as posted', 'go')}${b('close', 'Cancel')}</div>`;
  else if (o?.mode === 'results') h += `<div class="fr">${RESULTS.map(k => f(k, cap(k), 'inputmode="numeric"')).join('')}</div><div class="fl">${b('results', 'Save results', 'go')}${b('close', 'Cancel')}</div>`;
  else {
    if (p.postedAt) {
      h += RESULTS.every(k => p[k] == null) ? (p.due ? '<p class="s">Two days have passed. How did it do?</p>' : '') : `<p class="n">${RESULTS.filter(k => p[k] != null).map(k => `${num(p[k])} ${k}`).join(', ')}</p>`;
    }
    const list = buttons(p, { owner, x: env.x, ticked, seen: pictured(p) }).map(([a, words, kind = '', off]) => {
      if (a === 'copy') return btn(words, { a, kind, more: `data-c="${esc(p.text)}"` });
      if (a === 'openx') return btn(words, { href: 'https://x.com/intent/post?text=' + encodeURIComponent(p.text), kind });
      return b(a, a === 'release' ? `Let ${name} post it` : words, askTime && kind === 'go' ? '' : kind, off);
    }).join('');
    if (list) h += `<div class="fl">${list}</div>`;
    if (draft && p.asked && P.askHtml) h += P.askHtml(ask);
  }
  return `<article class="paper po-card" data-card="${Number(id)}" tabindex="-1" aria-label="${esc(`${cap(p.voice)} post`)}">${h}</article>`;
}

const why = p => p.dropped || p.xError || (p.held && !p.at ? 'Enter the time you set on X.' : '') || (p.state === 'needs' && (p.check?.wrong || p.check?.sensitive)) || '';
// The rows of one part of a page. The open post's card stands under its row, or above the whole week when the row is in a day
function rows(list, where, env) {
  const P = env.parts, { esc } = P;
  return list.map(p => {
    const open = S.cur?.id === p.id && S.cur.at === where;
    const results = p.state === 'posted' ? [...['views', 'likes'].filter(k => p[k] != null).map(k => `${num(p[k])} ${k}`), costLine(P, p, env.rate)].filter(Boolean).join(', ') : '';
    return `<button type="button" class="row" data-a="open" data-v="${Number(p.id)}" data-at="${where}" aria-expanded="${open}"><span class="g"><span class="fl"><b class="n">${esc(p.when ? (where.startsWith('day') ? P.time(p.when) : at(P, p.when)) : 'No time')}</b><span>${esc(cap(p.voice))}</span>${chipOf(P, p.state)}</span><span class="po-clip">${esc(p.text)}</span>${why(p) ? `<span class="s">${esc(cap(why(p)))}</span>` : ''}${results ? `<span class="s n">${esc(results)}</span>` : ''}</span></button>${p.state === 'posted' && p.url ? `<p>${outside(P, p.url, 'Open on X')}</p>` : ''}${open && !where.startsWith('day') ? card(p, env) : ''}`;
  }).join('');
}

const goneHtml = P => (S.gone ? `<article class="paper po-card">${P.msg('late', '', S.gone.why)}${S.gone.typed ? `<p class="s">You had written:</p><p class="po-words">${P.esc(S.gone.typed)}</p>` : ''}<div class="fl">${S.gone.typed ? P.btn('Copy', { a: 'copy', more: `data-c="${P.esc(S.gone.typed)}"` }) : ''}${P.btn('Close', { a: 'gone' })}</div></article>` : '');
const approveAll = (P, list, owner) => { const n = owner ? ready(list).length : 0; return n < 2 ? '' : P.btn(`Approve all ${n}`, { a: 'all' }); };

// ---------- the calendar ----------
export function calendarHtml(j, env) {
  const P = env.parts, { esc, btn } = P, { owner } = env;
  if (j.from <= j.today && j.today <= plus(j.from, 6)) S.count = { posted: j.posts.filter(p => p.state === 'posted').length, coming: j.posts.filter(p => SHOW.coming.includes(p.state)).length }; // stays on this week while another is on screen
  const need = j.attention.length, on = v => (v ? 'On' : 'Off');
  const days = Array.from({ length: 7 }, (_, i) => plus(j.from, i)), posts = filterPosts(j.posts, S.acc, 'all'), loose = filterPosts(j.unplaced, S.acc, 'all');
  const tog = (a, v, words, pressed, title) => btn(words, { a, v, more: `aria-pressed="${pressed}"${title ? ` title="${esc(title)}"` : ''}` });
  const group = (label, inside) => `<div class="fl" role="group" aria-label="${label}">${inside}</div>`;
  const list = S.mode === 'list' ? filterPosts(posts, 'both', S.show) : [];
  // the open post is not among the rows on screen, such as after it was stopped: its card stands at the top
  const shown = [['needs', j.attention], ['list', list], ['loose', loose], ...(S.mode === 'week' ? days.map(d => ['day' + d, posts.filter(p => p.state !== 'dropped' && p.when && istDay(p.when) === d)]) : [])];
  if (S.cur && !shown.some(([w, l]) => w === S.cur.at && l.some(p => p.id === S.cur.id))) S.cur.at = shown.find(([, l]) => l.some(p => p.id === S.cur.id))?.[0] ?? 'top';
  const top = S.cur?.at === 'top' && [...j.posts, ...j.attention, ...j.unplaced].find(p => p.id === S.cur.id);
  const inDay = S.cur?.at.startsWith('day') && posts.find(p => p.id === S.cur.id);
  const week = S.mode === 'list' ? (list.length ? rows(list, 'list', env) : `<p class="s">${posts.length ? 'No posts like this in this week.' : 'Nothing planned'}</p>`)
    : `${inDay ? card(inDay, env) : ''}<div class="po-days"><div class="po-week">${days.map(d => {
      const mine = posts.filter(p => p.state !== 'dropped' && p.when && istDay(p.when) === d), today = d === j.today;
      const free = d < j.today ? '' : ['founder', 'brand'].filter(w => (S.acc === 'both' || S.acc === w) && j.free?.[d]?.[w]).map(w => `${S.acc === 'both' ? cap(w) + ': ' : ''}${j.free[d][w]} free`).join(', ');
      const head = `${today ? 'Today, ' : ''}${weekday(d)} ${dayOf(P, d)}`;
      return `<section aria-label="${esc(head)}"${today ? ' aria-current="date"' : ''}><h3>${esc(head)}</h3>${rows(mine, 'day' + d, env) || '<p class="s">Nothing planned</p>'}${free ? `<p class="s">${esc(free)}</p>` : ''}</section>`;
    }).join('')}</div></div>`;
  const l = j.last;
  return `${j.x.on && j.x.problem ? warn(P, `Some posts are not going to X. ${j.x.problem}`) : ''}${j.x.on ? '' : warn(P, 'Posting on X is off, so nothing goes out by itself. Turn it on in Settings.')}${j.auto.late ? warn(P, "Claude hasn't checked posts for over six hours. Open the Claude app.") : ''}
<div class="fl n"><span><b>${S.count?.posted ?? 0}</b> posted this week</span><span><b>${S.count?.coming ?? 0}</b> coming this week</span><span><b>${need}</b> ${need === 1 ? 'needs' : 'need'} you</span><span>${rs(P, j.money.used, j.money.rate)} of ${rs(P, j.money.budget, j.money.rate)} used</span></div>
<div class="fl"><span>Posting on X: <b>${on(j.x.on)}</b></span><span>Hands-off mode: <b>${on(j.auto.on)}</b></span></div>
${goneHtml(P)}${top ? card(top, env) : ''}
${need ? `<div class="fl"><h3>Needs you</h3>${approveAll(P, j.attention, owner)}</div>${rows(j.attention, 'needs', env)}` : ''}
<div class="fl">${group('Account', ['both', 'founder', 'brand'].map(v => tog('acc', v, cap(v), S.acc === v, v === 'both' ? Object.values(j.accounts).join(' and ') : j.accounts[v])).join(''))}${group('Week or list', tog('mode', 'week', 'Week', S.mode === 'week') + tog('mode', 'list', 'List', S.mode === 'list'))}${group('Change week', tog('week', '-1', 'Back', false) + tog('week', '0', 'This week', !S.week) + tog('week', '1', 'Forward', false))}${S.mode === 'list' ? `<select class="in po-which" data-f="show" aria-label="Which posts">${[['all', 'All'], ['posted', 'Posted'], ['coming', 'Coming'], ['needs', 'Needs you'], ['dropped', 'Dropped']].map(([v, t]) => `<option value="${v}"${S.show === v ? ' selected' : ''}>${t}</option>`).join('')}</select>` : ''}</div>
<p class="s" aria-live="polite">${esc(dayOf(P, days[0]))} to ${esc(dayOf(P, days[6]))}</p>${week}
${loose.length ? `<h3>No time yet</h3>${rows(loose, 'loose', env)}` : ''}
<form data-form="idea" novalidate><h3>Ideas</h3>${P.field({ id: 'po-idea', type: 'textarea', label: 'What happened today? A story, a number, a mistake, or something you saw. Add one thing at a time.', value: S.idea, more: 'data-f="idea" maxlength="1000"' })}<div class="fl"><button type="submit" class="btn">Add</button><span class="s">${Number(j.notesThisWeek)} true ${j.notesThisWeek === 1 ? 'thing' : 'things'} added in the last 7 days. The Sunday plan needs about ten.</span></div></form>
<ul>${j.notes.map(n => `<li class="set"><div class="g"><p class="po-words">${esc(n.text)}</p>${n.from === 'Listener' ? `<span class="s">From Listener${/^(https?:|#|\/(?![\/\\]))/i.test(n.link || '') ? `. <a class="lnk" href="${esc(n.link)}"${/^http/i.test(n.link) ? ' target="_blank" rel="noopener noreferrer"' : ''}>Open the problem</a>` : ''}</span>` : ''}</div>${n.canRemove ? btn('Remove', { a: 'unnote', v: n.id, more: `aria-label="Remove the idea: ${esc(n.text.slice(0, 60))}"` }) : ''}</li>`).join('')}</ul>
<h3>Last round</h3>${l ? `<p>${l.kind === 'week' ? 'Weekly plan' : 'Round'} at ${esc(at(P, l.startedAt))}. ${Number(l.saved)} ${l.saved === 1 ? 'draft' : 'drafts'} saved.${l.finishedAt ? '' : ' Not finished.'}</p>${l.reason ? `<p class="s">${esc(l.reason)}</p>` : ''}${l.failed.length ? warn(P, `Couldn't read: ${l.failed.join(', ')}. The rest worked.`) : ''}` : '<p class="s">No round yet.</p>'}
${owner ? `<div class="fl">${btn('Allow a round now', { a: 'extra', v: 'round' })}${btn('Allow a weekly plan now', { a: 'extra', v: 'week' })}</div><div role="status">${S.extra ? (S.extra.error ? P.esc(S.extra.error) : `Allowed once. Now open Claude and send: ${copyable(P, S.extra.say)}`) : ''}</div>` : ''}`;
}

export function resultsHtml(j, env) {
  const P = env.parts, { esc } = P, c = j.costs, m = j.money;
  const line = (name, x) => `<tr><td>${name}</td>${['today', 'month', 'all'].map(k => `<td class="n">${x[k] == null ? '' : rs(P, x[k], m.rate)}</td>`).join('')}</tr>`;
  const both = Object.fromEntries(['today', 'month'].map(k => [k, c.founder[k] + c.brand[k]]));
  return `${goneHtml(P)}<h3>What X cost</h3><div class="scroll"><table class="dt"><thead><tr><th>Account</th><th>Today</th><th>This month</th><th>So far</th></tr></thead><tbody>${line('Founder', c.founder)}${line('Brand', c.brand)}${c.earlier ? line('Before costs were kept by account', { all: c.earlier }) : ''}${line('<b>Both</b>', { ...both, all: m.used })}</tbody></table></div><p class="s">Counted by ${esc(env.name)} at X's list prices, at ₹${esc(m.rate)} to a dollar. X's console shows the real balance.</p>
<h3>What does best</h3>${j.summary.length ? `<div class="scroll"><table class="dt"><thead><tr><th>Account</th><th>Kind</th><th>Posts</th><th>Usual views</th></tr></thead><tbody>${j.summary.map(r => `<tr><td>${esc(cap(r.voice))}</td><td>${esc(KIND[r.kind] ?? r.kind)}</td><td class="n">${Number(r.count)}</td><td class="n">${num(r.views)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="s">Kinds of post are compared here once a kind has five results.</p>'}
<h3>Posted</h3>${j.posts.map(p => card(p, env)).join('') || '<p class="s">Nothing posted yet.</p>'}`;
}

export function workHtml(j, job, env) {
  const P = env.parts, list = jobPosts(j.attention, job.id);
  return `<h2 tabindex="-1">${P.esc(job.title)}</h2>${goneHtml(P)}${list.length ? `<div class="fl">${approveAll(P, list, env.owner)}</div>${list.map(p => card(p, env)).join('')}`
    : P.empty('done', /byhand/.test(job.id) ? 'No post waits to be put on X' : /problems/.test(job.id) ? 'No post is waiting to be put right' : 'No post needs you', 'You have dealt with them all.')}`;
}

// ---------- drawing and doing ----------
const BODY = {
  save: o => ['save', { text: o.text, firstReply: o.firstReply, seen: o.seen }], done: o => ['posted', { url: o.url }],
  results: o => ['results', Object.fromEntries(RESULTS.map(k => [k, o[k]]))],
};

let live = async () => {}; // loads and draws the page that is open now

// path() is read on every load, so the week can change
async function mount(el, ctx, key, path, html, all, job) {
  const P = ctx.parts;
  el.innerHTML = '<div class="po"></div>';
  const root = el.firstElementChild;
  let data = S.data[key], byId = new Map();
  const env = () => ({ parts: P, owner: ctx.owner, name: ctx.name, x: data.x, community: data.community, rate: data.money?.rate, now: Date.now() });
  const draw = () => {
    const at = root.contains(document.activeElement) ? document.activeElement : null, spot = at?.id && [at.selectionStart, at.selectionEnd], inside = at?.closest('[data-card]')?.dataset.card; // drawn again by itself while somebody types or moves by keyboard: the cursor stays
    const same = at?.id ? `[id="${at.id}"]` : ['a', 'v', 'at', 'ask'].filter(k => at?.dataset[k] !== undefined).map(k => `[data-${k}="${CSS.escape(at.dataset[k])}"]`).join('');
    byId = new Map(all(data).map(p => [p.id, p])); root.innerHTML = html(data, env());
    for (const el of root.querySelectorAll('[data-card]')) asking(el, Number(el.dataset.card));
    const back = same && root.querySelector(`${inside ? `[data-card="${inside}"] ` : ''}${same}`); if (back) { back.focus({ preventScroll: true }); if (spot) try { back.setSelectionRange(...spot); } catch { /* not a box with words */ } }
    tell(); pictures();
  };
  // ---------- the picture ----------
  let drawing = false;
  async function pictures() {
    if (drawing) return; drawing = true;
    try {
      for (;;) { // one after the other: the PC makes one at a time
        const el = [...root.querySelectorAll('[data-pic]')].find(x => { const p = byId.get(Number(x.dataset.pic)), had = S.pics[p?.id]; return p && had?.made !== p.drawn.made && had?.tried !== p.drawn.made; }); if (!el) return;
        const id = Number(el.dataset.pic), made = byId.get(id).drawn.made, r = await ctx.api(`/api/poster/posts/${id}/picture`); if (!root.isConnected) return;
        S.pics[id] = { ...r, tried: made }; if (r.waits) setTimeout(() => { if (S.pics[id]?.waits) { delete S.pics[id]; if (root.isConnected) pictures(); } }, 10_000);
        if (r.made && r.made !== made) { await load(); continue; } // an update of the app draws it differently
        const p = byId.get(id), card = root.querySelector(`[data-pic="${id}"]`); if (!p || !card) continue; card.outerHTML = pictureHtml(P, p);
        const box = root.querySelector(`[data-card="${id}"]`), go = box?.querySelector('[data-a="approve"]'), keep = box?.querySelector('[data-a="savepic"]'); if (keep) keep.disabled = !pictured(p); if (go) approvable(p, go);
      }
    } finally { drawing = false; }
  }
  function approvable(p, b) { const ticks = ticksOf(p), done = p.confirm.every((_, i) => proven(p, i) || ticks.has(i)), seen = pictured(p); b.disabled = !done || !seen; b.textContent = !done ? 'Approve once checked' : seen ? 'Approve' : 'Approve once the picture is there'; }
  // ---------- the agent ----------
  // The posts of the agent that stand open here now. So it is known how long somebody had one in front of them
  function tell() {
    const ids = [...root.querySelectorAll('[data-card]')].map(x => byId.get(Number(x.dataset.card))).filter(p => p?.status === 'draft' && p.agent && !S.seen.has(`${p.id} ${p.version}`)); if (!ids.length) return;
    for (const p of ids) S.seen.add(`${p.id} ${p.version}`); ctx.api('/api/poster/opened', { ids: ids.map(p => p.id) });
  }
  const COMMENTS = '/api/base/agents/comments';
  // The box "Ask for changes" of one post. What is typed in it is kept, whatever is drawn again around it. One is open at a time
  function asking(el, id) {
    const p = byId.get(id); if (!p?.asked || !el.querySelector('.askc')) return; const c = p.asked.comments[0]?.id, then = async r => { if (r.error) P.toast(r.error); await live(); return r; };
    P.askOn(el, { key: `poster p${id}`, async send(text) { const r = await ctx.act(COMMENTS, { tool: 'poster', ref: `p${id}`, text }); if (r.error) return r; delete S.asks[id]; S.asking = null; await live(); return r; },
      back: async () => then(await ctx.act(`${COMMENTS}/${c}/back`)), stop: async () => then(await ctx.act(`${COMMENTS}/${c}/back`)), earlier: async () => then(await ctx.act(`${COMMENTS}/${c}/earlier`)) });
    if (S.asking === id) { const at = document.activeElement; el.querySelector('[data-ask="open"]')?.click(); const box = el.querySelector('#askc-t'); if (box) box.value = S.asks[id] ?? ''; if (at?.isConnected && at !== document.body) at.focus({ preventScroll: true }); }
  }
  function askKey(t) {
    const id = Number(t.closest('[data-card]')?.dataset.card), what = t.dataset.ask; if (what === 'close') { delete S.asks[id]; S.asking = null; } if (what !== 'open') return;
    if (S.asking !== null && S.asking !== id) { const other = root.querySelector(`[data-card="${S.asking}"] .askc`); other?.querySelector('form')?.remove(); const open = other?.querySelector('[data-ask="open"]'); if (open) open.hidden = false; }
    S.asking = id; const box = root.querySelector(`[data-card="${id}"] #askc-t`); if (box) box.value = S.asks[id] ?? '';
  }
  // While a comment waits or is worked on, the page looks by itself what became of it
  const watch = () => setTimeout(async () => {
    if (!root.isConnected) return;
    for (const el of [...root.querySelectorAll('[data-card]')]) {
      const p = byId.get(Number(el.dataset.card)), was = askOf(p?.asked); if (!['waiting', 'writing'].includes(was.state)) continue;
      const r = await ctx.api(`${COMMENTS}?tool=poster&ref=p${p.id}`); if (!root.isConnected) return; if (r.error) continue; const now = askOf(r);
      if (now.state !== was.state || now.why !== was.why) { await load(); if (now.state === 'again') P.toast('The post was written again'); break; }
    }
    watch();
  }, 3000);
  const focus = sel => root.querySelector(sel)?.focus({ preventScroll: true });
  const load = async () => {
    const stop = data ? () => {} : P.waiting(root), r = await ctx.api(path());
    stop();
    if (!root.isConnected) return;
    if (r.error) { if (!data) { root.innerHTML = P.wrong(r.error); return; } P.toast(r.error); }
    else data = S.data[key] = r;
    // gone meanwhile, such as skipped, posted or expired by someone else: what was typed is kept
    const has = new Set(all(data).map(p => p.id));
    if (key === 'calendar' && S.cur && !has.has(S.cur.id)) {
      const o = S.open[S.cur.id];
      if (o?.mode === 'edit') { S.gone = { why: S.err[S.cur.id] || 'This post is no longer here.', typed: o.text }; delete S.open[S.cur.id]; }
      S.cur = null;
    }
    draw();
    // the last one of a gathered job is done: Today's list catches up
    if (job) {
      if (jobPosts(data.attention, job.id).length) S.emptied = '';
      else if (S.emptied !== job.id && !S.gone) { S.emptied = job.id; ctx.refresh(); }
    }
  };
  live = load;

  async function onCard(a, id, t) {
    const p = byId.get(id);
    if (!p) return;
    const o = S.open[id], when = root.querySelector(`[id="po-${id}-when"]`)?.value;
    const open = v => { S.open[id] = v; draw(); (root.querySelector(`[data-card="${id}"] [data-f]`) ?? root.querySelector(`[data-card="${id}"]`))?.focus({ preventScroll: true }); };
    delete S.err[id]; delete S.said[id];
    if (a === 'edit') return open({ mode: 'edit', text: p.text, firstReply: p.firstReply || '', seen: p.version });
    if (a === 'mine') return open({ ...o, seen: p.version });
    if (a === 'skip') return open({ mode: 'skip' });
    if (a === 'posted') return open({ mode: 'posted', url: '' });
    if (a === 'retime') return open({ mode: 'time', when: p.at ? local(p.at) : '' });
    if (a === 'numbers') return open({ mode: 'results', ...Object.fromEntries(RESULTS.map(k => [k, p[k] ?? ''])) });
    if (a === 'close') { delete S.open[id]; draw(); return focus(`[data-card="${id}"]`); }
    if (a === 'time' && !when) { S.err[id] = 'Choose a date and time.'; return draw(); }
    const [path, body] = BODY[a]?.(o) ?? { no: ['skip', { reason: t.dataset.why }], approve: ['approve', { confirmed: [...ticksOf(p)], seen: p.version, picture: S.pics[id]?.made }], nopic: ['no-picture', { seen: p.version }], back: ['back', {}], hold: ['hold', { on: true }], release: ['hold', { on: false }], time: ['time', { at: Date.parse(when + '+05:30') }] }[a] ?? [];
    if (!path) return;
    if (o) o.saving = true;
    const r = await ctx.act(`/api/poster/posts/${id}/${path}`, body);
    if (o) o.saving = false;
    if (r.error) S.err[id] = r.error;
    else {
      delete S.open[id];
      if (a === 'hold') S.open[id] = { mode: 'time', when: p.at ? local(p.at) : '' }; // ask when X will send it
      if (r.warning) S.said[id] = r.warning;
    }
    await live();
    // a gathered job drops a post that someone else dealt with: its words are still kept
    if (r.error && S.open[id]?.mode === 'edit' && !byId.has(id)) { S.gone = { why: r.error, typed: S.open[id].text }; delete S.open[id]; draw(); }
    const now = document.activeElement;
    // the post itself, or when it left the list the next one, or the heading
    if (now === document.body || now?.tagName === 'H1' || !now?.isConnected) (document.querySelector(a === 'hold' && !r.error ? `#po-${id}-when` : `#app [data-card="${id}"]`) ?? document.querySelector('#app .work [data-card]') ?? document.querySelector('#app .work h2'))?.focus({ preventScroll: true });
  }

  function close() {
    const { id, at: where } = S.cur;
    for (const k of S.seen) if (k.startsWith(`${id} `)) S.seen.delete(k);
    S.cur = null; draw();
    const row = root.querySelector(`[data-a="open"][data-v="${id}"][data-at="${where}"]`);
    row?.focus({ preventScroll: true }); row?.scrollIntoView({ block: 'nearest' });
  }

  async function click(t) {
    const { a, v } = t.dataset;
    if (a === 'again') return load();
    if (a === 'copy') { try { await navigator.clipboard.writeText(t.dataset.c); P.toast('Copied'); } catch { P.toast('Not copied. Select the words and copy them.'); } return; }
    if (a === 'open') {
      const id = Number(v), same = S.cur?.id === id && S.cur.at === t.dataset.at;
      S.cur = same ? null : { id, at: t.dataset.at }; S.gone = null; draw();
      focus(same ? `[data-a="open"][data-v="${id}"][data-at="${t.dataset.at}"]` : `[data-card="${id}"]`);
      return root.querySelector(`[data-card="${id}"]`)?.scrollIntoView({ block: 'nearest' });
    }
    if (a === 'pic') { delete S.pics[Number(v)]; draw(); return; }
    if (a === 'savepic') { const x = S.pics[Number(v)], link = document.createElement('a'); link.href = x.src; link.download = x.name; link.click(); return P.toast('Picture saved'); }
    if (a === 'big') {
      const x = S.pics[Number(v)], d = document.createElement('dialog'); d.setAttribute('aria-label', 'The picture, large'); d.style.cssText = 'max-width:min(96vw,900px);max-height:96vh;padding:14px';
      d.innerHTML = `<img src="${P.esc(x.src)}" alt="${P.esc(byId.get(Number(v))?.drawn?.description)}" style="display:block;max-width:100%;max-height:calc(96vh - 100px);margin:0 auto"><div class="fl" style="margin-top:12px">${P.btn('Close', { a: 'x' })}</div>`;
      d.onclick = e => { if (e.target === d || e.target.closest('[data-a]')) d.close(); }; d.onclose = () => { d.remove(); root.querySelector(`[data-a="big"][data-v="${v}"]`)?.focus(); }; document.body.append(d); d.showModal(); return;
    }
    if (a === 'gone') { S.gone = null; return draw(); }
    if (a === 'acc' || a === 'mode') { S[a] = v; keep(a === 'acc' ? 'poAcc' : 'poMode', v); draw(); return focus(`[data-a="${a}"][data-v="${v}"]`); }
    if (a === 'week') { S.week = Number(v) ? S.week + Number(v) : 0; S.cur = null; await load(); return focus(`[data-a="week"][data-v="${v}"]`); }
    if (a === 'all') {
      t.disabled = true;
      const list = job ? jobPosts(data.attention, job.id) : data.attention;
      await ctx.act('/api/poster/approve-many', { posts: ready(list).map(p => ({ id: p.id, seen: p.version })) });
      return live();
    }
    if (a === 'extra') {
      const r = await ctx.api('/api/poster/extra', { kind: v });
      S.extra = r.error ? r : { say: v === 'week' ? `Run the Poster weekly plan in ${ctx.name}` : `Run a Poster round in ${ctx.name}` };
      draw(); return focus(`[data-a="extra"][data-v="${v}"]`);
    }
    if (a === 'unnote') { const r = await ctx.act(`/api/poster/ideas/${Number(v)}/remove`, {}); return r.error ? null : live(); }
    return onCard(a, Number(v), t);
  }

  root.addEventListener('click', async e => {
    const said = e.target.closest('[data-ask]'); if (said) return askKey(said);
    const t = e.target.closest('[data-a]');
    if (!t || t.disabled) return;
    t.disabled = true; // a second click does nothing
    try { await click(t); } finally { t.disabled = false; }
  });
  const typed = e => {
    const t = e.target, f = t.dataset.f, box = t.closest('[data-card]');
    if (f === 'idea') { S.idea = t.value; return; }
    if (!box) return;
    const id = Number(box.dataset.card);
    if (t.id === 'askc-t') { S.asks[id] = t.value; return; }
    if (t.dataset.tick !== undefined) {
      const p = byId.get(id), ticks = ticksOf(p);
      ticks[t.checked ? 'add' : 'delete'](Number(t.dataset.tick));
      const b = box.querySelector('[data-a="approve"]'); if (b) approvable(p, b);
      return;
    }
    if (!f) return;
    if (f === 'when') S.open[id] ??= { mode: 'time' };
    if (S.open[id]) S.open[id][f] = t.value;
    if (f === 'text') box.querySelector('[data-count]').textContent = `${xLength(t.value)} of 280`;
  };
  root.addEventListener('input', typed);
  root.addEventListener('change', e => { if (e.target.dataset.f === 'show') { S.show = e.target.value; draw(); focus('[data-f="show"]'); } });
  root.addEventListener('submit', async e => {
    e.preventDefault();
    const sent = S.idea, button = e.target.querySelector('[type="submit"]');
    if (button.disabled) return;
    button.disabled = true;
    const r = await ctx.act('/api/poster/ideas', { text: sent });
    button.disabled = false;
    if (r.error) return P.fieldError(root, 'po-idea', r.error);
    if (S.idea === sent) S.idea = '';
    await live();
    document.querySelector('#po-idea')?.focus({ preventScroll: true });
  });
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && S.cur && e.target.closest('[data-card], [data-a="open"]')) { e.preventDefault(); close(); } });

  if (data) draw();
  await load(); watch();
  if (S.cur && !job && S.cur.focus) { delete S.cur.focus; focus(`[data-card="${S.cur.id}"]`); }
}

const calendar = (el, ctx) => mount(el, ctx, 'calendar', () => `/api/poster/calendar?from=${monday(Date.now(), S.week)}&days=7`, calendarHtml, j => [...j.posts, ...j.attention, ...j.unplaced]);
const results = (el, ctx) => mount(el, ctx, 'results', () => '/api/poster/posted', resultsHtml, j => j.posts);

// ---------- Write post ----------
export function writeHtml(P, w) {
  return `<p class="s">It goes out only after the owner approves it.</p><form novalidate>${P.field({ id: 'pw-voice', label: 'Account', value: w.voice || 'founder', options: [['founder', 'Founder'], ['brand', 'Brand']], more: 'data-f="voice"' })}${P.field({ id: 'pw-kind', label: 'Kind', value: w.kind || 'story', options: MINE.map(k => [k, KIND[k]]), more: 'data-f="kind"' })}${P.field({ id: 'pw-text', label: 'The post', type: 'textarea', value: w.text, more: 'data-f="text"' })}${count(w.text)}${P.field({ id: 'pw-firstReply', label: 'First reply, for a link', value: w.firstReply, more: 'data-f="firstReply"' })}<button type="submit" class="btn go">Save draft</button></form>`;
}
function write(el, ctx) {
  const P = ctx.parts, w = S.write;
  el.innerHTML = `<div class="po">${writeHtml(P, w)}</div>`;
  const root = el.firstElementChild, typed = e => {
    const f = e.target.dataset.f;
    if (f) w[f] = e.target.value;
    if (f === 'text') root.querySelector('[data-count]').textContent = `${xLength(w.text)} of 280`;
  };
  root.addEventListener('input', typed);
  root.addEventListener('change', typed);
  root.addEventListener('submit', async e => {
    e.preventDefault();
    const button = root.querySelector('[type="submit"]');
    if (button.disabled) return;
    button.disabled = true;
    const r = await ctx.act('/api/poster/posts', { voice: w.voice || 'founder', kind: w.kind || 'story', text: w.text || '', firstReply: w.firstReply || '' });
    button.disabled = false;
    if (r.error) {
      const now = document.querySelector('#app .po');
      if (now) P.fieldError(now, /first reply/i.test(r.error) ? 'pw-firstReply' : 'pw-text', r.error);
      return;
    }
    delete w.text; delete w.firstReply;
    S.cur = { id: r.id, at: 'needs', focus: true }; S.week = 0; S.acc = 'both'; S.gone = null;
    ctx.go('poster/calendar');
  });
}

// ---------- settings ----------
const times = list => list.map(t => `${t.time} ${t.lane}`).join('\n');
const untimes = s => String(s).split('\n').map(l => l.trim()).filter(Boolean).map(l => { const [time, lane] = l.toLowerCase().split(/\s+/); return { time, lane }; });
const BOXES = { 'ps-fa': s => s.accounts.founder, 'ps-ba': s => s.accounts.brand, 'ps-fl': s => s.limits.founder, 'ps-bl': s => s.limits.brand, 'ps-ft': s => times(s.times.founder), 'ps-bt': s => times(s.times.brand),
  'ps-rules': s => s.brandRules, 'ps-facts': s => s.facts, 'ps-search': s => s.searches.join('\n'), 'ps-dates': s => s.dates };

export function settingsBody(v) {
  return { accounts: { founder: v['ps-fa'], brand: v['ps-ba'] }, limits: { founder: v['ps-fl'], brand: v['ps-bl'] }, times: { founder: untimes(v['ps-ft']), brand: untimes(v['ps-bt']) },
    brandRules: v['ps-rules'], facts: v['ps-facts'], searches: v['ps-search'].split('\n').map(x => x.trim()).filter(Boolean), dates: v['ps-dates'] };
}
// which box a refusal is about, '' when it is about none in particular
export function badBox(error, v) {
  if (/account name/.test(error)) return /^@\w{1,15}$/.test(v['ps-fa'].trim()) ? 'ps-ba' : 'ps-fa';
  if (/21 search/.test(error)) return 'ps-search';
  if (/can't be empty/.test(error)) return v['ps-rules'].trim() ? 'ps-facts' : 'ps-rules';
  if (/daily limit/.test(error)) return Number.isInteger(+v['ps-fl']) && +v['ps-fl'] >= 1 && +v['ps-fl'] <= 20 ? 'ps-bl' : 'ps-fl';
  return '';
}

export function xHtml(P, x, name, error) {
  const { esc, btn } = P, bad = error || (x.on && x.problem);
  const accounts = x.keys ? ['founder', 'brand'].map(v => {
    const a = x.accounts[v], words = a.connected ? 'Disconnect' : 'Connect';
    return `<div class="set"><div class="g"><b>${esc(a.name)}</b>${P.chip(a.connected ? 'Connected' : a.lost ? 'Connect it again' : 'Not connected', a.connected ? 'ok' : a.lost ? 'late' : '', a.connected ? 'Done' : a.lost ? 'Warning' : 'Info')}</div>${btn(words, { a: a.connected ? 'disconnect' : 'connect', v, more: `aria-label="${words} ${esc(a.name)}"` })}</div>`;
  }).join('') + `<p class="s">Callback address for your X app: ${copyable(P, x.callback)}</p>`
    : `<p class="s">First make an app in the X Developer Console with this callback address: ${copyable(P, x.callback)} Then put its Client ID and Client Secret in the .env file as X_CLIENT_ID and X_CLIENT_SECRET, and open this page again.</p>`;
  return `<p>Posts what was approved, at its time, and brings back the results two days later. X takes a small charge for each post from the credit in your X Developer Console. Posts with a link are left for you to post by hand.</p>${accounts}<div class="fl">${btn(x.on ? 'Turn off' : 'Turn on', { a: 'x', more: `aria-label="Posting on X: turn ${x.on ? 'off' : 'on'}"${!x.on && !Object.values(x.accounts).some(a => a.connected) ? ' disabled' : ''}` })}<span role="status"${bad ? ' class="lt"' : ''}>${esc(bad || (x.on ? 'On.' : 'Off.'))}</span></div>`;
}

const FOUND = { bio: 'In the bio', link: 'In the link', both: 'In the bio and the link' };
// What the last look found. Everything about a person was written by a stranger
export function peopleHtml(P, f, rate, now) {
  if (!f?.at) return '';
  const { esc } = P, one = f.list.length === 1, left = [f.quiet && `${num(f.quiet)} left out: quiet for two weeks, or closed.`, f.elsewhere && `${num(f.elsewhere)} left out: the words are not in their bio or link.`].filter(Boolean).join(' ');
  const rows = f.list.map(p => `<div class="set"><div class="g"><b><a href="https://x.com/${encodeURIComponent(p.username)}" target="_blank" rel="noopener noreferrer">@${esc(p.username)}</a> ${esc(p.name)}</b><span class="s">${esc(p.bio || 'No bio')}</span><span class="s n">${[`${num(p.followers)} followers`, `last posted ${P.day(p.lastAt, now)}`, `about ${num(p.weekly)} posts a week since joining`, p.location && esc(p.location), FOUND[p.where]].filter(Boolean).join(' · ')}</span></div></div>`).join('');
  return `<p role="status">${f.list.length ? `${num(f.list.length)} ${one ? 'person' : 'people'} with “${esc(f.word)}” ${one ? 'has' : 'have'} posted in the last two weeks.` : `Nobody with “${esc(f.word)}” has posted in the last two weeks.`} It cost ${rs(P, f.usd, rate)}.${left ? ` ${left}` : ''}</p>${rows}${f.more ? P.btn(`Find more (up to ${rs(P, f.most, rate)})`, { a: 'more-people' }) : f.list.length ? '<p class="s">That is everyone this search gives.</p>' : ''}`;
}

let back = () => {}; // coming back from X's page loads X's part again
if (typeof window !== 'undefined') addEventListener('focus', () => back());

async function settings(el, ctx) {
  const P = ctx.parts, { esc, btn, field } = P;
  el.innerHTML = '<div class="po"></div>';
  const root = el.firstElementChild;
  let s, xError = '', comError = '';
  const stop = P.waiting(root), r = await ctx.api('/api/poster/settings');
  stop();
  if (!root.isConnected) return;
  if (r.error) { root.innerHTML = P.wrong(r.error); root.addEventListener('click', e => { if (e.target.closest('[data-a="again"]')) settings(el, ctx); }); return; }
  s = r;
  const val = (id, server) => S.typed[id] ?? server;
  const part = id => root.querySelector(`[data-part="${id}"]`);
  const paint = {
    x: () => { const html = xHtml(P, s.x, ctx.name, xError), box = part('x'); if (box.dataset.was !== html) { box.dataset.was = html; box.innerHTML = html; } }, // only when it changed, or a click that also brings the window forward is lost
    auto: () => {
      const on = !!s.auto?.on, m = s.money;
      part('auto').innerHTML = `<p>Claude checks each post against its source, and ${esc(ctx.name)} posts the ones that pass. Posts about your prices, money, privacy, mistakes or numbers wait for you. So do posts that show someone in a bad light, give tax, legal or health advice, or were edited by a person.</p><div class="fl">${btn(on ? 'Turn off' : 'Turn on', { a: 'auto', more: `aria-label="Hands-off mode: turn ${on ? 'off' : 'on'}"` })}<span role="status">${on ? 'On.' : 'Off. You approve every post.'}</span></div><p class="err" data-wrong="auto" role="alert" hidden></p><p class="s">X asks accounts like this to turn on its Automated label, in the account's settings on X.</p>
<form data-form="money" novalidate><div class="fr">${field({ id: 'ps-budget', type: 'number', label: 'Budget for X, in dollars', value: val('ps-budget', m.budget), more: 'min="1" max="1000" step="any"' })}${field({ id: 'ps-until', type: 'date', label: 'Make it last until', value: val('ps-until', m.until) })}${field({ id: 'ps-rate', type: 'number', label: 'One dollar in rupees', value: val('ps-rate', m.rate), more: 'min="10" max="1000" step="any"' })}</div><p class="err" data-wrong="money" role="alert" hidden></p><button type="submit" class="btn">Save budget</button></form><p class="s n">${rs(P, m.used, m.rate)} ($${Number(m.used).toFixed(2)}) used so far.</p>`;
    },
    com: () => {
      const c = s.community, bad = comError || (c.problem && c.problem + ' Trying again every 10 minutes.');
      part('com').innerHTML = `<p>Puts the founder's posts in the community, one at each of the founder's times. Posts with facts to check wait until you approve them. The rest go without approval.</p><div class="fl">${btn(c.on ? 'Turn off' : 'Turn on', { a: 'community', more: `aria-label="Community: turn ${c.on ? 'off' : 'on'}"` })}<span role="status"${bad ? ' class="lt"' : ''}>${esc(bad || (c.on ? 'On.' : 'Off.'))}</span></div>`;
    },
  };
  let looks = 0;
  paint.people = () => { // only after a look or when something changed: coming back to the window must not take away what is being typed, or an error
    const f = s.people, off = !Object.values(s.x.accounts).some(a => a.connected), box = part('people'), is = JSON.stringify([f, off, s.money.rate, looks]); if (box.dataset.was === is) return;
    box.dataset.was = is;
    box.innerHTML = `<p>Looks for people by a word in their bio, or by the address of a website on their profile. X can't search the link on a profile, so those are found only if they shared the same address in a post in the last 7 days.</p><form data-form="people" novalidate>${field({ id: 'ps-people', label: 'Word or website address', value: val('ps-people', f.word), more: 'maxlength="50" spellcheck="false" autocomplete="off" placeholder="example.com"' })}<button type="submit" class="btn"${off ? ' disabled' : ''}>Find people (up to ${rs(P, f.most, s.money.rate)})</button></form>${off ? '<p class="s">Connect an account first.</p>' : ''}${peopleHtml(P, f, s.money.rate, Date.now())}`;
  };
  const look = async (word, more) => {
    const r = await ctx.api('/api/poster/x/people', { word, more }); if (!r.error) delete S.typed['ps-people'];
    looks++; await reload('people', 'auto'); if (!root.isConnected) return;
    if (r.error && !more) return P.fieldError(root, 'ps-people', r.error);
    if (r.error) P.toast(r.error);
    focus(root.querySelector('[data-a="more-people"]') && more ? '[data-a="more-people"]' : '[data-form="people"] [type="submit"]');
  };
  paint.agent = () => {
    const a = s.agent, box = part('trial'); box.innerHTML = `<div class="fl">${btn(a.passed ? 'Begin the trial again' : 'End the trial', { a: 'trial' })}<span role="status">${a.passed ? 'The trial is over. Its posts follow the same rules as all others.' : 'On trial. Every post of the agent waits for you, also in hands-off mode.'}</span></div>`;
  };
  paint.photos = () => {
    part('photos').innerHTML = s.photos.map(p => `<div class="set"><div class="g"><b>${esc(p.line)}</b><span class="s">${p.usedAt ? `Used on ${esc(P.day(p.usedAt))}` : 'Not used yet'}</span></div>${btn('Look', { a: 'look', v: p.id, more: `aria-label="Look at the photo: ${esc(p.line)}"` })}${btn('Remove', { a: 'unphoto', v: p.id, more: `aria-label="Remove the photo: ${esc(p.line)}"` })}</div>`).join('') || '<p class="s">No photos yet.</p>';
  };
  // Drawn once in this browser: small enough, upright, and without what the camera wrote into the file, such as the place
  async function shrink(file) { const pic = await createImageBitmap(file), k = Math.min(1, 2160 / Math.max(pic.width, pic.height)), c = document.createElement('canvas'); c.width = Math.round(pic.width * k); c.height = Math.round(pic.height * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(pic, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .88); }
  async function addPhoto(form) {
    const file = form.querySelector('#ps-photo').files[0], line = S.typed['ps-photo-line'] ?? ''; P.fieldError(form, 'ps-photo', file ? '' : 'Choose a photo first.'); if (!file) return;
    let src; try { src = await shrink(file); } catch { return P.fieldError(form, 'ps-photo', "This file can't be read as a photo. Choose a JPG or PNG."); }
    const r = await ctx.api('/api/poster/photos', { src, line }); P.fieldError(form, 'ps-photo-line', r.box === 'line' ? r.error : ''); if (r.error) return r.box === 'line' ? null : P.fieldError(form, 'ps-photo', r.error);
    delete S.typed['ps-photo-line']; form.reset(); form.querySelector('#ps-photo-line').value = ''; P.toast(r.said); await reload('photos');
  }
  const box = (id, label, extra = {}) => field({ id, label, value: val(id, BOXES[id](s)), ...extra });
  const area = (id, label, more = '', help) => box(id, label, { type: 'textarea', more, help });
  root.innerHTML = `<h3>Posting on X</h3><div data-part="x" class="po"></div><h3>Find people on X</h3><div data-part="people" class="po"></div><h3>Hands-off mode</h3><div data-part="auto" class="po"></div><h3>Community</h3><div data-part="com" class="po"></div>
<h3>Poster's agent</h3><p>Plans, writes and checks posts by itself. You turn it on under <a class="lnk" href="/settings/agents">Agents</a>.</p>${P.msg('warn', 'Pause the three scheduled tasks when you turn it on', 'In the Claude app these are poster-round, poster-week and poster-check. Otherwise posts are written twice.')}<div data-part="trial" class="po"></div>
<form data-form="agent" novalidate>${field({ id: 'ps-how', label: 'How I write', type: 'textarea', value: val('ps-how', s.agent.how), help: "For the founder's voice, in your own words: who you write to, how it sounds, what you never say. Without this the agent writes only for the brand. This agent opens web pages, so nothing secret belongs here.", more: 'maxlength="12000" rows="14"' })}${field({ id: 'ps-sparks', label: 'Sparks', type: 'textarea', value: val('ps-sparks', s.agent.sparks), help: 'Formats that everybody knows, one on a line, or with · between them. The agent hears some of them in every round, mixes them into something new, and may never use one as it stands.', more: 'maxlength="8000" rows="6"' })}<p class="err" data-wrong="agent" role="alert" hidden></p><button type="submit" class="btn">Save words</button></form>
<h3>Your photos</h3><p class="s">The agent may choose one of these for a post. It doesn't see the photo, only your line about it. Nobody but you should be recognisable. Each photo is used once.</p><div data-part="photos" class="po"></div><form data-form="photo" novalidate>${field({ id: 'ps-photo', label: 'Photo', type: 'file', more: 'accept="image/jpeg,image/png" style="padding-top:7px"' })}${field({ id: 'ps-photo-line', label: 'What it shows, in one line', value: val('ps-photo-line', ''), more: 'maxlength="200"' })}<button type="submit" class="btn">Add photo</button></form>
<h3>Accounts, times and words</h3><form data-form="words" novalidate><div class="fr">${box('ps-fa', "Founder's account", { more: 'spellcheck="false" autocomplete="off"' })}${box('ps-ba', "Brand's account", { more: 'spellcheck="false" autocomplete="off"' })}</div><div class="fr">${box('ps-fl', "Founder's posts a day, at most", { type: 'number', more: 'min="1" max="20"' })}${box('ps-bl', "Brand's posts a day, at most", { type: 'number', more: 'min="1" max="20"' })}</div><div class="fr">${area('ps-ft', "Founder's times, one on each line")}${area('ps-bt', "Brand's times, one on each line")}</div><p class="s">After each time write what goes there: planned, search, pr (a merged change) or any (the best one left).</p>${area('ps-rules', 'Brand rules', 'maxlength="8000"')}${area('ps-facts', 'Product facts, such as prices. Both accounts must follow these', 'maxlength="8000"')}${area('ps-search', 'Search questions, 21 lines. Each round uses the next three', 'rows="21"')}${area('ps-dates', 'Dates coming up, one on each line', 'maxlength="8000" placeholder="1 January: New Year"')}<p class="err" data-wrong="words" role="alert" hidden></p><button type="submit" class="btn go">Save</button></form>`;
  paint.x(); paint.people(); paint.auto(); paint.com(); paint.agent(); paint.photos();

  const reload = async (...which) => {
    const r = await ctx.api('/api/poster/settings');
    if (!root.isConnected) return;
    if (r.error) return P.toast(r.error);
    s = r; which.forEach(w => paint[w]());
  };
  back = () => { if (root.isConnected) { xError = ''; reload('x', 'people'); } };
  const wrong = (where, text) => { const p = root.querySelector(`[data-wrong="${where}"]`); if (p) { p.textContent = text || ''; p.hidden = !text; } };
  const focus = sel => root.querySelector(sel)?.focus({ preventScroll: true });
  async function click(a, v, t) {
    if (a === 'copy') { try { await navigator.clipboard.writeText(t.dataset.c); P.toast('Copied'); } catch { P.toast('Not copied. Select the words and copy them.'); } return; }
    if (a === 'connect') {
      const tab = window.open('', '_blank'); // opened now, or the browser blocks it
      const r = await ctx.api('/api/poster/x/connect', { voice: v });
      if (r.url && tab) { tab.opener = null; tab.location = r.url; return; }
      tab?.close(); xError = r.error || (r.url ? 'Your browser blocked the X page. Allow pop-ups here, then click Connect again.' : '');
      return reload('x');
    }
    if (a === 'disconnect') { const r = await ctx.api('/api/poster/x/disconnect', { voice: v }); xError = r.error || ''; await reload('x', 'people'); focus(`[data-v="${v}"]`); return; }
    if (a === 'trial') {
      const passed = !s.agent.passed, turn = async () => { const r = await ctx.api('/api/poster/agent/trial', { passed }); if (r.error) return r.error; P.toast(r.said); await reload('agent'); }; if (!passed) { await turn(); return focus('[data-a="trial"]'); }
      return P.ask({ title: "End the trial of Poster's agent?", yes: 'End the trial', onYes: turn, body: `<p>First read ten of its founder posts beside ten of yours. End it only if they are as good.</p><p>After that its next posts follow the same rules as all others. With hands-off mode on, one that passes its check goes out without you. What waits now still waits for you.</p>` });
    }
    if (a === 'look') { const r = await ctx.api(`/api/poster/photos/${Number(v)}`); if (r.error) return P.toast(r.error); return P.ask({ title: s.photos.find(p => p.id === Number(v))?.line ?? 'Photo', yes: 'Close', no: 'Go back', body: `<img src="${esc(r.src)}" alt="" style="display:block;max-width:100%;max-height:60vh">` }); }
    if (a === 'unphoto') { const r = await ctx.api(`/api/poster/photos/${Number(v)}/remove`, {}); P.toast(r.error || r.said); if (!r.error) { await reload('photos'); focus('#ps-photo'); } return; }
    if (a === 'more-people') return look(s.people.word, true);
    if (a === 'x') { const r = await ctx.api('/api/poster/x', { on: !s.x.on }); xError = r.error || ''; await reload('x'); focus('[data-a="x"]'); return; }
    if (a === 'community') { const r = await ctx.api('/api/poster/community', { on: !s.community.on }); comError = r.error || ''; await reload('com'); focus('[data-a="community"]'); return; }
    if (a === 'auto') { const r = await ctx.api('/api/poster/auto', { on: !s.auto?.on }); if (r.error) return wrong('auto', r.error); await reload('auto'); focus('[data-a="auto"]'); }
  }
  root.addEventListener('click', async e => {
    const t = e.target.closest('[data-a]');
    if (!t || t.disabled) return;
    t.disabled = true;
    try { await click(t.dataset.a, t.dataset.v, t); } finally { t.disabled = false; }
  });
  root.addEventListener('input', e => { if (e.target.id && e.target.type !== 'file') S.typed[e.target.id] = e.target.value; });
  root.addEventListener('submit', async e => {
    e.preventDefault();
    const form = e.target, send = form.querySelector('[type="submit"]'), v = Object.fromEntries([...form.querySelectorAll('.in')].map(x => [x.id, x.value]));
    if (send.disabled) return;
    send.disabled = true;
    try {
      const kind = form.dataset.form;
      if (kind === 'photo') return await addPhoto(form);
      if (kind === 'agent') {
        wrong(kind, ''); ['ps-how', 'ps-sparks'].forEach(id => P.fieldError(form, id, '')); const r = await ctx.api('/api/poster/agent', { how: v['ps-how'], sparks: v['ps-sparks'] }); if (r.error) return r.box ? P.fieldError(form, `ps-${r.box}`, r.error) : wrong(kind, r.error);
        for (const id of ['ps-how', 'ps-sparks']) if (S.typed[id] === v[id]) delete S.typed[id]; P.toast(r.said); return reload('agent');
      }
      if (kind === 'people') return await look(v['ps-people'], false);
      wrong(kind, ''); Object.keys(v).forEach(id => P.fieldError(form, id, ''));
      const r = await ctx.api(kind === 'money' ? '/api/poster/auto' : '/api/poster/settings', kind === 'money' ? { budget: Number(v['ps-budget']), until: v['ps-until'], rate: Number(v['ps-rate']) } : settingsBody(v));
      if (r.error) {
        const id = kind === 'money' ? (/budget/.test(r.error) ? 'ps-budget' : /end date/.test(r.error) ? 'ps-until' : /rupees/.test(r.error) ? 'ps-rate' : '') : badBox(r.error, v);
        return id ? P.fieldError(form, id, r.error) : wrong(kind, r.error);
      }
      Object.keys(v).forEach(id => delete S.typed[id]);
      P.toast('Saved');
      if (kind === 'money') { await reload('auto', 'x'); focus('[data-form="money"] [type="submit"]'); } else await reload('x');
    } finally { send.disabled = false; }
  });
}

export default {
  band: ['post waits for you', 'posts wait for you'],
  start: { name: 'Write post', owner: true, run: ctx => ctx.go('poster/write') },
  views: [
    { id: 'calendar', name: 'Calendar', line: 'This week, and what needs you', show: calendar },
    { id: 'results', name: 'Results', line: 'What X cost and what did best', show: results },
    { id: 'write', name: 'Write post', hidden: true, owner: true, show: write },
  ],
  work: (el, job, ctx) => mount(el, ctx, 'work', () => `/api/poster/calendar?from=${monday(Date.now(), 0)}&days=7`, (j, env) => workHtml(j, job, env), j => j.attention, job),
  settings: { line: 'X, hands-off mode, the agent, photos, times and words', show: settings },
};
