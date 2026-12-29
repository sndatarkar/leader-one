# Step 2: numbered database changes

> **For Claude:** built in one session with superpowers:executing-plans. Tick as you go. Database work stays on Opus.

**Goal:** only the app changes the database, each change runs once and completely or not at all, and Claude's connection says what to restart when the versions differ.
**Spec:** step 2 of the [moving plan](2026-12-29-move-to-socket.md), and "The database" in [ARCHITECTURE.md](../../../ARCHITECTURE.md).
**No new table for the owner's data, no new package, and nothing on the screen changes.**

## Task 1. Changes with a number

**Files:** new `base/changes.mjs`, `base/old-tools.mjs`, `test/base-changes.test.mjs`, `test/fixtures/databases/*.sql`. Changed the four `db.mjs` files.

- `openDb(file)`: opens the file and switches on what each program needs every time: waiting for the other program, links between tables, and overwriting deleted details
- `pending(db, tools)`: the changes that have not run
- `runChanges(db, tools, { before, now })`: calls `before` once, then runs them all in one go. If one breaks, none of them happened
- `addColumns(db, table, columns)`: adds only the missing ones. It replaces a line in Leader that hid every error
- `old-tools.mjs`: Leader, Mailer, Poster and Prospector, until each moves to `tools/`

- [x] Each tool has `changes`, and today's start-up routine is its change 1. The backlinks table belongs to Leader's
- [x] `initGmaps` and `initOutreach` only open. `initPoster` and `initProspects` are gone
- [x] The two routines that copy an old table no longer start their own "all or nothing"
- [x] Table layouts of five older versions, made by running their own code. Each is filled with invented rows and upgraded. All end up the same as an empty one, and as what the version before this step made
- [x] A change that breaks halfway leaves nothing behind, `changes_done` included

## Task 2. The app, the restore and the small programs

**Files:** changed `server.mjs`, `outreach/restore.mjs`, `outreach/reset-password.mjs`, `outreach/backup.mjs`, `gmaps/tag-web.mjs`, `gmaps/regrade-timewheel.mjs`.

- [x] The app saves a backup before the first new change, and stops with a plain message if the backup or a change fails
- [x] The restore brings its copy up to date the same way
- [x] The small programs never change the structure. They ask to start the app once if it is behind
- [x] Loading `server.mjs` from another script never opens the real database

## Task 3. Claude's connection

**Files:** new `base/version.mjs`, `test/base-version.test.mjs`. Changed `claude-connector.mjs`, `server.mjs`, `README.md`.

- The version is a fingerprint of the code files, so nobody has to remember to raise a number **(my call)**
- [x] The app writes down its version once the port is its own
- [x] Before each action the connector compares. If they differ, it looks at the files to see which one is old, and says what to restart
- [x] Its list of actions still opens, so the Claude app doesn't drop the connection

## Checks before the pull request

- [x] All tests, and the scoring check
- [x] The real app and the real connector, started on a database of each older version
- [ ] A fresh review of the change
