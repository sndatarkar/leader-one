# Caller: who to call next, what to say, what happened

Status: **approved by the owner on 29 December 2026.** To be built on Thursday 31 December, step 7 of the [moving plan](../plans/2026-12-29-move-to-socket.md). Steps 1 to 5 come first.
Lines marked **(my call)** were not stated by the owner. The look and the clicks follow the [prototype](../../design/socket/prototype.html), which the owner accepted.

**Changed on 29 December to fit the ground rules:** people come from the shared customers instead of Leader's table. A result saves at once, with Undo, instead of "Save and next".
"Interested" hands over to the next tool. Counts moved from a Results page to Caller's own page, and later to Reporter. A second list of dated next steps is gone, because Today does that.
Cold calls are not built yet: they stay impossible until the owner has a permitted way to call, so there is no switch to press by mistake.

## Why

Most good finds have a phone number and no email, so Mailer can't reach them. The people who do answer Mailer or the website need a call
while they are still interested. Caller gives one person one list, one button for each result, and nobody is forgotten or called twice.

**It has failed if** it lists someone who said no, loses a promised call, or gets the company's phone numbers barred.

## Who is on the list

| List | How someone gets on it | Starts |
|---|---|---|
| **Warm** | They answered Mailer and a person chose **Call**, or someone pressed **Call** on a customer, or a tool handed them over | On |
| **Cold** | Leader's best finds that we never contacted | **Not in this version** |

- Cold is added once the owner has checked a permitted way to call with the phone company or a lawyer. Then Leader hands its best finds to Caller
  as next steps, and the owner's switch saves how the calls are made, who checked it and when.
- **Call asks why** when we have never talked and they have not written to us: asked us to call, website enquiry, referral, or already knows us. Without a reason, no call is added.
  So keeping a find and pressing Call can't become a cold call by accident. Caller does this with `offer` in its `tool.mjs`, and it works the same from every tool.
- Meeticulous customers are never offered Call, because that brand has its own calling desk. This is a setting of the brand.
- Test replies never put anyone on the list.
- Never listed: never contact, Lost. **Changed while building (my call):** someone without a working number stays listed with "No phone number" and a button to add one, so a promised call isn't lost.

## The screen

```
 (o o) Caller        [Call]   |  (o o) Caller
 Tells you who to call next   |  Call Sample Physio Care
 12 of 30 calls today         |  Physiotherapist in Sitabuldi.  Open customer
                              |  [Call 90000 10000]  [Move to later]
 Late 1                       |  What they last said
  Demo Hair Lounge  Yesterday |    "मंगळवारी ११ नंतर फोन करा."  Call after 11 on Tuesday.
 Today 3                      |  What to say      Marathi | Hindi | English
  Sample Physio  After 11 am  |    Two short lines to open with.
  Demo Maths     2:30 pm      |  Good to know
  Example Gym    Try 2        |    No website found.  Rated 4.3 by 24 people.
 Later 2  (folded)            |  How did the call go?
 Done lately                  |    Note [                              ]
                              |    Interested 1    Send details 2   Call back 3   Not now 4
                              |    Not interested 5  No answer 6    Wrong number 7
                              |    Never contact
```

- Order: promised times, then who wrote in the last 7 days, then the rest, the ones left from before first. Caller's `rank` and `order` say so to the base.
- At most 30 ordinary calls and 40 in all, for each person who calls. Settings can lower both. It counts every press of Call. Promised calls show even after it is reached **(my call)**.
- Keys 1 to 7 choose a result, except while typing. **Never contact** has no key and asks first.
- **Call** opens Phone Link and shows the number, with a button to copy it. See [the call screen](2026-12-31-caller-call-screen-design.md). Caller can't tell whether you really called.
- Outside 10:00 to 19:00, Monday to Saturday, calls without a time are folded away with the words "Calls start again at 10:00 am". A time the customer chose still shows **(my call)**. The hours are a setting.

## What each result does

| Result | What is asked | Caller's list | Mailer's follow-ups | Customer's status |
|---|---|---|---|---|
| Interested | What happens next: Call, Write email, Make sample, Write quote | Done. The chosen tool gets a job, filled in | Stop | Interested |
| Send details | Opens WhatsApp with the message ready. A person presses send | Back in 3 days | Stop | Contacted |
| Call back | Day and time, **later today included** | Back then | Stop | Contacted |
| Not now | Nothing | Back in 30 days | Stop | Contacted |
| Not interested | Nothing | Done | Stop | Lost |
| No answer | Nothing | Back on the next calling day. After three in a row, done | Go on | No change |
| Wrong number | Nothing | The number is marked wrong. If there is another number, the job stays with it. If not, done | Go on | No change |
| Never contact | "Never contact them?" | Done, in every tool | Stop | Lost |

- A status only moves forward, so "Contacted" never replaces "Replied", "Interested" or "Client". A client who is not interested in something stays a client.
- "Stop" covers first emails too, not only follow-ups.
- A day that falls outside calling days moves to the next one.
- **Send details** needs a mobile number. Without one, it offers Write email.
- Undo for 10 seconds puts everything back. After that, a wrong result is put right with a new one, and both stay in the history.
- If two people save a result for the same job, the second is refused and shown what the first one saved.
- If the next tool isn't built or is off, the step is saved in Today as a plain reminder, so "wants a quote" is never lost. During the week Caller is used before Maker and Quoter exist, so this is tested first.

## What to say

- Ask Claude to "prepare my calls". It writes two opening lines in Marathi, Hindi and English, and a WhatsApp message under 60 words.
- It uses only stored facts and the person's reason for being on the list. Notes and customers' words go through `base.hidePeople` first.
- Mailer's checks for invented or pushy words know only English. Caller adds Marathi and Hindi number words and pushy words, with tests. A person reads every line before saying or sending it.
- Claude never sees a phone number or email address, and can't add people, save results or send anything.
- Without Claude, Caller shows a plain standard opening and a standard WhatsApp message. The owner writes both in Caller's settings, one set for each brand. The list never waits for it.
- A schedule to prepare calls each morning comes only after the owner has seen it work and says yes.

## How it is built

**Ways to hold the people**

| | Trade-off |
|---|---|
| **A. The shared customers in the base (chosen with the architecture)** | One record, so every tool works with it at once. Needs step 4 of the moving plan first |
| B. Add them to Leader's own table | No wait. But every tool would then depend on Leader |
| C. A separate table for Caller | The same business would be in two places |

Folder `tools/caller/`, laid out as in [ARCHITECTURE.md](../../../ARCHITECTURE.md): `access: 'team'`, `needs: []`, `takes: ['call']`.

**The list is `next_actions`** with type `call`. Caller adds no list of its own. Why someone is listed and the number of tries are in its `fill`: `{ why, tries }`.
Every result closes the step. If the person comes back on the list, a new step is made with the new day and `tries`.

**Its own tables**

| Table | Columns |
|---|---|
| `calls` | id, action_id, customer_id, brand_id, user_id, contact_id, result, note, at, undone_at |
| `call_notes` | customer_id and brand_id (one line for each), say_mr, say_hi, say_en, whatsapp, language, facts_used, written_at |

**Refused by the database:** a call saved for a blocked customer, and a second result for the same step, unless the first was undone.

**Routes** (under `/api/caller`)

| | Who | What |
|---|---|---|
| `GET /jobs/:id` | team | What the work side shows: number, last words, what to say, facts |
| `POST /jobs/:id/result` | team | `{ result, note, next?, dueAt? }`. Everything in the table above, all or nothing |
| `GET /numbers` | team | Calls, answered and interested: today, this week, last week |
| `GET /settings`, `POST /settings` | owner | Target, hours, standard opening and WhatsApp message |

**Claude's actions:** `calls_to_prepare` (jobs without notes, facts, the rules) and `save_call_notes`. Neither returns or takes a number or address.

**In the base, not in Caller:** moving, closing and undoing steps, blocking, stopping emails and marking a number wrong.

**Numbers** are counts only. Under 50 calls, it says "too early to judge". "Answered" means every result except No answer and Wrong number.

## Not in this version

Automatic dialling and recording, bulk WhatsApp, importing a list of numbers, reading website enquiries automatically, and calls for
Meeticulous, which has its own calling desk.

## Finished when

1. Ten real warm calls are saved, and one call-back returns at its time.
2. A person who said "not now" gets no further email from Mailer.
3. **Never contact** is refused by Mailer, by Add a customer, and by the database.
4. Nobody we never talked to is on the list without a reason.
5. The checklist in [CLAUDE.md](../../../CLAUDE.md) is done.
