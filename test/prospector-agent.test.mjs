// Who Prospector's agent would write to. Every website and person here is invented.
import { test } from 'node:test';
import assert from 'node:assert';
import { makeOffice } from './helpers/base.mjs';
import { addDnc } from '../base/dnc.mjs';
import { approveEmail, draftEmail, createTemplate, saveClaudeDraft, saveEmail, sequence } from '../tools/prospector/emails.mjs';
import { makeProspectTools } from '../tools/prospector/claude.mjs';
import { one } from '../base/prospector-tables.mjs';
import { dueToWrite } from '../tools/prospector/agent.mjs';

const DAY = 86400_000;
function world() {
  const w = makeOffice(), due = () => dueToWrite(w.b), refs = () => due().map(x => x.ref);
  const sent = (id, number) => w.db.prepare(`INSERT INTO prospect_emails (prospect_id,number,subject,body,status,sent_at,copied_at) VALUES (?,?,'Hi','Hello','sent',?,?)`).run(id, number, w.clock.t, w.clock.t);
  const claude = (id) => saveClaudeDraft(w.O, one(w.O, id), 1, { subject: 'Your page', body: 'Hello {{first_name}},' }, { pitch: 'one' });
  return { ...w, due, refs, sent, claude };
}

test('someone who is ready is listed by a reference and nothing else', () => {
  const w = world(), id = w.prospect('demo-a.example');
  assert.deepEqual(w.due(), [{ ref: `p:${id}:1` }]);
});

test('who is not ready is left out', () => {
  const w = world(), add = (n, o) => w.prospect(`demo-${n}.example`, o), set = (id, what) => w.db.prepare(`UPDATE prospects SET ${what} WHERE id=?`).run(id);
  add('noname', { first_name: null }); add('spaces', { first_name: '   ' }); set(add('nogroup'), 'grp=NULL'); add('noaddress', { email: null });
  // no address for "maybe": the database allows contact details only for those who fit
  set(add('maybe', { email: null }), `decision='maybe'`); add('blocked'); addDnc(w.O, { domain: 'demo-blocked.example' });
  set(add('replied'), `ended='replied'`); set(add('bounced'), 'bounced_at=1');
  w.db.prepare(`INSERT INTO prospect_replies (prospect_id,message_id,from_email,received_at,label,test) VALUES (?,'<1@demo.example>','me@demo-asks.example',?,'other',0)`).run(add('asks'), w.clock.t);
  const all = add('all'); set(all, `grp='C'`); w.sent(all, 1); w.sent(all, 2); w.clock.add(30 * DAY);
  assert.deepEqual(w.due(), []);
});

test('an email that already waits is not written again', async () => {
  const w = world(), untouched = w.prospect('demo-a.example'), changed = w.prospect('demo-b.example'), templated = w.prospect('demo-c.example'), approved = w.prospect('demo-d.example');
  const mail = (id) => w.db.prepare('SELECT id FROM prospect_emails WHERE prospect_id=?').get(id).id, t = createTemplate(w.O, { name: 'Demo', number: 1, subject: 'Hi', body: 'Hello {{first_name}}' }, w.owner).id;
  w.claude(untouched); w.claude(changed); saveEmail(w.O, mail(changed), { subject: 'Mine', body: 'My own words' }, w.owner); draftEmail(w.O, templated, t, w.owner, w.clock.t); w.claude(approved); approveEmail(w.O, mail(approved), w.owner, w.clock.t);
  assert.equal(w.db.prepare('SELECT COUNT(*) n FROM prospect_emails').get().n, 4); assert.deepEqual(w.due(), []);
  const { prospects } = await makeProspectTools({ O: w.O, reader: {}, now: w.clock.now }).call('prospects_to_write', {});
  assert.deepEqual(prospects.map(p => p.id), [untouched]);
});

test('follow-ups come on their day, before first emails, the longest due first', () => {
  const w = world(), first = w.prospect('demo-a.example'), later = w.prospect('demo-b.example'), older = w.prospect('demo-c.example');
  w.sent(older, 1); w.clock.add(DAY); w.sent(later, 1);
  assert.deepEqual(w.refs(), [`p:${first}:1`]);
  const dueAt = (id) => sequence(w.O, one(w.O, id)).due_at;
  w.clock.t = dueAt(older) - 1; assert.deepEqual(w.refs(), [`p:${first}:1`]);
  w.clock.t = dueAt(older); assert.deepEqual(w.refs(), [`p:${older}:2`, `p:${first}:1`]);
  w.clock.t = dueAt(later); assert.deepEqual(w.refs(), [`p:${older}:2`, `p:${later}:2`, `p:${first}:1`]);
  w.db.exec('PRAGMA query_only=ON'); assert.deepEqual(w.refs(), [`p:${older}:2`, `p:${later}:2`, `p:${first}:1`]);
});
