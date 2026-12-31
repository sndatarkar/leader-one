# Lead scores, step 1: save the facts

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Leader saves the review history, clean social accounts and more email addresses, so that step 2 can score with them.

**Architecture:** The Google search we run already gives star counts and review dates. `mapGosom` hands them on, and `ingestLead` writes one line a day for each find. Reading a website moves to one shared helper, which also looks at the contact page and is repeated after 30 days.

**Tech Stack:** Node 24, `node:sqlite`, `node --test`. No new package.

**Spec:** [Lead scores](../specs/2026-12-31-lead-scores-design.md), "What Leader saves from now on" and "In four steps", number 1.

## Global Constraints

- Work only in this worktree. Never open `leads.db`, `.env` or `backups/`, and never restart the live app.
- No reviewer's name or words are kept, not even in a log.
- Unknown is saved as nothing (`NULL`), never as 0 or "none".
- Database changes are numbered and only add. Leader's last one is 3.
- No test uses the internet or Docker. Invented names only: "Sample ...", "Demo ...", phones `90000 xxxxx`, `.example` addresses.
- Scores, grades, lists and `/old` stay as they are.
- Database work stays on Opus. Commits stay on this branch. Pushing and a pull request need the owner's yes.

## Review Focus

1. **Another branch of the same business** merges into a find by phone, website or name. Its reviews must not look like new reviews of the first one (Task 1).
2. **Google shows no reviews this time.** Nothing is saved, and yesterday's line stays (Task 1).
3. **A website is down on the second visit.** What we read the first time stays (Task 3).
4. **A person changes the email or website while Leader reads.** Their change wins (Task 3).
5. **Accounts saved long ago** hold share buttons. The page of the find doesn't show them (Task 4).

## Files

| File | Change |
|---|---|
| `base/google.mjs` | `mapGosom` adds `review_facts` |
| `base/leader-tables.mjs` | Changes 4 and 5 |
| `base/contacts.mjs` | Clean social accounts, contact pages |
| `tools/leader/dedup.mjs`, `db.mjs` | Save one line of reviews a day |
| `tools/leader/read-contacts.mjs` | New: when to read a website, and saving what was read |
| `tools/leader/runner.mjs`, `finds.mjs`, `sites.mjs` | Use it |
| `tools/leader/screen.mjs`, `rules.mjs` | Social accounts on a find |
| `ARCHITECTURE.md`, `README.md` | The new table, and what the owner sees |

---

### Task 1: Review history

**Files:** Modify `base/google.mjs`, `base/leader-tables.mjs`, `tools/leader/dedup.mjs`, `tools/leader/db.mjs`, `ARCHITECTURE.md`. Test: `test/gmaps-provider.test.mjs`, `test/gmaps-dedup.test.mjs`, `test/base-changes.test.mjs`.

**Interfaces:**
- Consumes: `startOfIndiaDay(ts)` from `base/policy.mjs`.
- Produces: `mapGosom(raw, cell).review_facts`: `{ count, stars, by_star, newest }` or `null`. `by_star` is `{1..5: number}` or `null`, `newest` is milliseconds or `null`.
- Produces: table `review_counts (key, day, count, stars, by_star, newest)`, primary key `(key, day)`. `day` is midnight in India in milliseconds, `by_star` is JSON.

- [ ] **Step 1: Write the failing tests**

```js
// gmaps-provider
test('reviews: stars, date of the newest, and never who wrote them', () => {
  const now = Date.UTC(2027, 0, 5), at = (d) => String(Date.UTC(2027, 0, d) * 1000);
  const m = mapGosom({ place_id: 'P1', title: 'Sample Clinic', review_count: 40, review_rating: 4.4, reviews_per_rating: { 1: 1, 2: 0, 3: 3, 4: 10, 5: 26 },
    user_reviews: [{ Name: 'Demo Person', Description: 'Secret words', posted_at_unix_micros: at(2) }, { posted_at_unix_micros: at(4) }, { posted_at_unix_micros: at(9) }, { posted_at_unix_micros: 'x' }] }, { now });
  assert.deepEqual(m.review_facts, { count: 40, stars: 4.4, by_star: { 1: 1, 2: 0, 3: 3, 4: 10, 5: 26 }, newest: Date.UTC(2027, 0, 4) }); // the 9th is in the future
  assert.doesNotMatch(JSON.stringify(m), /Demo Person|Secret words/);
});
test('reviews Google did not show are unknown, not 0', () => {
  for (const raw of [{}, { review_count: 0 }, { review_count: 'many' }]) assert.equal(mapGosom({ place_id: 'P1', ...raw }).review_facts, null);
  assert.deepEqual(mapGosom({ place_id: 'P1', review_count: 5, reviews_per_rating: { 5: 5 } }).review_facts, { count: 5, stars: null, by_star: null, newest: null }); // a part is not the whole
});

// gmaps-dedup. facts(n, more) gives { count: n, stars: 4.5, by_star: null, newest: null, ...more }
test('one line of reviews a day, and a poorer answer later that day erases nothing', () => {
  // clock on 5 January 2027, 10:00 in India: ingest key P1 with facts(40, { newest: 9 }), then facts(41)
  assert.deepEqual(lines('P1'), [{ day: Date.UTC(2027, 0, 4, 18, 30), count: 41, stars: 4.5, by_star: null, newest: 9 }]);
  // the next day with review_facts: null, then with facts(44)
  assert.deepEqual(lines('P1').map(r => r.count), [41, 44]);
});
test('another branch joins the find, but its reviews are not counted as theirs', () => {
  // P1 with phone 919000011111 and facts(40), then P2 with the same phone and facts(300)
  assert.equal(second.key, 'P1'); assert.deepEqual(lines('P1').map(r => r.count), [40]);
});

// base-changes
test('the reviews Leader knew become the first line of the history', () => {
  // an old database with: P1, 80 reviews, 4.6, last_seen 1 October 2026; P2 with 0 reviews; 'customer:1' with 9
  assert.deepEqual(rows, [{ key: 'P1', count: 80, stars: 4.6, by_star: null, newest: null }]); // and its day is midnight in India of that date
  // deleting P1 from gmaps_leads leaves no line
});
```

- [ ] **Step 2: See them fail.** `node --test test/gmaps-provider.test.mjs test/gmaps-dedup.test.mjs test/base-changes.test.mjs`
- [ ] **Step 3: `mapGosom` gives `review_facts`.** `null` unless `review_count` is a whole number above 0. `stars` is `null` when the rating is 0 or missing. `by_star` needs all five numbers. `newest` is the largest `posted_at_unix_micros / 1000` that isn't after `now`.
- [ ] **Step 4: Change 4, `review history`,** in `base/leader-tables.mjs`. The key refers to `gmaps_leads(key) ON DELETE CASCADE`, `day` and `count` are `NOT NULL`. It then copies `review_count`, `rating` and the day of `last_seen` of each find with reviews, but not `customer:` rows. Without this the first growth would take a month to appear.
- [ ] **Step 5: `ingestLead` saves the line** through a new statement `q.saveReviews`. Take `review_facts` off the lead before `insertLead`, because SQLite refuses names it doesn't know. For a merged find, save only when `key`, `place_id`, `cid` or `maps_url` is the same and not empty. On the same day the newer count wins, and `stars`, `by_star` and `newest` keep the old value when the new one is `NULL`.
- [ ] **Step 6: Add `review_counts`** to the table list in `ARCHITECTURE.md`, next to `site_checks`. Say that a count that falls is not a loss of reviews, because old counts may come from another branch.
- [ ] **Step 7: See the tests pass,** and commit: `Leader keeps the review history of a find`

### Task 2: Clean social accounts

**Files:** Modify `base/contacts.mjs`. Test: `test/gmaps-enrich.test.mjs`.

**Interfaces:**
- Produces: `socialOf(url)`: `{ name, url }` or `null`. `name` is `linkedin`, `instagram`, `twitter`, `facebook`, `youtube` or `telegram`.
- Produces: `cleanSocials(saved)`: the same shape as `socials_json`, `{ name: [url, ...] }`, without what isn't an account. `whatsapp` passes through unchanged.
- `extract().socials` keeps its shape, at most 3 for each name.

- [ ] **Step 1: Write the failing tests**

```js
test('only real accounts count as social media', () => {
  const no = ['https://www.facebook.com/tr?id=1&ev=PageView', 'https://www.facebook.com/sharer/sharer.php?u=x', 'https://facebook.com/profile.php', 'https://facebook.com/plugins/page.php', 'https://facebook.com/share/abc',
    'https://twitter.com/intent/tweet?text=x', 'https://x.com/share', 'https://www.instagram.com/p/Abc123/', 'https://instagram.com/reel/Abc', 'https://instagram.com/explore', 'https://t.me/share/url?url=x',
    'https://www.facebook.com/wix', 'https://twitter.com/wordpress', 'https://instagram.com/', 'https://notfacebook.com/demo', 'javascript:alert(1)', '', null];
  for (const u of no) assert.equal(socialOf(u), null, String(u));
  const yes = { 'http://www.facebook.com/DemoDental/?ref=x': ['facebook', 'https://facebook.com/DemoDental'], 'https://m.facebook.com/profile.php?id=1000123&sk=about': ['facebook', 'https://facebook.com/profile.php?id=1000123'],
    'https://facebook.com/people/Demo-Dental/1000123/': ['facebook', 'https://facebook.com/people/Demo-Dental/1000123'], 'https://instagram.com/demo.dental?igsh=x': ['instagram', 'https://instagram.com/demo.dental'],
    'https://x.com/demodental': ['twitter', 'https://x.com/demodental'], 'https://www.youtube.com/@demodental': ['youtube', 'https://youtube.com/@demodental'], 'https://in.linkedin.com/company/demo-dental': ['linkedin', 'https://linkedin.com/company/demo-dental'] };
  for (const [u, [name, url]] of Object.entries(yes)) assert.deepEqual(socialOf(u), { name, url }, u);
});
test('a page with only share buttons has no social accounts', () => {
  assert.deepEqual(extract('<a href="https://www.facebook.com/sharer/sharer.php?u=x">Share</a><script>src="https://www.facebook.com/tr?id=1"</script>', 'demo.example').socials, {});
  assert.deepEqual(extract('<a href="https://www.facebook.com/profile.php?id=1000123&amp;ref=x">Us</a>', 'demo.example').socials, { facebook: ['https://facebook.com/profile.php?id=1000123'] });
});
```

- [ ] **Step 2: See them fail.** `node --test test/gmaps-enrich.test.mjs`
- [ ] **Step 3: Implement `socialOf` and `cleanSocials`.** Parse with `new URL` and compare whole host names, with `www.`, `m.` and country prefixes taken off. Keep lists of words that aren't accounts for each network, and one list of website builders (`wix`, `wordpress`, `squarespace`, `godaddy`, `shopify`). `cleanSocials` survives odd saved values.
- [ ] **Step 4: `extract` finds candidates and passes them through `socialOf`.** The Facebook pattern has to take the path and `?id=` too. Keep every length limited: the test "a crafted page never makes reading it slow" must still pass.
- [ ] **Step 5: See the tests pass,** with `test/gmaps-runner.test.mjs` and `test/leader-tool.test.mjs` (the backlinks use `extract` too), and commit: `Share buttons no longer count as social accounts`

### Task 3: The contact page, and reading again

**Files:** Create `tools/leader/read-contacts.mjs`. Modify `base/contacts.mjs`, `base/leader-tables.mjs`, `tools/leader/runner.mjs`, `tools/leader/finds.mjs` (`lookForContacts`), `tools/leader/sites.mjs` (the new address). Test: `test/gmaps-enrich.test.mjs`, `test/gmaps-runner.test.mjs`, `test/leader-websites.test.mjs`.

**Interfaces:**
- Consumes: `socialOf` from Task 2.
- Produces: `contactPages(html, url)`: at most 2 addresses, in `base/contacts.mjs`.
- Produces: `readsAgain(row, now)`: boolean, and `readContacts(q, row, deps)`: `{ found }`, in `tools/leader/read-contacts.mjs`. `found` says whether an email or WhatsApp is new.
- Produces: column `gmaps_leads.contacts_at`, milliseconds of the last time the website was really read.

- [ ] **Step 1: Write the failing tests**

```js
// gmaps-enrich
test('contact pages: on the same website, contact before about, at most two', () => {
  const html = `<a href="/about-us">A</a><a href="https://other.example/contact">B</a><a href="mailto:x@demo.example">C</a><a href="contact.html#map">D</a><a href="/contact.pdf">E</a><a href="/about">F</a>`;
  assert.deepEqual(contactPages(html, 'https://www.demo-dental.example/'), ['https://www.demo-dental.example/contact.html', 'https://www.demo-dental.example/about-us']);
});
test('no email on the homepage: the contact page is read. With one, it is not', async () => {
  // homepage links to /contact, which holds mailto:hi@demo-dental.example
  assert.equal(r.email, 'hi@demo-dental.example'); assert.equal(r.has_email, 'YES'); assert.deepEqual(opened, [HOME, HOME + 'contact']);
  // homepage with an email: opened is [HOME]
});
test('a website that is a Facebook page is saved as their account, and not opened', async () => {
  // website 'https://www.facebook.com/DemoDental/'
  assert.deepEqual(opened, []); assert.deepEqual(JSON.parse(r.socials_json), { facebook: ['https://facebook.com/DemoDental'] });
  assert.equal(r.has_social, 'YES'); assert.equal(r.has_email, 'UNKNOWN'); assert.equal(r.has_booking, 'UNKNOWN'); assert.equal(r.enrich_status, 'ok');
});

// gmaps-runner
test('a find is read again after 30 days, and not before', async () => { /* the same search three times: day 0, day 29, day 31 */ assert.deepEqual(reads, [1, 1, 2]); });
test('a find from before this change is read when a search finds it again', async () => { /* enrich_status 'ok', contacts_at NULL */ assert.equal(reads, 1); });
test('a website that is down on the second visit loses nothing', async () => {
  // first visit: email, Instagram, has_booking 'NO'. Second visit on day 31: no answer
  assert.deepEqual(after, before); // email, socials_json, all flags, enrich_status and contacts_at
});
test('what a person changed while Leader was reading stays', async () => {
  // during fetchText the row gets the email 'right@demo-dental.example': it stays, and has_email is YES
  // during fetchText the row gets another website: nothing of the old website is saved, and contacts_at is NULL
});

// leader-websites
test('a new address is read by the next search', () => { /* choose "New address" for a find with contacts_at set */ assert.equal(row.contacts_at, null); });
```

- [ ] **Step 2: See them fail.** `node --test test/gmaps-enrich.test.mjs test/gmaps-runner.test.mjs test/leader-websites.test.mjs`
- [ ] **Step 3: Implement `contactPages`.** Links whose path holds `contact`, `reach-us` or `enquir` come first, then `about`. Same host without `www.`, `http` or `https`, no files such as `.pdf` or pictures. Drop the part after `#`.
- [ ] **Step 4: Extend `enrichWebsite`.** If `socialOf(website)` gives an account, don't open it. For their own website (`classifyWeb(...).kind === 'own'`) without an email, read the contact pages until one gives an email. Those pages only fill what the homepage didn't give.
- [ ] **Step 5: Change 5, `when a website was read`,** adds `contacts_at INTEGER` with `addColumns`.
- [ ] **Step 6: Write `read-contacts.mjs`.** `readsAgain` is true for `pending`, for no `contacts_at`, and after 30 days. `readContacts` calls `enrichWebsite` and saves with `q.updateEnrich`, under these rules:
  - Set `contacts_at` only for `ok` and `no_contact` of a find with a website.
  - On `error`, save nothing if the find was `ok` or `no_contact` before.
  - Load the row again before saving. Another website: save nothing. An email or WhatsApp that is there now stays, and its flag is `YES`.
- [ ] **Step 7: Use it** in `runner.mjs` and in `lookForContacts`, which loses its own copy of the last rule. "New address" in `sites.mjs` sets `contacts_at` to `NULL`.
- [ ] **Step 8: See the tests pass,** with `test/leader-tool.test.mjs`, and commit: `Leader looks at the contact page, and reads a website again after 30 days`

### Task 4: Social accounts on a find

**Files:** Modify `tools/leader/finds.mjs` (`read`), `tools/leader/rules.mjs`, `tools/leader/screen.mjs`, `README.md`. Test: `test/leader-tool.test.mjs`, `test/leader-screen.test.mjs`.

**Interfaces:**
- Consumes: `cleanSocials(saved)` from Task 2.
- Produces: `read()` gives `socials: [{ name, url }]`, without WhatsApp, which has its own button, and `hasSocial`: `YES`, `NO` or `UNKNOWN`.
- Produces: `SOCIAL` in `rules.mjs`: `{ instagram: 'Instagram', facebook: 'Facebook', youtube: 'YouTube', linkedin: 'LinkedIn', twitter: 'X', telegram: 'Telegram' }`.

- [ ] **Step 1: Write the failing tests**

```js
// leader-tool: a find saved with a tracking code, a real account and a WhatsApp link
assert.deepEqual(f.socials, [{ name: 'instagram', url: 'https://instagram.com/demodental' }]);
assert.equal(f.hasSocial, 'YES');
// a find saved with only 'https://www.facebook.com/tr' and has_social 'YES'
assert.deepEqual(f.socials, []); assert.equal(f.hasSocial, 'UNKNOWN'); // read again before we say there is none

// leader-screen
assert.match(findHtml(parts, find({ socials: [{ name: 'instagram', url: 'https://instagram.com/demodental' }], hasSocial: 'YES' })), /<dt>Social media<\/dt><dd><a [^>]*href="https:\/\/instagram\.com\/demodental"[^>]*rel="noopener noreferrer">Instagram<\/a>/);
assert.match(findHtml(parts, find({ socials: [], hasSocial: 'NO' })), /<dt>Social media<\/dt><dd>None found</);
assert.match(findHtml(parts, find({ socials: [], hasSocial: 'UNKNOWN' })), /<dt>Social media<\/dt><dd>Not checked</);
```

- [ ] **Step 2: See them fail.** `node --test test/leader-tool.test.mjs test/leader-screen.test.mjs`
- [ ] **Step 3: Implement.** The line stands after "Website", in the order of `SOCIAL`, and uses `out()`. A find with no accounts and `has_social` `YES` gives `UNKNOWN`.
- [ ] **Step 4: Add two sentences to Leader's part of the README:** a find shows its social accounts, and a search that finds a business again also brings its details up to date.
- [ ] **Step 5: See the tests pass,** and commit: `A find shows its social accounts`

### Task 5: The whole

- [ ] **Step 1: Run every test:** `npm test`. Expected: 0 failures. Before this work all 1,497 were fine (2 skipped) when run in three parts at once. One earlier run on a busy PC had a failure that did not come back, so if one test fails, run its file alone before looking further.
- [ ] **Step 2: Try it in a real browser** on `npm run try` with invented finds: one with accounts, one with none, one not checked. By mouse, by keyboard, at 375 px.
- [ ] **Step 3: One review of the whole branch** by a fresh reviewer, against the spec and "Review Focus". Fix what is real.
- [ ] **Step 4: Tell the owner** what was checked and what wasn't, and ask before pushing.
- [ ] **Step 5: After the merge, only with the owner's yes:** a backup and a restart of the live app. Then one small search, and a look at whether star counts and dates were saved.

## Not in this step

- Scores, labels and new lists. They are step 2.
- "Appointment required" is saved already. Step 2 starts to use it.
- Cleaning the accounts that are saved already. They are cleaned when shown, and replaced when the website is read again.
