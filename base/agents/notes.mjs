// The notebook: one page for each brand, "How we work", and one for each agent of that brand. Only the owner writes in it. agent: '' is the brand's page.
import { hidePeople } from '../text.mjs';
import { ask } from '../together.mjs';
import { noteRow } from '../undo.mjs';
import { long, notOwner, words } from './about.mjs';

export const MOST = 2000;
const row = (b, brandId, agent) => ask(b, 'SELECT rowid r, * FROM agent_notes WHERE brand_id=? AND agent=?').get(Number(brandId) || 0, agent);
export function read(b, brandId, agent = '') { const r = row(b, brandId, agent), text = r?.text ?? ''; return { text, at: r?.at ?? null, left: MOST - long(text) }; }
// What a run gets: { how_we_work, your_notes }
export const forAgent = (b, brandId, agent) => ({ how_we_work: hidePeople(read(b, brandId).text), your_notes: agent ? hidePeople(read(b, brandId, agent).text) : '' });
export function save(b, brandId, agent, text, user) {
  const no = notOwner(b, user); if (no) return no; if (typeof text !== 'string' || typeof agent !== 'string') return { error: 'Write the page as words.' }; const t = words(text), over = long(t) - MOST; if (!b.brands.own(Number(brandId) || 0)) return { error: "Can't find that brand." };
  if (over > 0) return { error: `The page is full: ${over} ${over === 1 ? 'letter' : 'letters'} too many. Take a line out first.` };
  return b.undo.around(user, () => {
    const had = row(b, brandId, agent); if (had) noteRow(b, 'agent_notes', had.r); ask(b, 'INSERT INTO agent_notes (brand_id,agent,text,at,user_id) VALUES (?,?,?,?,?) ON CONFLICT (brand_id,agent) DO UPDATE SET text=excluded.text, at=excluded.at, user_id=excluded.user_id').run(Number(brandId), agent, t, b.now(), user.id);
    if (!had) noteRow(b, 'agent_notes', row(b, brandId, agent).r, null); return { ok: true, said: 'Saved' };
  });
}
