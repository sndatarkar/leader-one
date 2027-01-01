// npm run try: Maker's invented data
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
}
