// Work in progress: how far each customer is, from the base's own page of a customer. Someone only Prospector knows isn't here, for nobody.
import { list, page } from '../../base/list.mjs';
import { TEAM } from './numbers.mjs';

const MOST = 60, RANK = ['interested', 'replied', 'contacted', 'new'], GONE = ['client', 'lost'];
// Those who answered, or for whom something is planned, the furthest first. written: those who only got an email so far
// brandId: only this brand, or null for all
export function way(b, brandId = null) {
  const of = (c) => Object.entries(c.brands).filter(([id]) => !brandId || Number(id) === brandId).map(([, s]) => s), rankOf = (c) => { const r = of(c).map(s => RANK.indexOf(s)).filter(r => r >= 0); return r.length ? Math.min(...r) : 9; };
  const planned = new Set(b.next.open({ user: TEAM }).filter(s => !brandId || s.brandId === brandId).map(s => s.customerId)), all = list(b, TEAM).filter(c => !c.never && (of(c).some(s => !GONE.includes(s)) || (!of(c).length && planned.has(c.id)))), on = all.filter(c => rankOf(c) < 2 || (c.next && c.next.type !== 'report')).sort((x, y) => rankOf(x) - rankOf(y) || (y.last?.at ?? 0) - (x.last?.at ?? 0));
  const rows = on.slice(0, MOST).map(c => { const { wire } = page(b, c.id, TEAM), marks = wire.map(({ tool, name, done, skipped }) => ({ tool, name, done, skipped })); return { id: c.id, name: c.name, area: c.area, marks, next: c.next && { type: c.next.type, tool: c.next.tool, dueAt: c.next.dueAt, when: c.next.when } }; });
  const far = (r) => r.marks.findLastIndex(m => m.done); rows.sort((x, y) => far(y) - far(x)); // those equally far keep their order
  return { now: b.now(), rows, more: on.length - rows.length, written: all.filter(c => !on.includes(c) && rankOf(c) === 2).length };
}
