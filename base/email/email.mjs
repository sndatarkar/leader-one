// base.email: the one place that sends email and reads the answers. What each call does is in ARCHITECTURE.md.
// ponytail: one mailbox, Mailer's. Prospector's joins on its own day, with one of these for each
import { NAME } from '../name.mjs';
import { line } from '../history.mjs';
import { ofLead } from '../old-work.mjs';
import { together } from '../together.mjs';
import { pollInbox } from './inbox.mjs';
import { composeEmail, POPPINS } from './letter.mjs';
import * as out from './out.mjs';
import { makeMailLoop, makeSender } from './sender.mjs';

// What left and what came back gets its line in the shared history, once. Real ones only. What an older version sent
// in between has none yet, and gets it here too. history_id 0 is from before, and stays where it is
export function keepUp(b) {
  const emails = b.db.prepare(`SELECT * FROM messages WHERE history_id IS NULL AND test=0 AND status='sent' AND sent_at IS NOT NULL AND kind<>'whatsapp' ORDER BY sent_at`).all(), answers = b.db.prepare(`SELECT * FROM replies WHERE history_id IS NULL AND test=0 AND COALESCE(label,'')<>'auto' ORDER BY received_at`).all();
  const save = (table, r, h) => together(b, () => { const customerId = ofLead(b, r.lead_key); b.db.prepare(`UPDATE ${table} SET history_id=? WHERE id=?`).run(customerId ? line(b, { customerId, brandId: 1, tool: 'mailer', ...h }) : 0, r.id); });
  for (const m of emails) save('messages', m, { what: 'email_sent', text: m.subject, at: m.sent_at, user: { id: m.approved_by } });
  for (const r of answers) save('replies', r, { what: 'reply', text: r.subject, said: r.body, at: r.received_at });
}

export function makeEmail(b) {
  const lists = new Map([['emails_out', out.outList(b)]]), box = () => b.outside.mailer ?? { ready: false }; let loop = null; // Claude's connection has no mailbox, so it can't send
  const start = () => (loop ??= makeMailLoop({ mailer: box(), now: b.now, poll: () => pollInbox({ O: b, mailer: box() }), worker: makeSender({ O: b, lists: () => [...lists.values()], mailer: box(), resolver: b.outside.resolver }) }));
  const calls = Object.fromEntries(['queue', 'toOwner', 'takeBack', 'allBack', 'settle', 'read', 'rows', 'may'].map(n => [n, (...a) => out[n](b, ...a)]));
  return { ...calls,
    list: (l) => { lists.set(l.table, l); }, // a tool that keeps its emails in a table of its own
    async run() { keepUp(b); await start().run(); keepUp(b); },
    reset: () => loop?.reset(),
    async check() { const checks = await box().check(); if (checks.imap.ok) loop?.reset(); return checks; },
    ready: () => box().ready,
    // the letter as it will look, with its pictures written into the page
    preview(body) {
      const { html, attachments } = composeEmail(String(body ?? '').slice(0, 10_000), b.getSetting('identity', {}));
      return attachments.reduce((h, a) => h.replaceAll(`cid:${a.cid}`, `data:${a.contentType};base64,${a.content.toString('base64')}`), html.replace(POPPINS, '').replace('</body>', POPPINS + '</body>')); // last, so a slow font doesn't hold up the text
    },
    async sendTest(user) {
      const who = b.getSetting('identity', {}), to = b.getSetting('sending', {}).testAddress;
      if (!who.senderName || !to) return { error: 'Save the sender details first.' };
      if (!box().ready) return { error: 'Add the mailbox and its app password to the .env file first.' };
      try { await box().send({ to, fromName: who.senderName, subject: `[Test] ${NAME} can send email`, ...composeEmail(`Hello,\n\nThis is a test from ${NAME}. If you can read it, sending works.\n\nYour emails to businesses will look like this one.`, who) }); }
      catch (e) { return { error: e.kind === 'rejected' ? 'Gmail refused your test address. Check it.' : e.kind ? e.message : 'The connection dropped. Look in your inbox to see whether the test arrived.' }; }
      b.log({ userId: user.id, action: 'connection test email sent' }); return { ok: true };
    },
  };
}
