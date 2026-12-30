# Step 14: Reminder

Design: [Reminder](../specs/2026-12-29-reminder-design.md), approved by the owner on 29 December 2026.

**Problem it solves:** things wait because nobody looked, and a mailbox or Docker can be broken for days before anyone notices.

## What is built

- [x] `base.health()` in `base/health.mjs`: each mailbox in use, the backup, free space, Chrome, Docker, each tool that couldn't start or whose list can't be read, and each background job that stopped. A tool may add its own rows with `health()`. Poster does, for X and the community. A look that fails is "not checked"
- [x] Two tables: `reminder_messages` (one for each day and kind, refused by the database) and `reminder_faults`
- [x] The message is written down together with its email, so three starts at 18:30 send one
- [x] One screen: the message as it will be sent, **Send me one now**, what is late, and what works. And its part of Settings
- [x] Nothing for Claude

## My calls

- The message counts by the kind of job and never uses a title or a note, because those can hold a customer's words. A name with a number, a link or an amount in it is left out, and that job is only counted
- The reason of a fault stays on the screen. The email has the name and what to do
- The morning message tells no faults, so each is told once a day, in the evening
- Just after a start the mail has not been read yet. The message then waits, for ten minutes at most, instead of saying "not checked"
- Until the owner saves an address, it goes to the one that tests go to

## Not in this version

WhatsApp, messages to the team, and approving from a phone.
