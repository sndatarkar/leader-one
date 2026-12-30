# Step 13: Reporter in Socket

**Goal:** each client gets one honest page a month, and the owner sees what the week brought.
**Design:** [Reporter](../specs/2026-12-29-reporter-design.md), approved. **Branch:** `feat/reporter`.

## Rules that bind every part
- A number always has its day. What couldn't be looked at says "Not checked on (day)", with the last known number and its day. Never a blank or a zero.
- Only the owner approves, and only the page they see. It leaves once.
- No new package, no build step, no internet in tests. Invented customers only ("Sample …", `.example` addresses).
- Screens follow DESIGN.md: plain English, short sentences, no em dashes, one main button, keyboard and phone work.

## Parts
1. **Server** (Opus). `tools/reporter/`: `rules`, `db`, `page`, `reports`, `week`, `claude`, `tool`. New in the base: `customers.clients`, `history.since`, `brands.logo`. Done.
2. **Tests of the tool** (Opus): `test/reporter-rules.test.mjs`, `test/reporter-tool.test.mjs`. Done.
3. **Screen** (Sonnet): `tools/reporter/screen.mjs` and `test/reporter-screen.test.mjs`, described below. Practice data in `try.mjs`.
4. Docs, review, browser try, pull request.

## The screen: `tools/reporter/screen.mjs`
The model is Maker: `tools/maker/screen.mjs` and `test/maker-screen.test.mjs`. Same way of working: pure functions that make the
HTML, typed words kept in `S`, one change at a time, focus kept when the page is drawn again. Its answers come from the routes in
`tools/reporter/tool.mjs`; read `show`, `clients` and `pdf` in `reports.mjs` and `week` in `week.mjs` for their exact shape. All
words from the server are escaped. It may load `./rules.mjs` (limits, `claims`, `longDay`, `NUMBERS`) and nothing else.

### One report: `work(el, job, ctx)`, for a job of type `report`
From top to bottom:
1. Heading as Maker does it: "Report for (name)", with the brand's name, the note and the line of the step.
2. `did`: a box "What we did", 600 letters. `next`: a box "What comes next", 400 letters. When `promised` is there, a small line
   under the first box: "Last time you wrote: …". When `claude` is there, Claude's words beside the person's, with **Use these words** (fills
   the boxes and saves). When `claims(did, next)` finds something: a warning, `"because of": can you show that?` It never blocks.
3. A closed fold "Other numbers" with up to 6 lines: name, last month, now, where it is from. Add a line, take a line out.
4. A closed fold "Type a number yourself": Google rating, reviews, and the day looked (today filled in, not later than today, at
   most 31 days ago). It is open when the rating's `now.value` is null, with the reason in `now.why`. Beside it **Look again**, which takes up to a
   minute and says so.
5. The page: `html` in `<iframe sandbox="" srcdoc>` with the title "The report", drawn as an A4 sheet that fits the column
   (scale it down on a phone, no sideways scrolling). While `numbers` is null: "The numbers are not there yet." and **Look now**.
   When the page is older than what was typed, it says "Save to see the new page".
6. Who gets it: the address (a choice when there are more), or `why` when it goes by hand. The email's subject and text sit in a
   closed fold "The email" and can be changed. `test: true` says "Test mode: this comes to you, not to the client."
7. "If a number falls, the report shows that too." in small print.
8. Buttons. The one main button is **Save** while something typed isn't saved, otherwise **Approve**. The owner sees Approve;
   anyone else sees "The owner approves reports." instead. By hand it is called **Approve and save the PDF** and downloads the PDF from `GET
   /reports/:id/pdf` right after. **Skip** asks why (Not this month / They are leaving / Another reason). **Move to later** as in Maker.
   Boxes save by themselves when a person leaves them, as Mailer does it, so Approve is never pressed on words that aren't in the page.
   `may.write: false` shows the words without boxes.
- `state: 'approved'` with `how: 'by hand'`: "Send this PDF yourself", **Save the PDF**, **I sent it**, and Change (which takes the approval back).
- `waiting`/`sending`: what is going on. `unsure`: "Was this email sent? Please look in the Sent folder of the mailbox", Yes / No (`/settle`). `sent`: when, and **Save the PDF**.
- `error`: shown as Maker shows it.

`approve` sends exactly `{ made, contactId, subject, body }`, or `{ made, byHand: true }`, from the last answer of the server, never from the boxes.

### Our week: a job of type `week`, and the view `week` (owner only)
A table: one row for each of `rows`, with this week, last week, the four weeks before it, and `says`. `paise` through `P.money`. Under the title: "Since Monday,
(day)". When `whole` is false: "Counted since (began). Older weeks aren't in here." On a phone each row becomes a small block. Opening
it from Today sends `POST /week/seen` once it is on the screen.

### Clients: the view `clients`, for the team
Each client and brand: name (a link to the customer page), the next report's day or "No reports", the last one with **PDF**. The owner has **Start
reports** and **Stop reports**, both with Undo; Stop asks first and says that an open report is closed. Nothing in the list: "Nobody is a client yet."

### Settings: the owner only
The hour (a choice, 6 am to 8 pm), and "Team members may write the words" as a checkbox. `settings.line`: "When reports are made, and who may write".

`start: { name: 'Make a report', choose: 'customer', step: 'report' }`.

### Practice data in `try.mjs`
`reporterWork(db)`: a client with first numbers, last month's sent report, and a report due today whose rating fell; one whose website and
rating could not be checked, with a long Marathi name; one with no first numbers and no email address; one in Hindi waiting for the owner's yes; a
client from before the history (state `off`); and a few history lines in this week and last week, with a quote and a payment. Checks are off in the practice app, so give the reports their `numbers_json`.
