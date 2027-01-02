// npm run try: Quoter's invented data
import crypto from 'node:crypto';
import { printOf } from '../../base/agents/checks.mjs';
import { dayStart } from '../../tools/listener/rules.mjs';
import { DAY, now } from './shared.mjs';
// Quoter: a price list, and a quote in every state. The numbers and the prices are invented
export function quoterWork(db) {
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
  // What Quoter's agent did: items it chose for two quotes, one of them in Marathi, and emails that ask: checked, found wrong, with a comment that waits, and written again after one
  const filled = (q, items, missing = []) => db.prepare('UPDATE quotes SET chosen_json=?, agent=\'quoter\', agent_run=1, filled_text=? WHERE id=?').run(JSON.stringify({ at: now, ids: [q.customer], items, missing }), items.map(i => prices.find(p => p.id === i.id).name).join('\n'), q.id);
  filled(quote('Example Craft Studio', 'en', 'hello@craft.example', [['site', 1], ['booking', 1]], { note: 'We want a website, and people should book a class on it. A logo too' }, ready), [{ id: 'site', because: 'We want a website', check: true }, { id: 'booking', because: 'people should book a class on it', check: true }], ['A logo']);
  filled(quote('नमुना फुलांचे दुकान', 'mr', 'hello@phule.example', [['listing', 1]], { note: 'गुगलवर दुकान दिसायला हवं' }, ready), [{ id: 'listing', because: 'गुगलवर दुकान दिसायला हवं', check: false }]);
  const words = (body) => ({ subject: 'Your quote', body: `Hello,\n\n${body}` }), asked = (name, language, w, d = {}) => { const q = quote(name, language, `hello@${name.split(' ')[1].toLowerCase()}.example`, [['site', 1]], { state: 'sent', number: `DEMO-${name.split(' ')[1]}`, total_paise: 2_124_000, days: 4, sent_at: now - 3 * DAY }, ready); return { customer: q.customer, words: w, id: put('quote_mails', { quote_id: q.id, ...w, by: 'claude', agent: 'quoter', agent_run: 2, version: 1, written_json: JSON.stringify({ first: { agent: 'quoter', run: 2 }, original: w }), created_at: now, ...d }) }; };
  const checked = (m, wrong = []) => put('agent_checks', { tool: 'quoter', draft: `m${m.id}`, print: printOf(m.words), holds: wrong.length ? 0 : 1, wrong_json: JSON.stringify(wrong), run_id: 2, customer_id: m.customer, at: now }), comment = (m, text, d = {}) => put('agent_comments', { tool: 'quoter', ref: `m${m.id}`, customer_id: m.customer, text, user_id: 1, at: now, ...d });
  checked(asked('Demo Pottery Room', 'en', words('Did you have a moment for the quote for the website with 5 pages? Shall we start with the first page?')));
  checked(asked('Sample Aquarium Shop', 'en', words('The quote for your new website waits for you. Shall we start on Monday?')), [{ quote: 'on Monday', why: 'Nobody agreed on a day.' }]);
  comment(asked('Example Candle Maker', 'en', words('Did you look at the quote for the website with 5 pages? You can ask for fewer pages too. Which ones do you need?')), 'Shorter, and ask only one thing.');
  const before = words('This is the text from before. It was much longer, and it said the same thing twice.'), again = words('Is the quote for the website with 5 pages right for you?');
  comment(asked('Sample Kite Shop', 'en', again, { touched_at: now, version: 2, written_json: JSON.stringify({ first: { agent: 'quoter', run: 2 }, original: again, before: { ...before, by: 'claude', agent: 'quoter', run: 2, original: before } }) }), 'Make it shorter', { run_id: 3, done_at: now, done_how: 'written', before_json: JSON.stringify(before), after_print: printOf(again) });
  quote('Demo Tuition Point', 'en', 'hello@tuition.example', [['listing', 1]], { state: 'sent', number: 'DEMO-094', total_paise: 295_000, days: 9, sent_at: now - 9 * DAY, answer: 'no' }, ready);
}
