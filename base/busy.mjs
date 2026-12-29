// One lock for heavy work, because the PC has little memory. Two of Leader's searches may share it (the same number as in server.mjs). Anything else runs alone, first come, first served.
const SHARE = { search: Math.max(1, Number(process.env.GMAPS_MAX_CONCURRENT) || 2) }, locks = new WeakMap(); // for each open database, because makeBase is called more than once
const lockOf = (b) => locks.get(b.db) ?? locks.set(b.db, { running: [], waiting: [] }).get(b.db);
const fits = (l, kind) => !l.running.length || (l.running.every(k => k === kind) && l.running.length < (SHARE[kind] ?? 1));

export function busy(b, kind, fn) {
  const l = lockOf(b);
  const go = () => { while (l.waiting.length && fits(l, l.waiting[0].kind)) { const w = l.waiting.shift(); l.running.push(w.kind); w.start(); } };
  return new Promise((ok, no) => {
    const start = () => Promise.resolve().then(fn).then(ok, no).finally(() => { l.running.splice(l.running.indexOf(kind), 1); go(); });
    l.waiting.push({ kind, start }); go();
  });
}
// What is going on now, for a screen that says "Waits for the search"
export const running = (b) => ({ running: [...lockOf(b).running], waiting: lockOf(b).waiting.map(w => w.kind) });
