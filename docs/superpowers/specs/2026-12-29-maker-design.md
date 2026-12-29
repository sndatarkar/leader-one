# Maker: a sample website in minutes

Status: **approved by the owner on 29 December 2026.** To be built on Friday 1 January ([the week](../plans/2026-12-29-move-to-socket.md)).
The look and the clicks follow the [prototype](../../design/socket/prototype.html), which the owner accepted. Lines marked **(my call)** were not stated by the owner.

**Its one job:** show a business what its website could look like, minutes after a good talk.
**It has failed if** a sample states something we can't trace, passes for the real website, or goes online.

## A sample, from start to end

1. **Make sample** is pressed on a customer, or another tool hands the step over. Maker opens with everything known filled in.
   Until they have talked to us, the sample's email obeys all of Mailer's limits. If we never wrote to them either, it is their one first email **(my call)**.
2. The look is chosen from the kind of business. A person can change it.
3. Claude writes the words when asked to "write my samples". Without Claude, a plain standard text is filled with the facts.
4. Maker makes two pictures, a laptop and a phone. **The person sees those same pictures,** not a likeness of them.
5. **Approve** sends both by email after the 10 seconds for Undo. With no email address, the button is **Approve and save pictures**, and the person sends them.
6. Three days later the customer is back as a job: "Ask if they saw the sample" **(my call)**. It is a step `call` if they have talked to us, the brand calls people and we have a number. Otherwise it is `email`. If such a step is already open, only the note is added.

## The screen

```
 (o o) Maker
 Sample for Demo Fitness Club
 Gym in Laxmi Nagar.  Open customer
 Look   ( Clinic ) ( Salon and beauty ) (•Gym and classes ) ( Shop and food ) ( Professional )
 ┌──────────────────────────┐ ┌──────┐
 │ laptop picture           │ │phone │
 └──────────────────────────┘ └──────┘
 The email    Subject and two lines, as the customer will get them
 [Approve]  [Change]  [Skip]  [Move to later]
 Goes to name@example.com as two pictures. Nothing is put online.
```

**Change** opens the heading, one line about them, services (up to 6), hours, area, phone and the email's words. The pictures are made again after a change, and the approval is cleared.

## Rules for the words

- Every line comes from a stored fact with its source, or from what a person typed. A fact that is missing is left out, never written as "not available".
- Never: prices, doctors, awards, years of experience, customer quotes, "best" or "number one", photos or review text from Google.
- The rating may be shown with its date: "Rated 4.3 on Google, December 2026".
- **Both pictures always say "Sample by <brand>. Not the official website."** The person can't remove it.
- The language is the customer's. Names in Marathi and very long names must fit.

## Looks

Five page templates: `clinic`, `salon`, `gym`, `food`, `pro`. The words on the buttons are in the drawing above. `pro` is used when the kind of business is not recognised.
Each is one HTML file with its own colours, our own drawings, and the two fonts already in the app. The owner judges all five on Friday morning, before the rest is finished.

## How it is built

| | Trade-off |
|---|---|
| **A. Our own pages, pictures taken with the browser already on the PC (chosen)** | No package, no cost, works offline. Five looks to draw |
| B. An AI picture for each business | Looks different each time, invents text, and costs money |
| C. A live page on the internet | Easier to show. But a page in their name without a yes can pass for theirs |

Folder `tools/maker/`: `group: 'sell'`, `access: 'team'`, `needs: ['chrome']`, `takes: ['sample']`.

**Pictures** come from the base, because Reporter needs them too: `base.browser.pictures(html, [{ width: 1440, height: 900 }, { width: 390, height: 844, scale: 2 }])`.
It starts Chrome, or Edge when there is no Chrome, with no window, one at a time, never during a Google Maps search, and gives up after 20 seconds.
The page may load nothing from outside: `default-src 'none'`, with only its own styles, fonts and drawings. Every word is escaped.

| Table | Columns |
|---|---|
| `samples` | id, action_id, customer_id, brand_id, look, words_json, subject, body, made_from (a fingerprint of the look and words the pictures show), files_json, state, approved_by, approved_at, approved_for (the fingerprint that was approved), email_id, sent_at, how, user_id, created_at |

`words_json` holds each line as `{ text, source }`. Files are in `data/`, with random names as in ARCHITECTURE.md, which Git ignores. They aren't in the backup, because a missing picture is made again from the words.
States: `draft`, `approved`, `sent`, `skipped`. `how` is `email` or `by hand`.

**Refused by the database:** a sample for a blocked customer, `sent` without an approval, an approval whose fingerprint differs from the pictures', and a second open sample for the same step.
When a sample leaves, the history gets `sample_sent`. The 10 seconds, sending once and "not sure" are the base's work.

**Routes** (under `/api/maker`)

| | Who |
|---|---|
| `GET /jobs/:id`, `GET /samples/:id/:picture`, `POST /samples/:id` (look, words, email), `POST /samples/:id/approve`, `/skip`, `/sent-by-hand` | team |
| `POST /samples/:id/export` | team, only when the customer is a client |
| `GET /settings`, `POST /settings` (standard words for each brand, days until "Did they see it?") | owner |

**Claude's actions:** `samples_to_write` (jobs without words, the facts, the rules above) and `save_sample`. Claude can't choose who gets one, approve or send.

**Export** gives a folder with the page, without the "Sample" line, to start the real website from. It opens only after the customer became a client.

**Email** goes through `base.email.queue` with two files, with `sample-<id>` as its `ref`. If one email sender isn't ready on Friday, "Approve and save pictures" is the only way until it is.

**Changed while building:**

- No `undone_at`. Undo puts the row back as it was.
- Two more routes for the team: `GET /samples`, the list, and `POST /samples/:id/settle`, the answer to "Was this email sent?".
- `made_from` is the fingerprint of the whole page, so also of the name, the brand and the drawing.
- A sample for a brand without a mailbox here is sent by hand.
- A yes counts for the two pictures and the words that the person saw. If one of them changed since, it is refused.
- One sample at a time: when two entries of one business are joined, the second one is refused while the first is on its way, or if they got it since.
- A job that was closed elsewhere still asks "Was this email sent?" and keeps "I sent them".
- Claude may only name a service that somebody told us. What Claude wrote is shown beside the pictures, with what it rests on.
- No follow-up after a no, and no email after "no more emails".
- A new request that comes in while a sample waits to leave joins that job, and closes with it. The note stays in the history of the job.

## Not in this version

Putting anything online, editing by dragging, more than one page, photos, and bringing your own template.

## Finished when

1. Five samples from invented customers, with a very long name, a Marathi name and missing facts, look right in all five looks.
2. The owner would send four of five real ones without changing the design.
3. Every word on a sample can be traced to a fact or to the person who typed it.
4. A changed word clears the approval, tried through the screen, the route and SQL.
5. With Claude and the internet off, a sample can still be made and saved.
6. The checklist in [CLAUDE.md](../../../CLAUDE.md) is done.
