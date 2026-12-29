// npm run try: the app with invented customers, to look at new work without touching the real ones.
// Empty database in a temporary folder, no keys, nothing is sent and no website is checked by itself. Ctrl + C stops it and deletes everything.
import { startApp } from './test/helpers/server.mjs';

const PORT = process.env.TRY_PORT || '5179', DAY = 86400_000, now = Date.now();
// name, kind, area, phone, email, rating, reviews, website, status. Addresses end in .example, which can never belong to anyone
const LEADS = [
  ['Demo Hair Lounge', 'Beauty salon', 'Dharampeth', 1, 'hello@hair.example', 4.5, 30, '', 'replied'],
  ['Example Science Academy', 'Coaching class', 'Manish Nagar', 2, 'hello@academy.example', 4.6, 52, '', 'interested'],
  ['Sample Smile Dental', 'Dentist', 'Sadar', 3, 'hello@dental.example', 4.4, 41, '', 'new'],
  ['Demo Fitness Club', 'Gym', 'Wardha Road', 4, 'hello@fitness.example', 4.2, 67, '', 'contacted'],
  ['Sample Physio Care', 'Physiotherapist', 'Sitabuldi', 5, 'hello@physio.example', 4.3, 24, '', 'interested'],
  ['Example Beauty Studio', 'Beauty salon', 'Civil Lines', 6, 'hello@beauty.example', 4.7, 18, 'https://beauty.example', 'new'],
  ['Sample Strength Gym', 'Gym', 'Laxmi Nagar', 7, 'hello@strength.example', 4.4, 88, 'https://strength.example', 'won'],
  ['Demo Tutor', 'Home tutor', 'Sadar', 8, 'hello@tutor.example', 4.0, 9, '', 'lost'],
  ['नमुना डेंटल क्लिनिक, a very long name to see where the text ends on a small screen', 'Dentist', 'Trimurti Nagar', 9, '', 3.9, 112, '', 'new'],
  ['Demo Fitness Club Wardha Road', 'Gym', 'Wardha Road', 4, '', 4.2, 67, '', 'contacted'], // the same phone as Demo Fitness Club: a possible double
  ['Example Bakery', 'Bakery', 'Ramdaspeth', 0, '', null, 0, '', 'new'],
  // Mailer: one for each thing an email can be. What happened with them is in mailerWork below
  ['Sample Eye Centre', 'Eye clinic', 'Sadar', 31, 'hello@eye.example', 4.6, 73, 'https://eye.example', 'new'],
  ['Demo Music School', 'Music classes', 'Dharampeth', 32, 'hello@music.example', 4.8, 26, '', 'new'],
  ['Example Pet Clinic', 'Vet', 'Manish Nagar', 33, 'hello@pets.example', 4.1, 58, '', 'new'],
  ['Sample Interiors', 'Interior designer', 'Civil Lines', 34, 'hello@interiors.example', 4.5, 14, '', 'new'],
  ['Demo Yoga Room', 'Yoga classes', 'Laxmi Nagar', 35, 'hello@yoga.example', 4.9, 37, '', 'new'],
  ['Example Travel Desk', 'Travel agent', 'Sitabuldi', 36, 'hello@travel.example', 4.0, 45, '', 'new'],
  ['Sample Catering', 'Caterer', 'Itwari', 37, 'hello@catering.example', 4.2, 61, '', 'new'],
  ['Demo Photo Studio', 'Photo studio', 'Ramdaspeth', 38, 'hello@photos.example', 4.4, 33, '', 'new'],
  ['Example Dance House', 'Dance classes', 'Wardha Road', 39, 'hello@dancehouse.example', 4.3, 22, '', 'new'],
  ['Sample Law Office', 'Lawyer', 'Civil Lines', 40, 'hello@law.example', 4.7, 19, '', 'contacted'],
  ['Demo Car Care', 'Car service', 'Wardha Road', 41, 'hello@cars.example', 4.1, 95, '', 'contacted'],
  ['Example Garden Nursery', 'Plant nursery', 'Trimurti Nagar', 42, 'hello@garden.example', 4.5, 40, '', 'contacted'],
  ['Sample Skin Clinic', 'Skin clinic', 'Dharampeth', 43, 'hello@skin.example', 4.6, 84, '', 'interested'],
  ['Demo Book Shop', 'Book shop', 'Sitabuldi', 44, 'hello@books.example', 4.4, 51, '', 'replied'],
  ['Example Tailors', 'Tailor', 'Itwari', 45, 'hello@tailors.example', 4.0, 17, '', 'lost'],
  ['Sample Flower Shop', 'Florist', 'Sadar', 46, 'hello@flowers.example', 4.3, 29, '', 'new'],
];
const keyOf = (name) => `try-${LEADS.findIndex(l => l[0] === name) + 1}`;

export function fill(db) {
  const lead = db.prepare(`INSERT INTO gmaps_leads (key,name,category,locality,address,phone,email,rating,review_count,website,has_website,has_phone,has_email,outreach_status,tw_score,first_seen,last_seen) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  LEADS.forEach(([name, kind, area, phone, email, rating, reviews, site, status], i) => lead.run(`try-${i + 1}`, name, kind, area, `${area}, Sample City`, phone ? `90000 ${10000 + phone}` : '', email, rating, reviews, site, site ? 'YES' : 'NO', phone ? 'YES' : 'NO', email ? 'YES' : 'NO', status, Math.max(10, 95 - i * 7), now - 9 * DAY, now - DAY));
}
// Mailer in every state. Real sending is on here, because follow-ups wait for real emails, but this app has no mailbox, so nothing can leave
function mailerWork(db) {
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
  for (const n of ['Demo Music School', 'Example Pet Clinic', 'Sample Interiors', 'Demo Yoga Room']) email(n, 'draft');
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
// Maker: one step for each case. A gym with everything, a long Marathi name, a salon, a shop to send to by hand, a professional, two addresses
function makerWork(db) {
  const put = (table, row) => Number(db.prepare(`INSERT INTO ${table} (${Object.keys(row).map(k => `"${k}"`)}) VALUES (${Object.keys(row).map(() => '?')})`).run(...Object.values(row)).lastInsertRowid);
  for (const [n, name, kind, area, language, emails, line, note] of [
    [51, 'Demo Iron Gym', 'Gym', 'Laxmi Nagar', 'en', ['hello@iron.example'], 'Asked for a sample', 'Wants the batch timings on it'],
    [52, 'नमुना स्मित दंत चिकित्सालय आणि बाल आरोग्य केंद्र, a very long name to see where it ends', 'Dental clinic', 'Trimurti Nagar', 'mr', ['hello@smit.example'], 'Asked for a sample', null],
    [53, 'Example Glow Salon', 'Beauty salon', 'Civil Lines', 'hi', ['hello@glow.example'], 'Liked the idea on the phone', null],
    [54, 'Sample Corner Store', 'Grocery shop', 'Itwari', 'mr', [], 'Asked to see it on WhatsApp', null],
    [55, 'Demo Accounts Office', 'Accountant', 'Ramdaspeth', 'en', ['hello@accounts.example'], 'Sample website', null],
    [56, 'Example Sweet House', 'Sweet shop', 'Sadar', 'hi', ['owner@sweethouse.example', 'orders@sweethouse.example'], 'Sample website', null],
  ]) {
    const id = put('customers', { name, kind, area, language, tool: 'base', added_at: now - 3 * DAY });
    put('customer_contacts', { customer_id: id, kind: 'phone', value: `90000 100${n}`, same: `90000100${n}`, tool: 'base', added_at: now });
    for (const e of emails) put('customer_contacts', { customer_id: id, kind: 'email', value: e, same: e, tool: 'base', added_at: now });
    put('next_actions', { tool: 'maker', type: 'sample', customer_id: id, brand_id: 1, line, note, due_at: now, when: 'day', user_id: 1, made_at: now - DAY });
  }
}
function fillRest(db) {
  const mail = db.prepare(`INSERT INTO messages (lead_key,kind,to_email,subject,body,status,approved_by,approved_at,sent_at,message_id) VALUES (?,?,?,?,?,?,?,?,?,?)`);
  mail.run('try-3', 'first', 'hello@dental.example', 'Sample Smile Dental online', 'Hello,\n\nThis is an invented email for trying the app.\n\nThree things I noticed:\n1. Your timings are missing.\n2. There is no website.\n3. People ask the same questions in reviews.', 'draft', null, null, null, null);
  mail.run('try-1', 'first', 'hello@hair.example', 'Demo Hair Lounge online', 'Hello,\n\nThis invented email was sent some days ago.', 'sent', 1, now - 4 * DAY, now - 4 * DAY, '<try-1@sample.example>');
  mail.run('try-4', 'first', 'hello@fitness.example', 'Demo Fitness Club online', 'Hello,\n\nThis invented email was sent some days ago.', 'sent', 1, now - 5 * DAY, now - 5 * DAY, '<try-4@sample.example>');
  db.prepare(`INSERT INTO replies (lead_key,message_id,in_reply_to,from_email,subject,body,received_at,label) VALUES ('try-1','<reply-1@hair.example>','<try-1@sample.example>','hello@hair.example','Re: Demo Hair Lounge online','कल शाम को फ़ोन करना, वेबसाइट के बारे में बात करनी है।',?,'interested')`).run(now - DAY);
  const at = (key) => db.prepare(`SELECT customer_id id FROM customer_sources WHERE tool='leader' AND ref=?`).get(key).id;
  const past = db.prepare(`INSERT INTO history (at,tool,brand_id,customer_id,user_id,what,text,said,language) VALUES (?,?,1,?,1,?,?,?,?)`);
  past.run(now - 20 * DAY, 'mailer', at('try-5'), 'email_sent', 'Sample Physio Care online', null, null);
  past.run(now - 6 * DAY, 'caller', at('try-5'), 'call', 'Talked for 4 minutes', 'पहले सैंपल दिखाओ, फिर पैसे की बात करेंगे। मंगलवार को फ़ोन करना।', 'hi');
  past.run(now - 6 * DAY + 60_000, 'caller', at('try-5'), 'interested', 'Wants a website with timings and a map', null, null);
  past.run(now - 12 * DAY, 'caller', at('try-2'), 'call', 'Talked for 2 minutes', 'Call me after the exams.', 'en');
  const next = db.prepare(`INSERT INTO next_actions (tool,type,customer_id,brand_id,line,note,due_at,"when",user_id,made_at) VALUES (?,?,?,1,?,?,?,?,1,?)`);
  next.run('caller', 'call', at('try-5'), 'Wants to see a sample first', 'Ask for the timings of both doctors', now - DAY, 'day', now - 6 * DAY);
  next.run('maker', 'sample', at('try-2'), 'Asked for a page with the batches', null, now, 'day', now - 2 * DAY);
  next.run('caller', 'call', at('try-1'), 'Said: call in the evening', null, now + 3 * DAY, 'after', now - DAY);
  const customer = db.prepare(`INSERT INTO customers (name,kind,area,language,tool,added_at) VALUES (?,?,?,?,'base',?)`), contact = db.prepare(`INSERT INTO customer_contacts (customer_id,kind,value,same,person,tool,added_at) VALUES (?,?,?,?,?,'base',?)`);
  const call = db.prepare(`INSERT INTO next_actions (tool,type,customer_id,brand_id,line,note,fill_json,due_at,"when",user_id,made_at) VALUES ('caller','call',?,1,?,?,?,?,?,1,?)`), quarter = Math.ceil(now / 900_000) * 900_000;
  // name, kind, area, language, numbers, email, line, note, fill, due, when
  for (const [name, kind, area, language, phones, email, line, note, more, due, when] of [
    ['Demo Dance Studio', 'Dance classes', 'Wardha Road', 'mr', ['90000 10021', '0712 000 0021'], 'hello@dance.example', 'You promised to call', 'The owner is free after lunch', { why: 'They asked us to call' }, quarter + 3_600_000, 'at'],
    ['Sample Sweets', 'Sweet shop', 'Sadar', 'hi', ['90000 10022'], 'hello@sweets.example', 'Referred by Demo Hair Lounge', null, { why: 'Referral', tries: 1 }, now, 'day'],
    ['नमुना नेत्र रुग्णालय आणि चष्मा केंद्र, a very long name to see where the text ends on a small screen', 'Eye clinic', 'Trimurti Nagar', null, ['90000 10023'], null, null, null, { why: 'Website enquiry' }, now, 'day'],
    ['Example Landline Traders', 'Hardware shop', 'Itwari', null, ['0712 000 0024'], null, 'Asked for prices', null, { why: 'Asked us to call' }, now, 'day'],
    ['Example Tiffin Service', 'Food', 'Ramdaspeth', null, [], 'hello@tiffin.example', 'Asked for prices', null, { why: 'Asked us to call' }, now, 'day'],
  ]) {
    const id = Number(customer.run(name, kind, area, language, now - 2 * DAY).lastInsertRowid);
    for (const p of phones) contact.run(id, 'phone', p, p.replace(/\D/g, '').slice(-10), null, now); if (email) contact.run(id, 'email', email, email, null, now);
    call.run(id, line, note, JSON.stringify(more), due, when, now - DAY);
  }
  const post = db.prepare(`INSERT INTO poster_posts (voice,lane,kind,text,original,status,created_at,at) VALUES (?,'planned','tip',?,?,'draft',?,?)`);
  for (const [voice, text, days] of [['founder', 'Your clinic closes at 8. Google says 6. Guess who your 7 pm patient called instead.', 1], ['brand', 'If your website takes 6 seconds to open, people have already called the next shop.', 2]]) post.run(voice, text, text, now, now + days * DAY);
  const more = db.prepare(`INSERT INTO poster_posts (voice,lane,kind,text,original,status,created_at,at,approved_by,approved_at,posted_at,post_url,confirm_json,skip_reason,history_id) VALUES (?,'planned',?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const add = (voice, kind, text, status, days, d = {}) => more.run(voice, kind, text, text, status, now - 3 * DAY, now + days * DAY, ...(status === 'draft' ? [null, null] : [1, now - 3 * DAY]), status === 'posted' ? now + days * DAY : null, d.url ?? null, JSON.stringify(d.confirm ?? []), d.why ?? null, null);
  add('founder', 'numbers', 'Four of your ten bookings came after 9 pm. Your phone was on silent.', 'draft', 1.2, { confirm: ['Four of ten bookings came after 9 pm', 'It was the week of 21 December'] });
  add('founder', 'story', 'तुमच्या क्लिनिकचा फोन रात्री वाजत राहतो. सकाळी तुम्ही परत फोन करता, तोपर्यंत पेशंटने दुसरीकडे वेळ घेतलेली असते. हे रोज घडतं आणि कोणी मोजत नाही.', 'approved', 1.4);
  add('founder', 'joke', 'You answer every message in two minutes. Except the one that pays.', 'posted', -2.5, { url: 'https://x.com/demo/status/1' });
  add('brand', 'tip', 'Put your timings where people look first.', 'posted', -0.2);
  add('brand', 'question', 'What do you do when a client books and never comes?', 'skipped', 0.5, { why: 'not us' });
  db.prepare(`INSERT INTO poster_ideas (source,title,state,created_at,added_by) VALUES ('box','A client paid twice because the page was slow','new',?,1)`).run(now);
  db.prepare(`INSERT INTO next_actions (tool,type,ref,line,fill_json,due_at,"when",user_id,made_at) VALUES ('poster','idea','problem-1','No-shows on video calls','{"link":"https://forum.example/no-shows"}',?,'day',1,?)`).run(now, now);
  const site = db.prepare(`INSERT INTO prospects (website,url,country,imported_by,imported_at,check_status,check_note) VALUES (?,?,'in',1,?,'by_hand','Website checks are off here.')`);
  for (const w of ['yoga-coach.example', 'career-coach.example']) site.run(w, `https://${w}/`, now);
  db.exec('UPDATE users SET prospects=1');
  mailerWork(db);
  makerWork(db);
}

const app = await startApp({ seed: fill, port: PORT, env: { PRACTICE: '1' } }).catch(e => { console.error(/already running/.test(e.message) ? `Port ${PORT} is taken. Is the practice app open already?` : e.message); process.exit(1); });
await app.owner(); app.open(fillRest);
// 127.0.0.1, not localhost: a sign-in there would replace the one of the real app in the same browser
console.log(`\nPractice app: http://127.0.0.1:${PORT}\nName: owner    Password: owner password\nEverything in it is invented, and nothing is sent. Only a search or Find contact details, if you start one, uses the internet. Ctrl + C stops it and deletes it.`);
let closing = false; // Ctrl + C reaches the app as well, so it may be gone first
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(s, async () => { closing = true; await app.stop(); process.exit(0); });
await app.exited(); await new Promise(r => setTimeout(r, 200)); if (!closing) { console.error('The practice app stopped by itself.\n' + app.output()); await app.stop(); process.exit(1); }
