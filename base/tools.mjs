// Finds the tools in tools/, checks how each describes itself, and runs its routes, jobs and Claude actions. The rules
// are in ARCHITECTURE.md, "A tool describes itself". One tool that is wrong never stops the others or the app.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mayOpen, NAMED } from './access.mjs';
import { answersFor, askPerson, baseActions, COMMENT, commentKind, NAMES as OURS, whoIs } from './agents/actions.mjs';
import { makeAgents } from './agents/agents.mjs';
import { CHECKER, checker } from './agents/check.mjs';
import * as questions from './agents/questions.mjs';
import { results } from './agents/results.mjs';
import { LANES, LIMITS, WEB_TOOLS, wrongHours } from './agents/rules.mjs';
import * as specialists from './agents/specialists.mjs';
import { isRunning, refsOf, refused, saved, takenRefs } from './agents/runs.mjs';
import { makeBase } from './base.mjs';
import { pending, runChanges } from './changes.mjs';
import { health } from './health.mjs';
import { NAME } from './name.mjs';
import { TOOLS as OLD } from './old-tools.mjs';
import { baseRoutes } from './routes.mjs';
import { tidy as tidyText } from './text.mjs';
import { sortJobs } from './today.mjs';
import { askJob, workLine } from './ui/agents.mjs';

export const TOOLS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'tools');
const ORDER = ['manager', 'leader', 'prospector', 'poster', 'listener', 'mailer', 'caller', 'maker', 'quoter', 'reporter', 'reminder']; // in the menu
const GROUPS = ['lead', 'find', 'talk', 'sell', 'keep'], ACCESS = ['team', 'owner', 'named'], NEEDS = ['mailbox', 'docker', 'chrome', 'papertrail', 'x'], METHODS = ['GET', 'POST', 'DELETE'];
const TAKEN = ['base', 'gmaps', 'outreach', 'prospects', 'me', 'login', 'logout', 'setup', 'backup', 'ingest', 'start', 'rows', 'progress', 'export', 'reset', CHECKER]; // ids in use, and addresses that server.mjs answers
const KEYS = ['id', 'name', 'group', 'job', 'access', 'needs', 'takes', 'offer', 'changes', 'restored', 'off', 'start'], PARTS = ['today', 'note', 'running', 'history', 'health', 'evening', 'routes', 'jobs', 'claude', 'agent'];
const AGENT = ['job', 'kinds', 'runs', 'drafts', 'results', 'rewrite', 'rehearse', 'earn', 'doing', 'shifts'], KIND = ['id', 'says', 'most', 'list', 'uses', 'saves', 'web', 'drafts', 'lane', 'hours', 'gather', 'limit', 'asks', 'about', 'work'];
const text = (s) => typeof s === 'string' && s.trim() !== '', fn = (f) => typeof f === 'function', words = (a) => Array.isArray(a) && a.every(text), object = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const BASE = OLD.find(t => t.id === 'base');
const reason = (e) => { try { return String(e?.message || e || '').slice(0, 300) || 'unknown problem'; } catch { return 'unknown problem'; } }; // a tool can throw anything
const jsonable = (o) => { try { return !!JSON.stringify(o); } catch { return false; } };
const waits = (r) => typeof r?.then === 'function';
const twice = (names) => names.find((n, i) => names.indexOf(n) !== i);

// What is wrong with a description, or null
function checkTool(t, folder) {
  if (!object(t)) return 'tool.mjs has no default export';
  const extra = Object.keys(t).find(k => !KEYS.includes(k)); if (extra) return `"${extra}" is not part of a tool`;
  if (!/^[a-z][a-z0-9]*$/.test(t.id) || t.id !== folder) return `its id must be the name of its folder, "${folder}"`;
  if (TAKEN.includes(t.id)) return `the id "${t.id}" is in use`;
  if (!text(t.name) || !text(t.job)) return 'it needs a name and a job';
  if (!GROUPS.includes(t.group)) return `its group must be one of ${GROUPS.join(', ')}`;
  if (!ACCESS.includes(t.access)) return `its access must be one of ${ACCESS.join(', ')}`;
  if (!words(t.needs) || t.needs.some(n => !NEEDS.includes(n))) return `its needs may only hold ${NEEDS.join(', ')}`;
  if (!words(t.takes)) return 'takes must be a list of words';
  if (t.offer !== undefined && !fn(t.offer)) return 'offer must be a function';
  if (t.restored !== undefined && !fn(t.restored)) return 'restored must be a function';
  if (t.off !== undefined && !fn(t.off)) return 'off must be a function';
  if (!Array.isArray(t.changes) || t.changes.some((c, i) => c?.n !== i + 1 || !text(c.name) || !fn(c.up))) return 'its changes must be numbered 1, 2, 3, each with a name and up()';
  return fn(t.start) ? null : 'start() is missing';
}

// What is wrong with what start() gave back, or null
function checkParts(p, id) {
  if (typeof p?.then === 'function') { p.then(null, () => {}); return 'start() must finish at once'; } // a failure nobody waits for would stop the app
  if (!object(p)) return 'start() must return its parts';
  const extra = Object.keys(p).find(k => !PARTS.includes(k)); if (extra) return `"${extra}" is not a part of a tool`;
  if (!fn(p.today)) return 'today() is missing'; for (const k of ['note', 'running', 'history', 'health', 'evening']) if (p[k] !== undefined && !fn(p[k])) return `${k} must be a function`;
  for (const k of ['routes', 'jobs', 'claude']) if (!Array.isArray(p[k])) return `${k} must be a list`;
  for (const r of p.routes) {
    if (!METHODS.includes(r?.method) || !/^(\/:?[A-Za-z0-9-]+)+$/.test(r.path) || !fn(r.run)) return `a route needs a method, a path and run() (${r?.method} ${r?.path})`;
    if (!['team', 'owner'].includes(r.who)) return `${r.method} ${r.path} doesn't say who may use it`;
  }
  const same = twice(p.routes.map(r => `${r.method} ${r.path.replace(/:[^/]+/g, ':')}`)); if (same) return `two routes are the same: ${same}`;
  if (p.jobs.some(j => !text(j?.name) || !(j.every >= 1000) || !fn(j.run)) || twice(p.jobs.map(j => j.name))) return 'each job needs its own name, every (at least 1000) and run()';
  if (p.claude.some(c => !text(c?.name) || !/^[a-z][a-z_]*$/.test(c?.name) || !text(c.description) || c.inputSchema?.type !== 'object' || !jsonable(c.inputSchema) || !fn(c.run) || ![undefined, true].includes(c.onlyInRun)) || twice(p.claude.map(c => c.name))) return 'each Claude action needs its own name, a description, an inputSchema of type object and run()';
  return p.agent === undefined ? null : checkAgent(p.agent, p.claude.map(c => c.name), id);
}

// What is wrong with the agent of a tool, or null. names: the tool's own Claude actions, because an agent gets no others but those of the base. id: the tool's
function checkAgent(a, names, id) {
  if (!object(a) || !text(a.job)) return 'its agent needs a job';
  const extra = Object.keys(a).find(k => !AGENT.includes(k)); if (extra) return `"${extra}" is not part of an agent`;
  if (a.runs !== undefined && !(Number.isInteger(a.runs) && a.runs >= 1 && a.runs <= 30)) return 'runs of its agent must be a whole number from 1 to 30';
  if (!Array.isArray(a.kinds)) return 'the kinds of work of its agent must be a list, empty for one that is only code';
  for (const [k, parts] of [['drafts', ['unchecked', 'read', 'wrong']], ['rewrite', ['read', 'save']]]) if (a[k] !== undefined && !(object(a[k]) && Object.keys(a[k]).every(x => parts.includes(x) || (k === 'rewrite' && (x === 'asks' ? typeof a[k].asks === 'boolean' : ['may', 'hear'].includes(x) && fn(a[k][x])))) && parts.every(x => fn(a[k][x])))) return `${k} of its agent needs the functions ${parts.join(', ')}, and nothing else`;
  if (a.doing !== undefined && a.kinds.length) return 'doing of its agent is only for one that is only code'; for (const k of ['results', 'rehearse', 'doing']) if (a[k] !== undefined && !fn(a[k])) return `${k} of its agent must be a function`;
  if (a.earn !== undefined && !(words(a.earn) && a.earn.every(x => a.kinds.some(k => k?.id === x)))) return 'earn of its agent must be a list of ids of its kinds of work'; const actions = (o) => object(o) && Object.values(o).every(fn);
  if (a.shifts !== undefined) {
    if (!fn(a.shifts)) return 'shifts of its agent must be a function'; if (!a.kinds.length) return 'shifts of its agent are for work of Claude, so it needs a kind of work';
    for (const [k, why] of [['runs', 'each shift says its own'], ['earn', 'a person approves everything it makes'], ['drafts', 'the checker reads drafts of all brands together, at any hour']]) if (a[k] !== undefined) return `${k} can't be part of an agent that works in shifts: ${why}`;
  }
  for (const k of a.kinds) {
    if (!object(k) || !text(k.id) || !/^[a-z][a-z0-9-]*$/.test(k.id)) return 'each kind of work of its agent needs an id';
    if (k.id === COMMENT) return `the id "${COMMENT}" is in use`; const more = Object.keys(k).find(x => !KIND.includes(x)), h = k.hours ?? 'always'; if (more) return `"${more}" is not part of a kind of work`;
    if (!words(k.says) || k.says.length !== 2) return `says of ${k.id} must be two texts, for one and for more`;
    if (!Number.isInteger(k.most) || k.most < 1) return `most of ${k.id} must be a whole number from 1`;
    if (!actions(k.uses)) return `uses of ${k.id} must be functions by the name of an action`;
    if (!actions(k.saves) || !Object.keys(k.saves).length) return `saves of ${k.id} must be one or more functions by the name of an action`;
    const other = [k.list, ...Object.keys(k.uses), ...Object.keys(k.saves)].filter(n => !text(n) || !names.includes(n)); if (other.length) return `its agent uses a Claude action it doesn't have: ${other[0]}`;
    if (h !== 'always' && wrongHours(h)) return `hours of ${k.id} ${wrongHours(h)}`;
    for (const x of ['gather', 'web', 'drafts', 'asks']) if (k[x] !== undefined && typeof k[x] !== 'boolean') return `${x} of ${k.id} must be true or false`;
    if (k.web && !WEB_TOOLS.includes(id)) return 'only Poster and Creater may search the web';
    if (k.web && k.asks) return `${k.id} may search the web, so it can't ask a person: an answer would get into a run that opens pages`;
    if (k.lane !== undefined && !LANES.includes(k.lane)) return `lane of ${k.id} must be one of ${LANES.join(', ')}`; if (k.limit !== undefined && !Object.hasOwn(LIMITS, k.limit)) return `limit of ${k.id} must be one of ${Object.keys(LIMITS).join(', ')}`;
    if (k.about !== undefined && !fn(k.about)) return `about of ${k.id} must be a function`;
    if (!fn(k.work)) return `work() of ${k.id} is missing`;
  }
  return twice(a.kinds.map(k => k.id)) ? 'each kind of work of its agent needs its own id' : null;
}

// Every folder in dir, in order: { id, tool, why }. why: what is wrong. Such a tool is shown, and not used
export async function findTools(dir = TOOLS_DIR, patience = 5000) {
  const folders = fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter(f => f.isDirectory()).map(f => f.name).sort() : [], found = [];
  for (const id of folders) {
    let tool = null, why, timer; const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error('its file never finished loading')), patience); });
    try { tool = (await Promise.race([import(pathToFileURL(path.join(dir, id, 'tool.mjs')).href), late])).default; why = checkTool(tool, id); } catch (e) { why = reason(e); } finally { clearTimeout(timer); }
    found.push({ id, dir: path.join(dir, id), tool: why ? null : tool, name: text(tool?.name) ? tool.name : id, why });
  }
  return found;
}

// The older tools with the base, those in tools/, and all that can be used together in the order of their changes
export async function allTools(dir = TOOLS_DIR) { const found = await findTools(dir); return { old: OLD, found, all: [...OLD, ...found.filter(f => !f.why).map(f => f.tool)] }; }

// Each tool by itself, so one that breaks leaves the others alone. Only the app calls this
export function changeTools(db, found, { before = () => {}, now, log = console.error } = {}) {
  for (const f of found) if (!f.why) try { runChanges(db, [f.tool], { before, now }); } catch (e) { f.why = reason(e); log(`${f.name} couldn't start: ${f.why}`); }
}

// What an agent's Claude hears. See "the lock" in makeTools
const ENDED = { error: 'This run has ended. Stop now.' }, FOREIGN = { error: 'This is not part of your work. Leave it out.' }, DONE = { error: 'This one is saved already. Leave it out.' }, ASKED = { error: 'A person was asked about this one. Leave it out.' }, HELD = { error: 'An agent is working on this one. Try again in a few minutes.' }, LATER = { error: 'Try again in a moment.' };
// The thing an action is about, from the tool's own function in uses or saves. Claude wrote args, so it may throw or give back anything: then undefined.
// run: only the base's own functions use it
function refBy(functions, name, args, run) { try { const ref = functions[name](args, run); if (waits(ref)) ref.then(null, () => {}); return ref === null || text(ref) ? ref : undefined; } catch { return undefined; } }

// outside: see makeBase. program, connector and version: see makeAgents. run: the number of the run that Claude's connection is locked to, or null
export function makeTools({ O, found, now = Date.now, outside, log = console.error, program, connector, version, run: runId = null }) {
  const { db } = O, base = makeBase(O, now, outside), names = new Set(OURS), running = new Set();
  const own = { id: 'base', name: NAME, tool: { id: 'base', access: 'team' }, parts: null };
  const isOn = (id) => !O.getSetting('toolsOff', []).includes(id); // asked each time: the app and Claude's connection are two programs
  const all = found.map(f => ({ ...f, parts: null })); for (const f of found) if (f.tool?.access === 'named') NAMED.add(f.id);
  base.today = today; base.evening = evening;
  Object.assign(base.agents, { results: (when) => results(base, agentsNow(), when), mayWork: (tool) => agents.mayWork(tool), shift: (tool) => agents.shift(tool), waits: (tool, draft) => agents.commentWaits(tool, draft) });
  base.health = (user = base.owner.person()) => health(base, all.filter(t => t.tool?.access !== 'named' || (user && mayOpen(db, user, t.tool))).map(t => ({ id: t.id, name: t.name, why: t.why, on: isOn(t.id), needs: t.tool?.needs ?? [], parts: parts(t) })), user, () => agents.health(user)); // for the owner who gets the messages, or for the one who looks
  const broken = (t, why) => { t.why = why; t.parts = null; log(`${t.name} couldn't start: ${why}`); return null; };

  // Work a tool began in the database and never finished. Left open, everything saved after it by anyone would be lost
  const tidy = (t) => { if (db.isTransaction) { db.exec('ROLLBACK'); log(`${t.name} left its work in the database open, so that work was undone.`); } };

  // The working parts of a tool that is on and in order, or null. It starts when it is first needed
  function parts(t) {
    if (t === own) return own.parts;
    if (t.why || !isOn(t.id)) return null;
    if (t.parts) return t.parts;
    try {
      if (pending(db, [BASE, t.tool]).length) return null; // Claude's connection may be open before the app has made its tables. Asked again next time
      const p = t.tool.start(base), why = checkParts(p, t.id); if (why) return broken(t, why);
      const used = p.claude.find(c => names.has(c.name)); if (used) return broken(t, `another tool has a Claude action called ${used.name}`);
      for (const c of p.claude) names.add(c.name);
      return t.parts = p;
    } catch (e) { return broken(t, reason(e)); } finally { tidy(t); }
  }
  all.forEach(parts);

  function match(routes, method, rest) {
    const asked = rest.split('/');
    for (const r of routes) {
      const own = r.path.split('/'), params = {}; if (r.method !== method || own.length !== asked.length) continue;
      try { if (own.every((s, i) => s.startsWith(':') ? asked[i] !== '' && (params[s.slice(1)] = decodeURIComponent(asked[i]), true) : s === asked[i])) return { r, params }; } catch { return null; } // not a proper address
    }
    return null;
  }

  // The answer to a request: { code, data }, or null when the address belongs to no tool
  async function answer(user, method, url, readBody) {
    const [, id, rest] = url.pathname.match(/^\/api\/([^/]+)(\/.*)?$/) || [], t = id === own.id ? own : all.find(x => x.id === id); if (!t || (t !== own && TAKEN.includes(id))) return null; // a wrong folder never takes over one of the app's own addresses
    const say = (code, error) => ({ code, data: { error } });
    if (!mayOpen(db, user, t.tool ?? { id, access: 'owner' })) return say(403, `Ask the owner to give you access to ${t.name}.`);
    const p = parts(t); if (!p) return t.why ? say(503, `${t.name} couldn't start. Nothing was changed.`) : say(404, `${t.name} is switched off.`);
    const hit = match(p.routes, method, rest || ''); if (!hit) return say(404, `${t.name} can't do that.`);
    if (hit.r.who === 'owner' && user.role !== 'owner') return say(403, 'Only the owner can do this.');
    let body = {}; if (method !== 'GET') try { body = JSON.parse(await readBody() || '{}'); if (!object(body)) throw 0; } catch { return say(400, "That request can't be read."); }
    // Asked again: the request may have taken a while to arrive
    if (t !== own && !isOn(id)) return say(404, `${t.name} is switched off.`);
    const still = db.prepare('SELECT id, name, role, active FROM users WHERE id=?').get(user.id); if (!mayOpen(db, still, t.tool) || (hit.r.who === 'owner' && still.role !== 'owner')) return say(403, `Ask the owner to give you access to ${t.name}.`);
    try { const data = await hit.r.run({ user: t === own ? still : user, params: hit.params, query: Object.fromEntries(url.searchParams), body }) ?? { ok: true }; return { code: data.error ? 400 : 200, data: JSON.parse(JSON.stringify(data)) }; }
    catch (e) { log(`${t.name}, ${method} ${hit.r.path}:`, e); return say(500, `${t.name} had a problem. Try again.`); } finally { tidy(t); }
  }

  // What this person has to do now: the jobs of the tools they may open. The open steps of a tool that is off, broken or not
  // built yet are plain reminders, so nothing someone promised gets lost
  function today(user) {
    const jobs = [], able = new Set(); if (!mayOpen(db, user, { id: 'today', access: 'team' })) return [];
    for (const t of all) if (mayOpen(db, user, t.tool ?? { id: t.id, access: 'owner' })) {
      const p = parts(t); if (!p) continue; able.add(t.id);
      try { for (const j of p.today(user)) if (object(j) && Number.isFinite(j.dueAt)) jobs.push({ ...j, tool: t.id }); } catch (e) { log(`${t.name}, today:`, e); } finally { tidy(t); }
    }
    for (const s of base.next.open({ user })) {
      const t = all.find(x => x.id === s.tool); if (t && (able.has(t.id) || parts(t) || !mayOpen(db, user, t.tool ?? { id: t.id, access: 'owner' }))) continue; 
      jobs.push({ id: `step-${s.id}`, tool: s.tool, type: s.type, customerId: s.customerId, brandId: s.brandId, title: s.name ?? s.line ?? '', line: s.line ?? '', note: s.note, dueAt: s.dueAt, when: s.when, reminder: true });
    }
    try { jobs.push(...questionsFor(user).map(askJob)); } catch (e) { log('Questions of agents, today:', e); }
    return sortJobs(jobs, now());
  }
  const nameOf = (id) => (id === CHECKER ? 'Checker' : all.find(t => t.id === id)?.name ?? id), opens = (user, id) => { const t = [...all, ...agentsNow()].find(x => x.id === id); return !!t && mayOpen(db, user, t.tool ?? { id, access: t.access ?? 'owner' }); };
  // What agents ask this person: about a tool that they may open, and a customer that they may see. Leader's key stays here
  const questionsFor = (user) => base.agents.questions(user).flatMap(({ leadKey, ...q }) => { const c = q.customerId ? base.customers.get(q.customerId, user) : null; return opens(user, q.tool) && (q.customerId == null || c) ? [{ ...q, toolName: nameOf(q.tool), name: c?.name ?? null, customerId: c?.id ?? null }] : []; });

  // One line at the top of a tool's own list, such as "12 of 30 calls today"
  function notes(user) {
    const out = {};
    for (const t of all) { const p = t.tool && mayOpen(db, user, t.tool) && parts(t); if (p?.note) try { const line = p.note(user); if (text(line)) out[t.id] = line; } catch (e) { log(`${t.name}, note:`, e); } finally { tidy(t); } }
    return out;
  }

  // At most three lines of each tool for the owner's evening message, made by code from numbers and names of businesses
  function evening(user) {
    const out = [];
    for (const t of all) { const p = t.tool && mayOpen(db, user, t.tool) && parts(t); if (p?.evening) try { const lines = p.evening(user); if (Array.isArray(lines)) out.push(...lines.filter(text).slice(0, 3).map(l => tidyText(base.hidePeople(l), 200))); } catch (e) { log(`${t.name}, evening:`, e); } finally { tidy(t); } }
    return out;
  }

  // What works by itself now: { tool, name, line, button: { label, path } }. The path is one of the tool's own routes, so that still decides who may
  function runningNow(user) {
    const rows = [];
    for (const t of all) { const p = t.tool && mayOpen(db, user, t.tool) && parts(t); if (p?.running) try { for (const { name, line, button } of p.running(user)) rows.push({ tool: t.id, name, line, ...(button && { button: { label: button.label, path: `/api/${t.id}${button.path}` } }) }); } catch (e) { log(`${t.name}, running:`, e); rows.push({ tool: t.id, name: t.name, line: "The app couldn't look" }); } finally { tidy(t); } }
    try { for (const r of agents.running(user)) rows.push({ tool: r.tool, name: r.name, line: workLine(r, now()), ...(r.mayStop && { button: { label: 'Stop', path: `/api/base/agents/${r.tool}/stop` } }) }); } catch (e) { log('Agents, running:', e); }
    return rows;
  }

  // Runs what is due, one run of each job at a time. The app calls it every second
  const lastRun = (...key) => db.prepare('SELECT last_at FROM job_runs WHERE tool=? AND job=?').get(...key)?.last_at;
  const wrote = (...row) => db.prepare('INSERT INTO job_runs (tool,job,last_at,ok,error) VALUES (?,?,?,?,?) ON CONFLICT DO UPDATE SET last_at=excluded.last_at, ok=excluded.ok, error=excluded.error').run(...row);
  async function runJob(t, j, key) {
    const at = now(); let error = null; running.add(key);
    try { await j.run(); } catch (e) { error = reason(e); log(`${t.name}, ${j.name}:`, e); } finally { tidy(t); }
    try { wrote(t.id, j.name, at, error ? 0 : 1, error); } catch (e) { log(`${t.name}, ${j.name}:`, e); } finally { running.delete(key); }
  }
  // A tool that is off runs no jobs, so what it must do then, such as forgetting other people's words, is done for it: once, and again after a new start. If that fails it is tried again once a minute, and said once
  const left = new Map(); // 'done', or when it failed last
  function leave(t) {
    const had = left.get(t.id); if (had === 'done' || (had !== undefined && Math.abs(now() - had) < 60_000)) return;
    try { base.together(() => t.tool.off(db, { now: now() })); left.set(t.id, 'done'); } catch (e) { left.set(t.id, now()); if (had === undefined) log(`${t.name}, off:`, e); }
  }
  function runJobs() {
    for (const t of all) if (isOn(t.id)) left.delete(t.id); else if (t.tool?.off && !t.why) leave(t);
    const due = [];
    for (const t of all) for (const j of parts(t)?.jobs ?? []) {
      const key = `${t.id} ${j.name}`, last = lastRun(t.id, j.name); if (running.has(key)) continue;
      if (last === undefined || last > now() || now() - last >= j.every) due.push(runJob(t, j, key)); // later than now: the clock was put back
    }
    return Promise.all(due);
  }

  // Claude works for the owner, so a tool with named people is open to it only when an active owner is one of them
  const owners = () => db.prepare(`SELECT id, role, active FROM users WHERE role='owner' AND active=1`).all();
  const forOwner = (t) => owners().some(u => mayOpen(db, u, t.tool)), forClaude = (t) => { const p = parts(t); return p && forOwner(t) ? p.claude.map(c => ({ t, c })) : []; };
  // What is wrong with one draft is logged once, until it is right again. Without numbers and addresses
  const faulty = new Set(), fault = (key, name, e) => { if (!name) return void faulty.delete(key); if (faulty.has(key)) return; faulty.add(key); log(`${name}, ${key}: ${base.hidePeople(reason(e))}`); };
  // Every agent there is now: those of the tools that are on, with the comments on their drafts, and the checker while there are drafts to check
  function agentsNow() {
    const own = all.filter(t => parts(t)?.agent && forOwner(t)).flatMap(t => { const a = t.parts.agent; return specialists.of(base, { id: t.id, name: t.name, access: t.tool.access, agent: a.rewrite ? { ...a, kinds: [commentKind(base, t.id, t.name, a.rewrite, fault), ...a.kinds] } : a }); });
    const second = checker(base, own, fault); return second ? [...own, second] : own;
  }
  const agentOf = (id) => agentsNow().find(t => t.id === id)?.agent ?? null, ours = baseActions(base, { agentOf });
  // Who a thing of a run is about, for its log
  function about(run, ref) { const r = db.prepare('SELECT tool, kind FROM agent_runs WHERE id=?').get(run), kind = r && agentOf(r.tool)?.kinds.find(k => k.id === r.kind); try { return whoIs(base, kind ?? {}, ref); } catch { return {}; } }

  // The lock: whatever Claude is talked into, in a run only the actions of its kind exist, and they reach only the things of that run.
  // It stands here and not in the tools, so that no tool can forget it
  const over = () => runId !== null && !isRunning(base, runId);
  // An agent that works in shifts has one more: it reads and saves only things of the brand whose shift is open, to the minute. That is asked of the database each time, because the app is another program.
  // The things of this run that it may touch now. mine, kind: what actions() found. They are not looked up again, because that may start a tool, and a failed start undoes what is open, such as a save
  const refsNow = (mine, kind) => { const refs = refsOf(base, runId); return mine.agent.shifts ? new Set(agents.inShift(mine, kind, [...refs])) : refs; };
  function actions() { // { t, c, kind, mine, refs }, or null when the run is over, or the shift of its things
    if (runId === null) return all.flatMap(forClaude).filter(x => !x.c.onlyInRun); // what only an agent needs never lengthens the list of the Claude app
    if (over()) return null;
    const r = db.prepare('SELECT tool, kind FROM agent_runs WHERE id=?').get(runId), mine = agentsNow().find(x => x.id === r?.tool), kind = mine?.agent.kinds.find(k => k.id === r.kind); if (!kind) return [];
    const refs = refsNow(mine, kind); if (mine.agent.shifts && !refs.size) return null;
    const t = all.find(x => x.id === mine.id), names = [kind.list, ...Object.keys(kind.uses), ...Object.keys(kind.saves)], own = (c) => ({ t: mine, c, kind, mine, refs });
    return [...(t ? forClaude(t).filter(x => names.includes(x.c.name)).map(x => ({ ...x, kind, mine, refs })) : []), ...ours.actions.filter(c => names.includes(c.name)).map(own), ...(!kind.asks ? [] : [own(ours.asking(OURS.includes(kind.list) ? [] : [...refs]))])];
  }
  // For a person in the Claude app. What an agent holds can't be saved here meanwhile, and no agent can take it between that question and the save
  function byHand({ t, c }, args) {
    const task = { runId: null, refs: null, taken: takenRefs(base, t.id) }, kinds = (parts(t)?.agent?.kinds ?? []).filter(k => Object.hasOwn(k.saves, c.name)); if (!kinds.length) return c.run(args, task);
    let r; base.together(() => { task.taken = takenRefs(base, t.id); const refs = kinds.map(k => refBy(k.saves, c.name, args)); r = refs.some(x => task.taken.has(x)) ? HELD : c.run(args, task); if (!waits(r) && !r?.error) for (const ref of new Set(refs.filter(text))) questions.close(base, { tool: t.id, ref }); }); return r; // a promise goes on after this, as before
  }
  async function inRun({ t, c, kind, mine, refs }, args) {
    // It may have taken its time, and then the shift of what it read may be over
    const gone = (read) => { if (!mine.agent.shifts) return false; const now = refsNow(mine, kind); return [...read].some(ref => !now.has(ref)); };
    const task = { runId, refs, taken: new Set(), agent: specialists.writer(base, runId, t.id) }, saves = Object.hasOwn(kind.saves, c.name); if (c.name === 'ask_person') return askInRun(t, kind, args, task.refs);
    if (!saves && !Object.hasOwn(kind.uses, c.name)) { const r = await c.run(args, task); if (gone(refs)) return ENDED; const said = kind.asks && object(r) && !r.error ? answersFor(base, t.id, task.refs) : []; return said.length ? { ...r, a_person_answered: said } : r; } // its list
    const ref = refBy(saves ? kind.saves : kind.uses, c.name, args, runId); if (!task.refs.has(ref) && (saves || ref !== null)) return FOREIGN; // null: not about one thing
    if (saves) return saveInRun({ t, c, kind, mine }, ref, args, task);
    const r = await c.run(args, task); return over() || gone(ref === null ? refs : [ref]) ? ENDED : r; // or the run was stopped meanwhile
  }
  // Claude names the thing as the list did: by its ref, or by the id that its save takes
  function askInRun(t, kind, { ref: given, question }, refs) {
    if (db.isTransaction) return LATER;
    const ids = typeof given === 'string' && /^\d{1,15}$/.test(given) ? [Number(given), given] : [given], ref = refs.has(given) ? given : ids.flatMap(id => Object.keys(kind.saves).map(name => refBy(kind.saves, name, { id }, runId))).find(x => refs.has(x)); if (!ref) return FOREIGN;
    return askPerson(base, runId, { kind, ref, question, named: t.access === 'named' || t.tool?.access === 'named' });
  }
  // The save and its mark, or neither. Whether the run goes on is asked in the same step, because the app may stop it at any moment
  function saveInRun({ t, c, kind, mine }, ref, args, task) {
    if (db.isTransaction) return LATER; // another tool's open work, which will be undone, and this with it
    const undo = new Error('undo'); let r;
    try {
      base.together(() => {
        const now = refsNow(mine, kind); r = over() || !now.size ? ENDED : !now.has(ref) ? FOREIGN : !takenRefs(base, t.id).has(ref) ? (questions.refsWaiting(base, t.id).has(ref) ? ASKED : DONE) : c.run(args, task) ?? { ok: true };
        if (waits(r)) throw new Error(`${c.name} must finish at once. This connection saves nothing more`);
        if (!db.isTransaction) throw new Error(`${c.name} may not save or undo by itself`); // first: what it kept is no ordinary refusal
        if (r.error) throw undo;
        if (!saved(base, runId, ref)) { r = ENDED; throw undo; } // its time was up during the save
        questions.close(base, { tool: t.id, ref });
      });
      return r;
    } catch (e) {
      if (waits(r)) { db.exec('PRAGMA query_only=ON'); r.then(null, () => {}); } // it goes on by itself, and what it writes later can't be taken back. So from now on nothing can be written here
      if (e !== undo) throw e;
    }
    try { refused(base, runId, ref, base.hidePeople(String(r.error?.message ?? r.error)).slice(0, 300)); } catch (e) { log(`${t.name}, why a save was refused:`, e); } // Claude still hears the reason
    return r;
  }
  const claude = {
    list: () => (actions() ?? []).map(({ c: { run, ...c } }) => c),
    // null: no tool has it now
    async call(name, args = {}) {
      const found = actions(); if (!found) return ENDED; const hit = found.find(x => x.c.name === name); if (!hit) return null;
      try { const r = await (hit.kind ? inRun : byHand)(hit, object(args) ? args : {}) ?? { ok: true }; return typeof r.error === 'string' ? { ...r, error: base.hidePeople(r.error) } : r; } finally { tidy(hit.t); }
    },
  };

  // Claude's connection makes these too, but starts nothing: only the app calls look(), and only a person runNow()
  const agents = makeAgents(base, { toolsWithAgent: agentsNow, program, connector, version, log });

  // For the menu and Settings: every tool this person may open
  function menu(user) {
    return all.filter(t => mayOpen(db, user, t.tool ?? { id: t.id, access: 'owner' })).map(t => { parts(t); return { id: t.id, name: t.name, group: t.tool?.group ?? null, job: t.tool?.job ?? '', on: isOn(t.id), why: t.why ? (user.role === 'owner' ? t.why : "It couldn't start.") : null }; })
      .sort((x, y) => GROUPS.indexOf(x.group) - GROUPS.indexOf(y.group) || ORDER.indexOf(x.id) - ORDER.indexOf(y.id));
  }
  const able = (id) => { const t = all.find(x => x.id === id); return !!t && !!parts(t); };
  // The file with a tool's work area, for the browser of someone who may open it, or null
  const screen = (user, id, file) => { const t = all.find(x => x.id === id); return t?.tool && ['screen.mjs', 'rules.mjs'].includes(file) && mayOpen(db, user, t.tool) && able(id) && t.dir && fs.existsSync(path.join(t.dir, file)) ? path.join(t.dir, file) : null; };
  function switchTool(user, id, on) {
    if (user?.role !== 'owner') return { error: 'Only the owner can do this.' };
    const t = all.find(x => x.id === id); if (!t) return { error: "Can't find that tool." };
    if (db.isTransaction) return { error: 'Try again in a moment.' }; // another tool's open work, which will be undone
    O.setSetting('toolsOff', [...O.getSetting('toolsOff', []).filter(x => x !== id), ...(on ? [] : [id])]);
    O.log({ userId: user.id, action: on ? 'tool switched on' : 'tool switched off', detail: { tool: id } });
    if (!on) agents.toolOff(id, user); // off means off: what its agent is doing ends too
    parts(t); return { ok: true };
  }
  own.parts = { routes: baseRoutes(base, { menu, able, today, notes, running: runningNow, switchTool, agents, about, agentOf, questions: questionsFor, opens, nameOf }) };

  return { base, answer, runJobs, claude, agents, today, menu, screen, switchTool,
    list: () => all.map(t => ({ id: t.id, name: t.name, on: isOn(t.id), why: t.why || null })) };
}
