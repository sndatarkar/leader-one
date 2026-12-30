# The new look, step 1: addresses

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every page has a real address, such as `/mailer/sent`, that survives a reload, a new tab, Back and the sign-in. Every old `#` address still leads to its page.

**Problem it solves:** the sign-in loses where you were going, and every address is `/#...`.

**Architecture:** One small file, `base/ui/address.mjs`, holds the rules for addresses. It touches neither the page nor the disk, so the browser and `server.mjs` use the same rules. The server gives the one page it has for every address that is a page. The frame then reads the path in place of the hash.

**Tech Stack:** Node.js, plain JavaScript in the browser (`history.pushState`, `popstate`), `node --test`. No new package.

**Spec:** [the new look](../specs/2026-12-30-new-look-design.md), the part "Addresses" and its tests. Steps 2, 3 and 4 of that design get their own plans.

## Global Constraints

- Opus does this step: it touches the sign-in and who may open what.
- The names of pages and jobs stay the ones of today, except a find in Leader.
- `/x-callback`, port 5178, and `/old` with its own `#` addresses stay as they are. So do `/api/`, `/admin/`, `/tools/`, `/ui/`, `/fonts/` and `/vendor/`.
- Every other address answers as today: 401 signed out, 403 for a team member, 404 for the owner.
- An address never holds a customer's name, phone number or email address.
- What was typed is kept or lost exactly as today.
- Nothing about how a screen looks changes in this step. The one exception is the words in the browser's tab.
- Invented customers only. No test uses the internet, a real mailbox or the real database.
- Build in the worktree, never in the live folder. Try it with `npm run try`.

## Review Focus

1. **A wrong password first, then the right one.** You still land on the page you wanted. (Task 2)
2. **A click on the link of the page you are on,** with a half-filled form open. Nothing is drawn again, so the form stays, as today. (Tasks 1 and 3)
3. **Ctrl and click, Shift and click, the middle button, and links to `/old` or a download.** The browser does them, not the page. (Task 1)
4. **Back while a question is open.** The question closes, and the page before it shows. (Task 3, in the browser)
5. **An address someone typed wrongly,** such as `/mailer/%`. The page opens on its list, and nothing breaks. (Task 1)

## Files

| File | What it does |
|---|---|
| `base/ui/address.mjs` (new) | The rules: what is a page, old to new, which link is ours |
| `base/ui/frame.mjs` | Moves between pages. Its own `parse`, `oldAddress` and `MOVED` move out |
| `server.mjs`, `outreach/pages.mjs` | The page at each address, and the sign-in that knows where you were going |
| `base/ui/*.mjs`, `tools/*/screen.mjs`, `public/index.html` | Links in the new form |
| `tools/leader/rules.mjs` | The short code for a find |
| `test/ui-address.test.mjs` (new) | The rules, and no `#` link left behind |

---

### Task 1: The rules

**Files:**
- Create: `base/ui/address.mjs`, `test/ui-address.test.mjs`
- Modify: `base/ui/frame.mjs` (import the three below, delete its own copies), `test/ui-frame.test.mjs` (its tests "addresses" and "old addresses" move to the new file), `test/leader-screen.test.mjs:4,69-71` (moves too)

**Interfaces, produced for all later tasks:**

```js
export const PAGES;                          // ['today', 'customers', 'settings', 'setup']
export const TOOL_IDS;                       // the ten, moved from frame.mjs
export function address(page, sub = '')      // → '/mailer/reply-214', sub encoded as one part
export function parse(at, more = [])         // '/mailer/sent', '#mailer/sent' or 'mailer/sent' → { page, sub }
export function isPage(path, ids)            // → true for '/' and for a page or one of ids, else false
export function settle(path, hash, more = [])// → the address that should stand there, always starting with '/'
export function takes(click, link, here, ids)// → 'go' | 'stay' | '' (left to the browser)
```

- [x] **Step 1: Write the tests**

```js
const IDS = ['mailer', 'leader', 'poster'];
test('an address is read part by part', () => {
  assert.deepEqual(parse('/'), { page: 'today', sub: '' });
  assert.deepEqual(parse('/nonsense/3'), { page: 'today', sub: '' });
  assert.deepEqual(parse('/customers/12'), { page: 'customers', sub: '12' });
  assert.deepEqual(parse('/caller/a%20b'), { page: 'caller', sub: 'a b' });
  assert.deepEqual(parse('/leader/a%2Fb'), { page: 'leader', sub: 'a/b' });
  assert.deepEqual(parse('/today/%'), { page: 'today', sub: '%' });
  assert.deepEqual(parse('/mailer/'), { page: 'mailer', sub: '' });
  assert.equal(parse('/adder', ['adder']).page, 'adder');
  for (const same of ['#mailer/sent', 'mailer/sent', '/mailer/sent']) assert.deepEqual(parse(same), { page: 'mailer', sub: 'sent' });
  for (const sub of ['reply-214', 'a/b', 'a b', '%', 'नाव?#']) assert.deepEqual(parse(address('mailer', sub)), { page: 'mailer', sub });
  assert.equal(address('today'), '/today');
});
test('only our own pages count as pages', () => {
  for (const yes of ['/', '/today', '/setup', '/mailer', '/mailer/', '/mailer/sent', '/leader/a%2Fb', '/settings/brands']) assert.equal(isPage(yes, IDS), true, yes);
  for (const no of ['', 'mailer', '//example.com', '/\\example.com', 'https://example.com', '/mailer//example.com', '/mailer\\x', '/mailer/x\r\nSet-Cookie: a=b', '/mailer?x=1', '/mailer#x', '/old', '/api/me', '/api', '/tools/mailer/screen.mjs', '/x-callback', '/admin/lists', '/caller', '/Mailer', '/constructor', '/mailer/' + 'x'.repeat(600), undefined, null, 5, ['/today']])
    assert.equal(isPage(no, IDS), false, String(no));
});
test('every old address leads to its page', () => {
  const to = hash => settle('/', hash);
  assert.deepEqual(['#dashboard', '#people', '#prospects-import', '#poster-week', '#poster-posted', '#poster-settings', '#emails', '#replies', '#mail-settings', '#leads', '#scrape', '#backlinks'].map(to),
    ['/today', '/settings/people', '/prospector/bring', '/poster/calendar', '/poster/results', '/settings/poster', '/mailer', '/mailer', '/settings/mailer', '/leader/all', '/leader/searches', '/leader/bring']);
  assert.deepEqual(['', '#', '#today', '#nonsense', '#mailer/sent', '#customers/301', '#setup', '#caller/a%2Fb'].map(to), ['/today', '/today', '/today', '/today', '/mailer/sent', '/customers/301', '/setup', '/caller/a%2Fb']);
  assert.equal(settle('/mailer/sent', '#leads'), '/mailer/sent', 'only at / does a hash say where to go');
  assert.equal(settle('/adder', '', ['adder']), '/adder');
});
test('a plain click on our own link changes the page, and the rest is the browser\'s', () => {
  const at = 'http://localhost:5178/mailer', link = (href, more = {}) => ({ href: new URL(href, at).href, target: '', download: false, ...more }), plain = { button: 0 };
  assert.equal(takes(plain, link('/customers/3'), at, IDS), 'go');
  assert.equal(takes(plain, link('/mailer'), at, IDS), 'stay');
  for (const key of ['ctrlKey', 'metaKey', 'shiftKey', 'altKey']) assert.equal(takes({ button: 0, [key]: true }, link('/customers/3'), at, IDS), '', key);
  assert.equal(takes({ button: 1 }, link('/customers/3'), at, IDS), '');
  assert.equal(takes({ button: 0, defaultPrevented: true }, link('/customers/3'), at, IDS), '');
  for (const l of [link('/old'), link('/api/gmaps/tw-export.csv'), link('/admin/lists'), link('https://example.com/mailer'), link('http://localhost:9999/mailer'), link('mailto:a@example.com'), link('/customers/3', { target: '_blank' }), link('/customers/3', { download: true })])
    assert.equal(takes(plain, l, at, IDS), '', l.href);
});
```

- [x] **Step 2: Run them.** `node --test test/ui-address.test.mjs` fails: the file is missing.
- [x] **Step 3: Write `base/ui/address.mjs`.** Decisions the tests don't show:
  - `isPage` checks the whole text with one pattern: `/`, a page, then parts made only of what `encodeURIComponent` leaves (`A-Za-z0-9 - _ . ! ~ * ' ( ) %`), at most 500 characters. No empty part, except one `/` at the end. That is what keeps `//` and a line break out.
  - `parse` splits first, decodes each part, and keeps a part as typed when it can't be decoded.
  - `settle` returns `path` unchanged when it isn't `/`. `MOVED` keeps its keys, and its values get the new form.
  - `takes` gets plain objects (`click`: button, keys, defaultPrevented. `link`: href, target, download), so a test needs no browser. `here` is the full address.
- [x] **Step 4: Point `frame.mjs` at it** with imports, still on `location.hash`. The app works as before.
- [x] **Step 5: Run** `node --test test/ui-address.test.mjs test/ui-frame.test.mjs test/leader-screen.test.mjs`. All pass.
- [x] **Step 6: Commit** "Put the rules for addresses in one file".

### Task 2: The server and the sign-in

**Files:**
- Modify: `server.mjs:95-135`, `outreach/pages.mjs:19-22`
- Test: `test/base-app.test.mjs`

**Interfaces:**
- Consumes: `isPage(path, ids)`, `PAGES`.
- Produces: `loginPage(error, to = '/')`. The form has `<input type=hidden name=to value="...">`, escaped. `POST /api/login` reads `to`.

- [x] **Step 1: Write the tests** in `test/base-app.test.mjs`. This app runs with the test tools, so its tool is `adder`.

```js
const PLACES = ['/today', '/customers', '/customers/301', '/settings/brands', '/setup', '/adder', '/adder/x%2Fy'];
test('every page has its own address, for the owner and a team member', async () => {
  const at = async (p, as) => { const r = await app.req(p, { as }); return [r.status, await r.text(), r.headers.get('content-security-policy')]; };
  for (const as of [owner, eng]) { const home = await at('/', as); for (const p of PLACES) assert.deepEqual(await at(p, as), home, p); }
  for (const p of ['/api/backup', '/api/outreach/users', '/admin/lists', '/nonsense']) assert.equal((await app.req(p, { as: eng })).status, 403, p);
  assert.equal((await app.req('/nonsense', { as: owner })).status, 404);
  assert.notEqual((await app.req('/today', { as: owner, method: 'POST' })).status, 200);
});
test('the sign-in remembers where you were going, also after a wrong password', async () => {
  for (const p of PLACES) { const r = await app.req(p), page = await r.text(); assert.equal(r.status, 200, p); assert.match(page, /Sign in/); assert.ok(page.includes(`name=to value="${p}"`), p); }
  assert.equal((await app.req('/nonsense')).status, 401);
  const post = (to, password = 'owner password') => app.req('/api/login', { method: 'POST', form: { username: 'owner', password, ...(to !== undefined && { to }) } });
  const wrong = await post('/adder/x%2Fy', 'not the password'); assert.equal(wrong.status, 401); assert.ok((await wrong.text()).includes('name=to value="/adder/x%2Fy"'));
  assert.equal((await post('/adder/x%2Fy')).headers.get('location'), '/adder/x%2Fy');
  for (const bad of [undefined, '', '//example.com', '/\\example.com', 'https://example.com', '/adder//example.com', '/api/logout', '/old', '/adder\r\nX: 1']) assert.equal((await post(bad)).headers.get('location'), '/', String(bad));
  const page = await (await post('"><script>x</script>', 'not the password')).text(); assert.doesNotMatch(page, /<script>x/);
});
```

  Change the test "after the owner's login is made, setup opens" to expect `/setup`, and let it also ask for `/customers` first and see "Set up".

- [x] **Step 2: Run them.** `node --test test/base-app.test.mjs` fails with 401, 403 and 404.
- [x] **Step 3: Change `server.mjs`.**
  - `const pageHere = path => isPage(path, tools.list().map(t => t.id))`. A tool that is switched off is still a page: the frame says that it is off.
  - The new page moves out of its `/` branch, to stand right after the check that someone is signed in, for `GET` and `pageHere(url.pathname)`. So it comes before `tools.answer` and `canAccess`. `canAccess` itself doesn't change.
  - Signed out: `GET` and `pageHere(url.pathname)` gives `setupPage()` or `loginPage('', url.pathname)`.
  - `signIn(username, password, to)` uses `to` only when `pageHere(to)`, else `/`. It gives the checked one to `loginPage` after a wrong password.
  - After set-up: `/setup`.
- [x] **Step 4: Run** `node --test test/base-app.test.mjs test/outreach-auth.test.mjs test/base-name.test.mjs test/base-access.test.mjs`. All pass.
- [x] **Step 5: Commit** "Give every page its own address on the server".

### Task 3: The page moves by address, and every link has the new form

The two belong together: a `#` link on `/mailer` would do nothing.

**Files:**
- Modify: `base/ui/frame.mjs`, `today.mjs:40,63,76,108,113,122,146,147,172`, `tool.mjs`, `customers.mjs`, `customer.mjs`, `settings.mjs`, `setup.mjs`, `find.mjs`, each `tools/*/screen.mjs` with a link, `public/index.html:215`
- Test: `test/ui-address.test.mjs`, `test/ui-frame.test.mjs`, `test/prospector-screen.test.mjs:121`, and the tests that expect a `#` link: caller-screen:49, leader-screen:64,106, listener-screen:63, maker-screen:22, quoter-screen:43,295, reporter-screen:217, ui-settings:29,68,70

**Interfaces:**
- Consumes: everything of Task 1.
- Produces: `ctx.go(at)`, which takes an address with or without `/` or `#`. `ctx.here()` → `{ page, sub }` of the address that stands there now. `tabName(name, views, sub, owner)` → text, exported from `base/ui/tool.mjs`.

- [x] **Step 1: Write the tests**

```js
test('no link and no code goes by # any more', () => {   // test/ui-address.test.mjs
  const files = ['base/ui', ...fs.readdirSync('tools').map(t => 'tools/' + t)].flatMap(d => fs.readdirSync(d).filter(f => f.endsWith('.mjs')).map(f => `${d}/${f}`));
  const names = [...PAGES, ...TOOL_IDS].join('|'), old = [new RegExp(`['"\`]#(${names})(?=['"\`/$])`), /href(=\\?|: ?)["'`]#(\$|['"`] ?\+)/, /go\(['"`]#/];
  for (const f of files) {
    const text = fs.readFileSync(f, 'utf8'); for (const re of old) assert.doesNotMatch(text, re, f);
    if (f !== 'base/ui/frame.mjs') assert.doesNotMatch(text, /location\.hash|hashchange/, f);
  }
});
test('the tab says where you are', () => {   // test/ui-frame.test.mjs
  const views = [{ id: 'sent', name: 'Sent' }, { id: 'money', name: 'Money', owner: true }];
  assert.deepEqual(['', 'sent', 'reply-214', 'money'].map(sub => tabName('Mailer', views, sub, false)), ['Mailer', 'Sent, Mailer', 'Mailer', 'Mailer']);
  assert.equal(tabName('Mailer', views, 'money', true), 'Money, Mailer');
  assert.equal(tabName('Mailer', undefined, '', true), 'Mailer');
});
```

  Paths in the first test are made from the test's own folder, not from where it is started. In the older tests only the expected links change, for example `href="/customers/3"`. The one in Prospector's test gives its `ctx` a `here`, and gets one line more: after another site was opened, `S.stay` is gone.

- [x] **Step 2: Run them.** They fail on the first `#` link.
- [x] **Step 3: Change `frame.mjs`.**
  - `route()` first puts `settle(location.pathname, location.hash, ids)` in place with `replaceState` when it differs, so an old address leaves no step in the history. `here`, `at` and `menu` then read `location.pathname`.
  - `go(at)`: `/old`, `/api/...` and `/admin/...` still load a page. Another address: the one that stands there now calls `route()`, as today. A new one does `pushState`, and then `arrive` **in a new task** (`setTimeout`), because `hashchange` also came after the code that called `go`, and tools count on that order.
  - `arrive` closes the open question and calls `route()`. It is the listener for `popstate`, in place of the one for `hashchange`.
  - One `click` listener on the document, after the one that stops double clicks: `takes(...)` gives `'go'` → `preventDefault` and `go`, `'stay'` → only `preventDefault`.
- [x] **Step 4: Change every link** to `/...`. `address()` in `today.mjs` becomes the one from `address.mjs`. Customers and one customer compare `location.pathname`. Prospector's list asks `ctx.here().sub`. Titles: a tool uses `tabName`, Settings says `Brands, Settings`.
- [x] **Step 5: Run** all tests, in two halves at the same time. All pass.
- [x] **Step 6: Commit** "Move between pages by real addresses".

### Task 4: Leader's finds, and the papers

**Files:**
- Modify: `tools/leader/rules.mjs:106`, `ARCHITECTURE.md:111` (`at /poster/calendar`, and one line on `ctx.here()`), `docs/superpowers/plans/2026-12-29-move-to-socket.md` (four lines under "The two weeks after": the steps of the new look, this one linked)
- Test: `test/leader-screen.test.mjs:35,64,66`

**Interfaces:**
- Produces: `findCode(key)` → 11 characters or fewer of `0-9a-z`, always the same for the same key. `findJob(r).id` = `'find-' + findCode(r.key)`. `findJob(r).key` stays the real key, and everything that reads or changes a find still uses that.

- [x] **Step 1: Write the test**

```js
test('the address of a find says nothing about the business', () => {
  const keys = ['maps/Sample Dental', 'Sample Dental|1 Sample Road', 'https://maps.example/?cid=1', '', ...Array.from({ length: 5000 }, (_, i) => 'Demo Salon ' + i)];
  const codes = keys.map(findCode); for (const c of codes) assert.match(c, /^[0-9a-z]{1,11}$/);
  assert.equal(new Set(codes).size, keys.length); assert.equal(findCode(keys[0]), codes[0]);
  const job = findJob(row()); assert.equal(job.key, 'maps/Sample Dental'); assert.equal(job.id, 'find-' + codes[0]);
});
```

  The two older lines that spell out `find-maps/...` and `find-b` use `findCode`.

- [x] **Step 2: Run it.** `node --test test/leader-screen.test.mjs` fails: no `findCode`.
- [x] **Step 3: Write `findCode`** as a 53-bit hash (cyrb53) written in base 36. The browser's own SHA only works with a wait, and `findJob` can't wait. Two of the at most few hundred finds in the list getting the same code is not a real risk.
- [x] **Step 4: Run** the test, then change the papers.
- [x] **Step 5: Commit** "Give a find a short address without the business's name".

### Task 5: Try it like the owner would

On the practice app only (`npm run try`), by mouse and by keyboard:

- [x] Open each page and each tool's pages from the menu. The address and the tab are right, and the console has no errors
- [x] Reload on `/mailer/sent`, on a customer, on a job and on `/settings/brands`. The same thing opens
- [x] Ctrl and click, and the middle button, on a menu link, a row and a customer. A new tab with the same thing. Done by the reviewer in Chrome, because the browser pane opens no second tab
- [x] Back and Forward through a tool, a job and a customer. Back with a question open closes the question
- [x] Approve or finish a job: the next one opens, and Back doesn't return to the finished one. Undo brings it back
- [x] Half-fill a form, then click the menu link of the page you are on. The form stays
- [x] Old addresses: `/#leads`, `/#poster-week`, `/#mailer/sent`, `/#customers/<number>`. Then Back doesn't get stuck. `/#poster-week` only in the tests
- [x] Sign out, open `/settings/brands`, type a wrong password, then the right one. Brands opens. The same as a team member
- [x] `/old` opens, its own menu works, and "Back to" leads to Today
- [x] First-time setup on an empty database ends in `/setup`, and its four steps work
- [x] A phone width of 375 px: list, job, "Back to the list"
- [x] All tests, and `npm test`
- [x] One fresh reviewer reads the whole change with the design beside it

## After the merge

The live app gets this only after a restart, and the owner is asked for that. Bookmarks and the Windows shortcut keep working. The Claude app isn't touched by this step, but Socket's version changes, so it needs a full quit and start as after each restart.

## My calls

- After a wrong password the address bar shows `/api/login`, as today. The form still knows where you were going.
- A link to the page you are already on does nothing. Drawing it again would lose what was typed.
- Clicking a job puts nothing about the customer in the tab, only the tool's name.
