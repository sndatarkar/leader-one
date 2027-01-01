// npm run try: Leader's invented data
import { classifyWeb } from '../../base/web-kind.mjs';
import { makeBase } from '../../base/base.mjs';
import { initOutreach } from '../../outreach/db.mjs';
import { gradeLead } from '../../tools/leader/grade.mjs';
import { gradeTimewheel } from '../../tools/leader/grade-timewheel.mjs';
import { scoreSome } from '../../tools/leader/scores.mjs';
import { dayStart } from '../../tools/listener/rules.mjs';
import { DAY, keyOf, now } from './shared.mjs';
// Leader: 63 finds nobody looked at, searches in every state, a repeat, and a list of backlinks. The scores are real, what the websites look like is invented
export function leaderWork(db) {
  const put = (table, row) => Number(db.prepare(`INSERT INTO ${table} (${Object.keys(row)}) VALUES (${Object.keys(row).map(() => '?')})`).run(...Object.values(row)).lastInsertRowid);
  const search = (kinds, areas, status, done, days, d = {}) => {
    const id = put('jobs', { source: 'google_maps', city: 'Sample City', params_json: JSON.stringify({ areas, queries: kinds, cap: 30 }), status, total_cells: areas.length * kinds.length, done_cells: done, started_at: now - days * DAY, completed_at: status === 'done' ? now - days * DAY + 3_600_000 : null, ...d });
    let n = 0; for (const area of areas) for (const query of kinds) { const state = n >= done ? 'pending' : n === 1 && d.errors ? 'error' : 'ok'; put('searches', { job_id: id, area, query, status: state, result_count: state === 'ok' ? 12 : 0, error: state === 'error' ? 'Google took too long to answer' : null, ts: state === 'pending' ? null : now - days * DAY + n * 75_000 }); n++; }
    return id;
  };
  const first = search(['Dentist', 'Skin clinic'], ['Sadar', 'Dharampeth', 'Civil Lines'], 'done', 6, 4, { raw_results: 60, unique_leads: 41, duplicates: 19, errors: 1 }), second = search(['Gym', 'Yoga classes'], ['Wardha Road', 'Laxmi Nagar'], 'stopped', 1, 1, { raw_results: 12, unique_leads: 9, duplicates: 3 });
  put('leader_plan_searches', { job_id: search(['Dentist', 'Dental clinic'], ['Civil Lines'], 'done', 2, 2, { raw_results: 21, unique_leads: 6, duplicates: 15 }), plan_id: 1, line: 0, grp: 'Dental / Ortho', city: 'Sample City', area: 'Civil Lines', at: now - 2 * DAY }); // of the plan that test/practice/manager.mjs puts in force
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
}// Leader: websites it could not read
export function websiteWork(db) {
  const put = db.prepare(`INSERT INTO site_checks (key,website,state,reason,tries,first_at,last_at,person_at) SELECT key,website,'person',?,?,?,?,? FROM gmaps_leads WHERE key=?`);
  for (const [name, why, days] of [['Example Beauty Studio', 'silent', 1], ['Example Kids Dental', 'gone', 9], ['Demo Boxing Room', 'thin', 1], ['Sample Tuition Point', 'refused', 0]]) { const last = now - days * DAY, twice = ['silent', 'gone'].includes(why); put.run(why, twice ? 2 : 1, twice ? last - DAY : last, last, last, keyOf(name)); }
}

// What Leader knows about reviews, and the new scores, which the owner can switch on under Leader > New scores
export function leaderScores(db) {
  const put = db.prepare('INSERT OR REPLACE INTO review_counts (key,day,count,stars,by_star,newest) VALUES (?,?,?,?,?,?)'), today = dayStart(now), all = db.prepare(`SELECT key, review_count n, rating FROM gmaps_leads WHERE review_count>0 AND key NOT LIKE 'customer:%'`).all();
  all.forEach(({ key, n, rating }, i) => { if (i % 5 === 4) return; const bad = Math.round(n * (i % 6) / 20); put.run(key, today - 95 * DAY, Math.max(1, n - i % 14), rating, null, null); put.run(key, today, n, rating, JSON.stringify({ 1: bad, 2: 0, 3: 0, 4: 0, 5: n - bad }), now - (i % 9) * 12 * DAY); });
  const b = makeBase(initOutreach(db)); scoreSome(b, db.prepare('SELECT key FROM gmaps_leads').all().map(l => l.key));
}
