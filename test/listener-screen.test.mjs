import test from 'node:test';
import assert from 'node:assert/strict';
import { writtenByChip } from '../base/ui/ask.mjs';
import * as plainParts from '../base/ui/parts.mjs';
import screen, { askedHtml, draftOf, lookHtml, newHtml, outside, problemHtml, readingBody, readingHtml, readingOf, problemsHtml, questionHtml, resultHtml, S, settingsBody, settingsHtml, todoLine, work } from '../tools/listener/screen.mjs';

const parts = { ...plainParts, writtenByChip }; // as the frame gives them
const BAD = '<img src=x onerror=alert(1)>"', JS = 'javascript:alert(1)';
const now = Date.parse('2026-12-30T11:00:00+05:30');
const env = { now };
const question = (more = {}) => ({ kind: 'question', id: 4, state: 'ready', link: 'https://forum.example/t/1', title: 'Sample title', asked: 'How do I take money?', askedGone: false, at: now, place: { id: 2, name: 'r/SampleTown', may: 'yes' }, brand: { id: 1, name: 'Demo' },
  problem: null, ideaAt: null, text: 'Ask for the money first.', claude: null, linkOk: false, copiedAt: null, postedAt: null, result: null, fromBackup: false, why: null, skipReason: null, closedAt: null, names: [['Demo']], today: 0, perDay: 5, problems: ['Sample problem'], may: { copy: true, place: true }, ...more });
const html = (more, st = {}, extra = {}) => questionHtml(parts, question(more), st, { ...env, ...extra });
const mains = out => out.match(/class="btn go"/g)?.length ?? 0;
const searches = [{ id: 0, name: 'Sample search', link: 'https://forum.example/s?a=1&b="2"', brand: 'Demo', openedAt: null }];

test('everything from the server is escaped, also inside links', () => {
  const link = 'https://forum.example/"><img src=x>';
  const all = [
    html({ title: BAD, asked: BAD, text: BAD, claude: BAD + '2', link, place: { id: 2, name: BAD, may: 'yes' }, brand: { id: 1, name: BAD }, problem: { id: 1, name: BAD, count: 2 } }),
    html({ place: { id: 2, name: BAD, may: null } }),
    html({ problems: [BAD] }, { panel: 'problem' }),
    html({ state: 'copied', text: BAD }),
    html({ state: 'posted', postedAt: now, text: BAD }),
    lookHtml(parts, { owner: true, searches: [{ id: 0, name: BAD, link, brand: BAD, openedAt: now }] }, { error: BAD }, now),
    problemHtml(parts, { id: 1, name: BAD, brand: BAD, count: 5, first: now, places: [{ name: BAD, n: 5 }], links: [{ link, place: BAD, at: now }] }, { manual: true }),
    resultHtml(parts, question({ place: { name: BAD }, postedAt: now, link }), { error: BAD }),
    newHtml(parts, { brands: [{ id: 1, name: BAD, problems: [BAD] }], places: [{ name: BAD }] }, { ...S.new, link, asked: BAD, place: BAD, problem: BAD, count: true }, { bad: { box: 'link', error: BAD } }),
    problemsHtml(parts, { problems: [{ id: 1, name: BAD, brand: BAD, count: 2, last: now }], places: [{ name: BAD, may: null, replies: 0, talks: 0, signups: 0 }], early: true, enough: 50 }, 1, { places: [{ name: BAD, n: 1 }], links: [{ link, place: BAD, at: now }] }),
    askedHtml(parts, [{ id: 1, title: BAD, place: BAD, at: now, state: 'write' }]),
    settingsHtml(parts, { hour: 10, days: 7, result: 3, times: 5, perDay: 5, searches: [{ name: BAD, link, brandId: 1 }], brands: [{ id: 1, name: BAD, names: BAD }] }),
  ].join('');
  assert.doesNotMatch(all, /<img/);
  assert.match(all, /&lt;img/);
});

test('a javascript: link is never drawn', () => {
  const all = [html({ link: JS }), html({ link: JS, state: 'copied' }, { blocked: true }), lookHtml(parts, { owner: true, searches: [{ ...searches[0], link: JS }] }, {}, now),
    problemHtml(parts, { id: 1, name: 'x', brand: 'Demo', count: 5, first: now, places: [], links: [{ link: JS, place: 'x', at: now }] }, {}), resultHtml(parts, question({ link: JS, postedAt: now }), {})].join('');
  assert.doesNotMatch(all, /href="(javascript|#)/);
  assert.match(html(), /href="https:\/\/forum\.example\/t\/1" target="_blank" rel="noopener noreferrer">Open the question/);
});

test('a stopped check turns copying off and says why', () => {
  const stopped = html({ text: 'Try Demo for this.' });
  assert.match(stopped, /data-a="copy"[^>]*disabled/);
  assert.match(stopped, /id="ls-why">It names your business\. Say that you built it/);
  assert.match(html({ place: { id: 2, name: 'x', may: null } }), /data-a="copy"[^>]*disabled/);
  const fine = html();
  assert.doesNotMatch(fine, /data-a="copy"[^>]*disabled/);
  assert.match(fine, /id="ls-linkwrap" hidden/);
  assert.doesNotMatch(html({ text: 'See https://demo.example' }), /id="ls-linkwrap" hidden/);
  assert.equal(mains(fine), 1);
});

test('a team member sees no owner buttons', () => {
  const team = { may: { copy: false, place: false } };
  for (const more of [{}, { state: 'copied' }, { place: { id: 2, name: 'x', may: null } }]) {
    const out = html({ ...team, ...more });
    assert.doesNotMatch(out, /data-a="(copy|yes|no|recopy|may|change-may)"/);
    assert.match(out, /The owner posts the replies\./);
  }
  assert.match(html({ ...team, place: { id: 2, name: 'x', may: null } }), /The owner chooses this after reading the rules there\./);
  assert.match(lookHtml(parts, { owner: false, searches: [] }, {}, now), /Ask the owner to save a search\./);
  assert.match(lookHtml(parts, { owner: true, searches: [] }, {}, now), /Save your first search in Settings[\s\S]*href="\/settings\/listener"/);
});

test('copied, from an old copy, posted and closed', () => {
  const copied = html({ state: 'copied' });
  assert.match(copied, /The reply is copied\. Paste it there and post it yourself\./);
  assert.match(copied, />Yes, I posted it<[\s\S]*>Not yet<[\s\S]*>Copy it again</);
  assert.doesNotMatch(copied, /<textarea/);
  const old = html({ state: 'copied', fromBackup: true });
  assert.match(old, /This came back from an old copy/);
  assert.doesNotMatch(old, /Copy it again/);
  const blocked = html({ state: 'copied' }, { blocked: true });
  assert.match(blocked, /class="btn go" href="https:\/\/forum/);
  assert.equal(mains(blocked), 1);
  const posted = html({ state: 'posted', postedAt: now, result: 'talk' });
  assert.match(posted, /You replied on 30 December[^<]*\. We talked\./);
  assert.doesNotMatch(posted, /data-a="(again-list|copy|skip|problem|idea)"/);
  for (const [more, words] of [[{ why: 'skipped', skipReason: 'rules' }, /doesn&#39;t allow it/], [{ why: 'late' }, /Too late/], [{ why: 'counted' }, />Counted</]]) {
    const out = html({ state: 'closed', ...more });
    assert.match(out, words);
    assert.match(out, /Put it back on the list/);
  }
  assert.match(html({ askedGone: true, asked: '' }), /The words were deleted\./);
});

test('poster needs a named problem', () => {
  assert.match(html(), /data-a="idea"[^>]*disabled[\s\S]*Name the problem first/);
  assert.doesNotMatch(html({ problem: { id: 1, name: 'Late money', count: 3 } }), /data-a="idea"[^>]*disabled/);
  assert.match(html({ ideaAt: now }), /Poster has the idea/);
});

// a page made of one element, enough for what work() and the views do with it
async function open(data, { id = 'q-4', boxes = {}, answers = () => ({ ok: true }), refuse = false, blocked = false } = {}) {
  S.ui = {}; S.typed = {};
  const got = [], sent = [], copies = [], opened = [];
  const el = { isConnected: true, innerHTML: '', dataset: {}, querySelector: s => boxes[s] ?? null };
  Object.assign(outside, { copy: async t => { if (refuse) throw new Error('no'); copies.push(t); }, open: l => { opened.push(l); return !blocked; }, search: () => sent.push(['search']) });
  const toasts = [];
  const ctx = { parts: { ...parts, waiting: () => () => {}, toast: (...a) => toasts.push(a) }, go: a => sent.push(['go', a]), refresh: async () => {},
    api: async (path, body) => { got.push([path, body]); return body ? answers(path, body) : data; },
    act: async (path, body) => { await null; sent.push([path, body]); return { ok: true }; } };
  await work(el, { id }, ctx);
  const click = (a, v) => el.onclick({ target: { closest: () => ({ dataset: { a, v } }) } });
  return { el, got, sent, copies, opened, toasts, click, ctx };
}
const Q = '/api/listener/questions/4';

test('copy sends the words in the box and puts the text of the server on the clipboard', async () => {
  const page = await open(question(), { boxes: { '#ls-reply': { value: 'What is in the box' } }, answers: () => ({ ...question(), ok: true, state: 'copied', text: 'What the server kept' }) });
  await Promise.all([page.click('copy'), page.click('copy')]);
  assert.deepEqual(page.got.filter(g => g[1]), [[`${Q}/copied`, { text: 'What is in the box', linkOk: false }]]);
  assert.deepEqual(page.copies, ['What the server kept']);
  assert.deepEqual(page.opened, ['https://forum.example/t/1']);
  assert.match(page.el.innerHTML, /The reply is copied/);
  await page.click('yes');
  assert.deepEqual(page.sent[0], [`${Q}/posted`, { yes: true }]);
});

test('a refused clipboard shows the words to copy by hand, and a blocked window a button', async () => {
  const answers = () => ({ ...question(), ok: true, state: 'copied' });
  const refused = await open(question(), { refuse: true, answers });
  await refused.click('copy');
  assert.match(refused.el.innerHTML, /<textarea[^>]*readonly[\s\S]*Press Ctrl \+ C to copy/);
  assert.equal(refused.opened.length, 0);
  assert.match(refused.el.innerHTML, /class="btn go" href="https:/);
  const shut = await open(question(), { blocked: true, answers });
  await shut.click('copy');
  assert.match(shut.el.innerHTML, /class="btn go" href="https:/);
});

test('a refused copy says why and keeps the box', async () => {
  const page = await open(question(), { answers: () => ({ error: 'Say first whether you posted the reply.' }) });
  await page.click('copy');
  assert.equal(page.copies.length, 0);
  assert.match(page.el.innerHTML, /role="alert"[^>]*>.*Say first whether[\s\S]*id="ls-reply"/);
});

test('the box saves by itself when it is left, and the checks follow what is typed', async () => {
  const copy = { disabled: false }, why = {};
  const page = await open(question(), { boxes: { '[data-a="copy"]': copy, '#ls-why': why }, answers: (p, body) => ({ ...question(), ok: true, text: body.text }) });
  await page.el.leave({ target: { id: 'ls-reply' } });
  assert.equal(page.got.length, 1, 'nothing typed, nothing sent');
  page.el.oninput({ target: { id: 'ls-reply', value: 'Demo does this.' } });
  assert.equal(copy.disabled, true);
  assert.match(why.textContent, /Say that you built it/);
  await page.el.leave({ target: { id: 'ls-reply' } });
  assert.deepEqual(page.got.at(-1), [`${Q}/reply`, { text: 'Demo does this.', linkOk: false }]);
  assert.deepEqual(S.typed, {});
});

test('use this reply saves Claude\'s words', async () => {
  const page = await open(question({ claude: 'Words of Claude' }), { answers: (p, body) => ({ ...question(), ok: true, text: body.text }) });
  await page.click('use');
  assert.deepEqual(page.got.at(-1), [`${Q}/reply`, { text: 'Words of Claude', linkOk: false }]);
});

test('the other answers of a question are posted', async () => {
  const page = await open(question({ state: 'copied' }));
  await page.click('no');
  await page.click('may', 'ask');
  await page.click('idea');
  await page.click('problem');
  await page.el.onsubmit({ preventDefault() {} });
  assert.deepEqual(page.sent, [[`${Q}/posted`, { yes: false }], ['/api/listener/places/2', { may: 'ask' }], [`${Q}/idea`, {}], [`${Q}/problem`, { name: '' }]]);
  const closed = await open(question({ state: 'closed', why: 'late' }));
  await closed.click('again-list');
  assert.deepEqual(closed.sent[0], [`${Q}/again`, {}]);
});

test('looking: a search that is opened is noted, then finished', async () => {
  const page = await open({ kind: 'look', owner: true, searches: structuredClone(searches) }, { id: 'look' });
  await page.click('opened', '0');
  assert.deepEqual(page.got.at(-1), ['/api/listener/searches/0/opened', { link: searches[0].link }]);
  assert.match(page.el.innerHTML, /Demo\. Opened /);
  await page.click('looked');
  await page.click('add');
  assert.deepEqual(page.sent, [['/api/listener/looked', {}], ['go', 'listener/new']]);
});

test('a problem: the to-do line is copied before it is put aside', async () => {
  const data = { kind: 'problem', id: 3, name: 'Late money', brand: 'Demo', count: 5, first: now, places: [{ name: 'x', n: 1 }], links: [{ link: 'https://a.example/1', place: 'x', at: now }] };
  const page = await open(data, { id: 'problem-3' });
  await page.click('todo');
  assert.deepEqual(page.copies, ['Late money, asked 5 times. https://a.example/1']);
  assert.equal(todoLine(data), page.copies[0]);
  assert.deepEqual(page.sent[0], ['/api/listener/problems/3/done', { how: 'todo' }]);
  assert.match(page.el.innerHTML, /Once in x/);
  const refused = await open(data, { id: 'problem-3', refuse: true });
  await refused.click('todo');
  assert.equal(refused.sent.length, 0);
  assert.match(refused.el.innerHTML, /Press Ctrl \+ C to copy/);
});

test('did they answer: after a talk the page offers to add a customer', async () => {
  const page = await open(question({ kind: 'result', state: 'posted', postedAt: now }), { id: 'result-4', answers: () => ({ ok: true, said: 'Saved: we talked', talked: true, undo: 't' }) });
  await page.click('result', 'talk');
  assert.equal(page.toasts[0][0], 'Saved: we talked'); assert.equal(page.toasts[0][1].openText, 'Add a customer'); assert.ok(page.toasts[0][1].undo);
  page.toasts[0][1].open(); assert.deepEqual(page.sent.at(-1), ['search']);
  const none = await open(question({ kind: 'result', state: 'posted', postedAt: now }), { id: 'result-4' });
  await none.click('result', 'none');
  assert.deepEqual(none.sent[0], [`${Q}/result`, { result: 'none' }]);
});

const form = { brands: [{ id: 1, name: 'Demo', problems: ['Sample problem'] }, { id: 2, name: 'Example', problems: [] }], places: [] };
async function adding(answers) {
  const made = await open(question(), { answers });
  const got = [], toasts = [], went = [], focused = [], el = { isConnected: true, innerHTML: '', dataset: {}, querySelector: () => null };
  outside.focus = s => focused.push(s);
  const ctx = { ...made.ctx, parts: { ...made.ctx.parts, toast: (...a) => toasts.push(a) }, go: a => went.push(a), api: async (path, body) => { got.push([path, body]); return body ? answers(path, body) : form; } };
  await screen.views[0].show(el, ctx);
  const type = (id, value) => el.oninput({ target: { id, value, checked: value } });
  return { el, got, toasts, went, focused, type, submit: () => el.onsubmit({ preventDefault() {} }) };
}

test('adding: the place comes from the link, an error stands at its box, and a repeat can come back', async () => {
  S.new = { ...S.new, link: '' };
  let reply = { error: 'Write what they asked, in your own words.', box: 'asked' };
  const page = await adding(() => reply);
  assert.match(page.el.innerHTML, /<option value="" selected>Choose a brand/);
  page.type('ls-link', 'https://www.reddit.com/r/Sample/comments/abc1/x/');
  assert.equal(S.new.place, 'r/Sample');
  await page.submit();
  assert.match(page.el.innerHTML, /id="ls-asked-e" role="alert">.*Write what they asked/);
  assert.match(page.el.innerHTML, /value="r\/Sample"/);
  reply = { error: 'This was here before, and it was too late.', box: 'link', id: 9, again: true };
  await page.submit();
  assert.match(page.el.innerHTML, /id="ls-link-e" role="alert">.*too late[\s\S]*Open that question[\s\S]*Put it back on the list/);
  await page.el.onclick({ target: { closest: () => ({ dataset: { a: 'had' } }) } });
  assert.deepEqual(page.went, ['listener/asked/9']);
  reply = { ok: true, said: 'On your list again', job: 'q-9' };
  await page.el.onclick({ target: { closest: () => ({ dataset: { a: 'again-add' } }) } });
  assert.equal(page.got.at(-1)[0], '/api/listener/questions/9/again');
});

test('adding: after saving the form is empty, with Open and Undo, and the cursor on Link', async () => {
  S.new = { ...S.new, link: 'https://forum.example/1', asked: 'Sample words', brandId: '1', count: true, problem: 'Sample problem', idea: true, wantsReply: true };
  const page = await adding(() => ({ ok: true, said: 'Added', id: 7, job: 'q-7', undo: 't' }));
  await page.submit();
  assert.deepEqual(page.got.at(-1)[1], { link: 'https://forum.example/1', asked: 'Sample words', place: S.new.place || page.got.at(-1)[1].place, brandId: 1, wantsReply: true, problem: 'Sample problem', idea: true });
  assert.equal(S.new.link, '');
  assert.deepEqual(page.focused, ['#ls-link']);
  const [said, how] = page.toasts[0];
  assert.equal(said, 'Added');
  assert.ok(how.open && how.undo);
  how.open();
  assert.deepEqual(page.went, ['listener/q-7']);
});

test('settings: searches, numbers and names go back as the server takes them', () => {
  const s = { hour: 10, days: 7, result: 3, times: 5, more: 2, perDay: 5, lookedAt: null, searches: [{ name: 'Sample', link: 'https://forum.example/s', brandId: 1, openedAt: now }], brands: [{ id: 1, name: 'Demo', names: 'Demo Co' }] };
  const draft = draftOf(s), out = settingsHtml(parts, draft);
  assert.match(out, /Other names people use for Demo/);
  assert.match(out, /Remove search 1, Sample/);
  assert.deepEqual(settingsBody(draft), { hour: 10, days: 7, result: 3, times: 5, perDay: 5, searches: [{ name: 'Sample', link: 'https://forum.example/s', brandId: 1 }], brands: [{ id: 1, names: 'Demo Co' }] });
  assert.equal(settingsBody({ ...draft, days: '' }).days, null);
  assert.doesNotMatch(settingsHtml(parts, { ...draft, searches: Array(10).fill(draft.searches[0]) }), /Add a search/);
  assert.equal(screen.start.name, 'Add a question');
});

// ---------- posts on X ----------
const onX = (x = {}, more = {}) => question({ link: 'https://x.com/i/status/7000001', place: { id: 9, name: 'X', may: null }, x: { foundIn: 'accounts', at: now - 40 * 60_000, account: '@sample_brand', toolOk: false, mayQuiet: true, rivals: [{ name: 'Sample Tool', account: 'sampletool' }], used: [], pitched: false, ...x }, ...more });
const xHtml = (x, more, st = {}, extra = {}) => questionHtml(parts, onX(x, more), st, { ...env, ...extra });
test('a post from X shows its age, who wrote the suggestion, and three buttons', () => {
  const out = xHtml({}, { by: 'listener' }); assert.match(out, /X, posted 40 min ago\. From an account you chose/); assert.match(out, /Open the post/); assert.match(out, /What they wrote/); assert.match(out, /Written by Listener/); assert.match(out, />Reply on X<[\s\S]*>Skip<[\s\S]*>Never this person again</); assert.match(out, /Check that X shows @sample_brand before you press Reply\./); assert.doesNotMatch(out, /Move to later|May you name|Put it back/); assert.equal(mains(out), 1);
  assert.match(xHtml({}, { by: 'claude' }), /Written by Claude/); assert.doesNotMatch(xHtml({}, { by: 'listener' }, {}, { typed: { text: 'Mine now' } }), /Written by/); assert.doesNotMatch(xHtml({ mayQuiet: false, rivals: undefined, used: undefined }, { may: { copy: false, place: false } }), /data-a="(copy|never)"/);
  assert.doesNotMatch(xHtml({ account: BAD }, { text: BAD, agent: BAD, claude: BAD + '2', asked: BAD }), /<img/);
});
test('the ticks for a link and for a tool are there only when they matter', () => {
  assert.match(xHtml(), /id="ls-toolwrap" hidden/); const pitch = xHtml({ pitched: true }, { text: 'Demo does that.' }); assert.match(pitch, /id="ls-toolwrap"><label/); assert.match(pitch, /data-a="copy"[^>]*disabled/); assert.doesNotMatch(xHtml({ pitched: true, toolOk: true }, { text: 'Demo does that.' }), /data-a="copy"[^>]*disabled/); assert.doesNotMatch(xHtml({}, { text: 'See https://demo.example' }), /id="ls-linkwrap" hidden/); assert.doesNotMatch(html(), /ls-toolwrap/);
});
test('Reply on X opens X with the words of the server, and asks afterwards', async () => {
  const text = 'Line one\nहाँ 😀', page = await open(onX(), { boxes: { '#ls-reply': { value: text } }, answers: () => ({ ...onX(), ok: true, state: 'copied', text }) }); await page.click('copy'); assert.deepEqual(page.got.at(-1), [`${Q}/copied`, { text, linkOk: false, toolOk: false }]); assert.deepEqual(page.copies, [], 'nothing has to be pasted');
  assert.equal(page.opened.length, 1); const u = new URL(page.opened[0]); assert.deepEqual([u.pathname, u.searchParams.get('in_reply_to'), u.searchParams.get('text')], ['/intent/post', '7000001', text]); assert.match(page.el.innerHTML, /X has the reply filled in\. Check that it shows @sample_brand/); assert.match(page.el.innerHTML, /Open X again/);
  const shut = await open(onX(), { blocked: true, answers: () => ({ ...onX(), ok: true, state: 'copied' }) }); await shut.click('copy'); assert.match(shut.el.innerHTML, /class="btn go" href="https:\/\/x\.com\/intent\/post/); const quiet = await open(onX()); await quiet.click('never'); assert.deepEqual(quiet.sent, [[`${Q}/quiet`, {}]]);
});
test('settings: what to read on X, its switch, why it can\'t read, and what it cost', () => {
  const s = { on: true, accounts: ['sample_one'], topics: ['late clients'], rivals: [{ name: 'Sample Tool', account: 'sampletool' }, { name: BAD, account: null }], voice: BAD, morning: 10, evening: 18, now: { on: true, account: '@sample_brand', why: `X answered 400: ${BAD}`, last: { at: now, found: 1, error: null }, rupees: 12.6 } }, d = readingOf(s), out = readingHtml(parts, d, now);
  assert.doesNotMatch(out + readingHtml(parts, { ...d, now: { ...s.now, last: { at: now, found: 0, error: BAD } } }, now), /<img/); assert.match(out, /role="switch"[^>]* checked/); assert.match(out, /read now[\s\S]*X answered 400/); assert.match(out, /1 new post\./); assert.match(out, /₹13 this month/); assert.equal(mains(out), 0, 'the green button is that of the other form'); assert.equal(d.rivals.split('\n')[0], 'Sample Tool @sampletool');
  assert.deepEqual(readingBody({ ...d, morning: '9', evening: '' }), { accounts: '@sample_one', topics: 'late clients', rivals: d.rivals, voice: BAD, morning: 9, evening: null }); assert.match(readingHtml(parts, { ...d, on: false, now: { ...s.now, why: null, last: null, rupees: 0 } }, now), /It has not looked yet/);
});
test('typed words stay in the box when they can\'t be saved, and nothing is drawn over them', async () => {
  const line = {}, boxes = { '#ls-saved': line, '#ls-reply': { value: 'Half a joke' } }; let answer = { error: 'This post is closed: you chose never to answer this person.' }; const page = await open(onX(), { boxes, answers: () => answer }); page.el.oninput({ target: { id: 'ls-reply', value: 'Half a joke' } }); await page.el.onchange({ target: { id: 'ls-linkok', checked: false } });
  assert.match(line.textContent, /Not saved\. This post is closed: you chose never.*still in the box/); assert.equal(S.typed[4].text, 'Half a joke'); assert.equal('kept' in page.el.dataset, false); answer = { ...onX(), ok: true, text: 'Half a joke', back: 'Saved. It is back.' }; await page.el.onchange({ target: { id: 'ls-linkok', checked: false } }); assert.equal(line.textContent, 'Saved. It is back.'); assert.equal(page.el.dataset.kept, '');
});
test('the third reply about a competitor gets a note, and can still be sent', () => { const third = xHtml({ foundIn: 'competitors', rivalsToday: 2 }); assert.match(third, /You replied to 2 posts about a competitor today/); assert.doesNotMatch(third, /data-a="copy"[^>]*disabled/); assert.doesNotMatch(xHtml({ foundIn: 'topics', rivalsToday: 2 }), /about a competitor today/); });
test('a closed post shows what a person wrote, and not what Claude did', () => { const closed = { state: 'closed', why: 'late', askedGone: true, asked: '', text: 'My own careful words' }; assert.match(xHtml({}, closed), /What you wrote[\s\S]*My own careful words/); assert.doesNotMatch(xHtml({}, { ...closed, by: 'listener' }), /careful words/); });
