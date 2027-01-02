// The Manager's pages: the control room, the goal and the plan, work in progress, and the notebook. For the owner only.
// What stands on them comes from the base and from /api/manager. What an agent may do is decided there, never here.
import { AGENTS, ASKS, before, dayKey, dayOf, dayStart, GOALS, goalWords, leftWords, many, planChanges, planLines, PROPOSALS, proposalTitle, shortState, STEPS, WRITERS } from './rules.mjs';

const API = '/api/manager/', MINUTE = 60_000, GROUPS = [['find', 'Find'], ['talk', 'Talk'], ['sell', 'Sell'], ['keep', 'Keep']], GOAL_NAMES = { clients: 'New clients', answers: 'Businesses that answered', calls: 'Calls made' };
const num = (n) => Number(n).toLocaleString('en-IN'), small = (t) => t.replace('Today', 'today').replace('Tomorrow', 'tomorrow').replace('Yesterday', 'yesterday');
export const S = { room: '', plan: '' }; // the second line of the band of these pages, from the last time it was known

// The look of these pages. ponytail: it stands here because a tool has no style file of its own. It belongs in base/ui/style.css, beside the other tools
const CSS = `<style>
.work.view:has(.mg){background:none;padding:0}.mg{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}.mg>*{min-width:0}.mg .card>h2{font-size:19px;letter-spacing:-.015em;margin:0 0 12px}.mg p+.fl,.mg ul+.fl,.mg .msg+*,.mg .scroll+p,.mg .mg-big+*{margin-top:12px}
.mg .list>h2{padding:12px 14px 4px;margin:0}.mg .quiet{padding:4px 14px 10px;color:var(--soft)}.mg-big{font-size:24px;font-weight:600;letter-spacing:-.025em;line-height:1.2;overflow-wrap:anywhere}
.mg-far{display:grid;gap:18px 16px;grid-template-columns:repeat(auto-fit,minmax(118px,1fr))}.mg-far li{display:grid;gap:3px;align-content:start;font-size:14px;color:var(--soft)}.mg-far b{font-size:24px;line-height:1.15;font-weight:600;letter-spacing:-.03em;color:var(--ink)}.mg-far b.no{font-size:15px;line-height:1.85;letter-spacing:0}
.mg-bar{display:block;height:6px;border-radius:3px;background:var(--line);overflow:hidden;margin:3px 0}.mg-bar i{display:block;height:100%;border-radius:3px;background:var(--c)}
.mg-team{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px 10px;border-top:2px solid var(--line);padding-top:10px}.mg-team>div{display:grid;gap:8px;align-content:start}.mg-team h3{font-size:15px;font-weight:400;color:var(--soft);padding-left:4px;margin:0}
.mg-boss{display:grid;justify-items:center}.mg-boss>.mg-ag{width:min(340px,100%)}.mg-boss>i{width:2px;height:16px;background:var(--line)}
.mg .mg-ag{display:grid;grid-template-columns:32px minmax(0,1fr);gap:4px 11px;align-items:center;border-radius:12px;padding:11px 12px;color:var(--ink);background:color-mix(in srgb,var(--c) 10%,var(--sheet));text-decoration:none}.mg .mg-ag[aria-current=true]{background:color-mix(in srgb,var(--c) 26%,var(--sheet))}.mg-ag b{font-weight:600}.mg-ag .last{grid-column:1/-1;font-size:14px;color:var(--soft);overflow-wrap:anywhere}.mg .mg-ag.none{background:var(--pane)}
@media(hover:hover){.mg a.mg-ag:not([aria-current=true]):hover{background:color-mix(in srgb,var(--c) 18%,var(--sheet))}}
.mg-do{display:flex;gap:6px;align-items:center;font-size:14px;color:var(--soft)}.mg-do .ui{width:16px;height:16px}.mg-do.ok{color:var(--ok);font-weight:600}.mg-do.late{color:var(--late);font-weight:600}.mg-do.warn{color:var(--warn);font-weight:600}
.mg-ways{display:grid;gap:10px}.mg .mg-way{display:grid;gap:10px;padding:14px 16px;border-radius:12px;background:var(--pane);color:var(--ink);text-decoration:none}@media(hover:hover){.mg .mg-way:hover{background:var(--pick)}}.mg-way>span{display:flex;flex-wrap:wrap;gap:2px 12px;justify-content:space-between}.mg-way b{font-weight:600;overflow-wrap:anywhere}
.mg-way ol{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px}.mg-way li{display:grid;gap:5px;font-size:14px;color:var(--soft);align-content:start}.mg-way li i{height:6px;border-radius:3px;background:var(--line)}.mg-way .ok i{background:var(--c)}.mg-way .now{color:var(--ink);font-weight:600}
.mg-list{display:grid;gap:10px}.mg-list li{display:grid;grid-template-columns:22px minmax(0,1fr) auto;gap:10px;align-items:start;overflow-wrap:anywhere}.mg-list .ui{width:18px;height:18px;margin-top:2px}.mg-list .mod{width:22px;height:22px}.mg-list li>.s{text-align:right;font-size:14px}.mg-list small{display:block;color:var(--soft)}
.mg .dt td,.mg .dt th{min-width:0}.mg .dt tbody th{font-size:15px;color:var(--ink);overflow-wrap:anywhere}.mg .dt tbody th small{display:block;font-weight:400;color:var(--soft)}.mg-box{display:grid;gap:22px;margin-top:16px}.mg-box h3{margin:0 0 8px}.mg-now{background:color-mix(in srgb,var(--c) 12%,var(--sheet));border-radius:12px;padding:12px 14px;display:flex;gap:10px;align-items:flex-start}.mg-now .ui{width:18px;height:18px;margin-top:2px}.mg-now.late{color:var(--late)}
.mg-line{border:1px solid var(--line);border-radius:12px;padding:14px;margin:0 0 14px}.mg-line .f{margin-bottom:12px}.mg-line legend{font-weight:600;padding:0 6px}.mg-change{display:grid;gap:12px}.mg-change b{font-weight:600}.mg-change p{margin:2px 0}
.pane .work{scroll-padding-bottom:90px} /* what the keyboard is on never lies under the buttons */
@container(max-width:980px){.mg-team{grid-template-columns:repeat(2,minmax(0,1fr))}}@container(max-width:620px){.mg-team{grid-template-columns:minmax(0,1fr)}.mg-way ol{grid-template-columns:repeat(3,minmax(0,1fr))}.mg .dt td,.mg .dt th{padding-inline:8px}}
</style>`;
const page = (inside) => `<div class="mg">${CSS}${inside}</div>`, card = (title, inside, more = '') => `<section class="card pad"${more}><h2>${title}</h2>${inside}</section>`;
const points = (P, rows) => `<ul class="mg-list">${rows.map(([pic, text, right = '']) => `<li>${pic}<span>${text}</span>${right ? `<span class="s">${right}</span>` : ''}</li>`).join('')}</ul>`;

// ---------- what the base says of an agent and of a run ----------
// The same sentences as in Settings, Agents. A screen can't load base/ui/agents.mjs, so they stand here too, and a test holds them together
const NEEDS = { 'signed-out': 'Claude Code is signed out. Open a terminal, type claude, then /login.', missing: "Claude Code isn't on this PC. Install it and sign in once.", key: 'Claude Code would use a paid key, so nothing starts. Open a terminal, type claude, then /login, and choose your Claude plan.' };
const soFar = (ms) => { const n = Math.floor(ms / MINUTE); return n < 1 ? 'less than a minute' : many(n, ['minute', 'minutes']); };
export function stateWords(P, a, now) {
  const at = (ts) => P.when(ts, 'at', now).replace('Tomorrow', 'tomorrow');
  switch (a.state) {
    case 'working': return a.line ?? `Working: ${a.things} ${a.says ?? (a.things === 1 ? 'thing' : 'things')}, for ${soFar(now - a.since)}`;
    case 'off': return 'Off';
    case 'needs you': return `Needs you: ${NEEDS[a.why] ?? NEEDS['signed-out']} Then press Look again.`;
    case 'paused': return a.why === 'Paused by hand.' ? 'Paused. Nothing starts until you resume it.' : `Paused. ${a.why} Press Resume to try again.`;
    case 'restart needed': return 'The app was updated. Close its window and start it again.';
    case 'resting': return a.why === 'offline' ? `No connection. Tries again at ${at(a.until)}` : a.why === 'plan-limit' ? `The limit of your Claude plan is reached. Looks again at ${at(a.until)}` : a.why === 'agent-limit' ? `Resting until tomorrow: ${a.used} of ${a.of} runs`
      : a.why === 'day-limit' ? `Resting until tomorrow: all agents together had their ${a.of} runs` : a.why === 'draft-limit' ? `Resting until tomorrow: ${a.used} of ${a.of} drafts` : `Resting until ${at(a.until)}`;
    default: return a.line ? a.line : a.waiting ? `Starts soon: ${a.waiting} ${a.waiting === 1 ? 'thing waits' : 'things wait'}` : 'Nothing to do';
  }
}
const plain = (note) => String(note).replace(/ Leave it out\.$/, '');
export function runWords(r) {
  const done = r.saved ? `${r.saved} done` : '', what = r.says ? `${r.says[0].toUpperCase()}${r.says.slice(1)}: ` : '', stop = (text) => `${text}${/[.!?]$/.test(text) ? '' : '.'}${done ? ` ${done} before that.` : ''}`;
  if (r.state === 'running') return `${what}working now`; if (r.state === 'failed') return stop(`Failed: ${r.error ?? 'nobody knows why'}`); if (r.state === 'stopped') return stop(r.error ?? 'Stopped');
  return what + ([done, r.left ? `${r.left} left${r.note ? `: ${plain(r.note)}` : ''}` : ''].filter(Boolean).join(', ') || 'nothing done');
}

// ---------- control room (pure) ----------
// Only what this person may open: an agent of a tool that isn't in their menu isn't shown
export const mine = (agents, tools) => agents.filter(a => a.tool === 'checker' || tools.some(t => t.id === a.tool && t.on));
function cardHtml(P, a, now, line) {
  const [pic, word, kind] = shortState(a), open = `/manager/room/${a.tool}`;
  return `<a class="row mg-ag" style="${P.own(a.tool)}" href="${P.esc(open)}">${P.mod(a.tool, 32, a.state !== 'working')}<span><b>${P.esc(a.name)}</b><span class="mg-do ${kind}">${P.icon(pic)}${word}</span></span><span class="last">${P.esc(line ?? (a.state === 'off' ? a.job : stateWords(P, a, now)))}</span></a>`;
}
export function teamHtml(P, { agents, tools, room, goal, now }) {
  const all = mine(agents, tools), of = (id) => all.find(a => a.tool === id), boss = of('manager'), looked = room.lookedAt ? `Looked at the numbers ${small(P.when(room.lookedAt, 'at', now))}` : goal ? 'Looks at the numbers in a few minutes' : 'Looks at the numbers once there is a goal';
  const none = (t) => `<div class="mg-ag none" style="${P.own(t.id)}">${P.mod(t.id, 32, true)}<span><b>${P.esc(t.name)}</b><span class="mg-do">No agent yet</span></span></div>`, second = of('checker');
  return `<h2>The team</h2>${boss ? `<div class="mg-boss">${cardHtml(P, boss, now, looked)}<i></i></div>` : ''}<div class="mg-team">${GROUPS.map(([g, name]) => { const list = tools.filter(t => t.on && t.group === g); return list.length ? `<div><h3>${name}</h3>${list.map(t => (of(t.id) ? cardHtml(P, of(t.id), now) : none(t))).join('')}</div>` : ''; }).join('')}</div>${second ? `<div class="mg-boss"><i></i>${cardHtml(P, second, now)}</div>` : ''}`
    + `<div class="fl" style="margin-top:14px">${all.some(a => !['off', 'paused'].includes(a.state)) ? P.btn('Pause all', { a: 'pause-all' }) : ''}${P.btn('Turn agents on or off', { href: '/settings/agents' })}</div>`;
}
export function waitsHtml(P, { proposals, questions, tools, room, now }) {
  const rows = [...proposals.map(p => P.row({ href: `/manager/room/proposal-${p.id}`, tool: p.tool, title: proposalTitle(p), line: p.proof?.why ?? p.name ?? 'Look at it, and say yes or no', time: P.when(p.madeAt, 'day', now), current: false })),
    ...questions.map(q => P.row({ href: `/manager/room/question-${q.id}`, tool: q.tool, title: q.name ? `${q.toolName} asks about ${q.name}` : `${q.toolName} asks you something`, line: q.question, time: P.when(q.at, 'day', now), current: false }))];
  return `<h2>Waits for you${rows.length ? ` <span class="n">${rows.length}</span>` : ''}</h2>${rows.join('') || `<p class="quiet">No proposal and no question. The Manager looks at the numbers again ${small(P.when(room.nextLook, 'at', now))}.</p>`}`;
}
// n null is "not known", and never 0
export function farHtml(P, x) {
  if (!x.goal) return x.brand ? `${P.empty('hello', 'No goal yet', 'Set one, and the Manager works back from it to what each week needs.', P.btn('Set the goal', { href: '/manager/plan/goal', kind: 'go' }))}` : '<p>No brand here has quotes and calls, so there is nothing to plan.</p>';
  const off = new Set(x.off.map(o => o.id)), tile = (s) => {
    const planned = x.plan?.[s.id], is = s.id === x.goal.what, [got, of] = is ? [s.n, x.goal.n] : planned && x.done ? [x.done[s.id], planned] : [];
    return `<li style="${P.own(s.tool)}"><span>${P.esc(s.name)}</span>${s.n === null ? '<b class="no">Not known yet</b>' : `<b class="n">${num(s.n)}${is ? ` of ${num(x.goal.n)}` : ''}</b>`}${of ? `<span class="mg-bar"><i style="width:${Math.min(100, Math.round(got / of * 100))}%"></i></span>` : ''}${of && !is ? `<span class="n">${num(got)} of ${num(of)} in this plan</span>` : ''}${off.has(s.id) ? '<span class="lt">Behind</span>' : ''}</li>`;
  };
  return `<p class="mg-big">${P.esc(goalWords(x.goal, x.have))}</p>${x.reached ? P.chip('Reached', 'ok') : ''}<p class="s">${P.esc(leftWords(x.goal, x.now))}. Counted since ${P.esc(P.day(x.goal.from, x.now))}.</p>${x.off.map(o => P.msg('warn', o.text, '')).join('')}<ul class="mg-far" style="margin-top:16px">${x.steps.map(tile).join('')}</ul><div class="fl" style="margin-top:16px">${P.btn('Open the goal and the plan', { href: '/manager/plan' })}</div>`;
}
export const feedHtml = (P, { runs, tools, now }) => { const rows = mine(runs, tools).slice(0, 8); return `<h2>What just happened</h2>${rows.map(r => P.row({ href: `/manager/room/run-${Number(r.id)}`, tool: r.tool, title: r.name, line: runWords(r), time: P.day(r.startedAt) === P.day(now) ? P.time(r.startedAt) : P.day(r.startedAt, now), current: false })).join('') || '<p class="quiet">No agent has worked yet.</p>'}`; };
const NO_RIGHT = 'No agent can be given this yet. Until then everything waits for you.';
const rightRow = (P, g, now, name) => [P.icon('Done'), `${P.esc([name, g.kind].filter(Boolean).join(': '))}<small>${P.esc(g.brand)}, since ${P.esc(P.day(g.from, now))}</small>`, P.btn('Take it back', { a: 'right', v: g.id, more: `aria-label="${P.esc(`Take it back: ${g.kind}`)}"` })];
export function rightsHtml(P, { permissions, tools, now }) {
  const list = permissions.filter(g => tools.some(t => t.id === g.tool));
  return `<h2>What may leave without you</h2>${list.length ? `${points(P, list.map(g => rightRow(P, g, now, tools.find(t => t.id === g.tool).name)))}<p class="s">After you take one back, every draft of that kind waits for you again.</p>` : `<p>Nothing. ${NO_RIGHT}</p>`}`;
}

// ---------- one thing of the control room (pure) ----------
export function agentHtml(P, a, { room, runs, now }) {
  const may = AGENTS[a.tool] ?? { own: [], ask: [], never: [] }, [pic, , kind] = shortState(a), one = (text, act, go) => P.btn(text, { a: act, v: a.tool, kind: go ? 'go' : '' }), rights = room.permissions.filter(g => g.tool === a.tool), decided = room.decisions[a.tool] ?? [], last = runs.filter(r => r.tool === a.tool).slice(0, 5);
  const keys = a.state === 'off' ? P.btn('Turn it on in Settings', { href: '/settings/agents', kind: 'go' }) : a.code && a.state !== 'paused' ? one('Pause', 'pause') : a.state === 'working' ? one('Stop', 'stop') + one('Pause', 'pause') : a.state === 'needs you' ? one('Look again', 'look-again', true) : a.state === 'paused' ? one('Resume', 'resume', true) : (a.state === 'nothing to do' || ['hours', 'offline'].includes(a.why) ? one('Run now', 'run') : '') + one('Pause', 'pause');
  const list = (rows, icon, word) => rows.map(t => [P.icon(icon), P.esc(t), word]);
  return `<h2 tabindex="-1">${P.esc(a.name)}</h2><p>${P.esc(a.job)}</p><div class="mg-box"><div class="mg-now ${kind === 'late' ? 'late' : ''}" style="${P.own(a.tool)}">${P.icon(pic)}<span>${P.esc(stateWords(P, a, now))}${a.state === 'off' || a.code ? '' : `<br><span class="s n">${a.runs} of ${many(a.most, ['run', 'runs'])} today${a.draftsMost === undefined ? '' : `, ${a.drafts} of ${many(a.draftsMost, ['draft', 'drafts'])}`}</span>`}</span></div>`
    + `<section><h3>What it may do</h3>${points(P, [...list(may.own, 'Done', 'By itself'), ...list(may.ask, 'Person', 'Asks you'), ...list(may.never, 'Lock', 'Never')])}</section>`
    + (may.ask.length && a.tool !== 'manager' ? `<section><h3>What may leave without you</h3>${rights.length ? points(P, rights.map(g => rightRow(P, g, now))) : `<p>Nothing. ${NO_RIGHT}</p>`}</section>` : '')
    + (Object.keys(may.kinds ?? {}).length ? `<section><h3>What you did with its drafts</h3>${decided.length ? points(P, decided.map(d => [P.icon('Edit'), `${P.esc(d.name)}, ${P.esc(d.brand)}<small>Of the last ${d.of}: ${d.same} approved as they were, ${d.changed} changed, ${d.skipped} skipped${d.sentBack ? `. You asked for changes in ${d.sentBack}` : ''}</small>`])) + '<p class="s" style="margin-top:8px">Not counted: tests, skipped because of the customer, and approved too quickly to have been read.</p>' : '<p>Nobody has decided about one yet.</p>'}</section>` : '')
    + `${a.code ? '' : `<section><h3>Its last runs</h3>${last.length ? points(P, last.map(r => [P.icon(r.state === 'failed' ? 'Warning' : 'Time'), `<a class="lnk" href="/manager/room/run-${Number(r.id)}">${P.esc(runWords(r))}</a>`, P.esc(P.when(r.startedAt, 'at', now))])) : '<p>None among the last 20 of the team.</p>'}</section>`}</div><div class="acts stay">${keys}${WRITERS.includes(a.tool) ? P.btn('Write it a note', { href: '/manager/notes' }) : ''}</div>`;
}
const CAME = { saved: ['Done', 'Done'], left: ['Info', 'Left'], back: ['Undo', 'Waits again'], taken: ['Edit', 'Being done'] };
export function runHtml(P, r) {
  const thing = (x) => { const [pic, word] = CAME[x.state] ?? ['Info', x.state]; return [P.icon(pic), `${x.customerId ? `<a class="lnk" href="/customers/${Number(x.customerId)}">${P.esc(x.name)}</a>` : 'No customer named'}${x.note ? `<small>${P.esc(plain(x.note))}</small>` : ''}`, P.esc(word)]; };
  return `<h2 tabindex="-1">${P.esc(r.name)}</h2><p>${P.esc(runWords(r))}</p><div class="mg-box"><p class="s">${r.byHand ? 'Started by hand' : 'Started by itself'} ${P.esc(small(P.when(r.startedAt, 'at')))}${r.endedAt ? `, took ${soFar(r.endedAt - r.startedAt)}` : ''}.</p><section><h3>What it held</h3>${points(P, r.things.map(thing))}</section>${r.said ? `<section><h3>Claude's last words</h3><p>${P.esc(r.said)}</p></section>` : ''}</div>`;
}
// What is asked, by kind. What a later kind brings is shown as it is, and the base refuses a yes until it can be carried out
export function proposalHtml(P, p) {
  const c = p.content, words = (v) => (typeof v === 'string' && v.trim() ? [v] : []), proof = p.proof ?? {}, over = p.kind === 'plan' && c.to <= Date.now(), other = !over && p.kind === 'plan' && c.planId !== undefined && c.planId !== (p.now?.id ?? null), section = (title, inside) => `<section><h3>${title}</h3>${inside}</section>`;
  const asked = p.kind === 'plan' ? section('What changes', `<p class="s">${P.esc(P.day(c.from))} to ${P.esc(P.day(c.to - 1))}${p.now ? '' : '. No plan is in force now'}</p><ul class="mg-change" style="margin-top:10px">${planChanges(p.now, c).map(x => `<li><b>${P.esc(x.what)}</b>${x.was === null ? '' : `<p class="s">Now: ${P.esc(x.was)}</p>`}<p>${x.is === null ? 'Taken out' : `${x.was === null ? 'New' : 'Then'}: ${P.esc(x.is)}`}</p></li>`).join('') || '<li>Nothing. This plan is in force already.</li>'}</ul>`)
    : p.kind === 'goal' ? section('The goal', `<p>${P.esc(goalWords(c, null))}</p>`) : section('What it says', [c.text, c.question, c.line, c.note].flatMap(words).map(t => `<p>${P.esc(t)}</p>`).join('') || '<p>It gives no words.</p>');
  const rests = (proof.kinds ?? []).map(k => [P.icon('Info'), `${P.esc(k.kind)}: ${num(k.answered)} of ${num(k.of)} answered<small>${P.esc(String(k.is_it_known).replace(/^./, x => x.toUpperCase()))}</small>`]);
  return `<h2 tabindex="-1">${P.esc(proposalTitle(p))}</h2><p class="s">${P.esc([p.name, p.brand, `proposed ${small(P.when(p.madeAt, 'day'))}`].filter(Boolean).join(', '))}</p><div class="mg-box">${over ? P.msg('warn', 'The days of this plan are over.', 'It can no longer be approved.') : ''}${other ? P.msg('warn', p.now ? 'Another plan is in force now.' : 'The plan this was made for is no longer in force.', 'So this can no longer be approved.') : ''}${asked}${proof.why ? section('Why', `<p>${P.esc(proof.why)}</p>`) : ''}${rests.length ? section('What it rests on', points(P, rests)) : ''}<p class="s">${P.esc(PROPOSALS[p.kind]?.[1] ?? '')}</p></div><div class="acts stay">${over || other ? '' : P.btn('Approve', { a: 'yes', v: p.id, kind: 'go' })}${P.btn('Not now', { a: 'no', v: p.id })}</div>`;
}
export const questionHtml = (P, q) => `<h2 tabindex="-1">${P.esc(q.name ?? `${q.toolName} asks you something`)}</h2><p class="s" style="margin-bottom:12px">${P.esc(q.toolName)} asks</p><div class="say"><p>${P.esc(q.question)}</p></div>${q.forPerson ? '<p style="margin-top:12px">It asked twice about this, so a person does it. The agent leaves it alone.</p>' : `<form novalidate data-f="answer" style="margin-top:18px">${P.field({ id: 'mg-answer', label: 'Your answer', type: 'textarea', help: 'The agent goes on with it. Phone numbers and email addresses are taken out.', more: 'maxlength="1000" rows="4"' })}${P.btn('Send the answer', { kind: 'go' })}</form>`}${q.customerId ? `<div class="acts">${P.btn('Open customer', { href: `/customers/${Number(q.customerId)}` })}</div>` : ''}`;

// ---------- goal and plan (pure) ----------
export function planHtml(P, x) {
  if (!x.brand) return card('Goal', '<p>No brand here has quotes and calls, so there is nothing to plan.</p>'); const left = [];
  if (!x.goal) left.push(`<section class="card pad">${farHtml(P, x)}</section>`);
  else {
    const b = x.back, kind = !b || b.can === true ? 'ok' : 'warn', says = x.over ? `Its day is over${x.reached ? ', and it was reached' : ''}. Set the next goal.` : x.reached ? 'This goal is reached.' : !b ? 'Today is the last day.' : b.says ?? b.error, missing = b?.can === null;
    left.push(card(`Goal for ${P.esc(x.brand.name)}`, `<p class="mg-big">${P.esc(goalWords(x.goal, x.have))}</p><p class="s" style="margin:0 0 12px">${P.esc(leftWords(x.goal, x.now))}</p>${P.msg(x.reached ? 'ok' : x.over || !b ? '' : kind, says, '')}<div class="fl" style="margin-top:14px">${P.btn(missing ? 'Give a guess' : x.over ? 'Set the next goal' : 'Change the goal', { href: '/manager/plan/goal', kind: missing || x.over ? 'go' : '' })}${P.btn('Take the goal back', { a: 'goal-end', v: x.goal.id })}</div>`));
    left.push(card('What has to happen', `<div class="scroll"><table class="dt"><thead><tr><th scope="col">What</th><th scope="col" class="r">So far</th><th scope="col" class="r">A week from now on</th></tr></thead><tbody>${x.steps.map(s => `<tr><th scope="row">${P.esc(s.name)}${s.note ? `<small>${P.esc(s.note)}</small>` : ''}</th><td class="r n">${s.n === null ? 'Not known' : num(s.n)}</td><td class="r n">${s.week === null ? (s.id === x.goal.what ? `${num(x.goal.n)} in all` : 'Not known') : `${num(s.week)}${s.guess ? '<br><span class="s">a guess</span>' : ''}`}</td></tr>`).join('')}</tbody></table></div><p class="s">So far: since ${P.esc(P.day(x.goal.from, x.now))}.${x.since === null ? ' Nothing was counted here yet.' : ` Calls, samples, quotes and clients are counted since ${P.esc(P.day(x.since, x.now))}.`} Customers who are under way already are taken off what a week needs, finds are not.</p>`));
  }
  left.push(card('The plan', weekHtml(P, x)));
  if (x.goal || x.plan) left.push(card('What is off', `${x.off.length ? points(P, x.off.map(o => [P.icon('Warning'), P.esc(o.text)])) : `<p>${x.back?.can === null || !x.plan ? 'Nothing that can be seen yet. ' : x.reached ? 'The goal is reached. ' : 'Nothing is clearly off. '}${x.plan ? '' : 'Without a plan only the goal is looked at.'}</p>`}<p class="s" style="margin-top:10px">${x.lookedAt ? `The Manager looked ${P.esc(small(P.when(x.lookedAt, 'at', x.now)))}, and looks` : 'The Manager looks'} again ${P.esc(small(P.when(x.nextLook, 'at', x.now)))}. Behind means at least 2 fewer than there should be after the calling days that are over, and under three quarters of it.</p>`));
  left.push(card('Who answers', kindsHtml(P, x))); return left.join('');
}
function weekHtml(P, x) {
  if (!x.plan) return `<p>${x.last ? 'The last plan is over.' : 'There is no plan yet.'} It says how many searches, first emails, calls, samples and quotes the next 7 days are for, and who gets written to.</p><div class="fl">${P.btn('Make a plan', { href: '/manager/plan/week', kind: x.goal ? 'go' : '' })}</div>`;
  const over = x.scores ? '' : P.msg('warn', "Leader's new scores are off.", 'Without them no find fits the plan. Switch them on in Settings, Leader.');
  return `<p class="s" style="margin-bottom:12px">${P.esc(P.day(x.plan.from, x.now))} to ${P.esc(P.day(x.plan.to - 1, x.now))}. Only finds with a score of ${num(x.plan.lowestScore)} or more.</p>${over}${points(P, planLines(x.plan).map(([tool, text, k]) => [P.mod(tool, 22), P.esc(text), k ? `${num(x.done[k])} of ${num(x.plan[k])} done` : '']))}<p class="s" style="margin-top:10px">Searches and first emails aren't counted for each plan yet. The plan is an order of work. It never lets an email leave.</p><div class="fl">${P.btn('Change the plan', { href: '/manager/plan/week' })}${P.btn('End the plan', { a: 'plan-end', v: x.plan.id })}</div>`;
}
const moreOf = ({ first, second }) => (first && second ? `About ${num(first)} more here and ${num(second)} more of the others are needed` : `About ${num(first || second)} more ${first ? 'here' : 'of the others'} are needed`);
function kindsHtml(P, x) {
  const failed = x.failed.length ? P.msg('warn', 'Not everything could be counted.', `No numbers from ${x.failed.map(f => f.tool).join(', ')} now.`) : '', end = '<p class="s">Each kind is compared with all others together. A difference counts only if luck would make it less than 1 time in 100, with 100 businesses on each side. Calls, samples, quotes and clients are not counted by kind.</p>';
  if (!x.kinds.length) return `${failed}<p>Not known yet. A business counts 21 days after its first email, and Mailer has given no such numbers so far.</p>${end}`;
  return `${failed}<div class="scroll"><table class="dt"><thead><tr><th scope="col">Kind of business</th><th scope="col" class="r">Written to</th><th scope="col" class="r">Answered</th></tr></thead><tbody>${x.kinds.map(k => `<tr><th scope="row">${P.esc(k.group)}<small>${k.fact ? (k.better ? 'They answer more than the others. That is rarely luck.' : 'They answer less than the others. That is rarely luck.') : `Too early to know${k.more ? `. ${moreOf(k.more)}` : ''}`}</small></th><td class="r n">${num(k.of)}</td><td class="r n">${num(k.answered)}</td></tr>`).join('')}</tbody></table></div>${end}`;
}
// Of each step: our own numbers once there are 100, otherwise the owner's guess
export function goalForm(P, x, typed = {}) {
  const g = { what: x.goal?.what ?? 'clients', n: x.goal && !x.over ? x.goal.n : '', by: x.goal && !x.over ? dayKey(x.goal.by) : '', from: dayKey(x.goal && !x.over ? x.goal.from : x.now), ...typed }, guess = (k) => g[`guess-${k}`] ?? (x.goal?.guesses[k] ? Math.round(x.goal.guesses[k] * 100) : ''), { field } = P;
  const ask = (k) => { const own = x.own[k]; return own?.of >= 100 ? `<p><b>${ASKS[k]}</b><br>Ours: ${num(own.got)} of ${num(own.of)}.</p>` : field({ id: `guess-${k}`, label: ASKS[k], type: 'number', value: guess(k), help: own ? `So far ${num(own.got)} of ${num(own.of)}. That is too few to go by.` : 'Not known yet.', more: 'min="1" max="100" step="1" inputmode="numeric"' }); };
  const today = dayKey(x.now), first = x.since === null ? today : dayKey(x.since);
  return `<h2 tabindex="-1">${x.goal && !x.over ? 'Change the goal' : 'Set the goal'}</h2><p>For ${P.esc(x.brand.name)}. The Manager works back from it to what each week needs.</p><form novalidate data-f="goal" style="margin-top:18px">${field({ id: 'what', label: 'What do you want?', value: g.what, options: GOALS.map(k => [k, GOAL_NAMES[k]]) })}<div class="fr">${field({ id: 'n', label: 'How many?', type: 'number', value: g.n, more: 'min="1" step="1" inputmode="numeric"' })}${field({ id: 'by', label: 'By when?', type: 'date', value: g.by, more: `min="${dayKey(x.now + 86_400_000)}"` })}</div>${field({ id: 'from', label: 'Count from', type: 'date', value: g.from, help: x.since === null ? 'Nothing was counted here yet.' : `Counting began on ${P.day(x.since, x.now)}.`, more: `min="${first}" max="${today}"` })}<h3>Your guesses</h3><p class="s" style="margin-bottom:12px">They count only until we have 100 of our own to go by. What rests on one is marked "a guess".</p>${before(g.what).map(ask).join('')}<p class="err" data-wrong role="alert" hidden></p><div class="acts stay">${P.btn('Set the goal', { kind: 'go' })}${P.btn('Go back', { href: '/manager/plan' })}</div></form>`;
}
// A new plan begins with the numbers of a week that the goal needs, never above the limits, and with the places of the last one
export function firstPlan(x) {
  const p = x.plan ?? x.last, week = (k) => Math.min(x.back?.week?.[k]?.n ?? p?.[k] ?? 0, x.limits[k] ?? Infinity), use = (k) => String(x.plan ? x.plan[k] : week(k));
  const lines = (p?.lines ?? [{ group: '', city: x.brand.city, areas: [], searches: 0, emails: 0 }]).map(l => ({ group: l.group, city: l.city, areas: l.areas.join('\n'), searches: String(l.searches), emails: String(l.emails) }));
  return { lowestScore: String(p?.lowestScore ?? x.brand.labelFrom ?? 60), lines, calls: use('calls'), samples: use('samples'), quotes: use('quotes') };
}
export function weekForm(P, x, d) {
  const { field } = P, n = (id, label, value, more = '') => field({ id, label, type: 'number', value, more: `min="0" step="1" inputmode="numeric"${more}` }), from = x.plan?.from ?? dayStart(x.now), to = x.plan?.to ?? from + 7 * 86_400_000, week = x.back?.week;
  const need = week ? ['emails', 'calls', 'samples', 'quotes'].filter(k => week[k]).map(k => `${k === 'emails' ? many(week[k].n, ['first email', 'first emails']) : many(week[k].n, STEPS[k].words)}${week[k].guess ? ' (a guess)' : ''}`).join(', ') : '';
  return `<h2 tabindex="-1">${x.plan ? 'Change the plan' : 'Make a plan'}</h2><p>${P.esc(P.day(from, x.now))} to ${P.esc(P.day(to - 1, x.now))}, for ${P.esc(x.brand.name)}.</p><p class="s">${need ? `For the goal a week needs ${need}. ` : ''}The limits of today allow ${num(x.limits.searches)} searches, ${num(x.limits.emails)} emails and ${num(x.limits.calls)} calls in 7 days. Follow-ups need some of these emails too.</p>${x.scores ? '' : P.msg('warn', "Leader's new scores are off.", 'Without them no find fits the plan. Switch them on in Settings, Leader.')}<form novalidate data-f="week" style="margin-top:18px">${d.lines.map((l, i) => `<fieldset class="mg-line"><legend>Who, ${i + 1}</legend>${field({ id: `group-${i}`, label: 'Kind of business', value: l.group, options: [['', 'Choose'], ...x.groups.map(g => [g, g])] })}${field({ id: `city-${i}`, label: 'City', value: l.city, more: 'maxlength="80"' })}${field({ id: `areas-${i}`, label: 'Areas, one on each line', type: 'textarea', value: l.areas, more: 'rows="3"' })}<div class="fr">${n(`searches-${i}`, 'Searches', l.searches)}${n(`emails-${i}`, 'First emails', l.emails)}</div>${d.lines.length > 1 ? P.btn('Take this out', { a: 'line-out', v: i, more: `aria-label="Take this out: ${i + 1}"` }) : ''}</fieldset>`).join('')}${P.btn('Add another kind or city', { a: 'line-add', icon: 'Add' })}<div class="fr" style="margin-top:18px">${n('calls', 'Calls by you', d.calls)}${n('samples', 'Samples', d.samples)}${n('quotes', 'Quotes', d.quotes)}</div>${n('lowestScore', 'Lowest score of a find', d.lowestScore, ' max="100"')}<p class="err" data-wrong role="alert" hidden></p><div class="acts stay">${P.btn(x.plan ? 'Change the plan' : 'Start this plan', { kind: 'go' })}${P.btn('Go back', { href: '/manager/plan' })}</div></form>`;
}
const whole = (v) => (/^\d{1,9}$/.test(String(v).trim()) ? Number(v) : NaN);
export const planBody = (x, d) => { const from = x.plan?.from ?? dayStart(x.now), to = x.plan?.to ?? from + 7 * 86_400_000; return { brandId: x.brand.id, planId: x.plan?.id ?? null, from, to, lowestScore: whole(d.lowestScore), lines: d.lines.map(l => ({ group: l.group, city: l.city.trim(), areas: l.areas.split('\n').map(a => a.trim()).filter(Boolean), searches: whole(l.searches), emails: whole(l.emails) })), calls: whole(d.calls), samples: whole(d.samples), quotes: whole(d.quotes) }; };

// ---------- work in progress, and the notebook (pure) ----------
export function wayHtml(P, w) {
  const one = (r) => { const at = r.marks.findLastIndex(m => m.done), n = r.next, late = n && (n.when === 'at' ? n.dueAt + 900_000 < w.now : n.dueAt < dayStart(w.now)); return `<a class="mg-way" href="/customers/${Number(r.id)}"><span><b>${P.esc(r.name)}</b><span class="${n && !late ? 's' : 'lt'}">${n ? P.esc(`${late ? 'Late. ' : ''}${P.STEP[n.type] ?? n.type}, ${small(P.when(n.dueAt, n.when, w.now))}`) : 'No next step'}</span></span><ol>${r.marks.map((m, i) => `<li class="${m.done ? 'ok' : ''}${i === at ? ' now' : ''}" style="${P.own(m.tool)}"><i></i><span>${P.esc(m.name)}<span class="sr">${m.done ? ', done' : m.skipped ? ', left out' : ', not yet'}</span></span></li>`).join('')}</ol></a>`; };
  const rest = [w.more && `${num(w.more)} more are on their way.`, w.written && `${many(w.written, ['other customer', 'other customers'])} got an email and ${w.written === 1 ? "hasn't" : "haven't"} answered.`].filter(Boolean).join(' ');
  return w.rows.length ? card(`${many(w.rows.length + w.more, ['customer', 'customers'])} on their way`, `<div class="mg-ways">${w.rows.map(one).join('')}</div>${rest ? `<p class="s" style="margin-top:12px">${rest} ${P.btn('See all customers', { href: '/customers', kind: 'quiet' })}</p>` : ''}`)
    : `<section class="card pad">${P.empty('hello', 'Nobody is on their way yet', rest || 'A customer stands here once they answered, or once something is planned for them.', P.btn('Open customers', { href: '/customers' }))}</section>`;
}
const pageName = (agent, ctx) => (agent ? ctx.tools.find(t => t.id === agent)?.name ?? agent : 'How we work');
// The page of the brand, and one for each agent that is here or has something written already
export const pagesOf = (brand, agents, tools) => brand.pages.filter(p => !p.agent || (tools.some(t => t.id === p.agent && t.on) && (p.text || agents.some(a => a.tool === p.agent))));
export const notesHtml = (P, brands, agents, ctx) => brands.map(x => `<section class="card list"><h2>${P.esc(x.name)}</h2>${pagesOf(x, agents, ctx.tools).map(p => P.row({ href: `/manager/notes/${x.id}-${p.agent || 'all'}`, tool: p.agent || 'socket', title: pageName(p.agent, ctx), line: p.text.split('\n')[0] || (p.agent ? 'Nothing written yet. Only this agent reads it' : 'Nothing written yet. Every agent that writes reads it'), time: p.at ? P.day(p.at) : '', current: false })).join('')}</section>`).join('');
export const noteForm = (P, brand, p, name) => `<h2 tabindex="-1">${P.esc(name)}</h2><p>${P.esc(brand.name)}. ${p.agent ? 'What this agent should always know. Only it reads this page.' : 'What every agent that writes should always know about working here.'}</p><form novalidate data-f="note" style="margin-top:18px">${P.field({ id: 'mg-note', label: 'The page', type: 'textarea', value: p.text, help: 'At most 2,000 letters, in your own words. Phone numbers and email addresses are taken out before an agent reads it. It can\'t loosen a check or a limit.', more: 'rows="14"' })}<p class="s n" id="mg-left" role="status">${num(p.left)} letters left</p><div class="acts stay">${P.btn('Save', { kind: 'go' })}${P.btn('Go back', { href: '/manager/notes' })}</div></form>`;

// ---------- the pages ----------
// Asks, draws, and says what went wrong. Gives the answers, or null
async function load(el, ctx, paths, draw) {
  const stop = ctx.parts.waiting(el), got = await Promise.all(paths.map(p => ctx.api(p))), bad = got.find(r => r.error); stop(); if (!el.isConnected) return null;
  el.onclick = (e) => { if (e.target.closest('[data-a="again"]')) ctx.refresh(); };
  if (bad) { el.innerHTML = `<h2 tabindex="-1" class="sr">This did not load</h2>${ctx.parts.wrong(bad.error)}`; return null; }
  el.innerHTML = draw(...got); return got;
}
// The band is drawn before the numbers are here, so its second line is filled in now. The next drawing has it from the start
function say(el, view, line) { S[view] = line; const p = el.closest('.page')?.querySelector('.band > p:not(.at)'); if (p) p.textContent = line; }
// Redraws one part only when it changed, and keeps the keyboard where it was
function put(box, html) {
  if (!box || box.was === html) return; const at = box.contains(document.activeElement) ? document.activeElement : null, key = at && (at.getAttribute('href') ? `[href="${CSS.escape(at.getAttribute('href'))}"]` : at.dataset.a ? `[data-a="${at.dataset.a}"]` : null); box.innerHTML = box.was = html;
  if (at) (key && box.querySelector(key) || document.querySelector('#app h1'))?.focus({ preventScroll: true });
}
const busy = new Set();
async function once(key, work) { if (busy.has(key)) return; busy.add(key); try { return await work(); } finally { busy.delete(key); } }
// What closes the details: the address goes back to the page first, and returns when it was refused
async function closing(ctx, at, path, body) { const back = ctx.instead?.(at) ?? (() => {}), r = await ctx.act(path, body); if (r.error) back(); return r; }
const takeBack = (ctx, id) => once(`right ${id}`, () => ctx.act(`${API}permissions/${Number(id)}/end`, {}));

const ROOM = ['agents', 'agents/proposals', 'agents/questions', `${API}room`, `${API}plan`];
async function room(el, ctx, id) {
  if (id) return thing(el, ctx, id); const P = ctx.parts, boxes = ['mg-waits', 'mg-far', 'mg-team', 'mg-feed', 'mg-rights'];
  const parts = ([list, { proposals }, { questions }, r, x]) => { const d = { ...list, proposals, questions, room: r, permissions: r.permissions, goal: x.goal, tools: ctx.tools, now: r.now }; return [waitsHtml(P, d), `<h2>How far we are</h2>${farHtml(P, x)}`, teamHtml(P, d), feedHtml(P, d), rightsHtml(P, d)]; };
  const fill = (got) => { parts(got).forEach((html, i) => put(el.querySelector(`#${boxes[i]}`), html)); const x = got[4], n = got[1].proposals.length + got[2].questions.length; say(el, 'room', [x.goal ? goalWords(x.goal, x.have) : 'No goal yet', n ? many(n, ['thing waits for you here', 'things wait for you here']) : 'nothing waits for you here'].join(', ') + '.'); };
  const got = await load(el, ctx, ROOM, () => page(`<section class="card list" id="mg-waits"></section><section class="card pad" id="mg-far"></section><section class="card pad" id="mg-team"></section><section class="card list" id="mg-feed"></section><section class="card pad" id="mg-rights"></section>`)); if (!got) return; fill(got);
  // The numbers are not asked for so often, because counting looks at every find and every email. The frame draws the page again each minute
  const again = async () => { const next = await Promise.all(ROOM.slice(0, 4).map(p => ctx.api(p))); if (el.isConnected && !next.some(r => r.error)) fill([...next, got[4]]); };
  const timer = setInterval(() => { if (!el.isConnected) return clearInterval(timer); if (document.visibilityState === 'visible') again(); }, 10_000); // the next look tries again
  el.onclick = (e) => { const t = e.target.closest('[data-a]'); if (t?.dataset.a === 'right') takeBack(ctx, t.dataset.v); if (t?.dataset.a === 'pause-all') once('all', async () => { const r = await ctx.api('agents/pause-all', {}); P.toast(r.error || r.said); await again(); }); };
}
async function thing(el, ctx, id) {
  const P = ctx.parts, [, kind, n] = /^(proposal|question|run)-(\d{1,15})$/.exec(id) ?? [], gone = (text) => { el.innerHTML = `<h2 tabindex="-1">${text}</h2><div class="acts">${P.btn('Back to the control room', { href: '/manager' })}</div>`; };
  if (kind === 'proposal') return proposal(el, ctx, n, true);
  if (kind === 'run') return void await load(el, ctx, [`agents/runs/${n}`], r => CSS + runHtml(P, r));
  if (kind === 'question') {
    const got = await load(el, ctx, ['agents/questions'], () => ''); if (!got) return; const q = got[0].questions.find(x => x.id === Number(n)); if (!q) return gone('This was answered already'); el.innerHTML = questionHtml(P, q);
    el.onsubmit = (e) => { e.preventDefault(); const text = el.querySelector('#mg-answer').value.trim(); P.fieldError(el, 'mg-answer', text ? '' : 'Write your answer.'); if (text) once('answer', async () => { const r = await closing(ctx, '/manager', `agents/questions/${n}/answer`, { text }); if (r.error) P.fieldError(el, 'mg-answer', r.error); }); }; return;
  }
  const draw = (list, r) => { const a = mine(list.agents, ctx.tools).find(x => x.tool === id); return a ? CSS + agentHtml(P, a, { room: r, runs: list.runs, now: r.now }) : ''; };
  const got = await load(el, ctx, ['agents', `${API}room`], draw); if (!got) return; if (!el.innerHTML) return gone('This agent is not here');
  el.onclick = (e) => {
    const t = e.target.closest('[data-a]'), a = t?.dataset.a; if (!a) return; if (a === 'right') return takeBack(ctx, t.dataset.v);
    once(`agent ${id}`, async () => { const r = await ctx.api(a === 'look-again' ? 'agents/look-again' : `agents/${id}/${a}`, {}); P.toast(r.error || r.said); if (!r.error) await ctx.refresh(); });
  };
}
// An answer is final, so the page asks first
async function proposal(el, ctx, id, here) {
  const P = ctx.parts, got = await load(el, ctx, [`${API}proposals/${Number(id)}`], p => CSS + proposalHtml(P, p)); if (!got) return; const [p] = got;
  el.onclick = (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!['yes', 'no'].includes(a)) return; const yes = a === 'yes';
    P.ask({ title: yes ? `Approve: ${proposalTitle(p).toLowerCase()}?` : 'Leave it as it is?', body: `<p>${P.esc(yes ? PROPOSALS[p.kind]?.[1] ?? '' : 'The same thing is not proposed again for 30 days.')} This answer can't be undone.</p>`, yes: yes ? 'Approve' : 'Not now',
      onYes: async () => { const path = `agents/proposals/${Number(p.id)}/answer`, r = here ? await closing(ctx, '/manager', path, { yes }) : await ctx.act(path, { yes }); return r.error; } });
  };
}

async function plan(el, ctx, id) {
  const P = ctx.parts; if (id) return form(el, ctx, id);
  const got = await load(el, ctx, [`${API}plan`], x => page(planHtml(P, x))); if (!got) return; const [x] = got; say(el, 'plan', x.goal ? `${goalWords(x.goal, x.have)}. ${leftWords(x.goal, x.now)}.` : 'Set a goal, and it becomes the work of a week.');
  el.onclick = (e) => { const t = e.target.closest('[data-a]'), a = t?.dataset.a; if (a === 'goal-end' || a === 'plan-end') once(a, () => ctx.act(API + a.replace('-', '/'), { brandId: x.brand.id, id: Number(t.dataset.v) })); };
}
async function form(el, ctx, id) {
  const P = ctx.parts, goal = id === 'goal'; if (!goal && id !== 'week') { el.innerHTML = `<h2 tabindex="-1">This page is not here</h2><div class="acts">${P.btn('Back to the plan', { href: '/manager/plan' })}</div>`; return; }
  let typed = {}, d; const got = await load(el, ctx, [`${API}plan`], x => (x.brand ? CSS + (goal ? goalForm(P, x) : weekForm(P, x, d = firstPlan(x))) : '<h2 tabindex="-1">There is nothing to plan</h2>')); if (!got || !got[0].brand) return; const [x] = got, val = (k) => el.querySelector(`[id="${k}"]`)?.value ?? '';
  const wrong = (text) => { const w = el.querySelector('[data-wrong]'); w.hidden = !text; w.innerHTML = text ? P.icon('Warning') + P.esc(text) : ''; };
  const read = () => { d = { lowestScore: val('lowestScore'), calls: val('calls'), samples: val('samples'), quotes: val('quotes'), lines: d.lines.map((_, i) => Object.fromEntries(['group', 'city', 'areas', 'searches', 'emails'].map(k => [k, val(`${k}-${i}`)]))) }; };
  const again = (focus) => { el.innerHTML = CSS + (goal ? goalForm(P, x, typed) : weekForm(P, x, d)); el.querySelector(`[id="${focus}"]`)?.focus(); };
  el.onchange = (e) => { if (goal && e.target.id === 'what') { typed = { ...typed, ...Object.fromEntries([...el.querySelectorAll('.in')].map(i => [i.id, i.value])) }; again('what'); } }; // another goal asks for other guesses
  el.onclick = (e) => { const t = e.target.closest('[data-a]'), a = t?.dataset.a; if (a === 'line-add') { read(); d.lines.push({ group: '', city: d.lines.at(-1).city, areas: '', searches: '0', emails: '0' }); again(`group-${d.lines.length - 1}`); } if (a === 'line-out') { read(); d.lines.splice(Number(t.dataset.v), 1); again('group-0'); } };
  el.onsubmit = (e) => {
    e.preventDefault(); wrong(''); el.querySelectorAll('.in').forEach(i => P.fieldError(el, i.id, ''));
    once('form', async () => {
      if (!goal) { read(); const r = await closing(ctx, '/manager/plan', `${API}plan`, planBody(x, d)); if (r.error) { P.toast(''); wrong(r.error); el.querySelector('[data-wrong]').scrollIntoView({ block: 'nearest' }); } return; }
      const what = val('what'), guesses = {}; for (const k of before(what)) { const v = val(`guess-${k}`).trim(); if (v) { if (!(whole(v) >= 1 && whole(v) <= 100)) return P.fieldError(el, `guess-${k}`, 'Write a whole number from 1 to 100, or leave it empty.'); guesses[k] = whole(v) / 100; } }
      const r = await closing(ctx, '/manager/plan', `${API}goal`, { brandId: x.brand.id, what, n: whole(val('n')), by: dayOf(val('by')), from: dayOf(val('from')), guesses }); if (!r.error) return;
      P.toast(''); if (r.box && el.querySelector(`[id="${r.box}"]`)) P.fieldError(el, r.box, r.error); else wrong(r.error);
    });
  };
}
async function work(el, ctx) { await load(el, ctx, [`${API}way${ctx.brand ? `?brand=${Number(ctx.brand)}` : ''}`], w => page(wayHtml(ctx.parts, w))); }
async function notes(el, ctx, id) {
  const P = ctx.parts, [, brandId, agent] = /^(\d{1,9})-([a-z]+)$/.exec(id ?? '') ?? [];
  if (!id) return void await load(el, ctx, [`${API}notes`, 'agents'], (r, l) => page(notesHtml(P, r.brands, l.agents, ctx)));
  const at = agent === 'all' ? '' : agent, got = await load(el, ctx, [`${API}notes`], r => { const x = r.brands.find(y => y.id === Number(brandId)), p = x?.pages.find(y => y.agent === at); return p ? CSS + noteForm(P, x, p, pageName(at, ctx)) : '<h2 tabindex="-1">This page is not here</h2>'; }); if (!got) return;
  const box = () => el.querySelector('#mg-note'); el.oninput = () => { const left = 2000 - [...box().value.trim()].length; el.querySelector('#mg-left').textContent = left < 0 ? `${num(-left)} letters too many` : `${num(left)} letters left`; };
  el.onsubmit = (e) => { e.preventDefault(); P.fieldError(el, 'mg-note', ''); once('note', async () => { const r = await closing(ctx, '/manager/notes', `${API}notes`, { brandId: Number(brandId), agent: at, text: box().value }); if (r.error) { P.toast(''); P.fieldError(el, 'mg-note', r.error); } }); };
}

export default {
  noJobs: true,
  // A job in Today: a proposal, or a day without a plan
  async work(el, job, ctx) {
    const n = /^proposal-(\d+)$/.exec(job.id)?.[1], P = ctx.parts, over = job.id === 'goal-over'; if (n) return proposal(el, ctx, n, false);
    el.innerHTML = `<h2 tabindex="-1">${P.esc(job.title)}</h2><p>${P.esc(job.line)}</p><p class="s">${over ? 'Look at what came of it, and set the next one.' : 'The agents go on inside their own limits. A plan says which work comes first.'}</p><div class="acts">${P.btn(over ? 'Set the next goal' : 'Make a plan', { href: over ? '/manager/plan/goal' : '/manager/plan/week', kind: 'go' })}${P.btn('Open the goal and the plan', { href: '/manager/plan' })}</div>`;
  },
  start: { name: 'Goal', owner: true, run: (ctx) => ctx.go('/manager/plan/goal') },
  views: [
    { id: 'room', name: 'Control room', get line() { return S.room || 'The team, what waits for you, and how far we are'; }, owner: true, opens: true, show: room },
    { id: 'plan', name: 'Goal and plan', get line() { return S.plan || 'What you want, and what each week needs for it'; }, owner: true, opens: true, show: plan },
    { id: 'way', name: 'Work in progress', line: 'How far each customer is, and what comes next', owner: true, show: work },
    { id: 'notes', name: 'How we work', line: 'What the agents should always know. Only you write here', owner: true, opens: true, show: notes },
  ],
};
