// The software's name is written in one place, so it can change.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NAME } from '../base/name.mjs';
import { startApp } from './helpers/server.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const inside = (dir, kind) => fs.existsSync(path.join(ROOT, dir)) ? fs.readdirSync(path.join(ROOT, dir), { recursive: true }).filter(f => kind.test(f)).map(f => path.join(dir, f)) : [];
const files = [...fs.readdirSync(ROOT).filter(f => /\.(mjs|ps1)$/.test(f)), ...['base', 'tools', 'gmaps', 'outreach', 'poster', 'prospects'].flatMap(d => inside(d, /\.mjs$/)), ...inside('windows', /\.(cmd|ps1)$/), ...inside(path.join('base', 'ui'), /\.(html|css)$/), path.join('public', 'index.html')];
// things outside the code depend on these. CLAUDE.md lists them
const KEEP = [/'Leader-One backups'/g, /'Leader-One\.lnk'/g, /compatible; Leader-One/g, /was called Leader-One/g];

test('the old name is only where it must stay, and the new one only in base/name.mjs', () => {
  assert.ok(files.length > 60);
  for (const f of files) {
    const text = KEEP.reduce((s, re) => s.replace(re, ''), read(f)); assert.doesNotMatch(text, /leader-one(?!['\\])/i, f);
    if (f !== path.join('base', 'name.mjs')) assert.ok(!text.split('\n').some(l => new RegExp(`\\b${NAME}\\b`).test(l.replace(/\/\/.*|<!--.*|^\s*(rem|#) .*/i, ''))), `${f} writes ${NAME} itself`);
  }
});

let app; before(async () => { app = await startApp(); }); after(() => app.stop());
test('every page a person opens shows it, and no gap is left open', async () => {
  const first = await (await app.req('/')).text(); assert.match(first, new RegExp(`Set up ${NAME}`));
  const owner = await app.owner(), signIn = await (await app.req('/')).text(), page = await (await app.req('/', { as: owner })).text(), old = await (await app.req('/old', { as: owner })).text();
  assert.match(signIn, new RegExp(`<h1>${NAME}</h1>`)); assert.match(old, new RegExp(`<title>${NAME}</title>`)); assert.match(page, new RegExp(`<title>[^<]*${NAME}[^<]*</title>`));
  for (const html of [first, signIn, page, old]) { assert.doesNotMatch(html, /\{\{name\}\}|leader-one/i); }
  assert.match(app.output(), new RegExp(`${NAME} → http://localhost:${app.port}`));
});
