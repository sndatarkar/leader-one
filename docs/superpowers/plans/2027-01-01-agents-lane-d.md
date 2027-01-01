# Lane D: what Leader and Prospector give the agents

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the parts of Leader's and Prospector's agents that need no engine: business groups and facts of a find in the base, Leader's searches from a plan, its results, and Prospector's list of who is due.

**Architecture:** plain functions that take `b` (the base) and are tried by tests only. Nothing is connected to a job, a route or Claude: that is lane I, after the foundation (lane F). Functions that look never write.

**Tech Stack:** Node 22.16, its SQLite, `node --test`. No new package.

**Spec:** [every tool's agent](../specs/2027-01-01-agents-all-tools-design.md) (the contract, Mailer's "Fits the plan", Leader, Prospector). The [map](2027-01-01-agents-all-at-once.md), lane D.

## Global Constraints

- Touch only `tools/leader/`, `tools/prospector/`, `base/business-kinds.mjs`, `base/find-facts.mjs`, `test/leader-agent.test.mjs`, `test/find-facts.test.mjs`, `test/prospector-agent.test.mjs` and this file. Existing tests stay as they are, and pass.
- No base database change. Leader's next change is number 7, in `tools/leader/db.mjs`, as Mailer does it in `tools/mailer/db.mjs`. Only add.
- A tool never uses a clock of its own (`b.now()`), a timer, `console.log`, or another tool's files or tables.
- Invented customers only ("Demo ...", "Sample ...", `@example`, phones `90000 xxxxx`). No internet and no Docker in tests: `outside.google` and `outside.web` are stand-ins.
- Every function that looks works with `PRAGMA query_only=ON`. A test proves it for each.
- Simple English in comments and in words for people, like the code around it. Dense style, few lines.

## Decisions (my call)

- **A plan's `group` is the group's name in `base/business-kinds.mjs`**, such as `Fitness / Sports`. The contract writes `gym` as an example. `kindOf` gives the same names, so `fitsPlan` can compare them.
- **A group is no search word.** So the base also has `SEARCH_WORDS`: one or two words for Google for each group. `Public place` and `Other / Unclear` have none and are never searched.
- **`locality` in `findFacts` is given only when a whole part of the address Google gave, between commas, is that area.** A road named after the next area doesn't count. Today `gmaps_leads.locality` is the area that was *searched*, not where the business lies (`mapGosom` in `base/google.mjs`). Otherwise it is null, and `fitsPlan` uses the stricter rule with all searched areas.
- **One search of the plan is one area** with the words of its group that we did not have yet. At most 30 results for each word, the number a new search starts with.
- **"Did we have it" looks at each step of a search,** not at the whole search: same city, area and word, status `ok`, in the last 60 days. Who started it doesn't matter.
- **A search of the plan runs only when nothing else runs or waits.** If a person starts one and both places are taken, the plan's one steps aside after its current step and goes on later.
- **What a person stopped** isn't started again for the same plan.

## Review Focus

- Area names in Marathi or Hindi, or with other spacing and capitals: the same area is never searched twice (Task 2).
- The job runs twice at the same moment: one search starts, not two (Task 2).
- A person starts two searches while the plan's runs: theirs don't wait for the plan (Task 2).
- A plan with a group or city the code doesn't know, or empty areas: it says nothing is left, and doesn't crash (Task 2).
- A find without a search, category, address or score: unknown stays null or empty, never invented (Task 1).

---

### Task 1: Groups and facts in the base

**Files:**
- Create: `base/business-kinds.mjs`, `base/find-facts.mjs`
- Modify: `tools/leader/score.mjs`, `tools/leader/grade.mjs`
- Test: `test/find-facts.test.mjs`

**Interfaces:**
- Produces: `CATEGORY_RULES`, `kindOf(category) -> { group, tier }`, `SEARCH_WORDS: { [group]: string[] }` from `base/business-kinds.mjs`. `samePlace(text) -> string` and `findFacts(b, key) -> { group, city, locality, searchedAreas, score } | null` from `base/find-facts.mjs`.

- [ ] **Step 1: Before moving anything,** keep proof that scores stay the same: write the output of today's `kindOf` and `classifyCategory` for every keyword of `CATEGORY_RULES` and every category in `test/leader-score.test.mjs` to a scratch file, to compare after the move. Put the comparison in the report. It isn't a test that stays.
- [ ] **Step 2: Write the failing tests** in `test/find-facts.test.mjs`, with `makeOffice()` from `test/helpers/base.mjs`:
  - `SEARCH_WORDS`: for each `[group, words]`, 1 or 2 words, and `kindOf(word).group === group`. Every group in `CATEGORY_RULES` and `Personal appointments` has words. `Public place` and `Other / Unclear` have none.
  - `samePlace('  Sample   NAGAR ') === 'sample nagar'`; null gives `''`; the two Unicode spellings of one Devanagari word (`'\u0929'` and `'\u0928\u093C'`) are the same.
  - A find of a job with city `Sample City` and areas `['Sample Nagar', 'Demo Park']`, locality `Sample Nagar`, address `12 Main Road, Sample Nagar, Sample City`, category `Gym`: `{ group: 'Fitness / Sports', city: 'Sample City', locality: 'Sample Nagar', searchedAreas: ['Sample Nagar', 'Demo Park'], score: null }`.
  - Address `12 Main Road, Demo Park`, or empty: `locality: null`. Only a whole part of the address between commas counts, also in Devanagari: `1 Sample Nagar Road, Demo Park` doesn't name `Sample Nagar`.
  - Found again by another search (`areas_json` `{"Sample Nagar":1,"Third Area":1}`): `Third Area` is in `searchedAreas` too, each area once after `samePlace`.
  - Score: with `newScores` off null, although `lead_scores` has a row; on, the score for `RAJMUDRA`, not the other brand's; on without a row, or a null score, null.
  - No job, no category, broken `params_json` or `areas_json`: `{ group: 'Other / Unclear', city: null, locality: null, searchedAreas: [], score: null }`. An unknown key: null.
  - With `PRAGMA query_only=ON`, `findFacts` gives the same answer.
- [ ] **Step 3: Run** `node --test test/find-facts.test.mjs`. Expected: fails, the files don't exist.
- [ ] **Step 4: Move** `CATEGORY_RULES` from `grade.mjs`, and `starts`, `RULES`, `MORE`, `PUBLIC`, `SHOP`, `SERVICE`, `kindOf` from `score.mjs`, unchanged and with their comments. `grade.mjs` imports the rules for `classifyCategory`. `score.mjs` imports `kindOf` and hands it on (`export { kindOf }`), because its tests ask for it there. Add `SEARCH_WORDS`.
- [ ] **Step 5: Write `findFacts`.** One query with `ask` from `base/together.mjs`, because Mailer will ask for many finds. `samePlace`: NFC, one space, trimmed, small letters. `searchedAreas` are the areas of its job's `params_json`, then those in `areas_json`.
- [ ] **Step 6: Run** `node --test test/find-facts.test.mjs test/leader-*.test.mjs test/gmaps-*.test.mjs` and `node test/gmaps-grade.mjs`. Expected: all pass, and the comparison of step 1 is equal.
- [ ] **Step 7: Commit** "The groups of business and the facts of a find are in the base".

### Task 2: Leader searches what the plan asks for

**Files:**
- Create: `tools/leader/plan.mjs`
- Modify: `tools/leader/db.mjs` (change 7), `tools/leader/searches.mjs`
- Test: `test/leader-agent.test.mjs`

**Interfaces:**
- Consumes: `SEARCH_WORDS`, `kindOf`, `samePlace` from Task 1. `FITS`, `scoresOn` from `base/lead-scores.mjs`, `RAJMUDRA` from `base/brands.mjs`, `startOfIndiaDay` from `base/policy.mjs`.
- Produces, in `tools/leader/plan.mjs`:
  - `nextSearch(b, plan) -> { line, group, city, area, kinds } | { why, said }`. Only reads. `line` is the place of the line in `plan.lines`, from 0. `why`: `plan` (none), `done` (every line had its number of searches), `left` (no area left), `day` (two today), `busy` (something else runs or waits).
  - `async searchForPlan(b, plan) -> { ok: true, id, line, area, kinds } | { why, said }`, also with `why: 'docker'` and `'owner'` (no active owner).
  - `results(b, { from, to }) -> [{ group, area, n: { found, withEmail, fits } }]`. Only reads.
- `find(b, body, user, plan = null)` in `searches.mjs`: `plan` is `{ why, saved(id) }`. `why` goes into the detail of the log line, `saved` runs in the same `b.together` as the new search.

The plan, as the contract has it: `{ id, brandId, from, to, lowestScore, lines: [{ group, city, areas: [], searches, emails }], calls, samples, quotes }`, or null. Whether it is in force is the caller's business.

Change 7, name `searches of a plan`:

```sql
CREATE TABLE IF NOT EXISTS leader_plan_searches (job_id INTEGER PRIMARY KEY, plan_id INTEGER NOT NULL, line INTEGER NOT NULL, grp TEXT NOT NULL, city TEXT NOT NULL, area TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_leader_plan_searches ON leader_plan_searches(plan_id, line);
```

- [ ] **Step 1: Write the failing tests** in `test/leader-agent.test.mjs`. Copy the small `office` of `test/leader-searches.test.mjs` (a Google that answers when the test says so).
  - **Change 7:** an older database with Leader's changes 1 to 6 and a job in it gets the table, keeps the job, and running the changes again changes nothing.
  - **Starts:** a plan with `{ group: 'Fitness / Sports', city: 'Sample City', areas: ['Sample Nagar', 'Demo Park'], searches: 2 }` starts one search: one area, the group's words, 30 results. One row in `leader_plan_searches` with plan, line, group, city, area, time. The log line has the owner's id and `From the plan`. No customer and no next step is made when it has found something.
  - **One at a time, two a day:** a second call while it runs gives `busy`. After it, the next area. Then `day`, until midnight in India. Two calls at the same moment (`Promise.all`) make one search.
  - **The lines take turns:** with two lines, the second search of the day is for the other line.
  - **We had it:** a step `ok` with ` sample  CITY`, `SAMPLE nagar` and the word in capitals, 59 days ago, whoever started it: that word isn't searched again; if all words of the area were had, the next area is taken. 60 days ago: searched again. Status `error`: searched again, but after the areas this plan hasn't tried. Same area in another city: searched.
  - **None left:** `why: 'left'`, and `said` names the group and the city. An unknown group, a group without words, a line without areas: the same, without a crash. `searches` reached: `done`. Plan null: `plan`. In all of these nothing is saved.
  - **A person first:** with a person's search running, waiting for a place, or waiting for Docker, or a repeat that is due: `busy`, nothing saved.
  - **It steps aside:** the plan's search runs (two words). A person starts two: the second waits at first. After the plan's current step and one `carryOn`, both of the person's run and the plan's waits. When they are done, `carryOn` goes on with the plan's, and no step was done twice. If a person presses Stop on the plan's search meanwhile, it stays stopped.
  - **In the queue** a person's search starts before the plan's, also when the plan's waited first. A repeat isn't held up by a plan's search that waits.
  - **Stopped by a person:** that area isn't started again for this plan; the next area is.
  - **No Docker:** `why: 'docker'`, no search, no row, nothing waits. Docker closing in the middle: as today, it waits and goes on.
  - **Results:** finds with `first_seen` in `[from, to)`, by `kindOf(category).group` and `locality` (the area searched, as the plan names it; null if unknown), areas compared with `samePlace`. `found`, `withEmail`, and `fits`: has the label of Mailer's brand (`FITS(RAJMUDRA)`) and isn't hidden. With the new scores off `fits` is null, which means not known, never 0. People added by hand (`customer:%`) aren't finds. No name, phone, email or website in the answer.
  - **Only looks:** `nextSearch` and `results` with `PRAGMA query_only=ON` give the same answers.
- [ ] **Step 2: Run** `node --test test/leader-agent.test.mjs`. Expected: fails, `plan.mjs` doesn't exist.
- [ ] **Step 3: Add change 7** in `tools/leader/db.mjs` after the ones from `base/leader-tables.mjs`, and in `stateOf` a set `aside` beside `stop`.
- [ ] **Step 4: Change `searches.mjs`.** `ofPlan(b, id)` asks the table.
  - `carryOn`: people's searches first, and one of the plan starts only when `s.running.size === 0`.
  - `launch`: when all places are taken and this one is a person's, a running one of the plan goes into `s.aside`. Launching a search again takes it out.
  - `run`: `shouldStop` also looks at `s.aside`. At the end, one that stepped aside, was stopped by nothing else and isn't finished goes back to `queued` and waits. `stop` by a person takes it out of `aside`.
  - `runDue`: a waiting search of the plan doesn't hold up a repeat.
- [ ] **Step 5: Write `plan.mjs`.** `nextSearch` does every check without waiting for anything. `searchForPlan` calls it, asks `dockerUp`, calls it **again**, then `find`, which saves the search and the row before it first waits. So two calls at once can't both start one. Lines with the fewest searches so far come first, then their order in the plan.
- [ ] **Step 6: Run** `node --test test/leader-*.test.mjs test/running-now.test.mjs test/base-changes.test.mjs test/base-tools.test.mjs test/outreach-restore.test.mjs`. Expected: all pass.
- [ ] **Step 7: Commit** "Leader can run the searches of a plan, and count what it found".

### Task 3: Who Prospector's agent would write to

**Files:**
- Create: `tools/prospector/agent.mjs`
- Test: `test/prospector-agent.test.mjs`

**Interfaces:**
- Consumes: `sequence`, `stopped` from `tools/prospector/emails.mjs`, `contactOf` from `base/prospects.mjs`.
- Produces: `dueToWrite(b) -> [{ ref: 'p:<id>:<email number>' }]`. Only reads.

- [ ] **Step 1: Write the failing tests** with `makeOffice()`:
  - Someone who fits, with a group, an address and a first name, and no email yet: `[{ ref: 'p:<id>:1' }]`, and nothing else in the answer, no name and no website.
  - Left out: no first name (also only spaces), no group, no address, decision `maybe`, blocked, replied, bounced, a reply that waits, all emails sent.
  - Left out: an untouched draft of Claude's (saved with `saveClaudeDraft`), one a person changed, one from a template, an approved one. `prospects_to_write` still offers the first of these, as today.
  - After email 1 was sent: nothing until 3 working days later, then `p:<id>:2`. Those with a follow-up due come before first emails, the longest due first.
  - With `PRAGMA query_only=ON` the answer is the same.
- [ ] **Step 2: Run** `node --test test/prospector-agent.test.mjs`. Expected: fails.
- [ ] **Step 3: Write `dueToWrite`:** people who fit, not `stopped`, with a first name, whose `sequence` state is `write`.
- [ ] **Step 4: Run** `node --test test/prospector-*.test.mjs test/prospects-*.test.mjs`. Expected: all pass.
- [ ] **Step 5: Commit** "A list of who Prospector's agent would write to".

## At the end

- [ ] The whole set once: `npm test`. A browser test that fails is run again alone.
- [ ] The practice app once (`TRY_PORT=5184 npm run try`): Leader's and Prospector's pages open, and the searches page works as before.
- [ ] One pull request against `master` with: what wasn't checked, what waits for lanes F and I, "For the papers".
