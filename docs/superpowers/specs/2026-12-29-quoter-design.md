# Quoter: a proper quote the same day, and its follow-up

Status: **approved by the owner on 29 December 2026.** To be built on Sunday 3 January ([the week](../plans/2026-12-29-move-to-socket.md)).
The look and the clicks follow the [prototype](../../design/socket/prototype.html), which the owner accepted. Lines marked **(my call)** were not stated by the owner.
Money, tax and the private door are built by Opus.

**Its one job:** turn "interested" into a quote the same day, and ask until there is an answer.
**It has failed if** a customer sees a wrong price or tax number, one quote gets two numbers, or a quote is forgotten.

## A quote, from start to end

1. **Write quote** opens with the customer, the brand's price list and the last known billing details filled in.
2. A team member or the owner picks items, how many, a discount in %, and where the customer is. It is valid for 14 days.
3. Quoter asks Papertrail for a preview. **The box shows that exact PDF and total.**
4. The owner presses **Approve**. After the 10 seconds for Undo, Papertrail gives the number and the final PDF, and the email leaves with it.
   With no email address, the PDF is saved to send by hand.
5. It comes back as a job: "Ask about the quote", on day 3, on day 7 and two days before it runs out **(my call)**. It is one job, never three. It also offers **Call** and **Write email**, as in the prototype.
6. **They said yes** makes them a client, saves the first numbers for Reporter, and makes a **draft** invoice in Papertrail. The owner issues it there. If Papertrail doesn't answer, the yes is still saved, and the invoice is asked for again with the same `ref`.
   **They said no** asks for a reason (optional), closes the job and marks them Lost, unless they are already a client.
7. When Papertrail says the invoice is paid, the customer's page says so. An invoice past its date becomes a job for the owner **(my call)**.

## The screen

```
 (o o) Quoter
 Quote for Example Orthodontics
 [x] Website                  1    ₹20,000        prices: the brand's own list
 [ ] Google listing set-up    1    ₹4,000         (these are invented)
 Discount, in %  [10]    Where is the customer?  [Maharashtra v]
 GST number, if they have one [          ]   Billing address [            ]
 ┌ the PDF from Papertrail ─────────────────────────────┐
 │ Taxable value, tax, total. Valid until 17 January    │
 └──────────────────────────────────────────────────────┘
 [Approve]  [Skip]  [Move to later]
 Goes to name@example.com. It gets its number when you approve it.
```

- A team member sees **Ask for approval** instead of Approve.
- Each number is 1 to 99, the discount 0 to 100, and at least one item. A mistake is said beside its box.
- Changing anything after approval clears the approval. After it has a number it can't change: **Make a new version** starts a new quote with a new number and closes the old one.
- A price missing from the list can't be typed into a quote by a team member. The owner may add one line with their own words and price.

## One tax calculation, in Papertrail

| | Trade-off |
|---|---|
| **A. Quoter prepares, Papertrail issues (chosen)** | Official template, one number series, one tax calculation, and the invoice follows. Papertrail needs a private door |
| B. Copy the templates into Socket | Works offline, but two number series and two tax calculations, and the signature would be in a public repository |
| C. Type each quote into Papertrail | Nothing to build. Slow, and nobody is reminded |

Quoter only works out each line and its discount, in whole paise. It never works out tax. **All prices are before GST,** and the price list says so, because Papertrail adds the tax on top.
**Differs from the prototype:** the prototype adds GST itself. Here the total comes from Papertrail.

**With Papertrail off or not connected,** Quoter still does its job: it shows the lines, the discount and "GST is added in Papertrail", copies the quote as text, and
asks for the number and the PDF the owner made there. Follow-ups work the same. **So Sunday doesn't depend on Papertrail being ready.**

## Papertrail, in its own repository and pull request

Read on 29 December 2026 at its latest version, 16 November. Papertrail already has quotations with real tax, numbers and "turn into an invoice" in Finance. What is wrong is the paper.

**To fix first**

| What is wrong today | What to do |
|---|---|
| The Rajmudra quotation always adds 18% by itself | It gets the finished amounts from `computeGst`, with CGST and SGST, or IGST |
| The discount can't be shown on it | Add a discount line |
| The financial year is typed in as 26-27 | Use `periodKey` |
| Company numbers and address are typed into the templates | Take them from the company profile. **The owner gives the correct ones** |
| Only the first page is kept | Keep all pages, and repeat the header row of the table |
| "Taxes extra as applicable" stands beside a total with tax | Take the terms from the request. The owner chooses the words |
| Finance issues quotations in a plain design | Use the Rajmudra page |

The files aren't named here, because this repository is public and Papertrail's isn't.

**The private door:** `/api/door/*`. It has no sign-in, so **each address must check the signature before anything else**.

| Address | Gets | Gives |
|---|---|---|
| `POST /api/door/quotes/preview` | the quote | the PDF, and `{ taxable, cgst, sgst, igst, roundOff, total }` in paise. Saves nothing |
| `POST /api/door/quotes/issue` | the quote, `ref`, and the total that was approved | `{ id, number, total, pdf, existed }` |
| `POST /api/door/quotes/accept` | `ref` | `{ invoiceId }`, a draft invoice. A second call gives the same one |
| `POST /api/door/quotes/status` | up to 50 `ref` | for each: number, state, invoice number, due date, paid or not, paid when |

A quote is `{ ref, brand, customer: { name, state, gstin, address }, validUntil, terms, lines: [{ name, qty, ratePaise, discountPaise, taxRate, sac }] }`.

- **Signed:** `X-Socket-Time`, `X-Socket-Once` and `X-Socket-Signature: sha256=…`, an HMAC with `PAPERTRAIL_DOOR_SECRET` over time, once, address and body. Compared in constant time.
  Older than 5 minutes, or a `once` seen before, is refused. Used ones are in a new table `door_once`, unique, cleaned after 10 minutes, because Papertrail's servers share no memory.
- **The same `ref` never makes two quotes.** `quotations` gets the columns `outside_ref`, unique, and `outside_print`, a fingerprint of the whole quote. A repeated issue gives back the first number and PDF. The same `ref` with other content is refused.
  A `ref` is a random UUID, never made from a row's id, so a restored backup or a second PC can't meet another customer's quote.
- **The approved total must match.** If Papertrail works out another total, it refuses and gives no number.
- The page is made and checked with a placeholder first. Then the number is saved on the row in one step, and the final page is made. **If that fails, the row keeps its number** and the same `ref` uses it again. Today a failure sets it back to a draft, and the next try takes a second number.
- It isn't limited by a person's sign-in, so the code itself must make sure that it reads and writes only what is in the table above. It can't list customers, invoices or people. The helpers for finance data use the signed-in person today, so they must be told who asks.
- **Paid** means the payments recorded for the invoice cover its total. Papertrail has no such column.
- **The practice app and the tests never have the door's address or secret.**
- `brand` is a short code that a setting in Papertrail allows. Any other is refused.

**Tests there:** same state and other state, a discount, rounding, 1 April, two pages, a repeated `ref`, two at the same moment, a wrong total, a wrong and an old signature.
**Its database change** (two columns, one table) **is a file in `supabase/migrations/`.** The owner says yes before it is run on the real one.

## How Quoter is built

Folder `tools/quoter/`: `group: 'sell'`, `access: 'team'`, `needs: ['papertrail']`, `takes: ['quote', 'quote_answer', 'invoice']`.
Asking about a quote is a step `quote_answer` with the quote as its `ref`, and a late invoice is `invoice` with its number, so two quotes for one customer never hide each other, and another **Write quote** can be open at the same time. A Meeticulous customer is never offered a quote, because the brand's `quotes` is off.

**The price list belongs to the brand,** in the base, because Maker, Listener and Claude need the same prices: `{ id, name, pricePaise, taxRate, sac, on }`.
Only the owner changes it, in Settings, Brands. A quote keeps its own copy of the name and price, so a new price never changes an old quote.

| Table | Columns |
|---|---|
| `quotes` | id, ref (unique), leave_at, action_id, customer_id, brand_id, state, state_name, gstin, address, discount_percent, valid_until, terms, preview_json, preview_of, approved_by, approved_at, approved_for, number (unique for a brand), outside_id, total_paise, file, email_id, sent_at, how, answered_at, answer, why, invoice_json, replaces_id, user_id, created_at |
| `quote_mails` | id, quote_id, subject, body, state, approved_by, approved_at, email_id, created_at. The follow-ups |
| `quote_lines` | quote_id, place, name, qty, price_paise, discount_paise, tax_rate, sac |

States: `draft`, `asking` (waiting for the owner), `approved`, `issuing`, `not sure`, `issued`, `sent`, `accepted`, `declined`, `ran out`, `skipped`, `replaced`.

- `issuing` is saved before Papertrail is asked. If no answer comes, the state is `not sure`. Asking again **with the same `ref`** is safe, so Quoter does that by itself.
  The email is different: if that is not sure, a person looks.
- **In test mode** Quoter only makes previews. No number is taken, and nothing is marked as sent.
- **`restored(db)`:** everything not yet sent becomes a draft and **keeps its `ref`**, so approving it again gives the number it already has.
  `issue` then answers `existed: true` although this row never asked before. **No email is queued.** A person sees "This quote already has number X. Look in the Sent folder" and chooses Already sent, or Make a new version, which gets a new `ref`. The same when Papertrail refuses it because the content differs.
- **A number typed by hand** sets `issued`, with `how` = `by hand`. Such a quote is never sent to the door, also later. On a yes, the owner gets the job "Make the invoice in Papertrail" and marks it as paid by hand.
- **Refused by the database:** `issuing` without an approval for exactly this content, a second number for a quote, a change to lines after a number, and a quote for a blocked customer.
- A quote can run out while the PC is off. The state is worked out from the date.

**Routes** (under `/api/quoter`)

| | Who |
|---|---|
| `GET /jobs/:id`, `GET /quotes`, `GET /quotes/:id/pdf`, `POST /quotes/:id` (save), `/preview`, `/ask`, `/skip`, `/new-version`, `/answer` (`yes`, `no`, `later`), `/sent-by-hand`, `/mail` (save a follow-up), `/mail/approve` | team |
| `POST /quotes/:id/approve`, `POST /quotes/:id/number` (number and PDF by hand), `GET /settings`, `POST /settings` (days valid, terms for each brand, follow-up days) | owner |

**Jobs:** `issue`, every 5 seconds: takes what was approved 10 seconds ago, gets its number, asks again for `not sure`, and queues the email without a second wait. `papertrail`, every 30 minutes: asks for the state of open quotes. Both do nothing without the door. Obeys `CHECKS_OFF=1`.
**Claude's actions:** `quotes_to_follow` and `save_quote_followup` write the follow-up email. A person approves it. Claude never sees or sets a price.
**Follow-up emails** are sent as answers to the quote's email, through `base.email.queue`. A team member may approve one, because it holds no new price.
**History:** `quote_sent` when it leaves, `quote_yes`, `quote_no`, and `paid` once for each invoice, all with the amount.

## The owner must give, before Saturday evening

- [ ] The correct company name, address, GSTIN, PAN and LLPIN.
- [ ] The price list, **before GST**, with the tax rate and SAC code for each item. **An accountant should confirm the codes and rates**
- [ ] The words for the terms: how much in advance, and how GST is mentioned
- [ ] Papertrail's web address, and a yes to put the secret in both places

None of these go into this repository. Without them, Quoter is still finished on Sunday, and works with Papertrail by hand until they arrive.

## Not in this version

Issuing invoices, taking payments, Meeticulous quotes, other currencies, and a page where the customer accepts online.

## Finished when

1. The owner has checked a two-page quote, a discount and an out-of-state customer with a calculator, and all match to the rupee.
2. Approving twice, a lost answer and a restored backup each give one number and one email.
3. A team member can't approve or change a price, through the screen or the route.
4. A yes makes a client, a draft invoice and the first numbers, without typing anything again.
5. **No quote goes to a real customer before an accountant has seen one quote and one invoice.**
6. The checklist in [CLAUDE.md](../../../CLAUDE.md) is done.
