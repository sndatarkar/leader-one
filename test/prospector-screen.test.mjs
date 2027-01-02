import test from 'node:test';
import assert from 'node:assert/strict';
import * as parts from '../base/ui/parts.mjs';
import { greenOne, importBody, importLabel, mailLine, readGrid, signsLine, siteJob, stepWords, visibleSheets } from '../tools/prospector/rules.mjs';
import screen, { S, colsHtml, emailsHtml, findQuery, itemsHtml, keep, list, liveHtml, logHtml, openPerson, personHtml, planHtml, rowsHtml, settingsHtml, work } from '../tools/prospector/screen.mjs';

const person = (more = {}) => ({ id: 7, website: 'sample-coach.example', url: 'https://sample-coach.example/', target_url: null, decision: 'new', group: null, city: null, note: null, reviewer: null,
  check: { status: 'done', note: null, at: 0, again: false }, findings: { calendly: [], price: [], india: [], payment: [], people: [] }, suggested: false, suggestedGroup: null, contact: null,
  sequence: { state: 'none', sent: 0, max: 3, number: 1, due_at: null, open_id: null }, pitch: { key: 'ask', found: 'ask', chosen: false, why: 'Not enough shown.', options: [['ask', 'Ask how they work'], ['one', 'More than one appointment']] },
  emails: [], replies: [], answers: [], today: 1, cap: 20, mail: { ready: true, live: false, paused: false, testAddress: 'me@example.com', address: 'sample@example.com' }, ...more });
const contact = { email: 'hello@sample-coach.example', source_url: 'https://sample-coach.example/contact', found_at: 0, confirmed_by: 'Sample Owner', first_name: 'Asha', service: '', price: '', payment_step: '' };
const fits = (email, more = {}) => person({ decision: 'fits', group: 'A', contact, sequence: { state: email?.status ?? 'write', sent: 0, max: 3, number: 1, due_at: null, open_id: email ? email.id : null }, emails: email ? [email] : [], ...more });
const email = (more = {}) => ({ id: 3, number: 1, subject: 'Sample subject', body: 'Hello', status: 'draft', copied_at: null, sent_at: null, claude: null, going: null, ...more });
const reply = (more = {}) => ({ id: 9, from_email: 'hello@sample-coach.example', subject: 'Re', body: 'Tell me more', received_at: 0, label: 'unsure', handled_at: null, test: 0, ...more });
const html = (d, env = {}, st = {}) => personHtml(parts, d, st, { now: 0, name: 'Socket', ...env });
const green = h => h.match(/class="btn go"[^>]*>[^<]*/g) ?? [];

test('words for a website, a step and the sending', () => {
  assert.equal(signsLine({ check_status: 'done', signs: 3 }), 'Looks like a fit');
  assert.equal(signsLine({ check_status: 'done', signs: 1 }), '1 of 3 signs found');
  assert.equal(signsLine({ check_status: 'by_hand', signs: 0 }), 'Check by hand');
  assert.equal(signsLine({ check_status: 'waiting', decision: 'no' }), 'Not checked');
  assert.deepEqual(siteJob({ id: 4, website: 'demo.example', check_status: 'waiting', decision: 'new' }), { id: 'site-4', tool: 'prospector', group: 'new', title: 'demo.example', mark: '', line: 'Waiting to be checked' });
  assert.equal(stepWords({ state: 'halted', why: 'This customer is marked Lost.' }), 'This customer is marked Lost.');
  assert.equal(stepWords({ state: 'wait', due_at: 0 }, () => '2 January'), 'Due 2 January');
  assert.equal(mailLine({ ready: false }), 'No mailbox yet. Copy each email and send it yourself.');
  assert.match(mailLine({ ready: true, live: false, address: 'a@example.com', testAddress: '' }), /^Test mode/);
});

test('the columns of a list are matched by their names, and only matched cells leave the page', () => {
  const made = readGrid([['Source url', 'Target url', 'Anchor', 'Country', 'Last seen date', 'Status', 'Why not', 'Likely group', 'Phone'], ['https://sample.example/a', 't', 'here', 'India', 45000, 'Maybe', 'n', 'B', '90000 10001'], ['', '', '', '', '', '', '', '', '']], 'Sheet1');
  assert.deepEqual(made.col, { site: 0, target: 1, anchor: 2, country: 3, seen: 4, status: 5, note: 6, group: 7 });
  assert.deepEqual(importBody(made.grid, made.col), [{ source_url: 'https://sample.example/a', target_url: 't', anchor: 'here', country: 'India', last_seen: 45000, note: 'n', group: 'B', status: 'Maybe' }]);
  for (const [head, key] of [['Referring page URL', 'site'], ['Referring domain', 'site'], ['Domain', 'site'], ['Website', 'site'], ['Target page', 'target'], ['Anchor text', 'anchor'], ['Decision', 'status'], ['What we found', 'note'], ['Notes', 'note'], ['Group', 'group']]) assert.equal(readGrid([[head]], '').col[key], 0, head);
  const no = readGrid([['Domain'], ['demo.example']], 'Not a fit');
  assert.deepEqual(importBody(no.grid, no.col), [{ domain: 'demo.example', status: 'Not a fit' }]);
  assert.deepEqual(visibleSheets({ SheetNames: ['a', 'b'], Workbook: { Sheets: [{}, { Hidden: 1 }] } }), ['a']);
  assert.equal(importLabel({ added: 1 }), 'Import 1 website');
  assert.equal(importLabel({ added: 0, blocking: 2 }), 'Block 2 websites');
  assert.match(colsHtml(parts, { head: ['Domain'], grid: [['demo.example']], col: { ...no.col } }), /For example: demo\.example/);
});

test('text from outside is escaped, and only web addresses become links', () => {
  const bad = '"><img src=x onerror=alert(1)>', js = 'javascript:alert(1)';
  const f = { value: bad, quote: bad, page_url: js };
  const d = fits(email({ subject: bad, body: bad, claude: { pitch: 'ask', insight: bad, quotes: [bad], why: bad, versions: [{ subject: bad, body: bad }] } }),
    { website: bad, url: js, target_url: js, city: bad, note: bad, reviewer: bad, group: 'A', findings: { calendly: [f], price: [f], india: [f], payment: [f], people: [f] },
      contact: { ...contact, email: bad, source_url: js, confirmed_by: bad, first_name: bad }, replies: [reply({ from_email: bad, body: bad })], answers: [{ id: 1, reply_id: 9, body: bad, state: 'sent', sent_at: 0 }] });
  const all = [html(d, { found: { found: [{ email: bad, where: bad, page_url: js }], note: bad }, templates: [{ id: 1, name: bad }] }),
    rowsHtml(parts, [{ id: 1, website: bad, city: bad, decision: 'new', check_status: 'done', signs: 1 }], 0, false),
    planHtml(parts, { added: 1, skipped: { invalid: 1 }, examples: { added: [bad], invalid: [bad] } }, false), colsHtml(parts, { head: [bad], grid: [[bad]], col: { site: 0, status: -1 } }),
    emailsHtml(parts, { rows: [{ id: 1, website: bad, group: 'A', number: 1, max: 3, state: 'halted', why: bad }], counts: {}, today: 0, cap: 20 }, { ready: true, live: true, address: bad, problem: bad }, 'done', true),
    logHtml(parts, [{ ts: 0, name: bad, action: bad, website: bad }]), itemsHtml(parts, [{ name: bad, ok: false, detail: bad }]),
    settingsHtml(parts, { sender: { senderName: bad, testAddress: bad }, fields: [bad], templates: [{ id: 1, name: bad, number: 1, subject: bad, body: bad }], mail: { ready: true, problem: bad, address: bad } }, { owner: false })];
  for (const h of all) {
    assert.doesNotMatch(h, /<img/);
    assert.doesNotMatch(h, /href="javascript/i);
  }
});

test('what is not found is Unknown, never none', () => {
  const h = html(person());
  assert.equal(h.match(/Unknown/g).length, 5);
  assert.doesNotMatch(h, />\s*None\b/);
});

test('one green button, for the next thing to do', () => {
  assert.deepEqual(green(html(person())).map(x => x.split('>')[1]), ['Fits']);
  assert.equal(greenOne(fits(null, { contact: null })), 'find');
  assert.equal(greenOne(fits(null)), 'draft');
  assert.equal(greenOne(fits(email())), 'approve');
  assert.equal(greenOne(fits(email({ status: 'approved' }))), 'send');
  assert.equal(greenOne(fits(email({ status: 'approved', copied_at: 1 }))), 'sent');
  assert.equal(greenOne(fits(email({ status: 'approved' }), { mail: { ready: false, live: false } })), 'copy');
  assert.equal(greenOne(fits(email({ status: 'approved', going: { id: 1, state: 'unsure' } }))), 'settle');
  assert.equal(greenOne(fits(null, { replies: [reply({ test: 1 })] })), 'answer');
  for (const d of [fits(email()), fits(email({ status: 'approved' })), fits(null), fits(null, { replies: [reply({ test: 1 }), reply({ id: 10, test: 1 })] })]) assert.ok(green(html(d)).length <= 1);
});

test('contact details and emails come only after Fits, with a preview before Approve', () => {
  assert.match(html(person()), /Choose Fits first/);
  assert.doesNotMatch(html(person()), /data-a="find"/);
  const h = html(fits(email()), { templates: [{ id: 1, name: 'Sample template' }] });
  assert.ok(h.indexOf('id="pr-frame"') < h.indexOf('data-a="approve"'));
  assert.match(h, /id="pr-subj"/);
  assert.doesNotMatch(h, /data-a="send"/);
  assert.match(html(fits(email({ status: 'approved' }))), /Send me a test/);
});

test('never contact and a stopped customer leave no way to write', () => {
  const blocked = html(person({ decision: 'blocked', replies: [reply()], check: { status: 'done', at: 0, again: true } }));
  assert.match(blocked, /Do not contact/);
  assert.doesNotMatch(blocked, /data-a="(find|draft|send|copy|answer|label|approve|decide|said|recheck)"/);
  const halted = html(fits(email({ status: 'approved' }), { sequence: { state: 'halted', why: 'This customer is marked Lost.', sent: 0, max: 3, number: 1, due_at: null, open_id: 3 }, replies: [reply({ test: 1 })] }));
  assert.match(halted, /This customer is marked Lost\./);
  assert.doesNotMatch(halted, /data-a="(find|draft|send|copy|sent|answer|approve|said)"/);
});

test('half-written words stay through a redraw', () => {
  const d = fits(email(), { replies: [reply({ test: 1 })] });
  const h = html(d, {}, { mail: { id: 3, subject: 'Sample new subject', body: 'Sample new words' }, ans: { 9: 'Sample answer' }, decide: { note: 'Sample note' }, details: { price: '₹999' } });
  for (const words of ['Sample new subject', 'Sample new words', 'Sample answer', 'Sample note', '₹999']) assert.ok(h.includes(words), words);
});

test('an owner sees real sending and the test address, a team member does not', () => {
  const s = { sender: { senderName: 'Sample', testAddress: 'me@example.com' }, fields: ['city'], templates: [], mail: { ready: true, live: false, paused: true, address: 'sample@example.com' } };
  const owner = settingsHtml(parts, s, { owner: true }), team = settingsHtml(parts, s, { owner: false });
  for (const re of [/data-a="livecheck"/, /data-a="resume"/, /id="pr-set-testAddress"/]) { assert.match(owner, re); assert.doesNotMatch(team, re); }
  assert.match(team, /Only the owner can resume sending/);
  assert.match(team, /Test emails go to me@example\.com/);
  assert.match(settingsHtml(parts, { ...s, mail: { ...s.mail, live: true } }, { owner: true }), /data-a="testmode"/);
  assert.match(liveHtml(parts, [{ name: 'a', ok: true }]), /data-a="live" disabled/);
  assert.doesNotMatch(liveHtml(parts, [{ name: 'a', ok: true }], { understood: true, allowed: true }), /data-a="live" disabled/);
});

test('the pages of the tool, and the board rows', async () => {
  assert.deepEqual(screen.views.map(v => v.id), ['all', 'emails', 'bring', 'settings']);
  assert.ok(screen.views.find(v => v.id === 'settings').hidden);
  assert.equal(findQuery({ q: ' demo ', check: 'done' }, 100), '?q=demo&check=done&offset=100');
  assert.equal(findQuery({}), '');
  let sub = '';
  const ctx = { here: () => ({ page: 'prospector', sub }), api: async () => ({ total: 120, rows: [{ id: 2, website: 'demo.example', check_status: 'done', signs: 3, decision: 'new' }] }) };
  S.stay = { id: 'site-1', tool: 'prospector', group: 'new', title: 'sample.example' };
  const r = await list(ctx);
  assert.equal(r.total, 120);
  assert.deepEqual(r.jobs.map(j => [j.id, j.group]), [['site-2', 'new'], ['site-1', 'folded']]);
  sub = 'site-1'; assert.equal((await list(ctx)).jobs.length, 2, 'the open one stays');
  sub = 'site-2'; assert.equal((await list(ctx)).jobs.length, 1, 'another one was opened'); assert.equal(S.stay, null);
  S.stay = null;
  assert.equal(typeof work, 'function');
});

// a page that is not there: enough of one to draw into and press on
function fakeEl(boxes = {}) {
  return { isConnected: true, innerHTML: '', dataset: {}, querySelector: sel => boxes[sel] ?? null, querySelectorAll: () => [], contains: () => false };
}
const press = (el, a, v) => el.onclick({ target: { closest: () => ({ dataset: { a, v }, disabled: false }) } });
const fakeCtx = (d, sent, asked = []) => ({ name: 'Socket', parts: { ...parts, waiting: () => () => {}, toast: () => {}, ask: o => asked.push(o) },
  api: async (path, body) => (path.endsWith('/people/7') ? structuredClone(d) : (body && sent.push([path, body]), { templates: [] })), act: async (path, body) => (sent.push([path, body]), {}) });

test('what has no Undo asks first', async () => {
  const sent = [], asked = [], el = fakeEl();
  await openPerson(el, 7, fakeCtx(fits(null, { replies: [reply()], mail: { ready: true, live: true } }), sent, asked));
  for (const [a, v] of [['delete'], ['said', 'no'], ['label', '9:no'], ['decide', 'blocked']]) await press(el, a, v);
  assert.equal(asked.length, 4);
  assert.deepEqual(sent, []);
  await asked[0].onYes();
  assert.deepEqual(sent.at(-1), ['/api/prospector/people/7/delete', { sure: true }]);
});

test('a draft being typed is saved before the next thing happens', async () => {
  const sent = [], d = fits(email());
  S.typed[7] = { mail: { id: 3, subject: 'Sample new', body: 'Words' } };
  assert.equal(await keep(d, async (path, body) => (sent.push([path, body]), { ok: true }), parts), true);
  assert.deepEqual(sent, [['/api/prospector/emails/3/save', { subject: 'Sample new', body: 'Words' }]]);
  assert.equal(S.typed[7].mail, undefined);
  assert.equal(d.emails[0].subject, 'Sample new');
});

test('in "Start the day" nothing takes the person away: not an approval, a template, sending or "sent". Elsewhere an approval opens the person, to send it', async () => {
  const open = async (here, d, press1) => {
    const sent = [], gone = [], box = fakeEl({ '#pr-tpl': { value: '1' } }), el = { ...fakeEl(), children: [{}, box] }, ctx = { ...fakeCtx(d, sent), here: () => here, go: at => gone.push(at), instead: at => { gone.push(at); return () => {}; } }, api = ctx.api;
    ctx.api = async (path, body) => (path.endsWith('emails?tab=now') ? { rows: [{ id: 7, state: 'draft' }] } : api(path, body)); S.stay = null; S.step = {}; await work(el, { id: 'drafts', title: '1 email to read' }, ctx); await press(box, press1); box.isConnected = false; return { sent: sent.filter(x => x[0].startsWith('/api/prospector/') && !/preview$/.test(x[0])).map(x => x[0].split('/').pop()), gone };
  };
  const day = { page: 'today', sub: 'start/drafts' }, ready = fits(email({ status: 'approved' })), copied = fits(email({ status: 'approved', copied_at: 1 }));
  for (const here of [day, { page: 'today', sub: 'start' }]) { assert.deepEqual(await open(here, fits(email()), 'approve'), { sent: ['approve'], gone: [] }); assert.equal(S.stay, null); }
  for (const [d, a] of [[fits(email()), 'draft'], [ready, 'send'], [copied, 'sent'], [ready, 'back']]) assert.deepEqual(await open(day, d, a), { sent: [a], gone: [] }, a);
  for (const here of [{ page: 'today', sub: 'drafts' }, { page: 'prospector', sub: 'drafts' }, { page: 'today', sub: 'started' }]) assert.deepEqual((await open(here, fits(email()), 'approve')).gone, ['/prospector/site-7']); S.stay = null;
});
