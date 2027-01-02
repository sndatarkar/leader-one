// npm run try: the invented businesses that the data of every tool is about, and the one time they all count from
export const DAY = 86400_000, now = Date.now();
// name, kind, area, phone, email, rating, reviews, website, status. Addresses end in .example, which can never belong to anyone
export const LEADS = [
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
  ['Demo Cycle Shop', 'Bicycle shop', 'Sadar', 50, 'hello@cycles.example', 4.4, 36, '', 'replied'],
  // Leader, Check website: one for each reason. What Leader found is in websiteWork below
  ['Example Kids Dental', 'Dentist', 'Sadar', 47, 'hello@kidsdental.example', 4.7, 64, 'https://kidsdental.example', 'new'],
  ['Demo Boxing Room', 'Gym', 'Laxmi Nagar', 48, 'hello@boxing.example', 4.5, 21, 'https://boxing.example', 'new'],
  ['Sample Tuition Point', 'Coaching class', 'Manish Nagar', 49, 'hello@tuition.example', 4.2, 38, 'https://tuition.example', 'new'],
];
export const keyOf = (name) => `try-${LEADS.findIndex(l => l[0] === name) + 1}`;
export const customerOf = (db, key) => db.prepare(`SELECT customer_id id FROM customer_sources WHERE tool='leader' AND ref=?`).get(key).id;
