// The app: one web server on this PC, with the page, the sign-in, the tools and the work that goes on by itself.
//
//   npm install && npm start   ->   open http://localhost:5178

import http from 'node:http';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stopLost } from './base/agents/runs.mjs';
import { openDb, runChanges } from './base/changes.mjs';
import { TOOLS } from './base/old-tools.mjs';
import { allTools, changeTools, makeTools, TOOLS_DIR } from './base/tools.mjs';
import { codeVersion } from './base/version.mjs';
import { initOutreach } from './outreach/db.mjs';
import { backupNow, makeBackups, isLocalRequest } from './outreach/backup.mjs';
import { makeAuth, canAccess, isProspects, sessionCookie } from './outreach/auth.mjs';
import { loadSecrets } from './outreach/secrets.mjs';
import { makeMailer } from './outreach/mailer.mjs';
import { expire } from './base/prospects.mjs';
import { makeReader } from './base/reader.mjs';
import { makeRoutes } from './outreach/routes.mjs';
import { loginPage, setupPage, xPage } from './outreach/pages.mjs';
import { NAME } from './base/name.mjs';
import { isPage } from './base/ui/address.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url)), UI = path.join(__dirname, 'base', 'ui');

// ---------- config ----------
const PORT        = Number(process.env.PORT) || 5178;
const MAIN        = process.argv[1] === fileURLToPath(import.meta.url); // false when a test or script loads this file: it gets an empty database, never the real one
const DB_FILE     = !MAIN ? ':memory:' : process.env.DB_FILE || path.join(__dirname, 'leads.db');
const ENV_FILE    = process.env.ENV_FILE || path.join(__dirname, '.env');

// For tests of the practice app: another program in place of Claude Code. The real app never reads it, and a wrong one never falls back to the real Claude
const AGENT_PROGRAM = MAIN && process.env.PRACTICE === '1' && process.env.AGENT_PROGRAM !== undefined ? standIn(process.env.AGENT_PROGRAM) : null;
function standIn(text) {
  let list; try { list = JSON.parse(text); } catch { /* said below */ }
  if (Array.isArray(list) && list.every(x => typeof x === 'string') && list.length && path.isAbsolute(list[0]) && fs.existsSync(list[0])) return list;
  console.error('AGENT_PROGRAM must be a JSON list: the full path of a program, then its first arguments.'); process.exit(1);
}

// ---------- db ----------
const BACKUP_DIR = path.join(path.dirname(path.resolve(DB_FILE)), 'backups');
const { old, found } = MAIN ? await allTools(process.env.TOOLS_DIR || TOOLS_DIR) : { old: TOOLS, found: [] }; // another folder is for tests
const VERSION = MAIN ? codeVersion() : ''; // of the files as they are now, while they are being loaded
const db = openDb(DB_FILE);
db.exec('PRAGMA journal_mode = WAL; PRAGMA cache_size = -65536'); // up to 64 MB of the file stays in memory. With the usual 2 MB every list read all finds from the disk again
const fresh = !db.prepare('SELECT 1 FROM sqlite_master').get(); // a new database has nothing to save
let copied = false; // one copy is enough: it is from before all of them
function saveCopy([first]) {
  if (!MAIN || fresh || copied) return;
  try { console.log('Saved a copy before upgrading: ' + backupNow(db, BACKUP_DIR, Date.now(), `before-upgrade-${first.tool}-${first.n}`)); copied = true; }
  catch (e) { throw Object.assign(new Error(`Couldn't save a backup before upgrading, so nothing was changed. Free up disk space and start again. (${e.message})`), { plain: true }); }
}
try { runChanges(db, old, { before: saveCopy }); }
catch (e) { console.error(e.plain ? e.message : `Couldn't bring the database up to date, so nothing in it was changed. Your customers and emails are safe. Don't delete anything, and ask for help with this message: ${e.message}`); process.exit(1); }
changeTools(db, found, { before: saveCopy });
if (MAIN) process.on('unhandledRejection', (e) => console.error('Something went wrong in the background:', e)); // a slip in one tool doesn't stop the app
const O = MAIN ? initOutreach(db) : null;
const backups = MAIN ? makeBackups({ db, O, dir: BACKUP_DIR, appDir: __dirname }) : null;
const auth = MAIN ? makeAuth(O) : null;
const secrets = () => loadSecrets(ENV_FILE);
const mailer = MAIN ? makeMailer(secrets) : null;
// the Meeticulous mailbox, apart from Mailer's
const meetMailer = MAIN ? makeMailer(() => { const s = secrets(); return { smtpUser: s.meetUser, smtpPass: s.meetPass }; }, { everywhere: true }) : null;
const reader = MAIN ? makeReader() : null; // one for the whole app, so its pauses hold for every visit to a website
const outside = { secrets, mailer, meetMailer, reader, checksOff: process.env.CHECKS_OFF === '1', callback: `http://127.0.0.1:${PORT}/x-callback`, xApi: process.env.X_API }; // CHECKS_OFF and X_API are for tests
const tools = MAIN ? makeTools({ O, found, outside, program: AGENT_PROGRAM && { find: () => AGENT_PROGRAM } }) : null;
const mailNow = () => { if (process.env.MAIL_OFF !== '1') tools.base.email.run().catch(e => console.error('Email:', e.message)); }; // MAIL_OFF is for tests
// Leader's addresses from before. Loaded like this, so a fault in Leader's files can't stop the app. The saved lists stand beside the database, so the practice app never shows real ones
const leaderOld = MAIN ? await import('./gmaps/routes.mjs').catch(e => { console.error("Leader's old addresses couldn't start:", e); return null; }) : null;
const leaderRoutes = leaderOld?.makeLeaderRoutes({ b: tools.base, readBody, lists: path.join(path.dirname(path.resolve(DB_FILE)), 'lists') });
const outreachRoutes = MAIN ? makeRoutes({ O: tools.base, auth, secrets, readBody }) : null; // for the page from before
const prospectsOld = MAIN ? await import('./prospects/routes.mjs').catch(e => { console.error("Prospector's old addresses couldn't start:", e); return null; }) : null;
const prospectRoutes = prospectsOld?.makeProspectRoutes({ b: tools.base, readBody, reader, mailNow });

// ---------- http ----------
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = ''; req.on('data', c => { data += c; if (data.length > 60_000_000) req.destroy(); });
    req.on('end', () => resolve(data)); req.on('error', reject);
  });
}
const send = (res, code, type, body) => { res.writeHead(code, { 'Content-Type': type }); res.end(body); };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  try {
    // this PC only: also stops other websites open in the browser from calling the app
    if (!isLocalRequest(req)) return send(res, 403, 'text/plain', `${NAME} opens only on the PC that runs it.`);
    // UI fonts: public, fixed names only
    const font = url.pathname.match(/^\/fonts\/((?:anek-(?:latin|latin-ext|devanagari)|host-grotesk-(?:latin|latin-ext)|noto-sans-devanagari)\.woff2)$/);
    if (req.method === 'GET' && font) {
      res.writeHead(200, { 'Content-Type': 'font/woff2', 'Cache-Control': 'public, max-age=604800' });
      return res.end(fs.readFileSync(path.join(__dirname, 'public', 'fonts', font[1])));
    }
    // the spreadsheet reader, kept in the app so an import works without the internet
    if (req.method === 'GET' && url.pathname === '/vendor/xlsx-0.20.3.min.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=604800' });
      return res.end(fs.readFileSync(path.join(__dirname, 'public', 'vendor', 'xlsx-0.20.3.min.js')));
    }
    // the files of the new page: code and colours, never data
    const ui = req.method === 'GET' && url.pathname.match(/^\/ui\/([a-z]+\.(mjs|css))$/), uiFile = ui && path.join(UI, ui[1]);
    if (uiFile && fs.existsSync(uiFile)) { res.writeHead(200, { 'Content-Type': ui[2] === 'css' ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' }); return res.end(fs.readFileSync(uiFile)); }
    // ---- who is asking ----
    const html = (code, page) => send(res, code, 'text/html; charset=utf-8', page);
    const pageHere = (at) => isPage(at, tools.list().map(t => t.id)); // a tool that is switched off is a page too: it says that it is off
    const signIn = (username, password, want) => {
      const to = pageHere(want) ? want : '/'; // only our own pages, so nobody can use the sign-in to send someone elsewhere
      const r = auth.login(username, password); if (r.error) return html(401, loginPage(r.error, to));
      res.writeHead(303, { 'Set-Cookie': sessionCookie(r.token), Location: to }); res.end();
    };
    if (req.method === 'POST' && (url.pathname === '/api/login' || url.pathname === '/api/setup')) {
      const f = Object.fromEntries(new URLSearchParams(await readBody(req)));
      if (url.pathname === '/api/login') return signIn(f.username, f.password, f.to);
      const r = auth.createOwner(f.code, f);
      return r.error ? html(400, auth.needsSetup() ? setupPage(r.error, f) : loginPage(r.error)) : signIn(f.username, f.password, '/setup');
    }
    // back from X after Connect. X can't bring the login cookie along: the one-time code in the address is checked instead
    if (req.method === 'GET' && url.pathname === '/x-callback') {
      const poster = tools.list().find(t => t.id === 'poster'), r = poster?.on && !poster.why ? await tools.base.outside.finishX(Object.fromEntries(url.searchParams)) : { error: 'Poster is switched off. Switch it on in Settings, then click Connect again.' }; res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('Cache-Control', 'no-store');
      return html(r.error ? 400 : 200, xPage(r));
    }
    const user = auth.userFor(req.headers.cookie);
    if (!user) {
      if (req.method === 'GET' && pageHere(url.pathname)) return html(200, auth.needsSetup() ? setupPage() : loginPage('', url.pathname));
      return send(res, 401, 'application/json', JSON.stringify({ error: 'Sign in first.' }));
    }
    // the one page, at the address of each of its pages. It holds no data: the routes behind it check who may see what
    if (req.method === 'GET' && pageHere(url.pathname)) {
      const page = fs.readFileSync(path.join(UI, 'index.html'), 'utf8').replaceAll('{{name}}', NAME), own = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`).join(' ');
      // only the page's own code runs, so nothing in a name, a note or an email can
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'Content-Security-Policy': `default-src 'self'; script-src 'self' ${own}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'` });
      return res.end(page);
    }
    // ---- signed in. The tools in tools/ check their own routes. Every route below is checked against the role ----
    const answer = await tools.answer(user, req.method, url, () => readBody(req)); if (answer) return send(res, answer.code, 'application/json', JSON.stringify(answer.data));
    const work = req.method === 'GET' && url.pathname.match(/^\/tools\/([a-z][a-z0-9]*)\/([a-z]+\.mjs)$/), workFile = work && tools.screen(user, work[1], work[2]);
    if (workFile) { res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' }); return res.end(fs.readFileSync(workFile)); }
    if (!canAccess(user, req.method, url.pathname)) return send(res, 403, 'application/json', JSON.stringify({ error: isProspects(url.pathname) ? 'Ask the owner to give you access to Prospects.' : 'Only the owner can do this.' }));
    if (req.method === 'GET' && url.pathname === '/api/me') return send(res, 200, 'application/json', JSON.stringify({ name: user.name, username: user.username, role: user.role, prospects: user.prospects }));
    if (req.method === 'POST' && url.pathname === '/api/logout') {
      auth.logout(req.headers.cookie);
      res.writeHead(200, { 'Set-Cookie': sessionCookie(''), 'Content-Type': 'application/json' }); return res.end('{"ok":true}');
    }
    if (url.pathname.startsWith('/api/outreach/') && await outreachRoutes(req, res, url, user)) return;
    if (prospectRoutes && isProspects(url.pathname)) return await prospectRoutes(req, res, url, user);
    // the page from before, with every screen of the tools that haven't moved yet
    if (req.method === 'GET' && url.pathname === '/old') {
      return send(res, 200, 'text/html; charset=utf-8', fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8').replaceAll('{{name}}', NAME));
    }
    if (leaderOld?.isLeaders(url.pathname)) return await leaderRoutes(req, res, url, user);
    if (url.pathname === '/api/backup' || url.pathname.startsWith('/api/backup/')) {
      const json = (code, o) => send(res, code, 'application/json', JSON.stringify(o));
      if (req.method === 'GET' && url.pathname === '/api/backup') return json(200, backups.status());
      if (req.method === 'POST' && url.pathname === '/api/backup/now') { await backups.run({ force: true }); return json(200, backups.status()); }
      if (req.method === 'POST' && url.pathname === '/api/backup/folder') {
        const r = await backups.setFolder(JSON.parse((await readBody(req)) || '{}').folder, user.id);
        return json(r.error ? 400 : 200, r);
      }
      return json(404, { error: 'not found' });
    }
    send(res, 404, 'text/plain', 'not found');
  } catch (e) {
    send(res, 500, 'application/json', JSON.stringify({ error: String(e) }));
  }
});

if (MAIN) {
  server.on('error', (e) => {
    if (e.code !== 'EADDRINUSE') throw e;
    console.error(`${NAME} is already running. Open http://localhost:${PORT}`); process.exit(3);
  });
  server.listen(PORT, '127.0.0.1', () => {
    if (auth.needsSetup()) console.log(`\nFirst time here? Your set-up code: ${auth.setupCode}\n`);
    process.title = NAME; // the name on the window
    console.log(`${NAME} → http://localhost:${PORT}`);
    O.setSetting('appVersion', VERSION); // Claude's connection compares itself with it
    startWork(); // only once the port is ours, so opening the app twice can't disturb the first one
  });
}

// Ctrl + C or closing the window: fold recent changes back into leads.db, so that one file is complete
for (const signal of MAIN ? ['SIGINT', 'SIGTERM', 'SIGHUP'] : []) {
  process.once(signal, () => { tools.agents.shutdown(); try { db.close(); } catch { /* already closed */ } process.exit(0); });
}

function startWork() {
  // The shared list of customers follows what happens in the older tools. First, so every sender knows it
  try { tools.base.dnc.check(); } catch (e) { console.error('Checking who may not be contacted:', e.message); }
  const follow = () => { try { tools.base.customers.fill(); } catch (e) { console.error('Bringing the customers up to date:', e.message); } }; follow(); setInterval(follow, 60_000);

  tools.runJobs(); setInterval(() => tools.runJobs(), 1000);

  // Agents. No run outlives the app, so what still stands as going is over. AGENTS_OFF is for tests and the practice app
  try { stopLost(tools.base, { all: true }); } catch (e) { console.error('Ending the runs of last time:', e.message); }
  if (process.env.AGENTS_OFF !== '1') setInterval(() => tools.agents.look(), 10_000);

  // daily backup: at start, then hourly so a new day or a returning drive is picked up
  backups.run();
  setInterval(() => backups.run(), 3600_000);

  // Replies, then approved emails of every tool, for both mailboxes. Also while Mailer or Prospector is off: a STOP counts for all. Does nothing until the mailbox is in .env
  mailNow(); setInterval(mailNow, 60_000);

  // The details of people Prospector wrote to, and who didn't answer for six months. Also while it is off: they were promised this
  const tidyUp = () => { try { expire(O); } catch (e) { console.error('Deleting old contact details:', e.message); } }; tidyUp(); setInterval(tidyUp, 3600_000);
}
