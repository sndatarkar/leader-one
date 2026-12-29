# Step 7: Caller

**Goal:** one list of who to call next, what to say, and one button for each result.
**Design:** [Caller](../specs/2026-12-29-caller-design.md), approved on 29 December. The look and the clicks follow the [prototype](../../design/socket/prototype.html).
**How:** the server side (rules, database, access, Claude) and the screen are built at the same time, from the contract below.

## Rules for every task

- Caller is one folder, `tools/caller/`. It reads and writes only `calls`, `call_notes` and its own setting. Everything about customers goes through the base.
- Tests first for results, days, access and the database. Invented customers only, no internet.
- `screen.mjs` imports nothing but `./rules.mjs`. Everything it draws with comes from `ctx.parts`. Text from outside is escaped.
- What Caller needs and the base can't do yet is added to the base, because the next tools need it too.

## Decisions

| | Decision |
|---|---|
| Asking why | The base asks already, for every tool: `base.next.add` refuses a call without a reason to someone we never talked to. So Caller has no `offer` of its own |
| Lost | When a customer becomes Lost, the base closes their open calls for that brand, and a new call is refused until their status changes. So nobody who said no is ever listed |
| No number (my call) | A promised call stays on the list when the number is missing, and says so with a button to add one. The design says "never listed", but then a promise would vanish without a word. After **Wrong number** without another number it is done, as designed |
| A talk | Every result is a `call` in the history, so Reporter can count them. One whose text begins with "No answer" or "Wrong number" is not a talk: it doesn't count as "we talked to them", and isn't shown as the last phone talk |
| Our note | Goes into the history's `text`, behind the result. `said` stays for the customer's own words |
| A blocked customer | `base/changes.mjs` gives every tool the same guard for its own table, `refuseBlocked(db, table)` |
| Calls without a time | Sorted behind the calls with a time of that day. Outside calling hours, or once the target is reached, they fold away under words that say why |
| Call back (my call) | A time the customer chose is kept, also on a Sunday or in the evening. A day without a time moves to a calling day |
| Interested, then Call | Asks the day and time, like Call back |
| Prepared words | Claude's lines are used until we talk to the customer again or they answer. After that, the standard ones, until Claude has prepared new ones |
| What Claude sees | Only what the whole team may see, because the whole team reads its lines. Nothing from Prospector |
| Standard words (my call) | One opening and one WhatsApp message for each language and brand, with `{name}` and `{brand}`. The owner may change them in Settings |

## Contract between the server and the screen

Every address starts with `/api/caller`. A refusal is `{ error }`. Job ids in Today are `step-<id>`; `:id` is the number.

| Who | Address | Body | Answer |
|---|---|---|---|
| team | GET `/jobs/:id` | | see below |
| team | POST `/jobs/:id/result` | `{ result, note?, contactId?, next?, dueAt?, when? }` | `{ ok, said, undo }` |
| team | GET `/numbers` | | `{ target, today, week, lastWeek, early, lately }` |
| owner | GET `/settings` | | `{ target, days: [1..6], start: 10, end: 19, brands: [{ id, name, say: { mr, hi, en }, message: { mr, hi, en } }] }` |
| owner | POST `/settings` | the same | `{ ok, said }` |

```js
// GET /jobs/:id
{ id: 12, why: 'Asked us to call' | null, line, note, tries: 0,          // tries: calls in a row without an answer
  customer: { id, name, kind, area }, brand: { id, name },
  numbers: [{ id, value: '90000 10005', person: null, mobile: true }],   // working ones only, the best first. Empty: no number
  whatsapp: '919000010005' | null,                                       // for wa.me. null: no mobile number
  email: true,                                                           // whether there is a working address
  said: { at, text, language } | null,                                   // the customer's own last words
  talk: { at, text } | null,                                             // the last call that was answered
  language: 'mr' | null,                                                 // the customer's, or what they last wrote in. null: the one used last, else Marathi
  say: { mr, hi, en }, message: { mr, hi, en }, from: 'claude' | 'standard',
  facts: ['No website found on Google.', 'Rated 4.3 by 24 people on Google.'],
  next: ['call', 'email', 'sample', 'quote'] }                           // what can follow "Interested", in this order
```

- `result`: `interested`, `details`, `back`, `later`, `no`, `no_answer`, `wrong`, `never`. In the words of the buttons: Interested, Send details, Call back, Not now, Not interested, No answer, Wrong number, Never contact.
- `interested` needs `next`. With `next: 'call'` it takes `dueAt` and `when` too. `back` needs `dueAt` and `when`: `'at'` with a time, `'day'` without.
- `details` needs a mobile number, or `next: 'email'`, which makes a Write email step as well.
- `contactId`: the number that was dialled. Without it, the first one.
- `/numbers`: `today`, `week` and `lastWeek` are `{ calls, answered, interested }`. `early: true` when there are fewer than 50 calls in all: say "Too early to judge". `lately`: the last 20 as `{ id, at, result, name, customerId, note }`.
- `rules.mjs` exports `RESULTS: [{ id, name, key }]` in the order of the buttons (key 1 to 7, none for `never`) and `fillIn(text, { name, brand })`.

`screen.mjs`:

```js
export default {
  start: { name: 'Call', choose: 'customer', step: 'call' },            // the frame opens the base's own dialog for that step
  views: [{ id: 'done', name: 'Done lately', line: 'Your last calls, and how many', show(el, ctx) {} }],
  work(el, job, ctx) {},
  settings: { line: 'Target, calling hours, what to say', show(el, ctx) {} },
};
```

Added to the frame: `start.step`, and one line at the top of a tool's list from its `note(user)`: GET `/api/base/today` also answers `notes: { caller: '12 of 30 calls today' }`.

## Tasks

- [x] 1. Base: `refuseBlocked`, Lost closes calls, what a talk is, `notes`, `start.step`
- [x] 2. `rules.mjs`, `db.mjs`, `tool.mjs`, results, numbers, settings (Opus)
- [x] 3. `claude.mjs` and the checks for made-up and pushy words in three languages (Opus)
- [x] 4. `screen.mjs` and the two frame changes (Sonnet)
- [x] 5. Practice data, all tests, then by mouse, keyboard and phone size
- [x] 6. A separate review, fixes, documents, pull request

## Watch for

- Two people save a result for the same call: one is saved, the other is told what was saved.
- Undo after "Interested" when the next tool already has the job open.
- A step saved for a tool that isn't built yet: it must show in Today at once.
- Midnight, Sundays and 7 pm, in India time whatever the PC says.
- Words in Devanagari where one word hides in another: "आठवडा" is a week, not eight.
