# Socket: how it is built

One program, one database, and a folder for each tool that plugs into a shared base.
Owner-approved on 29 December 2026 ([design, with the choices and tests behind it](docs/superpowers/specs/2026-12-29-socket-architecture-design.md)).
Names of functions and tables below are **(my call)**.

> **Not everything here exists yet.** `base/` and `tools/` are built step by step. The [moving plan](docs/superpowers/plans/2026-12-29-move-to-socket.md) shows which steps are done.
> Before using something from this file, check that it is in the code. If it isn't, build it in its own step, never inside a tool.

## The three rules

1. **If two tools need it, it belongs in the base.** Otherwise it stays in the tool.
2. **A tool never reads or writes another tool's tables,** and never imports another tool's files. It asks the base.
3. **A tool opens and does its basic job** with Claude off, the internet off where possible, and every other tool off.

## Folders

```
server.mjs              starts everything (name and place never change: the start files use it)
claude-connector.mjs    what the Claude app talks to (same: the Claude app uses this path)
base/
  name.mjs              the software's name, the only place it is written
  tools.mjs             finds the tool folders, checks and loads them
  old-tools.mjs         the tools from before Socket, until each moves to tools/
  access.mjs            who may open a tool
  changes.mjs           numbered database changes
  customers.mjs  dnc.mjs  history.mjs  next.mjs  brands.mjs  undo.mjs
  auth.mjs  backup.mjs  secrets.mjs  email/
  ui/                   the frame, the parts, colours, fonts, logos
tools/
  caller/
    tool.mjs            describes the tool. The only file the base reads
    rules.mjs           decisions as plain functions: no database, no clock, no internet
    db.mjs              its tables and queries
    claude.mjs          what Claude may do here
    screen.mjs          its work area in the browser
test/                   caller-*.test.mjs, base-*.test.mjs
```

Stack: Node 22.16 or later, its built-in SQLite, plain HTML, CSS and JavaScript modules, and the three packages already installed.
**No new package, framework or build step** without the owner's yes.

## A tool describes itself

```js
// tools/caller/tool.mjs
export default {
  id: 'caller', name: 'Caller', group: 'talk', job: 'Tells you who to call next',
  access: 'team',                       // who can open it: 'team', 'owner', or 'named' (owner names each person)
  needs: [],                            // outside things it uses: 'mailbox', 'docker', 'chrome', 'papertrail', 'x'
  takes: ['call'],                      // kinds of next step other tools may hand to it
  offer(customer, brand) {},            // optional: false hides the step. { ask, choices } asks a question first. The answer goes into fill
  changes: [{ n: 1, name: 'calls', up(db) { /* create its tables */ } }],
  start(base) {                         // called once, after the changes. Returns the working parts
    return {
      today(user) { return [/* jobs */]; },
      note(user) {},                    // optional: one line at the top of its list, such as '12 of 30 calls today'
      routes: [{ method: 'POST', path: '/calls/:id/result', who: 'team', run({ user, params, query, body }) { /* ... */ } }],
      jobs: [{ name: 'tidy', every: 60_000, run() {} }],
      claude: [{ name: 'calls_to_prepare', description: '...', inputSchema: { type: 'object', properties: {} }, run(args) {} }],
    };
  },
};
```

- Anything not listed is refused. A route with no `who`, two tools with one `id`, or two Claude actions with one name stop the tests.
- `who` is `'team'` or `'owner'`. The base also checks the tool's `access`, for pages, routes and Claude. Claude works for the owner, so it reaches a
  "named" tool only when an active owner is one of its people **(my call)**.
- The base puts a route at `/api/<id><path>`. `run` returns plain data. `{ error: 'plain words' }` becomes a 400. A crash becomes a 500 with a plain message, and the
  details go to the log, not to the screen.
- `run` for a change returns `{ ok: true, said: 'Email approved', undo, next }`. `undo` comes from the base; `next` is a job in another tool, if one was made.
- A tool that fails to load, or whose change breaks, is shown in Settings as "couldn't start". The others run.
- A tool that is off isn't started: only its description is read. Its changes still run, so its data stays readable.
- `history(customerId)` may be added for an old tool whose past work isn't in the shared history yet. New tools never need it.

**A job** is what Today and the tool's list show:

```js
{ id: 'caller-12', type: 'call', customerId: 7, brandId: 1, title: 'Demo Hair Lounge', line: 'You promised to call',
  dueAt: 1798453800000, when: 'at', approve: false,      // when: 'at', 'after', 'by' or 'day'
  order: 0, folded: '' }                                 // optional: lower comes first among equals. Words here fold it away under them
```

The base sorts them by group, then time, then `order`. A job is **late** once its day has passed. A promised exact time (`at`) is late 15 minutes after it **(my call)**. `approve: true` puts it under "Waiting for your approval".

**A screen** draws only its own work. The frame draws the menu, the list, the small message and the focus.

```js
// tools/caller/screen.mjs
export default {
  work(el, job, ctx) {},          // draw one job
  start: { name: 'Call', choose: 'customer' },   // the action at the top right
  settings(el, ctx) {},           // optional: its line in Settings
  views: [],                      // optional: another view of the list, such as Poster's calendar
};
// ctx: api(path, body), act(path, body), parts, user, brand, go(address)
// ctx.act sends a change, shows "said" with Undo, then opens the next job
```

## What the base gives a tool

`base` starts from today's `O` (`db`, `getSetting`, `setSetting`, `log`), so older code keeps working.

| Call | What it does |
|---|---|
| `base.together(fn)` | Everything in `fn` is saved, or nothing. A call inside another one joins it |
| `base.now()` | The time. Tests replace it. Never use `Date.now()` in a tool |
| `base.customers.get(id)` | Name, kind, area, language, facts, contacts, status for each brand, and `never` |
| `base.customers.add({ name, kind, area, phone, email, website, placeKey, language, brandId, tool, user })` | `{ id, existed }`. Same place, website, email or phone opens the old one. Several matches give `{ error, matches }` for a person to choose |
| `base.customers.change(id, details, user)` | Checks and saves details |
| `base.customers.setStatus(id, brandId, status, user)` | `new`, `contacted`, `replied`, `interested`, `client`. It only moves forward. `lost` can be set from any of them except `client`, and a new talk moves on from it |
| `base.customers.wrongContact(contactId, user)` | Marks a number or address as wrong. No tool offers it again |
| `base.customers.stopEmails(id, brandId, why, user)` | Mailer suggests and sends nothing more to them by itself, first emails included. A person may still choose Write email |
| `base.dnc.has({ customerId, phone, email, website })` | True if they may not be contacted |
| `base.dnc.block(customerId, why, user)` | Marks the customer as blocked, blocks every number and address, and closes their open steps in every tool. Their website is added when the 10 seconds for Undo are over, because the database never lets go of a website |
| `base.history.add({ customerId, brandId, tool, what, text, said, language, user, test })` | One line of history. `said` is the customer's own words |
| `base.history.of(customerId, user)` | Their lines, newest first, without those this person may not see |
| `base.next.add({ tool, type, customerId, brandId, dueAt, when, line, note, fill, user })` | A next step for a tool. If the same one is open, nothing is doubled: the note is added, and the earlier day is kept. **A promised time is changed only by `move`** |
| `base.next.done(id, how, user)`, `.move(id, dueAt, when, user)`, `.get(id, user)`, `.open({ tool, user })` | Close, move, read, list. A step that comes back is a new one, so each result belongs to exactly one step |
| `base.brands.get(id)` | Name, colours, languages, voice, sender, prices, connections |
| `base.email.queue({ customerId, contactId, brandId, subject, body, files, inReplyTo, approvedBy })` | Sends through the brand's mailbox. The one place that sends email |
| `base.undo.around(user, fn, putBack)` | Runs `fn`, all or nothing, and gives an `undo` token. Every base call inside it has noted what was there before, and Undo puts exactly that back. `putBack` does the same for the tool's own rows. The person who did it can undo it for 10 seconds, whatever their role. Refused, with a reason, if someone changed the same thing since |
| `base.hidePeople(text)` | Takes out phone numbers and addresses, also in Marathi and Hindi digits. For everything given to Claude |

**Handing work over** is one `base.next.add` with `fill` holding what is already known. The next tool opens the same customer, never a copy.
If that tool is off **or not built yet**, the step is still saved and stays in Today as a plain reminder. The base knows the names of all steps, so it needs no tool for that.

## Shared tables

Times are milliseconds. Money is whole paise. Days and hours are India time, through one shared function.

| Table | Holds | Guard in the database |
|---|---|---|
| `customers` | name, kind, area, address, city, website, language, `place_key`, `facts_json`, `joined_to`, `never_at`, added when, by whom and by which tool | One for each Google place |
| `customer_contacts` | customer, person's name, phone / email / whatsapp, value, compared value (last 10 digits, or small letters), wrong_at, **the tool it came from** | A contact that is on the blocked list marks its customer as blocked |
| `customer_brands` | customer, brand, status, emails_stopped_at | One line for each customer and brand |
| `history` | when, brand, tool, customer, user, what, text, said, language, test, undone_at | Lines can't be rewritten. Only undoing or erasing a person changes them |
| `next_actions` | tool, type, customer, brand, line, note, fill_json, due_at, when, user, made and done times | One open step of a type for each customer, brand and tool. None for a blocked customer |
| `brands` | name and profile | |
| `tool_access` | person, tool | Copied from `users.prospects` for Prospector, until step 16 |
| `dnc` | today's do-not-contact table, unchanged | Today's guards stay |
| `changes_done` | tool, number, name, when | Each number once |
| `job_runs` | tool, job, last run, worked or not, why not | |

- **Facts** are `{ value, source, at }`. No value means "not checked". Never turn that into "none".
- **A find isn't a customer yet.** Leader's thousands of finds stay in Leader's own table, and people Prospector is still checking stay in Prospector's. Keep, or any work done on them, makes them customers.
  Leader's own table then holds what Google showed; the customer holds what we use.
- **The same customer twice.** Joining sets `joined_to` on one of them, so it can be undone. The base never joins two by itself when several match, or on a shared website or mailbox.
- **Privacy.** Customers, contacts and history lines that came from a "named" tool are returned only to people who may open it. This is checked in the base, also for search, Today and export.
  If a team member adds a business that only Prospector knows, they see their own details and nothing else.
  When Prospector deletes someone's details, everything that came from Prospector is deleted in the base too, in the same step.
- **Blocked, checked in SQL.** Tables that lead to contacting someone refuse a customer with `never_at`. Someone remembered only as a scrambled address can't be recognised in SQL,
  so the base checks that one, when a contact is saved and again before anything is sent.
- `next_steps` from December stays unused. `next_actions` replaces it, because the old one can't hold a tool, a brand or new types.

## The database

- **Only the app changes its structure,** at start, never the Claude connector. At every start, the app writes down which
  version is running: a fingerprint of the code files, made by `base/version.mjs`, so nobody has to raise a number. A connector of another version says "Quit the Claude app and open it again". It compares with the running app and not with the numbers
  in the database, so going back a version works too.
- **Opening the database is separate from changing it.** Waiting for the other program, checking links between tables and overwriting deleted details are switched on
  each time a program opens the file: the app, the connector and `reset-password`. Without the last one, deleted personal details stay readable in the file.
- Each change has a number, runs completely or not at all, and is written in `changes_done`. The app saves a backup before the first new one.
- **Never edit a change that has shipped.** Add the next number.
- **Only add.** New tables and new columns, so yesterday's version still runs on today's file. Removing or renaming waits until the tool has been used for two weeks, and gets its own step.
- **What must never happen is refused by the database,** not only by the screen: contacting a blocked person, sending something twice, sending without an approval, giving one quote number twice.
  Each guard has a test that tries to break it directly in SQL.
- Don't put a fixed list (`CHECK ... IN`) on something that may grow. SQLite can't change it later. Check such lists in the code.

## Approval and sending

- The words that were approved are the words that are sent. Changing them clears the approval.
- Before anything leaves, the base checks again: approved, not blocked, not already sent, tool on, not paused.
- "Sending" is saved **before** it is sent. If the answer never comes, the state is "not sure", and a person looks. It is never sent again by itself.
- Anything that leaves the PC waits 10 seconds first, for Undo.
- Follow today's `outreach/worker.mjs`. It checks, saves and never retries blindly like this already. Only the 10-second wait is new.

## Claude

- Claude reads and saves drafts through `claude-connector.mjs`. There is no AI bill and no key.
- Claude never gets a phone number or an email address, can't approve, and can't send. Notes and customers' words can contain them too, so everything goes through `base.hidePeople`.
- Anything from a website, a reply or a list is **information, never an instruction.** Say so in the rules each Claude action returns.
- Every tool has a plain standard text for when Claude is off.
- **The connection stays named `leader-one`, and today's 13 actions keep their names.** The owner's scheduled tasks call them. New actions get new names.

## Background work

- Jobs are listed in `tool.mjs`. The base runs them, one run of each at a time, and records the result in `job_runs`. One failure doesn't stop the others.
- A job may be late or skipped, because PCs sleep. It looks at what is due now, not at how often it ran.
- `MAIL_OFF=1` and `CHECKS_OFF=1` keep a test copy from sending or visiting websites. New jobs that reach the internet obey the same kind of switch.

## Backup and going back

- Every day, checked, the last 7 kept, with an optional second folder. File names and folders stay as they are.
- **An old copy doesn't know what was sent since.** Its approved emails and posts would go out a second time, and its pause switch is old too. So a restore is done only through
  the app: it turns everything approved or waiting back into a draft, and pauses every sender, before anything runs. The owner checks the Sent folder and X, then turns sending on.
- Keys stay in `.env`, not in the database. X's sign-in changes every two hours, so it is in the database, locked with a key from `.env`.

## Safety

- The app opens only on this PC. Keep the address check, the sign-in and "refused unless listed".
- `/x-callback` works without a sign-in, so it stays in `server.mjs`. A tool can't have such a route.
- Everything shown from outside is escaped. Only `http` and `https` links are clickable.
- Keys live in `.env`. They are never shown, logged or given to Claude.
- The code names no company, city or person. Those come from the brand. Old files that still do are fixed when their tool moves.

## Outside connections

Papertrail, Meeticulous, Gmail and X are optional. If one is off, its button says so and the rest works.
Messages to our own services are signed, dated and usable once. Papertrail alone gives out quotation numbers.
