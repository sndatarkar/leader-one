// The Manager's one table: the goal of a brand. The plan, the proposals, the notebook and the permissions are the base's.
// A goal gives nobody a right to do anything, so an old backup may bring one back. The base ends the plan and closes the proposals then.
import { notOwner } from '../../base/agents/about.mjs';
import { boxOfBrand } from '../../base/email/boxes.mjs';
import { TEAM } from './numbers.mjs'; // the page says from which day it counts, so a goal goes by the same person
import { goalWrong } from './rules.mjs';

const refuse = (name, on, when, why) => `CREATE TRIGGER manager_goals_${name} BEFORE ${on} ON manager_goals WHEN ${when} BEGIN SELECT RAISE(ABORT, '${why}'); END;`;
const noOwner = (col) => `NOT EXISTS (SELECT 1 FROM users WHERE id=NEW.${col} AND active=1 AND role='owner')`;
export const changes = [{ n: 1, name: 'goals', up(db) {
  // by_at: the midnight that begins the last day. guesses_json: the owner's own guesses, such as {"quotes":0.5}, used only until our own numbers are enough
  db.exec(`CREATE TABLE manager_goals (id INTEGER PRIMARY KEY AUTOINCREMENT, brand_id INTEGER NOT NULL REFERENCES brands(id), what TEXT NOT NULL, n INTEGER NOT NULL CHECK (n>0), from_at INTEGER NOT NULL, by_at INTEGER NOT NULL CHECK (by_at>from_at), guesses_json TEXT NOT NULL DEFAULT '{}',
      set_by INTEGER NOT NULL, set_at INTEGER NOT NULL, ended_at INTEGER, ended_by INTEGER, CHECK ((ended_at IS NULL)=(ended_by IS NULL)));
    CREATE UNIQUE INDEX manager_goals_one ON manager_goals(brand_id) WHERE ended_at IS NULL;
    ${refuse('owner', 'INSERT', `${noOwner('set_by')} OR EXISTS (SELECT 1 FROM manager_goals WHERE id=NEW.id)`, 'only the owner sets a goal')}
    ${refuse('ended', 'UPDATE', `NEW.ended_at IS NOT NULL AND ${noOwner('ended_by')}`, 'only the owner ends a goal')}
    ${refuse('stay', 'UPDATE', ['id', 'brand_id', 'what', 'n', 'from_at', 'by_at', 'guesses_json', 'set_by', 'set_at'].map(c => `NEW.${c} IS NOT OLD.${c}`).join(' OR '), 'a goal is never rewritten, only a new one is set')}`);
} }];

const CHANGED = { error: "This can't be undone, because it was changed again since." };
const openRow = (b, brandId) => b.db.prepare('SELECT * FROM manager_goals WHERE brand_id=? AND ended_at IS NULL').get(Number(brandId) || 0);
// The one brand that can have a goal: that of Mailer's own mailbox. The other has no quotes or calls here
export const goalBrand = (b) => b.brands.all().find(x => boxOfBrand(b, x.id) === 'mailer' && x.calls && x.quotes) ?? null;
// { id, brandId, what, n, from, by, guesses, setAt }, or null
export function goalNow(b, brandId) { const r = openRow(b, brandId); return r ? { id: r.id, brandId: r.brand_id, what: r.what, n: r.n, from: r.from_at, by: r.by_at, guesses: JSON.parse(r.guesses_json), setAt: r.set_at } : null; }

const endRow = (b, r, user) => b.db.prepare('UPDATE manager_goals SET ended_at=?, ended_by=? WHERE id=?').run(b.now(), user.id, r.id), reopen = (b, r) => b.db.prepare('UPDATE manager_goals SET ended_at=NULL, ended_by=NULL WHERE id=?').run(r.id);
// Takes the place of the one before. d: { brandId, what, n, from, by, guesses }. { ok, id, said, undo } or { error, box }
export function setGoal(b, d, user) {
  const no = notOwner(b, user); if (no) return no; const brand = goalBrand(b); if (!brand || Number(d?.brandId) !== brand.id) return { error: brand ? `Only ${brand.name} can have a goal for now.` : 'No brand can have a goal for now.' };
  const wrong = goalWrong(d, { now: b.now(), since: b.history.since(TEAM) }); if (wrong) return wrong; let had, id;
  return b.undo.around(user, () => {
    had = openRow(b, brand.id); if (had) endRow(b, had, user);
    id = Number(b.db.prepare('INSERT INTO manager_goals (brand_id,what,n,from_at,by_at,guesses_json,set_by,set_at) VALUES (?,?,?,?,?,?,?,?)').run(brand.id, d.what, d.n, d.from, d.by, JSON.stringify(d.guesses ?? {}), user.id, b.now()).lastInsertRowid);
    b.log({ userId: user.id, action: 'goal set', detail: { id, brand: brand.id } }); return { ok: true, id, said: 'The goal is set' };
  }, () => { if (openRow(b, brand.id)?.id !== id) return CHANGED; b.db.prepare('DELETE FROM manager_goals WHERE id=?').run(id); if (had) reopen(b, had); });
}
// id: the goal that the person saw
export function endGoal(b, brandId, id, user) {
  const no = notOwner(b, user); if (no) return no; const r = openRow(b, brandId); if (!r) return { error: 'There is no goal.' }; if (r.id !== id) return { error: 'Another goal was set meanwhile. Load this page again.' };
  return b.undo.around(user, () => { endRow(b, r, user); b.log({ userId: user.id, action: 'goal ended', detail: { id: r.id, brand: r.brand_id } }); return { ok: true, said: 'The goal is taken back' }; }, () => { if (openRow(b, r.brand_id)) return CHANGED; reopen(b, r); });
}
