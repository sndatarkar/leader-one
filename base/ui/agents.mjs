// Settings, Agents: what each agent does now, how to hold it back, and what came of its last runs. For the owner only.
import { kept } from './ask.mjs';
import { esc, icon, mod, own, btn, field, fieldError, waiting, wrong, empty, ask, toast, day, time, when } from './parts.mjs';

const MINUTE = 60_000, NEEDS = {
  'signed-out': ['Claude Code is signed out.', 'Open a terminal, type claude, then /login.'],
  missing: ["Claude Code isn't on this PC.", 'Install it and sign in once.'],
  key: ['Claude Code would use a paid key, so nothing starts.', 'Open a terminal, type claude, then /login, and choose your Claude plan.'],
};
export const needs = (why) => NEEDS[why] ?? NEEDS['signed-out'];
const soFar = (ms) => { const n = Math.floor(ms / MINUTE); return n < 1 ? 'less than a minute' : `${n} ${n === 1 ? 'minute' : 'minutes'}`; };
// When a shift begins, in the middle of a sentence: "today at 3:00 pm", "Wednesday at 10:00 am", "13 January at 10:00 am"
export function begins(ts, now) {
  const on = [0, 1, 2, 3, 4, 5, 6].findIndex(n => day(now + n * 86400_000, now) === day(ts, now));
  return `${on < 0 ? day(ts, now) : ['today', 'tomorrow'][on] ?? new Date(ts).toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'Asia/Kolkata' })} at ${time(ts)}`;
}
const runs = (n) => (n === 1 ? 'run' : 'runs');
export const workLine = (r, now) => `${r.things} ${r.says ?? (r.things === 1 ? 'thing' : 'things')}, for ${soFar(now - r.since)}`;

// ---------- what is shown (pure) ----------
// An agent that works in shifts has shift and next, also when they are null
const inShifts = (a) => 'next' in a;
// [icon, sentence, kind]
export function stateLine(a, now) {
  const at = (ts) => when(ts, 'at', now).replace('Tomorrow', 'tomorrow');
  switch (a.state) {
    case 'working': return ['Edit', a.line ?? `Working: ${workLine(a, now)}`, 'ok'];
    case 'off': return ['Close', 'Off'];
    case 'needs you': { const [what, fix] = needs(a.why); return ['Warning', `Needs you: ${what} ${fix} Then press Look again.`, 'late']; }
    case 'paused': return a.why === 'Paused by hand.' ? ['Lock', 'Paused. Nothing starts until you resume it.'] : ['Warning', `Paused. ${a.why} Press Resume to try again.`, 'late'];
    case 'restart needed': return ['Warning', 'The app was updated. Close its window and start it again.', 'warn'];
    case 'resting':
      if (a.broken) return ['Warning', "The app couldn't read its shifts", 'warn']; if (a.why === 'hours' && inShifts(a)) return ['Time', a.next ? `Next: ${begins(a.next.start, now)}, ${a.next.brand}` : 'No shift. Switch a brand on in its settings'];
      return ['Time', a.why === 'offline' ? `No connection. Tries again at ${at(a.until)}` : a.why === 'plan-limit' ? `The limit of your Claude plan is reached. ${a.until ? `Looks again at ${at(a.until)}` : 'This shift is over'}`
        : a.why === 'shift-limit' ? `Done for this shift: ${a.used} of ${a.of} ${runs(a.of)}` : a.why === 'agent-limit' ? `Resting until tomorrow: ${a.used} of ${a.of} runs` : a.why === 'day-limit' ? `Resting until tomorrow: all agents together had their ${a.of} runs` : a.why === 'draft-limit' ? `Resting until tomorrow: ${a.used} of ${a.of} drafts` : `Resting until ${at(a.until)}`];
    default: return a.line ? ['Time', a.line] : a.waiting ? ['Time', `Starts soon: ${a.waiting} ${a.waiting === 1 ? 'thing waits' : 'things wait'}`] : ['Done', 'Nothing to do'];
  }
}
function buttons(a) {
  const one = (text, act, kind) => btn(text, { a: act, v: a.tool, kind, more: `aria-label="${esc(`${text}: ${a.name}`)}"` }), pause = one('Pause', 'pause');
  if (a.state === 'off') return ''; if (a.code && a.state !== 'paused') return pause; if (a.state === 'working') return one('Stop', 'stop') + pause;
  if (a.state === 'needs you') return one('Look again', 'look-again', 'go'); if (a.state === 'paused') return one('Resume', 'resume', 'go');
  return (a.state === 'nothing to do' || ['hours', 'offline'].includes(a.why) ? one('Run now', 'run') : '') + pause;
}
export function topHtml(a, now) {
  const [pic, text, kind = ''] = stateLine(a, now), s = a.shift, used = !inShifts(a) ? `${a.runs} of ${a.most} ${runs(a.most)} today` : s && `${s.brand} until ${time(s.end)}. ${s.used} of ${s.of} ${runs(s.of)} in this shift`;
  return `${mod(a.tool, 32, a.state !== 'working')}<div class="g"><h3 tabindex="-1">${esc(a.name)}</h3><p class="ag-now ${kind}">${icon(pic)}<span>${esc(text)}</span></p><p class="s">${esc(a.job)}</p>${a.state === 'off' || a.code || !used ? '' : `<p class="s n">${esc(used)}</p>`}`
    + `${a.state === 'working' && !a.code ? '<p class="s">Stop ends this run, and what it held waits until tomorrow. Other waiting work may still start. Pause holds everything.</p>' : ''}<div class="fl">${buttons(a)}</div></div><label class="tog"><input type="checkbox" role="switch" data-a="switch" data-v="${esc(a.tool)}" aria-label="${esc(`${a.name}'s agent`)}"${a.state === 'off' ? '' : ' checked'}></label>`;
}
const MODELS = [['sonnet', 'Sonnet, uses less of your plan'], ['opus', 'Opus, thinks longer and uses more']];
export function formHtml(a) {
  const all = !inShifts(a);
  return `<form novalidate data-form="${esc(a.tool)}">${all ? field({ id: `runs-${a.tool}`, label: 'Runs a day', type: 'number', value: a.most, help: 'From 1 to 30. One run does a few things and uses a part of your Claude plan.', more: 'min="1" max="30" step="1" inputmode="numeric"' }) : ''}${field({ id: `model-${a.tool}`, label: 'Claude model', value: a.model, options: MODELS })}`
    + `${all ? field({ id: `rules-${a.tool}`, label: 'Extra rules', type: 'textarea', value: a.rules, help: 'In your own words, such as "Be short". They are added to the rules of the tool. Phone numbers and email addresses are taken out.', more: 'maxlength="2000" rows="4"' }) : ''}<button type="submit" class="btn">Save</button></form>${all ? '' : `<p><a class="lnk" href="/settings/${esc(a.tool)}">Days, hours and runs<span class="sr">: ${esc(a.name)}</span></a></p>`}`;
}
export const agentHtml = (a, now) => `<section class="ag" style="${own(a.tool)}"><div class="ag-top" data-top="${esc(a.tool)}">${topHtml(a, now)}</div>${a.found ? `<details class="ag-see"><summary>What it found, and what people did</summary><div data-found="${esc(a.tool)}"></div></details>` : ''}${a.code ? '' : `<details><summary>How it works<span class="sr">: ${esc(a.name)}</span></summary>${formHtml(a)}</details>`}</section>`;
export const mayPause = (agents) => agents.some(a => !['off', 'paused'].includes(a.state));
const INTRO = 'They start by themselves when there is work. They write, and never call, send or approve. Pause holds an agent until you resume it.';

// A refusal is written for Claude, and ends with what Claude should do
const plain = (note) => String(note).replace(/ Leave it out\.$/, '');
export function runLine(r) {
  const done = r.saved ? `${r.saved} done` : '', what = r.says ? `${r.says[0].toUpperCase()}${r.says.slice(1)}: ` : '', stop = (text) => `${text}${/[.!?]$/.test(text) ? '' : '.'}${done ? ` ${done} before that.` : ''}`;
  if (r.state === 'running') return `${what}working now`; if (r.state === 'failed') return stop(`Failed: ${r.error ?? 'nobody knows why'}`); if (r.state === 'stopped') return stop(r.error ?? 'Stopped');
  return what + ([done, r.left ? `${r.left} left${r.note ? `: ${plain(r.note)}` : ''}` : ''].filter(Boolean).join(', ') || 'nothing done');
}
// No customer's name stands here. It is looked up when the run is opened
export const runHtml = (r, now) => `<details data-run="${Number(r.id)}"><summary><time class="n">${day(r.startedAt) === day(now) ? '' : `${esc(day(r.startedAt, now))}, `}${esc(time(r.startedAt))}</time> <b>${esc(r.name)}</b> <span>${esc(runLine(r))}</span></summary><div data-what></div></details>`;
export const runsHtml = (runs, now) => `<h3>Last runs</h3>${runs.map(r => runHtml(r, now)).join('') || '<p class="s">No runs yet.</p>'}`;
const CAME = { saved: ['Done', 'Done'], left: ['Info', 'Left'], back: ['Undo', 'Waits again'], taken: ['Edit', 'Being done'] };
export function oneHtml(r) {
  const things = r.things.map(x => { const [pic, word] = CAME[x.state] ?? ['Info', x.state]; return `<li>${icon(pic)}<span>${x.customerId ? `<a class="lnk" href="/customers/${Number(x.customerId)}">${esc(x.name)}</a>` : 'Not on the list any more'}: ${esc(word)}${x.note ? `. ${esc(plain(x.note))}` : ''}</span></li>`; }).join('');
  return `<p class="s">${r.byHand ? 'Started by hand' : 'Started by itself'}${r.endedAt ? `, took ${soFar(r.endedAt - r.startedAt)}` : ''}.</p><ul>${things}</ul>${r.said ? `<p class="s">Claude's last words: ${esc(r.said)}</p>` : ''}`;
}

// What the checker found lately, and what people did after it: see checked() in base/agents/checks.mjs. names: of the tools, by their id
const CAP = (s) => s[0].toUpperCase() + s.slice(1), lang = (t) => (/[\u0900-\u097f]/.test(t ?? '') ? ' lang="mr"' : '');
export function foundHtml(f, now, names = {}) {
  const sum = (x) => x.same + x.changed + x.skipped, came = (x) => `${x.same} approved as ${x.same === 1 ? 'it was' : 'they were'}, ${x.changed} changed, ${x.skipped} skipped`, { held, wrong: still } = f.after, drafts = (n) => `${n} ${n === 1 ? 'draft' : 'drafts'}`;
  const what = f.lately.map(c => `<li>${icon(c.again ? 'Person' : 'Undo')}<div><b>${c.customerId ? `<a class="lnk" href="/customers/${Number(c.customerId)}">${esc(c.name)}</a>` : esc(c.name ?? 'Somebody who is gone')}</b> <span class="s">${esc(names[c.tool] ?? CAP(c.tool))}, ${esc(when(c.at, 'at', now).replace(/^Yesterday/, 'yesterday'))}</span>${c.wrong.map(w => `<p><q${lang(w.quote)}>${esc(w.quote)}</q> ${esc(w.why)}</p>`).join('')}<p class="s">${c.again ? 'Wrong a second time, so a person got it' : 'Sent back to its writer'}</p></div></li>`).join('');
  return `<h3>What it found lately</h3><p class="s">${f.read ? `In the last ${Number(f.days)} days it read ${drafts(f.read)} and found something wrong in ${f.wrong || 'none'}.` : `It has read nothing in the last ${Number(f.days)} days.`}</p>${what ? `<ul class="ag-found">${what}</ul>` : ''}<h3>What people did after it</h3>${sum(held) + sum(still) ? `<ul class="ag-found">${sum(held) ? `<li>${icon('Done')}<div>It found nothing wrong in ${drafts(sum(held))}<p class="s">${came(held)}</p></div></li>` : ''}${sum(still) ? `<li>${icon('Warning')}<div>It found ${drafts(sum(still))} wrong a second time<p class="s">${came(still)}</p></div></li>` : ''}</ul>` : '<p>Nobody has decided about one that counts yet.</p>'}<p class="s">Not counted: drafts that were written again after it read them, tests, skipped because of the customer, and approved too quickly to have been read.</p>`;
}

// ---------- a question of an agent ----------
// What an agent asks stands in the list as a job too. tool is no tool, so it counts for Today and not as an email or a call. face: who asks
export const askJob = q => { const name = q.asker ?? q.toolName; return { id: `ask-${q.id}`, tool: 'ask', face: q.asker ? 'checker' : q.tool, name, type: 'ask', customerId: q.customerId, title: q.name ?? q.find ?? `${name} has a question`, line: `${name} asks: ${q.question}`, dueAt: q.at, when: 'day', question: q }; };
// q: as /api/base/agents/questions gives it. near: { href, name } of the draft it is about, when that waits beside it
export function questionHtml(q, near) {
  const who = q.asker ?? q.toolName, name = q.name ?? q.find, words = Object.values(q.words ?? {}).filter(Boolean), also = `${near ? btn(`Open it in ${near.name}`, { href: near.href }) : ''}${q.customerId ? btn('Open customer', { href: `/customers/${Number(q.customerId)}` }) : ''}`;
  return `<h2 tabindex="-1">${esc(name ? `${who} asks about ${name}` : `${who} has a question`)}</h2><div class="say ask-says"><p${lang(q.question)}>${esc(q.question)}</p></div>${q.forPerson ? `<p class="ask-why">It asked twice about this, so you do this one. The agent leaves it alone.</p><div class="acts">${btn('Put away', { a: 'ask-away' })}${also}</div>`
    : `<form novalidate class="ask-form">${field({ id: 'ask-answer', label: 'Your answer', type: 'textarea', help: 'The agent goes on with it. Phone numbers and email addresses are taken out.', more: 'maxlength="1000" rows="3"' })}<div class="fl">${btn('Answer', { kind: 'go' })}${also}</div></form>`}${words.length ? `<h3>The draft it is about</h3><div class="say ask-words">${words.map(w => `<p${lang(w)}>${esc(w)}</p>`).join('')}</div>` : ''}`;
}
// send(path, body): as ctx.act
export function questionOn(box, q, ctx, send = ctx.act) {
  let busy = false; const key = `ask-${Number(q.id)}`, t = box.querySelector('#ask-answer'); if (t) { t.dataset.kept = ''; t.value = kept.get(key)?.text ?? ''; t.oninput = () => kept.put(key, t.value); }
  box.onclick = async (e) => { if (!e.target.closest('[data-a="ask-away"]') || busy) return; busy = true; try { await send(`agents/questions/${Number(q.id)}/away`, {}); } finally { busy = false; } };
  box.onsubmit = async (e) => {
    e.preventDefault(); const text = box.querySelector('#ask-answer').value.trim(); fieldError(box, 'ask-answer', text ? '' : 'Write your answer.'); if (!text || busy) return;
    busy = true; try { const r = await send(`agents/questions/${Number(q.id)}/answer`, { text }); if (r.error) fieldError(box, 'ask-answer', r.error); else kept.mark(key, { sent: true }); } finally { busy = false; }
  };
}

// ---------- the page ----------
export async function show(box, ctx) {
  let data, asked = 0;
  const cards = () => `<p class="s">${INTRO}</p><p data-all>${mayPause(data.agents) ? btn('Pause all', { a: 'pause-all' }) : ''}</p>${data.agents.map(a => agentHtml(a, Date.now())).join('') || empty('off', 'No agent here', 'Switch on a tool that has one, such as Caller, in Tools.')}<div class="ag-runs" data-runs></div>`;
  // Only what changed is drawn again, so a form that is open keeps what was typed, and the cursor stays
  function put(el, html) {
    if (!el || el.was === html) return; const at = el.contains(document.activeElement) ? document.activeElement : null, key = at?.dataset.a; const first = el.was === undefined; el.was = html; if (first && el.innerHTML) return; el.innerHTML = html;
    if (at) (el.querySelector(key ? `[data-a="${key}"]` : 'h3') ?? el.querySelector('h3') ?? box.closest('.work')?.querySelector('h2'))?.focus({ preventScroll: true });
  }
  function update() {
    const now = Date.now(); put(box.querySelector('[data-all]'), mayPause(data.agents) ? btn('Pause all', { a: 'pause-all' }) : '');
    for (const a of data.agents) { put(box.querySelector(`[data-top="${a.tool}"]`), topHtml(a, now)); if (a.found) put(box.querySelector(`[data-found="${a.tool}"]`), foundHtml(a.found, now, Object.fromEntries(ctx.tools.map(t => [t.id, t.name])))); }
    const list = box.querySelector('[data-runs]'), html = runsHtml(data.runs, now), open = [...list.querySelectorAll('details[open]')].map(d => d.dataset.run), on = list.contains(document.activeElement) ? document.activeElement.closest('[data-run]')?.dataset.run : null; if (list.was === html) return;
    list.innerHTML = list.was = html; for (const id of open) { const d = list.querySelector(`[data-run="${id}"]`); if (d) d.open = true; } if (on) list.querySelector(`[data-run="${on}"] summary`)?.focus({ preventScroll: true });
  }
  const same = (r) => r.agents.map(a => a.tool).join() === data?.agents.map(a => a.tool).join();
  async function look(first) {
    const mine = ++asked, stop = first ? waiting(box) : () => {}, r = await ctx.api('agents'); stop(); if (mine !== asked || !box.isConnected) return;
    if (r.error) { if (first) box.innerHTML = wrong(r.error); return; } // the next look tries again
    const draw = first || !same(r); data = r; if (draw) box.innerHTML = cards(); update();
  }
  async function send(path, body, said) { const r = await ctx.api(`agents/${path}`, body); toast(r.error || said || r.said); if (!r.error) await look(); return r; }
  const turnOn = async (a) => a.code ? send(`${a.tool}/on`, { on: true }, `${a.name}'s agent is on`) : ask({ title: `Turn on ${a.name}'s agent?`, yes: 'Turn on',
    body: `<p>Open your Claude account and look under usage. Extra paid use must be off, or an agent could cost money.</p><p><a class="lnk" href="https://claude.ai/settings/usage" target="_blank" rel="noopener noreferrer">Open my Claude account</a></p><label class="ck"><input type="checkbox" id="paid-off"><span>Extra paid use is off</span></label>`,
    onYes: async (form) => { if (!form.querySelector('#paid-off').checked) return 'Look at your Claude account first, then tick the box.'; const r = await ctx.api(`agents/${a.tool}/on`, { on: true, paidOff: true }); if (r.error) return r.error; toast(`${a.name}'s agent is on`); form.closest('dialog')?.addEventListener('close', () => box.querySelector(`[data-a="switch"][data-v="${a.tool}"]`)?.focus(), { once: true }); await look(); } }); // the switch was drawn again meanwhile, so the closing window can't give the focus back to it
  box.onclick = async (e) => {
    const b = e.target.closest('[data-a]'), a = b && data?.agents.find(x => x.tool === b.dataset.v); if (!b || b.disabled) return; const act = b.dataset.a;
    if (act === 'again') return look(true);
    if (act === 'switch') { if (!a) return; if (a.state === 'off') { e.preventDefault(); return turnOn(a); } b.disabled = true; const r = await send(`${a.tool}/on`, { on: false }, `${a.name}'s agent is off`); if (r.error) b.checked = true; b.disabled = false; return; }
    b.disabled = true; try { await send(['pause-all', 'look-again'].includes(act) ? act : `${a.tool}/${act}`, {}); } finally { b.disabled = false; if (document.activeElement === document.body) (b.isConnected ? b : b.dataset.v ? box.querySelector(`[data-top="${b.dataset.v}"] h3`) : box.closest('.work')?.querySelector('h2'))?.focus({ preventScroll: true }); }
  };
  box.onsubmit = async (e) => {
    e.preventDefault(); const form = e.target, tool = form.dataset.form, go = form.querySelector('[type=submit]'), at = (x) => form.querySelector(`[id="${x}-${tool}"]`); if (go.disabled) return;
    const all = !!at('runs'), why = `${all ? 'rules' : 'model'}-${tool}`, d = { model: at('model').value }; fieldError(form, why, ''); // an agent that works in shifts has only the model here
    if (all) { const n = Number(at('runs').value), ok = Number.isInteger(n) && n >= 1 && n <= 30; fieldError(form, `runs-${tool}`, ok ? '' : 'Write a whole number from 1 to 30.'); if (!ok) return; Object.assign(d, { runs: n, rules: at('rules').value }); }
    go.disabled = true; const r = await ctx.api(`agents/${tool}/settings`, d); go.disabled = false; if (document.activeElement === document.body) go.focus();
    if (r.error) return fieldError(form, why, r.error); toast(r.said); await look(); const a = data.agents.find(x => x.tool === tool); if (a && at('rules')) at('rules').value = a.rules; // without what was taken out
  };
  box.addEventListener('toggle', async (e) => {
    const d = e.target, id = d.dataset?.run; if (!id || !d.open) return; const r = await ctx.api(`agents/runs/${Number(id)}`), at = d.querySelector('[data-what]'); at.innerHTML = r.error ? `<p class="s">${esc(r.error)}</p>` : oneHtml(r);
  }, true);
  await look(true);
  const timer = setInterval(() => { if (!box.isConnected) return clearInterval(timer); if (document.visibilityState === 'visible') look(); }, 10_000);
}
