// The base's own addresses, /api/base/...: Today, Customers, Search, Settings. Each says who may use it, and base/tools.mjs
// checks that, as it does for a tool. What each one takes and gives is in docs/superpowers/plans/2026-12-29-step-5-new-frame.md
import { closedTo } from './access.mjs';
import { readDraft } from './agents/actions.mjs';
import { printOf } from './agents/checks.mjs';
import { briefing } from './briefing.mjs';
import { STATUSES } from './customers.mjs';
import { listDnc } from './dnc.mjs';
import { list, page } from './list.mjs';
import { NAME } from './name.mjs';
import { KINDS, WHEN } from './next.mjs';
import { startOfIndiaDay } from './policy.mjs';
import { ask } from './together.mjs';
import { stands } from './undo.mjs';

const DAY = 86_400_000, bad = (error) => ({ error }), DETAILS = ['name', 'kind', 'area', 'address', 'city', 'state', 'website', 'language', 'gstin', 'billingAddress', 'phone', 'whatsapp', 'email', 'person'];

// tools: { menu(user), able(id), today(user), notes(user), running(user), switchTool(user, id, on), agents: see makeAgents,
// questions(user): what agents ask this person, about(run, ref): who a thing of a run is about, agentOf(tool): the agent part of a tool that is on, or null, opens(user, tool): may this person open it }
export function baseRoutes(b, tools) {
  const brandOk = (id) => id == null || (['number', 'string'].includes(typeof id) && !!ask(b, 'SELECT 1 FROM brands WHERE id=?').get(Number(id) || 0)), odd = (body) => DETAILS.some(k => body[k] != null && typeof body[k] !== 'string'), text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const undoable = (user, said, work) => { const r = b.undo.around(user, () => { const x = work(); return x?.error ? x : { ok: true, said, ...x }; }); return r.error ? r : { ...r, said }; };
  const time = (dueAt, when) => (!Number.isFinite(dueAt) || dueAt > b.now() + 3 * 366 * DAY || !WHEN.includes(when) ? bad('Choose a day and a time.') : dueAt < startOfIndiaDay(b.now()) ? bad('Choose today or a later day.') : null);
  const step = (id, user) => { const s = b.next.get(id, user); return s ? null : bad("Can't find that step."); };
  const team = (method, path, run) => ({ method, path, who: 'team', run }), owner = (method, path, run) => ({ method, path, who: 'owner', run });
  // What a run held. The name is looked up now, by the step the work is about, and only what this person may see
  const held = (run, { ref, ...x }, user) => { const { customerId } = tools.about(run, ref), c = customerId ? b.customers.get(customerId, user) : null; return { ...x, name: c?.name ?? null, customerId: c?.id ?? null }; }, { agents } = tools;

  // ---------- comments, questions and proposals ----------
  // The draft a person wants changed, or { error }. The tool says who it is about, never the page that asks
  const closed = bad("You can't do this."), rewriteOf = (tool, user) => (!tools.opens(user, tool) ? closed : tools.agentOf(tool)?.rewrite ?? bad("The agent can't write this again."));
  function draftOf(tool, ref, user) {
    const w = rewriteOf(tool, user); if (w.error) return w; if (w.may && !w.may(user)) return closed; if (typeof ref !== 'string' || !ref) return bad('Choose a draft.'); const d = readDraft(w, ref); return d.error || (d.customerId && !b.customers.get(d.customerId, user)) ? bad(d.error ?? "Can't find that draft. Load this page again.") : { ...d, rewrite: w };
  }
  // What only some may know stays hidden in comments and questions too. Without a customer the right to open the tool decides
  const sees = (customerId, user) => customerId == null || !!b.customers.get(customerId, user);
  const commentRow = (id, user) => { const c = ask(b, 'SELECT id, tool, ref, before_json, customer_id FROM agent_comments WHERE id=?').get(Number(id) || 0); return c && sees(c.customer_id, user) ? c : null; }, noComment = bad("Can't find that comment. Load this page again.");
  // why: why nobody answers it soon, or null
  const saidOf = (tool, ref) => { const list = b.agents.comments(tool, ref); return { comments: list, why: list[0]?.state === 'waits' ? b.agents.waits(tool, ref) : null }; };
  function earlier(c, user) {
    const d = draftOf(c.tool, c.ref, user); if (d.error) return d; const old = JSON.parse(c.before_json ?? 'null'), put = (fields, who) => d.rewrite.save(c.ref, fields, { runId: null, agent: null, ...who, refs: null, taken: new Set(), earlier: true });
    return b.agents.putBack(c.id, user, { now: d.fields, write: () => put(old), undo: () => (printOf(d.rewrite.read(c.ref)?.fields) === printOf(old) ? put(d.fields, { runId: d.runId ?? null, agent: d.agent ?? null }) : bad("This can't be undone, because it was changed again since.")) });
  }
  const named = ({ customerId, leadKey, ...x }, user) => { const c = customerId ? b.customers.get(customerId, user) : null; return { ...x, toolName: tools.nameOf(x.tool), name: c?.name ?? null, customerId: c?.id ?? null }; }; // Leader's key stays here
  const questionsOf = tools.questions, asked = (id, user) => questionsOf(user).some(q => q.id === Number(id)), proposalsOf = (user) => b.agents.proposals().filter(p => tools.opens(user, p.tool) && sees(p.customerId, user)).map(p => named(p, user));
  const noQuestion = bad("Can't find that question. It may be answered already.");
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
    owner('GET', '/agents/runs/:id', ({ user, params }) => { const r = agents.run(params.id, user); return r.error ? r : { ...r, things: r.things.map(x => held(Number(params.id), x, user)) }; }),
    owner('POST', '/agents/stop', ({ user }) => agents.stop(user)),
    owner('POST', '/agents/pause-all', ({ user }) => agents.pauseAll(user)),
    owner('POST', '/agents/look-again', ({ user }) => agents.lookAgain(user)),
    owner('POST', '/agents/:tool/on', ({ user, params, body }) => (typeof body.on === 'boolean' ? agents.turn(params.tool, body, user) : bad('Say on or off.'))),
    owner('POST', '/agents/:tool/settings', ({ user, params, body }) => agents.settings(params.tool, body, user)),
    owner('POST', '/agents/:tool/run', ({ user, params }) => agents.runNow(params.tool, user)),
    owner('POST', '/agents/:tool/stop', ({ user, params }) => agents.stop(user, params.tool)),
    owner('POST', '/agents/:tool/pause', ({ user, params }) => agents.pause(params.tool, user)),
    owner('POST', '/agents/:tool/resume', ({ user, params }) => agents.resume(params.tool, user)),
    // tool and ref: the draft, as the tool names it
    team('GET', '/agents/comments', ({ user, query }) => { const w = rewriteOf(query.tool, user); if (w.error) return w; const ref = String(query.ref ?? ''); return ask(b, 'SELECT DISTINCT customer_id c FROM agent_comments WHERE tool=? AND ref=?').all(query.tool, ref).every(x => sees(x.c, user)) ? saidOf(query.tool, ref) : closed; }),
    team('POST', '/agents/comments', ({ user, body: { tool, ref, text: words } }) => {
      const d = draftOf(tool, ref, user); if (d.error) return d; const r = b.agents.comment({ tool, ref, text: words, customerId: d.customerId, leadKey: d.leadKey }, user); if (r.error) return r; agents.wake(tool, 'comment'); return { ...r, ...saidOf(tool, ref) };
    }),
    team('POST', '/agents/comments/:id/back', ({ user, params }) => { const c = commentRow(params.id, user); return !c ? noComment : !tools.opens(user, c.tool) || tools.agentOf(c.tool)?.rewrite?.may?.(user) === false ? closed : b.agents.takeBack(c.id, user); }),
    team('POST', '/agents/comments/:id/earlier', ({ user, params }) => { const c = commentRow(params.id, user); return !c ? noComment : earlier(c, user); }),
    team('GET', '/agents/questions', ({ user }) => ({ questions: questionsOf(user) })),
    team('POST', '/agents/questions/:id/answer', ({ user, params, body }) => (asked(params.id, user) ? b.agents.answerQuestion(params.id, body.text, user) : noQuestion)),
    team('POST', '/agents/questions/:id/away', ({ user, params }) => (asked(params.id, user) ? b.agents.putAway(params.id, user) : noQuestion)),
    owner('GET', '/agents/proposals', ({ user }) => ({ proposals: proposalsOf(user) })),
    owner('POST', '/agents/proposals/:id/answer', ({ user, params, body }) => { const p = b.agents.proposal(params.id); return !p || !tools.opens(user, p.tool) || !sees(p.customerId, user) ? bad("Can't find that proposal.") : b.agents.answer(p.id, body.yes, user); }),
    team('GET', '/briefing', ({ user }) => ({ now: b.now(), ...briefing({ jobs: tools.today(user), proposals: user.role === 'owner' ? proposalsOf(user) : [], now: b.now() }) })),

    owner('GET', '/never', ({ user }) => {
      const hidden = closedTo(b.db, user).includes('prospector'), why = ask(b, `SELECT h.text, h.at FROM history h WHERE h.what='never' AND h.undone_at IS NULL AND (?2=0 OR h.tool<>'prospector') AND h.customer_id IN (SELECT id FROM customers WHERE id=?1 OR joined_to=?1) ORDER BY h.at DESC LIMIT 1`);
      const customers = list(b, user).filter(c => c.never).map(c => { const h = why.get(c.id, hidden ? 1 : 0); return { id: c.id, name: c.name, area: c.area, at: h?.at ?? ask(b, 'SELECT never_at t FROM customers WHERE id=?').get(c.id).t, why: h?.text ?? null }; });
      const theirs = new Set(customers.flatMap(c => b.customers.get(c.id, user).contacts.map(x => x.value)).map(v => (v.includes('@') ? v.toLowerCase() : v.replace(/\D/g, '').slice(-10))));
      const others = listDnc(b).filter(d => !theirs.has(d.email ?? d.phone) && !(hidden && !d.email && !d.phone)).map(d => ({ id: d.id, value: d.email ?? d.phone ?? d.domain ?? 'Someone whose details were deleted', reason: d.reason, at: d.ts, fixed: !!(d.domain || d.email_hash) }));
      return { customers, others };
    }),
  ];
}
