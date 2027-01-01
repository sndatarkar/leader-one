// The base's own addresses, /api/base/...: Today, Customers, Search, Settings. Each says who may use it, and base/tools.mjs
// checks that, as it does for a tool. What each one takes and gives is in docs/superpowers/plans/2026-12-29-step-5-new-frame.md
import { closedTo } from './access.mjs';
import { STATUSES } from './customers.mjs';
import { listDnc } from './dnc.mjs';
import { list, page } from './list.mjs';
import { NAME } from './name.mjs';
import { KINDS, WHEN } from './next.mjs';
import { startOfIndiaDay } from './policy.mjs';
import { ask } from './together.mjs';
import { stands } from './undo.mjs';

const DAY = 86_400_000, bad = (error) => ({ error }), DETAILS = ['name', 'kind', 'area', 'address', 'city', 'state', 'website', 'language', 'gstin', 'billingAddress', 'phone', 'whatsapp', 'email', 'person'];

// tools: { menu(user), able(id), today(user), notes(user), running(user), switchTool(user, id, on), agents: see makeAgents }
export function baseRoutes(b, tools) {
  const brandOk = (id) => id == null || (['number', 'string'].includes(typeof id) && !!ask(b, 'SELECT 1 FROM brands WHERE id=?').get(Number(id) || 0)), odd = (body) => DETAILS.some(k => body[k] != null && typeof body[k] !== 'string'), text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const undoable = (user, said, work) => { const r = b.undo.around(user, () => { const x = work(); return x?.error ? x : { ok: true, said, ...x }; }); return r.error ? r : { ...r, said }; };
  const time = (dueAt, when) => (!Number.isFinite(dueAt) || dueAt > b.now() + 3 * 366 * DAY || !WHEN.includes(when) ? bad('Choose a day and a time.') : dueAt < startOfIndiaDay(b.now()) ? bad('Choose today or a later day.') : null);
  const step = (id, user) => { const s = b.next.get(id, user); return s ? null : bad("Can't find that step."); };
  const team = (method, path, run) => ({ method, path, who: 'team', run }), owner = (method, path, run) => ({ method, path, who: 'owner', run });
  // What a run held. The name is looked up now, by the step the work is about, and only what this person may see
  const held = ({ ref, ...x }, user) => { const [, type, id] = ref.match(/^([a-z_]+):(\d+)$/) ?? [], s = id && Object.hasOwn(KINDS, type) ? b.next.get(id, user) : null, c = s?.customerId ? b.customers.get(s.customerId, user) : null; return { ...x, name: c?.name ?? null, customerId: c?.id ?? null }; }, { agents } = tools;
  return [
    team('GET', '/start', ({ user }) => {
      const all = list(b, user), count = (id) => all.filter(c => c.brands[id]).length;
      return { name: NAME, user: { id: user.id, name: user.name, role: user.role }, brands: b.brands.all().map(x => ({ id: x.id, name: x.name, city: x.city ?? '', quotes: !!x.quotes, languages: x.languages ?? [], calls: !!x.calls, quotes: !!x.quotes, customers: count(x.id) })), tools: tools.menu(user), doubles: b.customers.same(user).length };
    }),
    team('GET', '/today', ({ user }) => ({ now: b.now(), jobs: tools.today(user), notes: tools.notes(user) })),
    team('GET', '/running', ({ user }) => ({ rows: tools.running(user) })),
    // How often each thing happened today, for Today. Only numbers: no name, and no money
    team('GET', '/done-today', ({ user, query }) => { const brandId = query.brand || null; return brandOk(brandId) ? { done: Object.fromEntries(Object.entries(b.history.count({ from: startOfIndiaDay(b.now()), to: b.now() + 1, brandId: brandId && Number(brandId), user })).map(([what, x]) => [what, x.n])) } : bad('Choose a brand.'); }),

    team('GET', '/customers', ({ user }) => ({ now: b.now(), customers: list(b, user), doubles: b.customers.same(user).length })),
    team('GET', '/customers/:id', ({ user, params }) => page(b, params.id, user, tools.able) ?? bad("Can't find that customer.")),
    team('GET', '/find', ({ user, query }) => ({ customers: b.customers.find(query.text ?? '', user) })),
    team('POST', '/customers', ({ user, body }) => {
      if (!brandOk(body.brandId)) return bad('Choose a brand.'); if (odd(body)) return bad('Write the details as words.'); let no;
      if (text(body.person, 80) && ![body.phone, body.whatsapp, body.email].some(x => text(x, 300))) return { ...bad('Add their phone number or email too. The name is saved with it.'), box: 'person' };
      const r = b.undo.around(user, () => { const x = b.customers.add({ ...Object.fromEntries(DETAILS.map(k => [k, body[k]])), brandId: body.brandId == null ? null : Number(body.brandId), asNew: body.asNew === true, tool: 'base', user }); if (x.error) no = x; return x; });
      return no ?? { ok: true, ...r, said: r.existed ? `${b.customers.get(r.id, user)?.name ?? 'This customer'} is here already. Anything new was added to them.` : 'Customer added' };
    }),
    team('POST', '/customers/:id/change', ({ user, params, body }) => {
      const other = Object.keys(body).find(k => !DETAILS.includes(k)); if (other || !Object.keys(body).length) return bad('Nothing to save.'); if (odd(body)) return bad('Write the details as words.');
      return undoable(user, 'Details saved', () => b.customers.change(params.id, body, user));
    }),
    team('POST', '/customers/:id/note', ({ user, params, body }) => {
      const words = text(body.text, 5000); if (!words) return bad('Write something first.'); if (!brandOk(body.brandId)) return bad('Choose a brand.');
      const c = b.customers.get(params.id, user); if (!c) return bad("Can't find that customer.");
      return undoable(user, 'Note saved', () => b.history.add({ customerId: c.id, brandId: body.brandId == null ? null : Number(body.brandId), tool: c.tool === 'prospector' ? c.tool : 'base', what: 'note', text: words, user })); // about someone only Prospector knows: only its people read it
    }),
    team('POST', '/customers/:id/status', ({ user, params, body }) => {
      if (!STATUSES.slice(3).includes(body.status)) return bad('Choose Interested, Client or Lost.'); if (body.brandId == null || !brandOk(body.brandId)) return bad('Choose a brand.');
      return undoable(user, { interested: 'Interested saved', client: 'Now a client', lost: 'Lost saved' }[body.status], () => {
        const r = b.customers.setStatus(params.id, Number(body.brandId), body.status, user); if (r.error || r.changed) return r;
        return bad(r.status === 'client' ? 'They are a client already.' : `They are marked ${r.status[0].toUpperCase() + r.status.slice(1)} already.`);
      });
    }),
    team('POST', '/customers/:id/stop-emails', ({ user, params, body }) => (body.brandId == null || !brandOk(body.brandId) ? bad('Choose a brand.') : undoable(user, 'No more emails go out by themselves', () => b.customers.stopEmails(params.id, Number(body.brandId), text(body.why, 200), user)))),
    team('POST', '/customers/:id/never', ({ user, params, body }) => {
      const c = b.customers.get(params.id, user); if (!c) return bad("Can't find that customer."); if (c.never) { stands(b, c.ids, user); return bad('They are on the Never contact list already.'); }
      return undoable(user, 'Never contact saved for every tool', () => b.dnc.block(params.id, text(body.why, 200) || 'Never contact', user));
    }),
    owner('POST', '/customers/:id/allow', ({ user, params }) => undoable(user, 'May be contacted again', () => {
      const r = b.dnc.allow(params.id, user), c = !r.error && b.customers.get(params.id, user); if (c) b.history.add({ customerId: c.id, tool: c.tool === 'prospector' ? c.tool : 'base', what: 'note', text: 'May be contacted again', user }); return r;
    })),
    team('POST', '/customers/:id/step', ({ user, params, body }) => {
      const { type, brandId = null, dueAt = b.now(), when = 'day' } = body; if (typeof type !== 'string' || !Object.hasOwn(KINDS, type) || ['idea', 'invoice'].includes(type)) return bad('Choose what to do.');
      if (!brandOk(brandId)) return bad('Choose a brand.'); const no = time(dueAt, when); if (no) return no; const why = text(body.why, 200);
      return undoable(user, tools.able(KINDS[type]) ? 'Saved for ' + tools.nameOf(KINDS[type]) : 'Saved as a reminder in Today', () => b.next.add({ type, customerId: Number(params.id), brandId: brandId == null ? null : Number(brandId), dueAt, when, line: why || null, note: text(body.note, 2000) || null, fill: why ? { why } : {}, user }));
    }),
    team('POST', '/customers/:id/separate', ({ user, params }) => undoable(user, 'Separated', () => b.customers.separate(params.id, user))),
    team('POST', '/contacts/:id/wrong', ({ user, params }) => undoable(user, 'Marked as wrong', () => b.customers.wrongContact(params.id, user))),
    team('POST', '/steps/:id/done', ({ user, params, body }) => step(params.id, user) ?? undoable(user, 'Done', () => b.next.done(params.id, text(body.how, 200) || 'done', user))),
    team('POST', '/steps/:id/move', ({ user, params, body }) => step(params.id, user) ?? time(body.dueAt, body.when) ?? undoable(user, 'Moved', () => b.next.move(params.id, body.dueAt, body.when, user))),
    team('GET', '/doubles', ({ user }) => ({ pairs: b.customers.same(user) })),
    team('POST', '/join', ({ user, body }) => undoable(user, 'Joined', () => b.customers.join(Number(body.keep), Number(body.other), user))),
    team('POST', '/apart', ({ user, body }) => undoable(user, 'Saved as two customers', () => b.customers.apart(Number(body.a), Number(body.b), user))),
    team('POST', '/undo', ({ user, body }) => b.undo.back(body.token, user)),

    owner('GET', '/brands/:id/prices', ({ params }) => b.brands.prices(params.id)),
    owner('POST', '/brands/:id/prices', ({ user, params, body }) => b.brands.setPrice(params.id, body, user)),
    owner('POST', '/brands/:id', ({ user, params, body }) => b.brands.change(params.id, body, user)),
    owner('POST', '/tools/:id', ({ user, params, body }) => {
      if (typeof body.on !== 'boolean') return bad('Say on or off.'); const r = tools.switchTool(user, params.id, body.on);
      return r.error ? r : { ok: true, said: `${tools.nameOf(params.id)} is ${body.on ? 'on' : 'off'}` };
    }),
    owner('GET', '/agents', ({ user }) => agents.list(user)),
    owner('GET', '/agents/runs/:id', ({ user, params }) => { const r = agents.run(params.id, user); return r.error ? r : { ...r, things: r.things.map(x => held(x, user)) }; }),
    owner('POST', '/agents/stop', ({ user }) => agents.stop(user)),
    owner('POST', '/agents/pause-all', ({ user }) => agents.pauseAll(user)),
    owner('POST', '/agents/look-again', ({ user }) => agents.lookAgain(user)),
    owner('POST', '/agents/:tool/on', ({ user, params, body }) => (typeof body.on === 'boolean' ? agents.turn(params.tool, body, user) : bad('Say on or off.'))),
    owner('POST', '/agents/:tool/settings', ({ user, params, body }) => agents.settings(params.tool, body, user)),
    owner('POST', '/agents/:tool/run', ({ user, params }) => agents.runNow(params.tool, user)),
    owner('POST', '/agents/:tool/pause', ({ user, params }) => agents.pause(params.tool, user)),
    owner('POST', '/agents/:tool/resume', ({ user, params }) => agents.resume(params.tool, user)),
    owner('GET', '/never', ({ user }) => {
      const hidden = closedTo(b.db, user).includes('prospector'), why = ask(b, `SELECT h.text, h.at FROM history h WHERE h.what='never' AND h.undone_at IS NULL AND (?2=0 OR h.tool<>'prospector') AND h.customer_id IN (SELECT id FROM customers WHERE id=?1 OR joined_to=?1) ORDER BY h.at DESC LIMIT 1`);
      const customers = list(b, user).filter(c => c.never).map(c => { const h = why.get(c.id, hidden ? 1 : 0); return { id: c.id, name: c.name, area: c.area, at: h?.at ?? ask(b, 'SELECT never_at t FROM customers WHERE id=?').get(c.id).t, why: h?.text ?? null }; });
      const theirs = new Set(customers.flatMap(c => b.customers.get(c.id, user).contacts.map(x => x.value)).map(v => (v.includes('@') ? v.toLowerCase() : v.replace(/\D/g, '').slice(-10))));
      const others = listDnc(b).filter(d => !theirs.has(d.email ?? d.phone) && !(hidden && !d.email && !d.phone)).map(d => ({ id: d.id, value: d.email ?? d.phone ?? d.domain ?? 'Someone whose details were deleted', reason: d.reason, at: d.ts, fixed: !!(d.domain || d.email_hash) }));
      return { customers, others };
    }),
  ];
}
