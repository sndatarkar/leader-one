// A made-up tool only for the people the owner names. It may load what is in base/.
import { NAME } from '../../../../base/name.mjs';

export default {
  id: 'namer', name: 'Namer', group: 'find', job: `Keeps a secret of ${NAME}`, access: 'named', needs: [], takes: [], changes: [],
  start: () => ({ today: () => [], routes: [{ method: 'GET', path: '/secret', who: 'team', run: () => ({ secret: 'sample' }) }], jobs: [], claude: [{ name: 'secret_to_read', description: 'Reads it.', inputSchema: { type: 'object', properties: {} }, run: () => ({ secret: 'sample' }) }] }),
};
