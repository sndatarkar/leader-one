// npm run try: Listener's invented data
import { dayStart } from '../../tools/listener/rules.mjs';
import { DAY, now } from './shared.mjs';
// Listener: a question in every state, places with each rule and one without, and a problem asked often enough to be a job
export function listenerWork(db) {
  const put = (table, row) => Number(db.prepare(`INSERT INTO ${table} (${Object.keys(row)}) VALUES (${Object.keys(row).map(() => '?')})`).run(...Object.values(row)).lastInsertRowid);
  put('settings', { key: 'listener', value_json: JSON.stringify({ searches: [['UPI booking', 'https://forum.example/search?q=upi&sort=new', 2, now - DAY], ['client did not come', 'https://forum.example/search?q=no+show&sort=new', 2, now - DAY], ['need a website', 'https://www.reddit.com/r/SampleCity/search/?q=website&sort=new', 1, null]].map(([name, link, brandId, openedAt]) => ({ name, link, brandId, openedAt })), x: { on: false, accounts: ['sample_one', 'sample_two'], topics: ['late clients', 'first invoice'], rivals: [{ name: 'Sample Tool', account: 'sampletool' }] } }) });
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
  // found on X: one with a reply of the agent that names us, one of an account, one about a competitor, one answered four days ago. Reading itself is off here, because there are no keys
  const x = put('listener_places', { name: 'X' }), look = put('listener_looks', { day, part: 'morning', started_at: now - 40 * 60_000, ended_at: now - 40 * 60_000, usd: 0.04, found: 8 });
  const found = (number, found_in, asked, d = {}, reply = {}) => ask(x, 2, asked, 0, { link: `https://x.com/i/status/${number}`, link_key: `x:${number}`, found_by: 'x', found_in, there_at: now - 80 * 60_000, late_at: now + 15 * 3_600_000, author_key: `practice-${number}`, look_id: look, ...d }, reply);
  const mine = (text) => ({ text, claude_text: text, agent: 'listener' });
  found(7000000001, 'competitors', 'Thinking of trying Sample Tool for my paid calls. Or should I just keep sending a payment link?', {}, mine('We make one of these, so yes, biased. Meeticulous is free to start. Compare both before printing the visiting card.'));
  found(7000000002, 'accounts', 'Client no-showed again. Third time this month.', {}, mine("Take the fee when they book. People remember appointments they've already paid for."));
  found(7000000003, 'mentions', 'Is @sample_brand also for a yoga class with ten people?'); found(7000000004, 'accounts', 'पाच मिनिटांचं काम आहे म्हणाले. आता दोन तास झाले.');
  for (let i = 5; i < 9; i++) found(7000000000 + i, 'accounts', `Sample post number ${i} about a client who wanted one more small change.`);
  found(7000000009, 'accounts', '', { asked_deleted_at: now - 3 * DAY, added_at: now - 4 * DAY, closed_at: now - 4 * DAY, why_closed: 'posted', author_key: null, look_id: null }, { ...mine('Click seven is acceptance.'), copied: now - 4 * DAY, posted: now - 4 * DAY });
  ask(forum, 1, '', 40, { asked_deleted_at: now - DAY, closed_at: now - 32 * DAY, why_closed: 'skipped', skip_reason: 'other' });
}
