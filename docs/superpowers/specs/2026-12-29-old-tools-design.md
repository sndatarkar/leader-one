# The four old tools in Socket: Poster, Mailer, Leader, Prospector

Status: **approved by the owner on 29 December 2026.** To be moved 31 December to 2 January ([the week](../plans/2026-12-29-move-to-socket.md)).
The look follows the [prototype](../../design/socket/prototype.html), which the owner accepted. Lines marked **(my call)** were not stated by the owner.

These tools work today and hold real data. **The job is to move them and give them the new look, not to improve them.**
Each list below is what the tool can do today, read from the code on 29 December 2026. A line is ticked only after it was tried in the new screen. **Nothing on a list may be lost.** An ability that isn't on a list but is in the code stays too: add it here.

## The same for all four

1. Move the files to `tools/<id>/` and write `tool.mjs`. Rules and tests stay as they are, except for their paths and what the test over all tools refuses: clocks become `base.now()`, timers become `jobs`, and other tools' files become calls to the base. Leader and Prospector have all three today.
   The tool leaves the list in `base/old-tools.mjs` and keeps its change numbers.
2. Old addresses such as `/api/outreach/...` keep working until the old page goes, because `/old` uses them. They call the same functions, so there is one set of rules.
3. Same tables, same data. A new column or table is a new numbered change.
4. Company names, city, voice and addresses move into the brand, filled at the first start from what is in the code today. The code then names no company.
5. Draw the new screen with parts from `base/ui/`. Then go through the list with the mouse, and once more with the keyboard.
6. The old screen stays at `/old` **until the tool has been used for two weeks.** Removing it is not part of the week.
7. Claude's 13 action names stay. A test compares the list before and after.

| | Trade-off |
|---|---|
| **A. Move and redraw, rules untouched (chosen)** | Fits in a day for two tools, and the tests we have still prove it |
| B. Write them again on the new base | Cleaner, but every safety rule would have to be proved again on real customers |
| C. Leave them in the old look | No work, but Socket is then two programs side by side |

---

## Poster, Thursday 31 December

`group: 'find'`, `access: 'team'`, `needs: ['x']`, `takes: ['idea']`.
**View:** its calendar (week and list) and Results. **Top right:** Write post.

**Keeps**

- [x] Calendar: week and list, back, this week, forward. Filters: account (both, founder, brand) and which posts (all, posted, coming, needs you, dropped)
- [x] Summary: posted, coming, needs you, money used, X on or off, hands-off on or off, and the warning when X has a problem
- [x] A post: approve, "Approve once checked" for facts, edit with first reply, change time, skip with a reason, stop, back to draft, copy, open in X, "Already scheduled on X", mark as posted with its link, enter results
- [x] Approve all that are ready (owner)
- [x] Idea box: add and remove. Last round, "Allow a round now", "Allow a weekly plan now" (owner)
- [x] Results: views, likes, replies, saves, and what each post cost in rupees
- [x] Settings (owner): X on or off, connect and disconnect each account, hands-off mode with money limit, end date and rupee rate, the community on or off, account names, posts a day, times, brand rules, product facts, search questions, dates
- [x] A team member can see the calendar, add ideas, edit words, mark as posted and enter results. Everything else is the owner's
- [x] Actions `poster_round`, `save_post`, `posts_to_check`, `save_check`, `finish_round`, and the scheduled tasks that call them

**Behind it:** the X sender and the community sender run every minute, each with its own switch. Both take turns with the base's job runner.
`/x-callback` stays in `server.mjs`. Posts that run out are closed when the calendar or a sender looks, so keep that call.

**Tangles to cut:** `hidePeople` and the text helpers come from Mailer's files today. They move to the base.
The product name, prices, rules, search questions, news sources and account names move to the brand.

**New, and only this:** it takes `idea` from Listener. It gets the problem's name and the link, never what someone asked. The idea appears in the idea box, saved with source `box` and ref `next-<id>`, because the list of sources can't grow, is offered to the next round, and its step closes when a post uses it.
A post writes history without a customer, so Reporter can count it.

**Must not go wrong:** a post twice, a post without approval outside hands-off, a broken sign-in with X. Test **Connect** and a token refresh with the pretend X in `test/helpers`.

---

## Mailer, Friday 1 January

`group: 'talk'`, `access: 'team'`, `needs: ['mailbox']`, `takes: ['email']`.
**Its list:** waiting for approval, replies, follow-ups due, problems. **View:** Sent and What works. **Top right:** Write email.

**Keeps**

- [x] To write, follow-ups, drafts, waiting to send, sent, problems, and the search
- [x] An email: preview exactly as it will look, change, approve, take back, skip with a reason, never contact, and "Was it sent?" when the app isn't sure
- [x] Replies: to answer and done, the whole thread, labels, answer, undo. Last look at the mailbox, and its problem if there is one
- [x] What works: the counts by kind of email
- [x] Pause for everyone. Resume, real sending, test mode and the checklist before it: owner only
- [x] Settings (owner): sender, business name, postal address, signature, services, writing samples, proof of work, booking link, address for tests, check connection, send me a test
- [x] Never contact: see the list and take someone off it (owner), add someone (team). **In Socket this is in Settings, not in Mailer**
- [x] People: add, password, switch off, Prospector access (owner). **In Settings**
- [x] Actions `businesses_to_write`, `read_business`, `save_draft`, `followups_to_write`, `save_followup`
- [x] `outreach/reset-password.mjs` works from its old place

**All limits stay exactly:** Monday to Saturday 10:00 to 18:00, the daily limit that grows, 10 an hour, a pause of 2 to 9 minutes between emails, replies read in the last 15 minutes before anything goes,
no second first email to an address, stop after bounces, and three later tries for a short fault only.

**Tangles to cut:** it reads and writes Leader's table in `drafts`, `queue`, `replies`, `inbox`, `claude` and `followups`. Those go through `base.customers`. Until Saturday, the base keeps Leader's old column in step.
It also uses Leader's `web-kind.mjs` and `pitch.mjs`. These describe a business to Claude, so they go to the base. The old table `outreach_sends` is still read, so that nobody from September is written to twice.

**New, and only this:** it takes `email` for someone we already wrote to or talked to. A person approves it, and it isn't a "first" email. Today Mailer refuses them. There is still only one first email for each address.
Its drafts are in a new table `mailer_drafts` (id, action_id, customer_id, brand_id, contact_id, subject, body, state, approved_by, approved_at, email_id), because `messages` can't hold them. Approving puts it into `emails_out`.
**Someone we never wrote to always gets a first email in `messages`,** also when the step came from Leader's Keep.
When someone answers, the person reading it sees the next steps with **Call** in green. Nobody is put on the call list by itself.

### One email sender: `base/email/`

Today there are two loops that do the same: `outreach/worker.mjs` and `prospects/send.mjs`. Four new tools need one too.

- **One loop, one set of checks, several lists.** Each list says what is next, may it leave, claim it, and what happened. Mailer's list is `messages`, Prospector's is `prospect_outbox`, and everything new is `emails_out`.
  So what was already sent stays where it is, and going back a version sends nothing twice.
- `emails_out`: id, tool, ref, customer_id, contact_id, to_email, brand_id, subject, body, files_json, in_reply_to, approved_by, approved_at, leave_at, state, message_id, sent_at, error, attempts, next_try_at, first, test.
  **Refused by the database:** the same `tool` and `ref` twice among real ones that wait, leave, left or are not sure, no approval, a blocked customer. The contact must belong to the customer. If its address changed after the approval, the email goes back to a draft. `customer_id`, `approved_by` and `approved_at` are empty only for `tool = 'reminder'`, whose address the sender takes from Settings and never from the row.
- States are today's: waiting, sending, sent, not sure, failed, and new: taken back. After Undo or a failure, the same `ref` may be approved again. "Sending" and the message's own number are saved before it leaves. If the answer is lost, the Sent folder is searched. It is never sent again by itself.
- `leave_at` is 10 seconds after the approval, for Undo.
- The daily and hourly limits belong to **the mailbox**, and count all lists together. Quotes and reports count, but don't wait for sending hours, because the customer asked for them. **Any email, sample or quote to someone we never wrote to and never talked to is a first email.** There is only one for each address, whichever list it is in, refused by the database.
  Someone we wrote to who never answered may get another one, which isn't a first email. Until they have talked to us, all of these obey every limit and hour **(my call)**.
- Every list except `toOwner` gets today's letter, sender, postal address and the line on how to stop. STOP blocks through the base, whichever list it answers.
- Test mode is as in ARCHITECTURE.md, "Approval and sending".
- Files: PDF and PNG only, together at most 10 MB, read from the app's own folder. A path from outside is refused.
- One reader for each mailbox. It matches replies and bounces with all three lists. An answer to any list becomes a reply in Mailer, except people from Prospector: theirs stay in Prospector.

**Friday:** Mailer's list and `emails_out` use the new loop. **Saturday:** Prospector's. Each switch happens while the app is stopped, so two loops never read one list.
**If the "pull the plug" test fails on Friday, the old loops stay,** and Maker, Quoter and Reporter save files to send by hand until it passes.

---

## Leader, Saturday 2 January

`group: 'find'`, `access: 'team'`, `needs: ['docker']`, `takes: []`.
**Its list:** "New to check", best first, 50 at a time. **View:** All finds, Searches. **Top right:** Find businesses.

**Keeps**

- [ ] Find businesses: city, areas, kinds of business, most results, how long it will take, start, stop, start again after a crash, at most two at once, waits for Docker
- [ ] Searches: progress, how much of the city is covered, and what they found
- [ ] Repeat a search every so many hours: add, pause, turn on, delete
- [ ] All finds with every filter of today: contact first, has email, no website, state, priority P1 to P3, grade A to D, what is missing, kind of website, kind of free page, from which search, and words. Sort by best match, reviews, rating, name
- [ ] A find: facts, why it scored this way, what to say, call, WhatsApp, copy the text, status and note
- [ ] Look for missing contact details, up to 500 at a time
- [ ] Score all again, both scorings, and export CSV and JSON (owner)
- [ ] The counts from today's Dashboard: who to contact, grades, most common kinds of business
- [ ] **Backlinks:** drop lists, find contact details with live progress, export, clear all. Owner only, as today. It is under "Bring a list" here and not in Prospector, because its table and code are Leader's, and an owner without Prospector access may use it today **(my call)**
- [ ] **Saved lists** at `/admin/lists`, with their CSV files (owner)

**Keep** makes a customer through `base.customers.add`, then Mailer gets a first email if there is an address. **Not a fit** hides it. Undo works for both.
A status set in the old screen still goes through the base.

**Tangles to cut:** resuming searches is saved in shared settings, which stays. The city "Nagpur", kinds of business and scoring come from the brand and settings.
`dockerReady`, the search for one business, and the website check go to `base/look.mjs`, because Reporter needs them.

**Not moved:** the "decide" address for the Laya service has no button and a second program behind it. It stays reachable from the old page only **(my call)**.

---

## Prospector, Saturday 2 January

`group: 'find'`, `access: 'named'`, `needs: ['mailbox']`, `takes: []`.
**Its list:** websites to look at, emails to approve, replies. **View:** Emails. **Top right:** Bring a list.

**Keeps**

- [ ] Bring a list: drop a file, choose the sheet, match the columns, see what will happen, import
- [ ] Website checks, on or off, check one again
- [ ] A person: findings with their page and quote, decision (fits, maybe, no), group, city, note, pitch, details, find a published email, use this one, delete for good
- [ ] Emails 1 to 3: start from a template, write, preview, approve, take back, copy, mark as sent, send. To do, due later, finished
- [ ] Replies: label, answer, "That was a mistake"
- [ ] Settings: sender, address for tests (owner), check connection, pause, real sending (owner), templates, and who did what
- [ ] Details nobody answered to for six months are deleted by themselves, every hour
- [ ] Actions `prospects_to_write`, `read_prospect`, `save_prospect_email`

**Differs from the prototype:** there, Write email on one of its people makes a job in Mailer. Here it stays in Prospector, because Mailer would use the wrong mailbox and show a private person to the team.
**Access stays by name, also for an owner.** What came only from here is invisible to everyone else, in Search, Customers, Today, Reminder and export.
"Fits" makes a customer. Deleting someone deletes their copies in the base in the same step.

**Tangles to cut:** `text`, `site` and `policy` are in the base since Thursday, and `inbox`, `letter` and the shared Claude rules since Friday. Facts, prices, colours, logo addresses and the postal address go to the Meeticulous brand.
Its own sending loop ends, as above.

---

## Finished when, for each of the four

1. Every line of its list is ticked, in the new screen, on the practice database.
2. All its old tests pass with only their paths changed.
3. The live app shows the same counts before and after: emails sent, replies, posts, finds, people in Prospector.
4. The checklist in [CLAUDE.md](../../../CLAUDE.md) is done, except "one folder" and "used on real work". The second comes in the week after.
