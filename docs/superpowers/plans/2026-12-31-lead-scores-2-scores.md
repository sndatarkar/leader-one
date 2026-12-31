# Lead scores, step 2: two scores and labels

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each find gets a score for each brand and a label. The owner compares them with today's grade, and switches them on.

**Architecture:** One pure file gives points. One file gathers the facts, scores finds and saves the result. Labels are worked out from the saved score, the brand's limit and what a person chose, in SQL that the base shares with Mailer. A setting decides whether the lists use the new scores.

**Spec:** [Lead scores](../specs/2026-12-31-lead-scores-design.md): "The score", "The label", "The screen".

## Global Constraints

Those of [step 1](2026-12-31-lead-scores-1-facts.md). Also: until the owner switches the new scores on, every list, filter, download and Keep works exactly as today. Switching back puts today's back.

## Decided here, because the design leaves it open

| Question | Answer |
|---|---|
| No reviews on Google | Demand, activity and reputation are not checked, so there is no score |
| Growth | New reviews since the count nearest to 90 days ago and at least 30 days old, worked out for 90 days. A count that fell, or a last look over 90 days ago: not checked |
| An old newest review | Counts as old only when growth was checked, is 0, and we looked within 30 days |
| Social website | Their account counts. What else they have is not checked |
| Booking, a kind that is unclear or repairs things | 0, "No sign of appointments". Otherwise every unclear business would get the booking label |
| Which kind | The groups of `grade.mjs`, but a word must begin with the keyword, so "spare parts" is no spa. A shop stays a shop |
| Keep for a brand without a first-email list | A customer, without an email step. For "Both" the brand with a list comes first |
| When all are scored | Once a night, and at the first start |

## Files

| File | Job |
|---|---|
| `tools/leader/score.mjs` | Pure: `kindOf(category)`, `scoreFind(find, know, brand)` |
| `tools/leader/scores.mjs` | `scoreFinds(b, keys?)`, `compare(b)`, `use(b, on, user)`, `setLimit(b, brandId, from, user)`, `setLabel(b, key, brands, user)` |
| `base/lead-scores.mjs` | `scoresOn(O)`, `FITS(brand)`, `BEST(key)`, `labelsOf(O, keys)`: for Leader and Mailer |
| `base/leader-tables.mjs` | Change 6: `lead_scores`, `lead_labels` |
| `base/db.mjs` | Change 7: `sells`, `labelFrom` and `firstEmails` in the brands |
| `tools/leader/compare.mjs` | The page "New scores" |
| `runner`, `searches`, `finds`, `sites`, `tool`, `screen`, `rules`, `export`, `gmaps/routes` | Use them |

`scoreFind` gives `{ score, checked, need, may, parts: [{ id, got, of, why }] }`. `of: 0` means not checked. `score` is `null` under 60 checked points.

## Tasks

- [ ] **1. Points.** Every step at its edge, for both kinds of brand. Unreadable never lowers a score. Too little known gives none.
- [ ] **2. Saving.** Scored after each step of a search, after a new website address, and each night. The neighbours leave the find itself out. 15,000 finds in a few seconds, without stopping the app for longer than a moment.
- [ ] **3. Labels.** By score, by a person, with Undo. A new score doesn't change a person's choice. A shop never gets the booking label by itself.
- [ ] **4. New scores, for the owner:** how many each list gets, with and without email. The limit for each brand. The best 25 of both ways side by side. Use the new scores, or go back.
- [ ] **5. The lists, once switched on:** order, filters for brand, email and lowest score, both scores with their parts on a find, the label, the download, Keep.
- [ ] **6. The whole:** all tests, a browser by mouse and keyboard and at 375 px, 10,000 invented finds, one fresh review.
