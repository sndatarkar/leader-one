# Reminder: nothing waits because nobody noticed

Status: **approved by the owner on 29 December 2026.** To be built on Monday 4 January ([the week](../plans/2026-12-29-move-to-socket.md)).
The look follows the [prototype](../../design/socket/prototype.html), which the owner accepted. Lines marked **(my call)** were not stated by the owner.

**Its one job:** one message each evening that says what needs the owner, and what is broken.
**It has failed if** it is long enough to be ignored, says "all fine" when it couldn't look, or sends anything to a customer.

## The message

```
Subject: Socket needs you: 4 things

Late: 1 call.
Waiting for your approval: 3 posts, 1 quote. Two posts run out tonight.
Tomorrow: 2 calls. A quote for Example Academy runs out on Friday.
Not working: Google Maps search. Open Docker.
Working: email, X, backup.
```

- **Every evening at 18:30.** A shorter one **at 9:00, only if** something is due before noon **(my call)**.
- Nothing to do: one line, "Nothing waits for you."
- At most 12 lines. More than three of a kind are counted, not listed.
- Business names only. No phone number, email address, price, customer's words or link. A name that came only from Prospector is shown as "a person in Prospector".
- The same fault is told once a day, and "working again" once.
- **"Couldn't look" is never "fine".** If a check failed, the message says so.
- If the PC was off at 18:30, it goes when the PC is back, until 23:00. After that it is skipped **(my call)**. No message at all is also a sign.

## The screen

What is late on the left, tonight's message on the right, exactly as it will be sent, with the time and **Send me one now**. Asleep when nothing waits.

## How it is built

| | Trade-off |
|---|---|
| **A. An email through the brand's own mailbox (chosen)** | Already works, and the phone already shows it. Free |
| B. WhatsApp | Seen sooner, but the official way costs money and needs a business account |
| C. A Windows message | Free, but seen only at the PC, where Today already says it |

Folder `tools/reminder/`: `group: 'keep'`, `access: 'owner'`, `needs: ['mailbox']`, `takes: []`.

It asks the base, never a tool. "Tomorrow" comes from the due days of the same jobs:

| | Gives |
|---|---|
| `base.today(user)` | Every open job from every tool, as the owner sees Today |
| `base.health()` | For each connection and background job: `{ name, state: 'works' / 'broken' / 'not checked', since, why, fix }`. Mailboxes, X, community, Papertrail, browser, Docker, last good backup, free space on the disk, approved things that didn't leave |
| `base.email.toOwner({ subject, text })` | Sends to the setting `owner.email`, and to nobody else. It needs no approval. It works while sending is paused, in test mode, and when the mailbox can't be read |

| Table | Columns |
|---|---|
| `reminder_messages` | day, kind (`evening`, `morning`), text, state, sent_at. **One for each day and kind, refused by the database** |
| `reminder_faults` | name, told_on, fixed_told_on |

**Routes** (under `/api/reminder`), all for the owner. The address starts as today's address for tests: `GET /message`, `POST /send-now`, `GET /settings`, `POST /settings` (times, days, on or off, what to watch).
**Jobs:** `message`, every minute. **Claude's actions:** none.

"Sending" is saved first. If the answer is lost, it isn't sent again: a missing message is better than five.

## Not in this version

WhatsApp, messages for team members, approving from the phone.

## Finished when

1. The message matches Today for a made-up day with something from all ten tools in it.
2. Closing Docker on purpose is told once, and once more when it works again.
3. Starting the app three times at 18:30 sends one message.
4. No phone number, address or price is in it, tried with names and notes that contain them.
5. The checklist in [CLAUDE.md](../../../CLAUDE.md) is done.
