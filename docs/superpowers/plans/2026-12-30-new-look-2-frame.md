# The new look, step 2: the frame

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The menu, the band and the details of the new look, in the colour of the open tool, for every tool, Today, Customers and Settings, on a PC and on a phone.

**Problem it solves:** every tool looks the same, a tool's pages are hidden at the bottom of its list, and the work always takes half of the window.

**Architecture:** `base/ui/menu.mjs` (new) makes the HTML of the menu, the tabs and the phone's bar from plain data, so it can be tested without a browser. `today.mjs` draws one page with a band and a list, and the details beside it. The frame only wires clicks and keys. The tools keep their `work` and `show`; each gives two words for its band.

**Tech Stack:** plain JavaScript and CSS, `node --test`, and for the wiring the Chrome or Edge that is on the PC. No new package.

**Spec:** [the new look](../specs/2026-12-30-new-look-design.md): "The window", "The menu", "The band", "The details", "Phone", "Colours", and what changes in DESIGN.md. Where a value is not here, it is there, and else in the drawing.

## Global Constraints

- Nothing on the server, in the database, in what is sent, or in Claude's actions changes. No new feature in a tool.
- What was typed is kept or lost exactly as today. Folding the menu and the full page draw nothing again.
- Details that are closed are out of the page at once. No key may do anything for them.
- Never contact keeps its question. The yes button is green in every tool.
- Colour is never the only sign. No shadows, no gradients. Nothing under 14 px, except key hints, group names in the menu and the phone's bar (13), and the numbers on the folded menu (11).
- Movement is step 4. In this step only the tint changes softly (0.2 s), and "Reduce motion" turns it off.
- Tiles, Done today, the late line in Today's band, and customers in the details are step 3. Short words on rows, a row's logo going away, and addresses for one thing on a tool's page are step 4.
- Invented customers only. No test uses the internet, a real mailbox or the real database.

## Review Focus

1. **A number key after a call was closed** with ✕, Esc or Back. It saves nothing. (Task 5)
2. **A half-filled form, then the full page, the folded menu, and the look each minute.** Every letter is still there. (Task 5)
3. **Esc while typing, in a question, in the search, or in the phone's menu.** It closes only the thing on top. (Task 5)
4. **A tool whose screen does not load, or that is switched off while open.** The menu still works, and the page says what is wrong. (Tasks 3 and 4)
5. **The list did not load.** The band says so and shows no face. It never says "Nothing waits here". (Tasks 2 and 4)

## Files

| File | What it does |
|---|---|
| `base/ui/style.css` | Colours for words and filled grounds, the tint, menu, band, details, phone |
| `base/ui/parts.mjs` | `own` gives four colours, `band`, four new icons |
| `base/ui/menu.mjs` (new) | The HTML of the menu, the tabs and the phone's bar, and which pages a tool shows |
| `base/ui/today.mjs` | The count, the words of the band, the page with its list, the details |
| `base/ui/tool.mjs` | The band of a tool, and starting its main action |
| `base/ui/frame.mjs` | Loads the screens for the menu, folds it, closes the details, keeps the place |
| `base/ui/settings.mjs`, `customers.mjs` | A low band above what they show today |
| `tools/*/screen.mjs` | `band`, no big logo above the work, `.acts.stay` in Mailer, Listener and Prospector |
| `test/ui-look.test.mjs`, `test/ui-pane.test.mjs`, `test/helpers/page.mjs` (new) | Colours, words and HTML; the wiring in a real browser |

---

### Task 1: Colours

**Files:** `base/ui/style.css`, `base/ui/parts.mjs` (`own`), `test/ui-look.test.mjs`

**Produces:** `own(tool)` → `--c:var(--mailer);--cw:var(--mailer-w);--b:var(--mailer-b);--bi:var(--mailer-i)`. It knows `socket` too. In `:root` every tool and `socket` has `--x`, `--x-w`, `--x-b`, `--x-i`, with the values of the table. `--mix` is `#ffffff`, in dark `#0d201a`. `--tint` is 15% of `--c` in `--mix`, `--ground` 9%.

- [x] **Step 1: The test.** It reads `style.css`, takes the values of the light and the dark block, and for all eleven asserts a contrast of at least 4.5: words on white (dark: `--sheet`), words on the tint, `-i` on `-b`, `--soft` on the tint and on 20% of `--c` in `--sheet` (the open row), `--late` on that same row. One more assertion: the two dark blocks (`[data-theme=dark]` and `prefers-color-scheme`) hold the same values.
- [x] **Step 2: Run it.** `node --test test/ui-look.test.mjs`. Expected: FAIL, `--socket-w` is not there.
- [x] **Step 3: Write the colours.** `nav` leaves the rule for logos on a dark ground, because the menu is light now; `.toast` stays in it.
- [x] **Step 4: Run it.** Expected: PASS.
- [x] **Step 5: Commit** "Give each tool words and a ground in its own colour".

### Task 2: One count, and the words of the band

**Files:** `base/ui/today.mjs`, `base/ui/parts.mjs` (`band`), `tools/*/screen.mjs` (`band`), `test/ui-look.test.mjs`

**Produces:**

```js
total(jobs)                                  // a job with count 12 counts as 12, else 1
bandTitle({ n, words, none, failed })        // '12 emails wait for you' | '1 email waits for you' | none ?? 'Nothing waits here' | 'The list did not load'
bandLine({ note, job, folded })              // note ?? job; folded 7 → '3 of 20 sent today. 7 more stand folded below'
neighbours(jobs, id)                         // [before, after] ids in the order the list shows, '' at an end
band({ tool, name, at, title, line, button, face, asleep, low }) // parts.mjs. face false: no face. low: only the name
```

- [x] **Step 1: Tests:** each line above, 0, 1, 12 and failed; `count` that is no number counts as 1; the headings in `listHtml` count the same way; every tool without `noJobs` gives exactly the two words of the design's table; `band` escapes its text, and has one `h1` that starts with the tool's name for a screen reader (`.sr`).
- [x] **Step 2: Run.** Expected: FAIL, `total` is not exported.
- [x] **Step 3: Write them.**
- [x] **Step 4: Run** `node --test test/ui-*.test.mjs test/*-screen.test.mjs`. Expected: PASS.
- [x] **Step 5: Commit** "Count what a row stands for, and say it in words".

### Task 3: The menu

**Files:** `base/ui/menu.mjs`, `base/ui/frame.mjs`, `base/ui/tool.mjs`, `test/ui-look.test.mjs`

**Consumes:** `total`, `viewRows` (today.mjs), `address`.

**Produces:**

```js
pagesOf(id, screen, owner)      // [{ id: '', name: 'To do', href: '/mailer' }, { id: 'sent', name: 'Sent', href: '/mailer/sent' }]. noJobs: no 'To do', and its first page has id '' and href '/reminder'
startOf(screen, owner)          // its start, or undefined when this person may not
menuHtml(s) , barHtml(s)         // s: { name, user, owner, brands, brand, tools, jobs, screens, page, sub, folded, open }
tabsHtml(id, name, screen, sub, owner)
runStart(start, ctx)            // tool.mjs, moved out of its click listener
```

In the menu: `[data-a="start"][data-v="mailer"]` is the +, `#fold` folds, `#brand` is the brand. In the bar: `#tools` opens the menu. The frame keeps `screens`, filled by importing the screen of every tool that is on; one that fails is left out.

- [x] **Step 1: Tests:** the pages of Mailer for the owner and a team member, without hidden ones; only the open tool shows them; "To do" is the current one while a job is open; Reminder's one page; the + has the action's name and is missing for a team member in Poster; a tool that is off is not there; a row for 12 makes the menu say 12; a tool whose screen did not load is still a link; folded: every link keeps its name and gets it as a tip; names are escaped.
- [x] **Step 2: Run.** Expected: FAIL, no `menu.mjs`.
- [x] **Step 3: Write it,** and use it in the frame. `localStorage.fold` is `1` or missing.
- [x] **Step 4: Run.** Expected: PASS.
- [x] **Step 5: Commit** "Put a tool's pages and its main action in the menu".

### Task 4: The page, the band and the details

**Files:** `base/ui/today.mjs`, `base/ui/tool.mjs`, `base/ui/settings.mjs`, `base/ui/customers.mjs`, `tools/*/screen.mjs`, `base/ui/style.css`, and the tests that look for what goes away

The HTML of a page:

```html
<main data-page="mailer" data-view="" class="open full">
  <div class="page"><header class="band">…</header><nav class="subs">…</nav><section class="card list">…</section></div>
  <section class="pane" data-job="/mailer/reply-214" aria-label="Details"><header class="hd">face, Mailer, time, #pane-back, #pane-next, #pane-full, #pane-shut</header><div class="work">the tool's own</div></section>
</main>
```

A page of a tool stands in `<section class="card work view">` in place of the list. Settings: `.page` with a low band, then its `.day` as today. Customers: `.page` with a band ("Customers", how many, Add a customer), then what it shows today. One customer keeps its page until step 3.

- [x] **Step 1: Tests** in `ui-frame.test.mjs`: nothing is open without an address; the next job after an action, and none on a phone; `viewFor` gives only the page that is named, or the first one of a tool with `noJobs`. In each tool's screen test that names it: no `lockup` in the work, and one `h2`.
- [x] **Step 2: Run.** Expected: FAIL, the first job opens by itself.
- [x] **Step 3: Write it.** The back link in the work goes away, because the details have Close. `full` lives in `today.mjs` and ends when the details close. Mailer's, Listener's and Prospector's last buttons of a job get `.acts.stay`; buttons inside a page (`inView`) don't.
- [x] **Step 4: Run** `node --test test/ui-*.test.mjs test/*-screen.test.mjs test/*-tool*.test.mjs`. Expected: PASS.
- [x] **Step 5: Commit** "Open the work beside the list, under a band that says what waits".

### Task 5: Keys, focus and the phone, in a real browser

**Files:** `base/ui/frame.mjs`, `base/ui/style.css`, `test/helpers/page.mjs`, `test/ui-pane.test.mjs`

**Produces:** `openPage(url, { cookie, width, height })` in `test/helpers/page.mjs`: starts the browser that `findBrowser()` finds, without a window, and gives `{ run(js), key(name), click(selector), until(js), size(w, h), stop() }`. The addresses it may reach are only `127.0.0.1`. The tests are skipped where there is no Chrome or Edge.

- [x] **Step 1: Tests,** on `startApp` with two invented customers and a call for each, added through the routes:
  1. `/caller`: nothing is open; the band says "2 calls to make", the menu 2.
  2. A click on the first row: the address ends in its job, the cursor is on the one `h2` of the details.
  3. Type a note, press Full page, fold the menu: the same box is still there with its words. `Full page` again: 540 px wide.
  4. Esc in the note does nothing. Esc outside closes: no `.pane`, the address is `/caller`, the cursor is on the row.
  5. The key `1` after that: the call is still open on the server. Again after Back.
  6. A result for the first call: the second opens, and Back does not lead to the first.
  7. 375 px wide: the page is not reachable while the details are open (`visibility`), the bar is there, `Tools` opens the menu and Esc closes it, a result leads back to the list.
- [x] **Step 2: Run.** Expected: FAIL in 4, 5 and 7.
- [x] **Step 3: Write the wiring.** Esc is left alone when it was used (`defaultPrevented`), when a dialog is open, and when someone types.
- [x] **Step 4: Run.** Expected: PASS.
- [x] **Step 5: Commit** "Close the details with Esc, and give the phone its bar".

### Task 6: The files that say how it is

- [x] **Step 1:** DESIGN.md: every line of the design's table that is not about effects, the new colours, the new picture of the page, and the new parts (Band, Details). ARCHITECTURE.md: `band` where a screen's parts are listed. PRODUCT.md and README: only where they describe the menu, the list or the details.
- [x] **Step 2:** The moving plan: step 1 ticked, this plan linked.
- [x] **Step 3: Commit** "Write down the new frame".

## Before the pull request

- [x] All tests in two halves, and the scoring check: no failure.
- [x] In the browser, on the practice app: "Before a screen is finished" in DESIGN.md for each of the ten tools, Today, Customers, Settings and set-up; 1366 × 700 with each tool open (only Mailer may scroll in the middle), 900, 1920 and 375 px; light and dark; by mouse and by keyboard.
- [x] One fresh reviewer (Opus) on the whole branch. What is important gets fixed with a test that failed first.
