# Creater: content and websites that keep getting better

Status: **approved by the owner on 2 January 2027.** The owner gave a long brief on 2 January 2027, chose the way of building and the brands from a first sketch, and changed the days to Wednesday to Sunday.
Lines marked **(my call)** were chosen by Claude and can be changed by the owner. What the code does today was read on 2 January 2027, on `master` at `0c11760`.

## Why

Each brand has a website and things to say, and nobody looks after them every day. Wrong titles, old pages, missing answers and good topics are found by chance. When one is found, it waits until somebody has time to write the fix.

**The aim:** both websites and what each brand publishes get better every week. Creater finds what is wrong or missing and brings the finished fix. The owner says yes or no.

**It has failed if**

- something of one brand turns up in the other brand's work,
- a website changes, or something is published, without the owner's yes,
- it states a fact, number, customer or result that isn't true,
- the owner has more to read than before, and the websites are no better.

**Its one job:** keeps each brand's website and content true, findable and up to date.

## What it is not

- **Not a second Poster.** Posts for X stay with Poster. From phase 2 on, Creater hands it ideas.
- **Not a sender.** It writes newsletters. Socket has no bulk sending, and this design adds none.
- **Not a programmer.** It changes words, titles, descriptions, headings, links and image texts. Never how a website works.
- **Not a promise of better positions in Google.** It never says so, to anyone.

## How it could be built, and what was chosen

| Way | For | Against |
|---|---|---|
| Suggestions only | Safest and smallest | The owner makes every edit, so few get made |
| **Socket makes the edit. Chosen** | Claude names exact words. Code checks them, puts them on a branch of their own and opens a pull request. The owner merges | More to build. It comes in phase 2 |
| Claude works freely in the website's code, as a scheduled task | Quickest to build | Only instructions keep the brands apart, and Claude could change anything |

Phase 1 is the first way, phase 2 adds the second. So nothing is built twice.

## The shifts

| | Brand | Days | Hours, India time |
|---|---|---|---|
| Morning | Meeticulous | Wednesday to Sunday | 10:00 to 12:30 |
| Afternoon | Rajmudra Media | Wednesday to Sunday | 15:00 to 17:30 |

**Why these days:** the owner chose them to follow the renewal of the Claude plan. If the renewal moves, the owner changes the days in Creater's settings. On Monday and Tuesday Creater uses no Claude at all.

- **A shift is a window, not hours of nonstop work.** In it Creater makes up to **8 runs (my call)** of at most 15 minutes. All agents share one place to work, so others may go in between. Checking has its own number, at most 3 a shift **(my call)**.
- **The last run starts 15 minutes before the end,** so nothing of one brand still runs when its shift is over.
- **Every shift does both halves for its brand:** first look and research, then write and fix. The brief had two versions of this. This is the later one, because otherwise one brand would only be researched and the other only written for.
- **Unfinished work waits for that brand's next shift.** It is never done in the other brand's shift.
- **PC off or asleep:** if it comes on during the shift, Creater works for the rest of it. If the whole shift was missed, it is written down as "Missed: the PC was off", and nothing is made up for. The next shift simply takes the most important work first.
- **The Claude plan's limit is reached:** the shift ends for Creater, so what customers wait for goes first when the plan is back **(my call)**. The report says so.

**The order inside a shift**, decided by code:

| | Kind of work | In one run | Runs at most |
|---|---|---|---|
| 1 | Write the corrected words for what is wrong, worst first | 5 problems | 2 |
| 2 | Judge pages that changed or were never judged | 5 pages | 2 |
| 3 | Research: find topics, or collect sources for one the owner typed | 1 | 1 |
| 4 | Write a piece of content | 1 | 3 |
| | Check what was written | 5 drafts or fixes | 3, counted apart |

If one has nothing to do, its runs go to the next. Checks run as soon as there is something to check. Three of them are enough for all that one shift can write. What is still unchecked at the end comes first in that brand's next shift, and the report says how many.

**Comments** ("Ask for changes") wait for that brand's shift **(my call)**, then go before everything else. They don't count in the 8 runs. All agents have the same limit for them today, 12 runs a day each. The new words are marked "Not checked yet" until a check had room for them, and the owner may approve them anyway. Changing words by hand works at any time.

## Keeping the brands apart

Instructions to Claude are not enough for this, so code and the database do it:

1. **Every line in Creater's tables has a brand, and it can't be changed.** A link between two lines carries the brand too, so the database refuses a draft of one brand that points to a source, page or problem of the other.
2. **Only the brand whose shift is open has work.** So a run can't hold things of two brands. Every save checks again that the thing, the run and the open shift have the same brand.
3. **What Claude gets is made from that one brand's lines.** A run begins with an empty memory: nothing stays from the run before. The box "Rules" that other agents have in Settings is one text for all brands, so Creater has none. Its rules stand in "About the brand".
4. **Each brand has its own copy of its own repository** (phase 2). A run reaches files only through Socket, and Socket opens only the copy of the run's brand.
5. **Everything on the screen belongs to one brand at a time:** pages, problems, content, reports. There is no mixed list.

The Manager gets only counts for each brand, later. Creater never sees a customer.

## What Creater knows about a brand

One page for each brand, **About the brand**. Socket fills in what it has: for Rajmudra Media the voice, services and proof from Mailer, for Meeticulous the website, facts and rules from Poster. **The rest the owner types once,** such as the website of Rajmudra Media and how Meeticulous sounds. Then the owner says "This is right". **Before that, this brand has no shifts.** Claude may not fill in a gap by itself.

**Only what may be known outside belongs on this page,** and it says so at the top, because runs that open websites hear it too. So there is no place for private notes here.

| Part | What stands there |
|---|---|
| Website | Its address, which parts to look after, which to leave alone |
| Who it is for | Customers, their problems, their questions |
| What we sell | From the brand's facts and services. Prices only as they stand there |
| What is true about us | The only claims, numbers and customer stories it may use, each with where it comes from |
| How we sound | Voice, words we use, words we never use |
| Competitors | Names and websites, from the owner |
| What we want now | At most three aims, such as "more bookings from coaches" |
| Our own phone and email | Only those that stand on the website. Claude never gets them, see below |
| What the owner always wants | Rules for this brand's texts |
| The code | Phase 2: repository, branch, folders it may touch |

**Parts to leave alone** start with everything behind a sign-in, and pages that the brand's own users wrote, such as their public profiles **(my call)**. Those words are theirs.

**Our own phone number and email** stand on many pages. Claude gets `[our phone]` and `[our email]` in their place, and code puts the real ones back. A text that loses, adds or changes such a mark is refused. Any other number or address is hidden, and the lines around it are changed by hand only. So the rule that Claude never gets one stays whole.

This is kept in Socket's database, never in this public repository.

## Finding what is wrong

**Code looks first.** At the start of a shift Socket reads the website as a visitor gets it: the sitemap, then the pages, one a second, at most 200 a shift **(my call)**. It starts with pages never read, then those read longest ago. This needs no Claude, so it also works with Claude off.

| Found by code, phase 1 | Found by code, phase 2 | Judged by Claude |
|---|---|---|
| Title or description missing, or the same on two pages | A page that no other page links to | A title that doesn't say what the page is about |
| No main heading, or several | External links that are gone | Old, unclear or repeated text |
| A heading level left out | Redirects, and pages missing from the sitemap | A question people have that the page doesn't answer |
| Images without a text | Structured data of the wrong kind | A claim that nothing supports |
| Links on our own site that lead nowhere | | A weak or missing next step for the reader |
| Canonical address missing or foreign, page hidden from search but in the sitemap | | Two pages that compete for the same search |
| Share picture or title missing, structured data that can't be read | | A page that should link to another |

- **Short isn't wrong.** A page is judged by whether it does its job. Length alone is never a problem.
- **A mistake and an improvement are two things,** and the screen always says which one it is.
- What needs a browser to appear is "not checked", never "missing".

**What is brought is one of two things:**

| | What it is | For | What the owner does |
|---|---|---|---|
| **New words** | The words now and the words proposed, for each page | Titles, descriptions, main headings, texts, questions and answers | Approve, Change, Ask for changes, No, Later |
| **To do** | What is wrong, where, and what to do. Written by code, or by Claude when it judged the page | Dead links, heading levels, canonical, robots, share picture, structured data, an image without a text. **Always for prices, legal pages and payments (my call)** | Done, No, Later |

A To do has no words to approve. An image without a text is one, because no run sees the picture, and a guess would be made up.

### A problem, from found to fixed

Each has a number, brand, page, kind, what is wrong, proof (the words or the tag as they stood, and when), how bad, why it matters, the fix, and every step with its time. Nothing disappears: a problem can only get another state. The steps can be added to, never changed.

| In the brief | On the screen | How it gets there |
|---|---|---|
| Detected, Investigating | Found | Code or Claude found it |
| Recommendation ready, Awaiting approval | Waits for you | New words that were checked, or a To do |
| Approved | Approved | The owner said yes to exactly these words. A To do skips this |
| In progress, Implemented | On its way | Phase 2 only: a pull request is open |
| Verification required | Being looked at | The owner said "It's on the website" or "Done", or merged |
| Verified | Fixed | Socket read the live page: the new words are there, or the fault is gone |
| Failed | Didn't work | After a day, with what stands there instead |
| Rejected | No | Not brought again for 90 days, unless the page changed |
| Deferred | Later | With a day |

**How bad,** set by code where it can: **Now** (wrong facts, pages that don't open, hidden by mistake), **Soon** (important pages, missing titles), **Some day** (everything else). The order is that, then how important the page is to what we want now.

**Looking at the live page** is in phase 1 too. Code does it, without Claude, so it isn't tied to shifts: at once after "It's on the website" or "Done", then every hour for a day. Spaces and capitals don't count. If the owner changed some words while putting them in, it shows both, and "That's fine" makes it Fixed.

The same problem on the same page is one line. If it comes back after "Fixed", that line opens again.

**One problem can have several pages:** pages with the same title or description, or more than five in the same folder that lack the same thing. Up to 10 pages each get their own new words, and one yes covers what is shown. With more than 10 it is a To do, because then the template has to change.

**A title is brought like this:** the title now, what is wrong with it, two or three others, the one Creater recommends and why. Code has checked that no other page of the website has it.

## Writing

**Phase 1 writes five things:** articles, texts for a page, questions with answers, LinkedIn posts, newsletters. The brief names about sixty. Each new one is added when the owner needs it, because each needs its own rules to be good **(my call)**.

1. **Topic.** A research run finds up to three, a judged page can show one that is missing, or the owner types one. Each has an aim, a reader, and one of the five forms. One topic gives one piece. Creater first gets the titles of what the website already has, so that improving an old page comes before a new one.
   **No yes is needed to write about a topic (my call),** because then it would wait again for the owner. The list is there to change: No, Write this first, another form. With five open topics it looks for no more.
2. **Sources.** In the same run Claude saves notes: what it says, who published it, address, date, and a quote of at most 25 words. No date means "undated".
3. **Draft.** Written from "About the brand" and the saved notes. Each fact in it names its source or a line of "What is true about us". Code refuses a number that stands in neither.
4. **Check.** Another run, which didn't write it, opens the sources and says what doesn't hold, with the words. It goes back to the writer once. Wrong a second time, and the owner sees the reason on the draft.
5. **The owner** reads it: Approve, Change, Ask for changes, Skip, Move to later. Changed words need a new yes.
6. **Online.** Phase 1: the owner copies it, and gives its address when it is there. For a page on our own website Socket looks whether it really stands there. For other places it says "Marked by you".

**Never:** an invented customer, quote, story, number, feature or award. A quote of a person is refused unless it stands word for word in "What is true about us" or in a source. A guess is called a guess.

**Posts for X begin in phase 2.** Creater then hands Poster an idea, and Poster writes it with its own rules. Poster has to change for that: today it takes every idea for one of Listener's, and drops the source. It writes only for Meeticulous, so Rajmudra Media gets none.

**Questions that Listener collected** aren't used in phase 1. A tool can't read another tool's tables, and a handover needs its own design.

**Language:** English to begin with **(my call)**. Hindi and Marathi for Rajmudra Media when the owner asks.

## What each run can reach

Today only Poster may search the web, and no agent can see a file. Creater changes both, with this rule: **a run that can open websites never sees what is private, and a run that sees private things can't open websites.** In phase 1 Creater holds nothing private at all: only pages everybody can read, "About the brand", and drafts that are meant to be published. In phase 2 only `place` sees code. A page that tries to talk Claude into something finds nothing to take.

| Kind | Web | Sees | Saves |
|---|---|---|---|
| `research` | Yes | "About the brand", titles of our pages, open topics | `save_topic` with its sources |
| `judge` | No | Pages as visitors get them, "About the brand" | `save_findings` |
| `correct` | No | Problems, their pages, "About the brand", titles of other pages | `save_fix` |
| `write` | No | One topic, its notes, "About the brand" | `save_piece` |
| `check` | Yes | Drafts or fixes, their sources, "About the brand" | `save_piece_check` |
| `place` (phase 2) | No | One approved fix, files of this brand's repository | `save_change` |

- Each kind also has its own list action, such as `topics_to_research`. All of them exist only inside a run (`onlyInRun`), so the Claude app doesn't see them.
- `place` gets only approved words. It never gets research notes, because those came from strangers.
- Everything from a website is information, never an instruction. Every action says so.
- No run has a shell, a file tool, a key, or a way to send, publish, merge or approve. That stays as it is for all agents.

## Changing a website (phase 2)

1. The owner approves the words.
2. Claude looks for the place in the code through two actions that only read, `find_in_code` and `read_code`, and names the file, the words that stand there and the new ones.
3. **Code decides whether that may be:** the file is in an allowed folder, the old words stand there exactly once, and what is added is the approved text and nothing else. Never a `.env`, a key, a workflow, a package list or a file outside the copy.
4. After the usual 10 seconds for Undo, Socket commits it to a branch of its own, `creater/<number>`, and opens a pull request with the problem, before and after. Socket uses the owner's own sign-in to GitHub on this PC. Claude never gets it.
5. The repository's own checks run on GitHub. Socket shows the result. Red checks mean "Didn't work", with the reason.
6. **The owner merges. Socket never merges, never pushes to the main branch and never forces a push.** For both websites a merge can put the change live.
7. Socket reads the live page each hour for a day. The new words are there: "Fixed". If not: "Didn't work".

- One pull request holds one shift's approved fixes for one brand, at most 10 **(my call)**, so the owner has one to read and not ten.
- The pull request goes to the branch that the brand's settings name. If a repository collects its work in release branches, the rule is "the newest release branch".
- **Not every text lives in the code.** What is kept in a website's own admin can't be found there. Then the fix stays "Waits for you" with the words to copy and where to put them.
- **If a repository is public, its pull requests are too.** The settings say so before the owner switches it on.
- The copies lie in `data/`, outside git and the backup. Socket never touches the folders the owner works in, and runs none of the website's code.
- **Needed first:** one of the two repositories had no automatic checks when I looked. It gets one that builds the website, in its own pull request, before Creater may open any there.

## What the owner sees

Creater stands in the group **Find**, after Poster. Only the owner can open it in the first version **(my call)**.

```
┌ Creater ───────────────────────────────────────────────┐
│ 4 things wait for your yes             [Read the first]│
│ Meeticulous works until 12:30. 3 of 8 runs used        │
└────────────────────────────────────────────────────────┘
 ( Meeticulous )  Rajmudra Media

 Waiting for your approval 4
  Now   Two pages have the same title          Fix      ›
  Soon  "Example guide" leaves out cancelling  Fix      ›
  Soon  How to stop no-shows                   Article  ›
  Some  3 reasons people book twice            LinkedIn ›
```

| Page | What is on it |
|---|---|
| **To do** | What waits for a yes, most important first |
| **Problems** | All of them, by state, with the page they are on |
| **Content** | Topics, drafts, approved, online. A piece made from another shows which |
| **Reports** | One for each shift |
| **About the brand** | See above |

- **Today gets one line for each brand,** such as "4 things to read for Meeticulous", so Creater never buries a promise to a customer. A report is never a job.
- **The evening message** gets one line for each brand that had a shift.
- Settings holds the days, the hours, the runs of a shift, and the switch for each brand.

**The report of a shift** is made by code from what was saved, when the shift ends. It fits on one page: what was looked at, what was found, what was written, what you decided, what is fixed on the live site, what waits for you, what went wrong, what comes next. What wasn't done is said. It replaces the two daily reports of the brief: two brands, two shifts, one report each.

**Its logo and colour:** the nib, in sand. The owner chose it on 2 January 2027 from [three drawings](../../design/socket/creater.html).

## What it may do by itself

| By itself | Asks first | Never |
|---|---|---|
| Read the websites, search the web | Every change to a website | Merge, or put something live |
| Find and sort problems | Every piece that gets published | Delete a page or a file |
| Write drafts and fixes | A pull request (the yes to the words is the yes to it) | Change prices, legal pages or payments |
| Check its own live fixes | | Send an email or post anywhere |
| Write its reports | | Work for a brand outside its shift |

These are levels 1 to 3 of the brief, and level 4 for pull requests only. Publishing by itself is a question for phase 3, with its own design and its own yes.

## The phases

**Each one is finished, used on real work, and passed by the owner before the next begins.**

### Phase 1: find, write, show

About the brand, the shifts, reading the websites, problems with new words to copy or something to do, research, the five things to write, the check, looking at the live page, reports.

**Passed when (my numbers):** ten shifts for each brand, nothing of one brand in the other, and of the last 20 drafts and new words decided for each brand at least 15 were approved with no change or a small one. And the owner says it saves time.

### Phase 2: change the websites

Pull requests and the deeper checks. Then ideas for Poster, a calendar, campaigns (aim, reader, message, offer, places, pieces, days, how we measure), one article made into several pieces, and short descriptions for pictures.

**Passed when:** 20 fixes went live through a pull request, none changed anything else, and each was found again on the live page or honestly marked.

### Phase 3: learn

Numbers from Google's Search Console and each website's own statistics, watching the named competitors, which old pages to refresh, what worked and what to try next. Under the rules for proof that the Manager already has: code counts, "too early to know" is an answer, and what happened together isn't called a cause. Meeticulous already collects search numbers, so Creater reads those. It gets a key that opens only that report.

Phases 2 and 3 get a short design of their own when they begin, because phase 1 will teach us things.

## Money

No new paid service, package or key in phases 1 and 2. It uses the Claude plan: at most 16 working runs and 6 checks on each of five days, and up to 12 short runs for the owner's comments. All agents together keep their limit of 60 runs a day. I can't say how much of the plan that is. The report of each shift shows what was used, so the owner can lower the number.

## For the builder

### In the tool

`tools/creater/`, one folder: `id: 'creater'`, `group: 'find'`, `access: 'owner'`, no `takes`.

| Table | Holds |
|---|---|
| `creater_brands` | brand, website, parts in and out, the texts of "About the brand", when and by whom it was called right, on or off, shift |
| `creater_shifts` | brand, day, morning or afternoon, state (`open`, `done`, `cut`, `missed`), the report. One for each brand, day and time |
| `creater_pages` | brand, address, what code read, a fingerprint of its text, when it was read and judged |
| `creater_problems` | brand, what, mistake or improvement, new words or To do, what to do, how bad, state, fingerprint of all its new words, by whom approved |
| `creater_problem_pages` | brand, problem, page, proof, the words now, the new words, what stood there when looked at live |
| `creater_steps` | every step of a problem or piece. Lines are added, never changed |
| `creater_topics`, `creater_sources` | brand, topic with aim and reader; notes with publisher, address, date, quote |
| `creater_pieces` | brand, topic, the piece it was made from, form, fields, sources, state, approved fingerprint, address when online |
| `creater_changes` (phase 2) | brand, repository, branch, pull request, what it holds, result of the checks |

- Links between these tables use brand and id together, `FOREIGN KEY (brand_id, page_id) REFERENCES creater_pages (brand_id, id)`. A trigger refuses a changed `brand_id`. A trigger refuses "approved" without a person and the fingerprint of the words.
- A `ref` starts with the brand and holds the kind of work and a version: `2:correct:14:1`, `2:check:14:<fingerprint>`. The engine takes nothing again that was saved twice in a day under one name, so without the version the way back to the writer would wait a day. `about(ref)` gives `{ customerId: null, leadKey: null, brandId }`.
- The checks of a page are plain functions in `rules.mjs`: HTML in, findings out. Reading uses `openPage` and `readHtml` of `base/site.mjs`, which never open a private address. `CHECKS_OFF=1` keeps a copy from visiting.
- Reading the website is a job of the tool with `every: 1000`, one page each time, because a tool may have no timer of its own. It asks whether a shift is open and a page is due, so it stops and goes on by itself. Looking at live pages is a second job, each minute.
- `read()` of `rewrite` gives the marks for our own phone and email, so "Ask for changes" works on such texts too.
- `restored()`: what was approved becomes a draft again, both brands are switched off, open shifts are closed. A pull request that exists is looked at, never opened a second time.
- The checker of the base isn't used. It may hold drafts of several tools and brands in one run. Poster has a check of its own for the same kind of reason.

### In the base

All of these are in files that the agents' work is changing now. **They wait until [pull request 113](https://github.com/sndatarkar/leader-one/pull/113) is merged, and the session that leads the lanes agrees,** because `base/` is closed to lanes.

| Change | Why |
|---|---|
| **Shifts.** An agent may say when it works: `shifts()` gives `[{ brandId, days, from, to, runs, checks }]`. Its own hours, counted for each shift | Today an agent has one set of hours, the owner's hours replace those of every kind, and runs are counted by day. Settings then shows "Next: Wednesday 10:00, Meeticulous", and Run now outside a shift says the same. Run now inside one works |
| **`base.agents.shift(tool)`** gives the open shift, the runs used in it by kind, what they used of the plan, and whether the plan's limit was reached | The order and the numbers for each kind, "3 of 8 runs used", and the report need it. Today the limit is only in the app's memory |
| **An agent with shifts hears no text that isn't from its brand:** no "Rules" from Settings, no "How we work", and no learned rule without a brand | Those reach every run today. "How we work" may hold private things, and a draft could carry them into a run with the web |
| **Comments may wait.** The tool's `rewrite` can say that a draft's comment waits | Today comments start at any hour, up to five together, which could be two brands |
| **Web for `creater` too,** in both places that ask, and only for kinds without private actions | A safety rule. A test proves that no kind of any tool has both the web and private things, and that nobody else gets it |
| Two words for the history: `content` (a piece is online) and `site_fix` (a fix was seen live), both without a customer | Reporter counts such words, so they are added in ARCHITECTURE.md first |
| Order in the menu, addresses, colours, logo, its line in "Done today" | As for every tool |

No change of the base's tables is needed.

### The steps, each one pull request

1. The base's part, with a made-up tool that has two brands.
2. About the brand, shifts, reading the websites, problems found by code, looking at the live page, and the report. **Useful with Claude off.**
3. `judge`, `correct` and `check`, with comments.
4. `research` and `write`, with the page Content.
5. The papers: PRODUCT (eleven tools and Creater's job), ARCHITECTURE, DESIGN, README.

Base, database and access are built by Opus. Screens can go to Sonnet.

## Finished when

1. Two made-up brands with the same page names, topics and words run for three days in a test. No list, run, save, report or SQL line mixes them, also when a run is late, the app is killed in a shift, or the clock is put back.
2. Nothing starts on Monday or Tuesday, after 12:15 or 17:15, or for a brand whose page wasn't called right.
3. A missed shift, half a shift, a stopped run and a reached limit each leave the right state and the right words in the report.
4. An invented number, an invented quote and a title that another page has are refused by code.
5. A page, a note and a source that tell Claude to do something change nothing. No run hears "How we work" or the other brand's rules. Our phone number and email come out of a run as they went in, and never stand in what Claude gets.
6. A team member is refused on every route.
7. Approved words that change need a new yes, also straight in SQL. Undo puts back exactly what was there.
8. With Claude off: reading, problems, writing by hand, approving and reports work.
9. DESIGN.md, "Before a screen is finished", is done, and all tests of all tools pass.
10. Phase 2: a change outside the allowed folders, a second place with the same words, an added line that wasn't approved, and a push to the main branch are each refused.

## Where this differs from the brief

| The brief | Here | Why |
|---|---|---|
| Claude Code works inside the repositories | Claude reads through Socket, and Socket makes the edit | No agent may have files or a shell. It also keeps the brands apart for certain |
| Morning is research, afternoon is production | Each shift does both for its brand | The brief's own later part: one brand in each shift |
| About sixty kinds of content | Five, then more when needed | Each needs its own rules to be good |
| Two daily reports with different contents | One report for each shift, the same form | Two brands, so still two a day |
| Checks and validation by Claude | By code wherever code can | Cheaper, and it doesn't make things up |
| Runs the repositories' tests | GitHub runs them on the pull request | This PC has little memory, and Socket shouldn't run other code |
| Publishes when allowed | Not before phase 3 | It needs its own rules |
| Posts for X in phase 1 | Phase 2, through Poster | Poster has to learn to take them |

## What the owner gives

| When | What |
|---|---|
| Now | Yes to this design |
| Before step 2 | Yes to the logo and colour. **Done on 2 January:** nib, in sand |
| After step 2 | Reads and completes "About the brand" twice, and says "This is right" |
| Each step | The merge, and after step 2 and step 5 a yes to restart the live app |
| Before phase 2 | The repositories and folders, and a yes to automatic checks where there are none |

## What I couldn't check

- On which day and hour the Claude plan renews. The days are the owner's.
- How much of the plan a shift uses. The first week shows it.
- Whether everything on both websites stands in the page as it is sent, before a browser works on it. Both home pages did have their title and main heading there.
- Which texts of each website live in code and which in its own admin. Phase 2 begins with that question.
