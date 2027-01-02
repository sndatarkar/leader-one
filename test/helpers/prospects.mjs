import { versionOf } from '../../tools/prospector/written.mjs';

// What Prospector's page sends with a save, an approval or a template in place of a draft: the words that stand on it, and which ones they are. path: /emails/3/approve
export function onPage(db, path) {
  const [, kind, id] = /^\/(?:(emails|people)\/)?(\d+)\/(?:save|approve|draft)$/.exec(path) ?? [], m = id && db.prepare(`SELECT * FROM prospect_emails WHERE ${kind === 'emails' ? 'id' : `status='draft' AND prospect_id`}=?`).get(id);
  return m ? { ...(kind === 'emails' && { subject: m.subject, body: m.body }), version: versionOf(m) } : {};
}
