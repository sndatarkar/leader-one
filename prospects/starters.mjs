// prospects/starters.mjs — the three templates the app comes with. For someone who uses Calendly: more than one
// appointment type, and getting paid. Meeticulous prices follow the approved wording of 25 December 2026. Calendly's
// plans were read on calendly.com/pricing on 27 December 2026. Check both before changing a number.
// The line in [brackets] is written by hand for each person. An email can't be approved while it is still there.
export const STARTERS = [
  { name: 'First email', number: 1, subject: 'Your Calendly page', body: `Hello {{first_name}},

[One true thing you noticed on their website.]

I saw that people book you on Calendly, and then {{payment_step}}.

Calendly's free plan gives you one type of appointment, and it can't take payments.

I'm building Meeticulous for people who get paid for their time. You can add as many appointments as you like: a first call, a full session, a follow-up. Your client picks a time and pays {{price}} by UPI in the same step.

The booking stays easy. There's no screenshot to check.

Shall I send you the link?` },
  { name: 'Plan comparison', number: 2, subject: 'Calendly or Meeticulous', body: `Hello {{first_name}},

You already use Calendly, so here is a fair comparison.

Calendly Free: one appointment type, no payments.
Calendly Standard: unlimited types, payments through Stripe or PayPal, from $10 a month.
Meeticulous Pro: unlimited types, payments by UPI, card and netbanking, ₹199 a month or ₹1,199 a year.

There is 0% commission on appointments with Pro. Only the payment charge and tax come off.

If one type of free call is all you need, stay with Calendly. It does that well.

Which plan are you on now?

(Calendly's prices are from calendly.com/pricing, 27 December 2026.)` },
  { name: 'Last email', number: 3, subject: 'Keep your Calendly', body: `Hello {{first_name}},

I won't write again after this.

You don't have to leave Calendly to try Meeticulous. Keep it for your free calls. Use Meeticulous for one appointment that people pay for, and see which one is less work.

If you'd like help setting up that first one, just reply.` },
];
