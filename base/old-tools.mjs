// The tools from before Socket. Each leaves this list when it moves to tools/. The order matters: Mailer needs Leader's
// table, and Prospector needs Mailer's do-not-contact list.
import { changes as leader } from '../gmaps/db.mjs';
import { changes as mailer } from '../outreach/db.mjs';
import { changes as poster } from '../poster/db.mjs';
import { changes as prospector } from '../prospects/db.mjs';

export const TOOLS = [{ id: 'leader', changes: leader }, { id: 'mailer', changes: mailer }, { id: 'poster', changes: poster }, { id: 'prospector', changes: prospector }];
