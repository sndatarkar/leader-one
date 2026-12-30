// The tools from before Socket, and the base. The order matters: Mailer needs Leader's table, Prospector needs Mailer's
// do-not-contact list, and the base needs the people. Leader and Mailer have moved to tools/. Leader's changes and
// Mailer's first one stay here, in their old place, because the others stand on them.
import { changes as leader } from './leader-tables.mjs';
import { changes as mailer } from './mailer-tables.mjs';
import { changes as prospector } from '../prospects/db.mjs';
import { changes as base } from './db.mjs';

export const TOOLS = [{ id: 'leader', changes: leader }, { id: 'mailer', changes: mailer }, { id: 'prospector', changes: prospector }, { id: 'base', changes: base }];

// What the new menu says about them, and where each opens until its own day. order: as in PRODUCT.md
export const OLD_MENU = [
  { id: 'prospector', name: 'Prospector', group: 'find', job: 'Picks who to write to', access: 'named', href: '/old#prospects' },
];

// Claude's actions from before Socket. The owner's scheduled tasks call them by name, so a new tool can't use one of these
export const OLD_ACTIONS = ['prospects_to_write', 'read_prospect', 'save_prospect_email'];
