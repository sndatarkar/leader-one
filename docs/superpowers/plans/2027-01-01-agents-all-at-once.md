# Building all agents side by side

> **For Claude:** this is the map, not a task list. Each lane writes its own task list with superpowers:writing-plans when it starts, and builds it with superpowers:subagent-driven-development. Only [lane A](2027-01-01-agents-stage-1.md) has its list already. Read the three designs first: [company](../specs/2027-01-01-agent-company-design.md), [engine](../specs/2027-01-01-agents-design.md), [every tool](../specs/2027-01-01-agents-all-tools-design.md). Where they differ, the last one wins. [What we copy](../specs/2027-01-01-what-we-copy.md) adds to all of them.

**Goal:** the Manager and all ten agents, built in parallel sessions that never overwrite each other.

**The idea:** most of an agent is its Claude actions and a list of what waits. Those also work from the Claude app, as today's do. So they can be built at once, before the engine is ready, and are useful even if the engine needed another way to start Claude. Only the joining waits for the engine.

**Building is parallel. Turning on is not.** Every agent is merged switched off. The owner turns them on one after another, each after its gate.

## The waves

```
Wave 0   designs merged
            │
Wave 1   A Engine + Caller │ B Mailer's parts │ C Quoter's parts │ D Leader + Prospector parts │ E Proof
            │
Wave 2   F Foundation: everything that two or more lanes would touch. ONE session, alone
            │
Wave 3   G Mailer │ H Quoter, Maker, Reporter │ I Leader, Prospector │ J Manager │ K Checker, briefing │ L Poster
            │
Wave 4   M Freedom │ N Rehearsal, learning, tests │ O Talk │ P Listener (after 19 January) │ R Phone │ S Pictures to X
            │
Wave 5   Q Specialists, the whole thing once, the papers
```

**Three building sessions at a time (my call).** The PC has little memory, the browser tests start Chrome, and all sessions share one Claude plan. When one lane is merged, the next begins. Inside a lane, a subagent builds each task and another reviews it.

## Wave 0: the designs

One pull request with the designs, plans and the drawing, **and one line of a test:** `test/outreach-claude.test.mjs` line 95 counts Claude's actions exactly. It becomes "the 23 names of today are still there", or lanes B and C would both have to change it. **Every later worktree starts from `master`, so without this nobody has the designs.** It needs the owner's yes to commit and push.

## Wave 1: five lanes, no shared file

| Lane | Builds | May touch only | Model |
|---|---|---|---|
| **A** | [Stage 1](2027-01-01-agents-stage-1.md): engine, lock, Caller's agent, Settings | `base/agents/`, `base/tools.mjs`, `base/db.mjs` (change 8), `base/routes.mjs`, `base/health.mjs`, `base/ui/agents.mjs`, `base/ui/settings.mjs`, `server.mjs`, `claude-connector.mjs`, `outreach/restore.mjs`, `try.mjs`, `try-agent.mjs`, `test/helpers/`, `tools/caller/`, `.gitignore`, `package.json`, and its own lines in the papers | Opus |
| **B** | Mailer: `replies_to_answer` and `save_answer` with the table `mailer_suggestions` and "Suggested" above the answer box; `results()`; the whole-letter check for rewrites; saves as plain functions | `tools/mailer/` | Opus, screen Sonnet |
| **C** | Quoter: `quotes_to_fill` and `save_quote_items`, "Chosen by the agent" on the quote, lists that only read | `tools/quoter/` | Opus |
| **D** | The groups of business move to `base/business-kinds.mjs`, and `findFacts`. Leader: the plan's searches with "did we have it", `results()`. Prospector: a list that only reads and leaves out drafted ones | `tools/leader/`, `tools/prospector/`, `base/business-kinds.mjs`, `base/find-facts.mjs` | Opus |
| **E** | `base/plan.mjs`: `fitsPlan`, the shape of a plan and what is wrong with one. `base/proof.mjs`: the exact test, "too early to know" with how many more, the size and time of a fair test, working back from a goal to a week. Plain functions | `base/proof.mjs`, `base/plan.mjs` | Opus |

- Each lane adds `test/<tool>-agent*.test.mjs` or `test/proof.test.mjs`. It changes no test of another tool.
- **Lane A starts with the real run** and needs the owner's sign-in. B to E don't wait for it.
- B's new action names are new names. Two tools with one action name stop the second tool, so the names in the design are fixed.

**What B, C, D can't do yet** (comments, `agent` part, runs) is listed in their pull request and comes in wave 3.

## Wave 2: the foundation, one session alone

Lane F starts when A, D and E are merged. **No other lane works in `base/` until it is merged.** B to E may still finish in their own folders.

- [ ] The full `agent` contract of the design in `checkParts`, with a made-up tool in `test/fixtures/tools` that uses all of it. `work()` runs with `PRAGMA query_only=ON`, switched back in `finally`
- [ ] The second lane `talk` in the engine, `web` for Poster only, `uses`, and runs of up to 10 for checks
- [ ] **Base change 9: all base tables at once,** with their guards: `agent_comments`, `agent_decisions`, `agent_checks`, `agent_rules`, `agent_proposals`, `agent_grants`, `agent_tests`, `agent_test_sides`, `agent_rehearsals`, `agent_plans` (the plan in force, in place of `manager_plans`), and the columns for drafts a day and hours in `agents`. Columns as in the company design, each with customer and Leader's key where it is about someone, and the clean-up when a person is deleted
- [ ] **The restore:** every permission ends, tests stop, proposals and comments close, the plan is no longer in force. A test opens a restored backup and finds no permission
- [ ] `base.agents`: `comment`, `opened`, `decided`, `propose`, `answer`, `results`, `planNow`, `mayWork`, each with its tests
- [ ] **Files for later lanes, empty but already connected:** `check.mjs` (K), `grants.mjs` (M), `learn.mjs` and `tests.mjs` (N), `specialists.mjs` (Q). Their functions have their final names, are called at the right places, and do nothing. So a later lane fills its own file and opens no other
- [ ] **Actions of the base,** such as `drafts_to_check`, `save_verdict`, `comments_to_answer`, `save_rewrite`. They are offered only inside a run, so the list the Claude app sees stays as it is
- [ ] `GET /api/base/briefing` and the field `weight`
- [ ] **From [what we copy](../specs/2027-01-01-what-we-copy.md):** `ask_person` with the table `agent_questions`, the notebook `agent_notes` with at most 2,000 letters for each brand and agent, and the checks before a run. Two questions about one thing give it to a person
- [ ] `evening(user)` as a part of a tool, and Reminder reads it
- [ ] The group `lead`: menu, addresses, order. Manager's colours in light and dark, its logo in `logos.mjs`, tests that name all tools. **Needs the owner's yes to colour and face**
- [ ] Shared parts of the screen in `base/ui/`: **Ask for changes** with the earlier text, **Not checked yet / Checked / Wrong because**, **Written by**, and a `board()` that can take its own order
- [ ] `try.mjs` loads practice data from `test/practice/<tool>.mjs`, one file for each tool
- [ ] All new lines in `.gitignore`

**After this, `base/` is closed.** A lane that needs something there asks the session that leads, which adds it in a small pull request of its own.

## Wave 3: six lanes, three at a time

| Lane | Builds | May touch only | After |
|---|---|---|---|
| **G** | Mailer's agent: four sources of work, drafts of the day, comments, decisions, next step from a reply, `agent` columns. Also `rehearse()` and the side of a fair test, for lane N | `tools/mailer/` | B, F |
| **H** | Agents of Quoter, Maker, Reporter, with comments and decisions. Comments for Caller | `tools/quoter/`, `tools/maker/`, `tools/reporter/`, `tools/caller/` | C, F |
| **I** | Agents of Leader and Prospector | `tools/leader/`, `tools/prospector/` | D, F |
| **J** | Manager: team, goal, plan, proposals, work in progress, `evening`, and the place where a permission is seen, given and taken back | `tools/manager/` | F |
| **K** | The checker, the morning briefing | `base/agents/check.mjs`, `base/ui/briefing.mjs`, `base/ui/today.mjs`, `base/ui/frame.mjs` | F. Its checks are tried on a made-up tool, and on Mailer once G is merged |
| **L** | Poster's agent: round, check, "How I write". It remembers the shape of each post, refuses one of the last ten, and keeps one in four for a shape never used. Known formats are sparks that get mixed, never filled in. **[Pictures](../specs/2027-01-01-poster-pictures-design.md), step 1:** drawn pages and the owner's photos, approved with the post | `tools/poster/`, not `x.mjs` and `budget.mjs` | F |

Start with **G, J, K**: the owner gets most from them. Then H, I, L.

## Wave 4

| Lane | Builds | May touch only | After |
|---|---|---|---|
| **M** | Freedom: earning, losing, the 30 minutes, one in ten, Stop, the guard in SQL | `base/agents/grants.mjs`, `tools/mailer/`, `base/email/sender.mjs` | G, J, K |
| **N** | (Mailer only in the first version) Rehearsal, learning, rules with versions, fair tests, "What they learned" | `base/agents/learn.mjs`, `base/agents/tests.mjs`, `tools/manager/` (one page) | G, J |
| **O** | Talk with the Manager | `tools/manager/` (talk) | J |
| **P** | Listener's agent | `tools/listener/` | F, step 17 |
| **S** | Pictures, step 2: upload to X with the post, and the accounts connected again | `base/x.mjs`, `tools/poster/` | L, step 17 |
| **R** | Socket in your pocket: questions, proposals and Stop in Telegram, for the owner only | `base/phone.mjs`, `base/ui/phone.mjs`, one line each in `server.mjs`, `base/ui/settings.mjs`, `.env.example`, and base change 11 | J, K |

**N and O both touch the Manager: one after the other.** M is the most dangerous piece of all. It gets Opus, its own review by a second fresh reader who only looks for ways an email could leave, and no other lane merges that day.

## Wave 5

Lane Q: specialists, in `base/agents/specialists.mjs` and one page of the Manager. Base change 10 is kept for it, because a specialist needs a state and a share of its own. Then the whole thing once on the practice app, with every agent on, every agent off, and the app killed in the middle. Then README, GUIDE, PRODUCT and ARCHITECTURE in one pull request, from the "For the papers" part of every pull request.

## Rules for every session

1. Own worktree, own branch `feat/agents-<letter>`, from the newest `master`, or from `docs/agents-design` while the designs are not merged yet. Never the live folder.
2. **Only the files in its row.** A change anywhere else is a question to the leading session, not an edit.
3. **Database numbers are given out here:** base 8 is A, base 9 is F, base 10 is Q, base 11 is R, and nobody else adds to the base. In a tool only one lane works at a time and takes the next number. Two changes with the same number would mean that the second never runs, without a word.
4. ARCHITECTURE, README, GUIDE and PRODUCT aren't edited in a lane, except by A for its own part. The pull request has a part "For the papers".
5. Tests first. While building only the lane's own tests. The whole set once before the pull request, and **not two sessions at the same time,** because the browser tests get in each other's way.
6. The practice app with its own port: `TRY_PORT=5181` for A, 5182 for B and so on, each in its own browser profile. Two on one browser sign each other out. Never `npm start` in a worktree: that is the live app's port.
7. Customers are invented. No test uses the internet or the real Claude.
8. Payments, prices, access, sending and database changes: Opus. Screens: Sonnet. Looking things up: Haiku.
9. A session ends with a pull request, its tests green, and a list of what it didn't check. **Only the owner merges.** One after the other, and the next lane takes in `master` before its own.
10. The live app is restarted after a wave, not after a lane, with a backup first and the owner's yes.

## Who leads

This chat. It starts a lane when what it needs is merged, keeps the table below, answers questions about the contract, and reads every pull request against the designs before the owner sees it.

| Lane | State | Session | Pull request |
|---|---|---|---|
| 0 Designs | merged | this chat | 93 |
| A Engine, Caller | being built | Agents A | |
| B Mailer | merged | Agents B | 98 |
| C Quoter | merged | Agents C | 97, 99 |
| D Leader, Prospector | merged | Agents D | 95 |
| E Proof | merged | Agents E | 94, 96 |
| F to S | not started | | |

## Turning on

| | Agent | Gate before it |
|---|---|---|
| 1 | Caller | 15 of 20 opening lines need no change or a small one |
| 2 | Maker, Quoter, Reporter | One week of Caller without a failed run that nobody can explain |
| 3 | Mailer: suggested answers, follow-ups, first emails | Ten pairs, old and new: the agent's are as good or better. Then "Socket morning drafts" is paused |
| 4 | Checker and briefing | A week of mornings that save time |
| 5 | Leader and Manager | 20 questions with known answers, none wrong. The first plan is approved by the owner |
| 6 | Poster | Ten founder posts beside ten of today's. Until then all its posts are for the owner only. The first 20 pictures always wait for the owner. Then its three tasks are paused |
| 7 | Prospector, Listener | The owner's yes |
| 8 | Learning and tests | One rule went all the way |
| 9 | Freedom for follow-ups | 50 decisions, 14 days, and every way to lose it was tried on purpose |
| 10 | Freedom for first emails, specialists | 14 more days |

Steps 2, 6 and 7 may change places. 1, 3, 4, 9 and 10 may not.

## What the owner gives, and when

| When | What |
|---|---|
| Before wave 1 | Yes to the designs. Yes to commits, branches and pull requests for all lanes. Sign in to Claude Code |
| During A | Read 20 opening lines |
| Before F | Yes to Manager's colour and face. **Done on 1 January** |
| Before L | The text for "How I write". **Done on 1 January**, it is kept outside this repository |
| Before R | A Telegram bot, made by the owner, with its key typed into `.env` by the owner |
| Each lane | Merge |
| Each wave | Yes to one restart |
| Before 3 in "Turning on" | The sentence "I will check this and write to you" in three languages |

## What is most likely to go wrong

| What | What we do |
|---|---|
| Claude Code can't be started on the plan | A stops. B to E are still useful from the Claude app. The owner decides about another way |
| Two lanes need the same file | The leading session decides who, and the other waits |
| The Claude plan runs out while three sessions build | Fewer lanes. A and F go first |
| Step 17 falls into wave 3 | Poster's lane doesn't touch the X files, and Listener waits |
| A lane is merged and breaks another | The whole set of tests before each merge, on top of the newest `master` |
| The owner has too many pull requests | One at a time, in this order: A, F, G, J, K, then the rest |
