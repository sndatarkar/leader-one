// npm run try: Prospector's invented data
import { printOf } from '../../base/agents/checks.mjs';
import { makeBase } from '../../base/base.mjs';
import { initOutreach } from '../../outreach/db.mjs';
import { DAY, now } from './shared.mjs';
// Prospector: someone to decide about, and a person for each thing an email can be. Its mailbox isn't connected here either
export function prospectorWork(db) {
  const site = db.prepare(`INSERT INTO prospects (website,url,country,imported_by,imported_at,check_status,check_note) VALUES (?,?,'in',1,?,'by_hand','Website checks are off here.')`);
  for (const w of ['yoga-coach.example', 'career-coach.example']) site.run(w, `https://${w}/`, now);
  const put = (table, row) => Number(db.prepare(`INSERT INTO ${table} (${Object.keys(row)}) VALUES (${Object.keys(row).map(() => '?')})`).run(...Object.values(row)).lastInsertRowid);
  const person = (website, d = {}, first = null) => {
    const id = put('prospects', { website, url: `https://${website}/`, country: 'in', imported_by: 1, imported_at: now - 9 * DAY, check_status: 'done', checked_at: now - 8 * DAY, pages_json: JSON.stringify([`https://${website}/`]), ...d });
    for (const [kind, value, quote] of [['calendly', 'Link', `Book: https://calendly.com/${website.split('.')[0]}`], ['price', '₹1,500', 'One session: ₹1,500'], ['india', '.in', 'I work from Pune'], ['people', 'One person', 'I help people sleep better']]) put('prospect_findings', { prospect_id: id, kind, value, page_url: `https://${website}/`, quote });
    if (first) put('prospect_contacts', { prospect_id: id, email: `hello@${website}`, source_url: `https://${website}/contact`, found_at: now - 7 * DAY, confirmed_by: 1, first_name: first, service: 'sessions' });
    return id;
  }, fits = { decision: 'fits', grp: 'A', reviewer: 1, decided_at: now - 7 * DAY };
  const mail = (prospect_id, number, status, at) => put('prospect_emails', { prospect_id, number, subject: 'Your sessions', body: `Hello,\n\nThis is an invented email ${number}. How do people pay you after they book?`, status, created_by: 1, ...(status !== 'draft' && { approved_by: 1, approved_at: at }), ...(status === 'sent' && { sent_by: 1, sent_at: at }) });
  person('sleep-coach.example'); person('sample-dietitian-with-a-very-long-website-name-to-see-where-the-text-ends.example', { decision: 'maybe', reviewer: 1, decided_at: now - DAY });
  person('voice-teacher.example', fits); person('money-mentor.example', fits, 'Asha');
  mail(person('art-therapist.example', fits, 'Bela'), 1, 'draft', now); mail(person('chess-tutor.example', fits, 'Chetan'), 1, 'approved', now - DAY);
  mail(person('design-mentor.example', fits, 'Divya'), 1, 'sent', now - 6 * DAY); // Email 2 is due
  // Two that the agent wrote: one untouched, and one it wrote again after a comment
  const wrote = (website, name, more = {}) => { const id = mail(person(website, fits, name), 1, 'draft', now), said = { subject: 'The first call', body: 'Hello {{first_name}},\n\nYour website says you help people sleep better. How do people choose between a first call and a full session?\n\nI built Meeticulous so you can offer each of them separately. I can show you how yours could look.' }, run = put('agent_runs', { lane: 'work', tool: 'prospector', kind: 'prospect', why: 'try', state: 'done', started_at: now - 7_200_000, ended_at: now - 7_000_000 });
    const basis = { pitch: 'one', insight: 'They help people sleep better', quotes: ['I help people sleep better'], why: 'They may offer more than one kind of call.', critique: 'It starts with their own words.', versions: [{ subject: 'Two kinds of call', body: 'Hello {{first_name}},\n\nAnother way to say it.' }], original: said, by: { agent: 'prospector', run } };
    db.prepare('UPDATE prospect_emails SET subject=?, body=?, claude_json=?, agent=?, agent_run=?, created_by=NULL WHERE id=?').run(said.subject, said.body.replace('{{first_name}}', name), JSON.stringify({ ...basis, ...more }), 'prospector', run, id); return { id, said, basis, run }; };
  wrote('breath-coach.example', 'Gauri'); const again = wrote('memory-trainer.example', 'Hema'), old = { subject: 'A question', body: 'Hello {{first_name}},\n\nHow do people book a first call with you today?' };
  db.prepare('UPDATE prospect_emails SET claude_json=? WHERE id=?').run(JSON.stringify({ ...again.basis, versions: [], rewrite: { agent: 'prospector', run: again.run, was: { claude_json: JSON.stringify({ ...again.basis, original: old }), edited: 0, agent: 'prospector', agent_run: again.run } } }), again.id);
  makeBase(initOutreach(db)).customers.fill(); const whose = db.prepare(`SELECT s.customer_id c FROM customer_sources s JOIN prospect_emails e ON s.tool='prospector' AND s.ref=CAST(e.prospect_id AS TEXT) WHERE e.id=?`).get(again.id).c;
  put('agent_comments', { tool: 'prospector', ref: `e${again.id}`, customer_id: whose, text: 'Say first what you read on their website', user_id: 1, at: now - 3_600_000, done_at: now - 3_000_000, done_how: 'written', run_id: again.run, before_json: JSON.stringify(old), after_print: printOf(again.said) });
  const [e, f] = [['parent-coach.example', 'Esha'], ['ielts-tutor.example', 'Farhan']].map(([site, name]) => { const id = person(site, { ...fits, ended: 'replied', ended_at: now - DAY }, name); mail(id, 1, 'sent', now - 3 * DAY); return id; });
  for (const [prospect_id, body, handled_at] of [[e, 'What does it cost if I have only four clients a month?', null], [f, 'Not now, thank you. Maybe in April.', now]]) put('prospect_replies', { prospect_id, message_id: `<try-${prospect_id}@example>`, from_email: 'hello@reply.example', subject: 'Re: Your sessions', body, received_at: now - DAY, label: handled_at ? 'later' : 'unsure', handled_at, test: 0 });
  db.exec('UPDATE users SET prospects=1');
}
