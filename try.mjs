// npm run try: the app with invented customers, to look at new work without touching the real ones.
// Empty database in a temporary folder, no keys, nothing is sent and no website is checked by itself. Ctrl + C stops it and deletes everything.
// TRY_AGENTS=1 npm run try: also turns Caller's agent on. That starts the real Claude Code, on the owner's plan.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { classifyWeb } from './base/web-kind.mjs';
import { startApp } from './test/helpers/server.mjs';
import { gradeLead } from './tools/leader/grade.mjs';
import { gradeTimewheel } from './tools/leader/grade-timewheel.mjs';
import { scoreSome } from './tools/leader/scores.mjs';
import { makeBase } from './base/base.mjs';
import { initOutreach } from './outreach/db.mjs';
import { NAME } from './base/name.mjs';
import { callerAgent } from './tools/caller/claude.mjs';
import { dayStart } from './tools/listener/rules.mjs';
import { monthKey, weekStart } from './tools/reporter/rules.mjs';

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
  // Leader, Check website: one for each reason. What Leader found is in websiteWork below
  ['Example Kids Dental', 'Dentist', 'Sadar', 47, 'hello@kidsdental.example', 4.7, 64, 'https://kidsdental.example', 'new'],
  ['Demo Boxing Room', 'Gym', 'Laxmi Nagar', 48, 'hello@boxing.example', 4.5, 21, 'https://boxing.example', 'new'],
  ['Sample Tuition Point', 'Coaching class', 'Manish Nagar', 49, 'hello@tuition.example', 4.2, 38, 'https://tuition.example', 'new'],
];
const keyOf = (name) => `try-${LEADS.findIndex(l => l[0] === name) + 1}`;

export function fill(db) {
  const lead = db.prepare(`INSERT INTO gmaps_leads (key,name,category,locality,address,phone,email,rating,review_count,website,has_website,has_phone,has_email,outreach_status,tw_score,first_seen,last_seen) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  LEADS.forEach(([name, kind, area, phone, email, rating, reviews, site, status], i) => lead.run(`try-${i + 1}`, name, kind, area, `${area}, Sample City`, phone ? `90000 ${10000 + phone}` : '', email, rating, reviews, site, site ? 'YES' : 'NO', phone ? 'YES' : 'NO', email ? 'YES' : 'NO', status, Math.max(10, 95 - i * 7), now - 9 * DAY, now - DAY));
}
// Prospector: someone to decide about, and a person for each thing an email can be. Its mailbox isn't connected here either
function prospectorWork(db) {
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
// Leader: 63 finds nobody looked at, searches in every state, a repeat, and a list of backlinks. The scores are real, what the websites look like is invented
function leaderWork(db) {
  const put = (table, row) => Number(db.prepare(`INSERT INTO ${table} (${Object.keys(row)}) VALUES (${Object.keys(row).map(() => '?')})`).run(...Object.values(row)).lastInsertRowid);
  const search = (kinds, areas, status, done, days, d = {}) => {
    const id = put('jobs', { source: 'google_maps', city: 'Sample City', params_json: JSON.stringify({ areas, queries: kinds, cap: 30 }), status, total_cells: areas.length * kinds.length, done_cells: done, started_at: now - days * DAY, completed_at: status === 'done' ? now - days * DAY + 3_600_000 : null, ...d });
    let n = 0; for (const area of areas) for (const query of kinds) { const state = n >= done ? 'pending' : n === 1 && d.errors ? 'error' : 'ok'; put('searches', { job_id: id, area, query, status: state, result_count: state === 'ok' ? 12 : 0, error: state === 'error' ? 'Google took too long to answer' : null, ts: state === 'pending' ? null : now - days * DAY + n * 75_000 }); n++; }
    return id;
  };
  const first = search(['Dentist', 'Skin clinic'], ['Sadar', 'Dharampeth', 'Civil Lines'], 'done', 6, 4, { raw_results: 60, unique_leads: 41, duplicates: 19, errors: 1 }), second = search(['Gym', 'Yoga classes'], ['Wardha Road', 'Laxmi Nagar'], 'stopped', 1, 1, { raw_results: 12, unique_leads: 9, duplicates: 3 });
  const no = { web: { not_mobile: true, no_seo: true }, geo: { no_schema: true, no_answer_content: true, no_llms_txt: true, no_sitemap: true } }, bad = { web: { no_ssl: true, thin: true, no_seo: true }, geo: { no_schema: true } };
  const KINDS = ['Dentist', 'Skin clinic', 'Gym', 'Yoga classes', 'Physiotherapist'], AREAS = ['Sadar', 'Dharampeth', 'Civil Lines', 'Wardha Road', 'Laxmi Nagar'];
  const finds = [ // name, kind, area, phone, email, rating, reviews, website, audit, more
    ['Sample City Dental Care', 'Dentist', 'Sadar', 201, 'hello@citydental.example', 4.7, 312, '', {}, { has_social: 'NO', whatsapp: '9000010201' }],
    ['Demo Glow Skin Centre', 'Skin clinic', 'Dharampeth', 202, 'hello@glowskin.example', 4.6, 240, 'http://glowskin.example', no, { has_booking: 'NO', has_social: 'YES', socials_json: JSON.stringify({ instagram: ['https://www.instagram.com/demoglowskin'], facebook: ['https://www.facebook.com/tr', 'https://www.facebook.com/demoglowskin'] }) }],
    ['Example Power Gym', 'Gym', 'Wardha Road', 203, '', 4.5, 410, 'https://www.instagram.com/examplepowergym', {}, {}],
    ['नमुना आयुर्वेद आणि पंचकर्म चिकित्सालय, a very long name to see where the text ends on a small screen', 'Ayurvedic clinic', 'Trimurti Nagar', 204, 'hello@ayurveda.example', 4.8, 95, 'http://ayurveda.example', bad, {}],
    ['Demo Dance and Sweets', 'Dance classes', 'Wardha Road', 21, 'hello@sweets.example', 4.4, 130, '', {}, {}], // the phone of one customer and the email of another: Keep asks which one
    ['Sample No Phone Clinic', 'Dentist', 'Civil Lines', 0, '', 4.1, 60, '', {}, {}],
    ['Demo Stop Dental', 'Dentist', 'Sadar', 206, 'hello@stopdental.example', 4.5, 180, '', {}, {}], // on the Never contact list
    ['Example Booking Physio', 'Physiotherapist', 'Laxmi Nagar', 207, 'hello@bookphysio.example', 4.9, 75, 'https://bookphysio.example', { web: {}, geo: { no_llms_txt: true } }, { has_booking: 'YES', booking_link: 'https://bookphysio.example/book', has_social: 'NO' }],
    ...Array.from({ length: 55 }, (_, i) => [`${['Demo', 'Sample', 'Example'][i % 3]} ${KINDS[i % 5]} ${i + 1}`, KINDS[i % 5], AREAS[(i * 2) % 5], 300 + i, i % 3 ? `hello@find${i + 1}.example` : '', 3.4 + (i % 16) / 10, 5 + i * 7, i % 4 === 1 ? `https://find${i + 1}.example` : '', i % 8 === 1 ? no : {}, {}]),
  ];
  const yes = (v) => (v ? 'YES' : 'NO'), columns = new Set(db.prepare('SELECT name FROM pragma_table_info(?)').all('gmaps_leads').map(c => c.name));
  finds.forEach(([name, category, locality, phone, email, rating, review_count, website, audit, more], i) => {
    const row = { key: `find-${i + 1}`, job_id: /Gym|Yoga/.test(category) ? second : first, name, category, locality, address: `${locality}, Sample City`, phone: phone ? `90000 ${10000 + phone}` : '', email, rating: Math.round(rating * 10) / 10, review_count, website, maps_url: 'https://www.google.com/maps', has_website: yes(website), has_phone: yes(phone), has_email: yes(email), enrich_status: email ? 'ok' : 'pending', first_seen: now - 4 * DAY, last_seen: now - DAY, ...more };
    const web = classifyWeb(website), all = { ...row, ...gradeLead(row), ...gradeTimewheel(row, audit), web_kind: web.kind, web_platform: web.platform, web_group: web.group };
    put('gmaps_leads', Object.fromEntries(Object.entries(all).filter(([k, v]) => columns.has(k) && v !== undefined)));
  });
  put('dnc', { email: 'hello@stopdental.example', reason: 'They asked us to stop', ts: now - DAY });
  put('schedules', { name: 'New clinics every week', city: 'Sample City', params_json: JSON.stringify({ areas: ['Sadar', 'Dharampeth'], queries: ['Dentist'], cap: 20 }), interval_h: 168, next_run_at: now + 6 * DAY, last_run_at: now - DAY, created_at: now - 8 * DAY });
  const link = (domain, type, anchor, d) => put('sources', { key: type === 'website' ? domain : `https://${domain}/demo`, source_url: `https://${domain}/demo`, domain, type, links_to: 'https://tool.example/', anchor, ascore: 30, emails: '', phones: '', socials: '', status: 'pending', ...d });
  link('demo-blog.example', 'website', 'the best booking tools', { name: 'Demo Blog', emails: 'asha@demo-blog.example', phones: '9000010401', status: 'ok', ascore: 48 }); link('sample-agency.example', 'website', 'book a call', { status: 'no_contact' }); link('example-gone.example', 'website', 'pricing', { status: 'error' }); link('demo-new.example', 'website', 'booking page', {});
}
// Reminder: what it sent before, and a fault it told
function reminderWork(db) {
  const now = Date.now(), put = (days, kind, subject, text, state) => { const at = now - days * DAY, id = db.prepare(`INSERT INTO emails_out (tool,ref,subject,body,state,leave_at,sent_at) VALUES ('reminder',?,?,?,?,?,?)`).run(`demo-${days}-${kind}`, subject, text, state, at, at).lastInsertRowid;
    db.prepare('INSERT INTO reminder_messages (day,kind,subject,text,state,email_id,made_at,until) VALUES (?,?,?,?,?,?,?,?)').run(new Date(at + 19_800_000).toISOString().slice(0, 10), kind, subject, text, 'given', id, at, at); };
  put(2, 'evening', `${NAME}: nothing waits for you`, 'Nothing waits for you.', 'sent');
  put(1, 'evening', `${NAME} needs you: 4 things`, 'Late: 1 call (Demo Gym).\nWaiting for your approval: 2 emails.\nNot working: Google Maps search. Open Docker.', 'sent');
  db.prepare('INSERT INTO reminder_faults (id,name,told_on) VALUES (?,?,?)').run('docker', 'Google Maps search', new Date(now - DAY + 19_800_000).toISOString().slice(0, 10));
}

// Listener: a question in every state, places with each rule and one without, and a problem asked often enough to be a job
function listenerWork(db) {
  const put = (table, row) => Number(db.prepare(`INSERT INTO ${table} (${Object.keys(row)}) VALUES (${Object.keys(row).map(() => '?')})`).run(...Object.values(row)).lastInsertRowid);
  put('settings', { key: 'listener', value_json: JSON.stringify({ searches: [['UPI booking', 'https://forum.example/search?q=upi&sort=new', 2, now - DAY], ['client did not come', 'https://forum.example/search?q=no+show&sort=new', 2, now - DAY], ['need a website', 'https://www.reddit.com/r/SampleCity/search/?q=website&sort=new', 1, null]].map(([name, link, brandId, openedAt]) => ({ name, link, brandId, openedAt })) }) });
  const [free, city, coach, forum] = [['r/SampleFreelancers', 'ask'], ['r/SampleCity', 'no'], ['r/SampleCoaches', 'yes'], ['forum.example', null]].map(([name, may_name]) => put('listener_places', { name, may_name, ...(may_name && { read_at: now - 9 * DAY, user_id: 1 }) }));
  const [late, unpaid, map] = [[2, 'Clients cancel at the last minute'], [2, 'Clients book and do not pay'], [1, 'Nobody can find the clinic on the map']].map(([brand_id, name]) => put('listener_problems', { brand_id, name }));
  const day = dayStart(now);
  let n = 0;
  const ask = (place_id, brand_id, asked, days = 0, d = {}, reply = {}) => {
    const added = now - days * DAY, id = put('listener_questions', { link: `https://forum.example/t/${++n}`, link_key: `forum.example/t/${n}`, place_id, brand_id, asked, wants_reply: 1, added_by: 1, added_at: added, due_at: day, late_at: now + 6 * DAY, ...d });
    if (d.why_closed === 'counted') return id;
    const { copied, posted, result, ...words } = reply;
    put('listener_replies', { question_id: id, ...words });
    if (copied) db.prepare('UPDATE listener_replies SET copied_text=text, copied_at=?, user_id=1 WHERE question_id=?').run(copied, id);
    if (posted) db.prepare('UPDATE listener_replies SET posted_at=?, result=? WHERE question_id=?').run(posted, result ?? null, id);
    return id;
  };
  const pay = 'Ask for the payment before you confirm the time. Send a payment link and say the time is theirs once it is paid.';
  ask(city, 1, 'What should a simple website for a small clinic cost, and what must be on it?');
  ask(free, 2, 'How do I take UPI when someone books? Half the people never pay.', 1, { problem_id: unpaid }, { text: `${pay}\n\nIf you want both in one step, I built Meeticulous for this.` });
  ask(coach, 2, 'Is there a calendar that reminds my students by itself?', 0, {}, { text: 'A shared calendar with an email reminder a day before is enough for a small class.', claude_text: 'Send one reminder the evening before and one an hour before. Any calendar with email reminders can do the first.' });
  ask(forum, 1, 'माझ्या आईचा लहान दवाखाना आहे. वेबसाइटवर काय असायला हवे, खर्च किती येईल, आणि लोकांना फोन न करता वेळ कशी निवडता येईल हे कसे ठरवावे, याबद्दल कोणी सविस्तर सांगू शकेल का, कारण आम्हाला यातले काहीच माहीत नाही आणि आधी दोन वेळा पैसे वाया गेले आहेत?', 0, {}, { text: 'आधी वेळ, पत्ता आणि फोन नंबर पहिल्या पानावर ठेवा. बाकीचे नंतर वाढवता येते.' });
  ask(coach, 2, 'How do you ask for an advance without sounding rude?', 0, {}, { text: pay, copied: now - 3_600_000 });
  ask(coach, 2, 'Do you take money before the first class?', 4, { closed_at: now - 3 * DAY, why_closed: 'posted', problem_id: unpaid }, { text: pay, copied: now - 3 * DAY, posted: now - 3 * DAY });
  for (const [place, days] of [[coach, 21], [coach, 12], [coach, 8], [free, 5], [forum, 2]]) ask(place, 2, 'A client cancelled ten minutes before. What do you do?', days, { problem_id: late, wants_reply: 0, closed_at: now - days * DAY, why_closed: 'counted' });
  ask(city, 1, 'People say they cannot find our clinic. How do we fix the map?', 3, { problem_id: map, wants_reply: 0, closed_at: now - 3 * DAY, why_closed: 'counted' });
  ask(free, 2, 'Which bank is best for a freelancer?', 2, { closed_at: now - DAY, why_closed: 'skipped', skip_reason: 'not us' });
  ask(city, 1, 'Who can make a menu card by tonight?', 9, { closed_at: now - 2 * DAY, why_closed: 'late' });
  ask(forum, 1, '', 40, { asked_deleted_at: now - DAY, closed_at: now - 32 * DAY, why_closed: 'skipped', skip_reason: 'other' });
}
// Reporter: one client for each thing a report can be, and two weeks of history. Checks are off here, so the reports come with their numbers
function reporterWork(db) {
  const put = (table, row) => Number(db.prepare(`INSERT INTO ${table} (${Object.keys(row).map(k => `"${k}"`)}) VALUES (${Object.keys(row).map(() => '?')})`).run(...Object.values(row)).lastInsertRowid);
  const site = 'Opens in 2.1 seconds, safe address, works on a phone';
  const client = (name, language, email, since) => {
    const id = put('customers', { name, kind: 'Gym', area: 'Sadar', language, tool: 'base', added_at: now - 90 * DAY });
    if (email) put('customer_contacts', { customer_id: id, kind: 'email', value: email, same: email, tool: 'base', added_at: now });
    put('customer_brands', { customer_id: id, brand_id: 1, status: 'client', changed_at: since ?? now - 90 * DAY });
    if (since) { put('history', { at: since, tool: 'base', brand_id: 1, customer_id: id, user_id: 1, what: 'client', text: 'Became a client' }); put('report_clients', { customer_id: id, brand_id: 1, since, started_at: now }); }
    return id;
  };
  // [value, value at the start]: null for one that was not checked, or not known
  const numbers = (id, since, at, was, is, last = null) => JSON.stringify({ from: last ? last.to : since, to: at, ...Object.fromEntries(['rating', 'reviews', 'website'].map((k, i) => {
    const first = was?.[i] == null ? null : { value: was[i], at: since };
    if (first) put('customer_numbers', { customer_id: id, what: k, value: first.value, source: 'Google', at: since });
    return [k, { first, last: last ? last[k].now : null, now: is?.[i] == null ? { value: null, at, known: first, why: k === 'website' ? "Not checked: the website didn't answer." : 'Not checked: Docker is not running.' } : { value: is[i], at } }];
  })) });
  const report = (id, at, more) => {
    const action = put('next_actions', { tool: 'reporter', type: 'report', customer_id: id, brand_id: 1, line: 'Monthly report', due_at: at, when: 'day', made_at: at, ...(more.sent && { done_at: at, done_how: 'report sent' }) });
    const { sent, ...words } = more, row = put('reports', { action_id: action, customer_id: id, brand_id: 1, month: monthKey(at), created_at: at, ...words });
    return { row, action };
  };
  const yes = (row, at, file) => {
    db.prepare(`UPDATE reports SET state='approved', approved_by=1, approved_at=?, approved_for='try', made_from='try', file=?, how='by hand' WHERE id=?`).run(at, file, row);
    db.prepare(`UPDATE reports SET state='sent', sent_at=? WHERE id=?`).run(at, row);
  };

  // first numbers, last month's report, and one due today whose rating fell
  const since = now - 62 * DAY, month = now - 31 * DAY, a = client('Sample Rise Gym', 'en', 'hello@rise.example', since);
  const before = numbers(a, since, month, [4.6, 40, site], [4.6, 55, site]);
  const pdf = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF';
  const dir = path.join(path.dirname(db.location()), 'data', 'reports'), name = `reports/${crypto.randomUUID()}.pdf`;
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, '..', name), pdf);
  const old = report(a, month, { sent: true, did: 'Set up the website and the Google listing.', next: 'Ask happy members for a review.', numbers_json: before });
  yes(old.row, month, JSON.stringify({ name, as: 'Report.pdf', sha: crypto.createHash('sha256').update(pdf).digest('hex') }));
  report(a, now, { numbers_json: numbers(a, since, now, [4.6, 40, site], [4.3, 71, site], JSON.parse(before)), extra_json: JSON.stringify([{ name: 'Bookings from the website', last: '9', now: '14', from: 'Booking page' }]) });
  // website and rating could not be checked, and a long name
  const b = client('नमुना आरोग्य आणि व्यायाम केंद्र, a very long name to see where the text ends on a small screen', 'mr', 'hello@arogya.example', now - 31 * DAY);
  report(b, now, { did: 'Google वरची वेळ अद्ययावत केली.', numbers_json: numbers(b, now - 31 * DAY, now, [4.2, 33, site], [null, 36, null]) });
  // no first numbers, and no email address
  const c = client('Example Corner Studio', 'en', null, now - 31 * DAY);
  report(c, now, { numbers_json: numbers(c, now - 31 * DAY, now, null, [4.8, 12, 'none on Google']) });
  // in Hindi, written by a team member or Claude, waiting for the owner
  const d = client('Demo Yoga Kendra', 'hi', 'hello@kendra.example', now - 31 * DAY);
  report(d, now, { did: 'वेबसाइट पर क्लास का समय जोड़ा।', next: 'नए फ़ोटो लगाएँगे।', numbers_json: numbers(d, now - 31 * DAY, now, [4.5, 20, site], [4.6, 27, site]) });
  // a client from before the history: no reports until someone presses Start reports
  client('Sample Old Friends Gym', 'en', 'hello@oldfriends.example', null);

  const week = weekStart(now), line = (at, what, more = {}) => put('history', { at, tool: 'base', brand_id: 1, customer_id: a, user_id: 1, what, ...more });
  for (const at of [Math.max(week, now - 3_600_000), week - 3 * DAY]) { line(at, 'email_sent'); line(at, 'email_sent'); line(at, 'reply'); line(at, 'call'); }
  line(Math.max(week, now - 1_800_000), 'quote_sent', { amount_paise: 1_800_000 });
  line(week - 2 * DAY, 'paid', { amount_paise: 1_200_000 });
}
// Quoter: a price list, and a quote in every state. The numbers and the prices are invented
function quoterWork(db) {
  const put = (table, row) => Number(db.prepare(`INSERT INTO ${table} (${Object.keys(row).map(k => `"${k}"`)}) VALUES (${Object.keys(row).map(() => '?')})`).run(...Object.values(row)).lastInsertRowid);
  const day = dayStart(now), brand = JSON.parse(db.prepare('SELECT profile_json p FROM brands WHERE id=1').get().p);
  const prices = [['site', 'Website with 5 pages', 1_800_000], ['booking', 'Online booking', 600_000], ['listing', 'Google listing', 250_000], ['care', 'Looking after the website, for a year', 1_200_000]].map(([id, name, pricePaise]) => ({ id, name, pricePaise, taxRate: 18, sac: '998314', on: true }));
  db.prepare('UPDATE brands SET profile_json=? WHERE id=1').run(JSON.stringify({ ...brand, prices: [...prices, { id: 'old', name: 'Logo', pricePaise: 300_000, taxRate: 18, sac: '998391', on: false }] }));
  const ready = { state: 'Maharashtra', billing_address: '12 Sample Road, Sample City 440001' };
  const quote = (name, language, email, items, d = {}, more = {}) => {
    const customer = put('customers', { name, kind: 'Clinic', area: 'Sadar', language, tool: 'base', added_at: now - 20 * DAY, ...more }), { days = 0, line = 'Asked for a quote on the phone', note = null, step = {}, ...rest } = d;
    if (email) put('customer_contacts', { customer_id: customer, kind: 'email', value: email, same: email, tool: 'base', added_at: now });
    const at = now - days * DAY, action = put('next_actions', { tool: 'quoter', type: 'quote', customer_id: customer, brand_id: 1, line, note, due_at: at, when: 'day', user_id: 1, made_at: at, ...(rest.sent_at && { done_at: rest.sent_at, done_how: 'quote sent' }) });
    if (!items) return { customer };
    const id = put('quotes', { ref: crypto.randomUUID(), action_id: action, customer_id: customer, brand_id: 1, valid_until: dayStart(at) + 14 * DAY, state_name: more.state ?? '', address: more.billing_address ?? '', subject: `Your quote, ${name}`, body: 'Hello,\n\nHere is the quote we talked about, as a PDF.\n\nIs this what you had in mind?', user_id: 1, created_at: at });
    items.forEach(([price, qty], i) => { const p = prices.find(x => x.id === price) ?? { id: null, name: price, pricePaise: 450_000, taxRate: 18, sac: '998314' }; put('quote_lines', { quote_id: id, place: i, price_id: p.id, name: p.name, qty, price_paise: p.pricePaise, tax_rate: p.taxRate, sac: p.sac }); });
    const set = (x) => db.prepare(`UPDATE quotes SET ${Object.keys(x).map(k => `${k}=?`)} WHERE id=?`).run(...Object.values(x), id), { state, number, total_paise, sent_at, answer, ...end } = rest;
    if (state === 'asking') set({ state, asked_by: 1 });
    else if (state) { set({ state: 'approved', print: 'try', approved_for: 'try', approved_by: 1, approved_at: at }); if (number) set({ state: 'issued', number, total_paise, how: 'by hand', ...end }); if (sent_at) set({ state: 'sent', sent_at }); if (answer) set({ state: answer === 'yes' ? 'accepted' : 'declined', answer, answered_at: now - DAY }); }
    if (sent_at) put('history', { at: sent_at, tool: 'quoter', brand_id: 1, customer_id: customer, user_id: 1, what: 'quote_sent', text: `Quote ${number}`, amount_paise: total_paise });
    if (sent_at && !answer) put('next_actions', { tool: 'quoter', type: 'quote_answer', ref: String(id), customer_id: customer, brand_id: 1, line: 'Ask about the quote', due_at: day, when: 'day', user_id: 1, made_at: sent_at });
    if (answer === 'yes') put('next_actions', { tool: 'quoter', type: 'invoice', ref: String(id), customer_id: customer, brand_id: 1, line: 'Make the invoice in Papertrail', due_at: day, when: 'day', user_id: 1, made_at: now - DAY });
    return { customer, id };
  };
  quote('Demo Smile Studio', 'en', 'hello@smilestudio.example', null, { note: 'Wants the website and online booking' }, ready);
  quote('नमुना बाल रुग्णालय आणि माता आरोग्य केंद्र, a very long name to see where it ends', 'mr', 'hello@bal.example', [['site', 1], ['care', 1]]); // no address, no state
  quote('Sample Eye Care', 'hi', 'hello@eyecare.example', [['site', 1], ['listing', 1], ['Photos of the clinic', 1]], { state: 'asking' }, ready);
  quote('Example Yoga Hall', 'en', 'hello@yogahall.example', [['site', 1], ['booking', 1]], { state: 'approved' }, ready);
  quote('Demo Corner Cafe', 'en', null, [['listing', 1]], { state: 'approved' }, ready); // no email address
  quote('Sample Dance Room', 'en', 'hello@danceroom.example', [['site', 1]], { state: 'issued', number: 'DEMO-101', total_paise: 2_124_000 }, ready);
  quote('Example Dental Point', 'en', 'hello@dentalpoint.example', [['booking', 2]], { state: 'issued', number: 'DEMO-102', total_paise: 1_416_000, look_first: 1 }, ready);
  quote('Demo Physio Room', 'en', 'hello@physioroom.example', [['site', 1], ['booking', 1]], { state: 'sent', number: 'DEMO-097', total_paise: 2_832_000, days: 4, sent_at: now - 3 * DAY }, ready);
  quote('Sample Music School', 'mr', 'hello@musicschool.example', [['site', 1]], { state: 'sent', number: 'DEMO-090', total_paise: 2_124_000, days: 16, sent_at: now - 16 * DAY }, ready); // ran out
  quote('Example Skin Room', 'en', 'hello@skinroom.example', [['site', 1], ['care', 1]], { state: 'sent', number: 'DEMO-095', total_paise: 3_540_000, days: 8, sent_at: now - 8 * DAY, answer: 'yes' }, ready);
  quote('Demo Tuition Point', 'en', 'hello@tuition.example', [['listing', 1]], { state: 'sent', number: 'DEMO-094', total_paise: 295_000, days: 9, sent_at: now - 9 * DAY, answer: 'no' }, ready);
}
// Leader: websites it could not read
function websiteWork(db) {
  const put = db.prepare(`INSERT INTO site_checks (key,website,state,reason,tries,first_at,last_at,person_at) SELECT key,website,'person',?,?,?,?,? FROM gmaps_leads WHERE key=?`);
  for (const [name, why, days] of [['Example Beauty Studio', 'silent', 1], ['Example Kids Dental', 'gone', 9], ['Demo Boxing Room', 'thin', 1], ['Sample Tuition Point', 'refused', 0]]) { const last = now - days * DAY, twice = ['silent', 'gone'].includes(why); put.run(why, twice ? 2 : 1, twice ? last - DAY : last, last, last, keyOf(name)); }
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
  prospectorWork(db);
  db.exec('UPDATE users SET prospects=1');
  mailerWork(db);
  makerWork(db);
  websiteWork(db);
  reporterWork(db);
  quoterWork(db);
  leaderWork(db); leaderScores(db);
  listenerWork(db);
  reminderWork(db);
}

// What Leader knows about reviews, and the new scores, which the owner can switch on under Leader > New scores
function leaderScores(db) {
  const put = db.prepare('INSERT OR REPLACE INTO review_counts (key,day,count,stars,by_star,newest) VALUES (?,?,?,?,?,?)'), today = dayStart(now), all = db.prepare(`SELECT key, review_count n, rating FROM gmaps_leads WHERE review_count>0 AND key NOT LIKE 'customer:%'`).all();
  all.forEach(({ key, n, rating }, i) => { if (i % 5 === 4) return; const bad = Math.round(n * (i % 6) / 20); put.run(key, today - 95 * DAY, Math.max(1, n - i % 14), rating, null, null); put.run(key, today, n, rating, JSON.stringify({ 1: bad, 2: 0, 3: 0, 4: 0, 5: n - bad }), now - (i % 9) * 12 * DAY); });
  const b = makeBase(initOutreach(db)); scoreSome(b, db.prepare('SELECT key FROM gmaps_leads').all().map(l => l.key));
}

const AGENTS = process.env.TRY_AGENTS === '1';
const app = await startApp({ seed: fill, port: PORT, env: { PRACTICE: '1', ...(AGENTS && { AGENTS_OFF: '', NODE_TEST_CONTEXT: process.env.NODE_TEST_CONTEXT ?? '' }) } }).catch(e => { console.error(/already running/.test(e.message) ? `Port ${PORT} is taken. Is the practice app open already?` : e.message); process.exit(1); });
await app.owner(); app.open(fillRest);
if (AGENTS) app.open(db => db.prepare(`INSERT INTO agents (tool,on_at,paid_off_at,resumed_at,runs_a_day) VALUES ('caller',?,?,?,?)`).run(now, now, now, callerAgent(makeBase(initOutreach(db))).runs)); // last, so it starts when the calls are there
fs.mkdirSync(path.join(app.dir, 'lists', 'demo'), { recursive: true });
fs.writeFileSync(path.join(app.dir, 'lists', 'demo', '2026-12.csv'), 'name,website,email\nDemo Blog,https://demo-blog.example,asha@demo-blog.example\n"Sample & Sons <Shop>",https://sons.example/?a=1&b=2,hello@sons.example\n');
// 127.0.0.1, not localhost: a sign-in there would replace the one of the real app in the same browser
console.log(`\nPractice app: http://127.0.0.1:${PORT}\nName: owner    Password: owner password\nEverything in it is invented, and nothing is sent. Only a search or Find contact details, if you start one, uses the internet.${AGENTS ? " Caller's agent is on: agents use the owner's Claude plan, and work Monday to Saturday 8:30 to 18:30." : ''} Ctrl + C stops it and deletes it.`);
let closing = false; // Ctrl + C reaches the app as well, so it may be gone first
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(s, async () => { closing = true; await app.stop(); process.exit(0); });
await app.exited(); await new Promise(r => setTimeout(r, 200)); if (!closing) { console.error('The practice app stopped by itself.\n' + app.output()); await app.stop(); process.exit(1); }
