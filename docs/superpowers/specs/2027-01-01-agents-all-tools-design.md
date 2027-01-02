# Every tool's agent, one by one

Status: **approved by the owner on 1 January 2027.** On 1 January 2027 the owner approved [the agent company](2027-01-01-agent-company-design.md) and [its engine](2027-01-01-agents-design.md), then asked for the design of all other tools too, so that several can be built at the same time.
Lines marked **(my call)** were chosen by Claude. What the code does today was read on 1 January 2027, tool by tool.

This file says what each agent does in its tool. The company design says how they work together. **Where reading the code showed that the company design can't work as written, this file wins.** Those places are collected under "What changed" at the end.

## What every agent has in common

`start(base)` of a tool may return `agent`. This is the whole contract. Every lane builds against it:

```js
agent: {
  job: 'Prepares your calls. You make them',
  runs: 25,                                             // optional, 1 to 30: how many runs a day it starts with. Without it 12
  kinds: [{
    id: 'call', says: ['call to prepare', 'calls to prepare'],
    most: 5,                                            // things in one run
    list: 'calls_to_prepare',                           // the action Claude starts with
    uses: {},                                           // other actions it needs: { read_business: (args) => 'first:' + args.id }. A null ref: not about one thing
    saves: { save_call_notes: (args) => `call:${args.id}` },   // ends one thing. Must finish at once, never a promise
    web: false,                                         // may search the web. Only Poster
    drafts: false,                                      // counts towards the day's drafts
    lane: 'work',                                       // or 'talk': the owner waits for it
    hours: null,                                        // null: the usual ones. { days, from, to } in minutes, or 'always'
    gather: true,                                       // false: start at once
    limit: 'write',                                     // whose daily number it uses: 'write' 12 or `runs`, 'check' 12, 'comment' 12, 'talk' 30
    work() { return [{ ref: 'call:12' }]; },            // what waits, first things first
  }],
  drafts: {                                             // optional: for the second agent. A draft is 'm12', not the ref of its work
    unchecked() {},                                     // [{ draft, print }]. print: a fingerprint of the words
    read(draft) {},                                     // { fields, facts, rules }, through hidePeople
    wrong(draft, why, task) {},                         // goes back to the writer once
  },
  results({ from, to }) {},                             // optional: [{ group, area, n: { … } }], numbers only
  rewrite: { read(draft) {}, save(draft, fields, task) {} },   // optional: Ask for changes. fields has names, such as { subject, body } or { say_mr, say_hi, say_en, whatsapp }
  rehearse(kind, ref) {},                               // optional: what Claude needs to write without saving
  earn: [],                                             // optional: kinds that may leave by themselves
}
```

- **An agent without Claude** (Leader) has `kinds: []`. Its own job asks `base.agents.mayWork(tool)` first: on, not paused, in its hours. So Pause all stops it too.
- **The plan in force is in the base,** because Claude's connection is another program and would not see what is only in memory. Every tool asks `base.agents.planNow(brandId)`:

```js
{ id, brandId, from, to, lowestScore, lines: [{ group: 'gym', city: 'Sample City', areas: ['Sample Nagar'], searches: 2, emails: 35 }], calls: 4, samples: 1, quotes: 2 }   // or null
```

- **What we know of a find** comes from `findFacts(b, key)` in the base: `{ group, city, locality, searchedAreas, score }`. The groups move from Leader's folder to `base/business-kinds.mjs`, because Mailer needs them too.
- **`fitsPlan(facts, plan)`** is one plain function for everybody: the group is in a line, the score is high enough, and the find **lies in** one of its areas. If Google gave no area, all areas of the search that found it must be in the plan. When in doubt it doesn't fit.
- **Results** are rows `{ group, area, n }`. Mailer's `n`: `wrote, answered, stopped, back`, for each business once, and only when 21 days have passed since its first email. Leader's: `found, withEmail, fits`.
- **Jobs for Today** may carry `weight`: a number, higher comes first among equals in the briefing. Quoter gives the amount, Mailer how far the customer is. The briefing works without it.
- **`work()` only reads.** The engine calls it with the database set to read only (`PRAGMA query_only`), so a function that writes while looking fails in its test. Today several do: Poster's `plan()`, Quoter's `mailFor`, Mailer's `openStep`, Maker's `open`.
- **A list action in a run gets `task`:** `{ runId, refs, taken }`. It returns only `refs`.
- **`ask_person { ref, question }`** is there in every run. The thing waits until a person answers, in the briefing or on the phone. The question goes through `hidePeople`, and the answer comes back as `a_person_says`.
- **A save that is called twice for one thing** in a run is refused the second time.
- **Every kind is its own run.** So the one who checks is never the one who wrote.

## Mailer

Engine design, and here only what reading the code added.

| Kind | Ref | Work | Actions |
|---|---|---|---|
| `answer` | `reply:<id>` | Replies that wait, oldest first, without a suggestion | `replies_to_answer`, `save_answer` (new) |
| `followup` | `f:<lead key>:<number>` | `followupsDue`, not in test mode | as today. **Checked** |
| `first` | `first:<lead key>` | `toWrite`, then `waitsFor`, then **fits the plan**, if there is one | as today, uses `read_business`. **Checked** |

- A suggested answer isn't checked by a second agent: a person reads it before sending, and code refuses numbers and promises **(my call)**.
- **Fits the plan:** `fitsPlan` from the base. This filter stands after `toWrite`, never inside it, because Leader's website checks use that list too. It needs Leader's new scores. With the old ones the plan asks to switch them on.
- **A suggestion has its own table.** Kept as a draft answer it would be deleted by today's `sendReply`, or look as if a person wrote it.
- **Adding a next step** from a reply uses the allowed steps the reply already has. It never marks the reply as handled. A call is added only if they asked to be called, for today. A sample is added only if the last email offered it word for word and the reply is a plain yes ([design](2027-01-02-reply-to-sale-design.md), part 3). The reply closes when the sample has left.
- **What a reply means** comes in the same save, with the customer's own words ([design](2027-01-02-reply-to-sale-design.md)). It sorts and prepares, and sets no label.
- **Rewriting** (`rewrite`) works on the whole letter without signature. Afterwards the three pointers are read from the new text again, or emptied, because follow-ups use them to avoid saying a thing twice. Only `messages`, not emails to known customers.
- The saves are wrapped as async today for no reason. They become plain functions. Only `read_business` waits for the internet.
- **Columns in `messages`:** `agent`, `agent_run`, `touched_at`. Later `approved_grant`, `seen_minutes`.

## Leader

**No Claude.** Its agent is code that runs the plan's searches.

- From the plan: kinds, areas, city, how many. One search for each line, through today's `find()`, in the owner's name, with "From the plan" in the log.
- **Before it starts one, it looks whether we had it:** same city, area and kind, done without errors in the last 60 days **(my call)**. Then it takes the next area of the plan, and says so when none is left. Nothing in the code checks this today.
- One of its searches at a time and two a day **(my call)**, because a search holds the lock that pictures and checks need. Only when Docker is open. It never opens Docker itself: the briefing asks.
- A search a person started always goes first.
- It remembers which search belongs to which line of the plan in its own table `leader_plan_searches`.
- **It doesn't press Keep.** Keep makes a customer and a job in Today for each find, and a plan would fill Today with hundreds. Mailer takes finds that fit directly, as it does now. A business becomes a customer when it is written to.
- `results`: found, with an email, and above the score, by kind and area.

## Prospector

| Kind | Ref | Work | Actions |
|---|---|---|---|
| `prospect` | `p:<id>:<email number>` | People who fit, with a first name and a group, whose next email is due and **not yet drafted** | `prospects_to_write`, uses `read_prospect`, saves `save_prospect_email` |

- Today's list also shows people who have an untouched draft of Claude's. For the agent they are done, or it would write the same email all day.
- **At most 3 in a run (my call):** it reads each website politely, half a minute or more each. Reading and saving must be in the same run, because what was read is only in memory.
- It exists only if an active owner may open Prospector. Its log shows no name and no website to anyone else: "1 email".
- Nothing can be earned, and no second agent reads its drafts in this version, so what it knows stays in it **(my call)**. A person decides who fits and approves each email. **The Manager gets nothing from it,** not even counts.

## Poster

| Kind | Ref | Work | Actions |
|---|---|---|---|
| `round` | `round:day` or `round:week` | Today's conditions for a round: fewer than 15 waiting drafts, an open time in the next three days, 9:00 to 22:00, 90 minutes since the last one; six days for a week | `poster_round`, uses `save_post`, saves `finish_round`. **Web** |
| `check` | `post:<id>:<words>` | Drafts nobody has checked with these words | `posts_to_check`, saves `save_check`. **Web** |

- It replaces the scheduled tasks `poster-round`, `poster-week` and `poster-check`, each after the owner's yes. Hands-off mode, the sensitive list and the money limits stay exactly as they are.
- **It may search the web and open pages. No other agent may.** It sees no customer, so a page that tells it to do something finds nothing to take.
- The conditions and the two lists need a version that only reads. Today looking also gives posts their times.
- A round belongs to its run (`poster_rounds.agent_run`). Only that run may save posts to it. If the run ends early, the round is closed, and a failed one doesn't use up the 90 minutes.
- **The founder's voice needs one thing from the owner.** Today's rounds use a writing skill that only the Claude app has, and a run has no skills. So Poster's settings get a box "How I write", which the owner fills once from that skill. Without it the agent writes only for the brand. Ten of its founder posts are read beside ten of today's before the scheduled tasks are paused.
- **Until the owner has passed its gate, every post of the agent is for the owner only** (`owner_only`, which Poster has today). Otherwise a founder's post without a fact to check could go to the community, and a checked one to X, while the owner is still judging them.
- Its hours are Poster's own, every day. Its files `x.mjs` and `budget.mjs` aren't touched, because step 17 moves them on 19 January.

## Listener

**After step 17 (19 January), because that changes its table, its rules and both actions.**

| Kind | Ref | Work | Actions |
|---|---|---|---|
| `reply` | `question:<id>:<asked again>` | Open questions that are not too late and have no reply | `questions_to_answer`, saves `save_reply` |

- No web. It knows our own facts from the brand. It needs "not useful" as an answer, which step 17 brings. Without that it would try the same question until it is a week old.
- Posting online stays by hand, always. An idea for Poster stays a person's click.
- It replaces the two tasks step 17 plans at 10:15 and 18:15: new questions wake it instead.

## Maker

| Kind | Ref | Work | Actions |
|---|---|---|---|
| `sample` | `sample:<step>` | Open sample steps without words, as `samples_to_write` finds them | `samples_to_write`, saves `save_sample`. **Checked** |

- It wakes when Mailer, Caller or a person adds the step. Name, phone, hours and look come from data, as today.
- Pictures are still made when a person opens the sample. That starts a browser and may wait for a search.
- `rewrite` covers the words and the email. Words a person wrote are rewritten only after a comment.

## Quoter

| Kind | Ref | Work | Actions |
|---|---|---|---|
| `fill` | `quote:<step>` | Quote steps whose quote has no lines, for a brand with a price list | `quotes_to_fill`, `save_quote_items` (new) |
| `ask` | `ask:<quote>:<round>` | Sent quotes that have to be asked about today and still have the standard text | `quotes_to_follow`, saves `save_quote_followup`. **Checked** |

- **`quotes_to_fill`** gives what the customer and we said, hidden through `hidePeople`, and the names of the items on the price list, each with a short number for this run. **No price, no total, no discount.**
- **`save_quote_items { id, items: [{ item, qty, because }], missing }`:** each item must be on the list and switched on. `because` must be copied word for word from what was given. The quantity must stand there too, otherwise it is 1 and marked "Check the number". `missing` says in words what they want that isn't on the list.
- Code fills in name, price, tax and code from the price list, through today's `save()`. It passes on the state, GSTIN and address that are there, because an empty one would overwrite the customer's.
- It works only on a draft without lines, never on one a person began. Nothing is saved if their GSTIN is wrong: a person gets it with the reason.
- The quote says "Chosen by Quoter's agent" with the reasons, until a person saves it.
- Nothing can be earned, ever. The owner approves every quote, and the number still comes from Papertrail by hand.

## Reporter

| Kind | Ref | Work | Actions |
|---|---|---|---|
| `words` | `report:<step>` | Open reports with notes of a person and without Claude's words for these notes | `reports_to_write`, saves `save_report_words`. **Checked** |

- Small on purpose: without notes there is nothing true to write. So the briefing asks the owner one question for each due report: "What did you do for them this month?" The answer is the note, and the agent writes from it.
- The numbers are looked up by code, as today. The words are an offer a person takes or not.

## Reminder

**No Claude.** Any tool may return `evening(user)`: at most 3 lines, made by code from numbers and business names. Only the Manager has it for now:

```
Goal: 3 of 5 new clients, 17 days left. Behind on answers.
Left by themselves today: 12 follow-ups. 1 waits for you to look at.
2 proposals wait.
```

The message stays at 12 lines. What is late, waiting and broken comes first, and these lines go first when there is no room.

## Manager

Company design. What the code adds:

- It is the first tool outside the four groups. Its group is `lead`, drawn under Today without a heading, for the owner only.
- **Its numbers:** emails and answers from Mailer's `results`, finds from Leader's, calls, samples, quotes and clients from `base.history.count`, all by the same weeks. By kind of business only for emails, answers and finds. For the rest it says "not counted by kind".
- History began when each tool moved, so older calls and quotes aren't counted. The page says from which day it counts.
- **"Work in progress"** comes from the list of customers and their history in the base. Someone only Prospector knows isn't there.
- **Pages:** Control room, Goal and plan, Work in progress, What they learned. Talk opens in the details.
- **Kinds of its own:** `talk` (`talk:<message>`, lane of its own, reads only, and `propose`), `plan` (`plan:<week>`, when code sees that we are off), `learn` (`learn:<tool>:<week>`).

## The checker

In the base, not a tool. One kind for all drafts with `check: true`: ref `<tool>:<draft>:<words>`, actions `drafts_to_check` and `save_verdict { id, holds, wrong: [{ quote, why }] }`. `quote` must stand in the draft. It gets the draft, the facts it was written from and the tool's rules, never who wrote it or why. At most 10 in a run.

## What changed against the company design

| Company design | Now | Why |
|---|---|---|
| Leader keeps finds above the score by itself | It doesn't press Keep | It would put hundreds of jobs into Today |
| The Manager gets counts from Prospector | It gets nothing | An owner who isn't named for it gets nothing today, and that stays |
| Agents have no web | Poster has | Its facts can't be written or checked without |
| A stage begins when the one before passed its gate | **Building goes side by side. Turning on keeps the gates** | The owner wants several built at once |
| Quoter's Claude picks items by their number | By a short number made for the run | The real ones are long random ids |

## Finished when

1. `work()` of every agent runs on a read-only database and leaves no trace.
2. For each kind: new work wakes it once, a saved thing isn't work again, and a foreign id is refused.
3. Each agent off, and Claude off: the tool's own tests pass unchanged.
4. Quoter: Claude's answer holds no price, an item not on the list is refused, and no customer detail is lost.
5. Poster: nobody else gets the web, also when a tool's description asks for it.
6. Prospector: a person who isn't named for it finds no name, website or count from it in any list, log, talk or message.
7. Leader: the same search isn't done twice in 60 days, and a person's search isn't held up by the plan.
8. One invented customer goes from find to quote with every agent on, and nothing typed twice.
