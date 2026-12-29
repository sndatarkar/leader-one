// The tools from before Socket, and the base. Each tool leaves this list when it moves to tools/. The order matters: Mailer
// needs Leader's table, Prospector needs Mailer's do-not-contact list, and the base needs the people.
import { changes as leader } from '../gmaps/db.mjs';
import { changes as mailer } from '../outreach/db.mjs';
import { changes as poster } from '../tools/poster/db.mjs';
import { changes as prospector } from '../prospects/db.mjs';
import { changes as base } from './db.mjs';

export const TOOLS = [{ id: 'leader', changes: leader }, { id: 'mailer', changes: mailer }, { id: 'poster', changes: poster }, { id: 'prospector', changes: prospector }, { id: 'base', changes: base }];

// What the new menu says about them, and where each opens until its own day. order: as in PRODUCT.md
export const OLD_MENU = [
  { id: 'leader', name: 'Leader', group: 'find', job: 'Finds new businesses', access: 'team', href: '/old#leads' },
  { id: 'prospector', name: 'Prospector', group: 'find', job: 'Picks who to write to', access: 'named', href: '/old#prospects' },
  { id: 'poster', name: 'Poster', group: 'find', job: 'Plans and writes posts', access: 'team', href: '/old#poster' },
  { id: 'mailer', name: 'Mailer', group: 'talk', job: 'Writes and sends emails', access: 'team', href: '/old#emails' },
];

// Claude's actions from before Socket. The owner's scheduled tasks call them by name, so a new tool can't use one of these
export const OLD_ACTIONS = ['businesses_to_write', 'read_business', 'save_draft', 'followups_to_write', 'save_followup', 'poster_round', 'save_post', 'posts_to_check', 'save_check', 'finish_round', 'prospects_to_write', 'read_prospect', 'save_prospect_email'];
