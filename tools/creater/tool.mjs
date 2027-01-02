// Creater: looks after the website and the content of each brand, one brand at a time. What the parts of a tool are: ARCHITECTURE.md, "A tool describes itself".
import { changes, restored } from './db.mjs';

export default {
  id: 'creater', name: 'Creater', group: 'find', job: "Keeps each brand's website and content true, findable and up to date", access: 'owner', needs: [], takes: [], changes, restored,
  start: () => ({ today: () => [], routes: [], jobs: [], claude: [] }),
};
