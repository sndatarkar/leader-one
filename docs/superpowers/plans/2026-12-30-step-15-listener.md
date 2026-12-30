# Step 15: Listener in Socket

**Goal:** what people ask for online is collected by hand, answered once, counted, and turned into ideas for Poster.
**Design:** [Listener](../specs/2026-12-29-listener-design.md), approved, and [its drawing](../../design/socket/listener.html). **Branch:** `feat/listener`. The search on X is step 17, on 19 January.

## Rules that bind every part
- Listener never reads a website, posts, votes or messages. A person looks, pastes and posts.
- One reply for each question, also after a double click, a crash or an old backup.
- Who asked is never kept: no names, no link to a person's page, and what they asked is deleted 30 days after the question closed.
- No new package, no build step, no internet in tests. Invented questions only (`forum.example`, `r/Sample…`).
- Screens follow DESIGN.md: plain English, short sentences, no em dashes, one main button, keyboard and phone work.

## Parts
1. **Server** (Opus). `tools/listener/`: `rules`, `db`, `questions`, `claude`, `tool`. Done.
2. **Tests of the tool** (Opus): `test/listener-rules.test.mjs`, `test/listener-tool.test.mjs`. Done.
3. **Screen** (Sonnet): `tools/listener/screen.mjs` and `test/listener-screen.test.mjs`, described below. Practice data in `try.mjs`.
4. Docs, review, browser try, pull request.

## Smaller than the design
- One reply row for each question instead of several with `undone_at`: the database then can't hold a second one at all.
- A question that was skipped, too late or only counted can be put back on the list. The design didn't say what happens when its link is added again.
- A web address of a short link (`/s/…`) is refused, because Listener can't open it to see which question it is.

## The screen: `tools/listener/screen.mjs`
The model for the way of working is Maker: `tools/maker/screen.mjs` and `test/maker-screen.test.mjs`. Pure functions make the HTML, typed words
live in `S`, one change at a time, focus kept when the page is drawn again. Its answers come from the routes in `tools/listener/tool.mjs`; read
`questions.mjs` for their exact shape. It loads `./rules.mjs` (`checkReply`, `mayCopy`, `LIMITS`, `MAY`, `SKIPS`, `RESULTS`, `readLink`, `KEEP`) and nothing else. All words from the server are escaped. A link from outside is only used when it starts with `https://` or `http://`, always with `target="_blank" rel="noopener noreferrer"`.

`GET /jobs/:id` answers with `kind`: `look`, `question`, `problem` or `result`. The words to use are in the drawing; where the drawing and this text differ, this text wins.

### A question: kind `question`
1. Title, "(place), added (day)", the brand, a link **Open the question**, and the sentence of `MAY` for that place.
2. When `place.may` is empty: "May you name your business in (place)?", "This is your first question from there. Read its rules, then choose." with Yes, Only if they ask, No (owner; a team member reads "The owner chooses this after reading the rules there."). Later the owner can change it with a small **Change** beside the sentence.
3. "What they asked, in our words": `asked`, or "The words were deleted." when `askedGone`.
4. "Your reply": a box, `LIMITS.reply` letters. It saves by itself when a person leaves it, as Mailer's boxes do, through `POST /questions/:id/reply` `{ text, linkOk }`. `claude`, when there is one, stands beside it with **Use this reply**. When the box is empty: "Ask Claude to \"answer my questions\", or write it here: the answer first, then how to do it."
5. Under the box the checks of `checkReply({ text, may, names, linkOk, today, perDay })`, live while typing, each with an icon and words, in an `aria-live="polite"` list. When it has a link, a checkbox "They asked for the link".
6. Buttons, owner: **Copy reply and open the question** (main; disabled with the reason in words while a check stops it), Skip (asks why, from `SKIPS`), Move to later. Team member: the first one is replaced by "The owner posts the replies."
   Copy: first `POST /copied { text, linkOk }` with the words in the box, then `navigator.clipboard.writeText` with the `text` of the answer, then `window.open` of the link. If the clipboard is refused, show the words selected in the box with "Press Ctrl + C to copy". If the window is blocked, show **Open the question** as the main button.
7. State `copied`: the reply as plain text, "The reply is copied. Paste it there and post it yourself.", **Yes, I posted it** (main), **Not yet**, and **Copy it again**. With `fromBackup`: "This came back from an old copy. Did you post a reply to this question since?" and the same two answers.
8. "What else should come of it?": the problem with its count and **Change**, or **Count it as a problem** (a box with the names in `problems` as a datalist), and **Give Poster the idea** (off with the reason while no problem is named; "Poster has the idea" once given).
- `posted` and `closed`: read only, with what happened (`result`, or the words of `SKIPS`, "Too late", "Counted"). A closed one that was not posted has **Put it back on the list** (`/again`; when `askedGone` it asks for the words first).

### Look for new questions: kind `look`
"Each search opens in your browser, newest first. Found a good one? Add it here." The searches with brand and "Opened (day)" or "Not opened yet", each **Open search** (a normal link that also sends `POST /searches/:id/opened { link }`). **Add a question** (main), **Finished looking** (`POST /looked`). No searches: the owner reads "Save your first search in Settings" with a button there; a team member "Ask the owner to save a search."

### The same problem: kind `problem` (owner)
Title from the job, name, "First seen on (day)", "Where it was asked" (`places`), the links. **Give Poster the idea** (main), **Copy for your to-do list** (copies "(name), asked (n) times. (links)", then `done { how: 'todo' }`), **Not now**.

### Did they answer you?: kind `result` (owner)
"You replied in (place) on (day).", the link, **They signed up**, **We talked**, **No answer**. After "We talked" the message says "Saved: we talked" and the page offers **Add a customer** (opens the normal search with add: `ctx`, as the frame's search does; look how `find.mjs` is opened).

### Adding: the view `new`, also behind `start` "Add a question"
Link, "What they asked, in your own words. Leave out names." (`LIMITS.asked`), place (filled in from `readLink` as soon as the link is typed, and can be changed), brand (required; none chosen beforehand when there are more), "What should come of it?" with checkboxes "A reply", "Count it as a problem" (opens the name, with the brand's problems as a datalist) and, below that, "Give Poster the idea". Errors come with `box`: show them at that box. An error with `id`: a link to that question; with `again: true` also **Put it back on the list**. After saving: the form is empty again, a message with **Open** and Undo, focus on Link, because one look often finds several.

### Views
`new` "Add a question", `problems` "Problems" (what people keep asking for: name, brand, count, last day, opening it shows places and links; and "Where it works": each place with its rule, replies, talks, signups, and when `early`: "Too early to judge. Wait for (enough) replies."), `asked` "All questions" (the last 200: title, place, day, what came of it; a click opens that question in the page with a way back).

### Settings (owner)
Saved searches (name, link, brand; add, remove, at most 10), the numbers (`hour`, `days`, `result`, `times`, `perDay`, in words), and for each brand "Other names people use for (brand)", with commas. `settings.line`: "Your searches, the time to look, and your names".

`start: { name: 'Add a question', run: ctx => ctx.go('listener/new') }`.

### Practice data in `try.mjs`
`listenerWork(db)`: 3 saved searches (settings key `listener`), places with each rule and one without, a question to answer without a reply, one with a reply ready that names a brand, one with Claude's words beside a person's, one very long in Marathi, one copied and not answered, one posted 3 days ago without a result, a problem asked 5 times and two smaller ones, one skipped, one too late, one whose words were deleted.
