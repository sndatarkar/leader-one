// Search (Ctrl K), and the dialog that adds a customer.
import { STEP, ask, chip, esc, field, fieldError, icon, mod, toast } from './parts.mjs';
import { openStep } from './customer.mjs';

const SETTINGS = [['tools', 'Tools', 'Switch tools on and off'], ['brands', 'Brands', 'Names and languages'], ['people', 'People', 'Who can use this'],
  ['never', 'Never contact', 'People no tool may reach'], ['connect', 'Connections', 'Mailbox and X'], ['backup', 'Backup', 'Saved every day on this PC'], ['look', 'Look', 'Light or dark']];
const STEPS = ['quote', 'email', 'call', 'sample', 'report'];

// The tools, settings and actions that fit the words
export function actions(q, ctx) {
  const w = q.trim().toLowerCase(), hit = (...s) => s.join(' ').toLowerCase().includes(w);
  if (!w) return [{ kind: 'add', title: 'Add a customer', line: '' }];
  return [
    ...ctx.tools.filter((t) => t.on && hit(t.name, t.job)).map((t) => ({ kind: 'tool', tool: t, title: t.name, line: t.job })),
    ...STEPS.filter((s) => hit(STEP[s])).map((type) => ({ kind: 'step', type, title: STEP[type], line: 'Choose a customer' })),
    ...(hit('Add a customer') ? [{ kind: 'add', title: 'Add a customer', line: '' }] : []),
    ...SETTINGS.filter(([id, name, job]) => (ctx.owner || id === 'look') && hit(name, job, 'settings')).map(([id, name, job]) => ({ kind: 'settings', id, title: name, line: `Settings. ${job}` })),
  ].slice(0, 7);
}

export function openFind(ctx, choose) {
  if (document.getElementById('find')) return;
  const back = document.activeElement, d = document.createElement('dialog');
  const label = choose ? `${choose.title}: which customer?` : 'Search';
  d.id = 'find';
  d.setAttribute('aria-label', label);
  d.innerHTML = `<input class="in" id="fq" role="combobox" aria-expanded="true" aria-controls="fl" aria-autocomplete="list" autocomplete="off" aria-label="${esc(label)}" placeholder="${choose ? esc(label) : 'Name, phone, area or tool'}"><ul id="fl" role="listbox" aria-label="Results"></ul><p class="s" role="status" id="fs"></p><p class="ft">Up and down to move, Enter to open, Esc to close</p>`;
  document.body.append(d);
  const input = d.querySelector('#fq'), list = d.querySelector('#fl'), status = d.querySelector('#fs');
  let rows = [], at = 0, found = [], waitingFor = false, seq = 0, timer, went = false;

  const draw = () => {
    const q = input.value.trim();
    rows = [
      ...found.map((c) => ({ kind: 'customer', c, title: c.name, line: [c.kind, c.area ?? c.city].filter(Boolean).join(', '), off: choose && c.never, never: c.never })),
      ...(choose ? [] : actions(q, ctx)),
    ];
    if (!choose && q.length >= 2 && !waitingFor && !found.length) rows.push({ kind: 'add', name: q, title: `Add "${q}" as a customer`, line: '' });
    at = Math.max(0, Math.min(at, rows.length - 1));
    list.innerHTML = rows.map((r, i) => `<li role="option" id="fo${i}" data-i="${i}" aria-selected="${i === at}"${r.off ? ' aria-disabled="true"' : ''}>`
      + (r.kind === 'tool' ? mod(r.tool.id) : `<span class="mod">${icon(r.kind === 'customer' ? 'Person' : r.kind === 'settings' ? 'Settings' : 'Add')}</span>`)
      + `<span class="g"><b class="cut">${esc(r.title)}</b><span class="s cut" style="display:block">${esc(r.line)}</span></span>${r.never ? chip('Never contact', 'late', 'Blocked') : ''}</li>`).join('');
    status.textContent = q.length < 2 ? (choose ? 'Type 2 letters or more.' : '') : waitingFor ? 'Looking' : found.length ? '' : 'Nobody by that name yet.';
    input.setAttribute('aria-activedescendant', rows.length ? 'fo' + at : '');
    list.querySelector('#fo' + at)?.scrollIntoView({ block: 'nearest' });
  };

  const pick = (r) => {
    if (!r || r.off) return;
    went = true; d.close(); d.remove();
    if (r.kind === 'customer') { if (choose) choose.pick(r.c); else ctx.go(`#customers/${Number(r.c.id)}`); }
    else if (r.kind === 'tool') { ctx.go(r.tool.old ? r.tool.href : '#' + r.tool.id); }
    else if (r.kind === 'step') openFind(ctx, { title: r.title, pick: (c) => openStep(ctx, c.id, r.type) });
    else if (r.kind === 'settings') ctx.go('#settings/' + r.id);
    else addCustomer(ctx, r.name ?? '');
  };

  input.oninput = () => {
    const q = input.value.trim(), mine = ++seq;
    clearTimeout(timer);
    at = 0; found = []; waitingFor = q.length >= 2; draw();
    if (waitingFor) timer = setTimeout(async () => {
      const data = await ctx.api('find?text=' + encodeURIComponent(q));
      if (mine !== seq) return; // an older answer
      found = data.customers ?? []; waitingFor = false; draw();
      if (data.error) status.textContent = data.error;
    }, 150);
  };
  d.onkeydown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (rows.length) at = (at + (e.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length; draw(); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(rows[at]); }
  };
  d.onclick = (e) => { const li = e.target.closest('li[data-i]'); if (li) pick(rows[li.dataset.i]); else if (e.target === d) d.close(); };
  d.addEventListener('close', () => { clearTimeout(timer); seq++; if (went) return; d.remove(); if (back?.isConnected) back.focus(); });
  d.showModal();
  draw();
}

const ADD = [['name', 'Business name'], ['phone', 'Phone number'], ['email', 'Email address'], ['person', 'Person to ask for'], ['kind', 'Kind of business'], ['area', 'Area'], ['website', 'Website']];

async function send(ctx, body) {
  const r = await ctx.api('customers', body);
  if (r.error) return r;
  const open = () => ctx.go(`#customers/${Number(r.id)}`);
  toast(r.said ?? 'Customer added', r.undo ? { undo: async () => { const u = await ctx.api('undo', { token: r.undo }); toast(u.error ?? u.said ?? 'Undone'); if (!r.existed && !u.error) ctx.go('#customers'); return ctx.refresh(); } } : {});
  setTimeout(open, 0); // after the dialog has closed
  return r;
}

function choose(ctx, body, matches) {
  ask({
    title: 'More than one customer matches', yes: 'Continue',
    body: field({ id: 'am', label: 'Which one is it?', options: [...matches.map((m) => [String(m.id), [m.name, m.area].filter(Boolean).join(', ')]), ['new', 'None of these']] }),
    onYes: async (form) => {
      const v = form.querySelector('#am').value;
      if (v !== 'new') { setTimeout(() => ctx.go(`#customers/${Number(v)}`), 0); return; }
      return (await send(ctx, { ...body, asNew: true })).error;
    },
  });
}

export function addCustomer(ctx, name = '') {
  const brands = ctx.brands.length > 1 ? field({ id: 'a-brand', label: 'Brand', value: String(ctx.brand || ctx.brands[0].id), options: ctx.brands.map((b) => [String(b.id), b.name]) }) : '';
  ask({
    title: 'Add a customer', yes: 'Add customer',
    body: ADD.map(([k, label]) => field({ id: 'a-' + k, label, value: k === 'name' ? name : '' })).join('') + brands,
    onYes: async (form) => {
      const body = Object.fromEntries(ADD.map(([k]) => [k, form.querySelector('#a-' + k).value.trim()]));
      ADD.forEach(([k]) => fieldError(form, 'a-' + k, ''));
      if (!body.name) { fieldError(form, 'a-name', 'Write the business name.'); return 'Nothing was added. See the marked box.'; }
      body.brandId = Number(form.querySelector('#a-brand')?.value ?? ctx.brands[0]?.id) || undefined;
      const r = await send(ctx, body);
      if (r.matches) { setTimeout(() => choose(ctx, body, r.matches), 0); return; }
      if (r.box) { fieldError(form, 'a-' + r.box, r.error); return 'Nothing was added. See the marked box.'; }
      return r.error;
    },
  });
}
