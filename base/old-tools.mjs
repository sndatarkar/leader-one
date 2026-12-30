// The tools from before Socket, and the base. The order matters: Mailer needs Leader's table, Prospector needs Mailer's
// do-not-contact list, and the base needs the people. All of them have moved to tools/. Leader's changes,
// Mailer's first one and Prospector's stay here, in their old place, because the others stand on them.
import { changes as leader } from './leader-tables.mjs';
import { changes as mailer } from './mailer-tables.mjs';
import { changes as prospector } from './prospector-tables.mjs';
import { changes as base } from './db.mjs';

export const TOOLS = [{ id: 'leader', changes: leader }, { id: 'mailer', changes: mailer }, { id: 'prospector', changes: prospector }, { id: 'base', changes: base }];
