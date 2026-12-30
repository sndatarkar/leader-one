# The new look: every tool in its own colour, and addresses that stay right

Status: **approved by the owner on 30 December 2026.** The owner chose Look 2 (the light menu).
The picture is [new-look.html](../../design/socket/new-look.html): open it in a browser and click. It holds invented data only. Where it differs from this file, this file wins.
Lines marked **(my call)** were not stated by the owner.

## Why

The owner called the software lifeless, and asked for a better menu, a better size for the details, effects when something is done, the colour of the page to follow the icon, and better addresses.

What makes it lifeless today:

| Today | The problem it makes |
|---|---|
| The open page is the same dark green for every tool | Nothing tells you where you are |
| A tool's pages stand at the bottom of its list | They are hard to find |
| The same logo stands on every row, and logo and name stand twice at the top | A lot of colour that says nothing |
| Every page starts with a plain list | Nothing says what to do first |
| The work always takes half of the window | The list is cramped, also when you only want to look through it |
| Addresses look like `/#mailer/step-12` | They look broken, and the pages inside a tool forget what was open |

**It has worked if** the owner can say which tool is open without reading, reaches any page of a tool in one click, and can go Back, reload, or keep an address and land on the same thing.
**It has failed if** a screen that works today does less, a button moves under the pointer, or colour is the only thing that says something.

**Not in this work:** new features inside the tools, other names or logos, new fonts, a new package, any change to the database, to what is sent, or to Claude's 13 actions.

## The ways we looked at

1. **Dark menu, full colour.** Strong, and nearest to today. It was my pick.
2. **Light menu in a tint of the tool, with a full-colour band on the page.** Chosen by the owner. The whole window takes the tool's colour, and the menu stays calm.
3. **Quiet.** Colour in small places only. The most room for lists, and the least life.

## The window

```
┌───────────────┬──────────────────────────────┬──────────────────────┐
│ Socket  ⌕  ◧  │ ▓▓ Mailer ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ │ SC  Sample Clinic  ✕ │
│ Today      15 │ ▓▓ 3 emails wait for you ▓▓▓ │ Mailer, 10:05 am     │
│ Customers     │ ▓▓ [+ Write email]   (o o) ▓ │ ──────────────────── │
│ Find          │                              │ The email            │
│   Leader      │  Reply  Demo Cafe      9:12  │ Hello, ...           │
│ Talk          │  1st    Sample Clinic 10:05 ›│                      │
│ ▌ Mailer  + 3 │  2nd    Example Gym   10:06  │ Before this          │
│     To do     │                              │                      │
│     Sent      │                              │ ──────────────────── │
│ Settings      │                              │ [Approve] [Change]   │
└───────────────┴──────────────────────────────┴──────────────────────┘
  menu 204        the page                       details 540
```

- The frame around the page takes a light tint of the open tool: 15% of its colour. The ground of the page takes 9%.
- Today, Customers and Settings take Socket's own green.
- Lists, details and boxes stay white (dark: `--sheet`), so reading is as easy as today.

## The menu

- 204 px wide, with 14 px words and 18 px logos. Today it is 192 px. The 12 px give room for the +.
- **The open tool** is a white pill with its name in the tool's colour, and its real logo.
- **Its pages open right under it:** "To do" first, then the pages the tool already names in `views`, in that order. Hidden ones and the owner's pages follow the rules of today. Only one tool is open at a time. The "Pages" block at the bottom of the list goes away.
- **A + on the open tool,** and on another one under the pointer, starts its main action: the same `start` as today, with the same rule for who may. The + can be reached with Tab on the open tool. Its name for a screen reader is the action, such as "Write email".
- The number is what is due. A tool with nothing due sleeps. **One change:** a row that stands for several, such as "12 emails to read", counts as 12 and not as 1. The menu, the band, the tiles and Today all use this one count, so they never disagree. Leader's finds still don't count as due work, so its number stays as it is today, although the drawing shows 4.
- **It folds to icons** (58 px) with one button. The choice is remembered on this PC. Each icon then has its name as a tip, and the tool's pages stand as tabs on the page.
- Settings, the person, and the choice of brand stay at the bottom, always in view. The drawing leaves out the person and the brand.
- It fits on 1366 × 700 with any tool open except Mailer, which has the most pages. When it doesn't fit, the middle scrolls and Settings, the person and the brand stay in view. On a window lower than 790 px the search becomes an icon beside the name, and rows are 28 px high in place of 30.

## The band

One on every page, in the tool's full colour. It scrolls away with the page.

- The tool's name, one sentence with the real number, one plain line, the main action, and the tool's face at the right.
- The face is awake when work waits, asleep when nothing does. It is decoration for a screen reader.
- **The sentence** comes from two words each tool gives, one for 1 and one for more, in a new optional `band` in its `screen.mjs`:

| Tool | 1 | More |
|---|---|---|
| Leader | find to check | finds to check |
| Prospector | person to check | people to check |
| Listener | question to answer | questions to answer |
| Poster | post waits for you | posts wait for you |
| Mailer | email waits for you | emails wait for you |
| Caller | call to make | calls to make |
| Maker | sample to look at | samples to look at |
| Quoter | quote to look at | quotes to look at |
| Reporter | report to look at | reports to look at |

- It shows the same number as the menu. For a tool that brings its own rows (`list`: Leader and Prospector), the band adds those.
- Work a tool folded away, such as the drafts after Mailer's fifth, is not in the number. The plain line then says "7 more stand folded below".
- **Reminder never has work of its own** (`noJobs`). It has no "To do": `/reminder` opens "Tonight's message", and that is the band's sentence.
- Nothing: "Nothing waits here". **The list didn't load: "The list did not load", never "Nothing waits here".** The face is then left out.
- The plain line is the note the tool already gives, such as "12 of 30 calls today", else its job.
- On a page inside the tool the band shows "Mailer / Sent", the page's name as the heading, and its line. The main action stays.
- The button on the band is white with dark words. It is the page's main button while no details are open.

## The details

- A row opens them at the right, **540 px** wide: the Medium of the drawing **(my call: the owner chose a look, and named no size)**. The list keeps the rest and stays usable.
- **No size to drag. One button makes them the full page,** and the same button takes them back. Closing goes back to 540 **(my call)**.
- Top: the tool's face and name, the time, and Previous, Next, Full page, Close. It stays in view, on a tint of the tool.
- Middle: the tool's own work, drawn by the same `work` as today, with the same class and one `h2`: the customer or the thing. The big logo above it goes away, because the top already has it.
- Bottom: where a job has one set of buttons at its end, they stay in view (`.acts.stay`, which Maker, Quoter and Reporter use today). Mailer, Listener and Prospector get it too. Caller's results, and Poster's cards with a yes for each post, stay where they are.
- The order stays Approve, Change, Skip, Move to later. The yes button is green in every tool, so "yes" always looks the same.
- **Nothing is open when a page opens.** Today the first job opens by itself on a wide window. Now the list gets the room until a row is clicked **(my call)**. A tool with no work shows its sleeping face, and its pages are one click away in the menu.
- After an action the next job opens by itself, as today. On a phone you return to the list, also as today.
- Close: the ✕, Esc, or Back. Esc does nothing while the cursor is in a box to type in, while a question is open, or when the tool used that Esc itself. The cursor returns to the row.
- What was typed is kept or lost exactly as today. Folding the menu, or going to the full page, only changes the shape: nothing is drawn again, so a half-filled form stays.
- **Closed work is gone at once.** What slides out is a still copy. Else Caller's number keys could save a result for a call that is no longer on the screen.
- From 821 to 1100 px the details lie over the list, with ✕ to go back. Under 820 px they fill the screen.
- **Never contact keeps its question.** The drawing shows a button to hold. The question says that it counts for every brand and every tool, and takes a reason. A button to hold can do neither, so the question stays, and so does its Undo **(my call)**.

## Addresses

| Page | Address | Before |
|---|---|---|
| Today | `/today` | `/#today` |
| A tool | `/mailer` | `/#mailer` |
| A page in it | `/mailer/sent` | `/#mailer/sent` |
| One job | `/mailer/reply-214` | `/#mailer/reply-214` |
| One thing on a page | `/mailer/sent/<its number>` | none |
| A customer | `/customers/301` | `/#customers/301` |
| A part of Settings | `/settings/brands` | `/#settings/brands` |

- **Names of pages, and numbers of things.** Never a customer's name, phone number or email address: names change, and an address stands in the browser's history. The names of pages and jobs stay the ones of today, with one exception: a find in Leader. Its key can hold a Maps link, or a business's name and street, so its address becomes a short code made from the key. An old address of one single find then opens Leader's list.
- **Back and Forward** go through pages, jobs and details. **Reload** and **a new tab** (Ctrl and click) open the same thing.
- An action that opens the next job replaces the address, so Back doesn't lead to finished work. This is as today.
- **Every old address still works,** also `/#leads` and the others from before Socket. The page changes it to the new one without a step in the history.
- A job that is gone opens its tool's list. A customer who is gone gives the message of today, with a way back to Customers.
- **Signed out:** the sign-in stands at the same address, and then you land where you were going, also when the first password was wrong. From an old address with `#` you land on Today, as now.
- The browser's tab says where you are: "Sent, Mailer | Socket".

**For the builder**

- The server gives the same page as `/` for `GET /<page>` and `GET /<page>/...`, where `<page>` is today, customers, settings, setup, or the id of a tool that is installed. `/` keeps working and becomes `/today`. Every other address answers as today. The page holds no data; each route behind it keeps its own check of who may.
- This check stands before `canAccess`, whose list for a team member knows only `/` and `/old`. A test opens each page as a team member, and proves that the owner's routes still refuse them.
- The sign-in carries the address in a hidden field. The server accepts it only if it is one of the pages above, by the same rule, and else uses `/`. So nobody can use the sign-in to send the owner to another site.
- Split the address first and decode each part after.
- Set-up goes to `/setup` in place of `/#setup`.
- Four places read `location.hash` themselves and must change in this step: the frame, Customers and one customer (they use it to drop an answer that comes too late), and Prospector's list (it keeps the site you are working on). One function gives the address, and a test refuses `location.hash` anywhere else.
- Back closes an open question, as today. That hangs on `hashchange` now, and must hang on `popstate`.
- One listener turns a plain left click on a link of ours into a page change. Ctrl, Shift, middle click, downloads, `/old`, `/api/`, `/admin/` and other sites are left to the browser.
- `ctx.go` takes an address with or without `/` or `#`, so a tool that isn't changed yet keeps working. `/old`, `/api/` and `/admin/` still load a page.
- All links in `base/ui`, the tools and `/old` get the new form, and a test refuses a new `href="#..."`.
- `/x-callback`, port 5178 and `/old` with its own addresses stay as they are.

## Today and Customers

**Today**
- The band: "15 things wait for you", what is late, and one button that opens the first job.
- One tile for each tool that has due work: its colour, its face, its number. A click opens the tool.
- Then the list in the groups of today, and beside it **Done today**: one line for each kind of thing, such as "2 emails sent" and "1 call", without times. On a narrow page it stands under the list.
- Done today uses the count that Reporter's "Our week" uses (`history.count`): without tests, without what was undone, and only what this person may see. It needs one new route that only reads.
- **Prospector's emails and Leader's finds are not in that history.** So the list says "Prospector and Leader are not counted here" when one of them is on. If it doesn't load, it says so.

**Customers**
- Search and the filters of today, and rows with the next step in words and the face of the tool that has it.
- A customer opens in the details, in one column. The full page shows the two columns of today. Their parts must follow the width of the details, not of the window.

**Settings**
- It keeps its list and the chosen part side by side, as today, under a low band with only its name. `/settings` still opens Tools first. There is no Previous or Next.

## Rows

- The logo on every row goes away on a tool's own page. In its place stands a short word or number that helps to choose: "Reply", "82", "3:00". A tool gives it as `mark` on its job or row, at most 6 letters. No `mark`: the row has no such box **(my call)**.
- On Today and Customers the face of the tool stays, because there it says who.
- The open row has a tint of the tool, bold words and an arrow. Late stays red words.

## Effects

Each one shows what changed. None makes the person wait.

| When | What moves | Time |
|---|---|---|
| Another page | The page fades in and rises 6 px. The tint changes | 0.14 s, tint 0.2 s |
| Another tool in the menu | The pill slides, the pages open | 0.2 s |
| Details open or close | They slide from the right | 0.26 s |
| Yes | A tick is drawn on the button, and it says "Email approved" | 0.24 s |
| After it | The row leaves, the others move up, the number goes down, the next job opens | 0.2 s |
| The last one is done | The face falls asleep, and the sentence changes | 0.2 s |
| The small message | It comes up, with a line that shows the 10 seconds for Undo | 0.22 s |
| A press on a button | It gets slightly smaller | 0.14 s |
| A reply comes in | The row has the tool's colour for a moment, and a message says "A reply came" with Open | 1.6 s, once |

- **The tick comes only when the app has answered yes,** never at the click. An error leaves the row and says what is wrong.
- "A reply came" is only for replies from customers, only for ones that came after the page was opened, and never while someone is typing. It comes with the look the page already takes each minute.
- The look each minute moves nothing else.
- Something opened with the keyboard is there at once, without a slide.
- "Reduce motion" turns all of it off.
- Only place and see-through change (`transform`, `opacity`), and colour for tints. Curves: `cubic-bezier(.23,1,.32,1)`, and `cubic-bezier(.32,.72,0,1)` for the details.
- The small message stands at the bottom left of the page, so it never covers the buttons of the details. On a phone it stands at the top.

## Phone, under 820 px

- A bar at the bottom: Today, Customers, Tools, Search. "Tools" opens the whole menu with 44 px rows, and shows the open tool's face and name.
- Settings, the person and the brand stand in that menu.
- A tool's pages are tabs under the band.
- The details fill the screen above the bar.

## Colours

`--c` is the logo and stays as it is. New are the words, which now carry information, and the filled ground. All were measured: at least 4.5 to 1 on white, on the 15% tint of the menu, and in dark.

| | Words, light | Words, dark | Filled ground | Words on it |
|---|---|---|---|---|
| Socket | `#0d7a3d` | `#7fe5a8` | `#7fe5a8` | `#0c2b22` |
| Leader | `#2860d6` | `#8fb2ff` | `#2a5fe6` | `#ffffff` |
| Prospector | `#017785` | `#00b3c4` | `#00b3c4` | `#0c2b22` |
| Poster | `#7a45e6` | `#b190ff` | `#a884ff` | `#0c2b22` |
| Listener | `#566d89` | `#a3b8d6` | `#8ea6c8` | `#0c2b22` |
| Mailer | `#ad5406` | `#ff8a1f` | `#ff8a1f` | `#0c2b22` |
| Caller | `#117a3d` | `#2fcb74` | `#2fbd6c` | `#0c2b22` |
| Maker | `#b03da0` | `#ee7be0` | `#ee7be0` | `#0c2b22` |
| Quoter | `#8a6700` | `#ffcf1a` | `#ffcf1a` | `#0c2b22` |
| Reporter | `#557500` | `#9ccf1b` | `#9ccf1b` | `#0c2b22` |
| Reminder | `#9e552f` | `#e09a75` | `#a85a33` | `#ffffff` |

The second line of text is `#55655e` in light and `#a9bdb3` in dark, a little stronger than today, because it now also stands on tints.

## What changes in DESIGN.md

| The rule today | The new rule | Why |
|---|---|---|
| A tool's colour is for its logo, name, a light tint, and its part of a customer's line | It also fills the band, its tile, the mark of the open row, and tints the frame | The colour has to say where you are |
| The frame and the menu are dark green | They are a light tint of the open tool | The owner chose Look 2 |
| Menu 192 px | 204 px | Room for the + |
| List left, work right. Only Customers is full width | The list has the page. The details are 540 px, or the full page. Settings stays as it is | More room for both |
| The menu fits on 1366 × 700 without scrolling | True for every tool but Mailer. Settings, person and brand are always in view | Mailer has six lines under it |
| Under 820 px the menu is a row at the top | A bar at the bottom | Ten tools don't fit in a row |
| Movement only to answer a click, 0.12 to 0.2 s | Up to 0.26 s for the details. One thing may move by itself: a reply that comes in | The owner asked for effects |
| The logo stands on every row | Only where rows of several tools stand together | It says nothing on the tool's own page |

**Stays:** green is only for yes and the one main button (Socket's own light green is its brand colour and never a yes button). Red is only for late, wrong or blocked. A tool's colour never says how something went. Colour is never the only sign: the open page also has a white pill, bold words and `aria-current`. No shadows, no gradients. Nothing under 14 px, except the 13 px key hints, the group names in the menu, and the words in the phone's bar. The numbers on the folded menu are 11 px **(my call)**, and the icon's tip says them too.

## In which order

Each step is one pull request, works on its own, and is tried in the browser by mouse, by keyboard and at phone size. No step changes the database, so going back is the version before it.

1. **Addresses.** The look stays as it is. It touches the sign-in, so Opus builds it.
2. **The new frame:** colours, menu, band, details, phone, for every tool and Settings.
3. **Today and Customers,** with Done today.
4. **Life:** the effects, the short words on rows, and one thing from a tool's own page opens in the details with its own address. These are the pages: Leader's all finds, Prospector's websites and emails, Mailer's four lists, Listener's all questions, Quoter's all quotes. Such a page gets the number as a third word: `show(el, ctx, id)`. Poster's calendar keeps its cards in the week, and Maker's and Reporter's rows open the customer, as today.

Until step 4, those pages open their things inside the page, as they do now.

The live app shows a step only after it is restarted, and that is asked each time.

## Tests

- **Addresses:** old to new, each page signed out, as owner and as team member. An address of another site in the sign-in is refused (`//example.com`, `/\example.com`, `https:...`). A key with a slash. `/api`, `/tools`, `/x-callback` and `/old` answer as before.
- **Menu:** the pages and the + for owner and team member. A tool that is switched off is not there.
- **Band:** 0, 1, many, and "did not load".
- **Details:** after closing, a number key saves nothing. A half-filled form lives through folding and the full page. Focus goes to the one `h2`, and back to the row.
- **Count:** a row for 12 counts as 12 in the menu, the band, the tile and Today.
- **Done today:** today in India around midnight, tests and undone lines left out, nothing about a Prospector customer for someone without access, also when another tool wrote the line.
- **Colours:** a test measures every pair in the table, so a later change can't make words too weak.
- **In the browser:** the list "Before a screen is finished" in DESIGN.md, with a long name, a Marathi name, 500 rows, and Claude off.
