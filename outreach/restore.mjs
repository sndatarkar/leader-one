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
import { BOUNCED } from '../base/dnc.mjs';
import { allBack } from '../base/email/out.mjs';
import { allTools } from '../base/tools.mjs';
import { block, forget } from '../base/prospects.mjs';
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
    let drafts = allBack(O, `${from} Read it again before it goes.`);
    for (const t of tools) { const r = t.restored?.(db, { from, now, getSetting: O.getSetting, setSetting: O.setSetting }); if (typeof r?.then === 'function') { r.then(null, () => {}); throw new Error(`${t.name}: restored() must finish at once`); } drafts += Number(r) || 0; } // each tool in tools/ knows its own approvals and switches
    run('UPDATE agents SET on_at=NULL'); run(`UPDATE agent_runs SET state='stopped', ended_at=? WHERE state='running'`, now); run(`UPDATE agent_work SET state='left', at=? WHERE state='taken'`, now); // no agent starts by itself on old work
    // and nothing that was allowed, asked or planned then still counts
    run('UPDATE agent_grants SET ended_at=?, why=? WHERE ended_at IS NULL', now, from); run(`UPDATE agent_tests SET ended_at=?, result='stopped', why=? WHERE ended_at IS NULL`, now, from); run('UPDATE agent_plans SET ended_at=?, ended_why=? WHERE ended_at IS NULL', now, from);
    run(`UPDATE agent_proposals SET state='closed', answered_at=? WHERE state='open'`, now); run(`UPDATE agent_comments SET done_at=?, done_how='restored' WHERE done_at IS NULL`, now); run('UPDATE agent_questions SET closed_at=?, closed_why=? WHERE closed_at IS NULL', now, from);
    run('DELETE FROM sessions'); // someone switched off since then would be signed in again
    const paused = { paused: true, pausedReason: `${from} Anything sent after it is not known here. Compare with the Sent folder before you resume.`, pausedAt: now };
    for (const key of ['sending', 'prospectSending']) O.setSetting(key, { ...O.getSetting(key, {}), ...paused });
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
    carryCosts(O, old);
    if (!carryX(O, old, key === O.getSetting('dncKey'))) complete = false;
    makeBase(O, () => now).dnc.check(); // also the ones only their scrambled address gives away
    return { added, complete };
  } finally { old.close(); }
}

// What X charged since, also when nobody knows any more for which post. Without it the app would think that more of the budget is left than there is
function carryCosts(O, old) {
  const { db } = O, has = (t) => !!old.prepare(`SELECT 1 FROM sqlite_master WHERE type='table' AND name=?`).get(t); if (!has('poster_costs')) return;
  const mine = new Map(db.prepare('SELECT * FROM poster_costs').all().map(r => [r.id, r])), theirs = old.prepare('SELECT * FROM poster_costs ORDER BY id').all(), rest = [], key = (r) => JSON.stringify([r.at, r.voice, r.usd]);
  // The same row has the same number and moment. What it cost may have been put right since
  for (const r of theirs) { const m = mine.get(r.id); if (m?.at === r.at && m.voice === r.voice) { mine.delete(r.id); if (m.usd !== r.usd) db.prepare('UPDATE poster_costs SET usd=? WHERE id=?').run(r.usd, m.id); } else rest.push(r); }
  const left = new Map(); for (const r of mine.values()) left.set(key(r), (left.get(key(r)) ?? 0) + 1); // after an earlier restore the same cost may have another number
  const same = old.prepare('SELECT created_at c FROM poster_posts WHERE id=?'), known = db.prepare('SELECT created_at c FROM poster_posts WHERE id=?');
  for (const r of rest) { const n = left.get(key(r)) ?? 0; if (n) { left.set(key(r), n - 1); continue; } const post = r.post_id && known.get(r.post_id)?.c === same.get(r.post_id)?.c && known.get(r.post_id) ? r.post_id : null; db.prepare('INSERT INTO poster_costs (at,voice,post_id,usd) VALUES (?,?,?,?)').run(r.at, r.voice, post, r.usd); }
  const saved = old.prepare(`SELECT value_json v FROM settings WHERE key='poster_money'`).get(), used = saved && Number(JSON.parse(saved.v).used), m = O.getSetting('poster_money', {}); if (used > (m.used ?? 0)) O.setSetting('poster_money', { ...m, used }); // what was spent before each cost was kept
}
// The posts on X that Listener had, the people it leaves alone, and the looks that were paid. So nobody is answered twice or offered again after "Never this person again".
// Only numbers, our own replies and scrambled people: X's words stay behind
function carryX(O, old, sameKey) {
  const { db } = O, has = (t, c) => !!old.prepare('SELECT 1 FROM pragma_table_info(?) WHERE name=?').get(t, c); if (!has('listener_questions', 'found_by')) return true;
  const mine = db.prepare('SELECT q.id, q.closed_at, r.posted_at FROM listener_questions q LEFT JOIN listener_replies r ON r.question_id=q.id WHERE q.link_key=?');
  const place = (name) => db.prepare('SELECT id FROM listener_places WHERE name=?').get(name)?.id ?? db.prepare('INSERT INTO listener_places (name) VALUES (?)').run(name).lastInsertRowid;
  const add = db.prepare(`INSERT INTO listener_questions (link,link_key,place_id,brand_id,asked,asked_deleted_at,wants_reply,added_at,due_at,late_at,closed_at,why_closed,skip_reason,found_by,found_in,there_at) VALUES (?,?,?,?,'',?,?,?,?,?,?,?,?,?,?,?)`);
  const quiet = db.prepare('INSERT INTO listener_quiet (author_key,until) VALUES (?,?) ON CONFLICT(author_key) DO UPDATE SET until=CASE WHEN until IS NULL OR excluded.until IS NULL THEN NULL ELSE MAX(until,excluded.until) END');
  const close = db.prepare('UPDATE listener_questions SET closed_at=?, why_closed=?, skip_reason=? WHERE id=?');
  for (const q of old.prepare(`SELECT q.*, p.name place, r.text, r.claude_text, r.copied_text, r.copied_at, r.posted_at, r.result, r.result_at, r.tool_ok FROM listener_questions q JOIN listener_places p ON p.id=q.place_id LEFT JOIN listener_replies r ON r.question_id=q.id WHERE q.link_key LIKE 'x:%'`).all()) {
    const asks = !q.closed_at && q.copied_at && !q.posted_at; // copied, and nobody said yet whether it was posted: that is asked again
    let m = mine.get(q.link_key); const had = !!m, at = asks ? null : q.closed_at ?? q.added_at, why = asks ? null : q.why_closed ?? 'late';
    if (!m) { m = { id: Number(add.run(q.link, q.link_key, place(q.place), q.brand_id, q.added_at, q.wants_reply, q.added_at, q.due_at, q.late_at, at, why, q.skip_reason, q.found_by, q.found_in, q.there_at).lastInsertRowid) }; db.prepare('INSERT INTO listener_replies (question_id,from_backup) VALUES (?,?)').run(m.id, q.copied_at && !q.posted_at ? 1 : 0); }
    else if (asks && !m.posted_at) close.run(null, null, null, m.id);
    else if (q.closed_at && !m.posted_at) close.run(q.closed_at, q.why_closed, q.skip_reason, m.id);
    // Never copied, so it can't have been posted: nothing to ask about, and it counts for nothing. What was written since comes along, and brings back a post that was still open
    if (!q.copied_at && !q.posted_at && !m.posted_at) { const typed = !!q.text && !q.closed_at; db.prepare(`UPDATE listener_replies SET copied_text=NULL, copied_at=NULL, from_backup=0, text=CASE WHEN ?1<>'' THEN ?1 ELSE text END, claude_text=CASE WHEN ?1<>'' THEN ?2 ELSE claude_text END WHERE question_id=?3`).run(q.text ?? '', q.claude_text, m.id); if (typed && had) close.run(null, null, null, m.id); }
    if (q.copied_at && !q.posted_at && !m.posted_at) { db.prepare('INSERT INTO listener_replies (question_id) VALUES (?) ON CONFLICT DO NOTHING').run(m.id); db.prepare('UPDATE listener_replies SET text=?, copied_text=?, copied_at=?, tool_ok=?, from_backup=1 WHERE question_id=?').run(q.text, q.copied_text, q.copied_at, q.tool_ok, m.id); db.prepare('UPDATE listener_questions SET author_key=NULL WHERE id=?').run(m.id); if (sameKey && q.author_key) quiet.run(q.author_key, q.copied_at + 7 * 86_400_000); }
    if (q.posted_at && !m.posted_at) {
      db.prepare('INSERT INTO listener_replies (question_id) VALUES (?) ON CONFLICT DO NOTHING').run(m.id); db.prepare('UPDATE listener_questions SET author_key=NULL WHERE id=?').run(m.id); // it was posted, whoever is left alone since
      db.prepare('UPDATE listener_replies SET text=?, copied_text=?, copied_at=?, tool_ok=?, from_backup=0 WHERE question_id=?').run(q.text, q.copied_text, q.copied_at, q.tool_ok, m.id); db.prepare('UPDATE listener_replies SET posted_at=?, result=?, result_at=? WHERE question_id=?').run(q.posted_at, q.result, q.result_at, m.id);
      close.run(q.closed_at, q.why_closed, q.skip_reason, m.id);
    }
  }
  if (sameKey) for (const x of old.prepare('SELECT author_key, until FROM listener_quiet').all()) quiet.run(x.author_key, x.until);
  const all = sameKey || !old.prepare('SELECT 1 FROM listener_quiet').get(); // scrambled with another key they would never match
  for (const l of old.prepare('SELECT day, part, started_at, ended_at, usd, found, error FROM listener_looks').all()) db.prepare('INSERT INTO listener_looks (day,part,started_at,ended_at,usd,found,error) VALUES (?,?,?,?,?,?,?) ON CONFLICT(day,part) DO UPDATE SET started_at=excluded.started_at, ended_at=excluded.ended_at, usd=excluded.usd, found=excluded.found, error=excluded.error').run(l.day, l.part, l.started_at, l.ended_at, l.usd, l.found, l.error);
  return all;
}

// Folds the newest changes into the one file. SQLite refuses while any other program has it open
function fold(file) {
  let db; try { db = new DatabaseSync(file); return db.prepare('PRAGMA journal_mode=DELETE').get().journal_mode === 'delete' ? 'ok' : 'in use'; }
  catch (e) { return [5, 6, 14].includes(e.errcode & 255) ? 'in use' : 'damaged'; } // busy, locked, can't open
  finally { try { db?.close(); } catch { /* never opened */ } }
}

export function restoreBackup({ file, backup, now = Date.now(), tools }) {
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
    `- Emails and posts that need your approval again: ${r.drafts}.`, '- Both mailboxes are paused. Posting to X, reading X for Listener, posting to the community and hands-off mode are off.',
    '- All agents are off. Turn them on again in Settings, Agents.',
    "- Old posts are not sent to the community by themselves. Change a post's words if it should go there.", '- Everyone has to sign in again. Check in People that only the right people can.',
    r.blockedLost ? "- The do-not-contact list is the old one: the file you had couldn't be read, or not completely. Add everyone who said no since then before you send anything, and delete again what you deleted for someone." : `- Everyone who said no since then is still blocked. Added from the file you had: ${r.blocked}.`,
    r.kept ? `- The file you had is kept in ${r.kept}` : null, '',
    'Now start the app. Compare the drafts with the Sent folder in Gmail, and with X, before you resume.'].filter(x => x !== null).join('\n'));
}
