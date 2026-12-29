# How the software is built: the design and why

**Status: B, plug-in tools, accepted on 29 December 2026.** The rules to build by are in [ARCHITECTURE.md](../../../ARCHITECTURE.md), which wins where the two differ. This file keeps the reasons.
Nothing here is built yet. "Socket" is the working name, for internal use.
Lines marked **(my call)** are choices the owner has not made; correct any of them.

## Why

Leader, Mailer, Poster and Prospects were built one at a time. Five more tools are planned. The owner wants one product that is
easy to operate, can grow, works with several brands, runs on one PC, and could be sold.

## What is in the way today

| Today | Why it hurts at nine tools |
|---|---|
| Adding Prospects changed at least 6 shared files | Every new tool can break the old ones |
| All screens are in one page file, all in one menu | Two tools can't be worked on safely at the same time |
| Businesses and people sit in 3 separate lists | No full history for one customer, and details typed twice |
| Two separate email systems | Every fix is made twice |
| Company names, city and voice are written in the code | Another company can't use it |
| The app and the Claude connector both change the database when they start | An old copy of one can disturb the other |
| Restoring a backup means moving files by hand | A non-technical person can't do it |

What works and stays: Node with 3 packages, one database file, the safety rules inside the database, daily checked backups,
sign-in and roles, opening only on this PC, and the tests.

## Approaches

| | A. Tidy | **B. Plug-in tools (recommended)** | C. Separate programs |
|---|---|---|---|
| What it is | Today's app, cleaned up. Each tool is still wired in by hand | One program and one database. Each tool is a folder that plugs into a shared base | Nine small programs, each with its own data |
| New tool | Changes several shared files | Adds one folder | Adds one program to install, start and update |
| One customer's history | Possible | Built in | Must be copied between programs |
| Do-not-contact | Enforced by the database | Enforced by the database | The database can't enforce it across files |
| Switch a tool off | By hand in the code | A switch in Settings | Stop a program |
| If one tool fails | Can stop everything | Its jobs and screens fail alone. A full crash still restarts the app | Others keep running |
| Work before Caller | Least | Some: the base and one tool moved | Most |

Cloud hosting is ruled out by the owner's decision that it runs on the owner's PC.

**Why B.** It is A plus one rule: every tool describes itself in the same way. It adds no server, no framework and no new package.

**Tried on 29 December 2026, with made-up data in a temporary folder:**

- One database refused a call to a blocked number. With one file per tool, SQLite would not accept the same guard, and the blocked
  number was saved.
- Of nine plug-in tools, one was broken and one switched off. The other seven worked. The switched-off tool could not be reached, and its folder stayed.
- A database change that failed halfway left nothing behind.
- Nine empty programs used about 576 MB of memory, and one used about 64 MB.
- A copy of today's app with its own Node opened without Node being on the path. The folder was 109 MB.

## The base and the tools

```
socket/
  base/      sign-in, settings, brands, businesses and people, do-not-contact, history,
             next actions, approvals, email, backup, database changes, Claude, design parts
  tools/
    leader/  mailer/  poster/  prospector/  caller/  maker/  quoter/  reminder/  reporter/
```

**Rule 1.** If two tools need it, it belongs in the base. Otherwise it stays in the tool.
**Rule 2.** A tool never reads or writes another tool's tables. It asks the base.
**Rule 3.** A tool must open and do its basic job without Claude, without the internet where possible, and with every other tool off.

Each tool folder has one description file:

| Part | Meaning |
|---|---|
| `id`, `name`, `group` | Name and place in the menu: Find, Talk, Sell or Keep |
| `screens` | Its pages, and who may open each one |
| `routes` | What its pages can ask for, and who may ask |
| `changes` | Its numbered database changes |
| `today` | What needs a person now |
| `history` | What it did for one business |
| `jobs` | Its background work and how often it runs |
| `settings` | Its part of the one Settings page |
| `claude` | What Claude may do in it |

Anything not listed is refused. A screen or route with no role is a mistake that stops the tests.

## Shared records

| Record | Rule |
|---|---|
| Business | Stored once. Leader's finds, Prospector's and hand-added ones become this when someone keeps them or works on them |
| Person | Belongs to a business. Can have several numbers and addresses |
| Do not contact | Stored once, for **every brand** (my call: the safest choice, and it already covers Mailer and Prospects together) |
| Event | One line of history: which brand, tool, person and business, what happened, when |
| Next action | One list: call, reply, quote, report. Has a date and an owner |
| Approval | One list in Today, asked from each tool. The words stay in the tool's own table, so there is never a second copy that differs |
| Brand | See below |

**Same business twice.** The base joins records only on the same Google place, website, email or phone. Shared
hosts, shared mailboxes and doubtful matches go to a person, who decides. A join can be undone.

**Handing work over.** Leader finds a business. Caller opens the same record, not a copy. "Send a quote" makes a next action for Quoter
with the business and brand already filled in. If Quoter is off, the action stays in Today as a plain task.

## Brand profile

One install holds several brands. Each has: name, logo, colours, city, languages, voice rules, sender and signature, offers and prices,
quotation template, mailbox, connections, and which tools it uses.

- Rajmudra and Meeticulous become profiles. The code names no company.
- Profiles live in the database and a private brand folder, never in the public repo.
- A new company starts with an empty profile and a short set-up.

## Outside connections

Papertrail, Meeticulous, Gmail and X are optional. If one is off, its button says so and the rest works.

- Every message to our own services is signed, dated and used once.
- Keys are typed in Settings by the owner and kept in a private file outside the code. They are never shown again.
- Papertrail stays the only place that issues Rajmudra quotation numbers.

## Everyday operation

| Subject | Decision |
|---|---|
| Roles | Owner, and Team member (today's GTM Engineer). The owner chooses which tools each person sees |
| Switch a tool off | Menu, pages, jobs and Claude access stop. Its data stays. Turning it on brings everything back |
| Remove a tool | Not in version one. Off is enough (my call) |
| Database changes | Numbered. The app saves a backup, runs each change completely or not at all, and records it. Only the app changes the database, never the Claude connector |
| Backup | Every day, checked, 7 kept, with an optional second folder. Also covers brand logos. Keys are left out, and the screen says so |
| Restore | A button: choose a day, see what it holds, confirm. The current data is saved first |
| Updates | The owner presses Update. Backup first, then the new version. If it won't start, the old version and its backup return |
| Errors | Said in plain words where the person is working, with what to do next. Listed in Settings. Reminder reports what is broken |
| Devices | One PC. No phone or second PC yet, because that needs sign-in over a network |

## If it is sold

**Sell paid set-up plus a yearly plan for updates and support (my call).** The app keeps working when the year ends; only updates and
support stop. A one-time licence pays for no support. A strict subscription needs an online check, which goes against working locally.

- **Install:** one folder with Node inside, so nothing technical to install first. Today's Google Maps search also needs Docker. The search
  program is published as a Windows file too, which may remove Docker. That is **not tested**.
- **Windows warning:** Microsoft says unsigned apps get a strong SmartScreen block, and a normal certificate still shows prompts until
  the app earns a reputation. Microsoft Store apps avoid it. For the first few buyers, we install it with them.
- **Privacy:** the buyer's data stays on the buyer's PC. We see it only if they share it during support.
- **Public repo:** it has no licence. Others can read and fork it on GitHub but get no permission to use it. Make it private before selling;
  copies made earlier can't be called back.
- **Parts we use:** the installed packages have permissive licences (MIT, ISC, BSD and similar). The font is under the OFL and the map
  search program under MIT. Their notices must ship with the app.
- **Docker Desktop:** free for a business with fewer than 250 employees **and** less than $10 million in yearly revenue.

**Needs a lawyer before the first sale**

1. **Google Maps.** Google's terms forbid mass downloads, bulk feeds, selling any part of Maps and making a new product based on it.
   As written, Leader's Maps search conflicts with this. **It applies to our own use too.** Until a lawyer answers, a sold copy leaves the Maps search out and starts from the buyer's own list.
2. **India's data protection law (DPDP).** Its main duties start in May 2027. The business using the software carries the main responsibility.
   Ask which published business details are outside the law, and what we must give buyers.
3. **Cold email and calls**, the sales agreement, refunds and support limits.

## Not doing now

No cloud, separate servers, screen framework, desktop wrapper, plug-in shop, online licence check or automatic updates. Each waits for a real need.

## Left for later steps

- The look, the menu and the rules are done: see [DESIGN.md](../../../DESIGN.md), [PRODUCT.md](../../../PRODUCT.md) and the [moving plan](../plans/2026-12-29-move-to-socket.md).
- The spreadsheet reader is loaded from the internet in version 0.18.5, which has two published security problems fixed by 0.20.2.
  The moving plan starts by storing a fixed version inside the app.

## Sources

[Google Maps terms](https://www.google.com/intl/en_au/help/terms_maps/) ·
[Docker licence](https://docs.docker.com/subscription/desktop-license/) ·
[Windows signing](https://learn.microsoft.com/windows/apps/package-and-deploy/code-signing-options) ·
[DPDP dates](https://www.taxmann.com/post/blog/analysis-indias-dpdp-act-and-rules/) ·
[Repos without a licence](https://choosealicense.com/no-permission/) ·
[Spreadsheet reader advisory](https://cdn.sheetjs.com/advisories/CVE-2024-22363.html) ·
[Map search program](https://github.com/gosom/google-maps-scraper)
