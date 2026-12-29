# Step 4: customers and brands, once

> **For Claude:** built in one session with superpowers:executing-plans, test first. Tick as you go. All of it stays on Opus: it is database, access and blocking work.

**Goal:** one list of customers, two brands and one Never contact list, which every tool asks instead of keeping its own.
**Spec:** step 4 of the [moving plan](2026-12-29-move-to-socket.md), and "What the base gives a tool" and "Shared tables" in [ARCHITECTURE.md](../../../ARCHITECTURE.md).
**What the owner sees:** no new screen. Three things work differently: a business marked Lost for a brand gets no more emails from that brand, someone on Never contact is refused by the database itself, and a business that writes again after "Lost" becomes "Replied" by itself.

## Decisions the rules leave open (my call)

- **Brands** are numbers: 1 is Rajmudra Media, 2 is Meeticulous.
- **What came from Prospector stays in a customer entry of its own.** When Leader knows the same business, the two entries are joined. A person without access sees only Leader's half, and deleting someone in Prospector deletes only Prospector's half. Nothing has to be sorted out line by line.
- **Whoever reads has to say who they are.** `get`, `of`, `open`, `find` and `count` take the user. `null` is the app itself. Leaving it out is an error, so a forgotten check shows nothing instead of everything.
- **Two different Google places never become one by themselves,** also when they share a phone or a website. That is how branches look.
- **An email that waits makes a customer once it is approved,** not while it is only a draft by Claude.
- **`setStatus` writes the history line** for `interested`, `client` and `lost`. No tool writes those three itself.
- **The old Leads screen may still set a status backwards,** because people correct mistakes there. That also takes the wrong line out of the history. New screens use Undo.
- **A promised time wins over a day.** If a step without a time is open and someone promises one, the promise is kept.
- **"Email bounced" no longer blocks the whole website** in Prospector. It stops that address.
- **The fill runs at every start and every minute.** So a change made in an old screen is in the shared list within a minute, without touching the old code in twenty places.

## Files

| New | Holds |
|---|---|
| `base/customers.mjs` | Adding, reading, finding, changing, joining, status, stopping emails |
| `base/dnc.mjs` | Moved from `outreach/`, with `has`, `block` and `allow` |
| `base/history.mjs`, `base/next.mjs`, `base/numbers.mjs`, `base/brands.mjs`, `base/undo.mjs`, `base/busy.mjs`, `base/text.mjs` | One call group each |
| `base/old-work.mjs` | Everything that reads or writes the old tools' tables: the fill, old emails and replies, Leader's old column. It goes away when they have moved |

## Task 1. The tables

- [x] Change 2 of the base, with its guards. On every older layout, with data in it, nothing is lost
- [x] Each guard tried directly in SQL: a step for a blocked customer, a new block, a rewritten history line, two entries for one Google place

## Task 2. Customers, brands and one status

- [x] `customers` and `brands`, as in ARCHITECTURE.md
- [x] `find(text, user)`, `same(user)`, `join`, `apart` and `separate`, for Search and for the list of customers that may be the same
- [x] The four old places that change a status go through `setStatus`

## Task 3. History, next steps, numbers, Undo, today and the lock

- [x] As in ARCHITECTURE.md. Undo puts back exactly what was there, or says why it can't

## Task 4. The fill, deleting and restoring

- [x] Only businesses someone has worked on. Running it twice changes nothing
- [x] What Prospector deletes is deleted here in the same step
- [x] `restored(db)` and `allTools()`. The restore takes over who was blocked since

## Checks before the pull request

- [x] All tests, and the scoring check
- [x] In a browser, on the practice app: marking Lost, a note, Never contact, and Prospector's list
- [x] Privacy: someone without Prospector finds nothing in find, history, Today or the export
- [ ] A fresh review of the change

## Left for the step that needs it

New screens (step 5), `emails_out` and `base.email` (Friday), pictures (Friday), `base.look` (Saturday), `base.health` (Monday). Until Friday, Mailer still writes to the address in Leader's table.
