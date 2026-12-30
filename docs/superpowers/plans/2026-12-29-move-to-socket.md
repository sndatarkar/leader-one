# Socket in one week

> **For Claude:** this is the map. When a step starts, write its own task list with superpowers:writing-plans in this folder, then build it with superpowers:subagent-driven-development
> or superpowers:executing-plans. One step is one pull request. Tick it here when it is merged. **Read the tool's design first. It has the details; this file has the order.**

**Goal:** all ten tools working in Socket by Monday 4 January 2027, two a day, with the business running all the way through.
**Rules:** [PRODUCT.md](../../../PRODUCT.md), [ARCHITECTURE.md](../../../ARCHITECTURE.md), [DESIGN.md](../../../DESIGN.md), [CLAUDE.md](../../../CLAUDE.md)

Status: **the owner decided the week on 29 December 2026,** instead of eleven weeks with a four-week test for Listener. The order of the days is **(my call)**. The owner approved the plan and all the designs the same day.

## The week

| Day | Built | Its details |
|---|---|---|
| **Tue 29 Dec** | Every design written. Steps 2 and 3: numbered changes, plug-ins | This file, [step 2](2026-12-29-step-2-numbered-changes.md) and [step 3](2026-12-29-step-3-base-and-name.md) |
| **Wed 30 Dec** | **The base:** customers, brands, the new frame | Steps 4 and 5 below |
| **Wed 30 Dec** | The owner changed the pace: the ten tools in two days instead of five. **Poster**, **Caller**, **Mailer**, **Maker**, **Leader**, **Prospector**, and then **Reporter**, **Listener**, **Quoter**, **Reminder**, one at a time, each with its own review and pull request | [Old tools](../specs/2026-12-29-old-tools-design.md), [Caller](../specs/2026-12-29-caller-design.md), [Maker](../specs/2026-12-29-maker-design.md), [Reporter](../specs/2026-12-29-reporter-design.md), [Listener](../specs/2026-12-29-listener-design.md), [Quoter](../specs/2026-12-29-quoter-design.md), [Reminder](../specs/2026-12-29-reminder-design.md) |
| **Then** | The whole thing once, from a find to a report, on the practice app. One backup and one restart after it | Step 16 below |

**Why this order.** Poster first, because it is a real tool we know well and touches no customer: if the base is wrong, we see it. Caller beside it is the first new tool.
Mailer before Maker, Quoter and Reporter, because they send through it. Leader before Reporter, because Reporter uses its Google and website checks. Reminder on the last day, because it watches the other nine.

**"Built" means** its "Finished when" list is done on the practice database, all tests pass, and it is merged. Trying it on real work comes in the days after. No plan can squeeze that into a day.

## What the week doesn't change

The dates moved. These didn't:

1. Nothing reaches a customer without an approval, twice, or after Never contact. Each is refused by the database, with a test that tries it in SQL.
2. The live app is restarted only when the owner says yes. A checked backup is made first.
3. Old screens stay at `/old`, and old tables stay, until the new ones have been used for two weeks.
4. No real quote before an accountant has seen one. No cold calls before a permitted way to call is confirmed.
5. **If a day isn't finished, the next day starts with it.** The date moves, the test doesn't.

## How a day goes

| When | What | Owner |
|---|---|---|
| Morning | Two sessions, one tool each, each in its own worktree and branch from `master` | |
| Midday | Screens on the practice app | 10 minutes: look at both |
| Afternoon | All tests, a fresh review of each change, then both tried by mouse and keyboard | |
| Evening | Two pull requests. After both are merged: backup, one restart, quit and reopen the Claude app, a short check | 20 minutes: merge, say yes to the restart, try both once |

- **Two sessions never change the same file.** A tool's session touches only `tools/<id>/`, its tests and its own docs. The session named first in the table owns everything both need that day: `base/`, `server.mjs`, `claude-connector.mjs`, the restore, `.gitignore` and the README. It **merges first**. The second takes it in and only then adds its own lines there.
- If a tool needs something in the base that isn't in ARCHITECTURE.md, add it there first, in one line.
- Database, money, tax, sign-in, access and sending are built by Opus. Screens and moving files can go to Sonnet, wide searches to Haiku.
- Practice is `npm run try`. Never a copy of `leads.db`.

## If we fall behind

Leave out in this order, and say so: Leader's extra views in the new look (they work at `/old`), Prospector's settings in the new look, five looks in Maker become three, "Our week" in Reporter, Papertrail's door (Quoter works by hand without it).
**Never leave out:** a test for sending, blocking, access or money.

## What the owner gives, and by when

| By | What |
|---|---|
| **Tonight, 29 Dec** | Merge this plan. Steps 2 and 3 are merged |
| Thu 31 Dec, morning | The standard opening line and WhatsApp message for Caller, or a yes to the ones we suggest |
| Fri 1 Jan, morning | 10 minutes to judge Maker's five looks |
| **Sat 2 Jan, evening** | For Quoter: correct company details, price list with tax rates and codes, words for the terms, Papertrail's address. The list is in [its design](../specs/2026-12-29-quoter-design.md#the-owner-must-give-before-saturday-evening) |
| Each evening | Merge, and yes to the restart |

---

## Done

- [x] **Step 0.** Ready: Poster's pull requests merged, rules and designs in the repository
- [x] **Step 1.** `npm run try` and `npm run restore`, spreadsheet reader and fonts inside the app
- [x] **Step 2.** [Numbered database changes](2026-12-29-step-2-numbered-changes.md)
- [x] **Step 3.** [Plug-ins and one name](2026-12-29-step-3-base-and-name.md)

## Wednesday: the base

Two pull requests, in this order. **Still the biggest day of the week,** although step 3 was built a day early. The frame can be drawn beside step 4, because ARCHITECTURE.md already says what it gets.

### Step 4. Customers and brands, once

How it was built: [its own plan](2026-12-29-step-4-customers-and-brands.md).

- [x] Every table under "Shared tables" in ARCHITECTURE.md, except `emails_out`, which comes on Friday. **They can hold what all ten tools need from the first day,** because SQLite can't loosen a rule later without copying the table
- [x] The calls under "What the base gives a tool" that need no email, Google or browser. Today `base/base.mjs` has only `now()` and `together()`
- [x] A change to `tool_access` from step 3: `on INTEGER NOT NULL DEFAULT 1`, and `isNamed` checks it. Taking Prospector away still deletes the line, so an older version stays safe. `restored` joins the parts `base/tools.mjs` accepts
- [x] `base.busy`, one lock for heavy work. `server.mjs` takes it while a search runs, until Leader moves
- [x] `allTools()`, used by the app, the restore, `reset-password` and the tests
- [x] Settings `owner.email`
- [x] `restored(db)` in a tool's description, called by `npm run restore`, with a test over every tool that has an approval
- [x] `outreach/dnc.mjs` moves to the base with its table unchanged
- [x] Two brands, filled from what is in the code today. Their prices stay empty until the owner gives them
- [x] Fill the customers. Only businesses someone has worked on: a status other than "Not contacted", a note, an email, a reply, or "Fits" in Prospector. Other finds stay in Leader
- [x] Two entries become one only on exactly one match. Several matches wait in a list for the owner
- [x] The fill runs at every start and adds only what is missing, so work done in an old screen or an older version is caught
- [x] **One status.** `setStatus` also writes Leader's old column, which Mailer reads until Friday. The four old places that change that column (the Leads screen, sending, the inbox, replies) go through the base
- [x] `stopEmails` works in Mailer from now on
- [x] A customer added by hand also gets a row in Leader's old table while something still reads it
- [x] When Prospector deletes someone, by hand or after six months, their copies in the base go in the same step
- [x] Past emails and replies are shown on a customer's page through `history()`, without copying them
- [x] Becoming a client saves the first numbers we know: rating, reviews and website, each with its date. Clients we already have get no `client` line in the history
- [x] Privacy test: a person without Prospector access can't find its people through Search, history, Today or export

**Done when** the numbers match on both sides, a blocked person is refused by the database itself, and marking someone Lost in either place stops their emails.

### Step 5. [The new frame](2026-12-29-step-5-new-frame.md)

- [x] `base/ui/`: menu, Today, Customers, one customer, Search, Settings, first-time setup, light and dark, as in the prototype. Ten tools fit at 1366 × 700
- [x] The old page moves to `/old`. Every old tool opens there from the new menu until its own day, with a way back. Its jobs for Today come from a `today(user)` in `base/old-today.mjs`, because a folder in `tools/` may not load the old files
- [x] An old address such as `/#leads` opens the right screen
- [x] The list of possible doubles, for the owner to decide
- [x] Settings gets People, Never contact, Backup with the list of backups and the command to restore one (it can't run while the app is open), Brands, and Tools
- [x] A tool that isn't built yet is not in the menu. Its steps are saved as plain reminders

**Done when** the prototype's tasks 2 and 4 work on the practice app, every old screen still opens, and the owner has checked ten real customers by eye after the restart.

**If Wednesday isn't finished in the evening,** Thursday finishes it and every tool moves by the same amount. A tool on a half-finished base costs more than a day.

## Thursday to Monday: two tools a day

Each design has the abilities, tables, routes, tests and "Finished when". Here is only what is shared between tools.

| Step | Tool | Work in the base that day |
|---|---|---|
| 6 | **Poster** | `base/text.mjs` with `hidePeople` (there were no checks for pushy words to move: Caller makes them), `base/site.mjs` (reads a website as text), `base/policy.mjs` (calling and sending days, hours, mobile numbers). Caller needs the last one the same day, so **these go first, before noon** |
| 7 | **Caller** | None. If it needs something, the base is wrong: fix it there |
| 8 | **Mailer** | `base/email/` and `emails_out`, `toOwner`, one mailbox for each brand, one reader. How a business is described to Claude |
| 9 | **Maker** | `base/browser.mjs`: pictures and PDF. **The one exception to "only the first session works in the base":** nobody else touches this file |
| 10 | **Leader** | `base/look.mjs`: Google and website checks for one customer. `extract` and `fetchText` leave `server.mjs`, before Prospector starts |
| 11 | **Prospector** | `base/email/boxes.mjs`: one sender for two mailboxes, each with its own pause, limits and inbox |
| 12 | **Quoter** | Prices in Settings, Brands. Its own pull request in Papertrail, **merged first** |
| 13 | **Reporter** | None. It uses `base.look`, `base.numbers` and `base.browser` |
| 14 | **Reminder** | `base.health()` |
| 15 | **Listener** | None. The idea step has been in the base since Wednesday. **For step 17:** the key of a link to X is `x:<the post's number>`, whichever name is in the link, so a post added by hand is never offered again |

- [x] 6 Poster  - [x] 7 Caller  - [x] 8 Mailer  - [x] 9 Maker  - [x] 10 Leader  - [x] 11 Prospector  - [x] 12 Quoter  - [x] 13 Reporter  - [x] 14 Reminder  - [x] 15 Listener

### Step 16. The whole thing once, Monday afternoon

On the practice app, by hand, with invented customers:

- [x] A find is kept, gets an email, replies, is called, gets a sample and a quote, says yes, and gets a report. **Nothing is typed twice**
- [x] The same customer presses Never contact at each of those points. Every open job goes, in every tool
- [x] An online question gets a reply and becomes an idea in Poster
- [x] The evening message says exactly what Today says
- [x] Each tool is switched off, one at a time. The other nine work
- [x] The app is stopped in the middle of an email, a post and a quote. Nothing leaves twice
- [x] A backup from Friday is restored. Nothing is sent

Done on 30 December. `test/journey.test.mjs` walks the first, second, fourth and fifth line each time the tests run. The last two are in the tests of email, Poster, Quoter and the restore. By hand, on the practice app: a find up to the filled-in quote, Never contact, the idea for Poster, and what a team member sees. No real email or X post was part of it.

## The two weeks after

Not building, but using. 5 to 18 January: each tool on real work, faults fixed worst first, and the checklist in CLAUDE.md finished for each. Then the old screens, old fonts and unused files go, in one pull request, after a backup.
"28 Days, 28 Websites" starts on 1 February with every tool already used for four weeks.

### The new look

[Its design](../specs/2026-12-30-new-look-design.md) was approved by the owner on 30 December 2026. Four steps, one pull request each.

- [x] 1. [Addresses](2026-12-30-new-look-1-addresses.md): `/mailer/sent` in place of `/#mailer/sent`
- [x] 2. [The frame](2026-12-30-new-look-2-frame.md): the menu, the band and the details
- [x] 3. [Today and Customers](2026-12-30-new-look-3-today.md)
- [ ] 4. [The effects, and the things on a tool's own pages](2026-12-30-new-look-4-life.md)

## Tuesday 19 January: step 17, Listener looks on X itself

[Its design](../specs/2026-12-29-listener-x-design.md) was approved by the owner on 29 December 2026. One pull request. Its task list is written that morning, because the files it changes don't exist before 4 January.

- [ ] **Before any code:** a person types each topic and each competitor into X's own search, and the owner approves the accounts. They are typed into Settings, never into this repository
- [ ] **First the X connection moves from Poster to the base,** with nothing else changed. Poster's tests pass with only their import lines changed, and nobody signs in again. Opus does this part
- [ ] ARCHITECTURE.md gets its lines: `base.x.read`, the money kept for posts, the two switches, and what a restore carries over
- [ ] Then Listener: its new columns and the quiet list, the two looks a day, the rules and the voice for X, **Reply on X**, and Claude's two actions
- [ ] The restore carries over the quiet list and the numbers of X posts, and leaves reading off
- [ ] After the restart: a post goes out as before, and one real look costs what the design says. **The owner is asked before the scheduled task is made and before reading is switched on**

**Done when** the design's "Finished when" list is done. **Going back:** the version before still finds the sign-in and the costs where they are today, so neither moves to another table or setting.

## What survives, and how

| | How it is kept safe |
|---|---|
| **All data** | Same `leads.db`. Steps only add tables and columns. Nothing old is deleted during the week |
| **Backups** | Same files, folder and second copy. An extra checked backup before every database change |
| **The Claude connection** | Same file, same name `leader-one`, same 13 actions. A test compares the list with today's |
| **Scheduled tasks** | `poster-round`, `poster-week` and `poster-check` call those actions by name, so they need no change. **After every restart, quit the Claude app fully and open it again** |
| **Start files** | Same folder, `server.mjs`, `start.cmd`, shortcut and port. Only the words on the window change |
| **Sign-ins** | Same people, passwords and sessions |
| **Tests** | All pass before and after every step. A test is changed only when a file moved, never to make a step pass |

**Going back:** put the version before the step back and restart. Because steps only add, the old version still reads the newer file, and nothing typed since is lost.
That holds only if both versions agree on three things until the old screens go, so every step keeps them: **what was sent** by Mailer and Prospector stays in today's tables, **a customer's status** is also written
to Leader's old column, and **who may open Prospector** is also kept in its old place.
An older version doesn't know `emails_out`, so it sends nothing from it. Samples, quotes and reports wait, and after a day they go back to a person. `stopEmails` also skips what waits in `messages`, so an older version doesn't write to someone who said "not now".

**A backup is something else.** It is restored only if data itself is damaged, and only with `npm run restore`.

> **Never copy a backup over `leads.db` by hand.** It still has emails and posts marked as approved that have left since, and the app would send them again. `npm run restore` makes it safe first.
> **Every tool with something approved or waiting has `restored(db)`** in its `tool.mjs`: Poster on Thursday, Mailer and Maker on Friday, Prospector on Saturday, Quoter and Reporter on Sunday, Listener and Reminder on Monday. `emails_out` is the base's own part.

## Where each old screen goes

| Today | In Socket |
|---|---|
| Dashboard | Today, and Leader's page. Backups go to Settings |
| Leads | Leader. The ones someone works on are also in Customers |
| Search Google Maps | Leader, "Find businesses" |
| Backlinks and saved lists | Leader, "Bring a list". **Changed:** it was Prospector, but then an owner without its permission would lose it |
| Import websites | Prospector, "Bring a list" |
| Emails, Replies | Mailer, and the waiting ones in Today |
| Email settings, Poster settings, Prospects settings | Settings |
| Calendar, Poster's Results | Poster |
| Review websites, Prospect emails | Prospector |
| People | Settings |

## What is most likely to go wrong

Each step's own plan adds a test for the ones that touch it.

| What | What must happen |
|---|---|
| Wednesday is too big for a day | It takes Thursday too. Everything moves by a day |
| Two sessions change the same file | Only the first session of the day works in `base/`, and it merges first |
| The app starts while an old Claude connector is still open | Neither harms the data. From step 2 on, the old one says to restart the Claude app |
| The PC sleeps or loses power halfway through a database change or an email | The change is undone. The email is checked, never blindly sent again |
| An old backup is restored after emails went out | Everything approved is a draft again and every sender is paused, so nobody gets the same email twice |
| Someone is marked Lost on the new page while Mailer has a follow-up waiting | It isn't sent |
| Two branches of one business share a phone number | They stay two customers until a person decides |
| A team member searches for someone only Prospector knows | Nothing is found, and nothing hints that someone was hidden |
| A fault is found late in a tool already merged | It is fixed before the next tool starts, if it touches sending, blocking, access or money. Otherwise it goes on the list for the week after |

## Next

The owner merges this plan. Then step 4 gets its detailed task list, on Wednesday morning.
