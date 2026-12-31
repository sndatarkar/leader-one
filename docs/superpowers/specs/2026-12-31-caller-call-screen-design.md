# Caller: a call screen that dials through Phone Link

Status: **approved by the owner on 31 December 2026, with the pace of 30 ordinary calls and 40 in all.** The call screen and the message for a promised call are built.
It adds to [Caller's design](2026-12-29-caller-design.md). Everything there stays, unless it is named under "What changes in the approved rules".
Lines marked **(my call)** were chosen by Claude and can be changed by the owner.

## Why

The owner asked for a call screen like the one in Meeticulous: press a button, talk through the PC with Phone Link, and have everything about the customer in front of you.

Today Caller shows the number and says "Dial it on your own phone". So the person types ten digits into a phone, looks away from the screen,
and has to open another window to write down an email address.

**It has failed if** it calls someone who said never contact, calls anyone without a person pressing the button, loses what was typed during a call, or says a call was answered when Socket can't know that.

## What the owner gets

1. **Call opens Phone Link** with the number filled in.
2. **A timer** from the moment Call was pressed.
3. **Details to fill in during the call:** the person's name, email, another number, website.
4. **Answers to what people often say,** one press away.
5. **Quick notes** and **quick times** to call back.
6. **The last things that happened** with this customer.
7. **A message when a promised call is due,** also while another window is open.

8. **A safe pace:** the best calls first, and a stop before the phone number is at risk.

Stays as it is: the opening words in three languages, the results on keys 1 to 7, WhatsApp, Undo, and the next call opening by itself.

## A call, from start to end

1. The owner opens Caller. The first call opens beside the list. **Full page** gives it the whole width.
2. They press **Call 90000 10000**. Socket looks once more whether this person may be called, then hands the number to Windows. Phone Link opens, and the timer starts.
3. They talk through the PC, with the opening words and the details in front of them.
4. The customer gives an email address. It is typed into **Email**.
5. The customer says "Send me the details". The owner presses **2**. The timer stops, the email address is saved, and WhatsApp opens with the message ready.
6. The result is saved, with Undo for 10 seconds, and the next call opens. **It doesn't dial.** A person presses Call each time.

## The screen

On the full page, two columns. Beside the list (540 px) it is one column in the order: call, how did it go, what to say, details, what they may say, so far.

```
 (o o) Caller                                          ‹  ›  Close
 ----------------------------------------------------------------
 Call Sample Dental Care                 How did the call go?
 Dentist in Sadar.  Open customer          Interested     1
 You promised to call                      Send details   2
                                           Call back      3
 [Call 90000 10000]  [Move to later]       Not now        4
 90000 10000  [Copy number]                Not interested 5
 Since you pressed Call  2:14  [Stop]      No answer      6
                                           Wrong number   7
 What they last said                       Never contact
   "Call after 11"          29 December
                                         Note
 What to say   Marathi  Hindi  English     [                    ]
   Two short lines to open with.           + Owner not in
                                           + Asked the price
 Details                                   + Speak to someone else
   Person   [            ]
   Email    [            ]               So far
   Number   [            ]                 Reply            29 December
   Website  [            ]                 Email sent       26 December
   [Save details]                          No answer        24 December

 What they may say
   > What does it cost?
   > I am busy right now
```

## How each part works

### Call and Phone Link

- Windows has a standard link for phone numbers (`tel:`). Phone Link is registered for it on the owner's PC, checked on 31 December 2026. Windows may ask once which app to use.
- The number goes out as `+91` and ten digits. A number that was saved with another country's code keeps it.
- Before the link is opened, the server checks again and writes down the press. The day's stop, Never contact, a call somebody else has done, or a number that was changed meanwhile: then nothing opens, and the reason is said.
- The number and **Copy number** always stand below the button. So calling works without Phone Link too.
- A second press within two seconds does nothing **(my call)**.
- **On this PC, Call opens:** Phone Link (or the app Windows uses for calls), or only the number. This choice stands at the bottom of the call screen, because a team member can't open Settings, and is kept in the browser, because each person has their own Windows account and phone **(my call)**. It starts with Phone Link.
- No key dials. The number keys only save results.

**What Socket can't know:** whether Phone Link opened, whether anyone answered, and when the call ended. So no word on the screen claims it. "Answered" is still counted from the result a person chose.

### The timer

- It is called "Since you pressed Call", never "talk time", because ringing is part of it.
- It stops when a result is chosen, or with **Stop**. Calling another number starts it again at zero.
- It goes on while the person looks at another page of Socket, and survives the page being drawn again each minute. Loading the page again ends it.
- The seconds are saved with the call and shown in **Done lately**. They are counted nowhere else. A call dialled by hand has none, shown as nothing and never as 0:00.

### Details during the call

- Four boxes: person, email, another number, website. What is known stands beside or in them.
- A new email or number is **added**. The old one stays until someone marks it as wrong, as on the customer's page.
- **Save details** saves them with Undo, and the call stays open.
- If something is typed and not saved when a result is chosen, it is saved first. If it is refused, for example because the address is on the Never contact list, the result isn't saved yet. The reason stands beside the box, and nothing typed is lost.
- **Not interested, Wrong number and Never contact** don't save unsaved details by themselves. The screen asks: "Save the details too?" **(my call)**
- Undo after a result takes back the result. Details that were saved stay **(my call)**.
- Everything else about a customer is changed on their own page.

### What they may say

- A short list of what people often say, each with an answer. Pressing one opens it. They come from **Settings, Caller**, one list for each brand, at most eight.
- The owner writes them in the language they speak on the phone. There is one text for each answer, not three **(my call)**.
- The answers of Meeticulous aren't copied: they are about booking pages, and Meeticulous customers have their own calling desk.
- It starts with these four, which promise nothing. **The owner reads them before they are used:**

| They say | Suggested answer |
|---|---|
| Send me the details | Sure, I will send them on WhatsApp now. When may I call to answer your questions? |
| I am busy right now | No problem. When is better, later today or tomorrow? |
| What does it cost? | It depends on what you need. May I ask two questions, then send you a written price? |
| We already have someone | Good to know. Is there anything you wish worked better today? |

### Quick notes and quick times

- **Quick notes** add words to the note: Owner not in, Call in the evening, Asked the price, Has someone already, Wants to see a sample, Speak to someone else. The list is fixed in this version **(my call)**.
- **Quick times** stand above the day and time for Call back: In 1 hour, Today 5 pm, Tomorrow 11 am, Monday 11 am. One that has passed, or falls outside the calling days and hours, isn't shown.

### So far

The last five lines of the customer's history, with the day. It comes from the base, so a team member doesn't see what came only from Prospector.

### When a promised call is due

- At the promised time, Socket says "A promised call is due", with **Open**. It waits while someone is typing or on another call.
- **Also show it in Windows** is a switch at the bottom of the call screen. It starts off, and the browser asks for permission once. The Windows message says only "A promised call is due", without a name or number, because others may see the screen.
- It works while Socket is open in a browser tab, also in the background, where it can come up to a minute late. With no tab open, or the PC asleep, nothing is shown. The call then stands under Late.
- An ordinary call that you moved to a time is not a promise, so it isn't said.
- With one brand chosen, only that brand's promised calls are said **(my call)**.
- With several tabs open, a tab where you are on a call holds the message back, and the tab in front says it.
- A call without **Stop** or a result counts as over after an hour **(my call)**, so a forgotten timer doesn't hold back every message.
- Only calls with a time the customer chose. Each is said once in each browser.

### The safe pace

The owner asked for the most results while staying inside the limit. The thing to protect is the phone number: at the first violation **every** number of the sender can lose outgoing calls for 15 days, and at the second for a year.

**What the rules say,** read on 31 December 2026. This is our reading, not legal advice.

| Rule | Where it stands |
|---|---|
| 5 different people complaining within 10 days starts action. 3 are enough if the operator's system also flags the number | [TRAI 2025](https://www.trai.gov.in/sites/default/files/2025-02/Regulation_12022025.pdf), [TRAI, 18 September 2026](https://www.trai.gov.in/sites/default/files/2026-09/PR_No119of2026.pdf) |
| A question from a customer allows business calls for 7 days. It must be in writing or digital, and kept | TRAI, 18 September 2026 |
| Calls started by software "without direct human dialing" must be declared to the operator first | TRAI, 18 September 2026 |
| Operators watch calls a day, how many different people, how short the calls are, and how few come in | TRAI 2025. **It gives no numbers** |
| More than 50 calls a day, then: over 60% different people, under 10 seconds on average, or over half unanswered | [TRAI's 2024 proposal](https://www.trai.gov.in/sites/default/files/2024-10/CP_28082024.pdf) only. The real numbers may be lower |

The 2026 rules start 30, 60 or 90 days after publication. Which date belongs to the 7 days wasn't found, so Caller treats it as in force.

**What Caller does (numbers are my call):**

- **30 ordinary calls a day, 40 in all.** The last 10 are kept for promised calls. An ordinary call that we move to a time stays ordinary. This stays under 50 and leaves room for calls made outside Socket, which it can't count. In the owner's hours, 10 to 12 and 1 to 4, that is 8 calls an hour.
- **At 40 the Call button stops** until the next calling day and says why. Every press counts, also a second one to the same person. It counts for each person who calls, because each uses their own phone. Settings can lower 30 and 40, never raise them above that.
- **Best calls first:** promised times, then people who wrote in the last 7 days with the newest first, then the rest.
- **The 7 days are shown:** "Wrote on 29 December. 5 days left." Older than that, or never in writing, it says "No written question in the last 7 days. Email them first", and the call stands last. For a promised call it leaves out "Email them first". The person decides. A client is not marked.
- **Two "Never contact" results in 10 days** hold back ordinary calls until the owner has looked and pressed **Carry on**. Promised calls stay.
- **When half of the last 20 calls weren't answered,** it says so and suggests another time of day. A new try shows when the last one was.
- Three tries, then no more, as today.

**What it never does:** use several SIM cards to get around the stop, make calls only to look normal, or hide the number. All numbers of one sender are punished together.

**Not settled:** TRAI's papers we read don't say plainly that selling calls to people who asked may be made from an ordinary 10-digit number. The owner asks their phone company this one question before calling every day: "May I call customers who wrote to us from this number, about 30 a day, dialled by hand from my PC?"

## What changes in the approved rules

| Where | Today | After |
|---|---|---|
| PRODUCT.md, "Not doing" | dialling or recording calls | dialling by itself or recording calls |
| Caller's design, "Not in this version" | Dialling or recording from the app | Automatic dialling and recording |
| Caller's design, "The screen" | Call only shows the number | Call opens Phone Link and shows the number |
| Caller's design, the list | Up to 200 calls a day can be set. Order by time, then first tries | At most 30 ordinary calls and 40 in all. Order as in "The safe pace" |
| README, "Call customers with Caller" | You dial on your own phone | How to connect Phone Link, and how to call without it |

**These don't change:** no cold calls until the owner has a permitted way to call. Call still asks why when we have never talked. Meeticulous customers aren't offered Call. Claude never sees a number and can't call.

## Ways to do it

| | Good | Bad |
|---|---|---|
| **A. The link for phone numbers (chosen)** | Costs nothing. Uses the owner's phone and number. Small change, and works with another calling app too | Socket doesn't know whether they answered |
| B. A cloud calling service | Knows answered, ended and how long. Can record | A monthly bill, an account and a new number. Customers' numbers go to another company |
| C. A program that presses Phone Link's buttons | Might see when a call ends | Breaks when Phone Link changes, and could press Call for the wrong person |

The owner saw A on 31 December and asked for this design.

## How it is built

Two pull requests, each useful alone.

**1. The call screen,** in `tools/caller/` only.

- `screen.mjs`: the parts above. Everything typed and the timer live in `S`, as today, so a redraw loses nothing.
- `rules.mjs`: pure functions for the link, the quick times, the quick notes and showing seconds.
- `db.mjs`: change number 2 adds `calls.seconds INTEGER`, empty for old calls. It also adds a table `dials` (id, action_id, customer_id, user_id, at), which refuses a blocked customer like `calls` does. An older version of the app still works with both. The answers and the lower limits join the settings under `caller`.
- `GET /api/caller/jobs/:id` also gives the brand's answers, the last five history lines, and the person, email addresses and website. The route stays `team`, and reads through the base with the user.
- `POST /api/caller/jobs/:id/dial` (`team`) is new. It checks, writes the press and gives back the link, or the reason why not. So the stop holds with an old page and two open tabs.
- `POST /api/caller/jobs/:id/result` also takes `seconds`: a whole number from 0 to 14,400, or nothing. Anything else is refused.
- Details are saved through the route that exists, `/api/base/customers/:id/change`. No new one.
- Two columns come from the width of the details, not of the window.

**2. The message for a promised call.** The frame draws messages, so this part is in `base/ui/frame.mjs`, beside "A reply came". It needs its own minute, because the frame's look at Today stops while the tab is in the background.
ARCHITECTURE.md gets its line first.

No new package, service or background program.

## Tests, written first

- The link: ten digits, `+91`, a leading 0, a landline, Marathi digits, a foreign number, and rubbish, which gives no link
- Never contact, a call that was done, and a changed number: the link isn't opened
- A second press doesn't dial twice, and opening the next call never dials
- The 40th press works and the 41st is refused, also from two tabs at once. A new calling day starts at zero, in India time
- Ordinary calls stop at 30, promised ones go on to 40. Settings refuse more
- The order, and the 7 days on the last hour of day 7, just after it, and for someone who never wrote
- Two "Never contact" in 10 days hold back ordinary calls. After Undo they don't
- Seconds: saved, empty, too long, negative, not a number. An old database with calls in it gets the new column and keeps every call
- Details typed and not saved: saved before the result. Refused: the result isn't saved and nothing typed is lost
- Not interested, Wrong number and Never contact with unsaved details ask first
- Quick times on a Saturday evening, a Sunday and just before closing
- A team member sees no history that came only from Prospector, and can't change the answers in Settings
- Answers, names and notes with HTML in them are shown as text
- A due call is said once, without a name in the Windows message, and not while someone types

## What still has to be tried

No call was placed for this design. **Before the first pull request is built,** the owner calls their own second number through Phone Link and says:

1. **Does it ring at once, or does Phone Link wait for its own Call button?** If it waits, one line is added below the number: "Press Call in Phone Link". Nothing else changes.
2. **Is the sound good enough for customers,** with the PC and with a headset?

If the sound isn't good enough, the setting "only the number" gives everything else on this page, and the call is made on the phone.

## Not in this version

Automatic dialling, recording, showing who is calling in, reading Phone Link's call list, cold calls, several people sharing one list live, and calls for Meeticulous.

## Finished when

1. The owner made ten real warm calls through Phone Link without typing a number.
2. An email address was typed during a call and stood on the customer's page afterwards.
3. A promised call was announced at its time while another window was open.
4. A never-contact customer can't be dialled from the screen, tried with an old page still open.
5. The list in DESIGN.md, "Before a screen is finished", and the checklist in CLAUDE.md are done, and the tests of all tools pass.

## What the owner decides

1. **Yes or no to this design.**
2. The four suggested answers under "What they may say": keep, change or drop.
3. The two answers from the test call.
4. The pace: 30 ordinary calls, 40 in all.
5. The phone company's answer about calling from an ordinary number.
