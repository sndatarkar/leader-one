// Puts a backup back without sending anything twice. An old copy still has emails and posts marked as approved that
// have left since, and its own switches say "send". So it is made safe first, and only then takes the place of leads.db.
//   npm run restore               shows the backups
//   npm run restore 2026-12-28    puts that day back. The full path of a copy works too
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { openDb, runChanges } from '../base/changes.mjs';
import { makeBase } from '../base/base.mjs';
import { TOOLS } from '../base/old-tools.mjs';
import { BOUNCED } from '../base/dnc.mjs';
import { allTools } from '../base/tools.mjs';
import { block, forget } from '../prospects/remove.mjs';
import { initOutreach } from './db.mjs';

const OURS = /^leads-(\d{4}-\d\d-\d\d)(-before-upgrade(?:-[a-z0-9]+-\d+)?)?\.db$/, SIDES = ['-wal', '-shm', '-journal'];
const IN_USE = 'Another program is using leads.db, so nothing was changed. Stop the app, quit the Claude app fully, and try again.';
export function listBackups(dir) { try { return fs.readdirSync(dir).filter(f => OURS.test(f)).sort().reverse(); } catch { return []; } }

const remove = (file) => { for (const x of ['', ...SIDES]) fs.rmSync(file + x, { force: true }); };
const indiaStamp = (t) => new Date(t + 5.5 * 3600_000).toISOString().slice(0, 19).replace('T', '-').replaceAll(':', '');
const spoken = (day) => new Date(day + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

// Everything approved or waiting goes back to a person, and every sender stops
function makeSafe(O, day, now, tools) {
  const { db } = O, from = day ? `A backup from ${spoken(day)} was restored.` : 'An older copy was restored.', run = (sql, ...a) => Number(db.prepare(sql).run(...a).changes);
  db.exec('BEGIN IMMEDIATE');
  try {
    run(`UPDATE replies SET handled_at=NULL WHERE message_id IN (SELECT in_reply_to FROM messages WHERE status='approved' AND kind='reply')`);
    let drafts = run(`UPDATE messages SET status='draft', approved_by=NULL, approved_at=NULL, attempts=0, next_try_at=NULL, error=NULL WHERE status='approved'`);
    // Prospects: a waiting email is still in its draft. An answer is written nowhere else, so its words stay
    run(`UPDATE prospect_replies SET handled_at=NULL WHERE id IN (SELECT reply_id FROM prospect_outbox WHERE state='queued')`);
    drafts += run(`UPDATE prospect_outbox SET state='failed', error=? WHERE state='queued' AND reply_id IS NOT NULL`, from);
    run(`DELETE FROM prospect_outbox WHERE state='queued'`);
    drafts += run(`UPDATE prospect_emails SET status='draft', approved_by=NULL, approved_at=NULL WHERE status='approved' AND copied_at IS NULL AND id NOT IN (SELECT email_id FROM prospect_outbox WHERE email_id IS NOT NULL AND state IN ('sending','unsure'))
      AND prospect_id IN (SELECT id FROM prospects WHERE decision='fits' AND lower(website) NOT IN (SELECT lower(domain) FROM dnc WHERE domain IS NOT NULL))`); // the database refuses any change for the others, and nothing is sent to them
    // held: scheduled on X by hand. posting_at: it may be on X already, and is never sent again by itself
    drafts += run(`UPDATE poster_posts SET status='draft', approved_by=NULL, x_error=NULL WHERE status='approved' AND held=0 AND posting_at IS NULL`);
    run(`UPDATE poster_posts SET owner_only=? WHERE status='draft'`, `${from} Check that this isn't posted already.`); // so hands-off mode leaves them alone
    run(`UPDATE poster_posts SET community_error=? WHERE status IN ('draft','approved') AND community_at IS NULL AND community_error IS NULL`, `${from} It may be in the community already, so it isn't sent there by itself.`); // the community also takes drafts, and posts scheduled by hand
    for (const t of tools) { const r = t.restored?.(db); if (typeof r?.then === 'function') { r.then(null, () => {}); throw new Error(`${t.name}: restored() must finish at once`); } } // each tool in tools/ knows its own approvals
    run('DELETE FROM sessions'); // someone switched off since then would be signed in again
    const paused = { paused: true, pausedReason: `${from} Anything sent after it is not known here. Compare with the Sent folder before you resume.`, pausedAt: now };
    for (const key of ['sending', 'prospectSending']) O.setSetting(key, { ...O.getSetting(key, {}), ...paused });
    for (const key of ['poster_x', 'poster_community', 'poster_auto']) O.setSetting(key, { ...O.getSetting(key, {}), on: false, ...(key !== 'poster_auto' && { problem: null }) });
    O.log({ userId: null, action: 'backup restored', detail: { day, drafts } });
    db.exec('COMMIT'); return drafts;
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}

// People who said no after the backup was made. added: how many. complete: false when some of them couldn't be taken over
function carryBlocks(O, from, now) {
  const old = new DatabaseSync(from, { readOnly: true });
  try {
    const rows = old.prepare('SELECT * FROM dnc').all(), saved = old.prepare(`SELECT value_json v FROM settings WHERE key='dncKey'`).get(), key = saved && JSON.parse(saved.v);
    let complete = !!old.prepare('SELECT 1 FROM users').get(), added = 0; // nobody in it: an empty file the app made after the real one was gone
    if (key && !O.getSetting('dncKey')) O.setSetting('dncKey', key);
    const known = O.db.prepare('SELECT id, reason FROM dnc WHERE email IS ? AND email_hash IS ? AND phone IS ? AND domain IS ?'), add = O.db.prepare('INSERT INTO dnc (email,email_hash,phone,domain,reason,added_by,ts) VALUES (?,?,?,?,?,?,?)');
    for (const r of rows) {
      let hash = r.email_hash ?? null; if (hash && key !== O.getSetting('dncKey')) { hash = null; complete = false; } // made with another key, so it would never match
      const who = [r.email, hash, r.phone, r.domain ?? null]; if (who.every(x => x == null)) continue;
      const had = known.get(...who); if (had) { if (had.reason === BOUNCED && r.reason !== BOUNCED) O.db.prepare('UPDATE dnc SET reason=?, added_by=?, ts=? WHERE id=?').run(r.reason, r.added_by, r.ts, had.id); continue; } // it had only bounced then
      add.run(...who, r.reason, r.added_by, r.ts); added++;
      // their details are in the backup: take them away again, the way it was done then
      const p = r.domain && O.db.prepare('SELECT id FROM prospects WHERE lower(website)=lower(?)').get(r.domain); if (p) (r.reason === 'Details deleted' ? forget : block)(O, p.id, null, r.ts, r.reason || undefined);
    }
    // the same for the shared list of customers, which an older file doesn't have yet
    if (old.prepare(`SELECT 1 FROM sqlite_master WHERE type='table' AND name='never_sites'`).get()) {
      const known = O.db.prepare(`SELECT customer_id id FROM customer_sources WHERE tool=? AND ref=?`);
      for (const s of old.prepare('SELECT website, at, user_id FROM never_sites').all()) if (!s.website.includes('.') && key !== O.getSetting('dncKey')) complete = false; else added += Number(O.db.prepare('INSERT INTO never_sites (website,at,user_id) VALUES (?,?,?) ON CONFLICT DO NOTHING').run(s.website, s.at, s.user_id).changes);
      for (const c of old.prepare('SELECT s.tool, s.ref, c.never_at FROM customer_sources s JOIN customers c ON c.id=s.customer_id WHERE c.never_at IS NOT NULL').all()) { const id = known.get(c.tool, c.ref)?.id; if (id) O.db.prepare('UPDATE customers SET never_at=? WHERE id=? AND never_at IS NULL').run(c.never_at, id); }
      // and those no old tool knows: the same entry has the same number and was added at the same moment
      for (const c of old.prepare('SELECT id, tool, added_at, never_at FROM customers WHERE never_at IS NOT NULL').all()) O.db.prepare('UPDATE customers SET never_at=? WHERE id=? AND tool=? AND added_at=? AND never_at IS NULL').run(c.never_at, c.id, c.tool, c.added_at);
    }
    makeBase(O, () => now).dnc.check(); // also the ones only their scrambled address gives away
    return { added, complete };
  } finally { old.close(); }
}

// Folds the newest changes into the one file. SQLite refuses while any other program has it open
function fold(file) {
  let db; try { db = new DatabaseSync(file); return db.prepare('PRAGMA journal_mode=DELETE').get().journal_mode === 'delete' ? 'ok' : 'in use'; }
  catch (e) { return [5, 6, 14].includes(e.errcode & 255) ? 'in use' : 'damaged'; } // busy, locked, can't open
  finally { try { db?.close(); } catch { /* never opened */ } }
}

export function restoreBackup({ file, backup, now = Date.now(), tools = TOOLS }) {
  file = path.resolve(file); backup = path.resolve(backup);
  if (backup === file) return { error: 'That is the file the app uses now. Choose a backup.' };
  if (!fs.existsSync(backup)) return { error: `Can't find ${backup}.` };
  const next = path.join(path.dirname(file), 'leads-restoring.db'), day = path.basename(backup).match(OURS)?.[1] ?? null; let db, O, kept = null;
  const stop = (error) => { try { db?.close(); } catch { /* already closed */ } try { remove(next); } catch { /* held by another program: the next restore clears it */ } return { error }; };
  let drafts;
  try {
    remove(next); fs.copyFileSync(backup, next); for (const x of ['-wal', '-journal']) if (fs.existsSync(backup + x)) fs.copyFileSync(backup + x, next + x); // a copy made by hand may have its newest changes there
    db = openDb(next);
    if (db.prepare('PRAGMA quick_check').get().quick_check !== 'ok') return stop('That backup is damaged. Choose another one.');
    if (!db.prepare(`SELECT 1 FROM sqlite_master WHERE type='table' AND name='gmaps_leads'`).get()) return stop("That file isn't a backup of this app.");
    runChanges(db, tools); O = initOutreach(db); // an older backup gets today's tables, as it would when the app starts
    drafts = makeSafe(O, day, now, tools);
  } catch (e) { return stop(/not a database|malformed/i.test(e.message) ? 'That backup is damaged. Choose another one.' : `Couldn't prepare the backup, so nothing was changed. (${e.message})`); }

  // leads.db is replaced in one move, so it is there at every moment: the old one or the new one, also after a power cut.
  // Without it the app would start empty
  const had = ['', ...SIDES].filter(x => fs.existsSync(file + x)); let state = had.includes('') ? 'ok' : 'damaged', cleared = false, blocked = 0, blockedLost = true;
  try {
    if (had.length) {
      const to = path.join(path.dirname(file), 'backups', `before-restore-${indiaStamp(now)}`); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.mkdirSync(to); kept = to; // only a folder made here may be removed below
      for (const x of had) { const to = path.join(kept, 'leads.db' + x); fs.copyFileSync(file + x, to); const f = fs.openSync(to, 'r+'); try { fs.fsyncSync(f); } finally { fs.closeSync(f); } }
      if (state === 'ok') state = fold(file);
      if (state === 'in use') throw Object.assign(new Error(), { code: 'EBUSY' });
      if (state === 'ok') try { const r = carryBlocks(O, file, now); blocked = r.added; blockedLost = !r.complete; } catch { /* damaged after all: the owner is told */ }
    }
    db.exec('PRAGMA journal_mode=DELETE'); db.close(); // everything in one file, so one move is enough
    cleared = true; for (const x of SIDES) fs.rmSync(file + x, { force: true }); // what a damaged file left behind would be mixed into the new one
    fs.renameSync(next, file);
  } catch (e) {
    const result = stop(['EBUSY', 'EPERM', 'EACCES'].includes(e.code) ? IN_USE : `Couldn't put the backup in place, so nothing was changed. (${e.message})`);
    try {
      if (cleared && state === 'damaged') for (const x of had) if (!fs.existsSync(file + x)) fs.copyFileSync(path.join(kept, 'leads.db' + x), file + x);
      if (kept) fs.rmSync(kept, { recursive: true, force: true }); // a copy of what is still in place
    } catch { return { error: `${result.error} A copy of your own file is in ${kept}.` }; }
    return result;
  }
  return { kept, day, drafts, blocked, blockedLost };
}

const running = (port) => new Promise((ok) => { const s = net.connect(port, '127.0.0.1'), end = (yes) => { s.destroy(); ok(yes); }; s.once('connect', () => end(true)); s.once('error', () => end(false)); s.setTimeout(2000, () => end(false)); });

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = path.resolve(process.env.DB_FILE || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'leads.db')), dir = path.join(path.dirname(file), 'backups'), want = process.argv[2], all = listBackups(dir);
  const fail = (text) => { console.error(text); process.exit(1); };
  if (!want) { console.log(all.length ? `Your backups:\n${all.map(f => '  ' + f).join('\n')}\n\nTo put one back, stop the app, quit the Claude app, and type its day. For example:\n  npm run restore ${all[0].match(OURS)[2] ? all[0] : all[0].match(OURS)[1]}` : `There are no backups in ${dir}.`); process.exit(0); }
  if (await running(Number(process.env.PORT || 5178))) fail('The app is still running, so nothing was changed. Close its window first, then try again.');
  const { all: tools, found } = await allTools(process.env.TOOLS_DIR || undefined), broken = found.find(f => f.why); // without it, what it approved in the backup could go out again
  if (broken) fail(`${broken.name} couldn't be loaded, so nothing was changed. Ask for help with this message: ${broken.why}`);
  const r = restoreBackup({ tools, file, backup: all.includes(`leads-${want}.db`) ? path.join(dir, `leads-${want}.db`) : all.includes(want) ? path.join(dir, want) : want });
  if (r.error) fail(r.error);
  console.log(['The backup is in place. Nothing will be sent until you switch it on again.', '',
    `- Emails and posts that need your approval again: ${r.drafts}.`, '- Both mailboxes are paused. Posting to X, posting to the community and hands-off mode are off.',
    "- Old posts are not sent to the community by themselves. Change a post's words if it should go there.", '- Everyone has to sign in again. Check in People that only the right people can.',
    r.blockedLost ? "- The do-not-contact list is the old one: the file you had couldn't be read, or not completely. Add everyone who said no since then before you send anything, and delete again what you deleted for someone." : `- Everyone who said no since then is still blocked. Added from the file you had: ${r.blocked}.`,
    r.kept ? `- The file you had is kept in ${r.kept}` : null, '',
    'Now start the app. Compare the drafts with the Sent folder in Gmail, and with X, before you resume.'].filter(x => x !== null).join('\n'));
}
