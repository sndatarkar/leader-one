// Claude writes prospect emails: a different pitch for each kind of person, resting on their own words.
// Every website and person here is invented, and nothing connects to the internet.
import { test } from 'node:test';
import assert from 'node:assert';
import { makeWorld } from './helpers/outreach.mjs';
import { change } from '../base/prospector-tables.mjs';
import { importRows } from '../tools/prospector/import.mjs';
import { decide, detail } from '../tools/prospector/review.mjs';
import { approveEmail, copyEmail, markSent, saveEmail } from '../tools/prospector/emails.mjs';
import { makeProspectTools } from '../tools/prospector/claude.mjs';
import { pitchOf } from '../tools/prospector/pitch.mjs';
import { Stop } from '../base/reader.mjs';
import { addDnc } from '../base/dnc.mjs';

const U = { id: 1, role: 'owner' }, DAY = 86400_000;
const SITE = '<title>Asha Coaching</title><p>The first session is only for listening. I do not give advice until we have met twice.</p><p>Mail hidden@asha.example or call +91 98765 43210</p><a href="/services">Services</a><a href="/blog">Blog</a>';
const SERVICES = '<p>Career coaching for people between jobs. A session costs ₹2,500 and takes 50 minutes.</p>';
const Q = 'The first session is only for listening';
const FIRST = { subject: 'Only for listening', body: `Hello {{first_name}},\n\nYour website says the first session is only for listening. I liked that you don't give advice until you have met someone twice.\n\nDo people choose between those two meetings when they book?\n\nI built Meeticulous so you can offer each of them separately. If you charge for one, they pay when they book. I can show you how yours could look.` };
const OTHERS = [
  { subject: 'Before the advice', body: `Hello {{first_name}},\n\nSomeone between jobs reads that you listen first and advise later. Would you like them to pick that first meeting by itself?\n\nThat is what Meeticulous does, with UPI payment at booking only where you want it. The longer sessions stay apart, and I can show you how both would look on one page.` },
  { subject: 'Two kinds of meeting', body: `Hello {{first_name}},\n\nYou don't give advice until you have met twice. So are there really two kinds of meeting, and can people pick the right one?\n\nI made Meeticulous for that. Each kind can be paid by UPI at booking or not, as you prefer. I can show you how yours could look.` }];
const GOOD = { ...FIRST, email_number: 1, insight: 'The first session is only for listening', quotes: [Q], why: 'They offer two different meetings', critique: 'It starts with their own rule.', other_versions: OTHERS };

function world({ web = { 'https://asha.example/': SITE, 'https://asha.example/services': SERVICES }, links = ['https://calendly.com/asha/first-call'], name = 'Asha' } = {}) {
  const w = makeWorld(); change(w.O, { senderName: 'Olive' }); w.O.setSetting('voice', 'Short lines. Calm.'); const opened = [];
  const reader = { async open(url) { opened.push(url); const r = web[url]; if (r instanceof Error) throw r; if (!r) throw new Stop('down', 'The page did not open (404).'); return { url, html: r }; } };
  const add = (site, first = name, calendly = links) => { importRows(w.O, [{ domain: site }], U, { now: w.clock.t }); const { id } = w.db.prepare('SELECT id FROM prospects WHERE website=?').get(site); decide(w.O, id, { decision: 'fits', group: 'A' }, U, w.clock.t);
    for (const l of calendly) w.db.prepare(`INSERT INTO prospect_findings (prospect_id,kind,value,page_url,quote) VALUES (?,'calendly','Link',?,?)`).run(id, `https://${site}/`, `Book: ${l}`);
    w.db.prepare(`INSERT INTO prospect_contacts (prospect_id,email,source_url,found_at,confirmed_by,first_name) VALUES (?,?,?,?,1,?)`).run(id, `me@${site}`, `https://${site}/contact`, w.clock.t, first); return id; };
  const id = add('asha.example'), tools = makeProspectTools({ O: w.O, reader, now: w.clock.now });
  return { ...w, id, add, opened, web, call: (n, a) => tools.call(n, a), async save(o = {}) { await tools.call('read_prospect', { id }); return tools.call('save_prospect_email', { id, ...GOOD, ...o }); }, mail: (i = id) => w.db.prepare('SELECT * FROM prospect_emails WHERE prospect_id=? ORDER BY number DESC').get(i), see: (i = id) => detail(w.O, i, U, w.clock.t) };
}

// ---------- which pitch ----------
const cal = (...l) => l.map(x => ({ kind: 'calendly', value: 'Link', quote: 'Book: ' + x })), byHand = { kind: 'payment', value: 'Screenshot', quote: 'x' };
test('the pitch follows what the website shows', () => {
  for (const [name, list, key] of [
    ['one appointment', cal('https://calendly.com/asha/30min'), 'one'], ['several appointments', cal('https://calendly.com/asha/30min', 'https://calendly.com/asha/60min'), 'many'], ['the same one twice', cal('https://calendly.com/asha/30min', 'https://calendly.com/Asha/30min/'), 'one'],
    ['only their profile', cal('https://calendly.com/asha'), 'ask'], ['a profile and one appointment', cal('https://calendly.com/asha', 'https://calendly.com/asha/30min'), 'one'], ['no link', [], 'ask'],
    ['one, paid by hand', [...cal('https://calendly.com/asha/30min'), byHand], 'hand'], ['several, paid by hand', [...cal('https://calendly.com/asha/a', 'https://calendly.com/asha/b'), byHand], 'many']]) assert.equal(pitchOf({}, list).key, key, name);
  assert.equal(pitchOf({ target_url: 'https://calendly.com/asha/b' }, cal('https://calendly.com/asha/a')).key, 'many', 'the link Semrush saw counts too'); assert.equal(pitchOf({ pitch: 'hand' }, cal('https://calendly.com/asha/a', 'https://calendly.com/asha/b')).key, 'hand', 'a person can choose another');
});
test('a reviewer sees the pitch with its reason, and can change it', () => {
  const w = world(); assert.equal(w.see().pitch.key, 'one'); assert.match(w.see().pitch.why, /probably/); assert.equal(decide(w.O, w.id, { decision: 'fits', group: 'A', pitch: 'many' }, U).ok, true); assert.equal(w.see().pitch.key, 'many'); assert.equal(decide(w.O, w.id, { decision: 'fits', pitch: 'x' }, U).error !== undefined, true); decide(w.O, w.id, { decision: 'fits', pitch: '' }, U); assert.equal(w.see().pitch.key, 'one');
});

// ---------- what Claude gets ----------
test('Claude gets the pitch, the facts, the rules and the website, but never the name, email or phone', async () => {
  const w = world(), list = await w.call('prospects_to_write', {}), one = await w.call('read_prospect', { id: w.id }), all = JSON.stringify([list, one]);
  assert.deepEqual([list.prospects.length, list.prospects[0].email_number, list.prospects[0].pitch], [1, 1, 'one']); assert.ok(list.pitches.one && list.pitches.many && list.facts && list.rules); assert.match(list.writing_samples, /Calm/); assert.match(one.website_text, /only for listening[\s\S]*Career coaching/);
  assert.doesNotMatch(all, /me@asha|hidden@|98765|"Asha"/); assert.deepEqual(w.opened, ['https://asha.example/', 'https://asha.example/services'], 'the blog is not opened'); assert.equal(w.mail(), undefined, 'reading writes nothing');
});
test('only people a reviewer made ready are offered', async () => {
  const w = world(), ids = async () => (await w.call('prospects_to_write', {})).prospects.map(p => p.id); w.add('ravi.example', null); const l = await w.call('prospects_to_write', {}); assert.equal(l.prospects.length, 1); assert.match(l.note, /1 .*first name/);
  addDnc(w.O, { domain: 'asha.example' }); assert.deepEqual(await ids(), []); const v = world(); v.db.prepare('DELETE FROM prospect_contacts').run(); assert.deepEqual((await v.call('prospects_to_write', {})).prospects, []);
});
test('a website that cannot be read is skipped, not guessed', async () => { const w = world({ web: { 'https://asha.example/': new Stop('forbidden', 'The website refused us (403).') } }), r = await w.call('read_prospect', { id: w.id }); assert.match(r.error, /403/); assert.match((await w.call('save_prospect_email', { id: w.id, ...GOOD })).error, /read_prospect/); });

// ---------- saving ----------
test('a good email becomes a draft with the name filled in, and shows what it rests on', async () => {
  const w = world(), r = await w.save(); assert.equal(r.error, undefined); assert.doesNotMatch(JSON.stringify(r), /Asha|me@/); const m = w.mail(); assert.deepEqual([m.status, m.number, m.subject], ['draft', 1, 'Only for listening']); assert.match(m.body, /^Hello Asha,\n/); assert.doesNotMatch(m.claude_json, /Hello Asha/);
  const c = w.see().emails[0].claude; assert.deepEqual([c.insight, c.quotes, c.pitch, c.versions.length], [GOOD.insight, [Q], 'one', 2]); assert.match(c.versions[0].body, /^Hello Asha,/); assert.equal((await w.call('prospects_to_write', {})).prospects.length, 1, 'its own draft may be written again'); assert.equal((await w.save({ subject: 'Another try' })).error, undefined); assert.equal(w.mail().subject, 'Another try');
});
test('a draft a person worked on, or approved, is left alone', async () => {
  const w = world(); await w.save(); saveEmail(w.O, w.mail().id, { subject: 'Mine', body: 'Hello Asha, my own words' }, U); assert.match((await w.save()).error, /person/); assert.deepEqual((await w.call('prospects_to_write', {})).prospects, []); approveEmail(w.O, w.mail().id, U, w.clock.t); assert.ok((await w.save()).error); assert.equal(w.mail().subject, 'Mine');
});
test('what could hurt us is refused, with the reason', async () => {
  const w = world(), b = (s) => ({ body: FIRST.body.replace("I liked that you don't give advice until you have met someone twice.", s) });
  for (const [o, why] of [[{ quotes: ['I have helped 500 people'] }, /word for word/], [{ quotes: [] }, /quote/], [{ body: FIRST.body.replace('Hello {{first_name}},', 'Hello Asha,') }, /first_name/], [b('It costs {{price}}.'), /first_name/], [b('[Add something]'), /\[Add/], [b('Mail me at a@b.in for more.'), /email address/], [b('See https://meeticulous.com today.'), /link/i],
    [b('You are on the free plan of Calendly.'), /plan/], [b('It is free to start with.'), /free/i], [b('We take 0% commission.'), /commission/], [b('It is ₹1,199 a year.'), /price/i], [b('You have helped 500 people already.'), /500/], [b('This will unlock your potential.'), /unlock/], [b('Your website is outdated.'), /outdated/], [b('Do you agree? Is that fair?'), /question/], [{ body: 'Hello {{first_name}},\n\nMeeticulous. Shall I?' }, /words/],
    [{ body: FIRST.body.replace('I built Meeticulous so you', 'It lets you') }, /Meeticulous/], [{ body: FIRST.body + '\n\nBest,\nOlive' }, /sign-off/], [{ subject: 'Re: our chat' }, /reply/], [{ other_versions: OTHERS.slice(1) }, /two other/], [{ email_number: 2 }, /email 1/], [{ insight: '' }, /insight/]]) { const r = await w.save(o); assert.match(r.error || 'nothing', why, JSON.stringify(o).slice(0, 160)); }
  assert.equal(w.mail(), undefined); assert.ok((await w.call('save_prospect_email', { id: 999, ...GOOD })).error);
});
test('prices are for people who already pay Calendly, and only the approved ones', async () => {
  const body = FIRST.body.replace('If you charge for one, they pay when they book.', 'It is ₹1,199 a year, and people can pay you by UPI when they book.'), many = ['https://calendly.com/asha/a', 'https://calendly.com/asha/b'];
  assert.match((await world().save({ body })).error, /price/i); assert.equal((await world({ links: many }).save({ body })).error, undefined); assert.match((await world({ links: many }).save({ body: body.replace('₹1,199', '₹999') })).error, /999/); assert.match((await world({ links: many }).save({ body: body.replace('It is ₹1,199 a year', 'You are paying for Calendly Standard') })).error, /plan/);
});
test('emails are short, and ask about the person before they mention Meeticulous', async () => {
  const w = world(), ask = 'Do people choose between those two meetings when they book?', body = FIRST.body;
  assert.match((await w.save({ body: body + ' ' + 'We could talk about it some time.'.repeat(1) + ' It would take only a few minutes of your day.' })).error || 'nothing', /40 to 75/);
  assert.match((await w.save({ body: body.replace(ask + '\n\n', '') + '\n\n' + ask })).error || 'nothing', /before you name Meeticulous/); assert.match((await w.save({ body: body.replace(ask, 'People choose between those two meetings when they book.') })).error || 'nothing', /question/);
  for (const x of ['I made you a page.', "I've set up a sample page for you.", 'I already built your page.']) assert.match((await w.save({ body: body.replace('I can show you how yours could look.', x) })).error || 'nothing', /made up/, x);
  const { rules } = await w.call('prospects_to_write', {}); assert.match(rules, /40 to 75/); assert.match(rules, /only question/);
});
test('the closing offer may be the same for two people', async () => {
  const w = world(); await w.save(); const other = w.add('ravi.example', 'Ravi'); w.web['https://ravi.example/'] = SITE; w.web['https://ravi.example/services'] = SERVICES; await w.call('read_prospect', { id: other });
  assert.equal((await w.call('save_prospect_email', { id: other, ...GOOD, ...OTHERS[1], other_versions: [FIRST, OTHERS[0]] })).error, undefined);
});
test('nothing is made up about what the sender did', async () => {
  const w = world(), liked = "I liked that you don't give advice until you have met someone twice.", b = (x) => w.save({ body: FIRST.body.replace(liked, x) });
  for (const x of ['I read that line twice.', 'I’ve been following your work for years.', 'I tried to book a session with you.', 'The first call was the only thing I could book.', 'A friend of mine is between jobs too.', 'I showed it to my wife.', 'I even bookmarked your page.']) assert.match((await b(x)).error || 'nothing', /made up/, x);
  for (const x of [liked, 'I noticed that you listen before you advise.', 'I wondered how people choose between the two.', 'You write "I tried everything before coaching" and that stayed with me.']) assert.equal((await b(x)).error, undefined, x);
});
test('payment is not sold as something Calendly lacks', async () => {
  const many = ['https://calendly.com/asha/a', 'https://calendly.com/asha/b'], last = 'If you charge for one, they pay when they book.', b = (links, x) => world({ links }).save({ body: FIRST.body.replace(last, x) });
  for (const x of [last, 'It adds one thing, the payment comes with the booking.', 'It adds payment to each booking. People can use UPI.']) assert.match((await b(many, x)).error || 'nothing', /UPI/, x);
  for (const x of ['People can pay you by UPI when they book, for ₹1,199 a year.', 'It adds UPI payment to each booking.']) assert.equal((await b(many, x)).error, undefined, x);
  assert.match((await b(undefined, "Calendly can't take payments.")).error || 'nothing', /Calendly/); assert.equal((await b(undefined, last)).error, undefined, 'for one appointment, payment is news');
  const l = await world().call('prospects_to_write', {}); assert.match(l.rules, /Never make up/); assert.match(l.pitches.many, /Stripe or PayPal/);
});
test('no two people get the same sentence', async () => {
  const w = world(); await w.save(); const other = w.add('ravi.example', 'Ravi'); w.web['https://ravi.example/'] = SITE; w.web['https://ravi.example/services'] = SERVICES; await w.call('read_prospect', { id: other }); assert.match((await w.call('save_prospect_email', { id: other, ...GOOD })).error, /same sentence/);
});
test('Claude learns from what a person changed, without the name', async () => {
  const w = world(); await w.save(); saveEmail(w.O, w.mail().id, { subject: 'Changed', body: 'Hello Asha,\n\nShorter.' }, U); approveEmail(w.O, w.mail().id, U, w.clock.t); w.add('ravi.example', 'Ravi'); const { learn_from_edits: [e] } = await w.call('prospects_to_write', {}); assert.match(e.person_changed_it_to, /Shorter/); assert.match(e.you_wrote, /only for listening/); assert.doesNotMatch(JSON.stringify(e), /Asha/);
});
test('follow-ups are offered on their day, with what the person already got', async () => {
  const w = world(); await w.save(); const m = w.mail().id; approveEmail(w.O, m, U, w.clock.t); copyEmail(w.O, m, U, w.clock.t); markSent(w.O, m, U, w.clock.t); assert.deepEqual((await w.call('prospects_to_write', {})).prospects, []); w.clock.add(5 * DAY); const { prospects: [p] } = await w.call('prospects_to_write', {}); assert.equal(p.email_number, 2); assert.match(p.previous_emails[0], /Hello \{\{first_name\}\}/); assert.doesNotMatch(JSON.stringify(p), /Asha|me@/);
  assert.match((await w.save({ email_number: 2 })).error, /already/); assert.match((await w.save({ email_number: 2, ...OTHERS[0], body: OTHERS[0].body.replace('Would you like', "You haven't replied. Would you like"), other_versions: [] })).error, /replied/); assert.equal((await w.save({ email_number: 2, ...OTHERS[0], other_versions: [] })).error, undefined); assert.equal(w.mail().number, 2);
});
test('deleting the details also deletes what Claude wrote', async () => { const w = world(); await w.save(); const m = w.mail().id; approveEmail(w.O, m, U, w.clock.t); copyEmail(w.O, m, U, w.clock.t); decide(w.O, w.id, { decision: 'maybe', removeDetails: true }, U); assert.deepEqual([w.mail().body, w.mail().claude_json], [null, null]); });
