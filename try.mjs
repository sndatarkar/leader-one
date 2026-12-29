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
];

export function fill(db) {
  const lead = db.prepare(`INSERT INTO gmaps_leads (key,name,category,locality,address,phone,email,rating,review_count,website,has_website,has_phone,has_email,outreach_status,tw_score,first_seen,last_seen) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  LEADS.forEach(([name, kind, area, phone, email, rating, reviews, site, status], i) => lead.run(`try-${i + 1}`, name, kind, area, `${area}, Sample City`, phone ? `90000 1000${phone}` : '', email, rating, reviews, site, site ? 'YES' : 'NO', phone ? 'YES' : 'NO', email ? 'YES' : 'NO', status, 95 - i * 7, now - 9 * DAY, now - DAY));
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
}

const app = await startApp({ seed: fill, port: PORT, env: { PRACTICE: '1' } }).catch(e => { console.error(/already running/.test(e.message) ? `Port ${PORT} is taken. Is the practice app open already?` : e.message); process.exit(1); });
await app.owner(); app.open(fillRest);
// 127.0.0.1, not localhost: a sign-in there would replace the one of the real app in the same browser
console.log(`\nPractice app: http://127.0.0.1:${PORT}\nName: owner    Password: owner password\nEverything in it is invented, and nothing is sent. Only a search or Find contact details, if you start one, uses the internet. Ctrl + C stops it and deletes it.`);
let closing = false; // Ctrl + C reaches the app as well, so it may be gone first
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(s, async () => { closing = true; await app.stop(); process.exit(0); });
await app.exited(); await new Promise(r => setTimeout(r, 200)); if (!closing) { console.error('The practice app stopped by itself.\n' + app.output()); await app.stop(); process.exit(1); }
