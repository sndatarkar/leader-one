// A made-up tool whose agent uses everything an agent may have, except the web, which is Poster's alone.
import { printOf } from '../../../../base/agents/checks.mjs';
import { refuseBlocked } from '../../../../base/changes.mjs';

const TEAM = { id: -1, role: 'gtm_engineer', active: 1 }, schema = { type: 'object', properties: {} };
export default {
  id: 'writer', name: 'Writer', group: 'talk', job: 'Writes letters', access: 'team', needs: [], takes: [],
  changes: [{ n: 1, name: 'letters', up(db) {
    db.exec(`CREATE TABLE writer_letters (id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE, subject TEXT, body TEXT, agent TEXT, run INTEGER, state TEXT NOT NULL DEFAULT 'empty', back TEXT);
      CREATE TABLE writer_talk (id INTEGER PRIMARY KEY, question TEXT NOT NULL, answer TEXT)`); refuseBlocked(db, 'writer_letters');
  } }],
  start(b) {
    const { db } = b, all = (sql, ...a) => db.prepare(sql).all(...a), one = (id) => db.prepare('SELECT * FROM writer_letters WHERE id=?').get(Number(id) || 0), letters = (state) => all('SELECT * FROM writer_letters WHERE state=? ORDER BY id', state).filter(l => !b.customers.get(l.customer_id, TEAM)?.never);
    const refOf = (a) => `letter:${a.id}`, draftOf = (draft) => { const l = one(/^l(\d+)$/.exec(draft)?.[1]); return l?.state === 'draft' ? l : null; }, fields = (l) => ({ subject: l.subject, body: l.body });
    const read = (draft) => { const l = draftOf(draft); return l && { fields: fields(l), facts: { name: b.customers.get(l.customer_id, TEAM)?.name, phone: '90000 12345' }, rules: 'Be kind.', customerId: l.customer_id, agent: l.agent, runId: l.run }; };
    const write = (l, { subject, body }, task) => { db.prepare(`UPDATE writer_letters SET subject=?, body=?, state='draft', agent=?, run=? WHERE id=?`).run(subject, body, task.agent, task.runId, l.id); return { ok: true }; };
    const mine = (task, ref) => (task.refs ? task.refs.has(ref) : !task.taken.has(ref)), team = (method, path, run) => ({ method, path, who: 'team', run });
    const finish = (how) => ({ user, params, body }) => b.undo.around(user, () => {
      const l = draftOf(`l${params.id}`); if (!l) return { error: 'It is done already.' }; const after = body.body ?? l.body, d = { tool: 'writer', draft: `l${l.id}`, ref: `letter:${l.id}`, kind: 'letter', brandId: 1, agent: l.agent, runId: l.run, customerId: l.customer_id };
      const r = b.agents.decided({ ...d, ...(how === 'approved' ? { result: 'approved', before: l.body, after } : { result: 'skipped', reason: 'draft' }) }, user); if (r.error) return r;
      db.prepare(`UPDATE writer_letters SET state='done', body=? WHERE id=?`).run(after, l.id); return { ok: true, said: 'Done' };
    }, () => { db.prepare(`UPDATE writer_letters SET state='draft' WHERE id=?`).run(Number(params.id)); });
    return {
      today: () => letters('draft').map(l => ({ id: `letter-${l.id}`, type: 'email', customerId: l.customer_id, brandId: 1, title: b.customers.get(l.customer_id, TEAM)?.name, line: 'A letter to read', dueAt: b.now(), when: 'day', approve: true, weight: l.id })),
      evening: () => [`${letters('draft').length} letters to read.`, 'Call 90000 12345.', 'Third.', 'Fourth.', 5],
      routes: [team('POST', '/letters/:id/approve', finish('approved')), team('POST', '/letters/:id/skip', finish('skipped')), team('POST', '/letters/:id/open', ({ user, params }) => { const l = one(params.id); return b.agents.opened({ tool: 'writer', draft: `l${l.id}`, kind: 'letter', brandId: 1, agent: l.agent, runId: l.run, customerId: l.customer_id }, user); })],
      jobs: [],
      claude: [
        { name: 'letters_to_write', description: 'Lists the letters to write.', inputSchema: schema, run: (_, task) => ({ letters: letters('empty').filter(l => mine(task, refOf(l))).map(l => ({ id: l.id })) }) },
        { name: 'read_letter', description: 'Reads one.', inputSchema: schema, run: ({ id }) => ({ id }) },
        { name: 'save_letter', description: 'Saves one.', inputSchema: schema, run: ({ id, subject, body }, task) => { const l = one(id); return l?.state === 'empty' ? write(l, { subject, body }, task) : { error: 'This letter is written already.' }; } },
        { name: 'talk_to_answer', description: 'Lists the questions.', inputSchema: schema, run: () => ({ questions: all('SELECT id, question FROM writer_talk WHERE answer IS NULL') }) },
        { name: 'save_talk', description: 'Answers one.', inputSchema: schema, run: ({ id, answer }) => { db.prepare('UPDATE writer_talk SET answer=? WHERE id=?').run(answer, id); } },
        { name: 'letters_to_look_at', description: 'Lists letters to look at.', inputSchema: schema, run: () => ({ letters: [] }) },
        { name: 'save_look', description: 'Saves a look.', inputSchema: schema, run: () => {} },
      ],
      agent: {
        job: 'Writes letters. You send them', runs: 20,
        kinds: [
          { id: 'letter', says: ['letter to write', 'letters to write'], most: 5, list: 'letters_to_write', uses: { read_letter: refOf }, saves: { save_letter: refOf }, web: false, drafts: true, lane: 'work', hours: null, gather: true, limit: 'write', asks: true, about: (ref) => ({ customerId: one(ref.slice(7))?.customer_id, brandId: 1 }), work: () => letters('empty').map(l => ({ ref: refOf(l) })) },
          { id: 'look', says: ['letter to look at', 'letters to look at'], most: 10, list: 'letters_to_look_at', uses: {}, saves: { save_look: (a) => `look:${a.id}` }, limit: 'check', work: () => [] },
          { id: 'talk', says: ['question', 'questions'], most: 1, list: 'talk_to_answer', uses: {}, saves: { save_talk: (a) => `talk:${a.id}` }, lane: 'talk', hours: 'always', gather: false, limit: 'talk', work: () => all('SELECT id FROM writer_talk WHERE answer IS NULL ORDER BY id').map(t => ({ ref: `talk:${t.id}` })) },
        ],
        drafts: { unchecked: () => letters('draft').filter(l => l.agent).map(l => ({ draft: `l${l.id}`, print: printOf(fields(l)) })), read, wrong(draft, why) { db.prepare('UPDATE writer_letters SET back=? WHERE id=?').run(why, draftOf(draft).id); } },
        results: () => [{ group: null, area: null, n: { wrote: all(`SELECT id FROM writer_letters WHERE state='done'`).length } }],
        rewrite: { asks: true, read, save: (draft, words, task) => (!task.earlier && /₹/.test(words.body) ? { error: 'Leave out the price.' } : write(draftOf(draft), words, task)) },
        rehearse: () => null,
        earn: ['letter'],
      },
    };
  },
};
