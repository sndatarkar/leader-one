# The new look, step 4: life

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** What you do shows. A row says in one short word what it is, a thing from a tool's own page opens in the details with its own address, and each change is shown by one small movement.

**Problem it solves:** After a yes nothing shows that something happened. The same logo on every row says nothing. In the pages of a tool, such as Sent, a thing opens inside the page, so reload and Back lose it.

**Architecture:** One new file, `base/ui/life.mjs`, holds all movement and knows whether to stay still. `frame.mjs` tells it what was there before a drawing. `today.mjs` opens a thing of a view in the same details as a job. A view that has things says `opens: true`, and then `show(el, ctx, id)` draws one.

**Tech Stack:** plain JavaScript and CSS, the browser's own `element.animate`, `node --test`. No new package.

**Spec:** [the new look](../specs/2026-12-30-new-look-design.md): "Rows", "Effects", "In which order", "Tests".

## Global Constraints

- No database change. Nothing new is sent. Claude's actions stay as they are.
- An address holds the name of a page and a number or a short code. Never a name, a phone number, an email address or a Maps link.
- `mark` has at most 6 letters. No mark: no box. Today and Customers keep the face.
- Only `transform` and `opacity` move, and colour for tints. Curves: `cubic-bezier(.23,1,.32,1)`, and `cubic-bezier(.32,.72,0,1)` for the details.
- Times: page 0.14 s, menu 0.2, details 0.26, tick 0.24, rows, face and next job 0.2, small message 0.22, press 0.14, a reply 1.6 once.
- The tick comes after the app's yes, never at the click. Closed work is gone at once: what slides out is a still copy without ids or names.
- Used by keyboard, or with "Reduce motion": nothing slides, and nothing waits for a movement.
- The look each minute moves nothing, except a reply that came in.
- One `h2` in the details. Invented customers only.

## Review Focus

1. **A second click while the tick is drawn.** Nothing is sent twice, and no other button of that job works. (Task 4)
2. **Undo stands on the screen when a reply comes in.** The reply waits for the next minute; Undo is never pushed away. (Task 5)
3. **Typing in the search of Sent while a mail is open.** The mail stays, the letters stay, and Previous and Next follow the new list. (Task 2)
4. **An address of a thing that is gone, or that this person may not see.** The page stands, and the details say so. (Tasks 2 and 3)
5. **Caller's number keys while the closed call slides out.** They do nothing. (Task 4)

---

### Task 1: A short word on each row

**Files:** `base/ui/parts.mjs` (`row`), `base/ui/today.mjs` (`listHtml`), `base/ui/style.css`, `tools/*/`, their tests, `test/ui-look.test.mjs`

**Produces:** `row({ mark })` gives `<span class="mk">Reply</span>` in place of the face, cut at 6 letters. A job or a row of a tool has `mark`:

| Tool | Mark |
|---|---|
| Mailer | `Reply`; the number of the email: `1st` to `4th`; a step without an email yet `Write`; `Check` when it isn't sure that it left; `Failed` |
| Caller | the promised time without am or pm, `3:00`. A call without a time has none |
| Leader | the score, `82` |
| Prospector | `Reply`, `Read` and `Check`; how many signs were found, `2/3`; the group on all websites, `A`; the number of the email on its emails page |
| Listener | `Look`, `Reply` to write, `Ready`, `Check` for "Did you post it?", `Answer`, and the count of a problem |
| Maker, Reporter | what to do: `Make`, `Look`, `Send`, `Check` |
| Quoter | `Write`, `Look`, `Make`, `Send`, `Ask`, `Money`, `Check` |

Also `Wait` for a team member whose work waits for the owner, and `Failed` for an email that did not go.

- [x] **Step 1: Tests.** `row` shows a mark, escapes it, cuts it at 6, and has no box without one. On a tool's page a row has the mark and no face; on Today the face and no mark. Each tool's test proves its marks.
- [x] **Step 2: Run.** Expected: FAIL. **Step 3: Write it. Step 4: Run.** Expected: PASS.
- [x] **Step 5: Commit** "Give each row a short word".

### Task 2: A thing on a tool's own page has an address

**Files:** `base/ui/address.mjs`, `base/ui/menu.mjs`, `base/ui/today.mjs`, `base/ui/tool.mjs`, `base/ui/frame.mjs`, `test/ui-address.test.mjs`, `test/ui-look.test.mjs`, `test/ui-pane.test.mjs`

**Produces:**

```js
address('mailer', 'sent', 'm12')      // '/mailer/sent/m12': each part is encoded by itself
inView(id, sub)                       // is this the page `id`, or a thing on it? For the menu, the tabs, the title and the board
view.opens: true                      // show(el, ctx, id) draws the thing `id` with one h2. Its rows are links to address(tool, view.id, id)
ctx.instead(at)                       // the address becomes this one without a step in the history and without a drawing: before an action that takes the open thing away
```

- The page stays as it stands when only the thing changes: same boxes, same filters, same place. Previous, Next and the open row follow the rows that stand on the page.
- Close, Esc and Back go to the page, and the cursor to the row.
- [x] **Step 1: Tests.** The address, the menu, the tabs and the title for `/mailer/sent/m12`. In the browser: open, reload, Back, Next, close, a filter while something is open, a thing that is gone.
- [x] **Step 2: Run.** Expected: FAIL. **Step 3: Write it. Step 4: Run.** Expected: PASS.
- [x] **Step 5: Commit** "Open a thing of a tool's own page in the details".

### Task 3: The five tools

**Files:** `tools/leader/{finds,tool,screen}.mjs`, `tools/{prospector,mailer,listener,quoter}/screen.mjs`, their tests

| Page | Address | After an action |
|---|---|---|
| Leader, all finds | `/leader/all/<code>` | Not a fit, or Put back, closes it when it leaves the list |
| Prospector, all websites and emails | `/prospector/all/12`, `/prospector/emails/12` | After Maybe or Not a fit the next one opens |
| Mailer | `/mailer/write/m33`, `/mailer/waiting/o7`, `/mailer/sent/m12`, `/mailer/done/9` | It closes. A business in "To write" has no email yet, so its row is a button that makes the email and goes there |
| Listener, all questions | `/listener/asked/9` | It stays |
| Quoter, all quotes | `/quoter/quotes/4` | A new version opens its job |

- New: `GET /api/leader/find/:code`, for the team, answers as `/finds/:key`. The code is `findCode` of the key.
- The "Back to" buttons, `S.open`, `S.asked`, `S.quote` and `.ld-split` go away.
- [x] **Step 1: Tests.** `/find/:code` gives the find, says "Can't find that business" for another code and for `customer:`; a team member may. No address holds a name. Each `show(el, ctx, id)` draws one `h2`.
- [x] **Step 2: Run.** Expected: FAIL. **Step 3: Write it. Step 4: Run.** Expected: PASS.
- [x] **Step 5: Commit** "Give finds, websites, emails, questions and quotes their own address".

### Task 4: The effects

**Files:** create `base/ui/life.mjs`; `base/ui/frame.mjs`, `base/ui/parts.mjs` (`toast`), `base/ui/style.css`, `test/helpers/page.mjs` (reduced motion unless asked), `test/ui-life.test.mjs`

**Produces:**

```js
listen()                        // was the last thing a key or a pointer, and which button was pressed
quiet()                         // true: stay still
before(main)                    // what stood there: the details, the rows with their places, the face
follow(main, was, { other, done })   // moves the new drawing, once, when it stands. other: another page. done: after an action
out(pane, box)                  // a still copy slides out
flip(nav, draw)                 // the pill and the lines of the menu
tick(words)                     // on the green button of the details that was pressed. Resolves when it is drawn
```

- [x] **Step 1: Tests,** in the browser with movement on. A click slides the details in, a key does not, and with reduced motion neither does. The closed details are gone from `#app` at once and their copy has no id. The green button says the app's words before the next job opens, and an error draws no tick. Rows move up after a yes and not at the minute. The small message has its line only with Undo.
- [x] **Step 2: Run.** Expected: FAIL. **Step 3: Write it. Step 4: Run.** Expected: PASS.
- [x] **Step 5: Commit** "Show what changed".

### Task 5: A reply came

**Files:** `base/ui/frame.mjs`, `base/ui/today.mjs` (`newReplies`), `test/ui-look.test.mjs`, `test/ui-life.test.mjs`

**Produces:** `newReplies(jobs, known, brand)`: due jobs of `type: 'reply'` that are not in `known`. `known` is what stood there when the page was opened, plus what was said since. "A reply came", or "2 replies came", with Open. Not while someone types, a question is open, or Undo stands there: then it is said a minute later.

- [x] **Step 1: Tests.** An answer to a test, another brand and a question are out. In the browser: a reply that arrives after opening is said once; one that was there is not.
- [x] **Step 2: Run.** Expected: FAIL. **Step 3: Write it. Step 4: Run.** Expected: PASS.
- [x] **Step 5: Commit** "Say when a reply comes in".

### Task 6: The words

- [x] DESIGN.md (movement, the row, the logo on rows), PRODUCT.md, ARCHITECTURE.md (`mark`, `opens`, `show(el, ctx, id)`, `ctx.instead`, `life.mjs`), README.md, the moving plan.
- [x] Commit "Write down how it moves".

## Before the pull request

- [x] All tests, and the scoring check.
- [x] Looked at in the browser: 1366 × 700 and a phone, light and dark, with Leader, Mailer and Today.
- [x] A fresh reviewer, and what they find is fixed or written down.
