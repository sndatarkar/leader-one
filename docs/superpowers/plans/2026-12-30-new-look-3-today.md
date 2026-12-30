# The new look, step 3: Today and Customers

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Today says what waits in each tool and what was done today. Customers opens a customer beside the list.

**Problem it solves:** Today is a long list with no shape, nothing shows what you got done, and a customer takes the whole window, so the list and your place in it are gone.

**Architecture:** One new route that only reads, `GET /api/base/done-today`, counts with `history.count`. `today.mjs` gets tiles and a card beside the list. The top of the details (`paneShell`) is shared, and `customers.mjs` draws the list and the open customer. `customer.mjs` only fills the details.

**Tech Stack:** plain JavaScript and CSS, `node --test`. No new package.

**Spec:** [the new look](../specs/2026-12-30-new-look-design.md): "Today and Customers", and "Tests".

## Global Constraints

- The route reads only. No database change, nothing new is sent, Claude's actions stay as they are.
- What is counted: without tests, without what was undone, and only what this person may see. The day is the day in India.
- "Prospector and Leader are not counted here" stands there when one of them is on for this person. Someone without Prospector never reads its name.
- "It did not load" is never "nothing". Never contact has a plain icon, never a face.
- One count: a row for 12 is 12 in the menu, the tile, the band and Today.
- A customer's parts follow the width of the details, not of the window.
- Movement is step 4. Invented customers only.

## Review Focus

1. **Just after midnight in India,** which is still yesterday in UTC. Only today's lines count. (Task 1)
2. **A Prospector customer, for someone without access,** when another tool wrote the line. It adds nothing. (Task 1)
3. **A customer opened from a search, who is not in the filtered list.** They open, and Previous and Next are off. (Task 3)
4. **Typing in "Find in this list" while a customer is open.** The customer stays, the letters stay, Previous and Next follow the new list. (Task 3)
5. **The customer is gone, or the list fails but the customer loads.** Each says what is wrong, and the other half still works. (Task 3)

---

### Task 1: What was done today

**Files:** `base/routes.mjs`, `test/base-routes.test.mjs`

**Produces:** `GET /api/base/done-today?brand=1` → `{ done: { email_sent: 2, call: 1 } }`, for the team. `brand` is optional; one that is not there gives an error.

- [x] **Step 1: The test.** At 00:10 in India: a line from 23:50 the day before is out, one from 00:05 is in. A test line and an undone line are out. A line that Mailer wrote about a customer of Prospector is out for someone without access, and in for the owner who has it. The brand limits it. `brand=99` answers 400.
- [x] **Step 2: Run** `node --test test/base-routes.test.mjs`. Expected: FAIL, no such route.
- [x] **Step 3: Write it** with `history.count({ from: startOfIndiaDay(b.now()), to: b.now() + 1, brandId, user })`. Only the numbers leave, never the money.
- [x] **Step 4: Run.** Expected: PASS.
- [x] **Step 5: Commit** "Count what was done today".

### Task 2: Today

**Files:** `base/ui/today.mjs`, `base/ui/parts.mjs`, `base/ui/style.css`, `test/ui-look.test.mjs`

**Produces:**

```js
firstDue(jobs)                     // the first job that is due, in the order of the list
lateLine(jobs)                     // '4 are late' | '1 is late' | ''. Counts like total
tilesHtml(jobs, tools)             // a link for each tool that is on and has due work, in the order of the menu
doneHtml({ done, error }, tools)   // the card "Done today"
DONE                               // parts.mjs: what → [tool or '', one, more], for every word of the history
```

The band's button is "Open the first one" and is a link. `board` takes `spec.aside`, HTML or a promise of it, and puts it beside the list: `<div class="beside"><section class="card list">…</section><section class="card did">…</section></div>`. Under 760 px of page width it stands under the list.

- [x] **Step 1: Tests:** `DONE` has every word of `WHAT` in `base/history.mjs`; 1 and 2 of a thing; `never` and `lost` without a face; nothing done → "Nothing yet"; an error says it did not load and never "Nothing yet"; the line about Prospector and Leader for both, one and none; a tile for a row of 12 says 12, the same as the menu; no tile for a tool that is off; the first due job is the late one.
- [x] **Step 2: Run** `node --test test/ui-look.test.mjs`. Expected: FAIL, no `tilesHtml`.
- [x] **Step 3: Write it.**
- [x] **Step 4: Run.** Expected: PASS.
- [x] **Step 5: Commit** "Show on Today what waits in each tool, and what was done".

### Task 3: A customer beside the list

**Files:** `base/ui/customers.mjs`, `base/ui/customer.mjs`, `base/ui/today.mjs` (`paneShell`), `base/ui/frame.mjs`, `base/ui/style.css`, `test/ui-customers.test.mjs`, `test/ui-pane.test.mjs`

**Produces:**

```js
paneShell({ tool, name, time, href, before, after }, inside = '')   // today.mjs. before and after are addresses, or ''
nearHtml(before, after)                                     // the two buttons Previous and Next
rowHtml(c, { brand, now, current })                         // customers.mjs: name, area and last thing, status, next step and its tool's face
drawCustomer(box, data, ctx)                                // customer.mjs: fills the details
```

- [x] **Step 1: Tests.** In `ui-customers`: a row has the words of the next step, "Late", the face of its tool, and no face without a next step; a hostile name stays text; the open row is `aria-current`; the page of a customer has one `h2` and no `h1`; an answer that comes too late changes nothing. In `ui-pane`, on the real app: a click opens the customer at 540 px with the cursor on the `h2`, the list keeps its place; the full page shows two columns and 540 px shows one; typing in the list's box keeps the customer open and changes Next; Esc in that box does nothing; a customer who is gone says so.
- [x] **Step 2: Run.** Expected: FAIL.
- [x] **Step 3: Write it.** `.cust` is the container its parts look at. The table becomes rows of the same kind as in every list.
- [x] **Step 4: Run** `node --test test/ui-*.test.mjs test/*-screen.test.mjs`. Expected: PASS.
- [x] **Step 5: Commit** "Open a customer beside the list".

### Task 4: The files that say how it is

- [x] DESIGN.md (Customers is no longer full width; tiles; Done today), PRODUCT.md where it describes Today and one customer, README where it says how to use them, the moving plan.
- [x] **Commit** "Write down Today and Customers".

## Before the pull request

- [ ] All tests in two halves, and the scoring check: no failure.
- [ ] In the browser: "Before a screen is finished" in DESIGN.md for Today, Customers and one customer.
- [ ] One fresh reviewer (Opus) on the whole branch. What is important gets fixed with a test that failed first.
