// Moved to the base, for every tool. Older files still ask for it here, until /old goes.
import { makeSender } from '../base/email/sender.mjs';
import { sendList } from '../tools/mailer/queue.mjs';
export { makeMailLoop } from '../base/email/sender.mjs';
export const makeWorker = ({ O, ...more }) => makeSender({ O, lists: () => [sendList(O)], ...more }); // Mailer's list alone
