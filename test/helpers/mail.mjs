// Mailer and the base's sender on an empty database: an invented mailbox, a clock you can move, and nothing that reaches the internet.
import { allTools, makeTools } from '../../base/tools.mjs';
import { makeOffice, RAJ } from './base.mjs';

const { found } = await allTools(), MIN = 60_000;
export const MONDAY = Date.parse('2026-12-21T10:30+05:30'), IDENTITY = { senderName: 'Asha', legalName: 'Sample Media', address: '1 Sample Road, Nagpur', signature: 'Asha' };

export function mailOffice({ live = true, only = found.filter(f => f.id === 'mailer'), outside = {} } = {}) {
  const w = makeOffice(); w.clock.t = MONDAY; const said = [];
  // before: runs at the moment an email leaves. inbox: what is read next
  const box = { ready: true, domain: 'media.example', address: 'hello@media.example', out: [], inSent: new Set(), errors: [], inbox: [], before: null,
    async send(m) { await box.before?.(m); const e = box.errors.shift(); if (e) throw Object.assign(new Error(e.message ?? 'x'), e); box.out.push(m); box.inSent.add(m.messageId); },
    async findSent(id) { return box.inSent.has(id); }, async fetchNew() { return { messages: box.inbox.splice(0), state: { n: 1 }, more: false }; },
    async check() { const ok = { ok: true, detail: 'Fine.' }; return { smtp: ok, imap: ok, spf: ok, dkim: ok, dmarc: ok }; } };
  const resolver = { resolveMx: async () => [{ exchange: 'mx.example', priority: 1 }], resolve4: async () => [], resolve6: async () => [] };
  // the app, started: again after a pulled plug
  const start = () => { const tools = makeTools({ O: w.O, found: only, now: w.clock.now, outside: { mailer: box, resolver, readSite: async () => '', ...outside }, log: (...a) => said.push(a.join(' ')) }); return { tools, b: tools.base }; };
  const { b, tools } = start(); w.O.setSetting('sending', { live, liveSince: live ? MONDAY : null, testAddress: 'owner@media.example' }); w.O.setSetting('identity', IDENTITY); w.O.setSetting('inbox', { lastOkAt: MONDAY });
  const ask = async (as, method, p, body = {}) => { const r = await tools.answer(as, method, new URL('http://localhost/api/mailer' + p), async () => JSON.stringify(body)); return { code: r.code, ...r.data }; };
  const get = (p, as = w.gita) => ask(as, 'GET', p), // an approval sends the words that stand on the page, with the address, so without others it gets those of the draft
    onPage = (p) => { const [, list, id] = /^\/emails\/([md])(\d+)\/approve$/.exec(p) ?? [], m = list && w.db.prepare(list === 'm' ? 'SELECT to_email "to", subject, body FROM messages WHERE id=?' : 'SELECT contact_id contactId, subject, body FROM mailer_drafts WHERE id=?').get(id); return { ...m }; }, post = (p, body, as = w.gita) => ask(as, 'POST', p, { ...onPage(p), ...body }), undo = (r, as = w.gita) => b.undo.back(r.undo, as);
  const go = async (n = 1, gap = 10 * MIN) => { for (let i = 0; i < n; i++) { await b.email.run(); w.clock.add(gap); } }; // the app does this once a minute
  let n = 0; const person = (d = {}) => { n++; return w.add({ name: `Sample Studio ${n}`, phone: `90000 ${30000 + n}`, email: `studio${n}@sample${n}.example`, ...d }).id; };
  const contact = (id) => w.db.prepare(`SELECT id FROM customer_contacts WHERE customer_id=? AND kind='email'`).get(id).id;
  let q = 0; const queue = (id, d = {}) => b.email.queue({ tool: 'quoter', ref: `q${++q}`, customerId: id, contactId: contact(id), brandId: RAJ, subject: 'Your quote', body: 'Hello, here it is.', approvedBy: w.gita, ...d });
  const draft = (d = {}) => { const key = w.lead(d); return { key, id: Number(w.db.prepare(`INSERT INTO messages (lead_key,kind,to_email,subject,body,status) VALUES (?,'first',(SELECT email FROM gmaps_leads WHERE key=?),'A website for you','Hello, I saw your page.','draft')`).run(key, key).lastInsertRowid) }; };
  const talked = (id) => b.history.add({ customerId: id, brandId: RAJ, tool: 'caller', what: 'call', text: 'Wants a website', user: w.gita });
  const step = (id, d = {}) => { const r = b.next.add({ type: 'email', customerId: id, brandId: RAJ, dueAt: w.clock.t, when: 'day', line: 'Asked for prices', note: 'Five pages', user: w.gita, ...d }); if (r.error) throw new Error(r.error); return r.id; };
  const msg = (id) => w.db.prepare('SELECT * FROM messages WHERE id=?').get(id), mail = (id) => w.db.prepare('SELECT * FROM emails_out WHERE id=?').get(id), jobs = (as = w.gita) => tools.today(as).filter(j => j.tool === 'mailer');
  const incoming = (d = {}) => box.inbox.push({ messageId: `<in${++q}@sample>`, ids: [], subject: 'Re: Hi', text: 'Tell me more', receivedAt: w.clock.t, ...d });
  return { ...w, b, tools, box, said, start, ask, get, post, undo, go, person, contact, queue, draft, talked, step, msg, mail, jobs, incoming };
}
