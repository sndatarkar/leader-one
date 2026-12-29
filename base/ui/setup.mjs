// First-time setup at #setup: four steps, owner only. Everything here can be changed later in Settings.
import { esc, socket, btn, empty } from './parts.mjs';
import { toolRow, connectHtml, brandFields, saveBrand, switchTool } from './settings.mjs';

const STEPS = [['Your business', 'You can change all of this later.'], ['Your tools', 'Switch off what you don’t need. It comes back when you switch it on.'], ['Connect', 'You can work without these. Connect them now or later.'], ['First customers', 'Everything is ready. Who do you want to reach?']];
let step = 1; // kept while the page redraws

export function firstCustomers(tools) {
  const link = (id, text) => { const t = tools.find(x => x.id === id && x.on !== false); return t ? btn(text, { href: t.href || '#' + t.id }) : ''; };
  return `<div class="fl">${link('leader', 'Find businesses')}${link('prospector', 'Bring a list')}${btn('Add a customer', { a: 'add' })}</div><p>${btn('Go to Today', { a: 'today', kind: 'quiet' })}</p>`;
}

export function stepHtml(n, ctx) {
  const move = `<div class="fl">${btn('Next', { a: 'next', kind: 'go' })}${btn('Back', { a: 'back' })}</div>`;
  const body = n === 1 ? `<form novalidate>${brandFields(ctx.brands[0] || { id: 1, languages: ['en'] })}<button type="submit" class="btn go">Next</button></form>`
    : n === 2 ? ctx.tools.map(toolRow).join('') + move
      : n === 3 ? connectHtml(ctx.tools) + '<p class="s">Later is fine.</p>' + move
        : firstCustomers(ctx.tools) + `<p>${btn('Back', { a: 'back' })}</p>`;
  const [head, line] = STEPS[n - 1];
  return `<div class="setup"><div>${socket(64, n === 4 ? 'done' : 'hello')}<h1 tabindex="-1">${n === 1 ? `Hello. Let’s set up ${esc(ctx.name)}` : head}</h1><p class="s">Step ${n} of 4. ${line}</p><div class="bar" aria-hidden="true">${[1, 2, 3, 4].map(i => `<i class="${i <= n ? 'y' : ''}"></i>`).join('')}</div><div class="bod">${body}</div></div></div>`;
}

export async function show(el, sub, ctx) {
  ctx.title('Set up');
  if (!ctx.owner) { el.innerHTML = empty('off', 'Only the owner can open this', 'Ask the owner to set up the business.'); return; }
  el.innerHTML = stepHtml(step, ctx);
  const root = el.firstElementChild;
  const to = (n) => { step = n; show(el, sub, ctx).then(() => el.querySelector('h1')?.focus()); };
  root.onclick = async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'next') to(step + 1);
    else if (a === 'back') to(step - 1);
    else if (a === 'today') { step = 1; ctx.go('#today'); }
    else if (a === 'add') (await import('./find.mjs')).addCustomer(ctx);
  };
  root.onchange = (e) => { if (e.target.dataset.tool) switchTool(e.target, ctx); };
  root.onsubmit = async (e) => {
    e.preventDefault();
    const send = e.target.querySelector('[type=submit]');
    if (send.disabled) return;
    send.disabled = true;
    if (await saveBrand(e.target, Number(ctx.brands[0]?.id ?? 1), ctx)) { step = 2; await ctx.reload(); document.querySelector('#app h1')?.focus(); } else send.disabled = false;
  };
}
