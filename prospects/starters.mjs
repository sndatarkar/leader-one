// prospects/starters.mjs — the templates the app comes with, for when a person writes without Claude. One first email for
// each pitch in pitch.mjs, because the same email for everyone convinces nobody. Prices follow the approved wording of
// 25 December 2026. Check meeticulous.com/pricing before changing a number.
// The line in [brackets] is written by hand for each person. An email can't be approved while it is still there.
export const STARTERS = [
  { name: 'First: one appointment', number: 1, subject: 'More than one appointment', body: `Hello {{first_name}},

[One true thing you noticed on their website.]

I'm guessing you do more than one thing. Someone new wants a short first call. Someone you already work with wants a full session. They shouldn't all have to press the same button.

I built Meeticulous so you can offer each one separately. If you charge for it, they pay when they book. If you don't, they just book.

Shall I send you the link?` },
  { name: 'First: several appointments', number: 1, subject: 'Your booking page', body: `Hello {{first_name}},

[One true thing you noticed on their website.]

You already offer more than one kind of appointment, so I'm guessing you pay for Calendly.

On Meeticulous you keep the same choice, and people can pay you by UPI when they book. It is ₹1,199 a year.

Shall I send you the link, so you can compare the two?` },
  { name: 'First: paid by hand', number: 1, subject: 'After they book you', body: `Hello {{first_name}},

[One true thing you noticed on their website.]

I wondered about one thing. After someone books you, {{payment_step}}. Somebody has to check who has paid, and I'm guessing it is you.

I built Meeticulous so the booking and the payment happen together. By the time you meet, it is already done.

Shall I send you the link?` },
  { name: 'How I would set it up', number: 2, subject: "How I'd set it up", body: `Hello {{first_name}},

I thought about how I'd set up your page on Meeticulous.

A short first call, so people can meet you.
A full session, paid when they book.
A shorter follow-up for people you already work with.

You can start with one and add the others when you want.

What would you put first?` },
  { name: 'Last email', number: 3, subject: 'Last one from me', body: `Hello {{first_name}},

This is my last email.

If Calendly is doing the job, keep it. I mean that.

But the day you want to offer something new, or want one of your appointments to be paid, write to me. I'll help you set it up.` },
];
