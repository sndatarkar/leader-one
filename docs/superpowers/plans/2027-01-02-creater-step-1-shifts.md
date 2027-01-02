# Creater, step 1: agents that work in shifts

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** an agent can work in shifts that each belong to one brand, and the engine itself keeps the brands apart.

**Architecture:** a tool's `agent` may have `shifts()`. The engine then starts its runs only inside an open shift, counts runs for that shift, hands over only things of that shift's brand, and refuses a save once the shift is over. Nothing changes for agents without `shifts()`. No new table and no change of a table.

**Tech Stack:** Node 22.16, `node:sqlite`, `node:test`, plain JavaScript modules. No new package.

**Spec:** [Creater](../specs/2027-01-02-creater-design.md), "The shifts", "Keeping the brands apart" and "In the base".

## All of phase 1

Five pull requests, one after the other. Steps 3 to 5 get their task lists when step 2 is merged, because they build on its real functions.

| Step | Pull request | What the owner has after it | Task list |
|---|---|---|---|
| 1 | Shifts in the base | Nothing to see yet | this file |
| 2 | Creater without Claude | Both websites are read in their shifts. Problems, To dos, own fixes, the live look, reports | [step 2](2027-01-02-creater-step-2-websites.md) |
| 3 | `judge`, `correct`, `check`, comments | New words proposed for what is wrong | after step 2 |
| 4 | `research`, `write`, page Content | Articles, page texts, questions and answers, LinkedIn posts, newsletters | after step 3 |
| 5 | The papers, the whole thing once | README and GUIDE in the owner's words | after step 4 |

**Before step 1 begins:** pull request 113 is merged, and the session that leads the agents' lanes agrees that `base/` is free. Then a new worktree from the newest `master`, branch `feat/agent-shifts`. This list was written against `feat/agents-finders` (pull request 113) as it stood on 2 January 2027. Look each place up by its function's name, not by a line number.

## Global Constraints

- Times are milliseconds. Days and hours are India time, through `startOfIndiaDay`. Days: 0 is Sunday, 6 is Saturday.
- A shift's last run starts 15 minutes before its end.
- A shift allows 1 to 30 runs and 0 to 30 checks. Creater will use 8 and 3.
- All agents together keep their 60 runs a day.
- Comments keep their own limit of 12 runs a day, and obey the shift.
- An agent without `shifts()` behaves exactly as before. All tests of today pass unchanged, except the one about the web named in task 5.
- Tests use invented brands' data, a fixed clock and no internet. No test starts the real Claude.
- No `setTimeout` or clock in a tool. Screen words follow DESIGN.md.
- Commits and pull requests only with the owner's yes. End commit messages with the attribution line of the session.

## Review Focus

1. The PC sleeps at 12:10 and wakes at 15:05, in the other brand's shift: the old run saves nothing, and its things aren't taken in the new shift. (task 3)
2. The owner changes the days or switches a brand off while a run goes on: its next save is refused. (task 3)
3. A comment on a draft of the other brand waits, and isn't shown as broken. (task 3)
4. `shifts()` throws or gives nonsense: that agent rests and says so once in the log. The others work on. (task 2)
5. The clock is put back into a shift that was over: runs are counted once, and no number turns negative. (task 1)

---

### Task 1: The rules of a shift, as plain functions

**Files:**
- Modify: `base/agents/rules.mjs`, `base/agents/runs.mjs`
- Test: `test/agents-shifts.test.mjs` (new)

**Interfaces:**
- Produces, in `rules.mjs`. A shift is `{ brandId, days, from, to, runs, checks }`, `from` and `to` in minutes of the India day:
  - `LAST_START = 15` (minutes)
  - `wrongShifts(list) → string | null`
  - `shiftNow(list, ts) → { ...shift, start, end, mayStart } | null`. `start` and `end` in milliseconds
  - `nextShift(list, ts) → { ...shift, start, end } | null`, the first one that starts after `ts`
- Produces, in `runs.mjs`: `usedBetween(b, tool, from, to) → { kinds: { [kind]: n }, runs, tokens }`. `from` counts, `to` doesn't. Runs that ended with `OFFLINE` don't count. `runs` is the sum of all kinds.

- [ ] **Step 1: Write the failing tests**

```js
const WED = Date.parse('2027-01-05T18:30:00Z'), at = (h, m = 0, day = 0) => WED + day * 86400_000 + (h * 60 + m) * 60_000; // Wednesday 6 January, 0:00 in India
const LIST = [{ brandId: 2, days: [0, 3, 4, 5, 6], from: 600, to: 750, runs: 8, checks: 3 }, { brandId: 1, days: [0, 3, 4, 5, 6], from: 900, to: 1050, runs: 8, checks: 3 }];

test('which shift is open, and until when a run may start', () => {
  assert.equal(shiftNow(LIST, at(9, 59)), null);
  assert.deepEqual(shiftNow(LIST, at(10)), { ...LIST[0], start: at(10), end: at(12, 30), mayStart: true });
  assert.equal(shiftNow(LIST, at(12, 15) - 1).mayStart, true); assert.equal(shiftNow(LIST, at(12, 15)).mayStart, false);
  assert.equal(shiftNow(LIST, at(12, 30)), null); assert.equal(shiftNow(LIST, at(15)).brandId, 1);
  for (const day of [5, 6]) assert.equal(shiftNow(LIST, at(11, 0, day)), null, 'Monday and Tuesday'); // 11 and 12 January
  assert.equal(shiftNow(LIST, at(11, 0, 4)).brandId, 2, 'Sunday'); assert.equal(shiftNow([], at(11)), null);
});
test('which shift comes next', () => {
  assert.equal(nextShift(LIST, at(10)).start, at(15)); assert.equal(nextShift(LIST, at(18)).start, at(10, 0, 1));
  assert.equal(nextShift(LIST, at(18, 0, 4)).start, at(10, 0, 7), 'from Sunday evening to Wednesday'); assert.equal(nextShift([], at(10)), null);
});
test('what is wrong with shifts', () => {
  assert.equal(wrongShifts(LIST), null); assert.equal(wrongShifts([]), null);
  for (const [bad, re] of [[null, /list/], [[{ ...LIST[0], brandId: 'x' }], /brand/], [[{ ...LIST[0], days: [7] }], /days/], [[{ ...LIST[0], to: 615 }], /30 minutes/], [[{ ...LIST[0], runs: 0 }], /runs/], [[{ ...LIST[0], checks: 31 }], /checks/], [[LIST[0], { ...LIST[1], from: 740 }], /same time/]]) assert.match(wrongShifts(bad), re);
  assert.equal(wrongShifts([LIST[0], { ...LIST[1], days: [1], from: 600, to: 750 }]), null, 'the same hours on other days');
});
test('what a shift used', () => { // with makeOffice(), runs put in by SQL
  // three "find" and one "check" inside, one "find" a moment before, one at the end, one offline, one of another tool
  assert.deepEqual(usedBetween(b, 'shifter', at(10), at(12, 30)), { kinds: { find: 3, check: 1 }, runs: 4, tokens: 400 });
});
```

- [ ] **Step 2: Run** `node --test test/agents-shifts.test.mjs`. Expected: FAIL, `shiftNow` is not exported.
- [ ] **Step 3: Implement** the four functions. `nextShift` looks at today and the seven days after it. A missing token number counts as 0.
- [ ] **Step 4: Run the same command.** Expected: PASS.
- [ ] **Step 5: Commit** `Agents: what a shift is`.

### Task 2: A tool may say its shifts

**Files:**
- Modify: `base/tools.mjs` (`AGENT`, `checkAgent`), `base/agents/agents.mjs`
- Create: `test/fixtures/tools/shifter/tool.mjs`
- Test: `test/agents-shifts.test.mjs`

**Interfaces:**
- Consumes: task 1.
- Produces:
  - `agent.shifts: () => Shift[]`, asked each time. An agent with it may not have `earn` or `runs`.
  - Inside `makeAgents`: `shiftsOf(t) → Shift[] | null`. `null`: this agent has none of its own. `[]`: it has, and none is right now, also when `shifts()` threw or `wrongShifts` found something, which is logged once through `fault`.
  - The made-up tool `shifter`: table `shifter_things (id, brand_id, kind, state DEFAULT 'open', text)`. `b.getSetting('shifter', LIST)` gives its shifts. Kinds: `find` (`limit: 'write'`), `check` (`limit: 'check'`), both `gather: false`, `most: 5`, `ref` `<brand>:<kind>:<id>`, `about` gives the brand, actions `things_to_find`/`save_find`, `things_to_check`/`save_found_check`. `work()` gives the open things of **both** brands on purpose, so the tests prove that the engine sorts them. It has `rewrite` for a thing with `state='draft'`, draft `s<id>`, with `brandId`.

- [ ] **Step 1: Write the failing tests:** `shifter` loads with `why: null`. A tool whose agent has `shifts: []` gives `/shifts of its agent must be a function/`. One with `shifts` and `earn: ['find']` gives `/earn/`, one with `runs: 5` gives `/runs/`. When `shifts()` throws, `a.look()` twice starts nothing for it, logs one line, and `writer` beside it still starts.
- [ ] **Step 2: Run** `node --test test/agents-shifts.test.mjs`. Expected: FAIL, `"shifts" is not part of an agent`.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `node --test test/agents-shifts.test.mjs test/agents-foundation.test.mjs test/base-tools.test.mjs`. Expected: PASS.
- [ ] **Step 5: Commit** `Agents: a tool may say its shifts`.

### Task 3: The engine keeps to the shift and its brand

**Files:**
- Modify: `base/agents/agents.mjs` (`may`, `countOf`, `waits`, `begin`, `finish`, `runNow`), `base/tools.mjs` (`inRun`, `saveInRun`)
- Test: `test/agents-shifts.test.mjs`

**Interfaces:**
- Consumes: tasks 1 and 2.
- Produces:
  - New reasons of `may`: `'hours'` outside a shift or in its last 15 minutes, `'shift-limit'` when `runs` or `checks` of this shift are used, `'plan-limit'` for the rest of the shift.
  - The setting `agents_limited_at`: when a run last ended at the plan's limit, whatever the agent. Written in `finish`, so it is known after a restart and to the connector.
  - `makeAgents(...).shift(tool) → { brandId, start, end, mayStart, runs, checks, kinds, used, usedChecks, tokens, limited } | null`. `used` counts the kinds with limit `write`, `usedChecks` those with `check`, `kinds` is every kind by its id. `limited`: `agents_limited_at` lies in this shift.

How each part changes, only for an agent with shifts:

| Where | Rule |
|---|---|
| `may` | Off and paused as before. Then the shift, also for comments and for Run now: what the caller says about `hours` doesn't count. Then its number, then the 60 of all agents in the lane `work`, then the plan |
| `waits` | A thing whose `whoIs(b, kind, ref).brandId` isn't the shift's brand is left out without a word. One whose brand can't be told is left out and logged |
| `begin` | `rules` holds only `learn.rulesFor` for this brand, never `row.rules`. `notebook` gives its own page, never "How we work" |
| `inRun`, `saveInRun` | Before a save and after a read: the open shift's brand must be the thing's brand, otherwise `ENDED`. In `saveInRun` inside the same step as the save |

- [ ] **Step 1: Write the failing tests**, with the `office()` of `test/agents-foundation.test.mjs` copied into this file and the clock at `at(10)`:

```js
test('only the brand of the open shift gets a run', async () => {
  const w = office(), m = w.thing(2), r = w.thing(1); await w.look(); assert.deepEqual(w.things(1), [`2:find:${m} taken`]); w.started[0].finish(GOOD); await settle();
  w.save(m); await w.look(5 * MINUTE); assert.equal(w.started.length, 1, 'the other brand waits'); w.clock.t = at(15); await w.look(); assert.deepEqual(w.things(2), [`1:find:${r} taken`]);
});
test('nothing starts before, in the last 15 minutes, after, or on Monday and Tuesday', async () => {
  for (const t of [at(9, 59), at(12, 15), at(12, 31), at(11, 0, 5), at(11, 0, 6)]) { const w = office(); w.clock.t = t; w.thing(2); await w.look(); assert.equal(w.started.length, 0, String(t)); assert.match(w.a.runNow('shifter', w.owner).error, /^It works in its shifts\. The next one begins /); }
});
test('runs and checks are counted for the shift, not for the day', async () => {
  const w = office({ shifts: [{ ...LIST[0], runs: 2, checks: 1 }, LIST[1]] }); w.past(2, 'find', at(10)); w.thing(2); await w.look(); assert.equal(w.started.length, 0); assert.match(w.a.runNow('shifter', w.owner).error, /2 runs of this shift/);
  w.thing(2, 'check'); await w.look(MINUTE); assert.equal(w.started.length, 1, 'a check has its own number'); w.clock.t = at(15); w.started[0].finish(GOOD); await settle(); w.thing(1); await w.look(); assert.equal(w.started.length, 2);
});
test('a run that lasts into the other shift saves nothing, also when the PC slept', async () => {
  const w = office(), m = w.thing(2), run = w.work('find', [`2:find:${m}`]); w.clock.t = at(12, 30); assert.match((await run.call('save_find', { id: m, text: 'x' })).error, /ended/); assert.equal(w.row(m).state, 'open');
  const n = office(), k = n.thing(2), late = n.work('find', [`2:find:${k}`]); n.clock.t = at(15, 5); assert.match((await late.call('save_find', { id: k, text: 'x' })).error ?? '', /ended/);
});
test('a brand that is switched off in the middle ends the saving', async () => {
  const w = office(), m = w.thing(2), run = w.work('find', [`2:find:${m}`]); w.b.setSetting('shifter', [LIST[1]]); assert.match((await run.call('save_find', { id: m, text: 'x' })).error, /ended/); assert.equal(w.row(m).state, 'open');
});
test('the limit of the plan ends the shift, also after a restart', async () => {
  const w = office(); w.thing(2); await w.look(); w.started[0].finish({ ...GOOD, ok: false, state: 'failed', why: 'limit' }); await settle(); const again = w.make(); again.agents.look(); await settle(); w.clock.t = at(12); again.agents.look(); await settle(); assert.equal(w.started.length, 1); assert.equal(again.agents.shift('shifter').limited, true);
  w.clock.t = at(15); w.thing(1); again.agents.look(); await settle(); assert.equal(w.started.length, 2, 'the next shift begins anew');
});
test('a comment waits for the shift of its brand', async () => {
  const w = office(), d = w.draft(1); good(await w.ask(w.owner, 'POST', '/base/agents/comments', { tool: 'shifter', ref: `s${d}`, text: 'Shorter' })); await w.look(); assert.equal(w.started.length, 0); w.clock.t = at(15); await w.look(); assert.deepEqual(w.runs(), ['shifter comment talk running']);
});
test('a run hears nothing that is not from its brand', async () => {
  const w = office(); w.db.prepare("UPDATE agents SET rules='OWNER RULE' WHERE tool='shifter'").run(); w.b.agents.notebook.save(2, '', 'HOW WE WORK', w.owner); w.b.agents.notebook.save(2, 'shifter', 'MINE', w.owner); w.b.agents.notebook.save(1, 'shifter', 'OTHER BRAND', w.owner); w.thing(2); await w.look();
  const heard = w.started[0].system + w.started[0].prompt; assert.match(heard, /MINE/); assert.doesNotMatch(heard, /OWNER RULE|HOW WE WORK|OTHER BRAND/);
});
```

- [ ] **Step 2: Run** `node --test test/agents-shifts.test.mjs`. Expected: FAIL in each new test.
- [ ] **Step 3: Implement.** Words of Run now: `It works in its shifts. The next one begins Wednesday at 10:00.` With an open shift that is in its last 15 minutes the same words. No shift at all: `It has no shift. Switch a brand on in its settings.` Used up: `This agent has used its 8 runs of this shift.`
- [ ] **Step 4: Run** `node --test test/agents-*.test.mjs`. Expected: PASS, with the old tests unchanged.
- [ ] **Step 5: Commit** `Agents: a run belongs to one shift and one brand`.

### Task 4: What a tool may ask about its shift

**Files:**
- Modify: `base/agents/part.mjs`, `base/tools.mjs` (the `Object.assign(base.agents, …)`)
- Test: `test/agents-shifts.test.mjs`

**Interfaces:**
- Produces: `base.agents.shift(tool)`, as in task 3, and `base.agents.used(tool, { from, to })`, which is `usedBetween`. Both only read, so `work()` may call them.

- [ ] **Step 1: Write the failing test:** at `at(10)` after one run of `find` with 100 tokens, `b.agents.shift('shifter')` has `brandId: 2, used: 1, usedChecks: 0, kinds: { find: 1 }, tokens: 100, limited: false, mayStart: true`. At `at(13)` it is `null`, and `b.agents.used('shifter', { from: at(10), to: at(12, 30) }).runs` is `1`. For a tool without shifts it is `null`. With `PRAGMA query_only=ON` both work.
- [ ] **Step 2: Run.** Expected: FAIL, `shift` is not a function.
- [ ] **Step 3: Implement**, with `shift: () => null` as the stand-in in `part.mjs`, like `mayWork`.
- [ ] **Step 4: Run** `node --test test/agents-shifts.test.mjs`. Expected: PASS.
- [ ] **Step 5: Commit** `Agents: a tool can ask about its shift`.

### Task 5: The web for Creater, and two words of history

**Files:**
- Modify: `base/agents/rules.mjs`, `base/tools.mjs` (`checkAgent`), `base/agents/agents.mjs` (`begin`), `base/history.mjs` (`WHAT`, `ALONE`), `base/ui/parts.mjs` (`WHAT`, `DONE`)
- Test: `test/agents-foundation.test.mjs` (the test "only Poster gets the web"), `test/base-tools.test.mjs`, `test/ui-look.test.mjs`

**Interfaces:**
- Produces: `WEB_TOOLS = ['poster', 'creater']` in `rules.mjs`, the only list, asked in both places that say `'poster'` today. History words `content` and `site_fix`, both without a customer.

- [ ] **Step 1: Change the test of the web** to: `demo` with `web: true` is refused with `/only Poster and Creater may search the web/`. `poster` and `creater` with `web: true` start with `web: true`, and with `false` without. `creater` with `web: true` and `asks: true` is refused.
- [ ] **Step 2: Add the failing test of the history:** `b.history.add({ brandId: 2, tool: 'creater', what: 'site_fix', text: 'Sample page' })` gives an id, the same with `content`, and `b.history.count` counts one of each.
- [ ] **Step 3: Run** both files. Expected: FAIL.
- [ ] **Step 4: Implement.** In `parts.mjs`: `content` is "Put online", counted as "piece put online", "pieces put online". `site_fix` is "Fixed on the website", counted as "fix seen live", "fixes seen live". Both belong to `creater`.
- [ ] **Step 5: Run** `node --test test/agents-foundation.test.mjs test/base-tools.test.mjs test/ui-look.test.mjs test/ui-parts.test.mjs`. Expected: PASS.
- [ ] **Step 6: Commit** `Base: Creater may search the web, and two new words of history`.

### Task 6: Shifts in Settings and in the control room

**Files:**
- Modify: `base/agents/agents.mjs` (`list`, `stateOf`, `settings`), `base/ui/agents.mjs` (`stateLine`, `topHtml`, `formHtml`, the page's `onsubmit`)
- Test: `test/agents-shifts.test.mjs`, `test/agents-screen.test.mjs`

**Interfaces:**
- Produces, in each entry of `list()` for an agent with shifts: `shift: { brand, end, used, of } | null` and `next: { brand, start } | null`. `runs` and `most` aren't given. State `resting` with `why: 'shift-limit'` has `used` and `of`.

| State | The sentence |
|---|---|
| `hours`, with a next shift | `Next: Wednesday 10:00, Meeticulous` (the day as `when()` says it) |
| `hours`, none | `No shift. Switch a brand on in its settings` |
| `shift-limit` | `Done for this shift: 8 of 8 runs` |
| `plan-limit` | `The limit of your Claude plan is reached. This shift is over` |
| Under the name, in a shift | `Meeticulous until 12:30. 3 of 8 runs in this shift` |

The form shows only the Claude model, and a link `Days, hours and runs` to `/settings/<tool>`. `settings()` refuses `runs`, `hours` and `rules` for such an agent with `This agent works in shifts. Change them in its own settings.`

- [ ] **Step 1: Write the failing tests:** each sentence above from `stateLine` or `topHtml`. `formHtml` of an agent with shifts has no `runs-` and no `rules-` box. `a.settings('shifter', { runs: 5 }, owner)` is refused, `{ model: 'opus' }` is saved. An agent without shifts gives the same HTML as before.
- [ ] **Step 2: Run** `node --test test/agents-shifts.test.mjs test/agents-screen.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.** The Manager's page and "Start the day" use `stateLine`, so they follow by themselves.
- [ ] **Step 4: Run** the two files and `test/manager-screen.test.mjs`, `test/briefing.test.mjs`. Expected: PASS.
- [ ] **Step 5: Look at it:** `TRY_PORT=5183 npm run try` in the worktree, with `TOOLS_DIR` holding a copy of `tools/` and `shifter`. Settings, Agents in light and dark, by keyboard, at 375 px.
- [ ] **Step 6: Commit** `Settings: shifts of an agent`.

### Task 7: The papers and the whole set

**Files:**
- Modify: `ARCHITECTURE.md`

- [ ] **Step 1: Write** in "A tool describes itself" the part `shifts()`, in "What the base gives a tool" `base.agents.shift` and `.used`, in "Background work" how a shift starts, counts and ends, in "Claude" that Creater may search the web too and why, and the two words in `history.what`.
- [ ] **Step 2: Run** `npm test`. Expected: all pass. No other session runs its browser tests meanwhile.
- [ ] **Step 3: Commit** `Papers: agents that work in shifts`, then open the pull request with what wasn't checked.
