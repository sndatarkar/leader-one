<div align="center">

# Socket

**Find local businesses, write to them, call them, and turn them into clients. All in one place, on your own PC.**

[A day with Socket](#a-day-with-socket) · [The ten tools](#the-ten-tools) · [How to do things](#how-to-do-things) · [Working with Claude](#working-with-claude) · [Questions](#questions-people-ask) · [Set it up](#set-it-up)

![The Today page: what waits for you, one tile for each tool, and what was done today](docs/images/today.png)

<sub>All businesses in the pictures are invented.</sub>

</div>

---

## What is Socket?

Socket helps a small marketing team win local clients, such as clinics, gyms and coaching classes.

It finds businesses on Google Maps and shows which ones could use your help. Claude, an AI writing assistant, drafts a personal email to each one. You read it, change what you like, and approve it. When somebody answers, Socket helps you call them, show them a sample website, send a quote and report the results.

**Three things to know first:**

1. **You decide what a customer gets.** No email, sample, quote or report leaves before a person clicks **Approve**. Only posts, on X or in the Meeticulous community, can go out without that, and only if the owner switches it on.
2. **Everything you have to do is on one page,** called **Today**.
3. **Most mistakes can be undone.** After most clicks, **Undo** stays on the screen for 10 seconds.

## How a business becomes a client

| 1. Find | 2. Write | 3. Talk | 4. Show | 5. Quote | 6. Report |
|:---:|:---:|:---:|:---:|:---:|:---:|
| Businesses nearby | A personal email | Answer and call | A sample website | A price, and follow up | Every month |
| **Leader** | **Mailer** | **Mailer, Caller** | **Maker** | **Quoter** | **Reporter** |

**An example.** Leader finds *Sample Dental Care* in Sadar: 4.7 stars, no website. You click **Keep**. Claude drafts an email with three useful tips. You approve it. Two days later they answer "call me tomorrow". Caller puts the call on tomorrow's list, with what they said. They want to see something, so Maker prepares a sample website. They like it, Quoter sends the price, and they say yes. From then on, Reporter shows them each month what changed.

---

## A day with Socket

Open **<http://localhost:5178>** in your browser and sign in. It works only on the PC where Socket runs.

| When | What you do | About |
|---|---|---|
| **Morning** | Open **Today**. Start with **Late**, then answer the replies | 15 minutes |
| | Read what is under **Waiting for your approval**. Click **Approve**, change the words, or click **Skip** | 20 minutes |
| **Late morning** | Open **Caller** and make the day's calls. After each one, click how it went | 1 hour |
| **Afternoon** | Open **Leader**. Keep the good new businesses and hide the rest | 15 minutes |
| | Look at the websites under **Leader > Check website** | 5 minutes |
| **Evening** | Reminder emails the owner what is still open | Nothing to do |

The times are only a guide. After each job the next one opens by itself, so you don't have to go back to the list.

> [!TIP]
> Not sure where to start? Click **Open the first one** at the top of **Today**. It opens the most urgent job.

---

## The ten tools

Each tool does one job, and has its own colour and face.

| | Tool | What it does for you | You use it when |
|---|---|---|---|
| **Find** | **Leader** | Finds businesses on Google Maps, best ones first | You need new people to contact |
| | **Prospector** | Picks who to write to from a list you bring | You have a list of websites (you need access from the owner) |
| | **Poster** | Plans and drafts posts for X | You want to post regularly |
| | **Listener** | Keeps the questions people ask online, and helps you answer | Somebody asks for what you sell |
| **Talk** | **Mailer** | First emails, follow-ups and answers | Every day |
| | **Caller** | Tells you who to call, and what to say | Every day |
| **Sell** | **Maker** | Makes pictures of a sample website | They say "show me something" |
| | **Quoter** | Prepares a quote, and asks for the answer | They ask "how much?" |
| **Keep** | **Reporter** | One page a month that shows a client what changed | They are your client |
| | **Reminder** | One evening email to the owner about what still waits | It works by itself |

---

## How to do things

### Find new businesses

1. Open **Leader** and click **Find businesses**.
2. Fill in the city, the areas and the kinds of business. For a first try: `Nagpur`, `Dharampeth`, `Dentist`.
3. Click **Find businesses**. One search takes a few minutes, and you can do other work meanwhile.
4. Go back to **Leader**. The best ones stand on top. For each one:
   - **Keep** if you want them as a customer
   - **Not a fit** if not. It hides them, and you can bring them back.

![Leader: the list on the left, one business with its details on the right](docs/images/leader.png)

**What the score means.** A high score is a business that seems established and has something missing, such as a website. Those need you most.

**The new scores.** Under **Leader > New scores** the owner sees two scores for each business: one for Rajmudra and one for Meeticulous. They come from what each brand sells, how busy the business is, its reviews, its social media and how you can reach it. Compare them with the old grades, then click **Use the new scores**. From then on:

- each business has a label: Rajmudra, Meeticulous, **Both**, or no label. You can change it, and a new score never changes your choice
- a business shows every part of its scores, and what could not be checked
- you can filter by brand, by email and by the lowest score

**Go back to the old grades** is on the same page.

**What it changes in Mailer.** Claude then writes to businesses with the Rajmudra label, best score first, and to those you kept. It also gets better facts, such as "more reviews than most similar businesses nearby". Meeticulous gets its own list later.

**Only one brand writes at a time.** If Meeticulous wrote to a business, Rajmudra waits 30 days. If they answered Meeticulous, Claude leaves them alone, and only a person may start again.

**No email address?** If you find one yourself, add it on the page of the business. It then joins the list.

**"Not checked" is not "no".** It only means that Socket couldn't find out.

**Social media** on a business shows the accounts Leader found on its website. When a later search finds the same business again, Leader also brings its reviews, contact details and accounts up to date.

### Check a website that Socket couldn't read

Claude reads a business's website before it writes. Some websites are down, moved, or closed to programs. Those wait for you, and Claude doesn't write to them until you have looked.

1. Open **Leader > Check website** and click a business.
2. Click **Open website** and see what happens.
3. Say what you found:

| You found | Click |
|---|---|
| It opens fine | **Website works**, then paste a few lines from it |
| They have another address | **New address**, then type it |
| It really doesn't work | **No working website** |
| They are not for us | **Not a fit** |

![Check website: why it could not be read, and four answers](docs/images/check-website.png)

### Approve an email

1. Open the email in **Today** or in **Mailer**.
2. Read it as if you were the business owner. Is it true? Is it useful? Would you answer?
3. Change any words you like.
4. Click **Approve**. If you change your mind, click **Undo**, or **Take back** under **Mailer > Waiting to send**.

![Mailer: the email on the right, with Approve, Skip and Never contact](docs/images/mailer.png)

Approved emails don't all leave at once. They go one at a time, Monday to Saturday between 10 AM and 6 PM, with pauses. There is a daily limit that starts at 20 and grows slowly. This protects your mailbox: one that suddenly sends hundreds of emails ends up in spam.

If a business doesn't answer, Socket reminds you to follow up, at most three times. You approve each follow-up too.

### Answer somebody who replied

1. Open the reply in **Today**. New ones arrive within 5 minutes.
2. When Mailer's agent is on, **Reads like** says what it probably means, such as *Later* or *Has a worry*. It only helps: you decide.
3. Write your answer and click **Send answer**.
4. Under **What did they mean?**, say whether they are interested. **Later** asks for a day, and brings them back in **Today** on that day, with a short text ready.
5. Under **What happens next?**, choose a call, a sample website or a quote. It goes to the right tool by itself.

When somebody simply says yes to a sample that your email offered, Mailer's agent puts it on **Maker**'s list. You look at the pictures before they leave, as the answer to their email.

### Make a call

1. Open **Caller**. Calls you promised stand on top.
2. Read what they last said, and the words to open with.
3. Click **Call**. Your phone dials through Windows' **Phone Link**. You talk, not Socket.
4. Click how it went. Socket does the rest: a call back goes on the right day, and "No answer" comes back another day.

Claude can write the opening words by itself. The owner switches this on in **Settings**, then **Agents**. It never calls or sends anything.

![Caller: who to call, their number, and one button for each result](docs/images/caller.png)

### Show a sample website

Open **Maker**, click **Make a sample** and choose the customer. Socket makes two pictures, one on a laptop and one on a phone. Check the words, then click **Approve** to email them.

### Send a quote

Open **Quoter**, click **Write a quote**, choose the customer and tick the items. The owner approves it, makes the final PDF in Papertrail (it adds GST and the quote number) and sends it. Quoter then reminds you to ask for an answer.

### Report to a client

A month after somebody becomes a client, a report appears by itself. Write what you did and what comes next, and check the numbers. The owner approves it, and it goes out as a PDF.

---

## Working with Claude

Claude writes drafts and never sends them. Open a new chat in the Claude app and ask in plain words:

| You want | Say this |
|---|---|
| New emails | *Write emails for the next 5 dental clinics in Socket.* |
| Follow-ups | *Write the follow-ups that are due in Socket.* |
| Words for today's calls | *Prepare today's calls in Socket.* |
| Text for sample websites | *Write my samples in Socket.* |
| Reminders about quotes | *Write my quote follow-ups in Socket.* |
| Monthly reports | *Write my reports in Socket.* |
| Posts for X | *Run a Poster round in Socket.* |
| Answers to questions online | *Answer my questions in Socket.* |

**Claude never sees** your customers' phone numbers or email addresses, and it can't approve or send anything.

**It learns from you.** When you change a draft before approving it, the next ones get closer to your style. So change the words rather than skipping the draft.

**Always read before you approve.** Claude can be wrong about a business. If the email mentions something on their website, open the website and look.

---

## Four rules that protect us

1. **"Stop" means stop.** If somebody doesn't want to hear from us, click **Never contact**. No tool will reach them again.
2. **Never promise what isn't true.** No invented results, prices or customers.
3. **Don't copy customer lists out of Socket.** They hold people's contact details.
4. **Don't close the black window** on the PC where Socket runs. That stops Socket for everybody. Minimise it instead.

---

## Questions people ask

**I approved an email. Why hasn't it left?**
Look under **Mailer > Waiting to send**. It says why: outside sending hours, the daily limit, or sending is paused.

**Did a real customer get my test?**
Not in **test mode**. Then every email goes to the owner's test address. Socket starts that way, until the owner turns on real sending.

**The page doesn't open.**
Socket isn't running. On its PC, open Socket's folder, then `windows`, and double-click `start.cmd`. Or ask the owner.

**A search doesn't start.**
Docker Desktop, the program that does the Google Maps searches, has to be open. The search begins by itself once it is.

**Claude says that something must be restarted.**
Quit the Claude app completely and open it again. If it still says so, ask the owner to restart Socket.

**There are fewer drafts than usual today.**
Some businesses are probably waiting under **Leader > Check website**. Look at those first.

**I clicked the wrong thing.**
Click **Undo** within 10 seconds. After that, open the business and change it, or ask the owner.

**I can't approve a quote, a report or a post.**
Only the owner can. For a quote, a team member clicks **Ask for approval**.

More problems and their fixes are in the [full guide](docs/GUIDE.md#-something-not-working).

---

## Words you will meet

| Word | Meaning |
|---|---|
| **Find** | A business that Leader found and nobody has kept yet |
| **Customer** | Any business you keep in Socket, from the first contact on |
| **Client** | A customer who said yes to a quote |
| **Draft** | Something written that nobody has approved yet |
| **Follow-up** | A second, third or fourth email to somebody who didn't answer |
| **Test mode** | Emails go to the owner and not to customers |
| **Hands-off mode** | Checked posts go out on X without a person reading them. Off until the owner switches it on |
| **Brand** | One of the owner's businesses, with its own mailbox and style |

---

## Set it up

**Somebody has to do this once,** and it needs a little comfort with computers. You need a Windows, Mac or Linux PC with 8 GB of memory or more. The [full guide](docs/GUIDE.md) goes through it step by step:

1. [Install Socket](docs/GUIDE.md#-install-once) and [start it](docs/GUIDE.md#-start-the-app). About 20 minutes.
2. [Connect your mailbox](docs/GUIDE.md#-connect-your-mailbox). It begins in test mode.
3. [Connect Claude](docs/GUIDE.md#let-claude-write-the-emails), if you want it to write drafts.
4. [Add your team](docs/GUIDE.md#-add-a-gtm-engineer).
5. [Keep a second copy of your data](docs/GUIDE.md#-your-data).

**Want to look around first?** Run `npm run try` in Socket's folder and open <http://127.0.0.1:5179>. It is a practice copy with invented customers. It sends nothing.

**Every setting of every tool** is in the [full guide](docs/GUIDE.md) too.

<details>
<summary>For developers</summary>

Read [CLAUDE.md](CLAUDE.md) first. Then [PRODUCT.md](PRODUCT.md) (what it does), [ARCHITECTURE.md](ARCHITECTURE.md) (how it is built) and [DESIGN.md](DESIGN.md) (how it looks). The API and the scoring are in the [technical reference](docs/REFERENCE.md). Run the tests with `npm test`.

</details>

---

**Use it fairly.** Collect only business listings, keep searches modest, and stop when somebody asks you to. You are responsible for following Google's terms and the laws on data protection and spam.

Socket was called Leader-One before. Requests to Claude that still use that name keep working.
