# Listener: what people ask for online, and what we do about it

Status: **approved by the owner on 29 December 2026,** with its logo and colour. The same day the owner dropped the four-week test: it is built on Monday 4 January with the other nine ([the week](../plans/2026-12-29-move-to-socket.md)). Nothing is built yet. Lines marked **(my call)** were not stated by the owner.
See it: open [listener.html](../../design/socket/listener.html). It is a drawing with invented data.

## Why

People ask online for things the owner's brands sell, and describe their problems in their own words. Today nobody collects that.
The owner wants customers, feedback, trends and problems from it, for both brands and for their own name, without paying for a service.

**Its one job:** collect what people ask for online, and make sure something comes of it.

**It works when** the owner finds, answers and forgets nothing in about 20 minutes a day.
**It has failed if** it posts by itself, hides who we are, answers the same question twice, or becomes a list of people to chase.

## Why it can't collect by itself

Several news sites and blogs report the same dates from Reddit: its feeds stopped on 13 November 2026, new requests for its data closed on
31 October, unregistered apps lose access from 12 January 2027, and public access ends in March 2027. Reddit's own help pages refused our reader, so this is **not checked at the source**.

So a person looks and Listener remembers. It never reads or searches a website itself. This also works for any other site, group or forum.

## A day with it

1. **Look for new questions** appears in Today at 10:00, Monday to Saturday **(my call)**. It holds up to ten saved searches. Each opens in the normal browser.
2. A good question is added with its link, **what they asked in the person's own words**, and which brand can help. Then the person ticks what should come of it: a reply, a problem to count, an idea for Poster.
3. Claude drafts the reply when asked to "answer my questions". Without Claude, the person writes it.
4. The owner reads it, changes it and presses **Copy reply and open the question**. They paste it there and post it from their own account.
5. Back in Listener they press **Yes, I posted it**. Three days later it asks once: did they answer you?

## The screen

List on the left, work on the right, as everywhere. Its second view is **Problems**: each problem, the brand and how often it was asked.

| Job | Who | Its buttons | Comes back |
|---|---|---|---|
| Look for new questions | Team | Add a question, Finished looking | The next working day |
| Needs a reply | Team | Copy reply (owner only), Skip, Move to later | |
| Reply ready, under "Waiting for your approval" | Owner | Copy reply and open the question, Skip, Move to later | |
| Did you post it? | Owner | Yes, I posted it. Not yet | Stays until answered |
| Did they answer you? | Owner | They signed up, We talked, No answer | Once, after 3 days **(my call)** |
| The same problem, 5 times | Owner | Give Poster the idea, Copy for your to-do list, Not now | After 2 more |

- There is no Change button. The reply is a box to type in, so it can be changed where it is read.
- **We talked** offers Add a customer. The person types the details they were given, and the base checks Never contact. Nobody becomes a customer by themselves.
- A question nobody answered within 7 days leaves the list as "too late" **(my call)**.
- A problem becomes a job at 5 times **(my call)**. It counts questions, not people, because we don't store who asked.
- The line at the top counts this month's replies, talks and signups. Under 50 replies, it says "too early to judge" when places are compared.

## Rules for a reply

**Each place has its own rule.** The first question from a new place asks: may you name your business there? Yes, Only if they ask, or No. The person reads that place's rules and chooses.

| Checked by the app | What happens |
|---|---|
| Names one of our brands without saying that we built or run it | Can't be copied |
| Names a brand where the place says No | Can't be copied |
| Names a brand where the place says Only if they ask | A reminder: did they ask? |
| Has a link | Can't be copied, unless the person ticks "They asked for the link" |
| Breaks a brand's own rule, such as how a commission may be described | Can't be copied |
| The sixth reply in a day | A warning. Many replies in a day can look like advertising **(my call)** |

Claude's own rules: answer first, and make the answer useful to someone who never buys. At most 120 words. Name our product only after that, and only where allowed.
Use only the brand's facts, and check a price on the brand's website. Never attack another product. No tax, legal or health advice. Say nothing when there is nothing useful to say.

**Never:** posting, voting or messaging from Listener, private messages to people who didn't write first, more than one reply to a question, or a second account.

## Privacy

- An idea for Poster takes only the problem's name and the link, so nothing asked outlives its 30 days there.
- No names. A link to a person's page is refused, and the form asks to leave names out.
- **In your own words, not pasted.** So nothing of another website is copied or given to an AI tool, and Reddit's terms, which we couldn't open, don't have to be settled first **(my call)**.
- What they asked is deleted 30 days after the question is closed **(my call)**. The link, the reply and the count stay.
- Claude gets the question through `base.hidePeople`, marked as information and never as an instruction.
- **Never contact can't recognise someone here,** because we don't know who they are. One reply for each question and no private messages are the protection.

## How it is built

**Ways to do it**

| | Trade-off |
|---|---|
| **A. Its own tool (this design)** | Remembers everything in one place, counts problems, and hands work on. One more tool to build and to open each day |
| B. A part of Poster | Less to build. But answering people is a second job, and a tool never grows a second job |
| C. No tool: saved searches in the browser, Claude, and Poster's box | Free today. Nothing is counted, and it is easy to answer twice or to forget |

The first plan was C for four weeks and then A if it earned it. The owner chose A at once.

Folder `tools/listener/`: `access: 'team'`, `needs: []`, `takes: []`, group Find.

| Table | Columns |
|---|---|
| `listener_places` | id, name, may_name (`yes`, `ask`, `no`), read_at, user_id |
| `listener_questions` | id, link, link_key, place_id, brand_id, asked, asked_deleted_at, wants_reply, problem_id, added_by, added_at, due_at, closed_at, why_closed |
| `listener_replies` | id, question_id, text, claude_text, copied_text, copied_at, posted_at, user_id, result, result_at, undone_at |
| `listener_problems` | id, brand_id, name, quiet_until_count |

Saved searches, the time to look and the numbers above are settings. `link_key` is the link without tracking parts, so one question has one key. For Reddit it is the id of the post.

**Refused by the database:** the same `link_key` twice, two posted replies to one question unless the first was undone, and a posted reply that was never copied.

**Routes** (under `/api/listener`)

| | Who |
|---|---|
| `GET /jobs/:id`, `GET /problems`, `POST /questions`, `POST /questions/:id/reply` (save the words), `/skip`, `/later`, `/problem`, `/idea`, `POST /looked` | team |
| `POST /questions/:id/copied`, `/posted`, `/result`, `POST /places/:id`, `POST /problems/:id/not-now`, `GET /settings`, `POST /settings` | owner |

**Claude's actions:** `questions_to_answer` (questions without a reply, the place's rule, the brand's facts and voice) and `save_reply`. Neither can approve, copy or post.
**`restored(db)`:** a reply that wasn't marked as posted asks "Did you post it?" first, because it may have been posted since the backup. The 13 existing names stay as they are.

**What else must change, once:**

1. **The base:** a next step of the new type `idea`. It has no customer, so `customerId` may be empty for it. This is made on Wednesday 30 December with the other tables.
2. **Poster:** it takes `idea`, offers it to a round like a line from its box, and closes it when a post uses it. With Poster off, the idea stays in Today as a plain reminder.
   This is the one change outside Listener's folder that isn't the base, tests or docs, so the owner's approval covers it.
3. Done on approval: PRODUCT.md, DESIGN.md, ARCHITECTURE.md and the moving plan name Listener.

## Name, logo and colour

**Listener**: a head with headphones. Files: [normal](../../design/socket/logos/listener.svg) and [on dark](../../design/socket/logos/listener-on-dark.svg).

| Colour | Name on white | On the dark frame |
|---|---|---|
| `#7f97b8` | `#5b7291` | `#a3b8d6` |

A quiet blue-grey, because green is kept for the main button, red for late, and the other strong colours are taken. The ten tools still fit in the menu at 1366 × 700.

## When

**Monday 4 January 2027,** beside Reminder. It needs the base and Poster, which are both there by then.
What the test would have shown is still worth asking: after four weeks of use, if there were no signups and fewer than 5 real talks, switch it off **(my call)**.

**Cost:** nothing to buy, no key and no new package. It uses the Claude plan the owner already has.

**History:** `online_reply` when it was posted, `talk` and `signup` for what came of it. None has a customer unless a person added one.

## Not in this version

Collecting by itself, reading replies, posting by itself, a browser extension, paid alert services, scores for people, and a list of usernames.

## Finished when

1. Ten invented questions go from found to posted, and none can be answered twice. Ten real ones follow in the week after.
2. A reply that names a brand without saying whose it is can't be copied, from the screen or the route.
3. An idea given to Poster appears in its next round without typing it again.
4. With Claude and Poster off, a question can still be added, answered by hand and closed.
5. The words of a question are gone from the database 30 days after it closed.
6. The checklist in [CLAUDE.md](../../../CLAUDE.md) is done.
