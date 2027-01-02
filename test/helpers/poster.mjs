// Poster with its agent: the app and Claude's connection as two sets of tools on one database. Nothing here starts Claude, a browser or the internet.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { claim, end } from '../../base/agents/runs.mjs';
import { allTools, makeTools } from '../../base/tools.mjs';
import { saveAgentWords } from '../../tools/poster/db.mjs';
import { makeOffice } from './base.mjs';

export const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, found = (await allTools()).found.filter(f => f.id === 'poster');
export const at = (hhmm, day = '2026-12-25') => Date.parse(`${day}T${hhmm}:00+05:30`);
export const good = (r) => { assert.equal(r?.error, undefined, r?.error); return r; }, fails = (r, re) => assert.match(r?.error ?? 'no error', re);
export const PNG = Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), Buffer.from('a picture')]);
// Shapes and lines that have nothing in common, so a test can write many posts
const WORDS = 'kettle ladder comet button violin harbour pepper lantern marble walnut ribbon anchor magnet pillow thunder saddle orchid hammer velvet pigeon copper mango siren tunnel falcon jigsaw cactus bishop napkin turbine'.split(' '); let n = 0;
export const shape = () => `${WORDS[n++ % WORDS.length]} ${WORDS[(n * 7) % WORDS.length]}${n} ${WORDS[(n * 11) % WORDS.length]}x${n}`;
export const PAGE = { mood: 'riso', layout: 'stack', description: 'A page that says the kettle is on holiday.', parts: [{ kind: 'big', text: 'The kettle is on holiday' }] };

export function office({ how = 'I write short and dry.', sparks = '', now = at('11:00'), outside = {} } = {}) {
  const w = makeOffice(), data = fs.mkdtempSync(path.join(os.tmpdir(), 'poster-data-')), asked = [], browser = { pictures: async (html, sizes) => { asked.push({ html, sizes }); return [Buffer.concat([PNG, createHash('sha256').update(html).digest()])]; } }; w.clock.t = now;
  const o = { data, browser, get: async () => { throw new Error('offline'); }, ...outside }, make = (run) => makeTools({ O: w.O, found, now: w.clock.now, outside: o, log: (...a) => said.push(a.join(' ')), ...(run && { run }) }), said = [], tools = make(), b = tools.base;
  saveAgentWords(w.O, { how, sparks }, w.owner);
  const agent = found[0].tool.start(makeTools({ O: w.O, found, now: w.clock.now, outside: o, log() {} }).base).agent;
  const work = (id) => { w.db.exec('PRAGMA query_only=ON'); try { return agent.kinds.find(k => k.id === id).work().map(x => x.ref); } finally { w.db.exec('PRAGMA query_only=OFF'); } };
  const run = (kind, refs = work(kind), lane = 'work') => { const r = claim(b, { tool: 'poster', kind, lane, refs }); assert.ok(r, `no run of ${kind} could start`); const c = make(r.id).claude; return { id: r.id, refs: r.refs, names: () => c.list().map(x => x.name), call: async (name, args) => c.call(name, args), stop: (state = 'done') => end(b, r.id, { state }) }; };
  const ask = async (as, method, p, body = {}, tool = 'poster') => { const r = await tools.answer(as, method, new URL(`http://localhost/api/${tool}${p}`), async () => JSON.stringify(body)); return { code: r.code, ...r.data }; };
  const row = (id) => ({ ...w.db.prepare('SELECT * FROM poster_posts WHERE id=?').get(id) }), draft = (d = {}) => ({ voice: 'founder', lane: 'planned', kind: 'joke', text: `A short line, number ${++n}`, shape: shape(), ...d });
  const yes = async (id, as = w.owner) => ask(as, 'POST', `/posts/${id}/approve`, { seen: (await shown(id))?.version, picture: row(id).picture_json ? (await ask(as, 'GET', `/posts/${id}/picture`)).made : undefined }); // as the page does it
  // One round in which the agent saves these posts
  async function round(...posts) { const r = run('round'), x = good(await r.call('poster_round', {})), ids = []; for (const p of posts) ids.push(good(await r.call('save_agent_post', { round: x.round, ...draft(p) })).id); good(await r.call('finish_round', { round: x.round, reason: 'Done' })); r.stop(); w.clock.add(91 * MIN); return ids; }
  const shown = async (id, as = w.owner) => { const c = await ask(as, 'GET', '/calendar?days=42'); return [...c.attention, ...c.unplaced, ...c.posts].find(p => p.id === id); };
  const comment = (id, text, as = w.owner) => ask(as, 'POST', '/agents/comments', { tool: 'poster', ref: `p${id}`, text }, 'base');
  const rewriting = () => { const c = w.db.prepare('SELECT id, length(text) n FROM agent_comments WHERE done_at IS NULL ORDER BY id DESC').get(); return run('comment', [`comment:${c.id}:${c.n}`], 'talk'); };
  const checking = async (ids, d = {}) => { const r = run('check'), list = good(await r.call('posts_to_check')).posts, out = []; for (const p of list.filter(p => ids.includes(p.id))) out.push(await r.call('save_check', { id: p.id, seen: p.seen, facts: [], wrong: '', sensitive: '', ...d })); r.stop(); return out; };
  return { ...w, b, tools, agent, work, run, ask, row, draft, round, shown, comment, yes, rewriting, checking, said, drawn: asked, data, clean: () => fs.rmSync(data, { recursive: true, force: true }) };
}
