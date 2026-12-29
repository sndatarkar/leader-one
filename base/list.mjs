// The Customers screen: everyone this person may see, one line each, with the last thing and the next step.
import { closedTo } from './access.mjs';
import { get } from './customers.mjs';
import { of, reached } from './history.mjs';
import { foundAt, oldLast } from './old-work.mjs';
import { ask } from './together.mjs';

const CLOSED = '(SELECT value FROM json_each(?1))', byName = new Intl.Collator('en', { sensitivity: 'base' }), TALKED = ['reply', 'interested', 'quote_yes', 'quote_no', 'paid', 'client'];

export function list(b, user) {
  const closed = JSON.stringify(closedTo(b.db, user)), out = new Map(), rootOf = new Map();
  for (const c of ask(b, `SELECT id, joined_to, name, kind, area, city, never_at FROM customers WHERE tool NOT IN ${CLOSED} ORDER BY joined_to IS NOT NULL, id`).all(closed)) {
    const root = c.joined_to ?? c.id, had = out.get(root); rootOf.set(c.id, root);
    if (had) { for (const k of ['kind', 'area', 'city']) had[k] ??= c[k]; had.never ||= !!c.never_at; continue; }
    out.set(root, { id: root, name: c.name, kind: c.kind, area: c.area, city: c.city, never: !!c.never_at, phone: false, email: false, brands: {}, last: null, next: null });
  }
  const at = (id) => out.get(rootOf.get(id));
  for (const x of ask(b, `SELECT DISTINCT customer_id id, kind FROM customer_contacts WHERE wrong_at IS NULL AND tool NOT IN ${CLOSED}`).all(closed)) { const c = at(x.id); if (c) c[x.kind === 'email' ? 'email' : 'phone'] = true; }
  for (const x of ask(b, 'SELECT customer_id id, brand_id, status FROM customer_brands ORDER BY changed_at, customer_id').all()) { const c = at(x.id); if (c) c.brands[x.brand_id] = x.status; } // the newest is read last
  for (const x of [...ask(b, `SELECT customer_id id, what, MAX(at) at FROM history WHERE undone_at IS NULL AND test=0 AND what<>'never' AND customer_id IS NOT NULL AND tool NOT IN ${CLOSED} GROUP BY customer_id`).all(closed), ...oldLast(b)]) { const c = at(x.id); if (c && x.at > (c.last?.at ?? 0)) c.last = { what: x.what, at: x.at }; }
  for (const s of b.next.open({ user })) { const c = s.customerId && at(s.customerId); if (c && !c.next && !c.never) c.next = { id: s.id, type: s.type, tool: s.tool, line: s.line, dueAt: s.dueAt, when: s.when }; } // sooner ones come first
  return [...out.values()].sort((x, y) => byName.compare(x.name, y.name));
}

// One customer with everything that happened, how far they are, and what can be done next. able: the tools that work now
export function page(b, id, user, able = () => false) {
  const customer = get(b, id, user); if (!customer) return null;
  const history = of(b, id, user), real = history.filter(h => !h.test), ids = new Set(customer.ids), brands = b.brands.all();
  const steps = b.next.open({ user }).filter(s => ids.has(s.customerId)).map(s => ({ ...s, reminder: !able(s.tool) }));
  const first = (test) => real.filter(test).reduce((a, h) => (a === null || h.at < a ? h.at : a), null), all = Object.values(customer.brands), is = (...s) => all.some(x => s.includes(x.status));
  // a status can say more than the history does, for what happened before the history began. Then the day isn't known
  const marks = [[customer.tool === 'prospector' ? 'prospector' : 'leader', 'Found', foundAt(b, customer.ids) ?? customer.addedAt, true],
    ['mailer', 'Wrote', first(h => h.what === 'email_sent'), all.some(x => x.wrote) || is('contacted')], ['caller', 'Talked', first(h => TALKED.includes(h.what) || h.said != null || reached(h)), all.some(x => x.talked)],
    ['maker', 'Sample sent', first(h => h.what === 'sample_sent')], ['quoter', 'Quote', first(h => h.what === 'quote_sent')], ['reporter', 'Client', first(h => h.what === 'client'), is('client')]].map(([tool, name, at, yes]) => ({ tool, name, at, done: at != null || !!yes }));
  const furthest = marks.findLastIndex(m => m.done), wire = marks.map((m, i) => ({ ...m, skipped: !m.done && i < furthest }));
  return { customer, history, steps, wire, can: customer.never ? [] : can(b, customer, brands, able) };
}
// The next steps that are possible, in the one order they always have. The brand they are with already, otherwise every brand
function can(b, c, brands, able) {
  const has = (...kinds) => c.contacts.some(x => !x.wrong && kinds.includes(x.kind)), out = [];
  const known = new Set(ask(b, 'SELECT DISTINCT brand_id id FROM customer_brands WHERE customer_id IN (SELECT value FROM json_each(?))').all(JSON.stringify(c.ids)).map(r => r.id)), mine = known.size ? brands.filter(x => known.has(x.id)) : brands;
  const add = (type, tool, ok) => { for (const x of mine) if (ok(x)) out.push({ type, tool, brandId: x.id, ...(type === 'call' && !c.brands[x.id].talked && { why: true }), ...(!able(tool) && { reminder: true }) }); };
  if (has('phone', 'whatsapp')) add('call', 'caller', x => x.calls && c.brands[x.id].status !== 'lost');
  if (has('email')) add('email', 'mailer', () => true);
  add('sample', 'maker', x => x.quotes); add('quote', 'quoter', x => x.quotes); // websites are for the brand that sells them
  add('report', 'reporter', x => c.brands[x.id].status === 'client');
  return out;
}
