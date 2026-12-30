# Step 11: Prospector in Socket

**Goal:** Prospector becomes a tool like the others, with its screens in the new frame, and one sender for both mailboxes.
**Design:** [the old tools move](../specs/2026-12-29-old-tools-design.md), "Prospector" and its "Keeps" list. **Branch:** `feat/prospector`.

## Rules that bind every part
- Prospector opens by name, also for an owner. What came only from here is invisible to everybody else, everywhere.
- Nothing leaves without a yes. Nothing leaves twice. A blocked person can't be reached.
- No new package, no build step, no internet in tests. Invented people only ("Sample …", `.example` websites).
- Screens follow DESIGN.md: plain English, short sentences, no em dashes, one main button, keyboard and phone work.

## Parts
1. **Server** (Opus). `prospects/*` moves to `tools/prospector/`; what two tools need moves to `base/`. Done.
2. **One sender for two mailboxes** (Opus). `base/email/boxes.mjs`: each mailbox has its own settings, pause, limits, inbox and letter. An email of any tool leaves from the mailbox of its brand. Done.
3. **Mailer answers for either brand** (Opus). A reply is about the brand whose email it answers. Done.
4. **Screen** (Sonnet). `tools/prospector/screen.mjs`, described below.
5. **Tests of the tool** (Opus): access, Undo, switching off, a restored backup, a double click, a blocked person.
6. Docs, review, browser try, pull request.

## The screen: `tools/prospector/screen.mjs`
Its answers come from `tools/prospector/tool.mjs` (read the routes there; every one is at `/api/prospector/...`). The full
behaviour to keep is in the page from before: `public/index.html`, from `// ---------- prospects ----------` to the end of the
Prospects settings. Keep every function and its words. The look and the way of working come from the other tools' screens.

**Board** (`list`, `work`): new websites to look at as rows `site-<id>` (decision `new`, most signs first), above them what the
server gives Today: `reply-<person id>-<reply id>`, `drafts`, `problems`.
- `site-…`: the person's page. What the website shows, each finding with its quote and a link to the page. "Unknown", never "none",
  for what wasn't found. The decision: Fits, Maybe, Not a fit, Do not contact, with group, pitch, city and note. After Maybe or
  Not a fit the next one opens. After Fits it stays, because the email comes next.
- For someone who fits: details, find a published email and confirm one, emails 1 to 3 (template, write, preview, approve, take
  back, send, copy, mark as sent), replies (label, answer), "They replied" and "That was a mistake", delete for good.
- `reply-…`: the same page with that reply first. `drafts` and `problems`: the people from `GET /emails?tab=now` with that state
  (`draft`; `unsure`), one after the other, "1 of 5".

**Views**: `all` "All websites" (search, filters, show more, checks on or off), `emails` "Emails" (To do, Later, Finished; how
many new people today; sending state with Pause), `bring` "Bring a list" (also in the top right), hidden `settings`.
**Settings**: sender, test address (owner), connection check, pause, resume and real sending (owner), templates, who did what.
The same function draws `settings.show` for the owner in Settings and the hidden view `settings` for a named team member, who
sees only what they may do. `Emails` links to it.

**Safety on the screen**: ask first, in `ask()`, for Do not contact, Delete, the answer "They said no", a decision that answers
`{confirm: true}`, and real sending. These have no Undo. Everything else that returns `undo` goes through `ctx.act`.
Sending passes `live`, the mode the person saw. Everything from a website, an email or a file goes through `esc()`. A link goes
out only as `http(s)`. Half-written text is saved before the next thing happens, and never lost by a redraw.
