# Step 6: Poster into the new frame

**Goal:** Poster becomes a tool in `tools/poster/`, with its screens in the new frame. Its rules stay as they are.
**Design:** [The four older tools move](../specs/2026-12-29-old-tools-design.md), "The same for all four" and "Poster".
**How:** the server side (sending, sign-in with X, access, database) and the screens are built at the same time, from the contract below.

## Rules for every task

- Move and redraw. No rule about what may be posted, by whom or when changes, and every line of the "Keeps" list is in the new screen.
- The old screen at `/old` keeps working, with the same addresses `/api/poster/...` and the same answers. New fields may be added.
- Invented posts only in tests. No internet. Text from outside is escaped.
- `tools/poster/screen.mjs` imports nothing but `./rules.mjs`. Everything it draws with comes from `ctx.parts`.

## Decisions

| | Decision |
|---|---|
| Outside things | `makeTools({ outside })` gives a tool `base.outside`: the keys in `.env`, the way back from X, and stand-ins for tests. Poster makes one X sender and hands its "finish the sign-in" to `server.mjs`, which keeps `/x-callback` |
| Brand | Base change 3 writes Meeticulous' facts, rules, accounts, search questions and addresses into the brand, from the saved settings or else the code. Times, posts a day and dates stay in Poster's own setting. Poster posts for one brand today |
| Claude's words | A test compares the full rules Claude gets, and its 5 actions, with those before the move |
| History | Poster change 2 adds `history_id` and `approved_at`. Posts that were out before the move are marked, so the history starts the day it moves |
| Undo | Every change to a post or an idea can be undone for 10 seconds. An approved post waits those 10 seconds before a sender may take it |
| Ideas from Listener | Open `idea` steps are copied into the idea box as `next-<id>`. When a post uses one, or a person removes it, the step closes |
| Today (my call) | The same two gathered jobs, owner only: posts to read, and posts that didn't go out |
| Write post (my call) | The owner only. It saves a draft that waits for the owner, never for the community or hands-off mode |

## Contract between the server and the screens

Every address starts with `/api/poster`. A refusal is `{ error }`. Each change to a post or an idea also answers `{ undo, said }`, which `ctx.act` shows.

| Who | Address | Body | Answer |
|---|---|---|---|
| team | GET `/calendar?from=&days=` | | today, from, days, accounts, limits, free, posts, attention, unplaced, auto, notes, notesThisWeek, last, community, x, money |
| team | GET `/posted` | | posts, summary, money, costs |
| team | POST `/ideas` | text | id |
| team | POST `/ideas/:id/remove` | | |
| team | POST `/posts/:id/save` | text, firstReply, seen | warnings |
| team | POST `/posts/:id/posted` | url | warning (sometimes) |
| team | POST `/posts/:id/results` | views, likes, replies, saves | |
| owner | POST `/posts` | voice, kind, text, firstReply | id, warnings |
| owner | POST `/posts/:id/approve` | confirmed: [index], seen | |
| owner | POST `/posts/:id/skip` | reason | |
| owner | POST `/posts/:id/back` | | |
| owner | POST `/posts/:id/hold` | on | |
| owner | POST `/posts/:id/time` | at | |
| owner | POST `/approve-many` | posts: [{ id, seen }] | approved, left |
| owner | POST `/extra` | kind: round or week | |
| owner | GET and POST `/settings` | accounts, times, limits, searches (21), brandRules, facts, dates | settings, community, x, auto, money |
| owner | POST `/community`, `/x` | on | |
| owner | POST `/auto` | on, budget, until, rate | |
| owner | POST `/x/connect`, `/x/disconnect` | voice | url (connect) |

A note in `notes` is `{ id, text, canRemove, from, link }`. `from` is `'Listener'` or null.

`screen.mjs` has one default export:

```js
export default {
  start: { name: 'Write post', owner: true, run(ctx) {} },   // the button at the top right. owner: only the owner sees it
  views: [{ id: 'calendar', name: 'Calendar', line: '...', show(el, ctx) {} },
          { id: 'results', name: 'Results', line: '...', show(el, ctx) {} },
          { id: 'write', name: 'Write post', hidden: true, owner: true, show(el, ctx) {} }], // hidden: not a row in the list
  work(el, job, ctx) {},                                     // jobs `poster-posts` and `poster-problems` from Today
  settings: { line: '...', show(el, ctx) {} },               // a part of Settings, owner only
};
```

The frame does the rest: a view is a row in the tool's list and opens in the work side at `#poster/<view id>`. The first view is shown when nothing else is chosen on a wide window, and when no job waits. `#settings/poster` opens the settings part. `/old` addresses: `poster-week` becomes `#poster/calendar`, `poster-posted` becomes `#poster/results`, `poster-settings` becomes `#settings/poster`.

## Tasks

- [x] 1. Files move to `tools/poster/`, shared text, website and sending rules move to the base
- [x] 2. Server: `outside`, brand change 3, `tool.mjs`, routes, clocks, history, ideas, undo, Write post, `restored`. The old wiring goes (Opus)
- [x] 3. Frame: `views`, a tool's own settings, the old addresses (Sonnet)
- [x] 4. `tools/poster/screen.mjs`: calendar, Results, Write post, jobs, settings (Sonnet)
- [x] 5. All tests, then by mouse and keyboard on the practice app with a pretend X
- [x] 6. A separate review, fixes, documents, pull request

## Watch for

- An approved post undone in the same second the sender takes it: it goes out once or not at all.
- A post edited by someone else while it is open: the typed words stay.
- Poster switched off while a sign-in with X is open: the way back says so and nothing breaks.
- A backup put back: no post goes out, and posting, hands-off mode and the community are off.
- A database whose saved Poster settings differ from the code: the saved words win.
