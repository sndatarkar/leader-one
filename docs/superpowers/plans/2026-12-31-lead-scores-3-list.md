# Lead scores, step 3: Rajmudra's email list

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mailer's list of first emails follows the label and the score of Rajmudra, Claude gets better facts, and two brands never write to one business at once.

**Architecture:** The list already comes from one place, `newFinds` in `base/old-work.mjs`. It gets the label and the order there, so Mailer, Claude and Check website all follow. A new file in the base knows what another brand did with a business. The list, the approval and the last check before sending ask it.

**Spec:** [Lead scores](../specs/2026-12-31-lead-scores-design.md), "Emails".

## Global Constraints

Those of [step 1](2026-12-31-lead-scores-1-facts.md). The order, the label and the facts count only once the owner uses the new scores. The rule of one brand at a time always counts.

## Decided here, because the design leaves it open

| Question | Answer |
|---|---|
| A business a person kept, without the label | It stays in the list while its step "Write the first email" is open. A person's choice is worth more than a score |
| After an answer to the other brand | Claude doesn't get the business, and a draft Claude wrote can't be approved unless a person changed it. An email by a person may go |
| Somebody only Prospector knows | The reason doesn't say so, because not everyone may open Prospector |
| Numbers in the facts | None. Claude gets words, such as "more reviews than most similar businesses nearby" |
| The other direction, Meeticulous to a business of Rajmudra | Step 4, with its own list |

## Tasks

- [ ] **1. One brand at a time:** `base/two-brands.mjs`, `otherBrand(O, brandId, now)` gives `(find) => null | { at, answered, waits, secret }`. In the list, at approval, and before sending.
- [ ] **2. The list:** the label or an open first-email step, best score first. Off: exactly as today.
- [ ] **3. Facts for Claude:** `what_we_know` in `businesses_to_write` and `read_business`, with where each comes from. Never the score, bad reviews, a reviewer or a phone number. Rules on how to use them.
- [ ] **4. Add an email address** to a find that has none, with Undo.
- [ ] **5. The whole:** all tests, a browser by mouse and keyboard and at 375 px, one fresh review.
