// npm run try: Mailer's invented data
import { printOf } from '../../base/agents/checks.mjs';
import { OFFER } from '../../tools/mailer/compose.mjs';
import { DAY, LEADS, customerOf, keyOf, now } from './shared.mjs';
// What was sent and answered before. This comes before the other tools' data
export function mailerMail(db) {
  const mail = db.prepare(`INSERT INTO messages (lead_key,kind,to_email,subject,body,status,approved_by,approved_at,sent_at,message_id) VALUES (?,?,?,?,?,?,?,?,?,?)`);
  mail.run('try-3', 'first', 'hello@dental.example', 'Sample Smile Dental online', 'Hello,\n\nThis is an invented email for trying the app.\n\nThree things I noticed:\n1. Your timings are missing.\n2. There is no website.\n3. People ask the same questions in reviews.', 'draft', null, null, null, null);
  mail.run('try-1', 'first', 'hello@hair.example', 'Demo Hair Lounge online', 'Hello,\n\nThis invented email was sent some days ago.', 'sent', 1, now - 4 * DAY, now - 4 * DAY, '<try-1@sample.example>');
  mail.run('try-4', 'first', 'hello@fitness.example', 'Demo Fitness Club online', 'Hello,\n\nThis invented email was sent some days ago.', 'sent', 1, now - 5 * DAY, now - 5 * DAY, '<try-4@sample.example>');
  db.prepare(`INSERT INTO replies (lead_key,message_id,in_reply_to,from_email,subject,body,received_at,label) VALUES ('try-1','<reply-1@hair.example>','<try-1@sample.example>','hello@hair.example','Re: Demo Hair Lounge online','कल शाम को फ़ोन करना, वेबसाइट के बारे में बात करनी है।',?,'interested')`).run(now - DAY);
  const past = db.prepare(`INSERT INTO history (at,tool,brand_id,customer_id,user_id,what,text,said,language) VALUES (?,?,1,?,1,?,?,?,?)`);
  const at = (key) => customerOf(db, key);
  past.run(now - 20 * DAY, 'mailer', at('try-5'), 'email_sent', 'Sample Physio Care online', null, null);
}
// Mailer in every state. Real sending is on here, because follow-ups wait for real emails, but this app has no mailbox, so nothing can leave
export function mailerWork(db) {
  const put = (table, row) => Number(db.prepare(`INSERT INTO ${table} (${Object.keys(row)}) VALUES (${Object.keys(row).map(() => '?')})`).run(...Object.values(row)).lastInsertRowid);
  const set = db.prepare('INSERT INTO settings (key,value_json) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json');
  for (const [k, v] of Object.entries({
    identity: { senderName: 'Olive Owner', legalName: 'Sample Web Studio', address: '1 Sample Road, Sample City', signature: 'Thank you,\nOlive Owner\nSample Web Studio\n90000 10099' }, sending: { live: true, paused: false, testAddress: 'owner@studio.example', liveSince: now - 30 * DAY },
    services: 'Websites\nOnline booking\nGoogle listing', voice: 'Hello, I saw your shop on the way to work. Do people ask you for your timings on the phone?', proof: 'A booking page for Demo Fitness Club', booking: 'https://studio.example/talk',
  })) set.run(k, JSON.stringify(v));

  const NOTES = ['Put your timings on the first page', 'Answer the three questions people ask in reviews', 'Let people choose a time without calling'];
  const INVITE = 'Shall we go through these three together? [Pick a time that suits you].', note = (d) => put('analyses', { offer_id: null, status: 'done', created_at: now - 3 * DAY, reason: d.why, lead_key: d.key, facts_json: JSON.stringify(d.facts) });
  const based = (name, ending, more = {}) => note({ key: keyOf(name), why: 'People may give up when nobody picks up the phone.', facts: { ending, notes: NOTES.map(n => ({ note: n, quote: '' })), invite: INVITE, quotes: [], tier: 'segment', insight: 'People ask for the timings again and again', ...more } });
  const email = (name, status, d = {}) => put('messages', { lead_key: keyOf(name), kind: 'first', to_email: LEADS.find(l => l[0] === name)[4], subject: `${name} online`, body: `Hello,\n\nThis is an invented email to ${name}.\n\n${NOTES.map((n, i) => `${i + 1}. ${n}`).join('\n')}`, status, ...(status !== 'draft' && { approved_by: 1, approved_at: now - DAY }), ...d });
  const left = (days) => ({ sent_at: now - days * DAY, approved_at: now - days * DAY, history_id: 0 });

  // to approve: with try-3 there are seven, so some fold away
  email('Sample Eye Centre', 'draft', { analysis_id: based('Sample Eye Centre', 'three_pointers', { tier: 'personal', score: 9, insight: 'The timings are only in a photo', quotes: ['Open six days a week', 'Call us for the timings'], notes: NOTES.map((n, i) => ({ note: n, quote: ['Call us for the timings', 'Do you see children?', 'Walk in or call'][i] })),
    critique: 'It names one thing they can check themselves.', alternate_subject: 'Your timings', versions: [{ shape: 'question', subject: 'A question about your timings', body: 'Hello,\n\nHow many people call only to ask when you are open?' }] }) });
  email('Demo Yoga Room', 'draft');
  // and what Mailer's agent wrote: checked, found wrong, with a comment that waits, and written again after one
  const written = (name, d = {}) => {
    const id = email(name, 'draft', { agent: 'mailer', agent_run: 1, ...d }), { subject, body } = db.prepare('SELECT subject, body FROM messages WHERE id=?').get(id), words = { subject, body };
    const analysis = based(name, 'three_pointers', { original: words, by: { draft: id, agent: 'mailer', run: 1 } });
    db.prepare('UPDATE messages SET analysis_id=? WHERE id=?').run(analysis, id); return { id, key: keyOf(name), words, analysis };
  };
  const checked = (m, wrong = []) => put('agent_checks', { tool: 'mailer', draft: `m${m.id}`, print: printOf(m.words), holds: wrong.length ? 0 : 1, wrong_json: JSON.stringify(wrong), run_id: 2, lead_key: m.key, at: now });
  const comment = (m, text, d = {}) => put('agent_comments', { tool: 'mailer', ref: `m${m.id}`, lead_key: m.key, text, user_id: 1, at: now, ...d });
  checked(written('Demo Music School'));
  checked(written('Example Pet Clinic'), [{ quote: 'Let people choose a time without calling', why: 'Their listing says that they already take bookings online.' }]);
  comment(written('Sample Interiors'), 'Leave out the third point, and make it kinder.');
  const before = { subject: 'Your page', body: 'Hello,\n\nThis is the text from before. It was much longer and said the same thing twice.' }, again = written('Example Kids Dental', { touched_at: now });
  const old = note({ key: again.key, why: 'Parents call to ask the same thing.', facts: { notes: [], original: before, by: { draft: again.id, agent: 'mailer', run: 1 } } });
  db.prepare(`UPDATE analyses SET facts_json=json_set(facts_json,'$.rewrite',json(?)) WHERE id=?`).run(JSON.stringify({ draft: again.id, before: old, edited: 0 }), again.analysis);
  comment(again, 'Make it shorter', { run_id: 3, done_at: now, done_how: 'written', before_json: JSON.stringify(before), after_print: printOf(again.words) });
  // and what two agents ask: the writer about that comment, and the checker about a draft
  const ask = (tool, ref, m, question) => put('agent_questions', { tool, ref, lead_key: m.key, question, run_id: 2, at: now });
  const third = db.prepare(`SELECT id, ref, lead_key key, length(text) n FROM agent_comments WHERE done_at IS NULL AND tool='mailer'`).get(); ask('mailer', `comment:${third.id}:${third.n}`, third, 'Shall the email name another thing in place of the third point, or end after two?');
  ask('checker', `mailer:m${again.id}:${printOf(again.words)}`, again, 'The email says that people ask the same questions in reviews. Did you see that yourself?');
  // on the way, and what went wrong
  email('Example Travel Desk', 'approved', { approved_at: now });
  email('Sample Catering', 'failed', { error: 'The mailbox of this business refused it.', attempts: 3 });
  email('Demo Photo Studio', 'unsure', { sent_at: now - DAY, attempts: 1 });
  email('Example Dance House', 'cancelled', { error: 'their address was changed after the approval' });
  // follow-ups: email 2 to write, email 3 to write, and email 2 written
  email('Sample Law Office', 'sent', { ...left(9), message_id: '<law@studio.example>', analysis_id: based('Sample Law Office', 'three_pointers') });
  email('Demo Car Care', 'sent', { ...left(24), message_id: '<cars-1@studio.example>', analysis_id: based('Demo Car Care', 'question') });
  email('Demo Car Care', 'sent', { ...left(15), kind: 'followup1', subject: 'Re: Demo Car Care online', message_id: '<cars-2@studio.example>', in_reply_to: '<cars-1@studio.example>' });
  email('Example Garden Nursery', 'sent', { ...left(8), message_id: '<garden@studio.example>', analysis_id: based('Example Garden Nursery', 'three_pointers') });
  email('Example Garden Nursery', 'draft', { kind: 'followup1', subject: 'Re: Example Garden Nursery online', in_reply_to: '<garden@studio.example>', due_at: now - 2 * DAY });
  // replies: one with our answer, one that waits and was promised three notes, and one who said stop
  const reply = (name, id, to, body, days, label, handled) => put('replies', { lead_key: keyOf(name), message_id: id, in_reply_to: to, from_email: LEADS.find(l => l[0] === name)[4], subject: `Re: ${name} online`, body, received_at: now - days * DAY, label, label_source: 'person', handled_at: handled ? now - (days - 1) * DAY : null, history_id: 0 });
  email('Sample Skin Clinic', 'sent', { ...left(12), message_id: '<skin@studio.example>', analysis_id: based('Sample Skin Clinic', 'three_pointers') });
  reply('Sample Skin Clinic', '<skin-1@skin.example>', '<skin@studio.example>', 'Thank you. Can we talk on Friday?', 10, 'interested', true);
  email('Sample Skin Clinic', 'sent', { ...left(9), kind: 'reply', subject: 'Re: Sample Skin Clinic online', body: 'Hello,\n\nFriday at 11 is fine. I will call you.', message_id: '<skin-2@studio.example>', in_reply_to: '<skin-1@skin.example>' });
  email('Demo Book Shop', 'sent', { body: 'Hello,\n\nThis is an invented email to Demo Book Shop.\n\nI wrote down three things about your page. Shall I send them?', ...left(6), message_id: '<books@studio.example>', analysis_id: based('Demo Book Shop', 'offer_notes') });
  reply('Demo Book Shop', '<books-1@books.example>', '<books@studio.example>', 'Yes, send me the three notes.', 2, 'unsure', false);
  // two that the agent suggested an answer to: one with the step they asked for, in Marathi, and one that needs none
  const suggest = (reply, name, d) => put('mailer_suggestions', { reply_id: reply, customer_id: customerOf(db, keyOf(name)), lead_key: keyOf(name), run: 4, at: now, ...d });
  email('Example Science Academy', 'sent', { ...left(6), message_id: '<academy@studio.example>' });
  const call = put('next_actions', { tool: 'caller', type: 'call', customer_id: customerOf(db, keyOf('Demo Fitness Club')), brand_id: 1, line: 'Added by Mailer', note: 'They wrote: "मला फोन करा"', fill_json: '{"why":"They asked for it in an email"}', due_at: now, '"when"': 'day', made_at: now });
  suggest(reply('Demo Fitness Club', '<fitness-1@fitness.example>', '<try-4@sample.example>', 'वेबसाइटबद्दल माहिती हवी आहे. मला फोन करा.', 1, 'unsure', false), 'Demo Fitness Club', { text: 'लिहिल्याबद्दल धन्यवाद. आपल्याला नक्की काय हवे आहे ते कळवाल का?', english: 'Thank you for writing. Could you tell us what exactly you need?', language: 'mr', next: 'call', action_id: call, meaning: 'interested', meaning_words: 'माहिती हवी आहे' });
  suggest(reply('Example Science Academy', '<academy-1@academy.example>', '<academy@studio.example>', 'Thanks, we have one already.', 1, 'unsure', false), 'Example Science Academy', { none_why: 'They say thanks and have a website already.', meaning: 'no', meaning_words: 'we have one already' });
  // and one of each other meaning, so every button that can be green is there
  const means = (name, words, body, meaning, d = {}) => { const id = `<${meaning}@sample.example>`; email(name, 'sent', { ...left(7), kind: 'followup1', subject: `Re: ${name} online`, message_id: id }); suggest(reply(name, `<${meaning}-1@sample.example>`, id, body, 1, 'unsure', false), name, { meaning, meaning_words: words, ...(d.text ? {} : { none_why: 'No answer is needed.' }), ...d }); };
  means('Sample Law Office', 'मार्चमध्ये लिहा', 'आत्ता खूप काम आहे. मार्चमध्ये लिहा.', 'later', { language: 'mr' });
  means('Demo Car Care', 'I will complain about this', 'Who gave you my address? I will complain about this.', 'careful', { none_why: 'They ask where we have their address from, and want to complain.' });
  means('Sample Physio Care', 'बहुत महंगा होगा', 'अच्छा है, पर बहुत महंगा होगा।', 'worry', { text: 'लिखने के लिए धन्यवाद। क्या आप बताएंगे कि आपको क्या चाहिए?', english: 'Thank you for writing. Could you tell us what you need?', language: 'hi' });
  means('Sample Skin Clinic', 'My sister decides about the website', 'My sister decides about the website.', 'other', { text: 'Thank you for telling me. How can I write to your sister?', language: 'en' });
  means('Sample Strength Gym', "Please don't send me such emails", "Please don't send me such emails any more, thank you very much.", 'stop');
  means('Demo Hair Lounge', 'I booked a time for Thursday', 'I booked a time for Thursday. See you then.', 'booked');
  means('Example Garden Nursery', 'Do you also make pages for plants?', 'Do you also make pages for plants?', 'question', { text: 'Yes, we can make a page for your plants. Which ones do people ask for most?', language: 'en' });
  // a yes to the sample that our email offered: it stands on Maker's list
  email('Demo Cycle Shop', 'sent', { ...left(3), body: `Hello,\n\nThis is an invented email to Demo Cycle Shop.\n\n${OFFER}`, message_id: '<cycles@studio.example>' });
  const cycles = customerOf(db, keyOf('Demo Cycle Shop')), fill = { why: 'They said yes to the sample in our email', answers: '<cycles-1@cycles.example>', subject: 'Re: Demo Cycle Shop online', contactId: db.prepare(`SELECT id FROM customer_contacts WHERE customer_id=? AND kind='email'`).get(cycles).id };
  const sample = put('next_actions', { tool: 'maker', type: 'sample', customer_id: cycles, brand_id: 1, line: 'Added by Mailer', note: 'They wrote: "हो, पाठवा"', fill_json: JSON.stringify(fill), due_at: now, '"when"': 'day', made_at: now });
  suggest(reply('Demo Cycle Shop', fill.answers, '<cycles@studio.example>', 'हो, पाठवा', 1, 'unsure', false), 'Demo Cycle Shop', { none_why: 'The sample is the answer.', action_id: sample, meaning: 'yes', meaning_words: 'हो, पाठवा', language: 'mr' });
  email('Example Tailors', 'sent', { ...left(14), message_id: '<tailors@studio.example>', analysis_id: based('Example Tailors', 'question') });
  reply('Example Tailors', '<tailors-1@tailors.example>', '<tailors@studio.example>', 'Stop', 13, 'stop', true);
  put('messages', { lead_key: keyOf('Sample Flower Shop'), kind: 'first', to_email: 'hello@flowers.example', subject: 'A test', body: 'This one went to the owner.', status: 'sent', test: 1, approved_by: 1, ...left(28) }); // and it can still be written to

  // steps for people we know. state: what became of the email that was approved for it
  const step = (customer, line, d = {}) => put('next_actions', { tool: 'mailer', type: 'email', customer_id: customer, brand_id: 1, line, due_at: now, '"when"': 'day', user_id: 1, made_at: now - DAY, ...d });
  const someone = (name, kind, email) => { const id = put('customers', { name, kind, area: 'Sadar', tool: 'base', added_at: now - 5 * DAY }); return { id, contact: put('customer_contacts', { customer_id: id, kind: 'email', value: email, same: email, tool: 'base', added_at: now }), email }; };
  const known = db.prepare(`SELECT customer_id id FROM customer_sources WHERE tool='leader' AND ref='try-5'`).get().id;
  step(known, 'Send the sample they asked for', { note: 'They want the timings of both doctors on it' }); // written to before
  step(someone('Example Tea House', 'Cafe', 'hello@tea.example').id, 'Asked for prices by email'); // somebody new
  step(someone('Demo Online Tutor', 'Tutor', 'hello@onlinetutor.example').id, 'Asked how Meeticulous works', { brand_id: 2 }); // Mailer has no mailbox for this brand yet
  for (const [name, email, state, d] of [
    ['Sample Print Shop', 'hello@print.example', 'waiting', {}],
    ['Demo Toy Shop', 'hello@toys.example', 'failed', { error: 'their address was changed after the approval' }],
    ['Example Shoe Shop', 'hello@shoes.example', 'unsure', { sent_at: now - DAY, attempts: 1 }],
    ['Sample Lamp Shop', 'hello@lamps.example', 'back', { error: 'Real sending was switched, so it needs a new yes.' }],
    ['Demo Clock Shop', 'hello@clocks.example', 'sent', { sent_at: now - 2 * DAY, message_id: '<clocks@studio.example>' }],
  ]) {
    const c = someone(name, 'Shop', email), words = { subject: 'The prices you asked for', body: 'Hello,\n\nHere is what we talked about on the phone.' };
    put('history', { at: now - 5 * DAY, tool: 'caller', brand_id: 1, customer_id: c.id, user_id: 1, what: 'call', text: 'Talked for 3 minutes' });
    const action = step(c.id, 'Asked for prices', state === 'sent' ? { done_at: now - 2 * DAY, done_how: 'email sent' } : {}), draft = put('mailer_drafts', { action_id: action, customer_id: c.id, brand_id: 1, contact_id: c.contact, ...words, state: 'approved' });
    const out = put('emails_out', { tool: 'mailer', ref: String(draft), customer_id: c.id, contact_id: c.contact, to_email: email, brand_id: 1, ...words, approved_by: 1, approved_at: now - 2 * DAY, leave_at: now - 2 * DAY, state, ...d });
    db.prepare('UPDATE mailer_drafts SET email_id=? WHERE id=?').run(out, draft);
  }
}
