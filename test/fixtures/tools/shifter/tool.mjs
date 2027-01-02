// A made-up tool whose agent works in shifts, one brand in each. work() gives the things of both brands on purpose, so the tests prove that the base keeps them apart.
const schema = { type: 'object', properties: {} };
export const LIST = [{ brandId: 2, days: [0, 3, 4, 5, 6], from: 600, to: 750, runs: 8, checks: 3 }, { brandId: 1, days: [0, 3, 4, 5, 6], from: 900, to: 1050, runs: 8, checks: 3 }];
export default {
  id: 'shifter', name: 'Shifter', group: 'keep', job: 'Looks after the things of two brands', access: 'owner', needs: [], takes: [],
  changes: [{ n: 1, name: 'things', up(db) { db.exec(`CREATE TABLE shifter_things (id INTEGER PRIMARY KEY, brand_id INTEGER NOT NULL, kind TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'open', text TEXT)`); } }],
  start(b) {
    const { db } = b, one = (id) => db.prepare('SELECT * FROM shifter_things WHERE id=?').get(Number(id) || 0), open = (kind) => db.prepare(`SELECT * FROM shifter_things WHERE state='open' AND kind=? ORDER BY id`).all(kind);
    const refOf = (x) => `${x.brand_id}:${x.kind}:${x.id}`, refIn = (a) => { const x = one(a.id); return x && refOf(x); }, draftOf = (draft) => { const x = one(/^s(\d+)$/.exec(draft)?.[1]); return x?.state === 'draft' ? x : null; };
    const list = (kind) => ({ name: `things_to_${kind}`, description: 'Lists its things.', inputSchema: schema, onlyInRun: true, run: (_, task) => ({ things: open(kind).filter(x => task.refs.has(refOf(x))).map(x => ({ id: x.id })) }) });
    const save = (name) => ({ name, description: 'Saves one.', inputSchema: schema, onlyInRun: true, run({ id, text }) { db.prepare(`UPDATE shifter_things SET state='saved', text=? WHERE id=?`).run(text, id); return { ok: true }; } });
    const kind = (id, saves, limit) => ({ id, says: [`thing to ${id}`, `things to ${id}`], most: 5, list: `things_to_${id}`, uses: {}, saves: { [saves]: refIn }, gather: false, limit, about: (ref) => ({ brandId: Number(ref.split(':')[0]) }), work: () => open(id).map(x => ({ ref: refOf(x) })) });
    return {
      today: () => [], routes: [], jobs: [],
      claude: [list('find'), save('save_find'), list('check'), save('save_found_check')],
      agent: {
        job: 'Looks after things', shifts: () => b.getSetting('shifter', LIST),
        kinds: [kind('find', 'save_find', 'write'), kind('check', 'save_found_check', 'check')],
        rewrite: {
          read(draft) { const x = draftOf(draft); return x && { fields: { text: x.text }, facts: {}, rules: 'Be kind.', brandId: x.brand_id, customerId: null, agent: 'shifter', runId: null }; },
          save(draft, { text }) { db.prepare('UPDATE shifter_things SET text=? WHERE id=?').run(text, draftOf(draft).id); return { ok: true }; },
        },
      },
    };
  },
};
