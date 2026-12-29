# Moving today's app into Socket

> **For Claude:** this is the map, not the task list. When a step starts, write its own detailed plan with superpowers:writing-plans, in this folder,
> then build it with superpowers:subagent-driven-development or superpowers:executing-plans. One step is one pull request. Tick it here when it is merged.

**Goal:** turn Leader-One into Socket one small step at a time, with the business running all the way through.
**How:** build the shared base beside the old code, plug tools into it one by one, and remove an old part only after its replacement has been used.
**Rules:** [PRODUCT.md](../../../PRODUCT.md), [ARCHITECTURE.md](../../../ARCHITECTURE.md), [DESIGN.md](../../../DESIGN.md), [CLAUDE.md](../../../CLAUDE.md)

Status: **approved by the owner on 29 December 2026.** Nothing here is built. Dates are **(my call)** and assume the owner can merge and try things twice a week.

## Which tool goes first

**Poster moves first. Caller is the first new tool.**

| | Poster first (recommended) | Caller first | Leader or Mailer first |
|---|---|---|---|
| Tests the base with | A real tool: screens, settings, two roles, background jobs, approvals and Claude | A tool nobody has used yet | The most shared code |
| If the base is wrong | We see it at once, because we know how Poster should behave. No customer is touched | We can't tell if Caller or the base is wrong | Real customers or real email are at risk |
| Tangled with other tools | Hardly: it borrows two small helpers | Needs customers, blocking and Mailer | Used by everything |

Caller waits two weeks for this. In return, Caller, Maker, Quoter, Reporter and Reminder each become one folder.

## Dates

| Week | What | You get |
|---|---|---|
| 29 Dec to 2 Jan | Step 0 | Everything merged and safe to start |
| 4 to 9 Jan | Steps 1 to 4 | Nothing looks different. Poster runs on the new base |
| 11 to 16 Jan | Steps 5 to 7 | The new look, Today, Search and one page for each customer |
| 18 to 23 Jan | Step 8 | **Caller** |
| 25 to 30 Jan | Steps 9 and 10 | One email sender, and **Maker**. 26 January is a holiday |
| 1 to 6 Feb | Step 11 | **Quoter** |
| 8 to 13 Feb | Step 12 | **Reporter** |
| 15 to 20 Feb | Step 13 | **Reminder** |
| 22 Feb to 13 Mar | Steps 14 to 16 | Mailer, Leader and Prospector in the new look. The old page is gone |

The first plan had Caller on 4 January. This one is two weeks later for Caller, Maker and Quoter.

- **Maker is still ready before February's "28 Days, 28 Websites".** Quoter is not: until 6 February, quotes are made in Papertrail by hand.
- **Reporter needs a "before" picture** of each new client, which can't be taken later. So step 5 saves it from the day someone becomes a client.

## What survives, and how

| | How it is kept safe |
|---|---|
| **All data** | Same `leads.db`. Steps only add tables and columns. Nothing old is deleted before step 16 |
| **Backups** | Same files, folder and second copy. An extra checked backup before every database change |
| **The Claude connection** | Same file, same name `leader-one`, same 13 actions. A test compares the list with today's |
| **Scheduled tasks** | `poster-round`, `poster-week` and `poster-check` call those actions by name, so they need no change. **After every step, quit the Claude app fully and open it again** |
| **Start files** | Same folder, `server.mjs`, `start.cmd`, shortcut and port. Only the words on the window change |
| **Sign-ins** | Same people, passwords and sessions |
| **Bookmarks** | An old address such as `/#leads` still opens the right screen |
| **Tests** | All pass before and after every step. A test is changed only when a file moved, never to make a step pass |

**Going back:** put the version before the step back and restart. Because steps only add, the old version still reads the newer file, and nothing typed since is lost.
That holds only if both versions agree on three things until step 16, so every step keeps them: **what was sent** stays in today's tables, **a customer's status** is also written to
Leader's old column, and **who may open Prospects** is also kept in its old place.

**A backup is something else.** It is restored only if data itself is damaged, and only the way step 1 builds.

> **Careful until step 1 is done:** the way in today's README can send things twice. A restored copy still has emails and posts marked as approved that have left since, and the app can send them again soon after it starts.
> Ask Claude before restoring anything.

---

## Step 0. Ready

Today's tests, run on 29 December: 592, of which 589 pass, 2 are skipped and **1 fails**. The failing one also reads old copies of the app inside `.worktrees/`. The app itself is fine.

- [x] Owner: say yes to these files
- [ ] Owner: merge [sndatarkar/leader-one#54](https://github.com/sndatarkar/leader-one/pull/54), then [#55](https://github.com/sndatarkar/leader-one/pull/55), then [#56](https://github.com/sndatarkar/leader-one/pull/56).
      55 and 56 are built on the one before. Change each one's base to `master` before merging it, or it lands in the wrong branch
- [x] Skip `.worktrees` in `test/outreach-retired.test.mjs`. Leave the old copies themselves alone
- [x] Add exact lines to `.gitignore` for `docs/design/socket/kit.html`, `prototype.html` and `screens.html`. **Without them, the design would be left out of the repository without a word**
- [x] Put the warning about restoring a backup in the README
- [x] Commit the rules, designs and plans

**Done when** all tests pass on `master`, and a fresh copy of the repository contains the prototype.

## Step 1. A safe place to try things, and a safe way back

- [ ] `npm run try`: starts the app on an empty database with invented customers, on another port, with email, website checks and keys off. It reuses `test/helpers/server.mjs`
- [ ] `npm run restore`: with the app stopped, puts a backup in place and keeps the damaged file. Everything approved or waiting becomes a draft, and all four senders (both mailboxes, X, the community) are paused, before the app can start
- [ ] Keep the spreadsheet reader inside the app, in a version with the two known security problems fixed (0.20.2 or later). **Problem solved:** today it comes from the internet, in a faulty version
- [ ] Keep the two new fonts inside the app, with their licence. Owner says yes to these three downloads first

**Done when** a restored backup with an approved email and post in it sends nothing, importing a spreadsheet works with the internet off, and the live app is untouched by `npm run try`.

## Step 2. Numbered database changes

- [ ] `base/changes.mjs`. Today's start-up routines become change 1 of Leader, Mailer, Poster and Prospector, together with the backlinks table that `server.mjs` makes
- [ ] Split off what must happen **every** time the file is opened, by the app, the connector and `reset-password`: waiting for the other program, links between tables, and overwriting deleted details
- [ ] Two of the routines copy an old table inside their own "all or nothing". Fit them into the new one, and test with databases old enough to need it
- [ ] A backup before the first new change. A change runs completely or not at all
- [ ] The Claude connector stops changing the database. It compares its version with the running app and says in plain words what to restart

**Problem solved:** the app and the connector both change the database today, so an old copy of one can disturb the other.
**Done when** a database from before Prospects, one from today and an empty one all end up the same, and a change that breaks halfway leaves nothing behind.

## Step 3. The base, and one name

- [ ] `base/name.mjs`, used for every place a person sees the name. The names that CLAUDE.md says to keep are not touched
- [ ] `base/tools.mjs`: finds, checks and loads `tools/*/tool.mjs`, with routes, access, jobs, Claude actions and the off switch
- [ ] `tool_access`. Today's Prospects permission becomes its first use, with the same people. Changes are written in both places
- [ ] One test that runs over every tool folder and checks the rules in ARCHITECTURE.md

**Done when** a made-up tool in a test folder works, a broken one doesn't stop the others, and a switched-off one can't be reached.

## Step 4. Poster plugs in

- [ ] Move `poster/` to `tools/poster/` and give it a `tool.mjs`. Its screens stay the old ones for now
- [ ] Its text helpers and website reader move to the base
- [ ] `/x-callback` stays in `server.mjs`. Test **Connect** with the pretend X in `test/helpers`, because a broken sign-in would show only weeks later
- [ ] The two brands' names, rules and accounts move from the code into settings, filled from what is there today

**Done when** the owner sees no difference for two days, with real rounds, checks and posts, hands-off mode included.

## Step 5. Customers, once

- [ ] `customers`, `customer_contacts`, `customer_brands`, `history`, `next_actions`, `brands`, and their files in `base/`. `outreach/dnc.mjs` moves there with its table unchanged
- [ ] Fill them. Only businesses that someone has worked on become customers: a status other than "Not contacted", a note, an email, a reply, or "Fits" in Prospector. Other finds stay in Leader
- [ ] Two entries become one only on exactly one match. Several matches wait in a list for the owner
- [ ] The fill runs at every start and adds only what is missing, so work done in an old screen, or while an older version ran, is caught
- [ ] **One status.** `setStatus` also writes Leader's old column, which Mailer reads. The four old places that change that column (the Leads screen, sending, the inbox, replies) go through the base, so "Won" there saves the first numbers too
- [ ] `stopEmails` works in Mailer from now on
- [ ] A customer added by hand also gets a row in Leader's old table, until step 15. Without it, Mailer can't write to them
- [ ] When Prospector deletes someone's details, by hand or after six months, its copies in the base go in the same step
- [ ] Mailer and Prospector add their past emails and replies to the page through `history()`, without copying them
- [ ] Becoming a client saves the first numbers: rating, reviews and website, each with its date
- [ ] Privacy test: a person without Prospector access can't find its people through Search, history, Today or export

**Done when** the numbers match on both sides, a blocked person is refused by the database itself, and marking someone Lost in either place stops their emails. Nothing looks different yet.

## Step 6. The new frame

- [ ] `base/ui/`: menu, Today, Customers, one customer, Search, Settings, first-time setup, light and dark, as in the prototype
- [ ] The old page moves to `/old`. Leader, Mailer and Prospector open there from the new menu, with a way back. Each gets a small `tool.mjs` with its jobs for Today
- [ ] The list of possible doubles, for the owner to decide
- [ ] Settings gets **Restore a backup**, which does what step 1 built
- [ ] Tools that aren't built yet are not in the menu. Their steps are saved as plain reminders

**Done when** the owner has checked ten customers by eye and done the prototype's tasks 2 and 4 on real ones, and every old screen still opens.

## Step 7. Poster in the new look

- [ ] Its calendar, results and settings in the new look, with the same abilities as today. The calendar stays, because it works

**Done when** the owner has used it for a week and nothing is missing. Then its old screens go. **This proves the base. If something in the rules was wrong, correct the rule files now, before Caller.**

## Step 8. Caller

Follow [Caller's design](../specs/2026-12-29-caller-design.md), once the owner approves it. The first new tool, and the test of the checklist in CLAUDE.md.

- [ ] When someone answers Mailer, a person sees the next steps with **Call** in green. Nobody is put on the call list by itself
- [ ] **Write email** works for someone we already wrote to or talked to. Today Mailer refuses them. It is still approved by a person, and there is still only one first email for each address

## Step 9. One email sender

- [ ] Today's two email loops become `base/email/`, with a mailbox for each brand and files attached. Same rules, limits and pauses as today
- [ ] What was sent stays in `messages` and `prospect_outbox`, saved in the same moment as today. Otherwise, going back a version would send it again

**Problem solved:** every email fault is fixed twice today. Maker, Quoter, Reporter and Reminder would each need it too.
**Done when** both mailboxes have sent and received real mail for two days, and pulling the plug halfway never sends anything twice. If it runs late, Maker starts by saving pictures to send by hand.

## Steps 10 to 13. Maker, Quoter, Reporter, Reminder

Their jobs, reasons and daily plans are in the [five-tool plan](2026-12-29-five-tools.md). Each starts with a design the owner approves on Monday.

- [ ] 10 Maker  - [ ] 11 Quoter  - [ ] 12 Reporter  - [ ] 13 Reminder

## Steps 14 to 16. The last three old tools

One tool, one week, one pull request. Each keeps every ability it has today and moves its company names from the code into the brand.

- [ ] 14 **Mailer:** Emails, Replies and its settings. `outreach/reset-password.mjs` keeps working from its old place
- [ ] 15 **Leader:** search, finds, scores and export. "Keep" makes a customer
- [ ] 16 **Prospector:** review, emails, import, backlinks and settings. Then `/old`, old fonts and unused files go, after a backup

## Where each old screen goes

| Today | In Socket |
|---|---|
| Dashboard | Today, and Leader's page. Backups go to Settings |
| Leads | Leader. The ones someone works on are also in Customers |
| Search Google Maps | Leader, "Find businesses" |
| Backlinks and its lists, Import websites | Prospector, "Bring a list" |
| Emails, Replies | Mailer, and the waiting ones in Today |
| Email settings, Poster settings, Prospects settings | Settings |
| Calendar, Poster's Results | Poster |
| Review websites, Prospect emails | Prospector |
| People | Settings |

## What is most likely to go wrong

Each step's own plan adds a test for the ones that touch it.

| What | What must happen |
|---|---|
| The app starts while an old Claude connector is still open | Neither harms the data. From step 2 on, the old one says to restart the Claude app |
| The PC sleeps or loses power halfway through a database change or an email | The change is undone. The email is checked, never blindly sent again |
| An old backup is restored after emails went out | Everything approved is a draft again and every sender is paused, so nobody gets the same email twice |
| Someone is marked Lost on the new page while Mailer has a follow-up waiting | It isn't sent |
| Two branches of one business share a phone number | They stay two customers until a person decides |
| A team member searches for someone only Prospector knows | Nothing is found, and nothing hints that someone was hidden |

## Next

Step 0 is finished. Then step 1 gets its detailed task list.
