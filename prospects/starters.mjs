// prospects/starters.mjs — the templates the app comes with, for when a person writes without Claude. One first email for
// each pitch in pitch.mjs, because the same email for everyone convinces nobody. Prices follow the approved wording of
// 25 December 2026. Check meeticulous.com/pricing before changing a number.
// The line in [brackets] is written by hand for each person. An email can't be approved while it is still there.
export const STARTERS = [
  { name: 'First: one appointment', number: 1, subject: 'After the first call', body: `Hello {{first_name}},

[One true thing you noticed on their website.]

Do people who already know you book the same way as someone new?

I ask because I built Meeticulous, where each kind of appointment gets its own booking. If you charge for it, they pay when they book. If you don't, they just book.

I can show you how your page could look.` },
  { name: 'First: several appointments', number: 1, subject: 'How people pay you', body: `Hello {{first_name}},

[One true thing you noticed on their website.]

You seem to have more than one kind of appointment on Calendly. How do people pay you for them?

I ask because on Meeticulous you keep the same choice, and people can pay you by UPI when they book. It is ₹1,199 a year.

I can show you how your page could look.` },
  { name: 'First: paid by hand', number: 1, subject: 'After they book you', body: `Hello {{first_name}},

[One true thing you noticed on their website.]

After someone books you, {{payment_step}}. Who checks that the money has arrived?

I ask because I built Meeticulous so the booking and the payment happen together. By the time you meet, it is already done.

I can show you how your page could look.` },
  { name: 'How I would set it up', number: 2, subject: "How I'd set it up", body: `Hello {{first_name}},

If I set up your page on Meeticulous, I'd start with three things.

A short first call, so people can meet you.
A full session, paid when they book.
A follow-up for people you already work with.

Which would you put first?` },
  { name: 'Last email', number: 3, subject: 'Last one from me', body: `Hello {{first_name}},

This is my last email.

If Calendly is doing the job, keep it. I mean that.

If you ever want a new kind of appointment, or want one to be paid, write to me and I'll help you set it up.` },
];
