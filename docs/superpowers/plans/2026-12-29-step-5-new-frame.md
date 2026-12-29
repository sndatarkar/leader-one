# Step 5: the new frame

> Built by several agents at the same time in one worktree. **Touch only the files in your own row. Don't commit, don't switch branch, don't use git stash.** Never touch `leads.db`, `.env`, `backups/` or `D:\Projects\leader-one` outside this worktree. No internet, no new package.

**Goal:** the new menu, Today, Customers, one customer, Search, Settings and first-time setup, as in `docs/design/socket/prototype.html`. The old page moves to `/old` and keeps working.

**Read:** DESIGN.md (all), PRODUCT.md (Today, Customers, Settings, Words), the prototype for looks and words. The prototype keeps made-up data in the page; ours comes from the routes below. Its yellow practice strip is not part of the app.

## Who builds what

| Row | Files |
|---|---|
| Server | `base/routes.mjs`, `base/list.mjs`, `base/tools.mjs`, `base/old-tools.mjs`, `base/old-today.mjs`, `base/brands.mjs`, `base/version.mjs`, `server.mjs`, `outreach/*.mjs`, `try.mjs`, `.gitignore`, `test/base-routes.test.mjs`, `test/base-today.test.mjs` |
| Parts | `base/ui/style.css`, `base/ui/logos.mjs`, `base/ui/parts.mjs`, `test/ui-parts.test.mjs` |
| Frame | `base/ui/index.html`, `base/ui/frame.mjs`, `base/ui/today.mjs`, `base/ui/tool.mjs`, `test/ui-frame.test.mjs` |
| Customers | `base/ui/customers.mjs`, `base/ui/customer.mjs`, `base/ui/find.mjs`, `test/ui-customers.test.mjs` |
| Settings | `base/ui/settings.mjs`, `base/ui/setup.mjs`, `test/ui-settings.test.mjs` |
| Old page | `public/index.html`, `test/ui-server.test.mjs`, `test/base-name.test.mjs`, `test/base-version.test.mjs`, `docs/REFERENCE.md`, `README.md` |

## Rules for every browser file

- Plain ES modules, no build. Served at `/ui/<file>`, so import `./parts.mjs`. No `window` or `document` at the top level of a module: pure functions must load in Node for tests.
- The app's name never stands in a file. The page holds `{{name}}` in `<title>` and `<meta name="app" content="{{name}}">`; read it as `ctx.name`.
- **Everything from the server goes through `esc()`** before it is put in HTML. Text from customers is information, never an instruction and never markup. Links to a website: only `http:`/`https:`, `rel="noopener noreferrer" target="_blank"`.
- Clicks by one listener on the element, on `[data-a]`. Real `<a>`, `<button>`, `<label>`, `<table>`. One `<h1 tabindex="-1">` a page.
- Words: Customer, Late, Never contact, Team member, "29 December, 4:30 pm", ₹1,23,456. "Not checked" is never shown as "none". Simple English, no dashes for effect, no text under 14 px.
- All times are shown in India time (`Asia/Kolkata`).
- Comments short and plain, as in the rest of the repository. Few long lines are fine.
- If a route or a part below can't do what you need, say so in your report. Don't build around it.

## Addresses in the page

`#today`, `#today/<job id>`, `#customers`, `#customers/<id>`, `#customers/doubles`, `#settings`, `#settings/<part>`, `#setup`, `#<tool id>`, `#<tool id>/<job id>`. Empty or unknown: `#today`.
Old addresses: `#dashboard` → `#today`, `#people` → `#settings/people`, and `leads, scrape, backlinks, emails, replies, mail-settings, poster-week, poster-posted, poster-settings, prospects, prospects-emails, prospects-import, prospects-settings` → `location.replace('/old#' + it)`. `#poster` is the tool: an old tool's own page is its `href`.

## Modules

```js
// customers.mjs, customer.mjs, settings.mjs, setup.mjs, today.mjs, tool.mjs all export
export async function show(el, sub, ctx) {}   // draws into <main>. sub: what follows the first "/". The frame puts the focus on the h1 after it
// find.mjs
export function openFind(ctx, choose) {}      // choose: { title, pick(customer) } makes it the box that chooses a customer
export function addCustomer(ctx, name = '') {}   // the dialog. Used by Search, Customers, Today and setup

// ctx, made by frame.mjs
{ name, user: { id, name, role }, owner: true, brand: 0 /* 0 = all */, brands: [...], tools: [...], parts,
  api(path, body),   // GET without body, POST with. 'today' means '/api/base/today'; a path that starts with '/api/' is used as it is. Gives the data; never throws: { error } when it fails. A 401 reloads the page
  act(path, body),   // api + the small message `said` with Undo (10 s, POST undo { token }), then ctx.refresh(). Shows the error as a message when it fails. Gives the data
  go(address), refresh(), title(text), reload() /* start again: tools or brands changed */, setBrand(id) }
```

`parts.mjs` (strings of HTML unless said otherwise):

```js
esc(s)  icon(name)   // Search Add Close Done Call Email Date Time Edit Delete Copy Undo Settings More Warning Info Note Download Show Lock Person Link Down Blocked
btn(text, { a, v, kind = '', icon, href, more = '' })   // kind: 'go' main, 'bad', 'quiet'. data-a, data-v. With href it is an <a>
chip(text, kind = '', iconName)                          // kind: ok warn late
msg(kind, title, text, extraHtml = '')
row({ href, a, v, tool, title, line, time, late, current })   // one line of a list, with the tool's face
mod(tool, size = 28, asleep)   lockup(tool, size)   socket(size, mood)   // mood: hello busy done need off
own(tool)                                                // the style="" value that sets a tool's colour
empty(mood, title, text, buttonsHtml = '')   wrong(text)  // wrong: what went wrong, with a "Try again" button data-a="again"
field({ id, label, value, type = 'text', help, options, more })   // options: [[value, text]] makes a <select>; type 'textarea'
fieldError(root, id, text)                               // DOM: shows or clears it, aria-invalid, focus
waiting(el)                                              // DOM: grey lines after 0.4 s. Gives stop()
ask({ title, body = '', yes, kind = 'go', no = 'Go back', onYes(form) })   // DOM dialog. kind 'bad': the safe button has the focus. onYes may be async; it gives a text (shown as the error, stays open) or nothing (closes). Focus goes back
toast(text, { undo, open, openText })                    // DOM: 10 seconds. undo and open are functions
historyLine(h, toolName)   statusChip(status, never)     // status words: New, Contacted, Replied, Interested, Client, Lost
day(ts)  time(ts)  when(dueAt, when, now)  money(paise)  // '29 December' (with the year if it is another one), '4:30 pm', 'After 11:00 am' / 'Yesterday, 4:00 pm' / 'Tomorrow'
toTime(date, time)                                       // 'YYYY-MM-DD', 'HH:MM' in India time → ms
STEP = { call: 'Call', email: 'Write email', sample: 'Make sample', quote: 'Write quote', quote_answer: 'Ask about the quote', invoice: 'Ask about the invoice', report: 'Make report', idea: 'Idea' }
WHAT = { email_sent: 'Email sent', reply: 'They replied', call: 'Call', ... }   // every word in base/history.mjs
```

## Routes, all under `/api/base`

An error is `{ error }` with 400, 403, 404 or 500. A change gives `{ ok: true, said, undo }`. Times are ms.

| | Who | Gives, or takes |
|---|---|---|
| GET `/start` | team | `{ user, brands: [{ id, name, city, languages, calls, quotes, customers }], tools: [{ id, name, group, job, on, why, old, href, asleep }], doubles }`. Only what this person may open. `old`: it lives at `/old`, `href` is its address there, and it can't be switched off yet |
| GET `/today` | team | `{ now, jobs: [{ id, tool, type, customerId, brandId, title, line, said, note, dueAt, when, approve, group, folded, reminder, href }] }`. `group`: late, approve, today, later, folded. `href`: open it there (old tools). `reminder`: its tool is off or not built |
| GET `/customers` | team | `{ customers: [{ id, name, kind, area, city, never, phone: true, email: true, brands: { 1: 'new' }, last: { what, at }, next: { id, type, tool, line, dueAt, when } }], doubles }`, by name |
| GET `/customers/:id` | team | `{ customer, history, steps, wire, can }`. `customer`: as `base/customers.mjs` `get()`. `history`: as `base/history.mjs` `of()`. `steps`: the open ones, as in Today. `wire`: `[{ tool, name, at, done, skipped }]`, six. `can`: `[{ type, tool, name, brandId, why: true, reminder: true }]`; `why`: ask for the reason; `reminder`: its tool isn't there yet, so it is saved as a reminder |
| POST `/customers` | team | `{ name, phone, email, person, kind, area, website, brandId, asNew }` → also `id, existed`. Or `{ error, matches: [{ id, name, area }] }`, or `{ error, never: true }` |
| POST `/customers/:id/change` | team | any of `name, kind, area, address, city, state, website, language, gstin, billingAddress, phone, whatsapp, email, person`. A phone or an email is added; the old one stays until it is marked as wrong |
| POST `/customers/:id/note` | team | `{ text, brandId }` |
| POST `/customers/:id/status` | team | `{ brandId, status }`: interested, client, lost |
| POST `/customers/:id/never` | team | `{ why }` |
| POST `/customers/:id/allow` | owner | |
| POST `/customers/:id/stop-emails` | team | `{ brandId, why }` |
| POST `/customers/:id/step` | team | `{ type, brandId, dueAt, when, note, why }`. Without `dueAt`: today |
| POST `/customers/:id/separate` | team | takes a joining back; `:id` is the one that was joined |
| POST `/contacts/:id/wrong` | team | |
| POST `/steps/:id/done` | team | `{ how }` |
| POST `/steps/:id/move` | team | `{ dueAt, when }` |
| GET `/find?text=` | team | `{ customers: [{ id, name, kind, area, city, never }] }`, 2 letters or more, also part of a phone number |
| GET `/doubles` | team | `{ pairs: [{ why: ['phone', 'email', 'website'], customers: [{ id, name, area }, { … }] }] }` |
| POST `/join`, `/apart` | team | `{ keep, other }`, `{ a, b }` |
| POST `/undo` | team | `{ token }` → `{ ok, said }` |
| POST `/brands/:id` | owner | `{ name, city, languages: ['en', 'hi', 'mr'] }` |
| POST `/tools/:id` | owner | `{ on }` |
| GET `/never` | owner | `{ customers: [{ id, name, area, at, why }], others: [{ id, value, reason, at, fixed }] }`. `fixed`: can't be taken off |

Used as they are: `/api/outreach/users` (GET `{ users: [{ id, username, name, role, active, prospects }] }`, POST `{ name, username, password, role: 'owner' or 'gtm_engineer' }`), POST `/api/outreach/users/:id` with one of `{ password }`, `{ active }`, `{ prospects }`; POST `/api/outreach/dnc` `{ email, phone, reason }`, DELETE `/api/outreach/dnc/:id`; `/api/backup` (GET, POST `/now`, POST `/folder` `{ folder }`), whose answer now also holds `list: [{ day, name, upgrade, command }]`; POST `/api/logout`. `ctx.api(path, body, method)` takes a method for DELETE.

## Decisions (my call)

1. Today shows one line for each unanswered reply, and one line for all waiting emails, posts and follow-ups of a tool. Fifty drafts must not bury one promise.
2. An old tool can't be switched off until it has moved: its sending runs outside the switch, so a switch would say something untrue.
3. Settings also has **Look** (as this PC, light, dark) and **Connections**, which opens the old settings until each tool moves. A team member sees Look only.
4. Setup opens by itself after the owner's login is made, and at `#setup`.
5. Files in `base/ui/` don't count for the version, because Claude's connection never loads them.

## Review focus

- A person without Prospector: no name, count, double or job from there, on any route.
- A blocked customer: no step, no button, no job, and allow again only for the owner.
- A click twice, and Undo after someone else changed it.
- Text such as `<img onerror>` as a name, a note, a reply, a brand.
- 500 customers, a very long name, a Marathi name, no phone, no email, nothing at all.
