// npm run try: Poster's invented data
import { TRIAL } from '../../tools/poster/db.mjs';
import { columnsFor } from '../../tools/poster/pictures.mjs';
import { DAY, now } from './shared.mjs';
export function posterWork(db) {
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
  // What the agent wrote, two with a picture, and one that waits to be put on X by hand
  const run = Number(db.prepare(`INSERT INTO poster_rounds (kind,started_at,finished_at,reason,agent) VALUES ('round',?,?,'Two jokes and one tip.','poster')`).run(now - DAY / 12, now - DAY / 13).lastInsertRowid);
  const own = db.prepare(`INSERT INTO poster_posts (voice,lane,kind,text,original,status,created_at,at,confirm_json,round_id,agent,shape,owner_only,approved_by,approved_at,picture_json,picture_print,picture_ok,check_json,checked_version) VALUES ('founder','planned',?,?,?,?,?,?,?,?,'poster',?,?,?,?,?,?,?,NULL,NULL)`);
  const write = (kind, text, shape, status, days, pic, confirm = []) => { const c = pic ? columnsFor(null, pic, 'founder') : {}, yes = status === 'approved'; own.run(kind, text, text, status, now - DAY / 12, now + days * DAY, JSON.stringify(confirm), run, shape, TRIAL, yes ? 1 : null, yes ? now - DAY / 24 : null, c.picture_json ?? null, c.picture_print ?? null, yes ? c.picture_print ?? null : null); };
  write('joke', 'The umbrella has seen more of the office than the sky.', 'lost property note about an umbrella', 'draft', 1.6, { mood: 'riso', layout: 'stack', description: 'Large words: The umbrella knows you will forget it. Below, a small table: carried 41 days, opened 2, left behind today.', parts: [{ kind: 'big', text: 'The umbrella knows you will forget it' }, { kind: 'table', rows: [['Carried', '41 days'], ['Opened', '2 days'], ['Left behind', 'today']] }] });
  write('joke', 'आज कोणतीच घाई नाही.', 'painted shop sign about tea', 'approved', -0.01, { mood: 'signboard', layout: 'stack', description: 'A painted sign in Marathi says that it is fine if the tea went cold, with a stamp: no hurry.', parts: [{ kind: 'big', text: 'चहा थंड झाला तरी चालेल' }, { kind: 'stamp', text: 'घाई नाही', small: 'आजपुरतं' }] });
  write('tip', 'Put your last free slot first in the list. People read one line and stop.', 'one useful line without a joke', 'draft', 2.2, null, ['People often read only the first line of a list']);
}
