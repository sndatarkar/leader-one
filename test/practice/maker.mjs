// npm run try: Maker's invented data
import { printOf } from '../../base/agents/checks.mjs';
import { DAY, customerOf, now } from './shared.mjs';
export function makerAsked(db) {
  const next = db.prepare(`INSERT INTO next_actions (tool,type,customer_id,brand_id,line,note,due_at,"when",user_id,made_at) VALUES (?,?,?,1,?,?,?,?,1,?)`);
  next.run('maker', 'sample', customerOf(db, 'try-2'), 'Asked for a page with the batches', null, now, 'day', now - 2 * DAY);
}
// Maker: one step for each case. A gym with everything, a long Marathi name, a salon, a shop to send to by hand, a professional, two addresses
export function makerWork(db) {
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
  // What Maker's agent wrote: one in Marathi that is not checked yet, one that was found wrong, and one written again after a comment. The pictures are made when it is opened
  const wrote = (n, name, kind, lang, look, w, more = {}) => {
    const id = put('customers', { name, kind, area: 'Sadar', language: lang, tool: 'base', added_at: now - 3 * DAY }), line = (text, from) => ({ text, source: `Claude, from: ${from}` }); put('customer_contacts', { customer_id: id, kind: 'email', value: `hello@maker${n}.example`, same: `hello@maker${n}.example`, tool: 'base', added_at: now });
    const step = put('next_actions', { tool: 'maker', type: 'sample', customer_id: id, brand_id: 1, line: 'Asked for a sample', note: w.note, due_at: now, when: 'day', user_id: 1, made_at: now - DAY }), fields = { heading: w.heading, line: w.line, services: w.services.join('\n'), subject: w.subject, email: w.email };
    const s = put('samples', { action_id: step, customer_id: id, brand_id: 1, look, subject: w.subject, body: w.email, created_at: now, agent: 'maker', agent_run: 1, version: 1, words_json: JSON.stringify({ lang, by: 'claude', kept: ['heading', 'line', 'services', 'subject', 'body'], name: { text: name, source: 'Customer details' }, heading: line(w.heading, kind), line: line(w.line, kind), services: w.services.map(x => line(x, w.note)), hours: null, area: null, phone: null, rating: null }), written_json: JSON.stringify({ first: { agent: 'maker', run: 1 }, original: fields }), ...more });
    return { id: s, customer: id, fields };
  };
  const about = (m) => ({ tool: 'maker', customer_id: m.customer, at: now }), email = 'Hello,\n\nWe made a sample of how your website could look. The two pictures show it on a laptop and on a phone. Nothing is online.\n\nWhat would you change?';
  wrote(61, 'नमुना योग वर्ग', 'Yoga classes', 'mr', 'gym', { note: 'सकाळचे वर्ग दाखवा', heading: 'सकाळची सुरुवात योगाने', line: 'सदर मधले योग वर्ग', services: ['सकाळचे वर्ग'], subject: 'तुमच्या वेबसाइटचा नमुना', email: 'नमस्कार,\n\nतुमची वेबसाइट कशी दिसू शकते, याचा हा नमुना आहे. दोन चित्रं सोबत आहेत, आणि इंटरनेटवर काहीही टाकलेले नाही.\n\nकाय बदलायला हवं?' });
  const wrong = wrote(62, 'Demo Cake Room', 'Bakery', 'en', 'food', { note: 'They make cakes to order', heading: 'Cakes made for your day', line: 'A bakery in Sadar with a garden', services: ['Cakes to order'], subject: 'A sample page for you', email });
  put('agent_checks', { ...about(wrong), draft: `s${wrong.id}`, print: printOf(wrong.fields), holds: 0, wrong_json: JSON.stringify([{ quote: 'with a garden', why: 'Nobody told us about a garden.' }]), run_id: 2 });
  const again = wrote(63, 'Sample Print Corner', 'Print shop', 'en', 'pro', { note: 'They print cards and posters', heading: 'Cards and posters, done well', line: 'A print shop in Sadar', services: ['Cards', 'Posters'], subject: 'A sample page for you', email }, { touched_at: now }), before = { ...again.fields, heading: 'We print what you need, when you need it, for your shop and for your home' };
  put('agent_comments', { ...about(again), ref: `s${again.id}`, text: 'A shorter heading', user_id: 1, run_id: 3, done_at: now, done_how: 'written', before_json: JSON.stringify(before), after_print: printOf(again.fields) });
  db.prepare(`UPDATE samples SET written_json=json_set(written_json,'$.before',json(?)) WHERE id=?`).run(JSON.stringify({ fields: before, words: { by: 'claude', kept: ['heading', 'line', 'services', 'subject', 'body'], lang: 'en', heading: { text: before.heading, source: 'Claude, from: Print shop' }, line: { text: before.line, source: 'Claude, from: Print shop' }, services: again.fields.services.split('\n').map(text => ({ text, source: 'Claude, from: They print cards and posters' })) }, agent: 'maker', run: 1, original: before }), again.id);
}
