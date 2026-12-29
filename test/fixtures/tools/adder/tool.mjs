// A made-up tool that does everything a tool may do.
import { total } from './rules.mjs';

export default {
  id: 'adder', name: 'Adder', group: 'keep', job: 'Adds up numbers', access: 'team', needs: [], takes: [],
  changes: [{ n: 1, name: 'numbers', up(db) { db.exec('CREATE TABLE adder_numbers (id INTEGER PRIMARY KEY, amount INTEGER NOT NULL)'); } }],
  start({ db, now, together }) {
    const add = (amount) => db.prepare('INSERT INTO adder_numbers (amount) VALUES (?)').run(amount), all = () => db.prepare('SELECT * FROM adder_numbers').all().map(r => ({ ...r }));
    return {
      today: () => [],
      routes: [
        { method: 'GET', path: '/numbers', who: 'team', run: ({ user, query }) => ({ numbers: all(), total: total(all()), by: user.name, query }) },
        { method: 'POST', path: '/numbers', who: 'team', run({ body }) { if (!Number.isInteger(body.amount)) return { error: 'Enter a whole number.' }; add(body.amount); return { ok: true, said: 'Added' }; } },
        { method: 'POST', path: '/numbers/:id/remove', who: 'owner', run({ params }) { db.prepare('DELETE FROM adder_numbers WHERE id=?').run(params.id); } },
        { method: 'POST', path: '/break', who: 'team', run() { together(() => { add(99); throw new Error('secret detail'); }); } },
        { method: 'POST', path: '/forget', who: 'team', run() { Promise.reject(new Error('a forgotten await')); } },
      ],
      jobs: [{ name: 'tick', every: 1000, run() { add(1); } }, { name: 'fall', every: 1000, run() { throw new Error('it fell'); } }],
      claude: [{ name: 'numbers_to_read', description: 'Lists the numbers.', inputSchema: { type: 'object', properties: {} }, run: () => ({ total: total(all()), at: now() }) },
        { name: 'numbers_to_forget', description: 'Forgets to wait.', inputSchema: { type: 'object', properties: {} }, run() { Promise.reject(new Error('a forgotten await')); } }],
    };
  },
};
