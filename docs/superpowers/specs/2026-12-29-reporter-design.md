# Reporter: show clients what changed

Status: **approved by the owner on 29 December 2026.** To be built on Sunday 3 January ([the week](../plans/2026-12-29-move-to-socket.md)).
The look and the clicks follow the [prototype](../../design/socket/prototype.html), which the owner accepted. Lines marked **(my call)** were not stated by the owner.

**Its one job:** show each client what changed this month, on one page they understand.
**It has failed if** a number is wrong or has no date, a fall is hidden, or it claims our work caused something when nobody said so.

## A month

1. The day someone becomes a client, the base saves their **first numbers**: rating, reviews and website, as we know them, each with its own date. If one is missing or older than 30 days, Reporter looks the same day.
2. **A month later, on the same day,** Reporter checks again and makes the job "Report for Sample Strength Gym". Then every month. The 31st becomes the last day of a shorter month.
3. A person writes **What we did** and **What comes next** in a few words. Claude can turn notes into two clear sentences.
4. The owner sees the exact page and presses **Approve**. It leaves by email as a PDF after the 10 seconds for Undo, or is saved to send by hand.
5. **Clients we already had** start when someone presses **Start reports**. Nobody gets one by surprise **(my call)**.
6. Next month's job is made by itself, until someone presses **Stop reports for this client**.

## The page

```
 (o o) Reporter
 Report for Sample Strength Gym
 What we did        [ Kept the website running. Added new timings.            ]
 What comes next    [                                                          ]
 ┌ Sample Strength Gym: December 2026 ──────────────────┐
 │                      1 December      1 January       │
 │ Google rating        4.3             4.4             │
 │ Reviews on Google    71              88              │
 │ Website              Opens           Opens           │
 └──────────────────────────────────────────────────────┘
 [Approve]  [Skip]  [Move to later]
 If a number falls, the report shows that too.
```

- Two columns for the first report, then three: **first day, last month, now**. Each number has its date.
- Something that couldn't be checked says "Not checked on 1 January", with the last known number and its date. Never a blank or a zero.
- Search and advert numbers can be typed as extra lines: name, last month, now, and where it is from **(my call)**.
- Words such as "because of", "thanks to our" and "guaranteed" bring a warning: "Can you show that?" It doesn't block.
- The page is in the client's language, with the brand's name, logo and colours.

## Our week

A second view of the list, for the owner only. Every Saturday, and any day it is opened:

emails sent, replies, calls, interested, samples, quotes and their rupees, new clients, paid rupees, posts, online replies and signups. This week, last week, and the last four.

- They are counted from the shared history, never from another tool's tables. So **every tool must write its history lines with the codes in [ARCHITECTURE.md](../../../ARCHITECTURE.md)**.
- Under 50 of anything it shows the number and "too early to judge", never a percentage.

## How it is built

| | Trade-off |
|---|---|
| **A. The page is made in Socket and printed to PDF with the browser on the PC (chosen)** | No number and no tax is needed, so nothing has to wait for Papertrail. Works for a company without Papertrail |
| B. A new template in Papertrail | The first plan. It is one more thing Sunday depends on, for a page that isn't an official paper |
| C. Only words in an email | Fast, but a client can't show it to a partner |

**This changes the first plan,** which had B **(my call)**.

Folder `tools/reporter/`: `group: 'keep'`, `access: 'team'`, `needs: ['chrome']`, `takes: ['report']`.

| From the base | What it does |
|---|---|
| `base.browser.pdf(html)` | Prints the page. Same rules as for Maker's pictures: nothing loaded from outside, one at a time |
| `base.look.google(customerId)` | Rating and reviews now, with the date. Uses Leader's search, so Docker must be open |
| `base.look.website(customerId)` | Opens or not, safe address, works on a phone, seconds to open |
| `base.numbers.save(customerId, look)`, `.of(customerId)` | The table `customer_numbers`. First numbers are the ones `setStatus` saved. If one was missing or older than 30 days, it is the first look after that |

`base.look` is Leader's checking code, moved to the base on Saturday because two tools now need it. If Docker is closed, the rating is "Not checked" and a person can type it, with the date.

| Table | Columns |
|---|---|
| `reports` | id, action_id, customer_id, brand_id, month, did, next, extra_json, numbers_json, state, made_from, approved_by, approved_at, approved_for, file, email_id, sent_at, how, user_id, created_at |
| `report_clients` | customer_id, brand_id, since, stopped_at |

**Refused by the database:** two reports for one client, brand and month, `sent` without an approval for exactly this page, and a report for a blocked customer.

**Routes** (under `/api/reporter`)

| | Who |
|---|---|
| `GET /jobs/:id`, `GET /reports/:id/pdf`, `POST /reports/:id` (save words and extra lines), `/look-again`, `/skip`, `/sent-by-hand` | team |
| `POST /reports/:id/approve`, `POST /clients/:id/stop`, `/start`, `GET /week`, `GET /settings`, `POST /settings` (the hour, and whether team members may write) | owner |

**History:** `report_sent`. **Jobs:** `month`, every hour: makes what is due and missing, from 10:00. A PC that was off that day catches up with one report, not several. Checks are done one client at a time and obey `CHECKS_OFF=1`.
**Claude's actions:** `reports_to_write` (notes and numbers) and `save_report_words`. Claude can't change a number, approve or send.

## Not in this version

Search Console, Analytics and advert accounts by themselves, graphs, and a client login.

## Finished when

1. A client whose rating fell, one whose website couldn't be opened, and one with no first numbers each get an honest page.
2. The owner would send the page as it is.
3. "Our week" matches the tools' own screens for a made-up week with every kind of line in it.
4. Opening the app twice on the day makes one report. A client who started on 31 January gets the next one on 28 February.
5. The checklist in [CLAUDE.md](../../../CLAUDE.md) is done.
