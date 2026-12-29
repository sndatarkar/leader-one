// The rules every folder in tools/ must keep, from ARCHITECTURE.md. Returns what is wrong, in words.
import fs from 'node:fs';
import path from 'node:path';
import { openDb, runChanges } from '../../base/changes.mjs';
import { OLD_ACTIONS, TOOLS } from '../../base/old-tools.mjs';
import { changeTools, findTools, makeTools } from '../../base/tools.mjs';
import { initOutreach } from '../../outreach/db.mjs';

const BASE = path.resolve(import.meta.dirname, '..', '..', 'base');
const schema = (db) => new Map(db.prepare(`SELECT name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'`).all().map(r => [r.name, r.sql]));
const noComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;{(])\/\/.*$/gm, '$1');

export async function checkRules(dir) {
  const bad = [], found = await findTools(dir), db = openDb(':memory:'), quiet = () => {}; runChanges(db, TOOLS);
  const owner = new Map([...schema(db).keys()].map(t => [t, 'the base or an older tool']));
  for (const f of found) {
    const before = schema(db); changeTools(db, [f], { log: quiet }); const after = schema(db);
    for (const [name, sql] of before) if (after.get(name) !== sql) bad.push(`${f.id}: its change touches ${name}, which belongs to ${owner.get(name)}`);
    for (const name of after.keys()) if (!owner.has(name)) owner.set(name, f.id);
  }
  for (const t of makeTools({ O: initOutreach(db), found, taken: OLD_ACTIONS, log: quiet }).list()) if (t.why) bad.push(`${t.id}: ${t.why}`);
  for (const f of found) for (const file of fs.readdirSync(path.join(dir, f.id), { recursive: true }).filter(x => x.endsWith('.mjs'))) {
    const own = path.resolve(dir, f.id), full = path.join(own, file), code = noComments(fs.readFileSync(full, 'utf8')), say = (what) => bad.push(`${f.id}/${file.replaceAll('\\', '/')}: ${what}`), rules = path.basename(file) === 'rules.mjs', screen = path.basename(file) === 'screen.mjs';
    for (const m of code.matchAll(/\b(?:from|import)\s*\(?\s*(['"`])([^'"`]+)\1/g)) {
      const to = m[2].startsWith('.') ? path.resolve(path.dirname(full), m[2]) : null, inside = (d) => to?.startsWith(d + path.sep);
      if (to ? !inside(own) && !inside(BASE) : rules || !m[2].startsWith('node:')) say(`it may not load ${m[2]}`);
    }
    if (!screen && /\bDate\.now\b|\bnew Date\(\s*\)|\bnew Date\b(?!\s*\()/.test(code)) say('it has a clock of its own. Use base.now()');
    if (!screen && /\bset(Interval|Timeout)\s*\(/.test(code)) say('it runs work by itself. List it under jobs');
    if (rules && /\bfetch\s*\(|\.prepare\s*\(|\.exec\s*\(\s*['"`][A-Z]/.test(code)) say('rules are plain functions: no database and no internet');
    if (/\bconsole\.log\b/.test(code) && !screen) say("console.log breaks Claude's connection. Use console.error");
    for (const m of code.matchAll(/\b(?:FROM|JOIN|INTO|UPDATE|TABLE|EXISTS|ON)\s+["[]?([a-z_][a-z0-9_]*)/g)) if (owner.has(m[1]) && owner.get(m[1]) !== f.id) say(`it uses ${m[1]}, which belongs to ${owner.get(m[1])}`);
  }
  return bad;
}
