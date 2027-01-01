# Socket: what it is and how it behaves

Owner-approved on 29 December 2026: the names, the plug-in structure, the look and the clickable prototype.
Lines marked **(my call)** were chosen by Claude and can be changed by the owner.
How it is built is in [ARCHITECTURE.md](ARCHITECTURE.md), how it looks in [DESIGN.md](DESIGN.md), and what is finished in the [moving plan](docs/superpowers/plans/2026-12-29-move-to-socket.md).

## What it is

**Socket helps a small business find customers, talk to them, sell to them and keep them.** It runs on the owner's own PC.

- It is for small businesses and for the agencies that serve them. The first users are the owner's own brands.
- "Socket" is a working name for internal use. It is written in one place in the code, so it can change.
- Claude Code helps with writing. Every tool opens and does its basic job without it.
- Papertrail, Meeticulous, Gmail and X are connections. A company with none of them can still use Socket.

## The ten tools

Each tool has one job and a one-word name. A new tool's name ends in "er" too.

| Menu group | Tool | Its one job | What it hands on |
|---|---|---|---|
| Find | **Leader** | Finds new businesses | A business someone chose to keep |
| Find | **Prospector** | Picks who to write to from a list you bring | A person who fits |
| Find | **Poster** | Plans and writes posts | Nothing |
| Find | **Listener** | Collects what people ask for online, and makes sure something comes of it | An idea for Poster |
| Talk | **Mailer** | Writes and sends emails | A reply that needs a call, a sample or a quote |
| Talk | **Caller** | Tells you who to call next | A result, and the next step |
| Sell | **Maker** | Makes sample websites | A sample to send |
| Sell | **Quoter** | Prepares quotes and follows them up | A new client |
| Keep | **Reporter** | Shows clients what changed | A monthly report |
| Keep | **Reminder** | Makes sure nothing waits | One message to the owner each evening |

All ten are built in the week of 29 December 2026, two a day, in the order of the [moving plan](docs/superpowers/plans/2026-12-29-move-to-socket.md).

If an idea doesn't fit one of these jobs, it is a new tool or it isn't built. A tool never grows a second job.

## Words

| Word | Meaning |
|---|---|
| **Customer** | Any business stored in Socket, from the first contact on. Never "lead", "contact", "account" or "record" on a screen |
| **Client** | A customer who said yes to a quote |
| **Find** | A business Leader found that nobody has kept yet. It becomes a customer when someone presses Keep or does any work on it |
| **Job** | One thing a person has to do, with a day. It belongs to one tool |
| **Brand** | One of the owner's businesses, with its own mailbox, prices, look and voice |
| **Agent** | Claude doing one tool's writing by itself. It starts when work waits, and never calls, sends or approves |
| **Comment** | What a person wants to be different in a draft. The agent writes it again, and the earlier text can come back |
| **Run** | One time that an agent works, on a few things, for 15 minutes at most |
| **Never contact** | No tool may call, email or remind this person, for any brand |

## Places that never move

The menu on the left is always the same: Search, Today, Customers, the four groups of tools, Settings, and the person with a brand filter. The open tool shows its pages under its name.

**Today** is the home page. It holds every job from every tool, in this order:

1. Late
2. Waiting for your approval
3. Today
4. Later (folded)

At the top it says how many things wait and how many are late, with a button that opens the first one, and a tile for each tool that has work. Beside the list stands what was done today, counted from the history. New finds stay in Leader, under "New to check". They never fill Today.

**A tool's page** has a band that says what waits and holds one action, then only that tool's jobs. Its other pages, such as "Done lately", stand under its name in the menu. The same job looks the same in Today and in its tool.

**One thing of such a page,** a find, a website, an email, a question or a quote, opens beside the list like a job, with its own address. The list keeps its filters and its place.

**A reply from a customer** that comes in while the app is open is said once, with Open. It waits while someone is typing or while Undo stands there.

**A customer** opens beside the list of customers, and one button makes them the full page. They show how far they have come, the next job, everything every tool did for them, and their details.

**Search** (Ctrl K) finds customers, tools, settings and actions. "Write quote" from a tool uses the same box to choose a customer.

**Settings** has Tools, Agents, Hands-off mode, Brands, People, Never contact, Connections and Backup. A tool's own settings are one more line there.

**Agents** is for the owner only, and every agent is off until the owner turns it on. Caller's agent prepares calls: it writes the opening lines and a WhatsApp message, and a person makes the call. Stop ends the run that is going, and Pause holds everything.
An agent that doesn't know something may ask a person once. That thing waits for the answer. A second agent, the Checker, can read what the others wrote. It appears with the first agent whose drafts can be checked. Whatever it says, a person approves everything.

## How it behaves, everywhere

1. **Nothing is typed twice.** A tool that gets work from another tool opens with everything already known filled in.
2. **The next steps are the same everywhere,** with the same names, in this order: Call, Write email, Make sample, Write quote, and Make report for clients.
   One is suggested in green. A step that can't work, such as Call with no phone number, isn't shown.
   If its tool is off or not built yet, the step is saved as a plain reminder.
   **Call asks why** when we have never talked and they have not written to us: asked us to call, website enquiry, referral, or already knows us. Without a reason, there is no call.
3. **A person approves anything a customer sees.** The box shows exactly what the customer will get. The buttons are Approve, Change, Skip, Move to later.
   If the words change after approval, it needs approval again.
4. **Hands-off mode** is the only exception. The owner switches it on for one tool. Posts that name a person or a company still wait.
5. **Every change can be undone for 10 seconds.** Anything that leaves the PC waits those 10 seconds first.
6. **Never contact asks first,** and the safe answer is already chosen. It removes that customer's jobs from every tool at once. The person who chose it can undo it for 10 seconds.
   After that, only the owner can. Entries that Prospector made for a website, or for deleted details, can never be undone.
7. **After a job is done, the next one opens.** Nobody goes back to a list to find it.
8. **Adding someone we already have opens the old one,** if the phone number or email is the same.
9. **"Not checked" is never shown as "none".**
10. **No false claims.** Nothing invents a fact, a price, a customer quote or a result. A sample website says it is a sample and not the official one.
11. **Switching a tool off** hides it and stops its work. Its data stays, and its open jobs stay in Today as plain reminders.
12. **The words are short and calm.** The faces are the fun part. Details are in DESIGN.md.

## Who may do what

| | Owner | Team member |
|---|---|---|
| Find, call, write, make samples, prepare quotes | Yes | Yes |
| Approve an email or a sample | Yes | Yes |
| Approve a quote, a report, a post or an online reply | Yes | No |
| Prices, settings, people, backup, export | Yes | No |
| Allow a "never contact" person again | Yes | No |
| Prospector | Only if named | Only if named |

- The owner chooses which tools each person sees.
- A customer or a history line that came only from Prospector is shown only to people who may open Prospector.

Approving a report is **(my call)**. The rest is how today's app works or what the owner approved.

## Languages

- Screens are in English **(my call)**.
- What a customer sees is in their language: Marathi, Hindi or English. The person approving sees the English meaning below it, when there is one.

## Rules of thumb behind the design

These decided something. Use them to settle an argument, not as decoration.

| Rule | What it decided |
|---|---|
| Jakob: people expect what they already know | A list, and the details of one thing beside it, like email |
| Hick: more choices, slower choice | One green suggestion among the next steps |
| Miller: small groups are easier | Ten tools in four groups |
| Tesler: some work can't be removed, only moved | Socket fills in what it knows, so the person doesn't |
| Fitts: big and near is quicker | The main button is first and large. Never contact is apart from it |
| Doherty: fast answers keep people working | Every click answers in under 0.4 seconds. Longer work shows progress and can be left |
| Peak-End: people remember the end | "All done for today", with when to come back |

## Not doing

Cloud hosting, a phone app, a second PC, dialling by itself or recording calls, bulk WhatsApp, putting samples online, issuing invoices (Papertrail does),
a plug-in shop and automatic updates. Each waits for a real need and the owner's yes.

Before a first sale, a lawyer must answer the questions in the [architecture design](docs/superpowers/specs/2026-12-29-socket-architecture-design.md#if-it-is-sold).

## It has failed if

- it contacts someone who said no,
- a customer sees something no person approved, outside hands-off mode,
- it shows a customer a wrong price, tax number or made-up fact,
- something promised is forgotten, or the same customer is typed twice.
