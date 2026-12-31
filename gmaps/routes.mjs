// The addresses of the page from before (/old), and the downloads of the new one. They call Leader's own functions, so there
// is one set of rules. Who may use them is in canAccess(), outreach/auth.mjs. This file goes away with /old.
import { RAJMUDRA } from '../base/brands.mjs';
import { webOf } from '../base/look.mjs';
import { layaDecide } from './laya-client.mjs';
import { ingest, look, clear, counts, scoredRows, toCSV } from '../tools/leader/backlinks.mjs';
import { isOff, stateOf, workOf } from '../tools/leader/db.mjs';
import * as gexport from '../tools/leader/export.mjs';
import { lookForContacts, save, select, VISIBLE, withScores } from '../tools/leader/finds.mjs';
import { listPage } from '../tools/leader/lists.mjs';
import { gradeAll, regradeAll } from '../tools/leader/regrade.mjs';
import { coverageReport, createJob } from '../tools/leader/runner.mjs';
import { launch, start, stop } from '../tools/leader/searches.mjs';

const OLD = ['/api/ingest', '/api/start', '/api/rows', '/api/progress', '/api/export.csv', '/api/export.json', '/api/reset'];
export const isLeaders = (path) => OLD.includes(path) || path.startsWith('/api/gmaps/') || path.startsWith('/admin/lists');

export function makeLeaderRoutes({ b, readBody, lists }) {
  const { q } = stateOf(b), clients = new Set();
  stateOf(b).listeners.add((what) => {
    for (const res of clients) if (res.ownerOnly || String(what.type).startsWith('gmaps')) try { res.write(`data: ${JSON.stringify(what)}\n\n`); } catch { /* the page was closed */ } // backlink rows are for the owner
  });
  const names = { job_id: 'search', outreach: 'status', q: 'q', email: 'email', sort: 'sort' }, website = { ...names, tw_grade: 'grade', tw_priority: 'priority', gap: 'gap', web_kind: 'webkind', web_group: 'webgroup', web_platform: 'platform', brand: 'brand', min: 'min' }, booking = { ...names, grade: 'fit', priority: 'fitpriority' };
  const filters = (url, map) => Object.fromEntries(Object.entries(map).map(([old, k]) => [k, url.searchParams.get(old) ?? '']));

  return async function handle(req, res, url, user) {
    const p = url.pathname, is = (method, path) => req.method === method && p === path, json = (code, data) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
    const file = (type, name, body) => { res.writeHead(200, { 'Content-Type': type, 'Content-Disposition': `attachment; filename="${name}"` }); res.end(body); }, body = async () => JSON.parse((await readBody(req)) || '{}');
    if (is('GET', '/api/progress')) { // stays open, also for the other tools of the old page
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' }); res.write('retry: 3000\n\n');
      res.ownerOnly = user.role === 'owner'; clients.add(res); req.on('close', () => clients.delete(res)); return;
    }
    if (isOff(b)) return json(404, { error: 'Leader is switched off.' });

    // ---------- backlinks ----------
    if (is('POST', '/api/ingest')) { const { rows } = await body(), added = ingest(b, rows || []), n = counts(b); return json(200, { added, total: n.total, pending: n.waiting }); }
    if (is('POST', '/api/start')) { look(b); return json(200, { running: true }); }
    if (is('GET', '/api/rows')) return json(200, { rows: scoredRows(b), running: !!workOf(b, 'backlinks')?.on });
    if (is('GET', '/api/export.csv')) return file('text/csv', 'leads.csv', toCSV(b));
    if (is('GET', '/api/export.json')) return file('application/json', 'leads.json', JSON.stringify(scoredRows(b), null, 2));
    if (is('POST', '/api/reset')) { clear(b); return json(200, { ok: true }); }
    if (req.method === 'GET' && p.startsWith('/admin/lists')) {
      const r = listPage(lists, p.slice('/admin/lists'.length)); if (r.file) return file(r.type, r.file, r.body);
      res.writeHead(r.code, { 'Content-Type': r.type }); return res.end(r.body);
    }

    // ---------- finds ----------
    const one = p.match(/^\/api\/gmaps\/leads\/(.+)\/(decide|status)$/), key = one && decodeURIComponent(one[1]);
    // Laya, a second program, decides about one find. Not during a search: the PC has little memory
    if (one?.[2] === 'decide' && req.method === 'POST') {
      if (stateOf(b).running.size) return json(409, { error: 'scrape jobs running; run Laya decisions when idle' });
      const l = q.getLead.get(key); if (!l) return json(404, { error: 'no such lead' });
      try { return json(200, { key: l.key, decision: await layaDecide({ name: l.name, category: l.category, locality: l.locality, description: l.description, services: l.services_json, rating: l.rating, review_count: l.review_count, has_website: l.has_website, has_booking: l.has_booking }) }); }
      catch (e) { return json(502, { error: 'laya service unavailable', detail: String(e.message || e) }); }
    }
    if (one?.[2] === 'status' && req.method === 'POST') {
      if (!q.getLead.get(key)) return json(404, { error: 'no such lead' });
      const r = save(b, key, await body(), user); return r.error ? json(400, r) : json(200, { ok: true, key, outreach_status: q.getLead.get(key).outreach_status });
    }
    if (is('POST', '/api/gmaps/grade-all')) { const id = Number(url.searchParams.get('job_id')) || 0; return json(200, { graded: gradeAll(q, id ? q.leadsByJob.all(id) : q.allLeads.all()), scope: id ? `job ${id}` : 'all' }); }
    if (is('POST', '/api/gmaps/tw-regrade-all')) return json(200, await regradeAll(q, webOf(b)));
    const page = { limit: Math.min(2000, Number(url.searchParams.get('limit')) || 500), offset: Number(url.searchParams.get('offset')) || 0 };
    if (is('GET', '/api/gmaps/leads')) return json(200, select(b, { ...filters(url, booking), sort: 'fit' }, { ...page, old: true }));
    if (is('GET', '/api/gmaps/tw-leads')) return json(200, select(b, filters(url, website), { ...page, old: true }));
    const load = req.method === 'GET' && p.match(/^\/api\/gmaps\/(tw-)?export\.(csv|json)$/);
    if (load) {
      const raw = url.searchParams.get('raw') === '1', f = load[1] ? filters(url, website) : { ...filters(url, booking), sort: 'fit' }, product = load[1] ? 'timewheel' : undefined;
      const found = select(b, f, url.searchParams.get('shown') === '1' ? { only: VISIBLE } : {}).rows, rows = load[1] ? withScores(b, found) : found; // shown: what the new list shows, without the ones that are not a fit
      const tag = (load[1] ? [f.grade, f.priority, f.gap, f.webkind, f.webgroup, f.platform] : [f.fit, f.fitpriority, f.status, f.search && `job${Number(f.search)}`]).filter(Boolean).join('-').replace(/[^\w-]/g, '') || 'all', name = `${load[1] ? 'timewheel' : 'gmaps'}-leads-${tag}.${load[2]}`;
      return load[2] === 'csv' ? file('text/csv', name, gexport.toCSV(rows, raw, product)) : file('application/json', name, gexport.toJSON(rows, raw, product));
    }
    if (is('POST', '/api/gmaps/enrich')) { const { rows, end } = lookForContacts(b, await body()); await end; const w = workOf(b, 'contacts'); return json(200, { enriched: w.done, found: w.found, total_candidates: rows }); }

    // ---------- searches ----------
    if (is('GET', '/api/gmaps/stats')) {
      const count = (cond) => b.db.prepare(`SELECT COUNT(*) n FROM gmaps_leads WHERE ${cond}`).get().n, by = (col) => Object.fromEntries(b.db.prepare(`SELECT ${col} k, COUNT(*) n FROM gmaps_leads GROUP BY ${col}`).all().map(r => [r.k || '?', r.n]));
      const jobs = q.listJobs.all().map(j => { let label = ''; try { label = (JSON.parse(j.params_json).queries || [])[0] || ''; } catch { /* no name then */ } return { id: j.id, label, city: j.city, status: j.status, done: j.done_cells, total: j.total_cells, uniq: j.unique_leads, errors: j.errors, started_at: j.started_at }; });
      return json(200, { total: count('1=1'), grade: by('tw_grade'), priority: by('tw_priority'), eligible: by('marketing_eligible'), with_email: count("email!=''"), no_website: count("COALESCE(website,'')=''"), outreach: by('outreach_status'),
        top_categories: b.db.prepare('SELECT category k, COUNT(*) n FROM gmaps_leads GROUP BY category ORDER BY n DESC LIMIT 12').all(), jobs, running: [...stateOf(b).running.keys()] });
    }
    if (is('GET', '/api/gmaps/jobs')) return json(200, { jobs: q.listJobs.all(), running: [...stateOf(b).running.keys()] });
    if (is('POST', '/api/gmaps/jobs')) {
      const { city, areas, queries, cap } = await body(), tidy = (v) => (v || []).map(s => String(s).trim()).filter(Boolean), A = tidy(areas), Q = tidy(queries); if (!A.length || !Q.length) return json(400, { error: 'need at least one area and one query' });
      const id = createJob(q, { city: String(city || '').trim(), areas: A, queries: Q, cap: Number(cap) || 60 }), r = await launch(b, id);
      return json(200, { job_id: id, total_cells: A.length * Q.length, started: r.started, queued: !r.started, note: r.why });
    }
    const m = p.match(/^\/api\/gmaps\/jobs\/(\d+)(\/start|\/stop)?$/), id = Number(m?.[1]);
    if (m?.[2] && req.method === 'POST') { const r = m[2] === '/start' ? await start(b, id) : stop(b, id); return json(r.error ? 400 : 200, r.error ? r : { ...r, [m[2] === '/start' ? 'running' : 'stopping']: true }); }
    if (m && !m[2] && req.method === 'GET') { const job = q.getJob.get(id); return job ? json(200, { job, coverage: coverageReport(q, id), searches: q.allSearches.all(id), running: stateOf(b).running.has(id) }) : json(404, { error: 'no such job' }); }

    // ---------- repeats ----------
    if (is('GET', '/api/gmaps/schedules')) return json(200, { schedules: q.listSchedules.all() });
    if (is('POST', '/api/gmaps/schedules')) {
      const { name, city, areas, queries, cap, interval_h } = await body(), hours = Number(interval_h), now = b.now(); if (!areas?.length || !queries?.length || !(hours > 0)) return json(400, { error: 'need areas, queries, interval_h' });
      const r = q.createSchedule.run({ name: String(name || 'Schedule'), city: String(city || b.brands.get(RAJMUDRA)?.city || ''), params_json: JSON.stringify({ areas, queries, cap: Number(cap) || 30 }), interval_h: hours, next_run_at: now + hours * 3600_000, created_at: now });
      return json(200, { id: Number(r.lastInsertRowid) });
    }
    const s = p.match(/^\/api\/gmaps\/schedules\/(\d+)(\/toggle)?$/), sched = s && q.getSchedule.get(Number(s[1]));
    if (s?.[2] && req.method === 'POST') { if (!sched) return json(404, { error: 'no such schedule' }); q.toggleSchedule.run({ id: sched.id, enabled: sched.enabled ? 0 : 1 }); return json(200, { enabled: !sched.enabled }); }
    if (s && !s[2] && req.method === 'DELETE') { q.deleteSchedule.run(Number(s[1])); return json(200, { deleted: true }); }
    return json(404, { error: 'unknown gmaps route' });
  };
}
