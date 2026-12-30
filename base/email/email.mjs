// base.email: the one place that sends email and reads the answers. What each call does is in ARCHITECTURE.md.
// There are two mailboxes, and one of everything below for each: boxes.mjs. Without a name, it is Mailer's.
import { RAJMUDRA } from '../brands.mjs';
import { NAME } from '../name.mjs';
import { line } from '../history.mjs';
import { ofLead } from '../old-work.mjs';
import { together } from '../together.mjs';
import { BOXES, boxOf, boxOfBrand } from './boxes.mjs';
import { pollInbox } from './inbox.mjs';
import { POPPINS } from './letter.mjs';
import { sendingState } from './limits.mjs';
import * as out from './out.mjs';
import { takeProspects } from './prospects.mjs';
import { compose, makeMailLoop, makeSender } from './sender.mjs';

// What left and what came back gets its line in the shared history, once. Real ones only. What an older version sent
// in between has none yet, and gets it here too. history_id 0 is from before, and stays where it is
export function keepUp(b) {
  const emails = b.db.prepare(`SELECT * FROM messages WHERE history_id IS NULL AND test=0 AND status='sent' AND sent_at IS NOT NULL AND kind<>'whatsapp' ORDER BY sent_at`).all(), answers = b.db.prepare(`SELECT * FROM replies WHERE history_id IS NULL AND test=0 AND COALESCE(label,'')<>'auto' ORDER BY received_at`).all();
  const save = (table, r, h) => together(b, () => { const customerId = ofLead(b, r.lead_key); b.db.prepare(`UPDATE ${table} SET history_id=? WHERE id=?`).run(customerId ? line(b, { customerId, brandId: RAJMUDRA, tool: 'mailer', ...h }) : 0, r.id); });
  for (const m of emails) save('messages', m, { what: 'email_sent', text: m.subject, at: m.sent_at, user: { id: m.approved_by } });
  for (const r of answers) save('replies', r, { brandId: out.answers(b, r)?.brand_id ?? RAJMUDRA, what: 'reply', text: r.subject, said: r.body, at: r.received_at });
}

export function makeEmail(b) {
  const calls = Object.fromEntries(['queue', 'toOwner', 'stopOwner', 'takeBack', 'allBack', 'settle', 'read', 'rows', 'answers'].map(n => [n, (...a) => out[n](b, ...a)]));
  const boxes = Object.fromEntries(BOXES.map(name => [name, makeBox(b, name)]));
  return { ...calls, ...boxes.mailer, box: (name) => boxes[name],
    may: (m, now) => out.may(boxOf(b, boxOfBrand(b, m.brand_id)), m, now),
    live: (brandId) => sendingState(boxOf(b, boxOfBrand(b, brandId))).live, // or is it test mode, for this brand?
    preview: (body, brandId) => boxes[boxOfBrand(b, brandId)].preview(body),
    // one after the other, and trouble with one mailbox never stops the other
    async run() { keepUp(b); for (const x of Object.values(boxes)) await x.run(); keepUp(b); },
  };
}

// One mailbox: what leaves from it, what comes in, and whether it works. Claude's connection has none, so it can't send
function makeBox(b, name) {
  const mine = () => boxOf(b, name), box = () => (name === 'prospector' ? b.outside.meetMailer : b.outside.mailer) ?? { ready: false }, lists = new Map([['emails_out', out.outList(mine())]]); let loop = null;
  const start = () => makeMailLoop({ mailer: box(), now: b.now, poll: () => pollInbox({ O: mine(), mailer: box(), take: name === 'prospector' ? takeProspects : undefined }), worker: makeSender({ O: mine(), lists: () => [...lists.values()], mailer: box(), resolver: b.outside.resolver }) });
  return {
    list: (l) => { lists.set(l.table, l); }, // a tool that keeps its emails in a table of its own
    run: () => (loop ??= start()).run(),
    reset: () => loop?.reset(),
    async check() { const checks = await box().check(); if (checks.imap.ok) loop?.reset(); return checks; },
    ready: () => box().ready, address: () => box().address ?? null,
    // the letter as it will look, with its pictures written into the page
    preview(body) {
      const { html, attachments } = compose(mine(), String(body ?? '').slice(0, 10_000));
      return attachments.reduce((h, a) => h.replaceAll(`cid:${a.cid}`, `data:${a.contentType};base64,${a.content.toString('base64')}`), html.replace(POPPINS, '').replace('</body>', POPPINS + '</body>')); // last, so a slow font doesn't hold up the text
    },
    async sendTest(user) {
      const who = mine().getSetting('identity', {}), to = sendingState(mine()).testAddress;
      if (!who.senderName || !to) return { error: 'Save the sender details first.' };
      if (!box().ready) return { error: 'Add the mailbox and its app password to the .env file first.' };
      try { await box().send({ to, fromName: who.senderName, subject: `[Test] ${NAME} can send email`, ...compose(mine(), `Hello,\n\nThis is a test from ${NAME}. If you can read it, sending works.\n\nYour emails to businesses will look like this one.`) }); }
      catch (e) { return { error: e.kind === 'rejected' ? 'Gmail refused your test address. Check it.' : e.kind ? e.message : 'The connection dropped. Look in your inbox to see whether the test arrived.' }; }
      b.log({ userId: user.id, action: 'connection test email sent' }); return { ok: true };
    },
  };
}
