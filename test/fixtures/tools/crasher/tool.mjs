// A made-up tool whose database change breaks.
export default {
  id: 'crasher', name: 'Crasher', group: 'keep', job: 'Breaks', access: 'team', needs: [], takes: [],
  changes: [{ n: 1, name: 'half a table', up(db) { db.exec('CREATE TABLE crasher_half (a); NOT SQL'); } }],
  start: () => ({ today: () => [], routes: [{ method: 'GET', path: '/x', who: 'team', run: () => ({ ok: true }) }], jobs: [], claude: [] }),
};
