// The shifts of each brand, as they really were: opened, closed, or missed because the PC was off.
import { dayOf, shiftNow } from '../../base/agents/rules.mjs';
import { startOfIndiaDay } from '../../base/policy.mjs';
import { ask } from '../../base/together.mjs';
import { shiftsOf } from './brands.mjs';

const MINUTE = 60_000, DAY = 86400_000, BACK = 14; // BACK: days in which a missed shift is still written down

// The line of the shift that is on now, or null. Nothing may be read without it: a brand that was switched off, or isn't right any more, has none from that second on
export function openShift(b) {
  const s = shiftNow(shiftsOf(b), b.now()); return s ? ask(b, `SELECT * FROM creater_shifts WHERE brand_id=? AND start_at=? AND state='open'`).get(s.brandId, s.start) ?? null : null;
}
// Each minute. A shift has one line, so one that is still on opens again in its own: after off and on, an old backup, or a clock that was put back
export function keepShifts(b) {
  const now = b.now(), list = shiftsOf(b), on = shiftNow(list, now);
  b.together(() => {
    for (const s of ask(b, `SELECT * FROM creater_shifts WHERE state='open'`).all()) if (s.brand_id !== on?.brandId || s.start_at !== on.start) close(b, s, now);
    if (on) ask(b, `INSERT INTO creater_shifts (brand_id,start_at,end_at,opened_at,state) VALUES (?,?,?,?,'open') ON CONFLICT (brand_id,start_at) DO UPDATE SET state='open', end_at=excluded.end_at, opened_at=COALESCE(opened_at,excluded.opened_at), closed_at=NULL, report_json=NULL WHERE state<>'open' OR end_at<>excluded.end_at`).run(on.brandId, on.start, on.end, now);
    for (const s of list) missed(b, s, now);
  });
}
// The PC may have been off at the end, so it is never later than that
const close = (b, s, now) => void ask(b, `UPDATE creater_shifts SET state='done', closed_at=? WHERE id=?`).run(Math.min(now, s.end_at), s.id);
// Only what began since the brand is on with these hours
function missed(b, { brandId, days, from, to }, now) {
  const since = Math.max(ask(b, 'SELECT on_at FROM creater_brands WHERE brand_id=?').get(brandId).on_at, now - BACK * DAY);
  for (let day = startOfIndiaDay(now); day + from * MINUTE >= since; day -= DAY) {
    const end = day + to * MINUTE; if (end <= now && days.includes(dayOf(day))) ask(b, `INSERT INTO creater_shifts (brand_id,start_at,end_at,closed_at,state) VALUES (?,?,?,?,'missed') ON CONFLICT (brand_id,start_at) DO NOTHING`).run(brandId, day + from * MINUTE, end, end);
  }
}
