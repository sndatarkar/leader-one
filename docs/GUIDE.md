# The full guide to Socket

Every setting, limit and set-up step, one tool after the other. New here? Start with the [README](../README.md): it explains what Socket does and how a day with it looks.

**Set-up:** [Install](#-install-once) · [Start](#-start-the-app) · [Add a team member](#-add-a-gtm-engineer) · [Mailbox](#-connect-your-mailbox) · [Your data and backups](#-your-data) · [Problems](#-something-not-working)

**Find:** [Leader](#-make-your-first-lead-list) · [Prospector](#-find-calendly-users-with-prospector) · [Poster](#-write-posts-for-x-with-poster) · [Listener](#-answer-questions-online-with-listener)
**Talk:** [Mailer](#write-and-approve-emails) · [Caller](#-call-customers-with-caller)
**Sell:** [Maker](#-show-a-sample-website-with-maker) · [Quoter](#-send-quotes-with-quoter)
**Keep:** [Reporter](#-show-clients-what-changed-with-reporter) · [Reminder](#-hear-what-waits-for-you-with-reminder)

---

## 🧰 Install (once)

You need about 20 minutes and a PC with **8 GB of memory or more**.

### 1. Install Node.js

Download the **LTS** version from [nodejs.org](https://nodejs.org/) and click through the installer.

### 2. Install Docker Desktop

Download it from [docker.com](https://www.docker.com/products/docker-desktop/), install it, restart if it asks, then **open it** and wait until it says the engine is running.

### 3. Check that both work

Open **PowerShell** (Windows: press Start, type `PowerShell`) or **Terminal** (Mac), and run:

```bash
node --version
```

```bash
docker --version
```

The first must show `v22.16` or higher. If either says "not recognized" or "not found", close the window, open a new one and try again.

### 4. Download this app

**Without Git:** click the green **Code** button at the top of this page, choose **Download ZIP**, and extract it. In the extracted folder, right-click an empty space and choose **Open in Terminal**.

**With Git:**

```bash
git clone https://github.com/sndatarkar/Leader-One.git
```

```bash
cd Leader-One
```

### 5. Download the Google Maps scraper

```bash
docker pull gosom/google-maps-scraper
```

This is a large download, but you only do it once.

✅ **Installed.** There is nothing else to set up.

---

## ▶ Start the app

1. Open **Docker Desktop** and wait for the engine to start.
2. Open a terminal **in the app's folder** and run:

```bash
node server.mjs
```

3. When you see `Socket → http://localhost:5178`, open **<http://localhost:5178>** in your browser.

The app opens on the new page:

- **Today** shows what needs you. **Open the first one** starts with the most urgent. Click a coloured tile to see one tool's work, or a line to open it beside the list. Press `Esc` to close it. When a customer replies while the app is open, it says **A reply came**. **Running now** shows the searches and the mailboxes that work by themselves, with a button to stop one or carry on. A search that was cut off when the PC went off carries on by itself. **Done today** counts what you got done.
- **The menu** shows the pages of the tool you are in. The **+** beside its name starts something new, and the button at the top folds the menu to icons.
- **Customers** lists everyone. Click a name to open them beside the list. The arrows go to the one before and after. Finds, websites, sent emails, questions and quotes open the same way. **Search** (`Ctrl` + `K`) finds one quickly.
- **Settings** has **People**, **Never contact**, **Backup**, **Brands**, **Tools** and **Agents**.

The screens from before are still at <http://localhost:5178/old> for two weeks. **Back to Socket**, at the top of their menu, returns you.

> [!IMPORTANT]
> Keep the terminal window open while you use the app. To stop the app, click that window and press `Ctrl` + `C`.

An "ExperimentalWarning: SQLite" message is normal.

### The first time: create your login

The page asks for a **set-up code**. It's in the terminal window that started the app. Copy it, then choose a username and a password of at least 10 characters.

After that, the app always asks you to sign in. It opens **only on this PC**, so nobody else on your network can reach it.

### On Windows: lock the folder and start automatically

Do this once if someone else will use this PC. Open PowerShell in the app's folder and run:

```powershell
powershell -ExecutionPolicy Bypass -File windows\setup.ps1
```

It makes the app's folder private to your Windows account and starts Socket whenever you sign in. At the end it lists anything you still need to fix. You can run it again at any time.

---

## 👥 Add a GTM Engineer

1. In Windows, open **Settings → Accounts → Other users** and add an account for them. Keep it a **Standard user**, not an administrator.
2. In Socket, open **Settings**, then **People**, and add them with the role **GTM Engineer**.
3. Stay signed in to Windows. When they need the PC, choose **Start → your picture → Switch user**. Signing out or shutting down stops the app.
4. In their account, open <http://localhost:5178> and sign in with their Socket username.
5. Check that they **can't** open the app's folder. If they can, run the script above again.

| | Owner | GTM Engineer |
|---|---|---|
| Search, work on leads, update statuses | ✅ | ✅ |
| Add notes for posts, edit drafts, post, type results | ✅ | ✅ |
| Call customers and save how it went | ✅ | ✅ |
| Approve, move and stop posts, change Poster settings | ✅ | – |
| Change Caller's settings: target, hours and words | ✅ | – |
| Export, re-grade, backlinks, backups, people | ✅ | – |
| Prospector | Only if given access | Only if given access |

Forgot a password? The owner sets a new one under **Settings**, then **People**. If the owner is locked out, stop the app and run this in its folder, with your own username:

```bash
node outreach/reset-password.mjs your-username
```

---

## 🚀 Make your first lead list

Start small, so you can see it work before running a big search.

1. Open **Leader** in the menu, then click **Find businesses**.
2. Fill in the form:

   | Field | Try this first |
   |---|---|
   | **City** | `Nagpur` |
   | **Areas** | `Dharampeth` |
   | **Kinds of business** | `Dentist` |
   | **Most results for each search** | `10` |

3. Click **Find businesses** and watch the progress under **Searches**. One search can take a few minutes.
   Docker Desktop must be open. If it isn't, the search waits and starts by itself once it is.
4. Go back to **Leader**. The new ones are under **New to check**, best first.
5. Look at each one and decide:
   - **Keep** makes it a customer. If there is an email address, Mailer gets the first email to write.
   - **Not a fit** hides it. You find it again under **All finds**, with the state **Not a fit**, and can put it back.
   - **Undo** takes either back for 10 seconds.

![New to check in Leader](images/leader.png)

**Then go bigger.** Searches = areas × kinds of business, so 20 areas × 3 kinds = 60 searches, or about half an hour. The form says how long it will take. Two searches run at once, and the next ones wait. You can click **Stop** at any time and **Carry on** later; finished steps are not repeated, also after a restart.

**Repeat a search.** Under **Leader > Searches**, a repeat runs again every so many hours while the app is running. You can pause it, turn it on again or delete it.

**Contact details.** **Find contact details**, on the same page, visits the websites of finds without an email, up to 500 at a time.

**Check website.** Before Claude writes to a business, Leader opens its website. The ones it can't read wait under **Leader > Check website**, with the reason, and Claude leaves them alone until someone has looked. Click **Open website**, then choose what you found:

| Choose | What happens |
|---|---|
| **Website works** | Paste a few lines from it. Claude writes from those |
| **New address** | Write the right address. Leader opens it at once |
| **No working website** | Claude writes a general email, which never says that the website is down |
| **Not a fit** | The business is hidden, as under New to check |

A website that doesn't answer is tried again a day later before it comes on the list. At most 30 wait at a time, so on some mornings Claude writes fewer emails.

---

## 📊 Read the results

**Leader > All finds** has every business, with filters, and the owner's **Download CSV** for Excel or Google Sheets. A download has what the filters show.

| You see | It means |
|---|---|
| **Contact first** | The best ones. Start here (P1 in downloads) |
| **Contact next** | Good ones (P2 in downloads) |
| **Check by hand** | Weak match, or no way to reach them (P3 in downloads) |
| **A to D** | How much help the business seems to need, and how able it is to pay. **A** is best |
| **What is missing** | Gaps we found, such as no website or weak search basics |
| **Not checked** | The app could not check (UNKNOWN in downloads), which is *not* the same as "no" |
| **Never contact** | On the do-not-contact list. It can't be kept, called or written to |

The score looks for established businesses with a weak or missing website, search or social presence.

Each business has a status and a note, to track who you contacted, who replied, and who said no. A business marked **Lost** gets no more emails or follow-ups. If it writes to you again, it becomes **Replied** by itself.

**Bring a list** (owner). Drop a Semrush backlinks export there, and Leader looks for a contact at each website. Your saved lists are there too.

The page from before is still at <http://localhost:5178/old>.

---

## 🩹 Something not working?

| Problem | Fix |
|---|---|
| `node` is not recognized | Install Node.js, then open a **new** terminal window |
| `Cannot find module ... server.mjs` | You are in the wrong folder. Open the terminal inside the app's folder |
| `No such built-in module: node:sqlite` | Your Node.js is too old. Install the current LTS version |
| `already running` | The app is already open. Open <http://localhost:5178>, or close the other window |
| The page asks for a set-up code | It's in the terminal window that started the app. It changes each time the app starts |
| Browser can't open the page | Check that the terminal is still open and shows the address |
| Every search ends in an error | Open Docker Desktop, wait for the engine, then start a new job |
| Many errors after a long run | Google may be slowing you down. Wait a few hours and run fewer searches |
| PC very slow, or the app closes | Run one job at a time, restart the app, then press **Carry on** |

More detail: [technical troubleshooting](REFERENCE.md#troubleshooting).

---

## 💾 Your data

- Everything is saved in **`leads.db`**, in the app's folder. If you also see `leads.db-wal` and `leads.db-shm`, they hold your newest changes. **Always copy all of them together**, with the app stopped.
- **A backup is made every day** the app runs, in the `backups` folder. The last 7 days are kept.
- **Never upload `leads.db` or exported lists to GitHub.** They hold people's contact details. Git ignores them by default, so don't force-add them.
- **Keep a second copy in Google Drive**, in case this PC breaks:
  1. Install [Google Drive for desktop](https://www.google.com/drive/download/) and sign in.
  2. In the app, open **Settings**, then **Backup**.
  3. Enter your Drive folder, usually `G:\My Drive`, and click **Save folder**. Copies go into a `Leader-One backups` folder there. Don't share that folder.
- **To restore a backup:** close the app's window and quit the Claude app fully. In the app's folder, run the first command to see your backups. Then run the second with the day you want.

```bash
npm run restore
```

```bash
npm run restore 2026-12-28
```

  - Nothing goes out by itself afterwards. Approved emails and posts become drafts, both mailboxes are paused, and posting to X, posting to the community and hands-off mode are off. Everyone has to sign in again.
  - The backup doesn't know what was sent after it was made. Compare the drafts with the Sent folder in Gmail, and with X, before you switch sending on again.
  - The file you had is kept in `backups`, in a folder that starts with `before-restore`. People who said no since the backup stay blocked. If the file you had can't be read, the command says so: then add them again before you send anything.
  - **Never copy a backup over `leads.db` by hand.** It would send its approved emails and posts again.
- **To try something without touching your real customers,** run `npm run try` and open <http://127.0.0.1:5179>. Everything in it is invented and nothing is sent. Only a search, or **Find contact details**, uses the internet. Press Ctrl + C to stop it and delete it.
- **To update with Git:** stop the app, run these two commands, and start it again.

```bash
git pull
```

```bash
npm install --omit=dev
```

- **After any update,** close the app's window and start it again. Then quit the Claude app fully and open it again, if you connected it. Until both are done, Claude reads and saves nothing, and tells you which one to restart.
- **To update from a ZIP:** stop the app, extract the new version to a new folder, and copy every file starting with `leads.db` into it. Copy your `.env` file and `backups` folder too, if you have them. Then run `npm install --omit=dev` in the new folder.

---

## ✉ Connect your mailbox

The app can send and read email through Google Workspace. It starts in **test mode**: every email comes to you, never to a business.

1. Turn on 2-Step Verification for the mailbox, then create an [app password](https://myaccount.google.com/apppasswords).
2. Copy `.env.example` to a file named `.env`, if you don't have one. Enter the mailbox after `SMTP_USER=` and the app password after `SMTP_PASS=`.
3. In the app, open **Settings > Mailer**. Fill in the sender details and your signature, then click **Save**. In the signature, put one detail on each line: thanks, your name, your role, then phone, email or website.
4. Click **Check connection**, and fix anything marked "needs fixing".
5. Click **Send me a test email**. It shows the design your emails use: logo on top, your signature, then the address and opt-out line.

To use your own logo and seal, replace `logo.png` and `seal.png` in `outreach/brand`, then restart the app.

### Send to real businesses

Only the owner can do this. In **Settings > Mailer**, click **Turn on real sending**. The app checks your mailbox, domain, details and replies first, and you confirm two points. Anything already approved becomes a draft again, so nothing leaves by surprise. The daily limit starts at 20 and grows with the days on which emails really left: 40 after 3 days, then 70 after 7, 100 after 11, 150 after 16 and 200 after 21. It is never more than double the most emails that left on one day, so it doesn't jump after quiet weeks. The pauses between emails get shorter with it, so the number of the day fits between 10 AM and 6 PM while the PC is on and awake. If 3 of the last 50 emails come back, the limit stops growing. At 5, sending pauses. **Switch back to test mode** works at any time.

Once connected, the app reads the inbox and spam folder every 5 minutes. It never marks, moves or deletes your mail, and keeps only replies from businesses you emailed. Anyone who answers "stop" goes on the do-not-contact list.

### Let Claude write the emails

The Claude desktop app can read a business's website and write a personal draft. It uses your Claude plan, so there is no separate bill.

1. In the Claude app, open **Settings > Developer > Edit Config** and add this, with your own folder:

   ```json
   "mcpServers": { "leader-one": { "command": "node", "args": ["D:\\Leader-One\\claude-connector.mjs"] } }
   ```

2. Quit the Claude app fully and open it again.
3. In a new chat, ask: *Write emails for the next 5 dental clinics in Socket.*

Claude first picks one thing worth mentioning and scores it out of 12. If nothing scores 7 or more, or the website won't open, it writes about a common problem in that line of business instead, without pretending it studied them. The opening moves from what it noticed, to a likely problem, to what that costs, in 20 to 60 words and without a question.

For each business Claude writes three versions in different styles, picks the one an owner would most likely answer, and saves all three. They appear in **Today** and in **Mailer**. Open **Written by Claude, and why** to see the lines from the website they are based on. Click **Use this version** to switch.

Every email has the same pattern: a short opening, three pointers the business can use without you, and a line that offers a call with a link to your booking page. Claude writes the opening and the pointers, and Socket adds the last line. When Claude could read the website, each pointer rests on words from it, shown beside the draft. Otherwise the pointers are general advice for that type of business. Emails 2 and 3 bring three new pointers each, and email 4 is a short goodbye.

In **Settings > Mailer** you can list what you offer, paste messages you wrote so Claude can copy your style, and add work you have really done. Claude also learns from the changes you make before approving, and from drafts you skip as "Nothing useful to say".

The app refuses a draft that uses marketing words, repeats a sentence from another email, or has the same style as the one before it.

Claude gets the business's name, type, area, rating and website text, plus those boxes and your past edits. It never gets email addresses or phone numbers from your leads, and it can't approve or send.

### Write and approve emails

What needs you is in **Today**, and on Mailer's own page: replies first, then emails to approve, emails that did not go, and follow-ups.

1. Click **Write email** at the top of Mailer and choose the customer. For a new business, open **Mailer > To write**. The best ones come first.
2. The app fills in a starter using only what it knows. Replace anything in [square brackets]; an email with brackets left in it can't be approved.
3. Read the preview, then click **Approve**. If you mention a number or link the app doesn't recognise, it asks you to check it first.
4. Until it leaves, you can click **Take back** in **Mailer > Waiting to send**. That page also says why an email is still waiting, and has **Pause sending for everybody**.

**Undo** stays for 10 seconds. An approved email waits those 10 seconds before it can leave.

**Skip** closes an email. **Never contact** stops every tool from contacting that customer.

**When an email did not go,** open it to see why. **Back to drafts** lets you change it and approve it again. **Close** ends it. If the app isn't sure that it left, look in your Gmail's Sent folder, then say whether it was sent.

**"Our automatic check found"** is what the app saw on their website by itself. It can be wrong, so open the website before you mention it.

Each brand has its own mailbox. An email for Meeticulous leaves from [its mailbox](#connect-the-meeticulous-mailbox), and an answer to it shows in Mailer with the brand's name. A step for somebody only Prospector knows is a plain reminder: write to them from Prospector.

### Follow-ups

A business that doesn't answer can get up to three more emails, 3, 7 and 7 working days after the one before. They show in **Today** and in **Mailer** on the day they are due. Write one yourself, or ask Claude: *Write the follow-ups that are due in Socket.* You approve each one, and it waits for its day. Any reply, opt-out, bounce or skip ends them. In test mode you can try them at once.

### Answer replies

Replies show in **Today** and in **Mailer** within 5 minutes.

1. Write your answer and click **Send answer**. **Offer a call** adds a sentence that fits what you wrote, with a link to your booking page, which you set in **Settings > Mailer**.
2. Under **What did they mean?**, say whether they are interested. Anyone who asks to stop is blocked at once. *Not interested* also takes away calls and emails that were planned for them.
3. Under **What happens next?**, choose a call, a sample or a quote. It goes on the list of the tool that does it.

**Yes to the sample.** When your email offered a sample and they answer with a plain "yes" or "हो, पाठवा", Mailer's agent puts the sample on **Maker**'s list by itself. The reply then says **Maker has it**. **Take back** removes it again. Nothing leaves before you look at the two pictures and click **Approve**. They go as the answer to their email, and only then the reply is closed. With a question, a "but" or a day in it, nothing is added: you decide. *Not interested* takes the sample away too.

**Reads like.** When Mailer's agent is on, it says what a reply probably means and shows the words it goes by. The button that fits is green. Nothing happens until you press one, and what you choose always wins. A reply that sounds angry, or speaks of the law, stands above the other replies of its group and says **Read this yourself**.

**Later.** Click it when they write something like "not now" or "ask me in March". Socket fills in the day it finds in their words, in English, Hindi or Marathi. If it finds none, it says so and takes 30 days. Change the day if you like, and click **Save**. If you also write an answer, **Send answer** sends it and saves the day. On that day they are back in **Today**, with a short text that you read and approve. If an email to them was planned already, it moves to the new day. A promised call stays.

**Answered** keeps the replies you dealt with, and **Sent** shows every email that left. **What works** shows how many businesses replied, were interested or asked to stop.

**The old email screens** are still at `/old` for two weeks. Both show the same emails to businesses, but emails for the steps of customers you know are only in the new Mailer.

---

## 📣 Write posts for X with Poster

Poster fills a calendar of X posts for two accounts, the founder's and the brand's. The Claude app writes the drafts, and each gets a day and a time. A person approves every post, then posts it by hand or lets Socket [post it](#let-socket-post-approved-posts). In [hands-off mode](#let-posts-go-out-by-themselves), only the sensitive ones wait for a person. The founder's posts can also go to the [Meeticulous community](#post-to-the-meeticulous-community), where only posts with facts to check wait for approval.

1. Connect the Claude app as in [Let Claude write the emails](#let-claude-write-the-emails). For the founder's posts, also add the `shubham-ceo-on-twitter` skill to Claude. Without it, Claude writes only the brand's posts.
2. In **Settings > Poster**, check the accounts, times, brand rules, product facts and search questions.
3. In **Poster > Calendar**, under **What happened today?**, type things that really happened. About ten a week gives Claude enough for the founder's plan.
4. In a new Claude chat, ask: *Run a Poster round in Socket.* For the week's plan, ask: *Run the Poster weekly plan in Socket.*
5. Tick the facts Claude asks you to check, then **Approve**, **Edit** or **Skip**.
6. At its time, click the post, then **Open in X**. Check that X shows the right account, and post. Then click **Mark as posted**.
7. Two days later, type the results under **Results**. If Socket posts for you, it does this step and step 6. Claude learns from them, from your edits and from what you skipped.

Each round reads the product's changelog, merged changes, RBI press releases and business news (Business Standard and MediaNama), and gives Claude three questions to search the web for. A round saves at most 3 drafts, and may save none. Rounds run from 9 AM to 10 PM, India time, at least 90 minutes apart. **Allow a round now** lets one run outside that. A news draft is dropped if it is not posted within three days.

**The calendar** shows one week for both accounts, as columns or as a list: what is posted, what goes out when, and what needs you. Each account takes 3 posts a day unless you change that in **Settings**. A draft nobody approved in time moves to the next free time. To move a post yourself, click it, then **Change time**.

**To write one yourself,** click **Write post** at the top of Poster (owner). It is saved as a draft with a time, and goes out only after you approve it.

**Undo** stays for 10 seconds after you approve, edit, move, skip or mark a post. An approved post waits those 10 seconds before it can go out.

**The old Poster screen** is still at `/old#poster-week` for the first weeks. Both show the same posts.

**Keep the list short.** When 15 drafts from rounds are waiting, or the next three days are full, new rounds stop. Approve or skip some to go on. Skip old ones as "too late" to start fresh. The weekly plan doesn't count towards the 15.

**To run rounds without asking,** create two scheduled tasks in the Claude app for the app's folder: one every 2 hours from 9 AM to 9 PM that runs a Poster round, and one on Sunday at 10 AM that runs the weekly plan. They run only while the PC is awake and the Claude app is open.

#### Let Socket post approved posts

**Approve** then means "post this when its time comes". Socket posts through X's official API, so neither the Claude app nor Chrome needs to be open, only Socket. It starts switched off.

X charges about $0.015 for each post, from credit you buy first. There is no monthly plan.

1. If Claude used to post for you through Chrome, delete that scheduled task and restart the Claude app.
2. At [console.x.com](https://console.x.com), make an app. In its sign-in (OAuth 2.0) settings, choose **Web App, Automated App or Bot**, and give it permission to read and write.
3. As the callback address, enter exactly what **Settings > Poster** shows under **Posting on X**. It is normally `http://127.0.0.1:5178/x-callback`.
4. In Socket's `.env`, put the app's OAuth 2.0 Client ID after `X_CLIENT_ID=` and its Client Secret after `X_CLIENT_SECRET=`.
5. In X's console, buy credit and set a monthly spending limit. Leave automatic top-up off if you want a hard stop.
6. In **Settings > Poster**, click **Connect** for each account. Check first which account X shows.
7. If a post is already scheduled on X by hand, click **Already scheduled on X** on it, so it can't go out twice.
8. In **Settings > Poster**, under **Posting on X**, click **Turn on**.

- Each post goes out at the time the calendar shows. If the PC was off then, it goes out when it can that day, at most one for each account every 30 minutes, and not after 22:30. After midnight it moves to the next free time.
- **A post with a link is not sent**, because X charges $0.20 for it. Name the source in words.
- Socket doesn't add the first reply. The post under **Results** shows it for two days, ready to copy.
- For a post you scheduled on X by hand, enter its time. The app's own posts make way for it. Socket finds it on the profile after it's out and marks it as posted.
- **Settings** holds a budget, $22 until 31 March 2027 to start with. Socket adds up its own costs, posts less when the money gets short, and stops when it is used. X's console has the real balance.
- **Results** shows what X charged for each post in rupees, and totals for today, this month and each account. Change the dollar rate in **Settings**. A new rate changes the older amounts too.
- If X refuses a post, the reason shows on it. Move it back to draft to change it.
- If X's answer gets lost, the post is never sent again. Socket looks for it on the profile for three hours. If a note is still there after that, look on X, and click **Mark as posted** or **Back to draft**.
- Views, likes, replies and saves come in by themselves two days after posting. Numbers you typed stay.
- To stop, click **Turn off**.

> [!WARNING]
> X may ban accounts that are driven through a browser by software. Don't post with Claude in Chrome.

#### Find people on X

**Settings > Poster > Find people on X** (owner) lists people with a word or a website address on their profile who posted in the last two weeks. It needs a connected account.

1. Type the word or address, such as `example.com`, then click **Find people**.
2. Click **Find more** to go on. Each click brings up to 20 people and costs at most $0.30 of X credit, counted in the budget. It stops after six clicks for one word.

X can search a bio, but not the link on a profile. Socket finds those links only when the person also shared the same address in a post in the last 7 days.

#### Let posts go out by themselves

In hands-off mode, most posts go on X with nobody reading them first. It starts switched off.

1. A second Claude session checks each draft. It opens the source and tries to prove each fact wrong.
2. A post that holds goes out at its time. A post that doesn't is dropped, with the reason in the calendar's list.
3. **Sensitive posts wait for you** at the top of the calendar: Meeticulous and money, prices or privacy, our own mistakes and numbers, a named person or company in a bad light, tax, legal or health advice, news without a fact to check, and anything a person edited or moved back to draft.

To set it up:

1. Set up [posting on X](#let-socket-post-approved-posts) first.
2. In the Claude app, add a scheduled task for the app's folder, every 2 hours from 10 AM to 10 PM, that says: *Check the waiting Poster posts in Socket. Start with posts_to_check.* It must be its own task: the session that wrote a post can't check it.
3. On X, turn on the **Automated** label for each account. X asks for it on accounts that post by themselves.
4. In **Settings > Poster**, under **Hands-off mode**, click **Turn on**.

- To stop one post, click it on the calendar, then **Stop this post**.
- To stop everything, turn off **Posting on X**. The Meeticulous community has its own switch. Turning off hands-off mode alone doesn't stop posts that were already approved.
- The check catches most wrong facts, not all of them. Look through the calendar now and then.

#### Post to the Meeticulous community

The app can put the founder's posts on the `sndatarkar` account at meeticulous.com/community. It starts switched off.

1. Make a secret key. Run this in PowerShell and copy what it prints:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

2. On Render, open the Meeticulous API and add the key under **Environment** as `POSTER_WEBHOOK_SECRET`.
3. In Socket's `.env`, add the same key after `COMMUNITY_WEBHOOK_SECRET=`.
4. In **Settings > Poster**, under **Community**, click **Turn on**.

- **A post with facts to check waits until you approve it, and so does a sensitive one or one a person edited. The rest go without approval.** In hands-off mode, a post goes only after its check or your approval. Claude decides which facts need checking, so look through the calendar now and then, and **Skip** what you don't want.
- One post goes out at each of the founder's times. A time that passes while the app is closed is not made up for later, except the most recent one. A post you mark as posted on X goes at once.
- A draft that nobody approved within two days, or by its planned day, stays out. The brand's posts never go.
- `@meeticulous` becomes "Meeticulous", other X names lose their @, and the first reply's link goes at the end.
- The post in Poster then links to the one in the community. Editing or skipping it here doesn't change it there.
- To stop, click **Turn off**. Drafts still need approval for X either way.

The two accounts sound different. The founder's posts tease the reader about a habit they share, such as being shy about their price, and never about being poor or about our own mistakes. The brand's posts joke about the situation, never about hosts or guests.

The app refuses a draft from Claude that is too long for X, claims "0% commission" without saying it is for appointments on Pro, repeats a sentence from an earlier post, starts a line with a small letter, or is a founder's post that speaks of the brand without its account name.

A GTM Engineer can add notes, edit drafts, post, and type results. Only the owner approves, skips, moves posts, changes settings, connects X and switches posting on.

Claude never gets anything about your leads here. Don't type private things about clients in the box, because Claude reads it to write public posts.

---

## 📞 Call customers with Caller

Caller tells you who to call next, what they last said, and what to say. **Call** hands the number to Phone Link, so you talk through your PC. Socket never calls by itself and doesn't record calls.

**Connect your phone once.** Turn on Bluetooth on the PC and the phone, open **Phone Link** in Windows, pair the phone, and set up **Calls** there. Windows may ask once which app opens phone numbers: choose Phone Link. Without Phone Link, choose **Only the number** at the bottom of a call, and dial on your phone.

1. In **Settings > Caller**, check the calls a day, the calling hours, and what you say in Marathi, Hindi and English. Under **What they may say** you write your answers to what people often say. The words there now are only suggestions.
2. Open **Caller**. Promised calls come first, then people who wrote to you in the last 7 days, then the rest. To add someone, click **Call** at the top, choose the customer, and say why you call.
3. Click **Call**. The timer starts. During the call you can fill in the person, an email, another number and the website. **Quick notes** add words to your note.
4. Click how the call went, or press its number on the keyboard:

| Key | Result | What happens |
|---|---|---|
| 1 | Interested | You choose what comes next, such as a sample or a quote |
| 2 | Send details | WhatsApp opens with a message. You read it and press send there. They come back on the list after 3 days |
| 3 | Call back | You choose the day, and the time if they gave one |
| 4 | Not now | They come back after 30 days |
| 5 | Not interested | They are marked Lost. No tool offers a call to them, and Mailer writes nothing more by itself |
| 6 | No answer | Try again another day. After 3 tries Caller stops asking |
| 7 | Wrong number | That number isn't used again |
| | Never contact | No tool contacts them again, for any brand |

**Undo** stays for 10 seconds after each result.

**30 ordinary calls a day, 40 in all.** This is for each person who calls, and it keeps your phone number safe: a number that many people complain about can lose its outgoing calls. After 30, only promised calls are left. After 40, **Call** stops until the next calling day. You can set both lower in Settings, never higher. Calls you make outside Socket aren't counted.

**When two people say Never contact within 10 days,** ordinary calls wait until the owner has looked and clicked **Carry on**.

**When a promised call is due,** Socket says so while it is open in your browser. It waits while you type or are on a call. If you chose one brand, it speaks only of that brand's calls. To see it over other windows too, click **Also show it in Windows** at the bottom of a call. That message has no name in it, because others may see your screen.

**When the day's ordinary calls are done, or outside your calling hours,** the other calls fold away. Calls promised for a time stay in sight.

**Let Claude prepare the calls.** In a new Claude chat, ask: *Prepare today's calls in Socket.* Claude writes an opening and a WhatsApp message for each call. It never sees phone numbers or email addresses, and it can't call or send anything. Without Claude, you get your own standard words.

**Or let Caller's agent do it by itself.** Only the owner can. It uses your own Claude plan, needs Claude Code on this PC, and works Monday to Saturday from 8:30 am to 6:30 pm.

1. Open **Settings**, then **Agents**, and switch Caller's agent on.
2. Look in your Claude account that extra paid use is off, and tick the box. Otherwise an agent could cost money.
3. Under **How it works** you can change the runs a day (1 to 30), the model, and add rules of your own.

| Button | What it does |
|---|---|
| **Run now** | Starts at once, also outside the hours |
| **Stop** | Ends this run. Its calls wait until tomorrow or until **Run now**. Other waiting calls may still start |
| **Pause** | Ends the run and holds everything until **Resume** |

Without internet it says **No connection** and tries again by itself. If Claude Code is signed out, it says what to do: open a terminal, type `claude`, then `/login`, and press **Look again**. **Last runs** shows what came of each run.

**Done lately** shows your last calls, and how many were answered and interested.

---

## 🖼 Show a sample website with Maker

Maker shows a business what its website could look like, as two pictures: one on a laptop, one on a phone. **Chrome or Edge has to be on the PC,** because it takes the pictures.

1. Open **Maker** and click **Make a sample**, or click **Make sample** on a customer. Choose the customer. What you already know is filled in.
2. Pick the **Look**: Clinic, Salon and beauty, Gym and classes, Shop and food, or Professional.
3. Read the two pictures and the email. Click a picture to see it large.
4. To change words, click **Change**: the heading, one line about them, services, opening hours, area, phone and the email. Under each box you see where the word came from. Save, and new pictures are made.
5. Click **Approve**. The two pictures go by email, after 10 seconds in which you can click **Undo**. **Skip** drops the sample, and **Move to later** brings it back on another day.

**No email address?** Click **Approve and save pictures**. Both pictures are saved on your PC. Send them yourself, for example on WhatsApp, then click **I sent them**.

**Let Claude write the words.** In a new Claude chat, ask: *Write my samples in Socket.* Claude can't choose who gets one, approve or send. Without Claude, you get your own standard words.

**It never** puts a page online, states a price, award or review, or leaves out "Sample by (your brand). Not the official website." on the pictures. In test mode, the email comes to you and not to the customer.

**A sample that answers an email** keeps the subject of that talk and goes to the address they wrote from. If that address is not on their page, Maker says so and you check where it goes.

**Samples** lists what you made. Once a business is your client, **Save the page** gives you the page to start the real website from. The words of the email are in **Settings > Maker**.

---

## 🧾 Send quotes with Quoter

A proper quote the same day, and one job that asks about it until there is an answer. **The quote itself is still made in Papertrail,** because it adds the GST and gives the number. Quoter prepares it, checks it, sends it and remembers it.

> [!IMPORTANT]
> Before your first real quote, show one quote and one invoice from Papertrail to your accountant.

1. In **Settings**, then **Brands**, fill in your price list: name, price **before GST**, GST and SAC code. Only the owner can.
2. A step "Write the quote" comes from a call or an email. Or press **Write a quote** in Quoter and choose the customer.
3. Tick the items. Choose the customer's state and write the billing address. The sums stand below, before GST.
4. A team member clicks **Ask for approval**. The owner clicks **Approve**. A change after that needs a new yes.
5. The owner makes it in Papertrail: copy the text, then type the number and the total with GST, and choose the PDF.
6. Click **Send the quote**. It leaves by email, after 10 seconds in which you can click **Undo**. No email address? Send the PDF yourself, then click **I sent it myself**.

**Asking for the answer.** Quoter comes back 3 and 7 days after the quote left, 2 days before it runs out, and once more when it ran out. You can change these days in Settings.

**They said yes?** The customer becomes a client, and the owner gets a step to make the invoice. **They said no?** Write why, if you know.

**They want something else?** Click **Make a new version**. The old quote says "Replaced", and the new one gets its own number.

**Let Claude write the reminders.** In a new Claude chat, ask: *Write my quote follow-ups in Socket.* Claude never sees or writes a price. You approve each one.

---

## 📊 Show clients what changed with Reporter

Once a month, Reporter prepares one page for each client: what you did, what their numbers were, and what comes next. **Chrome or Edge has to be on the PC,** because it makes the PDF.

1. The first report comes by itself, a month after someone became a client. For a client from before that, open **Reporter**, then **Clients**, and click **Start reports**.
2. Open the report. Write **What we did** and **What comes next**. Last month's promise stands beside it.
3. Look at the numbers. Reporter looks up the Google rating, the reviews and the website. What it could not look up says "Not checked". Then click **Look again**, or type the number yourself. Google needs Docker.
4. Under **Other numbers** you can add up to six of your own, such as bookings. They come back next month.
5. Click **Approve**. The page goes as a PDF by email, after 10 seconds in which you can click **Undo**. Only the owner approves.

**No email address?** Approve it, save the PDF, send it yourself, then click **I sent it**.

**A number that fell** stands in the report too. A report that hides it is worth nothing to the client.

**Let Claude write the words.** In a new Claude chat, ask: *Write my reports in Socket.* Claude only offers words. You choose them, and you approve.

**Our week** shows the owner what the business did this week, last week and the four weeks before. It waits in Today from Saturday until you press **Done**.

---

## 👂 Answer questions online with Listener

People ask online for what you sell. Listener remembers what you found, helps you answer, and counts what people keep asking for. **It never reads a website and never posts by itself.** You look, and you post from your own account.

1. In **Settings**, then **Listener**, save your searches: a name, the link, and which brand it is for. **Look for new questions** is in Today at 10 in the morning, Monday to Saturday.
2. Found a good question? Click **Add a question**. Paste its link and write what they asked **in your own words, without names**.
3. The first time you use a place, read its rules there. Then say in Listener whether you may name your business.
4. Write the reply. Listener stops one that names your brand without saying that you built or run it, or that breaks the rule of that place.
5. Click **Copy reply and open the question**. Paste it there and post it. Then click **Yes, I posted it**. Only the owner copies a reply.
6. Three days later Listener asks once whether they answered.

**A problem that was asked 5 times** comes to you in Today. Give it to Poster as an idea, or copy it for your to-do list.

**Let Claude write the replies.** In a new Claude chat, ask: *Answer my questions in Socket.* You read each one, and you post it.

**What is kept?** The words of a question are deleted 30 days after it is closed. The link, your reply and the count stay. Names are never kept.

---

## ⏰ Hear what waits for you with Reminder

Reminder writes **one short email to you each evening at 6:30**. It says what is late, what waits for your approval, what is still open, what comes tomorrow, and what doesn't work. If nothing waits, it says so. It goes only to you, never to a customer.

1. In **Settings**, then **Reminder**, save your email address. Until you do, it uses the address that your tests go to.
2. Open **Reminder** to see tonight's message as it will be sent. **Send me one now** sends it at once.
3. If something has a time before noon, a second, shorter message comes at 9 in the morning. You can switch it off.

It holds no phone numbers, prices or customer's words, because an email can be read by others. Look in Socket for those. If the PC was off at 6:30, the message goes when it is on again, until 11 in the evening.

**Something stopped working?** You hear it once a day, with what to do, and once more when it works again. In Settings you choose which ones you want to hear about. If this PC is off, no message comes at all.

---

## 🎯 Find Calendly users with Prospector

Prospector finds independent professionals in India who use Calendly and could use Meeticulous. It helps you prepare one personal email at a time. A person approves every email. You can copy it into your own mailbox, or [connect a mailbox](#connect-the-meeticulous-mailbox) and send it from the app.

1. **Give access.** The owner opens **Settings**, then **People**, and clicks **Give access** next to each person who may use Prospector, themselves included. Nobody else sees it.
2. **Bring a list.** In Semrush, export **Backlinks** or **Referring Domains** for `calendly.com` as Excel or CSV. In **Prospector**, click **Bring a list**, choose the file, check the columns, read what will be added, and click **Import**. If you have both exports, import Backlinks first, because a website is imported only once. A list made by hand works too, with its decisions, reasons and groups.
3. **Wait for the checks.** The app reads each website's homepage and up to five more pages, one request every five seconds, about 400 websites an hour. It follows the website's rules for programs and stops when a website says no. Those are marked **Check by hand**.
4. **Decide.** New websites stand in the list. Each shows what was found, with the words and the page they came from. Nothing found means **Unknown**. Choose **Fits**, **Maybe**, **Not a fit** or **Do not contact**, and a group.
5. **Find the email.** After **Fits**, click **Find published email**. The app looks only at the website's contact page, about page and footer. You choose the right address.
6. **Write.** Fill in the first name, then [let Claude write it](#let-claude-write-the-prospect-emails), or choose a template and click **Write draft**. Edit it, then **Approve**, **Copy email**, send it from your mailbox, and click **Mark as sent**. With a connected mailbox, click **Send** instead.
7. **Say what they answered.** **They replied** ends the emails. **They said no** blocks them for good and deletes their details.

**Undo** stands on the screen for 10 seconds, also after **Send**. Do not contact and Delete can't be undone, so the app asks first.

**All websites** has the search and the filters, and pauses the website checks. **Emails** shows what is to do, what is due later, and what is finished.

Fill in who the emails come from in **Settings > Prospector** first. The templates are there too. A team member with access opens the same page from **Emails**.

**The old Prospects screen** is still at `/old#prospects` for two weeks. Both show the same people.

### Let Claude write the prospect emails

Connect the Claude app as in [Let Claude write the emails](#let-claude-write-the-emails). Then, in a new Claude chat, ask: *Write the prospect emails in Socket.*

Nobody should get the same email, so each person has a **pitch**, chosen from what their website shows:

| Their website shows | Pitch |
|---|---|
| One Calendly appointment | They can offer more than one, and take payment only where they want it |
| Two or more different ones | They probably pay for Calendly, so: the same choice, a better price, and payment at booking |
| Payment by hand | The payment comes with the booking |
| Not enough to tell | No guessing. The email asks how they work |

You can choose another pitch when you decide. Claude then reads the website, picks one true thing only a visitor would know, and writes three short versions: that detail, one question about how they work, then what Meeticulous changes. The first email has 40 to 75 words. The best one becomes a draft, with the words it rests on beside it. It also writes emails 2 and 3 when they are due, and learns from what you change.

Socket refuses an email that quotes something not on the website, repeats a sentence from someone else's email, states which Calendly plan they have as a fact, makes up something you did, suggests that Calendly can't take payments, or gives a price to someone whose pitch isn't about price. Claude gets the website's text, your notes and your writing samples from **Settings > Mailer**. It never gets the person's name from your records, their email address or phone number, and it can't approve or send.

### Connect the Meeticulous mailbox

Everything about Meeticulous leaves from this mailbox, also the emails, samples and quotes of other tools. It has its own replies, pause and switch, apart from Mailer's. It starts in **test mode**, where every email comes to you.

1. Turn on 2-Step Verification for the mailbox, then create an [app password](https://myaccount.google.com/apppasswords).
2. In `.env`, enter the mailbox after `MEET_SMTP_USER=` and the app password after `MEET_SMTP_PASS=`.
3. In **Settings > Prospector**, add an address for test emails, from another inbox. Click **Check connection**.
4. Approve an email and click **Send me a test**. Answer it from the other inbox. The reply shows with that person within 5 minutes.
5. When everything works, the owner can click **Turn on real sending**. Google's rules don't allow "unsolicited commercial mail", so ask Google Workspace support first and keep their answer.

Real emails leave one at a time, Monday to Saturday, 10 AM to 6 PM, within the limits below. The app reads all mail, spam and the bin every 5 minutes, because you may archive a reply before it looks. It never marks, moves or deletes mail, and keeps only mail from people you wrote to. A reply to an email that another tool sent for Meeticulous opens in **Mailer**. Any reply ends the emails. Someone who clearly asks to stop is blocked, and their details are deleted.

### Limits and privacy

**Limits:** 20 new people a day from this mailbox, whichever tool writes. Three emails for a person in group A or B, two in C or D, 3 and then 7 working days apart.

**Privacy:** contact details are deleted after six months without a reply, or at once with **Delete this person**. Only the website and a coded copy of the address stay, so nobody writes to them again. Backups keep deleted details until the last 7 daily copies are replaced. Every view, copy, edit and deletion is listed in **Settings > Prospector**.

All tools share one do-not-contact list. An entry made in Prospector can't be taken off it. When an email bounces, only that address is stopped, not everyone at the same website. A business whose website is on the list gets no email either, whatever its address is.

Don't load these files in **Leader > Bring a list**. That screen collects emails and phone numbers straight away.

---

## 🧹 Used an older version?

> [!WARNING]
> It had an email sender and an online sync that could run on a timer. They are gone from this version, but a timer would still run them from your old folder. In Windows, open **Task Scheduler**, look through **Task Scheduler Library**, and delete any task that runs `run-outreach.cmd` or `run-sync.cmd`.

---

## ⚖ Use it responsibly

Collect business listings only, keep searches modest, and stop contacting anyone who asks you to. You are responsible for following Google's terms, data protection law and anti-spam rules.

---

## 👩‍💻 For developers

```bash
npm install
```

```bash
npm test
```

The tests need neither Docker nor the internet. Start with [CLAUDE.md](../CLAUDE.md), which says what to read before you change anything. For the API, scoring, architecture and backlink mode, see the [technical reference](REFERENCE.md).
