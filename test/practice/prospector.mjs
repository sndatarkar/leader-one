// npm run try: Prospector's invented data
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
  const [e, f] = [['parent-coach.example', 'Esha'], ['ielts-tutor.example', 'Farhan']].map(([site, name]) => { const id = person(site, { ...fits, ended: 'replied', ended_at: now - DAY }, name); mail(id, 1, 'sent', now - 3 * DAY); return id; });
  for (const [prospect_id, body, handled_at] of [[e, 'What does it cost if I have only four clients a month?', null], [f, 'Not now, thank you. Maybe in April.', now]]) put('prospect_replies', { prospect_id, message_id: `<try-${prospect_id}@example>`, from_email: 'hello@reply.example', subject: 'Re: Your sessions', body, received_at: now - DAY, label: handled_at ? 'later' : 'unsure', handled_at, test: 0 });
  db.exec('UPDATE users SET prospects=1');
}
