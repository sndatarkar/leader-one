# Step 3: the base, and one name

> **For Claude:** built in one session with superpowers:executing-plans. Tick as you go. Access and database work stays on Opus.

**Goal:** a tool can be one folder that plugs in, and the software's name is written in one place.
**Spec:** step 3 of the [moving plan](2026-12-29-move-to-socket.md), and "A tool describes itself" in [ARCHITECTURE.md](../../../ARCHITECTURE.md).
**What the owner sees:** the app now says Socket where it said Leader-One. Nothing else changes. No tool has moved yet.

## Task 1. One name

**Files:** new `base/name.mjs`, `test/base-name.test.mjs`. Changed: every file that shows the name, `windows/*`, `README.md`.

- `NAME` is the only place. The page in `public/` writes `{{name}}`, and the server fills it in. The window's title comes from the app
- [x] A test reads all code and finds the old name only where CLAUDE.md says to keep it: the backups folder and the Windows shortcut. It finds the new one only in `name.mjs`
- [x] The connection stays `leader-one`, with the same 13 actions. It tells Claude that Socket was called Leader-One, because the owner's scheduled tasks still say so

## Task 2. Who may open a tool

**Files:** new `base/db.mjs`, `base/access.mjs`, `test/base-access.test.mjs`. Changed `outreach/auth.mjs`, `base/old-tools.mjs`.

- Change 1 of the base: `tool_access` (person, tool) and `job_runs`
- `mayOpen(db, user, { id, access })`, `giveAccess(db, userId, tool, on)`
- [x] The people who may open Prospects today are filled in
- [x] The old column stays the place that is written, and **the database itself copies each change to the new table (my call).** So it also holds when an older version of the app runs for a while. Nobody whose access was taken away gets it back by an update
- [x] The app reads the new table

## Task 3. Finding, checking and running tools

**Files:** new `base/tools.mjs`, `base/base.mjs`, `test/base-tools.test.mjs`, `test/helpers/tool-rules.mjs`, `test/fixtures/tools/`. Changed `server.mjs`, `claude-connector.mjs`.

- `findTools(dir)` gives `[{ id, tool, why }]`. `why` says what is wrong, and then the tool isn't used
- `makeTools({ O, found, side })` gives `list`, `answer` (a route), `runJobs`, `claude` and `switchTool`
- [x] Anything not listed is refused. Each route is checked twice: the tool's `access`, and the route's `who`
- [x] A crash in a route gives a plain message, and the details go to the log
- [x] A job runs once at a time. What it did is in `job_runs`. One failure doesn't stop the others
- [x] A tool that is off, or broken, can't be reached by route, job or Claude. Its changes still run
- [x] A tool whose change breaks doesn't stop the app or the others
- [x] One test reads every folder in `tools/` and checks the rules: whole description, only its own files and the base, no clock of its own, no other tool's tables

Left for the step that needs it: the switch on the screen and "couldn't start" in Settings (step 6), `base.hidePeople` and the website reader (step 4), customers and the other shared tables (step 5).

## Checks before the pull request

- [x] All tests, and the scoring check
- [ ] In a browser, on the practice app: sign-in, every screen, the new name, and giving and taking away access to Prospects
- [x] The connection answers with the same 13 actions
- [ ] A fresh review of the change
