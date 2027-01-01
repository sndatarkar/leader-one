// What Claude may say about us on X: every price and number has to stand in the facts. All names are invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { wrongFacts } from '../tools/listener/facts.mjs';

const FACTS = "Demo Booking is paid booking.\nStarter is free and takes 9% of appointments.\nPro is ₹1,199 a year or ₹199 a month and takes 0% of appointments.\nCourses are 12% on Starter and 6% on Pro. Used by 40 coaches in Sample City.", NAMES = [['Demo Booking', 'डेमो बुकिंग']], why = (t) => wrongFacts(t, FACTS, NAMES);
test('what stands in the facts may be said, in any digits', () => {
  for (const t of ['Demo Booking takes 9% on Starter.', 'We take 9 percent on Starter.', 'We take ९% on Starter.', 'Demo Booking Pro is ₹199 a month.', 'Our Pro is Rs. 1,199 a year and takes 0%.', 'Our Pro is 199 rupees a month.', 'We take 6-12% on courses.', 'आम्ही ९ टक्के घेतो.', 'हम 9 प्रतिशत लेते हैं', 'Demo Booking is used by 40 coaches in Sample City.',
    'We run Demo Booking, same trade.', 'We charge one too. Nobody here is laughing.', "500 bookings. That's at least 300 calls. We run Demo Booking, same trade.", 'Ours still has Tuesdays.', 'Us too. Two minutes, they said.', 'We need a new pc for that.', 'Somebody paid. We checked.']) assert.equal(why(t), null, t);
});
test('a price or a percentage that isn\'t ours is refused, however it is written', () => {
  for (const t of ['Demo Booking costs ₹99 a month.', 'Demo Booking takes 3%.', 'Demo Booking takes ३% only.', 'Demo Booking takes ३ टक्के.', 'We take 3% and nothing else.', 'Demo Booking takes 3 pc of it.', 'Our fee is 3 per cent.', 'We ask Rs 19.', 'We ask INR 19', 'We ask 19 rupees.', 'We ask 19/- for that.', 'We take 9-10%.', 'We take 9.5%.', 'We take 1199%.', 'Pro is ₹9 with us.', 'hum 3% lete hain', 'aamhi 3% gheto', 'डेमो बुकिंग 3% घेतं', 'Ours is $5.', 'We are 99 a month.', 'We ask ₹1.2k.', 'We take 3\u200b%.', 'We take ３％.']) assert.match(why(t) ?? 'nothing', /not in our facts/, t);
});
test('a price or a percentage in words is refused', () => { for (const t of ['Demo Booking takes three percent.', 'We take nine per cent.', 'We take half a percent.', 'It costs us a few rupees.', 'We take three pc.', 'आम्ही तीन टक्के घेतो', 'हम तीन प्रतिशत लेते हैं', 'hum teen percent lete hain']) assert.match(why(t) ?? 'nothing', /in words/, t); });
test('how many people use us is refused, unless it stands in the facts', () => { for (const t of ['Demo Booking is trusted by 50,000 coaches.', 'Thousands of coaches use Demo Booking.', 'We have 500+ happy customers.', 'Ten thousand people use us.', 'We are loved by coaches across India.', 'Our 2 lakh users agree.', 'हमारे हजारों ग्राहक हैं', 'Demo Booking is used by 400 coaches.']) assert.match(why(t) ?? 'nothing', /how many people/, t); });
test('a reply that isn\'t about us may have any number', () => { for (const t of ['10% plus charges adds up.', 'Three percent here, two percent there.', 'Thousands of people cancelled today.', '₹500 for five minutes.', 'USB needs three tries.']) assert.equal(why(t), null, t); });
