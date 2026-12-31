# Caller's call screen: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Call a customer through Phone Link with everything about them on one screen, at a pace that keeps the phone number safe.

**Architecture:** The server decides whether a call may be made: a new route writes down each press of Call and gives back the link, or the reason why not. The screen stays one file that keeps everything typed in `S`. The order of the list needs one small addition to the base. The message for a promised call is a second pull request, in the frame.

**Tech Stack:** Node 22, `node:sqlite`, plain JavaScript and CSS, `node --test`. No new package.

**Spec:** [the call screen](../specs/2026-12-31-caller-call-screen-design.md), approved on 31 December 2026.

## Global Constraints

- **Before Task 1:** the owner has called their own second number through Phone Link and said whether it rings at once, and whether the sound is good enough.
- Work in `.worktrees/caller-screen`, on a branch `feat/caller-call-screen`. Never in the live folder. Commit, push and open a pull request only once the owner has said so. Never merge.
- Opus builds this: it changes the database.
- 30 ordinary calls a day, 40 in all, for each person who calls. Settings can lower both, never raise them. A written question counts for 7 days. Two "Never contact" results in 10 days hold back ordinary calls. The unanswered warning looks at the last 20 calls.
- Every press on Call is made by a person. Nothing dials by itself, also not when the next call opens. No key dials.
- Socket never says a call was answered or how long the talk was. The timer is called "Since you pressed Call".
- `screen.mjs` imports only `./rules.mjs`. Text from outside goes through `parts.esc`.
- Claude's actions don't change, and never get a number.
- The database only gets additions. Change 1 of Caller is never edited.
- Invented customers only: "Sample ...", phones `90000 xxxxx`, emails `@example.com`. No test uses the internet or the real database.

## Decisions made while planning (my call)

| | Decision |
|---|---|
| "On this PC" | The choices "Open Phone Link" and "Also show it in Windows" stand at the bottom of the call screen, not in Settings. A team member can't open Settings, Caller, but calls from their own PC |
| What counts as a call | Each press, and a result saved without a press, because that call was dialled by hand |
| Ordinary | A call without a promised time. It is refused from the 30th call of any kind, so 10 always stay for promises |
| Written question | A line `reply` in the history that is not a test, to any brand: the sender is the same owner. A question on WhatsApp or by phone isn't known to Socket, so it isn't counted |
| Unsaved details | They are saved the moment a result is pressed, before it asks what is next. So "Send details" knows the new email address |
| Quick times | A press saves Call back at that time at once, with Undo |

## Review Focus

1. **Two tabs, or an old page, at the 40th call.** The server refuses the 41st, whatever the page shows. (Task 2)
2. **Details that the server refuses while a result is pressed.** The result isn't saved, the reason stands beside the box, and every box keeps its words. (Task 5)
3. **The page is drawn again each minute during a call.** The timer goes on, and the open answer, the note and the boxes stay. (Tasks 4 and 5)
4. **A number that can't become a link,** such as "call reception" or an extension. The number is shown to dial by hand, and no wrong number is dialled. (Task 1)
5. **500 calls on the list.** Finding who wrote lately is one question to the database, not one for each customer. (Task 3)

## Files

| File | What changes |
|---|---|
| `tools/caller/rules.mjs` | The link, limits, quick times, quick notes, standard answers. Pure |
| `tools/caller/db.mjs` | Change 2, and the new settings |
| `tools/caller/pace.mjs` (new) | How many calls today, whether one more is allowed, and writing down a press |
| `tools/caller/calls.mjs` | What the screen gets, the order, the seconds |
| `tools/caller/tool.mjs` | Two new routes |
| `tools/caller/screen.mjs`, `base/ui/style.css` | The screen |
| `base/today.mjs`, `base/history.mjs`, `base/base.mjs` | `rank`, and who replied lately |
| `base/ui/frame.mjs`, `base/ui/today.mjs` | Second pull request: the due message |

---

# Pull request 1: the call screen

### Task 1: The rules

**Files:** Modify `tools/caller/rules.mjs`. Test `test/caller-rules.test.mjs`.

**Produces:**
- `telOf(value: string) → string | null`: `'tel:+919000010005'`
- `LIMITS = { target: 30, most: 40, window: 7 * DAY, noDays: 10, nos: 2, last: 20 }`
- `daysLeft(wroteAt: number, now: number) → number`: 7 to 1, or 0 when over
- `quickTimes(now, hours) → [{ label, dueAt }]`
- `NOTES: string[]`, `addNote(note, words) → string`
- `ANSWERS: [{ they, say }]`, the four of the spec, word for word
- `clockOf(seconds) → '2:14'`

- [ ] **Step 1: Write the failing tests**

```js
test('a number becomes a link only when it is surely a phone number', () => {
  for (const v of ['90000 10005', '090000 10005', '+91 90000-10005', '919000010005', '९०००० १०००५', '0091 90000 10005']) assert.equal(telOf(v), 'tel:+919000010005', v);
  assert.equal(telOf('0712 2900000'), 'tel:+917122900000');
  assert.equal(telOf('+971 50 000 0000'), 'tel:+971500000000');
  for (const v of ['', null, 'call reception', '12345', '0712 2900000 ext 12', '90000 10005 / 90000 10006', '+', 'tel:1;x=2']) assert.equal(telOf(v), null, String(v));
});
test('a written question counts for 7 days', () => {
  const t = at('2026-12-29T10:00');
  assert.equal(daysLeft(t, at('2026-12-31T12:00')), 5);
  assert.equal(daysLeft(t, t), 7);
  assert.equal(daysLeft(t, t + 7 * DAY - 1), 1);
  assert.equal(daysLeft(t, t + 7 * DAY), 0);
});
test('quick times are inside the calling hours, still to come, and each once', () => {
  const show = (s) => quickTimes(at(s), HOURS).map(x => x.label);
  assert.deepEqual(show('2026-12-30T11:00'), ['In 1 hour', 'Today 5 pm', 'Tomorrow 11 am', 'Monday 11 am']); // Wednesday
  assert.deepEqual(show('2027-01-02T18:30'), ['Monday 11 am']); // Saturday evening
  assert.deepEqual(show('2027-01-03T12:00'), ['Tomorrow 11 am']); // Sunday: tomorrow is Monday
  assert.equal(quickTimes(at('2026-12-30T11:00'), HOURS)[1].dueAt, at('2026-12-30T17:00'));
});
test('a quick note is added behind what stands there', () => {
  assert.equal(addNote('', 'Asked the price'), 'Asked the price');
  assert.equal(addNote('Busy. ', 'Asked the price'), 'Busy. Asked the price');
  assert.equal(clockOf(134), '2:14'); assert.equal(clockOf(3700), '61:40');
});
```

- [ ] **Step 2:** `node --test test/caller-rules.test.mjs`. Expected: FAIL, `telOf` is not exported.
- [ ] **Step 3: Write them in `rules.mjs`.** `telOf` turns Devanagari digits into 0 to 9, then takes away only spaces, dots, dashes and brackets. If anything but digits and one leading `+` is left, it is `null`. `00` at the start is `+`. After `+` stand 8 to 15 digits. Without it: 10 digits, 11 with a leading 0, or 12 that begin with 91. `NOTES` are the six of the spec.
- [ ] **Step 4:** Run again. Expected: PASS.

### Task 2: The database, the settings and the stop

**Files:** Modify `tools/caller/db.mjs`, `tools/caller/calls.mjs`, `tools/caller/tool.mjs`. Create `tools/caller/pace.mjs`. Test: create `test/caller-pace.test.mjs`, change `test/caller-tool.test.mjs`.

**Consumes:** `telOf`, `LIMITS`, `ANSWERS` from Task 1.

**Produces:**
- Table `dials (id, action_id, customer_id → customers ON DELETE CASCADE, user_id, at)`, with an index on `(user_id, at)` and `refuseBlocked`. Column `calls.seconds INTEGER`.
- `used(b, user) → number`: presses today plus today's results of this person whose step has no press today. "Today" is the India day.
- `held(b) → boolean`: at least 2 results `never` that stand, in the last 10 days and after `carriedOnAt`
- `stopFor(b, user, promised: boolean) → string`: `''`, or the words why not
- `quiet(b, user) → string`: `''`, or the words of the unanswered warning
- `POST /jobs/:id/dial { contactId } → { ok, link, number }` or `{ error }`, `team`
- `POST /carry-on → { ok, said: 'Ordinary calls go on' }`, `owner`
- `settings(b)` also has `most` and `answers(brandId) → [{ they, say }]`. `showSettings` and `saveSettings` carry `most`, and `answers` for each brand.
- `POST /jobs/:id/result` also takes `seconds`

**The words, exactly:**

| When | Words |
|---|---|
| Ordinary, target reached | `Today's 30 ordinary calls are done. The rest is kept for promised calls.` |
| 40 reached | `Today's 40 calls are done. This keeps your number safe. Calls start again tomorrow at 10:00 am` (the end comes from `startsAgain`, from the next day on) |
| Held back | `2 people said never contact in 10 days. Look at what went wrong, then carry on.` |
| Warning | `10 of your last 20 calls weren't answered. Try another time of day.` with the real number |
| Settings, target | `The number of ordinary calls a day is from 1 to 30.` |
| Settings, all | `The number of calls in all is from the ordinary ones up to 40.` |
| Settings, answers | `Write both what they say and your answer.` |
| Seconds | `The time of this call isn't right. Load this page again.` |

- [ ] **Step 1: Write the failing tests** in `test/caller-pace.test.mjs`. Move `office()` from `caller-tool.test.mjs` to `test/helpers/caller.mjs` so both use it, and add `press(step, contactId, as)`.

```js
test('30 ordinary calls, 40 in all, counted for each person, and zero again the next day', async () => {
  const w = office(), press = async (d) => w.press(w.call(w.person(), d)), promised = { dueAt: w.clock.t, when: 'at' };
  for (let i = 0; i < 30; i++) { w.clock.t += 3000; assert.equal((await press())[0], 200, `call ${i + 1}`); }
  assert.match((await press())[1].error, /30 ordinary calls are done/);
  for (let i = 0; i < 10; i++) { w.clock.t += 3000; assert.equal((await press(promised))[0], 200, `promise ${i + 1}`); }
  const step = w.call(w.person(), promised), [a, b] = await Promise.all([w.press(step), w.press(step)]);
  for (const [code, r] of [a, b]) { assert.equal(code, 400); assert.match(r.error, /40 calls are done/); assert.equal(r.link, undefined); }
  assert.equal(w.count('dials'), 40);
  assert.equal((await w.press(step, undefined, w.owner))[0], 200, 'the owner has their own phone');
  w.clock.t = at('2026-12-24T00:01'); assert.equal((await press())[0], 200);
});
test('a second press counts, but not within two seconds, and a result without a press counts too', async () => {
  const w = office(), step = w.call(w.person()); await w.press(step); w.clock.t += 1000;
  assert.equal((await w.press(step))[1].link, undefined); assert.equal(w.count('dials'), 1);
  w.clock.t += 1500; assert.equal((await w.press(step))[1].link, 'tel:+919000020001'); assert.equal(w.count('dials'), 2);
  await w.save(step, { result: 'later' }); assert.equal(used(w.b, w.gita), 2, 'its result is not one more');
  await w.save(w.call(w.person()), { result: 'later' }); assert.equal(used(w.b, w.gita), 3);
});
test('nobody blocked, done or changed is dialled, tried through the route and in SQL', async () => {
  const w = office(), id = w.person(), step = w.call(id); w.b.dnc.block(id, 'Said so', w.owner);
  assert.equal((await w.press(step))[0], 400); assert.equal(w.count('dials'), 0);
  assert.throws(() => w.db.prepare('INSERT INTO dials (action_id,customer_id,user_id,at) VALUES (1,?,1,1)').run(id), /never contact/);
  const done = w.call(w.person()); await w.save(done, { result: 'later' }); assert.match((await w.press(done))[1].error, /saved for this call already/);
  assert.match((await w.press(w.call(w.person()), 9999))[1].error, /number was changed/);
  assert.equal((await w.press(w.call(w.person()), undefined, { ...w.gita, active: 0 }))[0], 403);
});
test('two people who said never hold back ordinary calls until the owner carries on', async () => {
  const w = office(), never = async () => (await w.save(w.call(w.person()), { result: 'never' }))[1]; await never(); const r = await never(), step = w.call(w.person());
  assert.match((await w.press(step))[1].error, /said never contact/); assert.equal((await w.press(w.call(w.person(), { dueAt: w.clock.t, when: 'at' })))[0], 200);
  assert.equal((await w.ask(w.gita, 'POST', '/carry-on'))[0], 403); w.b.undo.back(r.undo, w.gita); assert.equal((await w.press(step))[0], 200, 'after Undo');
  await never(); assert.equal(held(w.b), true); assert.equal((await w.ask(w.owner, 'POST', '/carry-on'))[0], 200); assert.equal(held(w.b), false);
  w.clock.t += 1000; await never(); assert.equal(held(w.b), false, 'one more is one'); await never(); assert.equal(held(w.b), true);
});
test('the seconds are saved, or refused', async () => {
  const w = office(), one = async (seconds) => { const step = w.call(w.person()), r = await w.save(step, { result: 'later', seconds }); return [r[0], w.db.prepare('SELECT seconds FROM calls WHERE action_id=?').get(step)?.seconds]; };
  assert.deepEqual(await one(134), [200, 134]); assert.deepEqual(await one(0), [200, 0]); assert.deepEqual(await one(undefined), [200, null]);
  for (const x of [-1, 14_401, 1.5, '60', {}]) assert.equal((await one(x))[0], 400, String(x));
});
test('an old database keeps every call and gets the new column', () => {
  const db = openDb(':memory:'); runChanges(db, TOOLS.map(t => (t.id === 'caller' ? { ...t, changes: t.changes.slice(0, 1) } : t)));
  db.prepare(`INSERT INTO customers (name,tool,added_at) VALUES ('Sample Shop','base',1)`).run(); db.prepare(`INSERT INTO calls (action_id,customer_id,brand_id,result,at) VALUES (1,1,1,'later',5)`).run();
  runChanges(db, TOOLS); assert.deepEqual({ ...db.prepare('SELECT result, at, seconds FROM calls').get() }, { result: 'later', at: 5, seconds: null });
  db.prepare(`INSERT INTO calls (action_id,customer_id,brand_id,result,at) VALUES (2,1,1,'no',6)`).run(); // what an older version writes
});
```

- [ ] **Step 2: Add the settings tests** to `caller-tool.test.mjs`: 31 ordinary calls, 41 in all, and `most` below `target` are refused; a saved target of 200 from before reads as 30; a brand without saved answers gives the four of the spec; a pair with one side empty is refused; an empty pair is dropped; an empty list is kept; 9 pairs, a `they` over 120 letters and a `say` over 600 are refused. Two old tests change with the words: `/1 to 200/` becomes `/1 to 30/`, and `/Today's 1 are done/` becomes `/Today's 1 ordinary calls are done/`.
- [ ] **Step 3:** `node --test test/caller-*.mjs`. Expected: the new ones FAIL.
- [ ] **Step 4: Write it.** The check and the press are saved together in `b.together`. The dial route uses `find` from `calls.mjs`, so export it. Without a `contactId` it takes the first number. A number that gives no link still counts, and answers `link: null`. A press within two seconds of the last one on the same step answers `{ ok: true, again: true }` without a link.
- [ ] **Step 5:** Run again, then `node --test`. Expected: PASS.

### Task 3: The best calls first

**Files:** Modify `base/today.mjs`, `base/history.mjs`, `base/base.mjs`, `tools/caller/calls.mjs`, `ARCHITECTURE.md`. Test `test/base-work.test.mjs`, `test/caller-pace.test.mjs`.

**Consumes:** `daysLeft`, `LIMITS`, `stopFor`, `used`, `quiet`, `held`.

**Produces:**
- `rank` on a job, optional, a number, default 0. `sortJobs` orders by group, **rank**, time, `order`.
- `base.history.replies(from: number, user) → Map<customerId, at>`: the newest reply since then for each customer, without tests and automatic answers, by the entry a joined customer now has. One query for the history, and `oldLast(b)` for what is older. Leaves out what this person may not see.
- `GET /jobs/:id` also gives:
  - `wrote: { at, left } | null`, `client: boolean`, `triedAt: number | null`
  - `pace: { used, most, stop, held, quiet }`
  - `answers: [{ they, say }]`, `hours: { days, start, end }`
  - `about: { person, emails: string[], website }`
  - `sofar`: the last five history lines that are not tests, in the shape `parts.historyLine` takes

- [ ] **Step 1: Write the failing tests**

```js
test('promises first, then who wrote in the last 7 days with the newest first, then the rest', async () => {
  const w = office(), name = (id) => w.b.customers.get(id, w.owner).name, [cold, old, first, second, promise] = [1, 2, 3, 4, 5].map(() => w.person());
  const wrote = (id, days, d = {}) => w.db.prepare(`INSERT INTO history (at,tool,brand_id,customer_id,what,said,test) VALUES (?,'mailer',?,?,'reply','Call me',?)`).run(w.clock.t - days * DAY, RAJ, id, d.test ?? 0);
  wrote(old, 7); wrote(first, 5); wrote(second, 1); wrote(cold, 1, { test: 1 }); for (const id of [cold, old, first, second]) w.call(id); w.call(promise, { dueAt: at('2026-12-23T18:00'), when: 'at' });
  assert.deepEqual(w.jobs().map(j => j.title), [promise, second, first, cold, old].map(name));
  const j = async (id) => (await w.ask(w.gita, 'GET', `/jobs/${w.steps(id)[0].id}`))[1];
  assert.equal((await j(first)).wrote.left, 2); assert.equal((await j(old)).wrote, null); assert.equal((await j(cold)).wrote, null);
});
test('after 30 calls the ordinary ones fold and a promise stays', async () => {
  const w = office(); for (let i = 0; i < 30; i++) await w.save(w.call(w.person()), { result: 'later' });
  const plain = w.call(w.person()), promise = w.call(w.person(), { dueAt: at('2026-12-23T18:00'), when: 'at' }), job = (id) => w.jobs().find(j => j.id === `step-${id}`);
  assert.match(job(plain).folded, /30 ordinary calls are done/); assert.equal(job(promise).folded, '');
});
```

Also, in the same style: an equal list without `rank` keeps today's order (`base-work.test.mjs`); a reply on an entry that was joined counts for the one that stays; what only Prospector knows is in no `replies`, `sofar` or `about` for a team member; `replies` runs for 500 customers with one call to it from `jobs`.

- [ ] **Step 2:** Run both files. Expected: FAIL.
- [ ] **Step 3: Write it.** For a call without a time: `rank` is `1 + (now - wroteAt) / (7 * DAY)` for who wrote lately, otherwise 3. A promised call has none. `folded` for ordinary due calls is `shut || stopFor(b, user, false)`. `countLine(b, user)` counts `used`. **No answer** keeps `triedAt: now` in `fill`, and any other result drops it, as it does with `tries`.
- [ ] **Step 4:** `node --test`. Expected: PASS, also the old test "late first, then the times, then try again, then new".
- [ ] **Step 5:** Add `rank` and `base.history.replies` to ARCHITECTURE.md, each in its table or example, one line.

### Task 4: Call, the timer and the stop on the screen

**Files:** Modify `tools/caller/screen.mjs`, `base/ui/style.css`. Test `test/caller-screen.test.mjs`.

**Consumes:** the dial route and `GET /jobs/:id` from Tasks 2 and 3.

**Produces:** `secondsOf(st, now) → number | undefined` (undefined without a press, or over 14,400), `opensPhone() → boolean` from `localStorage.clOpens`, `S.open(link)`, which tests replace and which sets `location.href`.

- [ ] **Step 1: Write the failing tests**

```js
test('Call asks the server first, opens the link once, and starts the timer', async () => {
  const links = []; S.open = (l) => links.push(l);
  const { el, sent, click } = await open({}, {}, { dial: { ok: true, link: 'tel:+919000010005', number: '90000 10005' } });
  assert.deepEqual(links, [], 'opening a call never dials');
  await click('dial', '7'); assert.deepEqual(links, ['tel:+919000010005']); assert.match(el.innerHTML, /Since you pressed Call/); assert.match(el.innerHTML, /90000 10005/);
  await click('res', 'no'); assert.equal(typeof sent[0][1].seconds, 'number');
});
test('refused, or a second press: nothing opens', async () => {
  const links = []; S.open = (l) => links.push(l);
  for (const dial of [{ error: "Today's 40 calls are done." }, { ok: true, again: true }]) { const { click } = await open({}, {}, { dial }); await click('dial', '7'); }
  assert.deepEqual(links, []);
});
test('the timer stops, starts at zero for another number, and is nothing without a press', () => {
  assert.equal(secondsOf({}, now), undefined);
  assert.equal(secondsOf({ from0: now - 134_000 }, now), 134);
  assert.equal(secondsOf({ from0: now - 134_000, to0: now - 34_000 }, now), 100);
  assert.equal(secondsOf({ from0: now - 15_000_000 }, now), undefined, 'forgotten');
});
test('what stops a call stands in place of the button, and the number can still be read', () => {
  const pace = { used: 40, most: 40, stop: "Today's 40 calls are done.", held: false, quiet: '' }, out = html({ pace });
  assert.doesNotMatch(out, /data-a="dial"/); assert.match(out, /40 calls are done/); assert.match(out, /90000 10005/); assert.match(out, /data-a="copy"/);
  assert.match(workHtml(call({ pace: { ...pace, held: true } }), {}, { ...env, owner: true }), /data-a="carryon"/);
  assert.doesNotMatch(html({ pace: { ...pace, held: true } }), /data-a="carryon"/, 'only for the owner');
});
```

Also: "Wrote on 29 December. 5 days left." for `wrote`; "No written question in the last 7 days. Email them first." when `wrote` is null; neither for a client; with "only the number" chosen, a press is still sent to the server and no link opens; `link: null` shows "This number can't be opened. Dial it on your phone."; **Done lately** shows `2:14`, and nothing for a call without seconds. `open()` in the test file gets a third argument for the dial answer, and its `sent` ignores the dial route.

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Write it.** `st.from0` and `st.to0` hold the start and the stop in milliseconds. One `setInterval` each second changes only the text of `[data-timer]`, without `aria-live`, and ends when the element leaves the page. A choice that needs a second step, such as Interested, stops the timer at the first press. The old line "Dial it on your own phone. ... does not place calls." becomes "Phone Link opens with this number. If it doesn't, dial it on your phone." If the owner's test showed that Phone Link waits, add "Press Call in Phone Link." `doneHtml` gets the seconds from `numbers()`, which returns them.
- [ ] **Step 4: The layout.** The page is four blocks in this order: call and what to say, results and note, details and what they may say, so far and good to know. In `style.css`, `.clw` has `container-type:inline-size`, and from 860 px the four stand in two columns, 1 and 3 at the left, 2 and 4 at the right. A panel that opens scrolls its own block into view, not `lastElementChild`.
- [ ] **Step 5:** Run. Expected: PASS.

### Task 5: Details, answers, quick notes and times on the screen

**Files:** Modify `tools/caller/screen.mjs`, `base/ui/style.css`. Test `test/caller-screen.test.mjs`.

**Consumes:** `about`, `answers`, `hours`, `sofar`; `NOTES`, `addNote`, `quickTimes`; the route `customers/:id/change`.

**Produces:** `detailsBody(j, st) → object`: only what was changed. Person and website start with what is known. Email and number start empty, because they add.

- [ ] **Step 1: Write the failing tests**

```js
test('unsaved details go first, then the result', async () => {
  const { el, sent, click } = await open(); el.oninput({ target: { id: 'cl-email', value: 'asha@example.com' } }); await click('res', 'later');
  assert.deepEqual(sent.map(([p]) => p), ['customers/3/change', '/api/caller/jobs/12/result']); assert.deepEqual(sent[0][1], { email: 'asha@example.com' });
});
test('refused details: no result, the reason, and nothing typed is lost', async () => {
  const { el, sent, click } = await open({}, {}, { change: { error: 'They are on the Never contact list.' } });
  el.oninput({ target: { id: 'cl-email', value: 'asha@example.com' } }); el.oninput({ target: { id: 'cl-note', value: 'Sample note' } }); await click('res', 'later');
  assert.equal(sent.filter(([p]) => p.endsWith('/result')).length, 0);
  for (const re of [/Never contact list/, /asha@example\.com/, /Sample note/]) assert.match(el.innerHTML, re);
});
test('Not interested, Wrong number and Never contact ask about unsaved details first', async () => {
  for (const id of ['no', 'wrong', 'never']) { const { el, sent, click } = await open(); el.oninput({ target: { id: 'cl-email', value: 'asha@example.com' } }); await click('res', id); assert.equal(sent.length, 0, id); assert.match(el.innerHTML, /Save the details too\?/); }
});
test('answers, names and notes with HTML in them are shown as text', () => {
  const bad = '<img src=x onerror=alert(1)>"';
  assert.doesNotMatch(html({ answers: [{ they: bad, say: bad }], about: { person: bad, emails: [bad], website: bad }, sofar: [{ at: now, tool: 'mailer', what: 'reply', text: bad, said: bad }] }, { ans: 0 }), /<img/);
});
```

Also: **Leave them out** sends the result without the change; a quick note lands in the box and in `st.note`; a quick time sends `{ result: 'back', dueAt, when: 'at' }`, and after Interested, Call sends `interested` with `next: 'call'`; the open answer (`st.ans`) stays after a new drawing; no answers saved means no heading; details without a change send nothing.

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Write it.** `choose(id)` first looks at `detailsBody`. With something in it, `no`, `wrong` and `never` open the panel `keep` with **Save them**, **Leave them out** and **Go back**. The others send the change with `ctx.api`, then load the job again, then go on. **Save details** uses `ctx.act`, so it has Undo. An error about an email or a number stands beside that box through `parts.fieldError`, any other above the results. Answers are buttons with `aria-expanded`. History lines use `parts.historyLine`.
- [ ] **Step 4: Settings.** Add the box for calls in all, and eight pairs of boxes for each brand under "What they may say". `badBox` finds the box of each new refusal. The first box is now called "Ordinary calls a day", with `max="30"`.
- [ ] **Step 5:** `node --test`. Expected: PASS.

### Task 6: The words, and trying it like the owner

**Files:** Modify `README.md`, `PRODUCT.md`, `docs/superpowers/specs/2026-12-29-caller-design.md`.

- [ ] **Step 1:** Change the four places the spec lists under "What changes in the approved rules". README also gets: how to connect Phone Link (Bluetooth on, phone paired, Calls set up in Phone Link), what the 30 and 40 are, and how to call without it.
- [ ] **Step 2:** `node --test` and `npm test`. Expected: all pass.
- [ ] **Step 3:** `npm run try`, in a real browser, with invented customers. **Choose "only the number" first, so no invented number is ever dialled.** Do the list in DESIGN.md, "Before a screen is finished": light and dark, 1366 × 700, wide and 375 px, keyboard only, a long name, a Marathi name, no phone, no email, 500 calls, internet off.
- [ ] **Step 4:** Leave a call open for two minutes with the timer on, a note and an email typed, and an answer open. All four are still there after the page was drawn again.
- [ ] **Step 5:** In the practice app, a customer with the owner's own second number, and the owner presses Call. Phone Link opens with the right number.
- [ ] **Step 6:** Hand over: what was checked and what wasn't, and that the live app needs a restart, by the owner.

---

# Pull request 2: the message for a promised call

Starts once pull request 1 is merged.

### Task 7: The message

**Files:** Modify `ARCHITECTURE.md` first, then `base/ui/today.mjs`, `base/ui/frame.mjs`, `tools/caller/screen.mjs`. Test `test/ui-frame.test.mjs`, `test/caller-screen.test.mjs`.

**Produces:**
- `promisesDue(jobs, said: Set<string>, now, brand) → job[]` in `today.mjs`: type `call`, `when: 'at'`, due now or up to 15 minutes ago, not said yet. Its key is `` `${id} ${dueAt}` ``.
- `ctx.onCall: boolean`, set by Caller when the timer starts, and off when it stops

- [ ] **Step 1: Write the failing tests**

```js
test('a promised call is said at its time, once, and only a promise', () => {
  const j = (id, min, d = {}) => ({ id, tool: 'caller', type: 'call', when: 'at', dueAt: now + min * 60_000, ...d }), jobs = [j('a', 0), j('b', 1), j('c', -14), j('d', -16), j('e', -5, { when: 'day' }), j('f', -5, { type: 'email' })];
  assert.deepEqual(promisesDue(jobs, new Set(), now).map(x => x.id), ['a', 'c']);
  assert.deepEqual(promisesDue(jobs, new Set([`a ${now}`]), now).map(x => x.id), ['c'], 'and again when it was moved, because the time is part of the key');
});
```

- [ ] **Step 2:** `node --test test/ui-frame.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Write it.** A look of its own each minute, also in the background: `api('today')`, without drawing anything. What is due waits in memory while someone types, a dialog is open, Undo stands there, or `ctx.onCall` is on. Then the small message "A promised call is due" with **Open**. What was said is kept in `localStorage.dueSaid`, without what is older than a day.
- [ ] **Step 4: In Windows.** The switch "Also show it in Windows" on the call screen asks the browser once and keeps `localStorage.dueWindows`. When it is on and the page doesn't have the focus, `new Notification('A promised call is due')`, without a body. A click brings the page to the front and opens the call. If the browser says no: "Your browser doesn't allow messages from this page. Allow them in its settings, then try again."
- [ ] **Step 5:** `node --test`. Expected: PASS.
- [ ] **Step 6:** In the practice app: a call promised in two minutes, another window in front. The message comes within a minute of its time, without a name, once, also with a second tab open.
- [ ] **Step 7:** README: one line under Caller. Hand over as in Task 6.

## After both

The owner makes ten real warm calls. What they find is fixed or written down, as the spec's "Finished when" says.
