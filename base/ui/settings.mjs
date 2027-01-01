// Settings: the list on the left, one part on the right. A team member sees only Look.
import { esc, band, mod, own, btn, chip, row, field, fieldError, waiting, wrong, ask, toast, day, time, money, paiseOf } from './parts.mjs';
import { show as showAgents } from './agents.mjs';

export const LANG = { en: 'English', hi: 'Hindi', mr: 'Marathi' };
const PARTS = [['tools', 'Tools', 'Switch tools on and off'], ['agents', 'Agents', 'Claude works by itself'], ['brands', 'Brands', 'Names, cities, languages and prices'], ['people', 'People', 'Who can sign in'], ['never', 'Never contact', 'People no tool may reach'], ['connect', 'Connections', 'Mailbox and X'], ['backup', 'Backup', 'Copies on this PC'], ['look', 'Look', 'Light, dark and sign out']];

// ---------- what is shown (pure) ----------
// more: the tools' own parts, as [id, name, line, show]
export const partsFor = (owner, more = []) => owner ? [...PARTS, ...more] : PARTS.filter(p => p[0] === 'look');
// null: this person may not open that address
export function partFor(sub, owner, more = []) {
  const k = String(sub || '').split('/')[0];
  if (![...PARTS, ...more].some(p => p[0] === k)) return owner ? 'tools' : 'look';
  return partsFor(owner, more).some(p => p[0] === k) ? k : null;
}

// One screen that does not load has no part, and the rest of Settings still opens
export async function toolParts(tools, load = id => import(`/tools/${encodeURIComponent(id)}/screen.mjs`)) {
  const all = await Promise.all(tools.filter(t => t.on).map(async t => {
    try {
      const s = (await load(t.id)).default.settings;
      return s && [t.id, t.name, s.line, s.show];
    } catch (e) { console.error(e); return null; }
  }));
  return all.filter(Boolean);
}

export function toolRow(t) {
  const why = t.why ? `<span class="s">Couldn't start. Restart the app. If it happens again, send the reason below to whoever set it up.</span><details><summary>Reason</summary>${esc(t.why)}</details>` : '';
  const sw = `<label class="tog"><input type="checkbox" role="switch" data-tool="${esc(t.id)}" aria-label="${esc(t.name)}" ${t.on ? 'checked' : ''}></label>`;
  return `<div class="set" style="${own(t.id)}">${mod(t.id, 32, !t.on)}<div><b>${esc(t.name)}</b><span class="s">${esc(t.job)}</span>${why}</div>${sw}</div>`;
}
export const toolsHtml = (tools) => `<p class="s">Switching a tool off keeps everything it saved. Its open steps stay in Today as plain reminders.</p>${tools.map(toolRow).join('')}`;

export async function switchTool(input, ctx) {
  input.disabled = true;
  const r = await ctx.act('tools/' + input.dataset.tool, { on: input.checked });
  if (r.error) { input.checked = !input.checked; input.disabled = false; } else await ctx.reload();
}

export function brandFields(b) {
  const id = `b${Number(b.id)}`;
  return `${field({ id: id + '-name', label: 'Business name', value: b.name || '' })}${field({ id: id + '-city', label: 'City', value: b.city || '' })}<fieldset class="f" style="border:0;padding:0"><legend class="lab">Your customers speak</legend>${Object.entries(LANG).map(([k, v]) => `<label class="ck"><input type="checkbox" name="lang" value="${k}" ${(b.languages || []).includes(k) ? 'checked' : ''}>${v}</label>`).join('')}</fieldset>`;
}
export async function saveBrand(form, id, ctx) {
  const name = form.querySelector(`#b${id}-name`).value.trim();
  fieldError(form, `b${id}-name`, name ? '' : 'Write the name customers know.');
  if (!name) return false;
  const now = { name, city: form.querySelector(`#b${id}-city`).value.trim(), languages: [...form.querySelectorAll('[name=lang]:checked')].map(x => x.value) }, r = await ctx.api('brands/' + id, now);
  toast(r.error || r.said || 'Saved');
  if (r.error) return false;
  // only the words change, so what is typed for another brand stays
  Object.assign(ctx.brands.find(b => Number(b.id) === id) ?? {}, now);
  if (form.querySelector('h3')) form.querySelector('h3').textContent = name; // setup has the same boxes without it
  ctx.menu();
  return true;
}
// A price list. Items are never deleted, so an old quote can still say what it was
export function pricesHtml(brand, list) {
  const row = (p) => `<div class="set"><div class="g"><b>${esc(p.name)}</b><span class="s">${money(p.pricePaise)}, GST ${Number(p.taxRate)}%${p.sac ? `, SAC ${esc(p.sac)}` : ''}</span></div>${btn('Change', { a: 'price', v: `${Number(brand.id)}:${p.id}`, more: `aria-label="Change ${esc(p.name)}"` })}</div>`;
  const on = list.filter(p => p.on), off = list.filter(p => !p.on);
  return `<h3>Prices of ${esc(brand.name)}</h3><p class="s">All prices are before GST. Quoter fills them in.</p>${on.map(row).join('') || '<p class="s">No items yet.</p>'}${off.length ? `<h4>Not in use</h4>${off.map(row).join('')}` : ''}<p style="margin:12px 0 22px">${btn('Add an item', { a: 'price', v: `${Number(brand.id)}:` })}</p>`;
}
export const priceFields = (p, taxes) => field({ id: 'price-name', label: 'What is it?', value: p.name, more: 'maxlength="120" autocomplete="off"' }) + field({ id: 'price-price', label: 'Price before GST, in rupees', value: p.pricePaise ? money(p.pricePaise).slice(1) : '', more: 'inputmode="decimal" autocomplete="off"' })
  + field({ id: 'price-tax', label: 'GST', value: p.taxRate ?? '', options: [['', 'Choose'], ...taxes.map(t => [t, `${t}%`])] }) + field({ id: 'price-sac', label: 'SAC code, if you know it', value: p.sac, more: 'inputmode="numeric" autocomplete="off"' })
  + (p.id ? `<label class="ck"><input type="checkbox" id="price-on"${p.on ? ' checked' : ''}><span>In use</span></label>` : '');
export const brandsHtml = (brands) => `<p class="s">Customers are shared by all brands.</p>${brands.map(b => `<form novalidate data-brand="${Number(b.id)}"><h3>${esc(b.name)}</h3><p class="s">${Number(b.customers) || 0} ${b.customers === 1 ? 'customer' : 'customers'}</p>${brandFields(b)}<button type="submit" class="btn">Save</button></form>${b.quotes ? `<div id="prices-${Number(b.id)}"></div>` : ''}`).join('')}<p><a class="lnk" href="/settings/mailer">Sender, services and writing samples are in Mailer</a></p>`;

export const roleName = (role) => role === 'owner' ? 'Owner' : 'Team member';
export function peopleHtml(users, meId) {
  return users.map(u => {
    const me = u.id === meId, who = esc(u.name), id = Number(u.id), label = (t) => `style="margin-left:0" aria-label="${t}"`;
    return `<div class="set"><div><b>${who}${me ? ' (You)' : ''}</b><span class="s">${roleName(u.role)}. Username ${esc(u.username)}. Login ${u.active ? 'on' : 'off'}.${u.prospects ? ' Can open Prospector.' : ''}</span><div class="fl">${btn('Set new password', { a: 'password', v: id, more: label(`Set a new password for ${who}`) })}${me ? '' : btn(u.active ? 'Switch login off' : 'Switch login on', { a: 'active', v: id, more: label(`Switch the login of ${who} ${u.active ? 'off' : 'on'}`) })}${btn(u.prospects ? 'Take away Prospector' : 'Give Prospector', { a: 'prospects', v: id, more: label(`${u.prospects ? 'Take Prospector away from' : 'Give Prospector to'} ${who}`) })}</div></div></div>`;
  }).join('');
}
const PASSWORD = 'autocomplete="new-password" minlength="10"';
const addPersonHtml = () => `<h3>Add a person</h3><form novalidate data-form="person">${field({ id: 'p-name', label: 'Name', more: 'autocomplete="off"' })}${field({ id: 'p-role', label: 'Role', value: 'gtm_engineer', options: [['gtm_engineer', 'Team member'], ['owner', 'Owner']] })}${field({ id: 'p-user', label: 'Username', more: 'autocomplete="off" autocapitalize="none" spellcheck="false"' })}${field({ id: 'p-pass', label: 'Password', type: 'password', help: 'At least 10 characters.', more: PASSWORD })}<p class="err" data-wrong role="alert" hidden></p><button type="submit" class="btn go">Add person</button></form>`;
const TEAM = '<p class="s">A team member can find, call, write, make samples, prepare quotes and approve an email or a sample. They can\'t approve a quote, a report or a post, change prices or settings, manage people or backups, export, or allow a Never contact customer again. Prospector opens only for people you name, owners too.</p>';

export function neverHtml({ customers = [], others = [] }) {
  const why = (t) => t ? ` ${esc(t)}` : '';
  const c = customers.map(x => `<div class="set"><div><b><a class="lnk" href="/customers/${Number(x.id)}">${esc(x.name)}</a></b><span class="s">${x.area ? esc(x.area) + '. ' : ''}Since ${esc(day(x.at))}.${why(x.why)}</span></div>${btn('Allow again', { a: 'allow', v: Number(x.id), more: `aria-label="Allow ${esc(x.name)} again"` })}</div>`).join('');
  const o = others.map(x => `<div class="set"><div><b>${esc(x.value)}</b><span class="s">Since ${esc(day(x.at))}.${why(x.reason)}${x.fixed ? ' This can\'t be taken off.' : ''}</span></div>${x.fixed ? '' : btn('Remove', { a: 'remove', v: Number(x.id), more: `aria-label="Remove ${esc(x.value)}"` })}</div>`).join('');
  return `<h3>Customers</h3>${c || '<p class="s">No customer is on this list. To add one, open the customer and choose Never contact.</p>'}<h3>Other numbers and addresses</h3>${o || '<p class="s">None.</p>'}<h3>Add a phone or an email</h3><form novalidate data-form="dnc">${field({ id: 'n-phone', label: 'Phone', type: 'tel' })}${field({ id: 'n-email', label: 'Email', type: 'email' })}${field({ id: 'n-why', label: 'Why' })}<p class="err" data-wrong role="alert" hidden></p><button type="submit" class="btn">Add to Never contact</button></form>`;
}

export function connectHtml(tools) {
  const c = [['Mailbox', 'Mailer sends from your own address.', '/settings/mailer'], ['X', 'Poster needs this to post.', '/settings/poster']];
  if (tools.some(t => t.id === 'prospector')) c.push(['Prospector\'s mailbox', 'Prospector sends from its own address.', '/settings/prospector']);
  return c.map(([n, s, href]) => `<div class="set"><div><b>${n}</b><span class="s">${s}</span></div>${btn('Open settings', { href, more: `aria-label="Open settings for ${n}"` })}</div>`).join('');
}

export const stamp = (ts) => `${day(ts)}, ${time(ts)}`;
// one backup result in words. r: { ok, at, message } or nothing
export const backupLine = (r, good, none) => !r ? none : r.ok ? `${good} ${stamp(r.at)}.` : `${r.message || 'It did not work.'} Tried ${stamp(r.at)}.`;
export function backupHtml(s) {
  const bad = (r) => r && !r.ok ? ' class="lt"' : '';
  const list = (s.list || []).map((b, i) => `<div class="set"><div><b>${esc(/^\d{4}-\d\d-\d\d$/.test(b.day) ? day(Date.parse(b.day + 'T12:00:00+05:30')) : b.day)}${b.upgrade ? ', before an update' : ''}</b><span class="s"><code>${esc(b.command)}</code></span></div>${btn('Copy', { a: 'copy', v: i, more: `aria-label="Copy the command for ${esc(b.name)}"` })}</div>`).join('');
  return `<p${bad(s.first)}>${esc(backupLine(s.first, 'Last backup saved on this PC', 'No backup yet.'))}</p><p${bad(s.second)}>${esc(backupLine(s.second, 'Second copy saved', s.folder ? 'The second copy has not been saved yet.' : 'No second copy yet. If this PC breaks, what you saved here is lost.'))}</p><p>${btn('Back up now', { a: 'now', kind: 'go' })}</p>
<form novalidate data-form="folder">${field({ id: 'bk-folder', label: 'Folder for the second copy', value: s.folder || '', help: 'Backups hold contact details, so use a folder that isn\'t shared. Leave it empty to keep copies on this PC only.', more: 'placeholder="G:\\My Drive" spellcheck="false" autocomplete="off"' })}<p class="err" data-wrong role="alert" hidden></p><button type="submit" class="btn">Save folder</button></form>
<h3>Putting a backup back</h3><p class="s">Close the app and quit the Claude app. Then run the command in the app's folder. Emails and posts that were waiting ask for approval again. Nothing can be restored from this page.</p>${list || '<p class="s">No backups yet.</p>'}`;
}

export const lookHtml = (theme) => `<fieldset class="f" style="border:0;padding:0"><legend class="lab">Colours</legend>${[['', 'As this PC'], ['light', 'Light'], ['dark', 'Dark']].map(([v, t]) => `<label class="ck"><input type="radio" name="theme" value="${v}" ${(theme || '') === v ? 'checked' : ''}>${t}</label>`).join('')}</fieldset><p>${btn('Sign out', { a: 'signout' })}</p>`;

function setTheme(v) {
  const root = document.documentElement;
  if (v) { localStorage.setItem('theme', v); root.dataset.theme = v; } else { localStorage.removeItem('theme'); delete root.dataset.theme; }
}

const showError = (form, text) => { const p = form.querySelector('[data-wrong]'); p.textContent = text || ''; p.hidden = !text; };

// ---------- the page ----------
export async function show(el, sub, ctx) {
  const more = await toolParts(ctx.tools);
  if (!el.isConnected) return;
  const part = partFor(sub, ctx.owner, more), name = [...PARTS, ...more].find(p => p[0] === part)?.[1], title = esc(name || 'Settings');
  ctx.title(sub && name ? `${name}, Settings` : 'Settings');
  el.innerHTML = `<div class="page fixed">${band({ tool: 'socket', name: 'Settings', low: true })}<div class="day ${sub ? 'open' : ''}"><section class="card list">${partsFor(ctx.owner, more).map(([id, t, line]) => row({ href: '/settings/' + id, title: t, line, current: id === part })).join('')}</section><section class="card work" aria-label="${title}">${btn('Back to the list', { href: '/settings', kind: 'bk' })}<h2 tabindex="-1">${title}</h2><div class="bod"></div></section></div></div>`;
  const root = el.querySelector('.day'), box = root.querySelector('.bod');
  if (!part) { box.innerHTML = '<p>Only the owner can open this.</p>'; return; }
  // a tool's part handles its own clicks and forms, so none of the listeners below may hear them
  const mine = part === 'agents' ? [, , , showAgents] : more.find(p => p[0] === part);
  if (mine) {
    try {
      await mine[3](box, ctx);
    } catch (e) {
      console.error(e);
      box.innerHTML = wrong('This part did not open.');
      box.querySelector('[data-a="again"]').onclick = () => ctx.refresh();
    }
    return;
  }

  // everything is drawn inside root, so a later page drops these listeners with it
  let data, users;
  const load = async (path) => {
    const stop = waiting(box), r = await ctx.api(path);
    stop();
    if (r.error) box.innerHTML = wrong(r.error);
    return r.error ? null : r;
  };
  async function draw() {
    if (part === 'tools') box.innerHTML = toolsHtml(ctx.tools);
    else if (part === 'brands') { box.innerHTML = brandsHtml(ctx.brands); await Promise.all(ctx.brands.filter(b => b.quotes).map(async b => showPrices(b, await ctx.api(`brands/${Number(b.id)}/prices`)))); }
    else if (part === 'connect') box.innerHTML = connectHtml(ctx.tools);
    else if (part === 'look') box.innerHTML = lookHtml(localStorage.getItem('theme'));
    else if (part === 'people') { const r = await load('/api/outreach/users'); if (r) { users = r.users; box.innerHTML = TEAM + peopleHtml(users, ctx.user.id) + addPersonHtml(); } }
    else if (part === 'never') { data = await load('never'); if (data) box.innerHTML = neverHtml(data); }
    else if (part === 'backup') { data = await load('/api/backup'); if (data) box.innerHTML = backupHtml(data); }
  }

  const lists = {}; // the price list of each brand, by its id
  function showPrices(b, r) {
    const at = root.querySelector(`#prices-${Number(b.id)}`);
    if (!r.error) lists[b.id] = { taxes: lists[b.id]?.taxes, ...r };
    if (at) at.innerHTML = r.error ? wrong(r.error) : pricesHtml(b, r.prices);
  }
  function price(v) {
    const [brandId, id] = v.split(':'), b = ctx.brands.find(x => String(x.id) === brandId), { prices, taxes } = lists[brandId], p = prices.find(x => x.id === id) ?? { on: true };
    ask({ title: p.id ? `Change ${p.name}` : 'Add an item', body: priceFields(p, taxes), yes: p.id ? 'Save' : 'Add', onYes: async (form) => {
      const get = (x) => form.querySelector(`#price-${x}`).value, tax = get('tax'), boxes = ['name', 'price', 'tax', 'sac'];
      const r = await ctx.api(`brands/${Number(b.id)}/prices`, { id: p.id, name: get('name'), pricePaise: paiseOf(get('price')), taxRate: tax === '' ? null : Number(tax), sac: get('sac'), on: p.id ? form.querySelector('#price-on').checked : true });
      for (const x of boxes) fieldError(form, `price-${x}`, '');
      if (r.error && !boxes.includes(r.box)) return r.error;
      if (r.error) { fieldError(form, `price-${r.box}`, r.error); return true; }
      showPrices(b, r); toast(p.id ? 'Saved' : 'Added');
    } });
  }

  const change = async (id, body) => ctx.api('/api/outreach/users/' + id, body);
  async function click(a, v) {
    if (a === 'again') return draw();
    if (a === 'price') return price(v);
    if (a === 'signout') { await ctx.api('/api/logout', {}); location.href = '/'; return; }
    if (a === 'now') { const r = await ctx.api('/api/backup/now', {}); if (r.error) return toast(r.error); await draw(); return toast(r.first?.ok === false || r.second?.ok === false ? 'Backup problem. See the words on this page.' : 'Backed up'); }
    if (a === 'copy') { try { await navigator.clipboard.writeText(data.list[v].command); toast('Copied'); } catch { toast('Not copied. Select the command and copy it.'); } return; }
    if (a === 'allow') {
      const c = data.customers.find(x => String(x.id) === v);
      return ask({ title: `Allow ${c.name} again?`, body: '<p>Tools may call, email and remind them again.</p>', yes: 'Allow again', onYes: async () => { const r = await ctx.act(`customers/${Number(v)}/allow`, {}); if (r.error) return r.error; } });
    }
    if (a === 'remove') {
      const x = data.others.find(o => String(o.id) === v);
      return ask({ title: `Take ${x.value} off the list?`, body: '<p>Tools may contact them again.</p>', yes: 'Remove', kind: 'bad', onYes: async () => { const r = await ctx.api('/api/outreach/dnc/' + Number(v), undefined, 'DELETE'); if (r.error) return r.error; await draw(); toast('Removed'); } });
    }
    const u = users?.find(x => String(x.id) === v);
    if (!u) return;
    const me = u.id === ctx.user.id;
    if (a === 'password') return ask({ title: `Set a new password for ${u.name}`, body: field({ id: 'pw', label: 'New password', type: 'password', help: me ? 'At least 10 characters. You will sign in again.' : 'At least 10 characters. They will be signed out.', more: PASSWORD }), yes: 'Save password', onYes: async (form) => { const r = await change(u.id, { password: form.querySelector('#pw').value }); if (r.error) return r.error; if (me) location.reload(); else toast('Password saved'); } });
    if (a === 'active') {
      const save = async () => { const r = await change(u.id, { active: !u.active }); if (r.error) return r.error; await draw(); toast(u.active ? 'Login switched off' : 'Login switched on'); };
      if (u.active) return ask({ title: `Switch off the login for ${u.name}?`, body: '<p>They will be signed out now.</p>', yes: 'Switch login off', kind: 'bad', onYes: save });
      const error = await save(); if (error) toast(error);
    }
    if (a === 'prospects') { const r = await change(u.id, { prospects: !u.prospects }); if (r.error) return toast(r.error); if (me) await ctx.reload(); else await draw(); toast(u.prospects ? 'Prospector taken away' : 'Prospector given'); }
  }
  // the cursor goes back to the button, or to the title when the button is gone
  const found = (b) => { if (document.activeElement === document.body) (b.isConnected ? b : document.querySelector('#app .work h2'))?.focus({ preventScroll: true }); };
  root.onclick = async (e) => {
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled) return;
    b.disabled = true; // a second click does nothing
    try { await click(b.dataset.a, b.dataset.v); } finally { b.disabled = false; found(b); }
  };
  root.onchange = (e) => {
    if (e.target.dataset.tool) switchTool(e.target, ctx);
    else if (e.target.name === 'theme') setTheme(e.target.value);
  };
  root.onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target, send = form.querySelector('[type=submit]'), get = (id) => form.querySelector('#' + id).value.trim();
    if (send.disabled) return;
    send.disabled = true;
    try {
      if (form.dataset.brand) await saveBrand(form, Number(form.dataset.brand), ctx);
      else if (form.dataset.form === 'person') {
        const r = await ctx.api('/api/outreach/users', { name: get('p-name'), username: get('p-user'), password: form.querySelector('#p-pass').value, role: get('p-role') });
        if (r.error) showError(form, r.error); else { await draw(); toast('Added. Give them the username and password in person.'); }
      } else if (form.dataset.form === 'dnc') {
        const phone = get('n-phone'), email = get('n-email');
        const r = phone || email ? await ctx.api('/api/outreach/dnc', { phone, email, reason: get('n-why') }) : { error: 'Enter a phone number or an email.' };
        if (r.error) showError(form, r.error); else { await draw(); toast('Added to Never contact'); }
      } else if (form.dataset.form === 'folder') {
        const r = await ctx.api('/api/backup/folder', { folder: get('bk-folder') });
        if (r.error) showError(form, r.error); else { await draw(); toast(r.second?.ok === false ? 'Folder saved, but the copy did not work.' : get('bk-folder') ? 'Folder saved and backed up' : 'Second copy switched off'); }
      }
    } finally { send.disabled = false; found(send); }
  };
  await draw();
}
