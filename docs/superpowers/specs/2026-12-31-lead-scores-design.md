# Lead scores: one score for each brand, and a label

Status: **approved by the owner on 31 December 2026.** Lines marked **(my call)** were not stated by the owner.

## Why

Leader gives every find one grade, A to D. It mostly rewards having no website, and it is the same for every brand. So:

- A business with only an Instagram page counts as having a website, and a dead website scores low. For the customer both are no website.
- A website nobody could read looks like a bad find.
- The kind of business doesn't count, and nor do new reviews or bad reviews.
- The best grades often have no email address, because email addresses come from websites.
- A share button or tracking code can be saved as the business's own social account.
- The reasons on the screen belong to another, hidden score.

**The goal:** the owner sees who is likely to buy, for which brand, and why. Each brand gets its own email list, best first, and Claude gets better facts to write from.

**It has failed if** something not checked is counted as bad, two brands write to one business at the same time, a customer reads about their bad reviews, or nobody can see where a score came from.

## Decided by the owner

- No letters. A score out of 100, made of parts with different weights.
- A top score means **likely to buy (my call,** the owner was asked and didn't object).
- WhatsApp gives 2 points, phone and email 1.5 each.
- Two brands are served: Rajmudra and Meeticulous. Each find is labelled for one, both or neither, each brand scores it for its own business, and emailing gets a list for each.

## Approaches

| Way | Good | Bad |
|---|---|---|
| Repair today's grade | Smallest change | Still one opinion for two different brands |
| **Two scores that share most parts (chosen)** | Every point can be explained. Each brand judges its own need | More rules to keep right |
| Let a program learn the score from results | Could find patterns nobody thought of | There are no results to learn from yet, and it can't explain itself |

## The score

65 points are the same for every brand. 35 depend on what the brand sells. All steps are first guesses **(my call)**, kept together in one file.

### The same for every brand

| Part | Points | Steps |
|---|---|---|
| **Demand** | 20 | Its reviews against the middle one of the same kind in the same area. At least 3 times: 20. 2 times: 15. 0.8 times: 10. Half: 5. Less: 0 |
| **Activity: growth** | 10 | New reviews in 90 days. 10 or more: 10. 4 to 9: 7. 1 to 3: 4. None: 0 |
| **Activity: latest review** | 5 | Within 30 days: 5. 90 days: 3. 180 days: 1. Older: 0 |
| **Reputation: stars** | 8 | 4.5 and up: 8. 4.0 and up: 6. 3.5 and up: 3. Lower: 0 |
| **Reputation: bad reviews** | 7 | Share with 1 or 2 stars. Under 5%: 7. Under 10%: 5. Up to 20%: 2. More: 0 |
| **Social media** | 10 | Instagram 4. Facebook 2. YouTube, LinkedIn or X 1. A post in the last 30 days 3 |
| **Reach** | 5 | WhatsApp link 2, or 1 for a mobile number alone, shown as "Likely". Phone 1.5. Usable email 1.5 |

### What the brand sells

| Part | A brand that sells websites (Rajmudra) | A brand that sells booking (Meeticulous) |
|---|---|---|
| **Need**, 25 | None: 25. Only social media, only a directory, or dead: 22. A free builder: 15. Their own: its problems, at most 15 | Google says it takes appointments, and no online booking was found: 25. A kind that usually does, none found: 18. Another booking tool: 10. Doesn't take appointments: 0 |
| **Kind**, 10 | Any business customers look up: 10. Unclear: 5. A public place, such as a playground: 0 | Dentists, salons, skin, physio: 10. Clinics, gyms, coaching: 7. Accountants, lawyers: 5. Unclear: 3. Shops, restaurants: 1 |

Problems of their own website: not made for phones 5, weak Google basics 4, not secure 3, very little text 2, no details for search engines 1.

### Not checked

- **A part nobody could check is left out, not counted as 0.** The score is the points it got, out of the points that were checked, times 100.
  The screen always says how much was checked: "74, from 85 of 100 points".
- **Under 60 checked points there is no score,** only "Not enough known" **(my call)**.
- Not checked means: a website that couldn't be read, growth before there are two counts at least 30 days apart, reputation with fewer than 10 reviews, social media when we saw no website of theirs, and fewer than 5 similar businesses in the area and in the city.
- **Need for a booking brand,** when their website couldn't be read: not checked, unless Google itself shows a booking link.
- **The latest review** is the newest one Google showed us. It shows only a few, so an old date counts as old only when the review count didn't grow either. Otherwise it is not checked.
- **A post in the last 30 days** can't be checked yet. Those 3 points stay out until there is a permitted way.

## The label

| Scores | Label |
|---|---|
| One brand has 60 or more | That brand |
| Both have 60 or more | Both |
| Neither | No label |

- Shops and restaurants never get the booking brand's label.
- Anyone who may use Leader can change a label, with Undo for 10 seconds. A new score never overwrites a person's choice.
- The limit of 60 can be changed for each brand by the owner. Before it is used, the owner sees how many finds each list would get.

## The screen

```
 (o o) Leader > New to check   |  Sample Dental Care
                               |  Dentist in Sitabuldi       [Both v]
  Sample Dental Care    79 71  |
    Both                       |  Rajmudra 79, from 80 of 100 points
  Demo Kitchen          77  -  |   Need         25 of 25  No website on Google
    Rajmudra                   |   Demand       10 of 20  As many reviews as others nearby
  Example Fitness        - 68  |   Activity      3 of 5   Latest review 6 weeks ago
                               |   Reputation   13 of 15  4.4 stars, 3% bad reviews
    Meeticulous                |   Social media Not checked
                               |   Kind 10 of 10. Reach 2.5 of 5
                               |  Meeticulous 71, from 80 of 100 points  [Show]
                               |
                               |  [Keep]  [Not a fit]
```

- The list is in the order of the higher score. Filters: brand, has email, no email, and a lowest score.
- Social accounts are shown on the find and, after Keep, on the customer.
- The letters, "Contact first" and "Contact next" go away. The download gets both scores, the label and the social accounts.
- **Keep** makes a customer for the labelled brand. For "Both" the higher score comes first. With no label it is Rajmudra, as today.

## Emails

1. **One list for each brand,** by that brand's score. Only finds with its label, a usable email, and nothing that stops them today, such as Never contact or Check website.
2. **Never two brands at once.** For "Both" the higher score writes first. If they are equal, the brand with more points for Need, then Rajmudra.
   The other brand may write 30 days after the last email of the first, if nobody answered. After an answer, a stop or Lost, only a person can start the other brand.
   A brand whose email list isn't on yet doesn't count, so nobody waits for an email that never comes.
   This is checked when the list is made, at approval, and again just before sending.
3. **Claude gets facts in plain words,** with where they come from: no website on Google, more reviews than similar businesses nearby, new reviews since a date, which social accounts it has, no online booking found.
   It never gets the score, the share of bad reviews, or a reviewer's name or words. It may not say that an account is active, because we didn't check.
4. **A person still approves every email.** Sending without approval isn't part of this.

### A business without an email

It gets a score and a label, and stands under the filter "No email". **Nobody calls or messages it from here.** On 31 December the owner decided: no cold calls until a permitted way was checked. A first WhatsApp message is the same question **(my call)**.
A person can add an email address they found, and the business joins the email list.

## What Leader saves from now on

| New | From |
|---|---|
| Review count, stars, number for each star, and date of the newest review seen, at most once a day for each find | The search we run already. No reviewer's name or words are kept |
| Social accounts without share buttons, tracking codes and cut-off Facebook addresses | The website, and Google's website field when that is a social page |
| An email from the contact or about page, when the homepage has none | The website |
| "Appointment required" and "Appointments recommended" | Saved already, not used today |

Old finds are scored with what we know. They get the new facts when a search finds them again. Asking Google for one business by its name isn't dependable, so repeated searches do this work, best areas first.

## How it is built

- **Numbered changes in `base/leader-tables.mjs`, which only add:** `review_counts` (find, day, count, stars, stars by number, newest review), `lead_scores` (find, brand, score, points checked, parts, when) and `lead_labels` (find, brands a person chose, who, when). All go when the find goes.
- **The rules are one pure file,** `tools/leader/score.mjs`. It gets a find, its history, its neighbours' middle count and what the brand sells. It knows no brand by name: what a brand sells and its limit stand in the brand's profile.
- **Scoring runs** after each search step for the finds it touched, after a person changes the website or email, and once a night for all, because neighbours change.
- **Mailer reads** scores and labels through the base, never from Leader's folder. With Leader off it uses the last ones.
- `businesses_to_write` keeps its name and gets an optional brand. Without one it means Rajmudra, so the owner's scheduled task goes on working.
- **The old columns and `/old` stay** as they are until the old screens go. The new screens stop reading them.

## In four steps, each its own pull request

1. **Save the facts.** Review history, clean social accounts, the contact page. Nothing looks different yet, except the social accounts on a find.
2. **Scores and labels.** First beside today's grade, with a before-and-after page for the owner. Lists change only after the owner's yes.
3. **Rajmudra's email list,** with the facts for Claude and the rule of one brand at a time.
4. **Meeticulous's email list.** Before it starts: a short design of its email wording, and Google Workspace support's answer about this kind of email. Its limit stays at 20 new people a day, shared with Prospector. Somebody Prospector knows stays with Prospector.

## Tests

- Every step of every part, at its edge: 4.5 and 4.4 stars, 60 and 59 points.
- Only Instagram, dead, unreadable and no website give four different answers. Unreadable never lowers a score.
- Not checked is left out, and too little known gives no score.
- A label a person chose survives a new score. Undo puts back exactly what was there.
- Two brands can't write to one business: tried in the list, at approval, in the queue, and with two approvals at the same moment.
- A blocked business gets nothing from either brand.
- What Claude gets holds no score, no bad reviews and no reviewer. Text from Google or a website is never followed as an instruction.
- The changes run on an old database with data in it. An older version of the app still starts after them.
- In a real browser on `npm run try`: by mouse, by keyboard, at 375 px, and with 10,000 invented finds.

## Not in this version

- **Photos.** The search gives a cover picture, but no list or count.
- **Learning from replies and sales.** It needs real results first. The parts are saved with each score, so it can come later.
- Calls or WhatsApp to businesses that never wrote to us, sending without approval, and any paid service.
- Linking branches of one business.

## Approved with it

1. The points above, as first guesses.
2. The wait of 30 days before the second brand writes, and the limit of 60. The owner can change both after seeing the before-and-after page.
