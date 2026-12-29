# Poster: a calendar, and posts that go out by themselves

Approved by Shubham on 29 December 2026: "I approve the sensitive ones." So most posts go out with nobody reading them first, and the sensitive ones wait for him.

## Why

- He can't see, by date and time and for each account, what is posted, what is coming and what is stuck.
- He never wants to post on X by hand again. Sending already works. What holds it up is approving: 18 of the last 23 drafts had a fact to tick.
- $22 of X credit must last until 31 March 2027.

Not included: pictures, replies, reposts, LinkedIn, and buying credit.

## Approaches

1. **Leader-One gives every post a fixed time, and a second Claude session proves its facts (chosen).** No new service, no API key, and it runs on the Claude plan he already has. The Claude app must be open for part of the day.
2. **Call the Claude API from Leader-One.** Works with the Claude app closed, but adds a second bill and a key.
3. **Skip the check and post every draft.** Least work, but wrong facts would go out under his name.

## A fixed time for each post

- A new column `at` holds when a post is meant to go out. Every post that can go out gets the first free time that suits it: the day Claude asked for, else the earliest day with room; in that day a time meant for its kind, then an "any" time, then any other.
- A day takes at most the daily limit for each account. The limit starts at 3 each, 6 a day together. Founder and brand never share a subject on one day.
- A draft needs two hours before its time, so there is time to check it. A draft whose time passes moves to the next free time. An approved post that missed its time, because the PC was off, goes out later that day. After midnight it moves to the next free time.
- News must go out before it expires.
- A person can move any post to any time at least 30 minutes away from another post of that account.
- A post scheduled on X by hand keeps the time a person enters. It counts towards that day's limit and never expires here.

## Hands-off mode

Off by default. Only the owner can switch it on.

1. Claude drafts, as today. Every outside fact gets a line to check.
2. In a **separate session**, Claude calls `posts_to_check`. For each post it tries to prove every fact wrong, then calls `save_check` with the answer and a link for each fact. It can't check a post from a round that is still open.
3. Leader-One then decides:
   - **Sensitive:** waits for the owner, whatever the check found. Facts that were proven are ticked for him.
   - **A fact failed, or something else is wrong:** dropped, with the reason. Claude sees the reason in later rounds.
   - **Everything holds:** approved, and it goes out at its time.
4. Editing a post cancels its check.

With hands-off mode off, the check only shows its findings and a person approves every post, as today.

### What counts as sensitive

Leader-One decides this itself from the words. Claude can add to it but can't take a post off the list.

- Meeticulous together with money: prices, fees, refunds, payouts or anything free.
- Privacy or personal data at Meeticulous.
- Our own mistakes, faults and outages.
- Our own business numbers.
- A post a person edited, because a GTM Engineer may edit but only the owner approves, or one moved back to draft, which may already be on X.
- News or research with no fact to check.
- Any change whose release note is about one of these.
- Added by Claude: a named person or company shown in a bad light, tax, legal or health advice, a client who could be recognised, or a joke that could hurt someone.

Sensitive posts hold no time until he approves them, so ignoring them never leaves the calendar empty.

## Money

- Leader-One adds up what it spends: $0.015 for each post and $0.005 for each post it reads back. X's own console has the real balance.
- The owner sets a budget and an end date. They start at $22 and 31 March 2027.
- What is left is spread over the days left, at $0.02 a post. When that allows fewer posts than the daily limit, the lower number wins. At zero, posting stops and says so.
- A post with a link costs $0.20, so Claude can't save one.

## Finding posts that were scheduled on X by hand

Ten minutes after such a post's time, Leader-One reads the account's latest posts, matches the words and marks it as posted with its link. It looks again every three hours for a day. If it still isn't there, the calendar says so.

## Screens

Poster has three screens: **Calendar**, **Results** (today's Posted screen) and **Settings**. Today and Week go away.

Calendar, from top to bottom:

1. One line: how many posts are out this week, how many are coming, how many need him, and `$1.20 of $22 used`.
2. **Needs you**: the cards that wait for him. Hidden when there are none.
3. Filters Both, Founder and Brand; Week or List; back, This week, forward.
4. **Week**: seven columns, one for each day, with posts in order of time. **List**: the same week as rows, with a filter for the state.
5. Posts with no time yet, then "What happened today?" and the last round.

Clicking a post opens its card, with every action it has today, plus Change time.

### States

| State | Shown as | Meaning |
|---|---|---|
| `posted` | Posted | Out, with its link and results |
| `going` | Going out | Approved, goes out at its time |
| `checking` | Being checked | Waiting for Claude's second check |
| `needs` | Needs you | Waiting for a person to approve |
| `onx` | Scheduled on X | Scheduled there by hand |
| `missing` | Not found on X | Scheduled by hand, but not on the profile a day later |
| `sent` | Look on X | Sent, but X never answered |
| `problem` | Not posted | X or a rule of ours refused it |
| `dropped` | Dropped | Skipped, expired or failed the check |

## The API the page uses

`GET /api/poster/calendar?from=2026-12-28&days=7`. Without `from` it starts on this week's Monday. `days` is 1 to 42.

```
{ today: '2026-12-29', from: '2026-12-28', days: 7,
  accounts: { founder: '@…', brand: '@…' }, limits: { founder: 3, brand: 3 },
  free: { '2026-12-30': { founder: 1, brand: 0 } },   // today and later only
  posts: [Post],       // in these days, in order of time. Dropped ones too
  attention: [Post],   // state needs, problem, sent or missing, from any date, soonest first
  unplaced: [Post],    // still alive, no time, and not in attention
  auto: { on, late },  // late: posts have waited over six hours for the check
  money: { budget: 22, used: 1.2, until: '2027-03-31' },
  x, community, notes, notesThisWeek, last }          // as in the old /today
```

A Post is what it was, plus:

```
at:    ms or null     // when it is meant to go out
when:  ms or null     // posted ? postedAt : at. Where it sits in the calendar
state: one of the states above
dropped: 'too late'   // why, when state is dropped
check: null | { at, facts: [{ holds, proof, note }], sensitive: 'why' | null, wrong: 'what' | null }  // facts are in the order of confirm
```

Approving needs a tick only for facts where `check.facts[i].holds` isn't true.

- `POST /posts/:id/time { at }` replaces `/posts/:id/day`. For a post scheduled on X by hand it is the time on X.
- `POST /posts/:id/skip { reason }` now also works on an approved post.
- `POST /auto { on, budget, until }`, owner only, each part optional. `GET /settings` returns `auto: { on }` and `money`.
- `/today`, `/week` and `/posts/:id/day` are removed.
- When a post is scheduled on X by hand and has no `at`, the page asks for its time.

## Plan

1. `poster/budget.mjs`: what is spent, and how many posts a day that leaves.
2. `poster/posts.mjs`: times, states, calendar, sensitive, check. `today()` and `week()` go.
3. `poster/claude.mjs`: the two new tools, new rules, open times for three days.
4. `poster/x.mjs`: due times, spending, finding posts scheduled by hand.
5. `poster/routes.mjs`: the API above.
6. `public/index.html`: Calendar and Settings.
7. README, all tests, a try in the browser, a review, a pull request.

Each step starts with a failing test. Nothing changes in the live app until the owner says so.
