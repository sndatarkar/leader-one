# Creater, step 2: both websites are looked after, without Claude

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the new tool Creater reads each brand's website in that brand's shift, lists what is wrong, lets the owner write, approve and tick off fixes, sees them on the live page, and writes a report of each shift.

**Architecture:** one folder, `tools/creater/`. Reading a page and judging it by rules are plain functions. Jobs of the tool open and close shifts, read one page a second and look at live pages. The database ties every line to its brand. Claude comes in step 3, so here the tool has no `agent` yet and looks up its shifts itself.

**Tech Stack:** Node 22.16, `node:sqlite`, `node:test`, plain HTML, CSS and JavaScript modules. No new package.

**Spec:** [Creater](../specs/2027-01-02-creater-design.md). The map of all five steps is in [step 1](2027-01-02-creater-step-1-shifts.md), which must be merged first.

**Logo and colour:** the nib, in sand, chosen by the owner on 2 January 2027 from [the drawing](../../design/socket/creater.html). The values are in task 8.

## Global Constraints

- Branch `feat/creater-websites`, its own worktree from the newest `master`. Practice app on `TRY_PORT=5184`.
- Every table has `brand_id`. A link between two of them uses brand and id together. A line never changes its brand.
- Only the owner: `access: 'owner'`, and every route `who: 'owner'`.
- Shifts at the start: Wednesday to Sunday (`[0,3,4,5,6]`), Meeticulous 10:00 to 12:30, Rajmudra Media 15:00 to 17:30, 8 runs, 3 checks. The owner can change all of them.
- A brand has shifts only when it is switched on **and** its page "About the brand" was called right.
- One page a second, at most 200 a shift. It never opens a private address, and nothing at all with `b.outside.checksOff`.
- No internet in tests: every look goes through `b.outside.web.openPage`, a stand-in for `openPage` of `base/site.mjs` with the same answer, `{ url, r } | null`.
- Everything from a website is escaped on screen, and never followed as an instruction.
- "Not checked" is never shown as "missing" or "none".
- The code names no brand, person or city. Brands come from `b.brands`. Tests use `https://one.example` and `https://two.example`.
- Our own phone and email never stand in `creater_pages`: `[our phone]`, `[our email]`. Others go through `b.hidePeople`.
- Database: changes are numbered and only add. Opus builds tasks 1 to 7, a Sonnet subagent may build task 9.

## Review Focus

1. The website is down for an hour: no page is called gone, old problems stay as they are, the report says "The website could not be read". (task 4)
2. A page is 5 MB, endless, not HTML, or has broken markup: reading goes on with the next page within 12 seconds. (task 4)
3. The sitemap names addresses of another website, or 50,000 of them: others are ignored, and the rest is read over several shifts. (task 4)
4. The same problem is found at every reading for weeks: one line, and the owner's "No" stays. (task 5)
5. The owner pastes the new title with other quotation marks or a brand name behind it: it is shown as different, not as failed. (task 6)

## Files

| File | Holds |
|---|---|
| `tools/creater/tool.mjs` | The description, routes, jobs, `today`, `evening`, `running`, `health` |
| `tools/creater/db.mjs` | Tables, guards, `restored`, `step()` |
| `tools/creater/checks.mjs` | Plain functions for the server: reading HTML into facts, finding what is wrong |
| `tools/creater/rules.mjs` | Plain functions for server and screen: comparing words, limits, the words of states. It loads nothing, because the browser gets it too |
| `tools/creater/brands.mjs` | About the brand, its settings, `shiftsOf` |
| `tools/creater/shifts.mjs` | Opening, closing and missing a shift |
| `tools/creater/pages.mjs` | Sitemap and pages, one at a time |
| `tools/creater/problems.mjs` | Problems from found to fixed, what the owner does, the live look |
| `tools/creater/report.mjs` | The report of a shift |
| `tools/creater/screen.mjs` | The screens |
| `test/creater-*.test.mjs`, `test/helpers/creater.mjs`, `test/practice/creater.mjs` | Tests, a made-up website, practice data |

---

### Task 1: The tables, and what the database refuses

**Files:** Create `tools/creater/db.mjs`, `test/creater-db.test.mjs`

**Interfaces:**
- Produces: `changes`, `restored(db, { from, now })`, `step(b, { brandId, problemId, what, detail, user })`.

| Table | Columns beside `id` and `brand_id` |
|---|---|
| `creater_brands` (`brand_id` is the key) | `website`, `only_json`, `leave_json` (beginnings of paths), `about_json`, `right_at`, `right_by`, `on_at`, `days_json`, `from_min`, `to_min`, `runs`, `checks` |
| `creater_shifts` | `start_at`, `end_at`, `opened_at`, `closed_at`, `state` (`open`, `done`, `cut`, `missed`), `report_json`. Unique: brand and `start_at` |
| `creater_pages` | `url`, `found_in` (`sitemap`, `link`), `state` (`new`, `ok`, `gone`, `refused`, `silent`), `code`, `facts_json`, `print`, `first_at`, `read_at`, `judged_print`. Unique: brand and `url` |
| `creater_problems` | `kind`, `key`, `form` (`words`, `todo`), `level` (`mistake`, `improvement`), `rank` (1 now, 2 soon, 3 some day), `what`, `todo`, `state`, `made_by` (`code`, `claude`), `print`, `approved_by`, `approved_at`, `said_at`, `next_look_at`, `later_until`, `no_at`, `first_at`, `seen_at`. Unique: brand, `kind` and `key` |
| `creater_problem_pages` (key: problem and page) | `problem_id`, `page_id`, `proof`, `now_text`, `new_text`, `live_text`, `page_print`, `gone_at` |
| `creater_steps` | `problem_id`, `at`, `what`, `detail_json`, `user_id` |

States of a problem: `found`, `ready`, `approved`, `looking`, `fixed`, `failed`, `no`, `later`. They are checked in code, not with `CHECK … IN`.

- [ ] **Step 1: Write the failing tests**, straight in SQL with `makeOffice()` and `changeTools`:

```js
test('a line never belongs to two brands', () => { // page 1 and problem 1 of brand 1, page 2 of brand 2
  assert.throws(() => run('INSERT INTO creater_problem_pages (brand_id,problem_id,page_id,proof) VALUES (1,1,2,?)', 'x'), /FOREIGN KEY/);
  assert.throws(() => run('INSERT INTO creater_problem_pages (brand_id,problem_id,page_id,proof) VALUES (2,1,2,?)', 'x'), /FOREIGN KEY/);
  for (const t of ['brands', 'shifts', 'pages', 'problems', 'problem_pages', 'steps']) assert.throws(() => run(`UPDATE creater_${t} SET brand_id=2 WHERE brand_id=1`), /brand/, t);
});
test('approved only by a person, for exactly these words', () => {
  assert.throws(() => run(`UPDATE creater_problems SET state='approved' WHERE id=1`), /approved by a person/);
  run(`UPDATE creater_problems SET state='approved', approved_by=1, approved_at=5, print='p' WHERE id=1`);
  assert.throws(() => run(`UPDATE creater_problem_pages SET new_text='other' WHERE problem_id=1`), /approved/);
});
test('steps are only added', () => { assert.throws(() => run('UPDATE creater_steps SET what=?', 'x'), /stay/); assert.throws(() => run('DELETE FROM creater_steps'), /stay/); });
test('an old backup: nothing approved, nothing on, no shift open', () => { // approved → ready, looking → looking with next_look_at now, on_at NULL, open → missed
  assert.equal(restored(db, { from: 'From a backup.', now: 9 }), 1);
});
test('the tables are added to a database with data in it', () => { /* as in test/base-changes.test.mjs: each fixture of test/fixtures/databases upgrades, and its rows stay */ });
```

- [ ] **Step 2: Run** `node --test test/creater-db.test.mjs`. Expected: FAIL, the file doesn't exist.
- [ ] **Step 3: Implement.** Parents have `UNIQUE (brand_id, id)`. The words of an approved problem change only after its state did, so a trigger on `creater_problem_pages` looks at the state.
- [ ] **Step 4: Run.** Expected: PASS. Then add `creater` to `NEW` in `test/base-changes.test.mjs` and run that file too.
- [ ] **Step 5: Commit** `Creater: its tables keep the brands apart`.

### Task 2: About the brand

**Files:** Create `tools/creater/brands.mjs`, `test/helpers/creater.mjs`, `test/creater-brands.test.mjs`

**Interfaces:**
- Produces:
  - `about(b, brandId) → { brandId, name, website, only, leave, about, rightAt, on, shift: { days, from, to, runs, checks }, missing: string[] }`. `about`: `{ who, sells, truths, voice, competitors, aims, rules, phones: string[], emails: string[] }`, the first seven as text.
  - `saveAbout(b, brandId, body, user)`, `sayRight(b, brandId, user)`, `switchBrand(b, brandId, on, user)`, `saveShift(b, brandId, { days, from, to, runs, checks }, user)`
  - `shiftsOf(b) → Shift[]` for the agent, in the form of step 1
  - `pageOf(row, href) → string | null`: the address of a page this brand looks after, without `#` and `?`, or null for another website, a path in `leave`, a file, or outside `only`
  - `mask(text, about) → string`: our own phone and email as marks, in every way a phone is written, then `hidePeople`
- `test/helpers/creater.mjs`: `site(pages)` gives the stand-in `openPage` from `{ 'https://one.example/': '<html>…' | { code: 404 } | Error }` and notes what was asked. `studio()` is `makeOffice()` with Creater's tables, both brands right and on, websites `one.example` and `two.example`, and the clock on Wednesday 6 January 2027, 10:00 in India.

- [ ] **Step 1: Write the failing tests:**
  - Before anything was saved, `about()` of brand 1 has the voice, services (`sells`) and proof (`truths`) of Mailer's settings, and brand 2 the website from `posts.site`, `facts` as `truths`, and `rules`. Nothing is written by looking.
  - `missing` names `website`, `who`, `sells`, `truths`, `voice` when empty, and `sayRight` is refused with `Fill in first: …` while one is.
  - A website must be `https://` and its own (`websiteOf` gives no `skip`). Two brands can't have the same one.
  - `shiftsOf` is `[]` at the start. After `sayRight` and `switchBrand(…, true)` of brand 2 it is `[{ brandId: 2, days: [0,3,4,5,6], from: 600, to: 750, runs: 8, checks: 3 }]`. Switched on before `sayRight`: refused.
  - `saveShift` that touches the other brand's hours is refused with `The two brands can't work at the same time.`
  - `aims` has at most three lines. Each text has at most 5,000 letters.
  - `mask('Call +91 90000 12345 or 090000-12345, or hello@one.example. Asha: 90000 99999', about)` gives `Call [our phone] or [our phone], or [our email]. Asha: [phone]`.
  - `pageOf`: `https://www.one.example/a?x=1#y` is `https://one.example/a` when the website is without `www`. `/app/…` in `leave`, `two.example`, `/file.pdf` and `mailto:` are null.
- [ ] **Step 2: Run** `node --test test/creater-brands.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.** At the start brand 2 has the morning and brand 1 the afternoon, by their order in `b.brands.all()` from last to first. Any further brand starts without a shift.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `Creater: about the brand`.

### Task 3: What stands on a page, and what is wrong with it

**Files:** Create `tools/creater/checks.mjs`, `tools/creater/rules.mjs`, `test/creater-rules.test.mjs`

**Interfaces:**
- Produces, all pure. In `checks.mjs`:
  - `readPage(html, url) → { title, description, heads: [[level, text]], images: [{ src, alt }], links: string[], canonical, hidden, share: { title, image }, data: { blocks, broken }, text, words }`. What isn't there is `null`. `alt: ''` is a decoration, `alt: null` is missing. `text` has at most 20,000 letters.
  - `findings(pages) → [{ kind, key, form, level, rank, what, todo, pages: [{ url, proof, now }] }]`, over all pages of one brand. A page: `{ url, state, code, inSitemap, facts }`.
  - In `rules.mjs`: `LIMITS = { title: 300, text: 5000, pages: 200 }`, `RANKS = { 1: 'Now', 2: 'Soon', 3: 'Some' }`, `STATES`, each state with its word and icon from the design, and `sameWords(a, b) → boolean`: without spaces at the ends, double spaces, capitals, and the difference between straight and curly marks.

| `kind` | Form | Level | Rank | When |
|---|---|---|---|---|
| `title-missing` | words | mistake | 2 | No or empty title |
| `title-same` | words | mistake | 2 | Two or more pages with the same title. Key: the title |
| `description-missing` | words | improvement | 2 | |
| `description-same` | words | improvement | 3 | Key: the description |
| `heading-missing` | words | mistake | 2 | No `h1` |
| `heading-many` | todo | improvement | 3 | More than one `h1` |
| `level-skipped` | todo | improvement | 3 | Such as `h2`, then `h4` |
| `image-text` | todo | improvement | 3 | `alt: null`. The To do lists the pictures |
| `link-gone` | todo | mistake | 2 | A link to a page of ours with 404 or 410. Key: that address. Pages: where the link stands |
| `page-gone` | todo | mistake | 1 | In the sitemap, and 404 or 410 |
| `hidden` | todo | mistake | 1 | `noindex`, and in the sitemap |
| `canonical-foreign` | todo | mistake | 2 | In the sitemap, and its canonical names another page |
| `canonical-missing` | todo | improvement | 3 | |
| `share-missing` | todo | improvement | 3 | No share title or picture |
| `data-broken` | todo | mistake | 2 | A block of structured data that isn't JSON |

Only pages with state `ok` are looked at, except for the two about gone pages. For the kinds that say "missing", "many", "skipped" or "image" the key is the page. When more than five pages in the same folder have it, it is one finding with the key `folder:/blog/`. One with more than 10 pages has the form `todo`, and its To do says that the template has to change.

- [ ] **Step 1: Write the failing tests:** one page with everything right gives `[]`. One small page for each row of the table gives exactly that row. Six pages in `/blog/` without a description are one finding with six pages, eleven are a To do. A page with the state `silent` gives nothing. A title with `<script>` in it comes out as plain text. `readPage` of 1.5 MB of `<`, of an unclosed tag and of an empty text ends in under a second. Hindi and Marathi titles keep their letters. `sameWords('Free to  start', '“free to start”')` is false, `sameWords("It's free", 'It’s Free ')` is true.
- [ ] **Step 2: Run** `node --test test/creater-rules.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement** with `dropHidden`, `htmlToText` and `smaller` of the base, in one pass, without a pattern that can run away.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `Creater: what is wrong with a page`.

### Task 4: Shifts, and reading the website in them

**Files:** Create `tools/creater/shifts.mjs`, `tools/creater/pages.mjs`, `test/creater-reading.test.mjs`

**Interfaces:**
- Consumes: `shiftsOf`, `pageOf`, `mask`, `readPage`, `shiftNow(shiftsOf(b), b.now())` of `base/agents/rules.mjs`.
- Produces:
  - `keepShifts(b)`: each minute. Opens the row of the shift that is on, closes one that is over, writes `missed` for those of the last 14 days that passed without a row since the brand was switched on. The state `cut`, for the limit of the Claude plan, comes with Claude in step 3.
  - `openShift(b) → row | null`
  - `readNext(b) → Promise<void>`: each second. At most one address is asked.
  - `onRead(fn)`: task 5 puts its function there. It is called with the brand when a round of reading is over: nothing is left to read in this shift.

- [ ] **Step 1: Write the failing tests:**
  - Ticks of a second from 9:59: nothing is asked before 10:00. Then the sitemap, its child sitemaps, then the pages, one address for each tick, and only of `two.example`'s brand. From 12:30 nothing more. From 15:00 the other website.
  - Order: never read first, then read longest ago. A page that was read in this shift isn't asked again. After 200 pages it ends.
  - A link to an unknown page of ours becomes a page with `found_in: 'link'` and is read once.
  - 404 gives `gone`. 403 gives `refused`. A timeout, 500 or `null` gives `silent` and keeps the old facts. After ten `silent` in a row the shift asks no more, and `onRead` isn't called.
  - No sitemap: it begins with the home page and follows links.
  - What is stored has no phone number and no address, and `[our phone]` where ours stood.
  - `checksOff`: nothing is asked.
  - The app starts at 11:20: the row has `opened_at` 11:20. It was off from Wednesday 9:00 to Thursday 16:00: three rows, two `missed` of Wednesday, one of Thursday morning, and Thursday afternoon opens.
  - Two ticks at once ask once. The app is killed in a shift: the next start goes on with the same row.
- [ ] **Step 2: Run** `node --test test/creater-reading.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.** A page is at most 1.5 MB and 12 seconds, as in `base/site.mjs`, and only `text/html`. A sitemap may be XML, at most 5 MB, with at most 20 children. Its addresses are read with one pattern for `<loc>`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `Creater: reads each website in its brand's shift`.

### Task 5: Problems, from found to approved

**Files:** Create `tools/creater/problems.mjs`, `test/creater-problems.test.mjs`

**Interfaces:**
- Consumes: `findings`, `onRead`, `step`.
- Produces:
  - `merge(b, brandId)`: findings into problems, in one `b.together`
  - `list(b, brandId, { state }) → [{ id, what, form, level, rank, state, pages, title, seenAt }]`, sorted by rank, then by the number of pages
  - `show(b, id) → { …, pages: [{ id, url, proof, now, words, live }], steps }`
  - `setWords(b, id, { pages: [{ id, text }] }, user)`, `approve(b, id, { print }, user)`, `done(b, id, user)`, `no(b, id, user)`, `later(b, id, { day }, user)`, `putBack(b, id, user)`. Each is one `b.undo.around` with a `putBack`, and adds a step.
  - `printOf(pages) → string`, from `base/agents/checks.mjs`

- [ ] **Step 1: Write the failing tests:**
  - The same findings merged twice: one line, `seen_at` moves, one step "Found".
  - A To do starts as `ready`, new words as `found`. With `setWords` for every page it becomes `ready`. With an empty text, a text over 300 letters for a title, or a title that another page of this brand has, it is refused, and the text says which page.
  - `approve` with the print of other words: `The words changed since you read them. Read them again.` Approving twice changes nothing the second time. Changing words after the yes takes the yes away.
  - Undo within 10 seconds puts back state, words and approval exactly. Later it is refused.
  - A problem that is no longer there becomes `fixed` with the step "Gone by itself", from `found`, `ready`, `later` and `failed`. An `approved` one waits for the live look.
  - After `fixed` it comes back: the same line is `found` or `ready` again, with the step "Came back".
  - After `no` it stays `no` for 90 days. If the page's fingerprint changed, it comes back sooner.
  - `later` with a day: back on that day. A day in the past is refused.
  - A page that couldn't be read changes no problem.
  - Brand 1's `merge` leaves every line of brand 2 as it is, with the same titles and paths in both.
- [ ] **Step 2: Run** `node --test test/creater-problems.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.** Words are kept with marks. `show` gives the real phone and email back for the owner, and `setWords` takes them in again through `mask`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `Creater: problems, from found to approved`.

### Task 6: Is it on the live page?

**Files:** Modify `tools/creater/problems.mjs`. Test: `test/creater-live.test.mjs`

**Interfaces:**
- Produces: `onSite(b, id, user)` ("It's on the website", and "Done" for a To do), `lookLive(b) → Promise<void>` (each minute, at most one page), `thatsFine(b, id, user)`, `giveUp(b, id, user)`.

- [ ] **Step 1: Write the failing tests:**
  - After `onSite` the state is `looking`, and the page is asked at the next tick, also on a Monday and in the other brand's shift.
  - New words there, by `sameWords`: `fixed`, one history line `site_fix` for the brand, and the page's facts are new.
  - Other words there: `looking` with `live_text`, and `thatsFine` makes it `fixed` with those words as the new ones. Old words there: asked again after an hour.
  - 24 hours after `onSite`: `failed`, with what stands there.
  - A To do is `fixed` when `findings` for that page no longer gives its kind. One that code can't see (none in this step) would be "Marked by you".
  - A problem with three pages is `fixed` only when all three are.
  - The page can't be read: nothing is decided, and the 24 hours go on counting only hours in which it could be read.
  - Undo of `onSite` within 10 seconds stops the looking. A double click gives one history line.
- [ ] **Step 2: Run** `node --test test/creater-live.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `Creater: a fix counts when it is on the live page`.

### Task 7: The report of a shift

**Files:** Create `tools/creater/report.mjs`, `test/creater-report.test.mjs`. Modify `tools/creater/shifts.mjs`

**Interfaces:**
- Produces: `reportOf(b, shift) → { brandId, state, start, end, openedAt, read, unread, found, worst: [{ id, what }], decided: { yes, no, later }, fixed, failed, waits, next: string[], wrong: string[] }`. Step 3 adds `used`, with the runs and what they took of the plan. It is kept in `report_json` when the shift closes, and is the same later.
- `reports(b, brandId) → [{ id, start, state, line }]`, newest first.

- [ ] **Step 1: Write the failing tests:** a whole shift of `studio()` gives the right numbers, and nothing of the other brand. Begun late: `wrong` has `It began at 11:20. The PC was off before.` Missed: `Missed: the PC was off.` and no numbers. Website down: `The website could not be read.` and `read: 0`, never "no problems". `next` has at most three lines, the worst open problems first.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `Creater: a report of each shift`.

### Task 8: The tool stands in the app

**Files:** Create `tools/creater/tool.mjs`, `test/creater-tool.test.mjs`, `docs/design/socket/logos/creater.svg`, `creater-on-dark.svg`. Modify `base/tools.mjs` (`ORDER`), `base/ui/address.mjs` (`TOOL_IDS`), `base/ui/logos.mjs`, `base/ui/style.css`, `DESIGN.md` (the table of colours), `test/ui-parts.test.mjs`

**Interfaces:**
- `id: 'creater', name: 'Creater', group: 'find', job: "Keeps each brand's website and content true, findable and up to date", access: 'owner', needs: [], takes: []`. In the menu right after `poster`.
- Jobs: `shifts` each 60,000, `read` each 1,000, `live` each 60,000.
- No `agent` and no Claude actions. Step 3 adds `agent` with `shifts: () => shiftsOf(b)`. So Settings, Agents doesn't show Creater before it can write.
- `today`: for each brand one job `creater-<brandId>`, `type: 'site'`, `brandId`, `count`, title `4 things to read for <brand>`, `approve: true`, for problems in `ready` and `failed`. `evening`: one line for each brand whose shift closed today. `running`: `Reads <website>`, with how many pages. `health`: for each brand that is on, whether its website could be read at the last shift. "Not checked" before the first one.

| Route | Does |
|---|---|
| `GET /brands`, `GET /brands/:id`, `POST /brands/:id`, `/brands/:id/right`, `/brands/:id/on`, `/brands/:id/shift` | task 2 |
| `GET /problems/of/:brandId`, `GET /problems/:id`, `POST /problems/:id/words`, `/approve`, `/on-site`, `/fine`, `/no`, `/later`, `/back` | tasks 5 and 6 |
| `GET /reports/of/:brandId`, `GET /reports/:id` | task 7 |

- [ ] **Step 1: Write the failing tests:** every route answers 403 for a team member, with real ids. Today shows nothing of Creater to them. With Creater off no address is asked and its data stays. `checkRules` finds nothing wrong. Three days of both shifts on `studio()` with the same page names, titles and words in both websites: each list, report, job and SQL line of one brand holds nothing of the other, also when the app is started anew in a shift and the clock is put back an hour.
- [ ] **Step 2: Run** `node --test test/creater-tool.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.** The colours and the drawing are the owner's choice, measured against the same rule as `test/ui-look.test.mjs`:

| | Light | Dark |
|---|---|---|
| `--creater` | `#cdb389` | `#d6bf98` |
| `--creater-w` | `#765c2d` | `#dcc7a3` |
| `--creater-b` | `#cdb389` | the same |
| `--creater-i` | `#0c2b22` | the same |

```js
creater:z=>`<path class="c" d="M15 0h18c4 0 6.200 1.800 7.200 5.600l3 12.200c.9 3.700.3 6.700-1.800 9.900L32 42H16L6.600 27.700C4.500 24.500 3.900 21.500 4.800 17.800l3-12.200C8.800 1.800 11 0 15 0z"/>${eyes(14.5,17,31,z)}<path class="k" d="M15.500 41h17l-5.300 5.600c-1.800 1.900-4.600 1.900-6.400 0z"/><circle class="e" cx="24" cy="27.500" r="3.200"/><rect class="e" x="22.800" y="28" width="2.400" height="14" rx="1.200"/>`,
```
- [ ] **Step 4: Run** `node --test test/creater-*.test.mjs test/base-tools.test.mjs test/ui-*.test.mjs test/briefing.test.mjs`. Expected: PASS.
- [ ] **Step 5: Commit** `Creater stands in the menu`.

### Task 9: The screens

**Files:** Create `tools/creater/screen.mjs`, `test/creater-screen.test.mjs`, `test/practice/creater.mjs`. Modify `try.mjs`

The model is Maker: `tools/maker/screen.mjs` and its test. Pure functions make the HTML, typed words live in `S`, and the focus stays. It loads only `./rules.mjs`.

**First visit.** The page To do shows "Tell Creater about your brands first", and the button `About <brand>`.

**The switch of the brand** stands at the top of each page as two real buttons with `aria-pressed`. The choice is kept in this browser. Nothing on the page is of the other brand.

| Page | On it |
|---|---|
| To do (`list`) | Problems in `ready` and `failed`. The row: `Now`, `Soon` or `Some` as its mark, what, and `New words` or `To do`. Band: "4 things wait for your yes", under it "Meeticulous works until 12:30" or "Next: Wednesday 10:00, Meeticulous" |
| Problems (`/creater/problems`) | All, in groups by state, with the state's word and icon. `found` shows "No words yet" |
| Reports | The list, and one report on one page |
| About the brand | The form, at the top "Only write what anyone may know. Runs that open websites hear this too." `Save`, and the main button `This is right` |

**A problem in the details:** what is wrong, "A mistake" or "An improvement", each page as a link that opens the website, the words now and the new words side by side (one above the other at 540 px), the proof, the steps.

| State | Buttons, the first one is the main one |
|---|---|
| `found`, words | `Save these words`, No, Later. Each page has a box with the words now in it |
| `ready`, words | `Approve`, Change, No, Later |
| `ready`, To do | `Done`, No, Later |
| `approved` | `Copy the words`, `It's on the website`, Change |
| `looking` | "Looks at the page each hour until tomorrow 11:20." When other words stand there: both, and `That's fine` |
| `failed` | What stands there, `It's on the website`, Change, No |
| `fixed`, `no`, `later` | `Put it back` |

Settings, Creater: for each brand the switch, days, from and to. The boxes for runs and checks come in step 3. Switching on is refused with a link to About the brand while that isn't right.

- [ ] **Step 1: Write the failing tests:** each state shows exactly its buttons. A title `<img onerror>` is escaped everywhere. A link is only `https://` or `http://`, with `rel="noopener noreferrer"`. An unread website says "Not checked yet", never "No problems". Nothing waits: "Nothing waits here" only when the website was read. Typed words stay when the page is drawn again each minute.
- [ ] **Step 2: Run** `node --test test/creater-screen.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement**, with every part from `ctx.parts`.
- [ ] **Step 4: Practice data:** two invented brands' websites with at least one problem in each state, two reports, one missed shift. `try.mjs` loads it after `managerWork`. Nothing is asked from the internet.
- [ ] **Step 5: Run** the file and `node --test test/ui-look.test.mjs`. Expected: PASS.
- [ ] **Step 6: Try it** with `TRY_PORT=5184 npm run try`: the whole list "Before a screen is finished" in DESIGN.md, by mouse, then by keyboard only, light and dark, 1366 × 700, wide and 375 px.
- [ ] **Step 7: Commit** `Creater: its screens`.

### Task 10: The papers, and the whole set

**Files:** Modify `PRODUCT.md` (eleven tools, Creater's row after Poster, "Problem" among the words), `ARCHITECTURE.md` (folder, one line on its tables), `README.md` (how to fill in About the brand, switch on, read a report)

- [ ] **Step 1: Write** them in the owner's words. Nothing about what comes in later steps, except one line: "Claude doesn't write the fixes yet".
- [ ] **Step 2: Run** `npm test`. Expected: all pass.
- [ ] **Step 3: Commit** `Papers: Creater`, and open the pull request with what wasn't checked.
- [ ] **Step 4: After the merge** the owner decides about one restart of the live app, with a backup first. Then they fill in About the brand for both, and look at the first real shifts before step 3 is planned.
