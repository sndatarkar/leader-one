// npm run try: Caller's invented data
import { DAY, customerOf, now } from './shared.mjs';
export function callerWork(db) {
  const at = (key) => customerOf(db, key);
  const past = db.prepare(`INSERT INTO history (at,tool,brand_id,customer_id,user_id,what,text,said,language) VALUES (?,?,1,?,1,?,?,?,?)`);
  past.run(now - 6 * DAY, 'caller', at('try-5'), 'call', 'Talked for 4 minutes', 'पहले सैंपल दिखाओ, फिर पैसे की बात करेंगे। मंगलवार को फ़ोन करना।', 'hi');
  past.run(now - 6 * DAY + 60_000, 'caller', at('try-5'), 'interested', 'Wants a website with timings and a map', null, null);
  past.run(now - 12 * DAY, 'caller', at('try-2'), 'call', 'Talked for 2 minutes', 'Call me after the exams.', 'en');
  const next = db.prepare(`INSERT INTO next_actions (tool,type,customer_id,brand_id,line,note,due_at,"when",user_id,made_at) VALUES (?,?,?,1,?,?,?,?,1,?)`);
  next.run('caller', 'call', at('try-5'), 'Wants to see a sample first', 'Ask for the timings of both doctors', now - DAY, 'day', now - 6 * DAY);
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
}
