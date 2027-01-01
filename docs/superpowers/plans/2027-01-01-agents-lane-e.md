# Agents, lane E: proof and plan

**Goal:** plain functions that decide what is a fact, when a test is over, which find fits the plan, and what a goal means for a week. No database, no clock, no internet, no new package.

**Files:** `base/proof.mjs`, `base/plan.mjs`, `test/proof.test.mjs`, `test/plan.test.mjs`. Nothing else.

**From:** [the map](2027-01-01-agents-all-at-once.md), [the company](../specs/2027-01-01-agent-company-design.md) ("Goal and plan", "Proof", "Rehearsal"), and the contract in [every tool](../specs/2027-01-01-agents-all-tools-design.md).

## `base/proof.mjs`

- [x] `luck(a, b)`: the two-sided exact test. A side is `{ answered, of }`. Checked against whole-number arithmetic, and with thousands on each side
- [x] `compare(a, b, { once })`: `{ fact, better, luck, more, says }`. A fact only under 1 in 100, or 5 in 100 for a fair test (`once: true`), and from 100 businesses on each side. `more`: about how many more each side needs if the rates stay as they are, or null if the two are too alike to say
- [x] `testSize(rate)`: businesses on each side, so that twice as many answers are noticed 80 of 100 times. Checked by working out the real chance with `luck`
- [x] `testDays(size, perDay)`: days of writing, and the 21 days of waiting
- [x] `rehearsal(picks)`: after each pick, whether it is decided

## `base/plan.mjs`

- [x] `fitsPlan(facts, plan)`, as in the contract. When in doubt it doesn't fit
- [x] `planWrong(plan, { groups, limits })`: what is wrong, in plain words, or null
- [x] `workBack(...)`: from a goal to a week, never above a limit. If it can't be reached: the day or the number that can, and both of them work when they are asked again

## Before the pull request

- [x] A fresh reader checks the maths without being told what we think of it. What it found is fixed, or stands in the pull request
- [x] The whole set of tests, once

## Chosen here (my calls)

| What | Why |
|---|---|
| Our own rate counts from 100 on, as in "Proof". Before that it is the owner's guess | One rule for what is enough |
| The last first emails of a goal leave 21 days before its day | That is how long we wait for an answer |
| What is already under way is taken off (`open`) | Otherwise each goal looks out of reach in its last three weeks |
| The same kind, city and area can't stand in a plan twice | The emails would be counted twice |
| A later day is offered up to two years ahead | After that it is no plan |
