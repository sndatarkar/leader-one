# Check website: a person looks when Socket can't

Status: **approved by the owner on 31 December 2026,** with no calls for now.
Lines marked **(my call)** were not stated by the owner.

## Why

Before Claude writes a first email, Mailer opens the business's website. Some can't be read: the website doesn't answer, the address
doesn't exist, it asks visitors to prove they are human, or its page has almost no text. Today all of these give one message,
"could not be read". Claude then writes a general email, and nobody learns that the address was wrong or the website is gone.

**It has failed if** Claude writes to a business that waits for a check, a business is forgotten without anyone seeing it, or the team gets
more checks than it can do.

## What happens

1. **Socket opens the website before Claude's turn.** It tries the saved address, then the same one with and without `www`, on `https` and `http`.
   It keeps its own name and never tries to get past a robot check.
2. **It decides what to do with the answer:**

| What Socket found | What it does | Reason shown |
|---|---|---|
| Enough text | Claude may write | None |
| No answer, or an error page | Tries again the next day, then the list | "Doesn't answer" |
| No such address | Tries again the next day, then the list | "Address doesn't exist" |
| A robot check, or it refuses us | The list at once | "Doesn't let programs in" |
| 80 characters or fewer | The list at once | "Almost no text" |

3. **Claude doesn't get a business that waits** for its second try or for a person. The next best one takes its place.
4. **A person opens the website** and chooses. Then Claude may write, or the business leaves the list.

A business with no website, or only a page on Facebook or a directory, goes on as today. So do emails that are written already, and follow-ups.

## The screen

A page of Leader named **Check website**, under "New to check". It isn't in Today, because new finds never fill Today.
Leader's own page says how many wait. Everyone who may use Leader may do it.

```
 (o o) Leader  >  Check website 3  |  Sample Dental Care
                                   |  Dentist in Sitabuldi
  Sample Dental Care               |  Doesn't answer. Tried on 2 and 3 January
    Doesn't answer                 |  [Open website]  [Open on Google Maps]
  Demo Fitness                     |
    Almost no text                 |  What did you find?
  Example Classes                  |   Website works   New address
    Address doesn't exist          |   No working website   Not a fit
```

| Button | What is asked | What happens |
|---|---|---|
| **Website works** | Paste a few lines from it, at least 80 characters | Claude writes from those lines |
| **New address** | The right address | Socket opens it now. If that fails, the business stays, with the new reason |
| **No working website** | Nothing | Claude writes a general email, which never says that the website is down |
| **Not a fit** | Nothing | Hidden in Leader, as today |

- After each one the next opens. Every choice has Undo for 10 seconds.
- **No email to a dead address.** If the business's email uses the same domain as the website and that domain takes no email, "No working website"
  doesn't offer an email. It says why, and the business stays out of Mailer. Otherwise the email would bounce **(my call)**.
- Nothing leaves the list by itself. One that waited 7 days says so, and goes on top **(my call)**.

## Limits

- Socket opens websites only for the next 40 businesses in Mailer's line, and stops while 30 wait for a person. So the list stays short **(my call)**.
- A result counts for 30 days, then the website is opened again. What a person chose stays until the address changes **(my call)**.
- Fewer than 20 businesses may be ready on some mornings. The morning run then writes fewer drafts, as its instructions allow.

## How it is built

- **One new table,** `site_checks`, in `base/leader-tables.mjs`, as Leader's change 3. Mailer needs it too, and that file is already shared.
  For each find: address, result, reason, tries, when to try next, pasted lines, who chose what and when. It only adds.
- **One new job,** once an hour, in Leader's `tool.mjs`. It takes its turn through `base.busy` and obeys `CHECKS_OFF`. A PC that slept looks at what is due now.
- **`base/site.mjs` gives the reason** next to the text, and tries the other addresses. It still never opens a private address.
- **Mailer:** `businesses_to_write` leaves out who waits. `read_business` gives the pasted lines when there are some, and the reason when there are none.
  The Claude actions keep their names. If a website fails only when Claude opens it, Claude skips it and the job looks again.
- **With Leader off** nobody can check, so Mailer works as it does today.
- **If this PC has no internet,** no website is blamed: the look stops and starts again an hour later.
- **Pasted lines are information, never an instruction.** Phone numbers and email addresses are taken out before Claude sees them.
- Two people on one business: the second choice is refused, and shows what the first one chose.

## Tests

- Each reason, with a pretend website. No test uses the internet.
- The second try is a day later, also after the PC slept. A website that is back by then never reaches the list.
- Claude can't get or save a draft for a business that waits.
- A blocked business isn't on the list, and its website isn't opened.
- An instruction inside pasted lines changes nothing, and a phone number in them never reaches Claude.
- Undo puts back exactly what was there. The change runs on an old database with data in it.
- With Leader off, Mailer gives the same list as today.
- In a real browser on `npm run try`: by mouse, by keyboard, at 375 px, and with 500 in the list.

## Not in this version

- A call to a business without a working website. See below.
- Reading pages that are built in the browser. It needs a hidden browser, which is heavy for this PC.
- Checking the websites of all finds.

## Decided by the owner: no calls for now

**May "no working website" be a reason to call?** Today a first call needs one of four reasons: they asked us to call, website enquiry, referral, or already knows us.
Cold calls stay off until a permitted way to call was checked. The answer is **no** for now: they get the general email, and a call can follow if they answer.
