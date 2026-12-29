# Five new tools: the whole plan

> **Replaced on 29 December 2026.** All ten tools are now built in one week, two a day. The order is in the [moving plan](2026-12-29-move-to-socket.md),
> and each tool has its own design in [specs](../specs/). **Don't build from this file.** It is kept for the reasons. Its dates and weekly plans no longer hold.

Status: approved by the owner in chat on 29 December 2026. Nothing here is built yet.
**Changed the same day:** the owner asked for ground rules first. The [moving plan](2026-12-29-move-to-socket.md) now sets the order and dates, and
[PRODUCT.md](../../../PRODUCT.md), [ARCHITECTURE.md](../../../ARCHITECTURE.md) and [DESIGN.md](../../../DESIGN.md) win where they differ. The jobs, reasons and daily plans below still hold.
Lines marked **(my call)** were not stated by the owner. This repository is public, so no lead numbers, company tax numbers or client names belong in this file.

## What we are building

The owner wants tools that each have a one-word name ending in "er", planned together and built one a week.

| Step | Dates (Mon to Sat) | Tool | Its one job |
|---|---|---|---|
| 0 | 29 Dec to 2 Jan | Get ready | Decisions and fixes that everything else needs |
| 1 to 7 | 4 to 16 Jan | The base and the new look | See the moving plan |
| 8 | 18 to 23 Jan | **Caller** | Who to call next, what to say, what happened |
| 10 | 25 to 30 Jan | **Maker** | A sample one-page website for one business, as a picture to send |
| 11 | 1 to 6 Feb | **Quoter** | A quotation on the official Rajmudra template, and its follow-up |
| 12 | 8 to 13 Feb | **Reporter** | A monthly report for each client, and a weekly one for us |
| 13 | 15 to 20 Feb | **Reminder** | One message each evening: what needs you, what is broken |

Maker, Reminder and the order are **(my call)**. Caller, Quoter and Reporter are the owner's names.

**Why this order.** It follows one customer from first talk to monthly client, so each tool feeds the next. It also gets Caller and
Maker ready before Rajmudra's "28 Days, 28 Websites" in February. Quoter follows in its first week. Reporter comes before Reminder, so clients won in February get their first report on time.

```
Leader ──> Mailer ──┐
                    ├──> Caller ──> Maker ──> Quoter ──> client ──> Reporter
Website enquiry ────┘
                 Reminder watches all of them, and Poster
```

**It has failed if** it calls or writes to someone who said no, shows a customer a wrong price or tax number, invents a fact about a
business, or sends anything a person didn't approve.

## Rules for all five

- Each tool is one folder in `tools/`, with its own tables and tests, as in ARCHITECTURE.md.
- No new packages. Claude writes through the existing connector, so there is no AI bill.
- A person approves everything a customer sees. Reminder writes only to the owner, so it needs no approval.
- One do-not-contact list, shared with Mailer. "Never contact" in any tool stops all of them.
- "Not checked" is never shown as "missing".
- The GTM Engineer can call, make samples and draft quotes. Only the owner can change prices, approve quotes or change settings **(my call)**.
- Tests use invented businesses and a throwaway database. No test calls, emails or opens the network.
- Prices, tax, login and database changes are done by Opus. Screens and other well-described work can go to Sonnet.

## What each week looks like

| Day | Work | Owner's part |
|---|---|---|
| Mon | One-page design with a screen sketch | 15 minutes: approve or correct it |
| Tue | Tables and rules, tests first | |
| Wed | Claude's tools and the server routes | |
| Thu | Screens, checked at laptop and phone width | 10 minutes: look at the screens |
| Fri | Full tests, one fresh review, then a real trial | 45 minutes: use it on real work |
| Sat | Fix what the trial found, open the pull request | Merge it |

Building is the smaller part. Poster went from design to merged in a day. The rest of the week is for using the tool on real work,
because that is where the last three tools changed most. If a tool finishes early, the next one doesn't start until this one has been used.

---

## Step 0: get ready

| What | Who | Why |
|---|---|---|
| Merge the three open pull requests for Poster, in the order the moving plan gives | Owner | New work starts from `master` |
| Decide how calls may be made (see Caller) | Owner | It decides who Caller may list |
| Give the correct GSTIN, PAN, LLPIN and address for Rajmudra Media LLP | Owner | Papertrail's Rajmudra templates print a GSTIN that fails the official check-digit test, so it is probably sample data |
| Say where Papertrail runs, and its web address | Owner | Quoter has to reach it. It isn't in the Vercel team Claude can see |
| Turn on real sending in Mailer, and send the first few | Owner | Caller's best list is people who already heard from us |
| Confirm the price list: website, online store, monthly work | Owner | Quoter and Maker use it. The website's current "from" prices are the starting point |

---

## Caller, 18 to 23 January

The details are in [Caller's design](../specs/2026-12-29-caller-design.md), which wins where the two differ.

**Job:** open one screen, call the next person, press one button, move on.

**The calling rule comes first.** Reports of TRAI's 2025 rules say promotional calls may not be made from ordinary 10-digit numbers and
must use the 140 series. Five complaints in ten days can bar all of the caller's outgoing phone service for 15 days, and a repeat can
mean a year. We could not open TRAI's own text, so this must be checked with the phone company or a lawyer. Until then:

| List | Who is on it | Starts |
|---|---|---|
| **Warm** | People who replied, asked us to call, applied on the website or were referred | On |
| **Cold** | Leader's best leads that never heard from us | **Off.** The owner switches it on after confirming a permitted way to call |

**The screen** copies the calling desk in Meeticulous admin: the same day list, order and outcome buttons, in Leader-One's look.

```
CALLER   Today 12 of 30     Call back 3    Interested 2
---------------------------------------------------------------------
 11:30 Call back   Sample Dental      |  SAMPLE DENTAL, Sadar
 Try again (2)     Sample Gym         |  98XXX XXXXX        [Copy]
 New               Sample Salon       |  WHY    Asked for a call on Tuesday
 New               Sample Tuition     |  SAY    Two lines: Marathi | Hindi | English
                                      |  KNOW   No website. Open till 8 pm.
                                      |  BEFORE Email 1 sent 4 Jan, replied 6 Jan
                                      | [Interested] [Send details] [Call back] [Not now]
                                      | [No answer]  [Wrong number] [Never contact]
```

**What each button does** (the rules come from Meeticulous):

| Button | What happens |
|---|---|
| Interested | Leaves the call list, asks for a next step and a date, stops email follow-ups |
| Send details | Opens WhatsApp with a written message. A person presses send. Back on the list in 3 days |
| Call back | Asks for a day and time, and returns then |
| Not now | Returns in 30 days |
| No answer | Returns tomorrow. After three, it leaves the list |
| Wrong number | Leaves the list |
| Never contact | Blocks the number and email in every tool |

- Order: call-backs due, then try-again, then new. The day's target starts at 30 and is a setting **(my call)**.
- Calls are offered from 10:00 to 19:00, Monday to Saturday **(my call)**.
- You dial from your phone. Caller doesn't place or record calls.
- A person can add someone by hand: name, phone, where they came from, and what they asked for. "Asked us to call" needs a note.
- Claude writes the two opening lines and the WhatsApp message from stored facts only, as it does for Mailer.

**How it is built** is in Caller's design. It uses the shared customers, history, next steps and do-not-contact from the base.

| Day | Done |
|---|---|
| Mon | Design approved, calling rule recorded |
| Tue | `tools/caller/`: its tables, and the rules for order, outcomes, hours, call-backs across midnight, three no-answers |
| Wed | Routes, roles, and Claude's `calls_to_prepare` and `save_call_notes` |
| Thu | Its screen and settings |
| Fri | Ten real warm calls by whoever will use it |
| Sat | Fixes, README, pull request |

**Finished when:** ten real calls are logged, a call-back returns on time, "Never contact" is refused by Mailer too, and two people can't be
given the same business.

---

## Maker, 25 to 30 January

**Job:** show a business what its website could look like, minutes after a good call.

1. Press **Make a sample** on a business in Caller or Leader.
2. Claude writes the words from what we know: name, type, area, hours, phone and services. It leaves out anything we don't know.
3. Pick one of five looks: clinic, salon and beauty, gym and classes, shop and food, professional **(my call)**.
4. Edit the words and approve. Maker saves two pictures, one of a phone and one of a laptop, ready for WhatsApp or email.

- **Pictures only. Nothing goes online** before the business says yes. A live page in their name without permission could pass for their own.
- Every picture says "Sample by Rajmudra Media. Not the official website."
- No photos or review text copied from Google, no invented prices, doctors, awards or customer quotes. Pictures are our own drawings and colours.
- After a yes, **Export** gives a folder with the page, to start the real website from.
- The looks follow the owner's own designs. The laptop and phone pictures are taken with the Chrome already on the PC.

**New:** a `samples` table, five page templates, `maker/render.mjs`.

| Day | Done |
|---|---|
| Mon | Owner picks from drawn versions of the five looks |
| Tue | Holiday |
| Wed | All five looks, from invented businesses with long names, Marathi names and missing facts. `samples_to_write` and `save_sample` for Claude |
| Thu | Choose, edit, approve, save pictures, export |
| Fri | Five samples for real warm leads. Owner judges each: would I send this? |
| Sat | Fixes, pull request |

**Finished when:** the owner would send four of five without changing the design, and no sample states something we can't trace.

---

## Quoter, 1 to 6 February

**Job:** turn "interested" into a proper quotation the same day, and follow it up.

**Ways to build it**

| | Trade-off |
|---|---|
| **A. Quoter prepares, Papertrail issues (recommended)** | Official template, one number series, one tax calculation, and the invoice follows from the quote. Papertrail needs a small private door for Quoter |
| B. Copy the templates into Leader-One | Works offline. But two number series, two tax calculations, and the signature and seal would sit in a public repository |
| C. Type each quote into Papertrail by hand | Nothing to build. Slow, and nobody is reminded to follow up |

**How it works with A**

1. Press **Make a quote** on a business. Choose items from the price list, quantity, discount and how long it is valid.
2. The owner sees the real PDF preview and presses **Approve**. Only then does Papertrail give it a number.
3. Send it by email from Mailer's mailbox with the PDF attached, or save the PDF and send it on WhatsApp by hand.
4. Quoter shows each quote as draft, sent, accepted, declined or expired. Follow-ups are written for day 3, day 7 and two days before it
   expires, and a person approves each **(my call)**.
5. **Accepted** makes a draft invoice in Papertrail. The owner issues it there. Quoter shows "paid" from Papertrail's payment record.

**Papertrail must be fixed first, in its own pull request:**

- The company numbers and address on the Rajmudra templates are typed into the code. They must come from the company profile.
- The financial year is typed in as 26-27, so it will be wrong from 1 April 2027.
- The Rajmudra quotation always adds 18% GST by itself. It must use Papertrail's real tax calculation, which knows other rates and states.
- The standard terms say "taxes extra", but the total already includes GST. The owner chooses the right wording.
- Only the first page of the PDF is kept, so a long quote would be cut off.
- Quotes issued in Finance use a plain design. They must use the Rajmudra one.

**The private door:** two addresses in Papertrail, one to preview and one to issue. Requests are signed with a shared secret, as Poster's posts
to the community are. The same request sent twice never makes two quotes. It can't read anything else in Papertrail.

**Meeticulous quotes:** not in this version. Hosts pay on the website. If companies start asking for quotes, a Meeticulous look can be added
to Papertrail as a second brand.

| Day | Done |
|---|---|
| Mon | Design approved, price list and terms confirmed, Papertrail fixes started |
| Tue | Papertrail fixes and private door, with tests for tax, year change, two pages and a repeated request |
| Wed | `quoter/` tables, price list, statuses, follow-up dates, Claude's follow-up tool |
| Thu | Screens: Quotes, New quote, Price list |
| Fri | One full quote to the owner's own email, checked line by line against a calculator |
| Sat | Fixes, two pull requests (Papertrail first) |

**Finished when:** the owner has checked a two-page quote, a discount and an out-of-state customer by hand, and all match to the rupee.
An accountant should look at one quote and one invoice before the first real one goes out.

---

## Reminder, 15 to 20 February

**Job:** nothing waits because nobody noticed.

One email to the owner each evening at 18:30, and a shorter one at 9:00 only if something is due before noon **(my call)**. Email, because
the mailbox already works and the phone already shows it.

```
Today needs you: 4 things, about 10 minutes
  3 posts to approve. Two expire tonight.
  1 reply waiting since yesterday.
Tomorrow: 2 call-backs. 1 quote expires on Friday.
Working: Mailer, Poster, backups.   Not working: Docker is closed.
```

- It watches posts to approve, replies, call-backs, samples, quotes, invoices past their date, and approved emails that didn't go.
- It also checks the mailbox, X, Docker, the last backup and free disk space.
- Nothing to do means one line, not a long list. The same broken thing is reported once a day, not every hour.
- Business names only. No phone numbers, email addresses or prices in the message.
- The PC must be on. If no message comes, that is also a sign.
- Approving from the phone isn't possible, because Leader-One opens only on this PC.

This is a small tool, about two days. **The rest of the week fixes what using the new tools has shown.** 
| Day | Done |
|---|---|
| Mon | Design approved. List of faults in the new tools, worst first |
| Tue | Faults from the list |
| Wed | `tools/reminder/`, one small check for each thing, and the message |
| Thu | Settings: times, what to watch, send a test. Then faults from the list |
| Fri | Faults from the list, full tests |
| Sat | Pull request |

**Finished when:** for three days the message matches what the screens show, and closing Docker on purpose is reported.

---

## Reporter, 8 to 13 February

**Job:** show each client what changed this month, in one page they understand. A clear report is a reason to stay on monthly work.

- When a business becomes a client, a **"before"** picture is saved that day: Google rating, number of reviews, and website checks.
  It can't be taken later, so the base saves it from step 5 of the moving plan, before Reporter exists.
- On the 1st of each month it checks again and drafts a one-page report: what we did, what changed, what comes next.
- "What we did" is a short list a person types. Search and advert numbers are typed or pasted in this version **(my call)**.
- Every number has its date and source. If something couldn't be checked, it says so. If a number went down, the report says that too.
- It never claims our work caused a change unless a person writes it.
- It uses the Rajmudra look, as a new "Monthly report" template in Papertrail, through Quoter's private door.
- The owner approves each report before it is sent.

**Our own week,** every Saturday, for the owner only: emails sent, replies, calls, interested, samples, quotes, won, and rupees quoted and paid.
Counts first. Under 50 of anything, it says "too early to judge".

| Day | Done |
|---|---|
| Mon | Design approved, with one report drawn for an invented client |
| Tue | Clients list, "before" picture, monthly check of one business by reusing Leader's search and website checks |
| Wed | Report template in Papertrail, Claude's tool to write the short summary |
| Thu | Screens: Clients, Report, Our week |
| Fri | One report for a real client, or for Rajmudra's own listing if there is none yet |
| Sat | Fixes, pull request |

**Finished when:** the owner would send the report as it is, and "Our week" matches the other tools' own screens.

---

## Not in this plan

- Automatic calling, call recording, or sending WhatsApp messages in bulk.
- Putting sample websites online.
- Issuing invoices or recording payments in Leader-One. Papertrail does both.
- Using Leader-One from a phone or another PC.
- A support, finance or daily-numbers tool for Meeticulous. Its own agent plan covers those.

## What could go wrong

| Risk | What we do |
|---|---|
| Cold calls aren't allowed the way we would make them | Caller works fully on the warm list. Cold stays off |
| Few warm people to call in January | Mailer starts sending in step 0. Website applications are added by hand |
| Papertrail's fixes take longer than a day | Reminder gives up its spare days, and Quoter gets them |
| February's websites take all the time | The "before" picture is already saved by the base. Reporter's screens can wait |
| The PC has little memory and scraping uses most of it | Nothing new runs all the time. Pictures are made one at a time, never during a search |
| Nine or ten tools on the left are too many | They are in four groups: Find, Talk, Sell, Keep |

## Next step

Do step 0, then the base. Caller starts once the owner approves its design. Each tool gets its own design and task list on its Monday,
so what we learn from one tool can change the next.
