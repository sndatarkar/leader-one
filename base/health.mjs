// base.health: what works and what doesn't. Each line: { id, name, state: 'works' | 'broken' | 'not checked', since, why, fix }.
// It only looks at what is set up and switched on. A look that fails says "not checked", never "works".
import fs from 'node:fs';
import path from 'node:path';
import { findBrowser } from './browser.mjs';
import { BOXES, boxOf } from './email/boxes.mjs';
import { INBOX_FRESH, sendingState } from './email/limits.mjs';
import { isCold } from './email/out.mjs';
import { googleOf } from './look.mjs';
import { NAME } from './name.mjs';
import { needs } from './ui/agents.mjs';

const HOUR = 3_600_000, DAY = 24 * HOUR, GB = 1024 ** 3, LEAST = 2 * GB;
const line = (id, name) => { const say = (state) => (why = null, fix = null, since = null) => ({ id, name, state, since, why, fix }); return { works: say('works'), broken: say('broken'), unknown: say('not checked') }; };
const free = (b) => { if (b.outside.freeSpace) return b.outside.freeSpace(); const s = fs.statfsSync(path.dirname(b.db.location())); return s.bavail * s.bsize; };

// Approved emails that are still here, as a line, or null. rows: { at, cold }. To people who never answered a few leave each day, in sending hours, so those may wait,
// unless none has left for days. left: when the last of those did. // Anything else leaves within minutes, and goes back to a person after a working day: it is told before that
const stuck = (rows, paused, now, left = 0) => { const n = paused ? rows.length : rows.filter(r => (r.cold ? now - Math.max(r.at, left) > 4 * DAY : now - r.at > 3 * HOUR)).length, are = n === 1 ? 'email' : 'emails'; return !n ? null : paused ? [`Sending is paused, and ${n} approved ${are} ${n === 1 ? 'waits' : 'wait'}.`, 'Resume it in Settings.'] : [`${n} approved ${are} ${n === 1 ? 'has' : 'have'} waited too long.`, 'Look at them in Mailer.']; };
// For a tool with a list of its own. Nothing while all is well
export function sendingHealth(b, box, id, name, rows, left) { const say = line(id, `Sending in ${name}`), why = stuck(rows, sendingState(boxOf(b, box)).paused, b.now(), left); return why ? [say.broken(why[0], why[1].replace('Mailer', name))] : []; }
function mailbox(b, name) {
  const mine = boxOf(b, name), s = sendingState(mine), i = mine.getSetting('inbox', {}), brands = b.brands.all().filter(x => b.brands.own(x.id).mailbox === name), say = line(`mailbox-${name}`, `Email${brands[0] ? ` of ${brands[0].name}` : ''}`);
  if (!b.email.box(name).ready()) return s.live ? say.broken('The mailbox is not connected.', 'Add its address and app password to the .env file.') : null;
  if (i.error) return say.broken(i.error, 'Look at the mailbox in Settings.', i.lastOkAt ?? null);
  if (s.paused && s.pausedReason !== 'Paused by hand.') return say.broken(s.pausedReason, 'Put it right, then resume sending in Settings.', s.pausedAt ?? null);
  if (!(Math.abs(b.now() - (i.lastOkAt ?? 0)) <= 2 * INBOX_FRESH)) return say.unknown('Replies were not read in the last 30 minutes.', 'Look at the mailbox in Settings.', i.lastOkAt ?? null);
  const why = stuck(b.email.rows(['waiting'], 1000).filter(m => brands.some(x => x.id === m.brand_id)).map(m => ({ at: m.approved_at, cold: isCold(b, m) })), s.paused, b.now()); return why ? say.broken(...why) : s.paused ? null : say.works(); // paused by hand is not "working"
}
function backup(b) {
  const first = b.getSetting('backupFirst', null), second = b.getSetting('backupFolder', '') ? b.getSetting('backupSecond', null) : null, say = line('backup', 'Backup'), fix = 'Look at Backups in Settings.';
  if (!first) return say.unknown('No backup was made yet.', fix); if (!first.ok) return say.broken(first.message, fix, first.at);
  if (b.now() - first.at > 2 * DAY) return say.broken('The last good backup is more than two days old.', fix, first.at); return second && !second.ok ? say.broken(second.message, fix, second.at) : say.works(null, null, first.at);
}
function disk(b) { const say = line('disk', 'Space on the disk'), left = free(b); return left < LEAST ? say.broken(`Only ${(left / GB).toFixed(1)} GB is free.`, 'Delete or move something large.') : say.works(); }
const browser = (b) => { const say = line('browser', 'Pictures and PDFs'); return b.outside.browser || findBrowser() ? say.works() : say.broken('There is no Chrome or Edge.', 'Install Google Chrome or Microsoft Edge.'); };
async function docker(b) { const say = line('docker', 'Google Maps search'); return await googleOf(b).ready() ? say.works() : say.broken("Docker isn't open.", 'Open Docker.'); }

// One line for all agents that are on. a: what makeAgents says, or null
function agentsLine(a) {
  if (!a) return null; const say = line('agents', 'Agents'); if (a.ok) return say.works();
  if (a.why === 'offline') return say.unknown('There is no connection to Claude.', 'They try again by themselves.'); // it passes by itself, so it is no fault to put right
  if (a.why === 'restart') return say.broken(`${NAME} was updated.`, 'Close its window and start it again.'); if (a.why === 'failed') return say.broken(`${a.tools.join(', ')} ${a.tools.length === 1 ? 'is' : 'are'} paused. ${a.error}`, 'Look in Settings, Agents, then press Resume.');
  const [why, fix] = needs(a.why); return say.broken(why, `${fix} Then press Look again in Settings, Agents.`);
}

// tools: { id, name, why, on, needs, parts }. user: the owner. agents(): see agentsLine
export async function health(b, tools, user, agents = () => null) {
  const out = [], on = tools.filter(t => t.on), need = (what) => on.some(t => t.needs.includes(what));
  const look = async (id, name, run) => { try { out.push(...[await run()].flat().filter(Boolean)); } catch (e) { console.error(`Checking ${name}:`, e.message); out.push(line(id, name).unknown("The app couldn't look.")); } };
  for (const name of BOXES) await look(`mailbox-${name}`, 'Email', () => mailbox(b, name));
  await look('backup', 'Backup', () => backup(b)); await look('disk', 'Space on the disk', () => disk(b));
  if (need('chrome')) await look('browser', 'Pictures and PDFs', () => browser(b)); if (need('docker')) await look('docker', 'Google Maps search', () => docker(b));
  await look('agents', 'Agents', () => agentsLine(agents()));
  for (const t of on) {
    const say = line(`tool-${t.id}`, t.name), again = `Restart ${NAME}. If it stays, ask for help.`; if (!t.parts) { out.push(say.broken(t.why ? "It couldn't start." : "It isn't ready.", again)); continue; }
    if (t.parts.health) await look(`${t.id}-health`, t.name, () => t.parts.health());
    try { t.parts.today(user); } catch { out.push(say.broken("Its list couldn't be read, so something may be missing in Today.", again)); continue; }
    const bad = t.parts.jobs.filter(j => b.db.prepare('SELECT 1 FROM job_runs WHERE tool=? AND job=? AND ok=0').get(t.id, j.name)); if (bad.length) out.push(say.broken(`Stopped with an error: ${bad.map(j => j.name).join(', ')}.`, again));
  }
  return out;
}
