# From reply to sale, step 2: a yes starts Maker

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a plain "yes" to the sample our email offered puts that sample on Maker's list, and the sample goes out as the answer to that yes, after a person approved it.

**Architecture:** Mailer's agent asks for the step, code decides. The step carries the number of the message it answers, the subject of that talk and the customer's address by its id. Maker hands these to the base's email, which can already answer a message. Mailer closes the reply once the step says that the sample was sent. No tool reads another tool's tables, and the database stays as it is.

**Tech Stack:** Node 22 with its built-in SQLite and test runner, plain JavaScript modules. No new package.

**Spec:** [From reply to sale](../specs/2027-01-02-reply-to-sale-design.md), part 3. The offer itself is step 3, so until then no email holds it and the step is only ever added in tests.

Branch `feat/yes-starts-maker` from `master`. Lane M (`feat/agents-freedom`) changes some of the same files of Mailer. Whoever merges second takes the other's in.

## Global Constraints

- Nothing reaches the customer before a person approved the two pictures and the words, tried through the screen, the route and SQL.
- Claude gets no phone number, no email address and no new way to act. Only a run of Mailer's own agent may add the step.
- When in doubt, no step: a person sees "Make a sample" as the green button instead.
- At most one green button. Undo works for 10 seconds and puts back exactly what was there.
- No change in the database. Customers in tests are invented.
- On this PC only the test files of this work, with `--test-concurrency=1`. GitHub runs the whole set.
- All tasks by Opus: they decide what a customer gets.

## Review Focus

1. A yes that isn't one: "yes, but…", "yes, we have one", "yes?", "yes to everything you said about price", "ok thanks", a "yes" in the signature. No step. → Task 1
2. A yes to our own later answer, which held no offer, after an email that did. No step. → Task 2
3. Take back while the approved sample already waits to leave: refused, because the email would leave all the same. → Task 2
4. They wrote from an address that isn't on their page, or that address is marked as wrong: the person sees it and chooses. → Task 3
5. An approval from a page that was opened before the step got its talk: refused, because the subject is another one now. → Task 3

## Files

| File | Job |
|---|---|
| `tools/mailer/yes.mjs` (new, pure) | Is this reply a plain yes, and nothing else |
| `tools/mailer/compose.mjs` | `OFFER`, the words of the offer. Step 3 puts them in emails |
| `tools/mailer/rules.mjs` | The meaning `yes` |
| `tools/mailer/answers.mjs` | `save_answer`: `add_step` takes `sample` too, and what Claude is told |
| `tools/mailer/mails.mjs` | What the step carries, the page of the reply, Take back, closing the reply |
| `tools/mailer/today.mjs`, `tool.mjs`, `screen.mjs` | The line in the lists, the job each minute, the page |
| `tools/maker/samples.mjs`, `screen.mjs` | The answer in the same talk |
| `base/customers.mjs` | A no closes a sample that answers an email |

### Task 1: a plain yes, the offer and the meaning

**Interfaces — produces:** `isPlainYes(said: string): boolean` from `yes.mjs`; `OFFER: string` and `hasOffer(body: string): boolean` from `compose.mjs`; `{ id: 'yes', name: 'Yes to the sample', green: 'sample', answer: false }` first in `MEANINGS`.

- [ ] Tests in `test/mailer-yes.test.mjs`: every word of the whole reply has to be one of ours. True: `yes`, `Yes please send`, `sure`, `हो`, `हो पाठवा`, `हाँ भेजिए`, `ho pathva`, `haan bhejo`, `Yes please 👍`, a yes with "Regards" and a name and phone number under it. False: everything in Review Focus 1, `don't send`, `हो, पण किंमत किती?`, `yes, in March`, `ok thanks`, an empty text, 5,000 letters. `hasOffer` is true across line breaks, and false when one word was changed.
- [ ] See them fail, write the three, see them pass. Update the meanings test. The sixty of `test/practice/replies.mjs` stay as they are: a yes needs an email with the offer before it.
- [ ] Commit.

### Task 2: the step, the reply until it is sent, and after

**Interfaces — produces:** the step `{ type: 'sample', line: 'Added by Mailer', note: 'They wrote: "…"', fill: { why, answers: <message id>, subject: 'Re: …', contactId: <id or null> } }`; `closeAnswered(b)` in `mails.mjs`; in the page of a reply `suggestion: { step: 'sample', fixed?: true }`. `fixed`: there is nothing to take back.

- [ ] Tests in `test/mailer-sample.test.mjs`, with Mailer and Maker on one empty database:
  - a yes to the offer in a run adds one step with that fill, and the reply stays open without a label
  - refused with a reason, and nothing saved: no offer in the last thing we said, in the one they answer by its number, or after a person changed the offer; not a plain yes; Lost; `answer_needed` true; words that aren't theirs
  - nothing added, but saved: a sample is open, or was sent in the last 30 days; from the Claude app
  - Take back, and its Undo; refused once the approved sample waits to leave
  - the reply closes only after `sample sent`, not in test mode, not after Skip, Take back or Done by hand; once; also after a restart in between
  - No, Stop, Never contact and a no on the customer's page close the step, and Undo opens it again
  - "Make a sample" by a person carries the same fill, and is not offered while one is being made
  - another customer's reply changes nothing
- [ ] See them fail, build, see them pass. Commit.

### Task 3: Maker answers in the same talk

**Consumes:** the fill of task 2. **Produces:** `show().answer: { contactId: number | null }` or `null`, and `show().subject` is the subject of the talk.

- [ ] Tests in the same file: the email that leaves has `inReplyTo`, `references` and the subject of the talk, and goes to the address they wrote from; no such address gives `contactId: null`; an old page is refused; two people, a double click and a crash between approval and sending give one sample and one email; nothing leaves by route or SQL before the approval.
- [ ] Tests of the page in `test/maker-screen.test.mjs`: no box for the subject, "It goes as the answer to their email", and the warning about the address.
- [ ] See them fail, build, see them pass. Commit.

### Task 4: the page of the reply, the lists, and the words

- [ ] Tests in `test/mailer-agent-screen.test.mjs`: "Reads like Yes to the sample", "Maker has it. You look at it before it leaves." with Take back and no green button; without a step "Make a sample" is green; Maker off says it is a reminder in Today. In `today`: the line, folded, and not counted as waiting.
- [ ] README, `docs/GUIDE.md`, ARCHITECTURE.md (the fill of a sample step), and the rule in "every tool's agent". The practice database gets one such reply.
- [ ] Try it by mouse, by keyboard and at 375 wide. Commit.

## At the end

The test files of Mailer and Maker, then one fresh review of the branch, one pass of fixes, and the pull request.
