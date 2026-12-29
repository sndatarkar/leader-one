# Step 8: Mailer, and one email sender

**Goal:** Mailer in the new frame with everything it does today, and one sender that every later tool uses.
**Design:** [Old tools, "Mailer"](../specs/2026-12-29-old-tools-design.md), approved on 29 December.
**How:** the server side and the screen are built at the same time, from the contract below.

## Rules for every task

- Move, don't rewrite. Every rule about who gets an email, when and how often stays as it is, and today's tests prove it without a change to what they check.
- Tests first for sending, approvals and the database. Invented customers only, no internet, no mailbox.
- `tools/mailer/` loads only its own files, `base/` and `node:`. `screen.mjs` imports nothing but `./rules.mjs`.

## Where things go

| What | From | To |
|---|---|---|
| Drafts, follow-ups, replies, approval, going live, Claude's actions | `outreach/` | `tools/mailer/` |
| Mailbox, letter, domain check, limits, the sending loop, reading replies | `outreach/` | `base/email/` |
| How a website is described | `gmaps/web-kind.mjs`, `gmaps/pitch.mjs` | `base/` |
| Sign-in, backup, restore, reset password, keys, `/old`'s addresses | `outreach/` | stay |

The old paths stay as one-line files that point to the new ones, because `/old`, Prospector and the tests load them. They go with `/old`.

## Decisions

| | Decision |
|---|---|
| Mailer's first change | It also made the people, the settings and the never contact list, which the base and Prospector need. So it stays at its place in the order, in `base/mailer-tables.mjs`, and `tools/mailer/` lists the same change as its number 1. Its number 2 adds `mailer_drafts` |
| Leader's table | Until Saturday only `base/old-work.mjs` reads it. Mailer asks it by the find's key |
| Company, city, voice, sender | Mailer asks `base.brands`. The sender details stay saved where they are, so the version before this one sends with the same words. No text in the code names the city or the company any more |
| History | From the first start of this version Mailer's emails and answers get their own lines. `messages.history_id` and `replies.history_id` say which are in there: 0 is "from before", and those are read from the old tables as until now |
| Switched off | Nothing leaves Mailer's list. The mailbox is still read, because a STOP counts for every tool |
| `emails_out`, which mailbox | Only a brand whose mailbox Mailer runs. Meeticulous follows on Saturday with Prospector. Until then such an email is refused in words |
| Today (my call) | Each reply, each step and the first 5 emails to approve have their own line. The other emails, and follow-ups to write, are folded below. So fifty drafts still never bury one promise |
| Undo of an approval | An email approved in the new screen waits 10 seconds before it may leave |
| Who approved a "Write email" | Stands in `emails_out`, together with the words. `mailer_drafts` only knows which email it became |
| Undo and what was there before | Undo never deletes an old email or a Google find that only came to hang on a customer through the change |

## The sender

`base/email/sender.mjs`: one loop, and lists. A list is an object:

```js
{ tool,                       // its emails wait while this tool is off
  next(now), stuck(),         // rows that may leave now, and rows that say "sending"
  read(id), may(m, now),      // may: { ok } | { ok: false, final, reason, needsDomain }
  spaced(m), mail(m),         // whether the pause between emails counts; what goes into the letter
  claim(m, { messageId, at, test }), // null: somebody else was faster, or the database refused it
  later, again, unsure, failed, drop, sent } // what became of it
```

`messages` belongs to Mailer (`tools/mailer/queue.mjs`), `emails_out` to the base (`base/email/out.mjs`). `prospect_outbox` joins on Saturday.
"Sending" and the message's number are saved before it leaves. Without a clear answer the Sent folder is searched. It is never sent again by itself.

## Contract between the server and the screen

Every address starts with `/api/mailer`. A refusal is `{ error }`. A change answers `{ ok, said, undo? }`.
`ref` names an email: `m12` is one of today's, `d5` a "Write email" to someone we know, `o7` one that left through the new sender. An `o` that came back or failed opens as its draft, `d5`. Without one, because another tool wrote it, there is no way back from here.

| Who | Address | Body | Answer |
|---|---|---|---|
| team | POST `/jobs/:id/open` | `{}` | an email or a reply, see below. `:id` is the job's id in Today |
| team | POST `/write` | `{ key }` | the email to a business from the "To write" list |
| team | GET `/emails/:ref` | | an email |
| team | POST `/emails/:ref/save` | `{ to?, contactId?, subject, body }` | `{ ok }`. Without a message: it is saved while typing |
| team | POST `/emails/:ref/preview` | `{ body }` | `{ html }`, a whole page, for a sandboxed frame |
| team | POST `/emails/:ref/approve` | `{ to?, contactId?, subject, body, warningsAck? }` | saves and approves. May answer `{ error, warnings: ['...'] }`: show them with a tick box, then send again with `warningsAck: true` |
| team | POST `/emails/:ref/back` | `{}` | takes an approved, failed or cancelled email back to a draft. Not an `o` |
| team | POST `/emails/:ref/skip` | `{ reason }` | also closes one that failed or was cancelled |
| team | POST `/emails/:ref/never` | `{}` | |
| team | POST `/emails/:ref/settle` | `{ sent: true \| false }` | |
| team | POST `/replies/:id/send` | `{ body }` | |
| team | POST `/replies/:id/label` | `{ label }`: `interested`, `later`, `no`, `stop`, `done` | |
| team | POST `/replies/:id/next` | `{ type, dueAt?, when?, note? }` | `type` is one of the reply's `next`. A call needs `dueAt` and `when`: `'at'` with a time, `'day'` without |
| team | GET `/lists/:name?q=` | `write`, `waiting`, `sent`, `done` | `{ rows, status }` |
| team | GET `/results` | | `{ rows: [{ ending, sent, replied, interested, stopped }], tests, enough, need }` |
| team | GET `/status` | | the status below |
| team | POST `/pause` | `{}` | |
| owner | POST `/resume` | `{}` | |
| owner | GET, POST `/settings` | see below | |
| owner | POST `/check` | `{}` | `{ checks: { smtp, imap, spf, dkim, dmarc } }`, each `{ ok, detail }` |
| owner | POST `/test-email` | `{}` | |
| owner | POST `/live/check` | `{}` | `{ items: [{ name, ok, detail }] }` |
| owner | POST `/live` | `{ understood: true, rules: true }` | may answer `{ error, items }` |
| owner | POST `/test-mode` | `{}` | |

```js
// an email
{ kind: 'email', ref: 'm12', type: 'first' | 'followup' | 'mail' | 'reply', number: 1,   // number: 1 to 4, for first and followup
  state: 'draft' | 'waiting' | 'sending' | 'sent' | 'unsure' | 'failed' | 'cancelled' | 'skipped',
  test: false,                 // a test went to the owner
  customer: { id: 4 | null, name, kind, area, phone, website, mapsUrl, rating, reviews },   // any of them may be null
  to: 'hello@dental.example',
  contacts: [{ id, value, person }] | null, contactId: 7 | null,   // for type 'mail': choose one. Otherwise to is a text box
  subject, body, wrong: null | 'The address was refused.',   // why it did not go, or came back. `error` is only ever a refusal
  holds: null | 'outside sending hours',           // why an approved one hasn't left yet
  sentAt: null, dueAt: null,
  line: null | 'Asked for prices', note: null,     // from the step another tool left
  earlier: [{ number, subject, body, at }],        // what they already got
  claude: null | { why, insight, tier, score, critique, quotes: [], notes: [{ note, quote }], versions: [{ shape, subject, body }], alternate, ending } }

// a reply
{ kind: 'reply', id: 9, from: 'hello@hair.example', test: false, label: 'unsure', at,
  customer: { ...as above, status: 'replied' }, said, subject,
  items: [{ from: 'us' | 'them', id, at, subject, body, status, error }],   // the whole talk, oldest first
  draft: '', booking: 'https://...' | '', notes: ['...'], ending: '',       // draft: an answer that was taken back
  next: ['call', 'sample', 'quote'] }                                       // what can follow. Call first and green

// status
{ live: false, paused: false, pausedReason: null, sent: 3, cap: 20, checked: 1767000000000 | null, problem: null | 'text', ready: true }

// rows
write:   { key, name, kind, area, email, rating, reviews, website }
waiting: { ref, name, area, to, subject, number, type, state, holds, approvedAt }
sent:    { ref, name, area, to, subject, number, type, test, sentAt }
done:    { id, name, from, subject, start, at, label, test }     // replies that are dealt with

// settings, the same shape both ways. connected, live, status only come from the server
{ connected: true, live: false, senderName, legalName, address, signature, testAddress, services, voice, proof, booking, status }
```

Ids of Mailer's jobs in Today: `reply-9`, `email-12`, `follow-3`, `step-5`, `problem-m12`, `problem-o7`. The screen passes them on as they are.
A next step from a reply also puts the reply under "dealt with", because somebody now has to act on it **(my call)**.

## Tasks

- [x] 1. Move the files, old paths as one-line files, all old tests green
- [x] 2. Base change 5: `emails_out`, one first email per address over all lists, `history_id`. `refuseBlocked` on it
- [x] 3. `base/email/`: limits over all lists, one sender, `queue`, `toOwner`, files, the reader for both lists
- [x] 4. Pull the plug: killed before the claim, after the claim, after it left. Never twice, never lost
- [x] 5. `tools/mailer/`: `tool.mjs`, `mailer_drafts`, routes, Today, history, `restored`, Claude's five actions with the same names
- [x] 6. The screen: a job, the pages, Settings
- [x] 7. Practice data for everything above, README, ticks in the design
- [x] 8. Try all of it by mouse, by keyboard and at phone size. Separate review. Fix. All tests

## What could bite

| Input | Expected | Test |
|---|---|---|
| A double click on Approve | One email | `mailer-tool` |
| Someone says STOP to a quote | Blocked for every tool, and what waits for them doesn't leave | `base-email` |
| The address changes after the approval | Back to a draft, nothing leaves | `base-email` |
| Two tools write first to one address | The second is refused by the database | `base-email` |
| A backup from last week is put back | Nothing that waited leaves | `outreach-restore`, `base-email` |
| Going back to the version before this one | It opens, and sends nothing twice | `base-email` |
