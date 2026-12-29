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
  ['Sample Physio Care', 'Physiotherapist', 'Sitabuldi', 5, '', 4.3, 24, '', 'new'],
  ['Example Beauty Studio', 'Beauty salon', 'Civil Lines', 6, 'hello@beauty.example', 4.7, 18, 'https://beauty.example', 'new'],
  ['Sample Strength Gym', 'Gym', 'Laxmi Nagar', 7, 'hello@strength.example', 4.4, 88, 'https://strength.example', 'won'],
  ['Demo Tutor', 'Home tutor', 'Sadar', 8, 'hello@tutor.example', 4.0, 9, '', 'lost'],
  ['नमुना डेंटल क्लिनिक, a very long name to see where the text ends on a small screen', 'Dentist', 'Trimurti Nagar', 9, '', 3.9, 112, '', 'new'],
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
  const post = db.prepare(`INSERT INTO poster_posts (voice,lane,kind,text,original,status,created_at,at) VALUES (?,'planned','tip',?,?,'draft',?,?)`);
  for (const [voice, text, days] of [['founder', 'Your clinic closes at 8. Google says 6. Guess who your 7 pm patient called instead.', 1], ['brand', 'If your website takes 6 seconds to open, people have already called the next shop.', 2]]) post.run(voice, text, text, now, now + days * DAY);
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
