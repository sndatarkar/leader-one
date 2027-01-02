// npm run try: Reporter's invented data
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { printOf } from '../../base/agents/checks.mjs';
import { monthKey, weekStart } from '../../tools/reporter/rules.mjs';
import { DAY, now } from './shared.mjs';
// Reporter: one client for each thing a report can be, and two weeks of history. Checks are off here, so the reports come with their numbers
export function reporterWork(db) {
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
  // what Reporter's agent offers beside the notes: in English and checked, and in Marathi with a comment that waits
  const offered = (name, lang, email, notes, words) => { const c = client(name, lang, email, now - 31 * DAY), r = report(c, now, { ...notes, numbers_json: numbers(c, now - 31 * DAY, now, [4.4, 50, site], [4.5, 58, site]), claude_json: JSON.stringify({ ...words, notes: JSON.stringify([notes.did, notes.next, null]) }), agent: 'reporter', agent_run: 1, version: 1, written_json: JSON.stringify({ first: { agent: 'reporter', run: 1 }, original: words }) }); return { id: r.row, customer: c, words }; };
  const e = offered('Example Step Aerobics', 'en', 'hello@step.example', { did: 'new timings, 3 photos', next: 'reviews' }, { did: 'We put the new timings and 3 photos on the website.', next: 'We will ask your members for a review.' }), f = offered('नमुना पोहण्याचा तलाव', 'mr', 'hello@talav.example', { did: 'वेळा बदलल्या', next: '' }, { did: 'आम्ही वेबसाइटवर नवीन वेळा लिहिल्या.', next: '' });
  put('agent_checks', { tool: 'reporter', draft: `r${e.id}`, print: printOf(e.words), holds: 1, run_id: 2, customer_id: e.customer, at: now });
  put('agent_comments', { tool: 'reporter', ref: `r${f.id}`, customer_id: f.customer, text: 'Say that it is for the monsoon', user_id: 1, at: now });
  // a client from before the history: no reports until someone presses Start reports
  client('Sample Old Friends Gym', 'en', 'hello@oldfriends.example', null);

  const week = weekStart(now), line = (at, what, more = {}) => put('history', { at, tool: 'base', brand_id: 1, customer_id: a, user_id: 1, what, ...more });
  for (const at of [Math.max(week, now - 3_600_000), week - 3 * DAY]) { line(at, 'email_sent'); line(at, 'email_sent'); line(at, 'reply'); line(at, 'call'); }
  line(Math.max(week, now - 1_800_000), 'quote_sent', { amount_paise: 1_800_000 });
  line(week - 2 * DAY, 'paid', { amount_paise: 1_200_000 });
}
