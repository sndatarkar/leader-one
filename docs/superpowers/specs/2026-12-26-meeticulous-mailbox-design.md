# Meeticulous mailbox: send approved prospect emails and read the replies

Status: built in test mode. The owner first chose `meeticulous.in`, then a Google Workspace mailbox on `meeticulous.com`, on 27 December 2026.
Real sending is off until the owner turns it on.

## Why

Prospects ends with "Copy email". The owner wants the same thing Rajmudra Media has in Mailer: approved emails leave from the
app, and replies come back to it. Only prospect emails use this mailbox.

## Open point: the mail provider's rules

- Gmail's rules say: "Don't use Gmail to distribute spam or unsolicited commercial mail."
  <https://support.google.com/mail/answer/16734397>
- This holds for emails sent by hand too, and it also concerns Mailer.
- `meeticulous.com` is the main domain, so spam reports would count against booking emails as well.

So the mailbox is built and tried in **test mode**, where every email goes to the owner. Real sending stays off until
Google has confirmed in writing that personal emails like these are allowed. The switch asks for that.

## What it does

- **Connection:** its own address and app password in `.env`: `MEET_SMTP_USER` and `MEET_SMTP_PASS`. Gmail only, like Mailer.
- **Send:** a button beside "Copy email", only for an approved email. One at a time, Monday to Saturday, 10 AM to 6 PM, with a
  random pause of 2 to 9 minutes. The limits in Prospects stay: 20 new people a day, 2 or 3 emails for one person, due dates.
- **Checked again as each email leaves:** do-not-contact list, limits, "Fits", replies read in the last 15 minutes, not paused.
- **Replies:** all mail, spam and the bin are read every 5 minutes, never marked or moved. All mail, because a person uses this
  mailbox too and may archive a reply first. Only mail from people written to is kept.
  It shows with that person, and can be answered there.
- **After a reply:** any reply ends the emails. A clear "stop" blocks the person and deletes their details. For anything else a
  person says what it meant. A bounce marks the address as not working.
- **Test mode and real sending:** as in Mailer, with its own switch, checks and pause. Rajmudra Media's are not touched.
- **Never twice:** the app writes down that an email is leaving before it leaves. After a crash it looks in the Sent folder, and asks a person when it can't tell.

## How it is built

- `outreach/mailer.mjs` is used twice, once for each mailbox.
- New `prospects/send.mjs` and `prospects/replies.mjs`, with the tables `prospect_outbox` and `prospect_replies`. They use
  Mailer's own code for reading mail, spotting "stop" and working hours.
- An email that was copied by hand can't also be sent from the app, and the other way round.
- A person whose details were deleted is still found when they ask to stop: by the message ids of what was sent and a keyed
  hash of their address.
- Only the owner can change the test address, and it can't be a prospect's or a blocked one.
- A test email changes nothing: the email stays approved and the person is not counted.
- Mailer's tables, queue and settings stay as they are. **Not chosen:** adding a brand to every Mailer table. It changes a
  sender that already works, for no gain here.

## Already in place for meeticulous.com (checked 27 December 2026)

MX, SPF, DKIM and DMARC records exist for Google.

## Not included

Sending to anyone who is not in Prospects, bulk sending, open or click tracking, and automatic answers.
