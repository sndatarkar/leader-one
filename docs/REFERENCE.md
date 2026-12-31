# Technical reference

Details for developers. To install and use the app, start with the [full guide](GUIDE.md).

## Google Maps mode

### How the search matrix works

You give three things:

- **City** — e.g. `Nagpur`
- **Areas** — a list of neighbourhoods, e.g. `Dharampeth`, `Sadar`, `Civil Lines`…
- **Queries** — search terms for one category, e.g. `Dentist`, `Dental clinic`, `Orthodontist`…

The app builds one **cell** per `Area × Query` pair and runs each as a gosom search like `Dentist in Dharampeth, Nagpur`. So **40 areas × 12 queries = 480 cells**. Each cell returns up to **cap** businesses (default 60; 30 is a good lean setting).

Every cell's status (`pending` / `ok` / `error`) is stored, which is what makes a job **resumable** — restarting skips completed cells.

> The tool is **category-agnostic**. Nothing is hardcoded to any industry — you supply the queries.

### Running a job (API)

```bash
# Create a job -> returns { "job_id": N, "total_cells": M }
curl -s -X POST http://localhost:5178/api/gmaps/jobs \
  -H 'content-type: application/json' \
  -d '{
    "city": "Nagpur",
    "areas": ["Dharampeth","Sadar","Civil Lines"],
    "queries": ["Dentist","Dental clinic","Orthodontist"],
    "cap": 30
  }'

# Start it
curl -X POST http://localhost:5178/api/gmaps/jobs/1/start

# Poll status + coverage
curl -s http://localhost:5178/api/gmaps/jobs/1

# Export
curl -s "http://localhost:5178/api/gmaps/export.csv?job_id=1" -o leads.csv
curl -s "http://localhost:5178/api/gmaps/export.csv?job_id=1&raw=1" -o leads_raw.csv
```

### Output columns

The default **sales export** (`export.csv`):

`name, category, locality, address, phone, whatsapp, email, website, booking_link, rating, review_count, has_website, has_phone, has_email, has_social, has_booking, has_whatsapp, branch_count, score, score_reasons, maps_url, found_count`

Add **`&raw=1`** for the full record (adds `place_id, cid, lat, lng, hours_json, services_json, socials_json, areas_json, queries_json, job_id, enrich_status, status, first_seen, last_seen`).

Key columns:
- **found_count** — how many cells surfaced this business (popularity signal).
- **branch_count** — detected multi-location businesses.
- **has_\*** — `YES` / `NO` / `UNKNOWN`. `UNKNOWN` means no evidence either way (never a false `NO`).
- **score_reasons** — plain-text list of what earned the score.

### Deduplication

One business = one row. A new result is matched against existing leads in this order, first hit wins:

1. `place_id` → 2. `cid` → 3. Maps URL → 4. phone → 5. website host → 6. fuzzy `name + locality` (Levenshtein ratio ≥ 0.9).

On a match it **merges**: bumps `found_count`, records the extra area/query, and backfills any field that was empty. Discovery attribution is kept, so you still see everywhere the business showed up.

### Enrichment flags

After dedup, each lead's website (if any) is fetched once to derive:
- `has_website`, `has_phone`, `has_email`, `has_social`, `has_booking`, `has_whatsapp`.

Booking is detected from known booking hosts; WhatsApp from `wa.me` links. Enrichment is idempotent across cells and resumes.

### Scoring

`gmaps-scoring.json` holds the weights. Defaults:

| Signal | Weight |
|---|---|
| review volume (log-scaled) | 22 |
| has website | 15 |
| has booking | 12 |
| rating | 12 |
| has email | 10 |
| multi-branch | 10 |
| has WhatsApp | 8 |
| has social | 8 |
| has phone | 6 |

Edit the JSON and restart to retune. `UNKNOWN` flags earn nothing.

---

## Performance & load tuning

Each cell spins up a headless-Chromium gosom container. Two knobs live in [`gmaps/provider.mjs`](../gmaps/provider.mjs) (`dockerExec`):

- **`concurrency`** (gosom `-c`) — browser workers per container. Higher = faster per cell, more CPU/RAM.
- **`depth`** (gosom `-depth`) — how far it scrolls the results list. `2` comfortably fills a cap of 30.

Defaults are tuned for a laptop (`concurrency: 3`, `depth: 2`).

**What actually limits speed:**

| Limit | Reality |
|---|---|
| **RAM** | the real ceiling — each active container is ~1–2 GB. On 8 GB, keep to ~2 parallel jobs. Exceeding RAM is what crashes the app. |
| **Your IP** | Google rate-limits a single IP. Running 3+ parallel jobs mostly adds *errors*, not throughput. |
| CPU | rarely the bottleneck; it saturates gracefully. |

**Rules of thumb:**
- 8 GB RAM → **2 parallel jobs** max.
- Want more parallelism without throttling → you'd need rotating proxies (gosom supports `-proxies`; not wired into the UI here).
- Roughly **~4–5 cells/min** combined at 2 parallel on a home connection.

Run jobs **sequentially or 2-at-a-time**, not more.

---

## Backlink mode

Drop a Semrush **Backlink Audit** CSV export in the browser. The tool visits each referring domain and scrapes email / phone / socials / name / company, then shows a sortable best-first table with the same CSV/JSON export. No Docker needed for this mode — it's plain HTTP fetches. See the in-app UI; behaviour is unchanged from v1.

---

## Architecture

```
server.mjs            HTTP + SSE server (port 5178), routes, job control
base/ui/              the new page, at /: Today, Customers, Search, Settings, first-time setup
public/index.html     the older tools' page, at /old
gmaps-scoring.json    scoring weights (edit + restart to retune)

tools/leader/   finds businesses on Google Maps (design: docs/superpowers/specs/2026-12-29-old-tools-design.md)
  tool.mjs      its addresses, its two background jobs
  finds.mjs     the list with its filters, one find, Keep, Not a fit, status and note, contact details, scoring all
  searches.mjs  at most two at once, waiting for Docker, carrying on after a restart, repeats
  runner.mjs    runs one search step by step; resumable. dedup.mjs: six-stage dedup + merge
  backlinks.mjs the list of backlinks and who to contact there. lists.mjs: the saved lists
  scoring.mjs, grade.mjs, grade-timewheel.mjs, geo-deep.mjs, regrade.mjs   weighted scores + reasons
  export.mjs    CSV/JSON, sales vs raw columns
  db.mjs        prepared statements, and what is going on right now
  screen.mjs, rules.mjs   its page

base/           what Leader shares with other tools
  leader-tables.mjs       its tables (jobs / searches / gmaps_leads / schedules / sources)
  google.mjs    gosom-in-Docker: build query line, spawn container, map output
  contacts.mjs  website fetch -> contact details and YES/NO/UNKNOWN flags. fetch.mjs, audit.mjs: opening and judging a website
  look.mjs      one customer: Google's rating, or how their website does

gmaps/          the old places of these files, which only point to the new ones, and:
  routes.mjs    the addresses /old uses: /api/gmaps/*, backlinks, /admin/lists
  fixtures/     sample gosom output for tests

tools/prospector/  Calendly users in India, from Semrush exports (design: docs/superpowers/specs/2026-12-26-prospects-design.md)
  tool.mjs      its addresses, the job that reads websites. Only for people with a name in tool_access
  import.mjs    rows of an export -> one prospect per website, or the reason it was skipped
  findings.mjs  Calendly, rupee prices, India, payment, person or team, each with a quote
  check.mjs     the background job, up to 5 websites at once, results kept 30 days
  review.mjs    the list, one website, and a person's decision
  contacts.mjs  a published email, looked for and saved only after "Fits"
  emails.mjs    templates, draft -> approved -> copied or sent, limits and due dates
  send.mjs      its emails for the shared sender, test mode, pause, settle
  settings.mjs  who the emails come from. today.mjs: what waits for a person
  pitch.mjs     which pitch suits a person; the facts and prices Claude may use
  claude.mjs    tools for the Claude app: prospects_to_write, read_prospect, save_prospect_email
  db.mjs        a restored backup, and Undo for one person
  screen.mjs, rules.mjs   its page

base/           what Prospector shares with the others
  prospector-tables.mjs   its tables, and the triggers that refuse blocked websites and contact details before "Fits"
  prospector-starters.mjs the templates it comes with
  prospects.mjs "Do not contact", "Delete this person", the six-month deletion, a reply and a bounce
  website.mjs   which website an address belongs to; personal Calendly page or not
  reader.mjs    opens web pages: robots.txt, one request per 5 s per website, no private addresses, stop signs
  details.mjs   takes phone numbers and email addresses out of a text. writing.mjs: words an email may not use

base/email/     one sender for every tool and two mailboxes
  boxes.mjs     the two mailboxes: Mailer's, and Prospector's for Meeticulous. Settings, pause, limits and inbox of each
  email.mjs     what a tool may use: queue, take back, preview, check. out.mjs: the emails of tools without a table of their own
  sender.mjs    picks what leaves next from every list, last checks, never twice. limits.mjs: hours and numbers
  inbox.mjs     reads replies and gives each to the tool that wrote. prospects.mjs: replies, opt-outs, bounces of Prospector
  letter.mjs, meeticulous.mjs   the two designs of an email

prospects/routes.mjs   the addresses /old uses: /api/prospects/*

poster/         X posts for the founder and the brand (design: docs/superpowers/specs/2026-12-25-poster-design.md)
  sources.mjs   changelog, released PRs, RBI and business news -> ideas; the notes people type
  claude.mjs    tools for the Claude app: poster_round, save_post, finish_round; the drafting rules, when a round may start
  rules.mjs     length on X, sources, capitals, the brand's account name; starting settings and the 21 search questions
  posts.mjs     draft -> approved -> posted -> results, or skipped or expired; today's places, the week, what was learned
  x.mjs         X's API: signing in to each account, sending approved posts, results (design: docs/superpowers/specs/2026-12-29-poster-x-api-design.md)
  community.mjs the founder's posts -> the Meeticulous community: which one is next, the signed webhook, retries, the switch
  db.mjs        poster_ideas, poster_posts, poster_rounds
  routes.mjs    /api/poster/*

claude-connector.mjs   started by the Claude app (MCP over stdin/stdout). Reads the code once, so restart the Claude app after a change

test/           node --test unit tests
```

- **Storage**: a single `leads.db` SQLite file (via `node:sqlite`).
- **Provider is swappable**: `runner` depends on an injected `runCell`, so tests never touch Docker.
- **Docker is spawned via Node `spawn`** (no shell) — avoids Git-Bash path mangling on Windows.

---

## The two pages

- `/` is the new page: Today, Customers, Search (`Ctrl` + `K`), and Settings with People, Never contact, Backup, Brands and Tools.
- `/old` holds the older tools. The menu no longer opens it. It goes away two weeks after the last tool moved.

## API reference

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/gmaps/jobs` | create job `{city, areas[], queries[], cap}` → `{job_id, total_cells}` |
| POST | `/api/gmaps/jobs/:id/start` | start / resume |
| POST | `/api/gmaps/jobs/:id/stop` | graceful stop (finishes current cell) |
| GET | `/api/gmaps/jobs` | list jobs |
| GET | `/api/gmaps/jobs/:id` | job status + coverage report |
| GET | `/api/gmaps/leads?job_id=N` | leads for a job |
| GET | `/api/gmaps/export.csv?job_id=N[&raw=1]` | CSV export |
| GET | `/api/gmaps/export.json?job_id=N[&raw=1]` | JSON export |
| GET | `/api/prospects?decision=&group=&city=&reviewer=&check=&q=&offset=` | 100 websites, filters and counts. Never contact details |
| GET | `/api/prospects/:id` | one website with proof, contact details and emails. Logged |
| POST | `/api/prospects/:id/{decide,recheck,find-email,email,details,draft,reply,delete}` | one step for one website |
| POST | `/api/prospects/emails/:id/{save,approve,back,copy,sent,preview}` | one step for one email |
| GET | `/api/prospects/{emails,settings,log}` | what is due, sender and templates, who did what |
| POST | `/api/prospects/emails/:id/send`, `/outbox/:id/{cancel,settle}`, `/replies/:id/{label,answer}` | send, take back, answer |
| GET, POST | `/api/prospects/mail`, `/mail/{check,pause,resume,go-live,go-live/check,test-mode}` | the mailbox and its switch |
| POST | `/api/prospects/{checks,settings,templates}` | pause checks, save the sender, add a template |
| POST | `/api/prospects/import/preview` | `{rows[]}` → counts and examples, saves nothing |
| POST | `/api/prospects/import` | `{rows[], file}` → `{rows, added, skipped}`, at most 100,000 rows |
| GET | `/api/poster/{today,week,posted,settings}` | drafts and today's places, the plan, results, settings |
| POST | `/api/poster/ideas`, `/ideas/:id/remove` | add or remove a note for Claude |
| POST | `/api/poster/posts/:id/{save,approve,skip,back,hold,day,posted,results}` | one step for one post |
| POST | `/api/poster/approve-many` | `{posts: [{id, seen}]}` → `{approved, left}` |
| POST | `/api/poster/x` | `{on}`: switch posting to X (owner) |
| POST | `/api/poster/x/{connect,disconnect}` | `{voice}`: connect gives X's sign-in address (owner) |
| GET | `/x-callback` | the way back from X. No login, only the one-time code from connect |
| POST | `/api/poster/community` | `{on}`: switch community posting (owner) |
| POST | `/api/poster/{extra,settings}` | allow one round or weekly plan now, save settings |

Progress streams over SSE (`gmaps_progress`, `gmaps_done`, `gmaps_error`).

---

## Data storage & resume

- Everything persists in **`leads.db`** (gitignored — it holds real people's contact data).
- Each cell's status is recorded, so a job is fully **resumable**: `POST /jobs/:id/start` again after any interruption and it skips finished cells.
- Ingest, enrich and score are **idempotent** — re-running a cell can't double-count a business.

---

## Troubleshooting

**Stuck / leaked containers.** gosom occasionally keeps a container alive after finishing. The provider auto-kills it (stable-file-size poll + timeout), but if load spikes, list and clean up manually:

```bash
docker ps --filter name=gmaps- --format '{{.Names}} {{.CreatedAt}}'
# kill anything older than ~10 min:
docker ps -q --filter name=gmaps- | xargs -r docker kill
```

On Windows Git Bash, prefix docker commands that mount paths with `MSYS_NO_PATHCONV=1`.

**App crashes under heavy load** (`STATUS_STACK_BUFFER_OVERRUN` / `0xC0000409` on Windows). You exceeded RAM with too many parallel containers. `node:sqlite` is a single connection and doesn't like heavy concurrent load. Fix: run ≤ 2 parallel jobs, then restart the server and `POST /jobs/:id/start` to resume — no data is lost.

**"docker: command not found" / daemon not running.** Start Docker Desktop (or `sudo systemctl start docker`). Verify with `docker ps`.

**A job seems stalled.** Check `docker ps` — if a container has run for minutes, kill it; the runner will record the cell as an error and move on.

---

## Tests

```bash
npm test        # node --test (all gmaps modules) + signal tests
```

Tests use in-memory SQLite (`:memory:`) and fixture gosom output — **no Docker required to run the test suite**.

---

## Timewheel Internet track

A second, parallel scoring track for **Timewheel Internet** (web/SEO/AEO/GEO/social agency) that runs alongside the older appointment-fit score — same leads, same `leads.db`, additive `tw_*` columns. It never touches `grade.mjs` or the original score.

**What it scores** — the *digital gap*: does the business have a website at all, is it dead/unreachable, does it have SSL, is it mobile-friendly, thin/weak on-page SEO, missing schema markup, AI crawlers blocked (`robots.txt`), no answer-shaped content (AEO), no `llms.txt`/sitemap (GEO), and no social presence. Cheap checks (site fetch + HTML parse) run on every lead; a deeper GEO pass (citability + brand-mention search) runs only on A/B-graded leads to keep it fast.

**Backfill existing leads** — after pulling this branch, regrade everything already in `leads.db`:

```bash
node gmaps/regrade-timewheel.mjs
```

Prints `Timewheel regrade: { audited, graded, deep }` when done. Safe to re-run; it's a pure recompute over existing rows, no new scraping.

**Scrape new verticals** — `timewheel-verticals.json` lists search areas and queries for Nagpur (restaurants, fitness, real estate, hotels, salons/spas, clinics, coaching, events, interiors, auto, jewellers, retail). Its `queries` are grouped by vertical, so copy the ones you want into the Scrape screen or into the `queries` list of a job request; the file can't be posted as is.

The runner fills the `tw_*` columns (score, grade, priority, gap list, pitch) for every lead it discovers.

**Dashboard** — the Dashboard and Leads screens use the `tw_*` score, labelled "Digital gap". The appointment-fit grade is still calculated and stored, but only the API and its exports show it.

**Export** — `GET /api/gmaps/tw-export.csv` exports the Timewheel view (same query params as the regular `/api/gmaps/export.csv`); the Export button uses this view and keeps your filters.

**Later seams (documented, not wired to a live call yet):**
- `SEARCH_API_KEY` — enables `brandMentions` in `gmaps/geo-deep.mjs` to run a real citation/mention search; without it, it returns `{ status: 'skipped', note: 'no SEARCH_API_KEY' }`.
- `PSI_API_KEY` — gates a PageSpeed Insights call for A-grade leads (stored in the existing `psi_json` column); not called until this key is set.

---

## Legal & etiquette

- Uses the OSS `gosom/google-maps-scraper`, which drives a real headless browser over **public** Google Maps pages. It does **not** bypass CAPTCHAs, logins, or paywalls, and this app won't scrape `maps.google.com` directly.
- Scrapes **business** listing data (name, address, phone, website, rating) — not private personal data.
- You are responsible for how you use the output. Respect Google's Terms, local data-protection law (GDPR/DPDP/etc.), and anti-spam rules (CAN-SPAM, etc.) before contacting anyone.
- Rate-limit yourself. Hammering from one IP gets you throttled and is rude. Keep parallelism low.

This is a tool for legitimate B2B prospecting. Don't use it to harvest personal data or spam.
