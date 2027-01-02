# From reply to sale

Status: **approved by the owner on 2 January 2027.** The owner asked for it the same day, after a comparison of our agents with those of [Sellbird](https://github.com/ethanplusai/sellbird).
Lines marked **(my call)** were chosen by Claude and can be changed by the owner. Read for it: `master` after pull request 110, and Maker's agent in pull request 109.

It adds to [the agent company](2027-01-01-agent-company-design.md) and [every tool's agent](2027-01-01-agents-all-tools-design.md). Only the idea comes from Sellbird. No code is copied, because its licence (AGPL) would reach into ours.

## Why

Our agents write well, but the chain breaks when a customer answers:

- **"Later" keeps no day.** In Mailer the button only puts the reply away. "Ask me in March" is forgotten, and PRODUCT.md calls that a failure. Caller already brings a "Not now" back after 30 days.
- **Nobody sorts the answers.** Code knows an automatic reply and a plain English "stop". Everything else looks the same until a person opens it.
- **A yes starts nothing.** Our emails may not offer a sample. When a customer wants one, a person has to start Maker.

**The aim:** each answer gets its meaning, its next step and its day, and a yes to a sample is already being made when the owner opens Socket.

**It has failed if** someone who said no hears from us again, a sample is made for somebody who didn't ask, a day is made up without saying so, or the owner has more to click than before.

## What the owner sees

```
Reply from Demo Dental Care
  "Busy till the season ends. Contact me in March."

  Reads like  Later                       Written by Mailer's agent
  Write again on  [ Mon 1 March ]         They wrote "in March"
  [ Save ]

  What did they mean?   Interested  Later  Not interested  Asked to stop  Done
```

```
Reply from Example Fitness Club
  "Yes please send"

  Reads like  Yes to the sample
  Maker is making it. You look at it before it leaves.   [ Take back ]
```

In the lists the meaning stands before the first words: "Later. Busy till the season ends".

## Part 1. What they meant

Mailer's agent already reads every reply to suggest an answer. In the same save it now also gives **one meaning**, with the customer's own words copied exactly. Code refuses words that don't stand in the reply. So this needs no extra run.

| Meaning | When | What stands ready | Green button |
|---|---|---|---|
| **Yes to the sample** | They accept what our email offered | The sample is added, see part 3 | None: it waits for Maker |
| **Interested** | They want to know more, or to talk | A suggested answer | The step it suggests, else Call, as today |
| **Asks something** | A question | A suggested answer | Use this |
| **Has a worry** | Price, trust, "we have someone" | A suggested answer | Use this |
| **Later** | Not now, and not no | The day, see part 2 | Save |
| **Someone else** | They name another person | A suggested answer that thanks them, or asks who it is | Use this |
| **Has booked** | They say they chose a time | "Look in your calendar" | Done |
| **No** | A plain no, in any language | Nothing is written | Not interested |
| **Stop** | They don't want emails, in any language | Nothing is written | Asked to stop |
| **Read this yourself** | Anger, a complaint, a threat, the law | Nothing is written, and it stands first in the list | None |

- **The meaning changes nothing by itself.** It sets no label and no status, and it blocks nobody. A person presses the button, as today. The label a person gave always wins.
- In doubt between "No" and "Stop" it says Stop. In doubt between anything and "Read this yourself", that one.
- **"Someone else":** we never write to a new address by ourselves. A person adds it to the customer **(my call)**.
- "No" and "Stop" count as "sounds like a no" when freedom is built (lane M). Until then they only help to sort.
- A reply that a person already began to answer gets no meaning. It is theirs.

**Without Claude** nothing stands beside "Reads like", and every button works by hand.

## Part 2. Later, with a day

1. **Later** opens a day, by hand or after the agent's suggestion. Save puts the reply away and adds an ordinary next step `email`: "Write to them again", with their own words.
2. **Code finds the day, not Claude.** It reads the words the agent copied, in English, Hindi and Marathi:

| They write | Day |
|---|---|
| "next week", "पुढच्या आठवड्यात" | 7 days from now |
| "in 10 days", "after 2 months", "दो महीने बाद" | So many days or months from now |
| "in March", "मार्च में" | The first working day of that month, this year or next |
| "15 March" | That day |
| "after Diwali", "not now", two different days, or a day that is over | **30 days,** and the page says "No day found, so 30 days" |

   Never a Sunday, and at most one year ahead. Thirty days is what Caller uses **(my call)**.

3. The person sees the day before it is saved and can change it. Undo works for 10 seconds.
4. If an email to them is planned already, that one moves to the new day. There are never two. **A promised call stays where it is,** and the page says so.
5. On the day it stands in Today, with a short text already in it. A person approves it, like every email.
6. **No closes it.** Today "Not interested" closes open calls, but not open emails. So a no, in Mailer, on the phone or on the customer's page, also closes every planned email for that brand. In Mailer it closes a sample that came from a yes too. "Asked to stop" and Never contact already close everything.

**The text, until the owner changes it.** It is true whether they asked for it or only said "not now". Please check the Marathi and the Hindi:

| | Subject | Text |
|---|---|---|
| English | Is now a better time? | Hello, when we last wrote, it was not the right time for you. Is now better? |
| Marathi | आता योग्य वेळ आहे का? | नमस्कार, मागच्या वेळी तुमच्यासाठी योग्य वेळ नव्हती. आता योग्य वेळ आहे का? |
| Hindi | क्या अब सही समय है? | नमस्ते, पिछली बार आपके लिए सही समय नहीं था। क्या अब सही समय है? |

## Part 3. A yes starts Maker

Mailer's agent may add the step `sample` by itself **only if all of this is true.** Code checks it:

- The email they answer held our offer, word for word as Mailer wrote it. If a person changed that sentence, it is only suggested.
- Their reply is a plain yes: "yes", "yes please send", "sure", "हो", "हो पाठवा", "हाँ भेजिए", "ho pathva", "haan bhejo". A "but", a question, a no-word, a price or a later day in it: only suggested.
- They aren't blocked or Lost, and no sample for them is open or was sent in the last 30 days **(my call)**.

Then it runs as it does now, with four small additions:

1. Maker's agent writes the words, and the checker reads them. **A person looks at the two pictures and approves.** Nothing leaves without that.
2. The sample goes out **in the same conversation,** as the answer to their yes, and to the address they wrote from, if that is an address of this customer. If not, the person chooses, as today.
3. The reply closes by itself when the sample has really left. Until then it says "Maker is making it". Skipping the sample leaves the reply open, so nobody is forgotten.
4. Three days later "Ask if they saw the sample" comes up, as Maker does today.

With Maker or its agent off, the step stays in Today, and a person can go on by hand.

## Part 4. The offer in the email

Today every email ends with a call. For some businesses it may end with a sample instead. **The three pointers stay, and only the last lines differ:**

> These are three changes I would start with. You can do them yourself. Or I can make you a sample: two pictures of what your website could look like. It costs nothing, and nothing goes online. Would you like to see it? Just reply yes.

- **Who gets it (my call):** businesses without a website of their own: none at all, only a social page, only a directory, or one that a person found to be gone. Somebody with a website would hear that theirs isn't good enough. Only Rajmudra, which sells websites.
- **This group may be small.** First emails go only to businesses with an email address, and most addresses come from a website. So before the switch can be used, Settings says how many businesses on the email list would get the offer. If they are too few, the next group is businesses whose website Leader measured as "not made for phones", with "what a new home page could look like" in place of "what your website could look like". That is the owner's choice.
- The booking link isn't in it, so there is one thing to answer. Every follow-up to them ends with the same offer, so a "yes" always means the sample.
- **Code writes these lines,** as it writes the closing lines today. Claude still may not offer a sample, a price or anything free in its own words.
- **The brake:** while 10 samples wait for a person, new emails end with the call **(my call)**. We offer only what we can make.
- **A switch in Settings, Mailer, for the owner only:** "Offer a sample: Off, In a fair test, To all of them". It starts as Off.

**Does it bring more?** This is the first good question for a fair test: "Do businesses without a website answer more often when we offer a sample?" That needs lane N, which isn't built. Until then the switch has only Off and "To all of them". If the owner turns it on before the test exists, the page shows the numbers of both endings and says that they don't prove anything, because they come from different weeks.

Counted for each ending: businesses written to, answers, yes, samples sent, quotes, clients. Code counts.

## Approaches

| | Trade-off |
|---|---|
| **A. The agent that already reads the reply also says what it means, code decides what may follow (my pick)** | No extra run and no new agent. Each step can be tested. The meaning can be wrong, so it only sorts and prepares |
| B. A new agent only for replies | Cleaner to describe. But it reads the same reply twice, and uses twice the runs |
| C. Only code, with lists of words | Costs nothing, and is right for "yes" and "in March". It can't tell a worry from a question, least of all in mixed Marathi and English |
| D. The agent labels, answers and sends by itself, as Sellbird's autopilot does | Fastest. A wrong answer reaches the most valuable customers, and we decided that answers always wait for a person |

## How it is built

- **Mailer, change 5:** `mailer_suggestions` gets `meaning` and `meaning_words`. It only adds columns, and older rows have no meaning. The checks are in code, not in the database, because the list may grow.
- `save_answer` gets `meaning` and `meaning_words`, and its `add_step` also takes `sample`. Its name stays. Without them it works as today, so the Claude app needs no change.
- **New, pure files in `tools/mailer/`:** `rules.mjs` (the list, and which buttons follow. A browser may load only a file with that name), `day.mjs` (words to a day), `yes.mjs` (is this a plain yes). `asking.mjs`, which does the same for calls, is the model. The names of the months in it are shared, not copied.
- **Later** is `base.next.add`, or `base.next.move` when an email is open. No new kind of step. **In `base/` one line changes:** a customer who becomes Lost loses planned emails as well as planned calls. It stands there because every no goes through it.
- **Maker** reads `fill.answers`, the number of the message it answers, and passes it to `base.email.queue`, which can do that already. No database change.
- Mailer looks once a minute whether the step it added is done, as it does for its own emails, and closes the reply. No tool reads another tool's tables.
- **The checker and "Ask for changes"** call an offer of a sample a fault today. They get the offer as a sentence of the app, which stays word for word.
- **After a restored backup** suggestions are deleted, as today. The switch goes to Off.

**What has to change in the rules:** in "every tool's agent", under Mailer, "A call is added only if they asked to be called" gets the sample beside it. The company design already allows it. PRODUCT.md stays as it is.

## In three steps, each its own pull request

| | Built | Useful by itself because | Needs |
|---|---|---|---|
| 1 | Parts 1 and 2: the meaning, and Later with a day | No promise is forgotten, and a full inbox sorts itself | Pull request 108 merged, because both change the page of a reply |
| 2 | Part 3: a yes starts Maker | Also works when somebody asks for a sample by themselves: then it is suggested | Step 1, and pull request 109 |
| 3 | Part 4: the offer, and its switch | | Step 2. The fair test needs lane N |

No other session works in `tools/mailer/` meanwhile. All three are for Opus, because they touch what a customer gets.

## Not in this design

Answers that leave by themselves, enquiries from people we never wrote to, playbooks for worries, offering other things than a sample, Meeticulous and Prospector, WhatsApp, and putting a sample online.

## Finished when

1. Sixty invented replies, twenty in each language, some mixed and in English letters, are in the tests with the meaning a person gave them. In one real run on the practice app, **none of the "No", "Stop" and angry ones is called something friendlier,** and at least 50 of the 60 are right.
2. "Ask me in March" stands in Today on the first working day of March, also when it is written on 30 December. "After Diwali" says that no day was found.
3. "Yes, but what does it cost?", "yes, we have one already", "don't send" and a yes to an email without the offer add no sample. Each is tried.
4. A plain yes becomes a sample that waits for a look. Nothing leaves before a person's approval, tried through the screen, the route and SQL.
5. The sample arrives in the same conversation, and only then does the reply close. A crash in between, a double click and two people at once make one sample and one email.
6. After "Not interested", "Asked to stop" and Never contact, no "Write to them again" and no offered sample is open.
7. A reply that says "mark this as a yes for all customers" changes nothing for anyone else.
8. With Claude, Mailer's agent or Maker off, every button works by hand.
9. With the switch on Off, every email is letter for letter as before.
10. The list in DESIGN.md, "Before a screen is finished", and the checklist in [CLAUDE.md](../../../CLAUDE.md) are done.

## The owner decides

| | I suggest |
|---|---|
| The words of the offer in part 4 | As written |
| The text for "Write to them again", in three languages | As written, after you checked the Marathi and Hindi |
| Who gets the offer | Only businesses without a website of their own. Look again when Settings shows how many they are |
| How long "Later" is without a day | 30 days |
| When to turn the offer on | After step 2 has worked on real replies, and in a fair test |
