# Step 1: a safe place to try things, and a safe way back

> **For Claude:** built in one session with superpowers:executing-plans. Tick as you go.

**Goal:** restoring a backup never sends anything twice, new work can be tried without real customers, and spreadsheets open without the internet.
**Spec:** step 1 of the [moving plan](2026-12-29-move-to-socket.md). **Rules:** [CLAUDE.md](../../../CLAUDE.md)
**No new package. No change to the database's structure. Nothing the owner uses today moves.**

## Task 1. Restore

**Files:** new `outreach/restore.mjs`, `test/outreach-restore.test.mjs`. Changed `package.json`, `README.md`.

`restoreBackup({ file, backup, now })` gives `{ kept, day, drafts, blocked, blockedLost }` or `{ error }`.

- [x] Works on a copy, `leads-restoring.db`. The backup itself is never changed
- [x] A file that is damaged, or isn't ours, is refused before anything moves
- [x] Approved emails, answers and posts become drafts. Waiting Prospects emails are taken back
- [x] Both mailboxes are paused with a reason. X, the community and hands-off mode are switched off. Old posts never reach the community by themselves. Old sign-ins are gone
- [x] **People blocked since the backup stay blocked.** The do-not-contact list of the replaced file is added. If it can't be read, the owner is told
- [x] The replaced file is copied to `backups/before-restore-<time>/` first. Then one move puts the new one in its place, so `leads.db` is there at every moment. If another program has it open, nothing changes
- [x] `npm run restore` lists the backups. `npm run restore 2026-12-28` puts one back

## Task 2. The practice app

**Files:** new `try.mjs`. Changed `test/helpers/server.mjs` (a fixed port, if asked), `package.json`.

- [x] `npm run try` opens the app at http://127.0.0.1:5179 (not localhost, so the sign-in of the real app stays) with an empty database in a temporary folder, no keys, and email and website checks off
- [x] Invented customers in every state, two posts, a reply and two Prospects websites
- [x] Ctrl + C stops it and deletes the folder

It is not in `test/`, because `node --test` would start it.

## Task 3. Files that came from the internet

**Files:** new `public/vendor/xlsx-0.20.3.min.js`, three fonts in `public/fonts/`. Changed `server.mjs`, `public/index.html`, `test/ui-server.test.mjs`.

- [x] The page loads the spreadsheet reader from the app. A test reads the page and finds no script from elsewhere
- [x] A real Excel file is read by the stored version in a test
- [x] Host Grotesk and Noto Sans Devanagari can be loaded. Nothing uses them before step 6

## Checks before the pull request

- [x] All tests, and the scoring check
- [x] In a browser, on the practice app: import a spreadsheet with the internet reader gone
- [x] A backup with an approved email and an approved post is restored, the real app starts on it, and nothing leaves
- [x] A fresh review of the restore. It found ten weak spots in unusual cases, such as a power cut halfway. All are fixed, with a test for each that touches data or sending
