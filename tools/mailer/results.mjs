// How many businesses answered our first email, by kind of business and area. Numbers only: no name and no key.
import { kindOf } from '../../base/business-kinds.mjs';
import { bySource, group } from '../../base/customers.mjs';
import { samePlace } from '../../base/find-facts.mjs';
import { findsOf, TO_RAJMUDRA } from '../../base/old-work.mjs';
import { tidy } from '../../base/text.mjs';

const WAIT = 21 * 86_400_000; // as long as somebody may take to answer

// Of the businesses whose first real email left from `from` up to `to`, and whose 21 days are over. Groups and areas as in Leader's results
export function results(b, { from, to }) {
  const roots = new Map(), business = (key) => { // joined finds are one business. One nobody worked on has no customer yet
    if (!roots.has(key)) { const id = bySource(b, 'leader', key); roots.set(key, id ? group(b, id)[0].id : key); } return roots.get(key);
  };
  const firsts = new Map(), said = new Map(), areas = new Map(), rows = new Map();
  // The earliest one, but one that came back gives way to a later one that arrived
  for (const m of b.db.prepare(`SELECT lead_key, sent_at, bounced_at FROM messages WHERE kind='first' AND status='sent' AND test=0 ORDER BY sent_at, id`).all()) {
    const who = business(m.lead_key), had = firsts.get(who); if (!had || (had.bounced_at && !m.bounced_at)) firsts.set(who, m);
  }
  for (const [who, m] of firsts) if (!(m.sent_at >= from && m.sent_at < to && m.sent_at + WAIT <= b.now())) firsts.delete(who);
  for (const r of b.db.prepare(`SELECT lead_key, received_at, label FROM replies WHERE test=0 AND COALESCE(label,'')<>'auto' AND ${TO_RAJMUDRA}`).all()) {
    const who = business(r.lead_key), sent = firsts.get(who)?.sent_at; if (!(r.received_at >= sent && r.received_at <= sent + WAIT)) continue;
    said.set(who, (said.get(who) ?? new Set()).add(r.label === 'stop' ? 'stopped' : 'answered'));
  }
  const finds = findsOf(b, [...firsts.values()].map(m => m.lead_key));
  for (const [who, m] of firsts) {
    const find = finds.get(m.lead_key), { group: kind } = kindOf(find?.category), place = samePlace(find?.locality), at = `${kind}\n${place}`;
    if (place && !areas.has(place)) areas.set(place, tidy(find.locality)); // shown as it was first written
    if (!rows.has(at)) rows.set(at, { group: kind, area: areas.get(place) ?? null, n: { wrote: 0, answered: 0, stopped: 0, back: 0 } });
    const { n } = rows.get(at); for (const what of m.bounced_at ? ['back'] : ['wrote', ...said.get(who) ?? []]) n[what]++;
  }
  const order = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
  return [...rows.values()].sort((x, y) => order(x.group, y.group) || order(x.area ?? '', y.area ?? ''));
}
