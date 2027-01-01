// The rules every folder in tools/ must keep, from ARCHITECTURE.md. Returns what is wrong, in words.
import fs from 'node:fs';
import path from 'node:path';
import { openDb, runChanges } from '../../base/changes.mjs';
import { TOOLS } from '../../base/old-tools.mjs';
import { changeTools, findTools, makeTools } from '../../base/tools.mjs';
import { initOutreach } from '../../outreach/db.mjs';

const BASE = path.resolve(import.meta.dirname, '..', '..', 'base');
const schema = (db) => new Map(db.prepare(`SELECT name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'`).all().map(r => [r.name, r.sql]));
const noComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;{(])\/\/.*$/gm, '$1');

// The tables a piece of SQL names. ponytail: a table name kept in a variable gets past it. SQLite's own authorizer sees those too, once every PC has a Node that offers it
function tablesIn(sql) {
  const lists = [...sql.matchAll(/\bfrom\b([^()]*?)(?=\b(?:where|order|group|limit|left|inner|cross|join|union|returning)\b|[();]|$)/gi)].flatMap(m => m[1].split(','));
  const single = [...sql.matchAll(/\b(?:join|into|update(?:\s+or\s+\w+)?|table(?:\s+if(?:\s+not)?\s+exists)?|on)\s+([\w."[\]`]+)/gi)].map(m => m[1]);
  return new Set([...lists, ...single].map(x => x.trim().split(/\s+/)[0].replace(/["[\]`]/g, '').replace(/^main\./i, '').toLowerCase()));
}

export async function checkRules(dir) {
  const bad = [], found = await findTools(dir), db = openDb(':memory:'), quiet = () => {}; runChanges(db, TOOLS);
  const owner = new Map([...schema(db).keys()].map(t => [t, 'the base or an older tool']));
  // Leader's changes and Mailer's first one stand in the old list, because the others need them. The tables are theirs all the same
  if (found.some(f => f.id === 'mailer')) for (const [name, sql] of schema(db)) if (/^(messages|replies|analyses|offers|api_usage)$/.test(name) || /\bON (messages|replies|analyses|offers|api_usage)\b/.test(sql ?? '')) owner.set(name, 'mailer');
  if (found.some(f => f.id === 'leader')) for (const [name, sql] of schema(db)) if (/^(sources|jobs|searches|gmaps_leads|schedules|outreach_sends|review_counts|lead_scores|lead_labels)$/.test(name) || /\bON (sources|jobs|searches|gmaps_leads|schedules|outreach_sends|review_counts|lead_scores|lead_labels)\b/.test(sql ?? '')) owner.set(name, 'leader');
  if (found.some(f => f.id === 'prospector')) for (const [name, sql] of schema(db)) if (/^prospects?(_\w+)?$/.test(name) || /\bON prospects?(_\w+)?\b/.test(sql ?? '')) owner.set(name, 'prospector');
  for (const f of found) {
    const before = schema(db); changeTools(db, [f], { log: quiet }); const after = schema(db);
    for (const [name, sql] of before) if (after.get(name) !== sql && owner.get(name) !== f.id) bad.push(`${f.id}: its change touches ${name}, which belongs to ${owner.get(name)}`);
    for (const name of after.keys()) if (!owner.has(name)) owner.set(name, f.id);
  }
  for (const f of found) if (f.tool && !f.tool.restored) for (const [name, who] of owner) if (who === f.id && db.prepare(`SELECT 1 FROM pragma_table_info(?) WHERE name IN ('approved_by','approved_at')`).get(name)) bad.push(`${f.id}: ${name} holds approvals, so it needs restored(db)`);
  for (const t of makeTools({ O: initOutreach(db), found, log: quiet }).list()) if (t.why) bad.push(`${t.id}: ${t.why}`);
  for (const f of found) for (const file of fs.readdirSync(path.join(dir, f.id), { recursive: true }).filter(x => /\.[cm]?js$/.test(x))) {
    if (!file.endsWith('.mjs')) { bad.push(`${f.id}/${file}: name it .mjs, so these checks read it`); continue; }
    const own = path.resolve(dir, f.id), full = path.join(own, file), code = noComments(fs.readFileSync(full, 'utf8')), say = (what) => bad.push(`${f.id}/${file.replaceAll('\\', '/')}: ${what}`), rules = path.basename(file) === 'rules.mjs', screen = file === 'screen.mjs';
    for (const m of code.matchAll(/(?<!\/)\b(?:import\s*\(\s*|import\s*|(?:import|export)\b[^;'"`]*?\bfrom\s*)(['"`])([^'"`]+)\1/g)) {
      const to = m[2].startsWith('.') ? path.resolve(path.dirname(full), m[2]) : null, inside = (d) => to?.startsWith(d + path.sep);
      if (to ? !inside(own) && !inside(BASE) : rules || !m[2].startsWith('node:')) say(`it may not load ${m[2]}`);
    }
    if (!screen && /\bDate\.now\b|\bDate\(\s*\)|\bnew Date\b(?!\s*\()|=\s*Date\b(?!\.(?:parse|UTC)\()/.test(code)) say('it has a clock of its own. Use base.now()');
    if (!screen && /\bset(Interval|Timeout|Immediate)\s*\(/.test(code)) say('it runs work by itself. List it under jobs');
    if (rules && /\bfetch\s*\(|\.prepare\s*\(|\.exec\s*\(\s*['"`][A-Z]/.test(code)) say('rules are plain functions: no database and no internet');
    if (!screen && /\bconsole\.(log|info|debug)\b|\bprocess\.(stdout|exit)\b/.test(code)) say("it may stop or break Claude's connection. Use console.error, and never process.exit");
    if (/\bcreateRequire\b|\bimport\s*\(\s*[^'"`\s]/.test(code)) say('it hides what it loads');
    for (const [, , sql] of code.matchAll(/(['"`])((?:\\[\s\S]|(?!\1)[^\\])*)\1/g)) {
      if (/^\s*(begin|commit|rollback|savepoint)\b/i.test(sql)) say('it starts or ends "all or nothing" by itself. Use base.together()');
      if (/^\s*(select|insert|update|delete|with|create|alter|drop|replace)\b/i.test(sql)) for (const t of tablesIn(sql)) if (owner.has(t) && owner.get(t) !== f.id) say(`it uses ${t}, which belongs to ${owner.get(t)}`);
    }
  }
  return bad;
}
