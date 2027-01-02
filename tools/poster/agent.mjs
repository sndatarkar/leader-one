// Poster's agent: what waits for it, a post written again after a comment, and what is kept of a person's decision. What the parts are: ARCHITECTURE.md, "The agent of a tool".
// It writes and checks drafts. It can't approve or post, and until the owner ends its trial every post of it is for the owner only.
import { checkRef, hide, wrongWords } from './claude.mjs';
import { agentSettings, BRAND, settings, TRIAL } from './db.mjs';
import { columnsFor, picOf, readPicture, wordsIn } from './pictures.mjs';
import { version } from './posts.mjs';
import { brandTag, hasLink, problems, sentences, smallLetter } from './rules.mjs';

export const TOOL = 'poster';
const EVERY_DAY = { days: [0, 1, 2, 3, 4, 5, 6], from: 540, to: 1320 }; // Poster's own hours, 9:00 to 22:00
const draftOf = (id) => `p${id}`, rowOf = (b, id) => b.db.prepare('SELECT * FROM poster_posts WHERE id=?').get(Number(id) || 0), waitingRow = (b, draft) => { const r = rowOf(b, /^p(\d{1,15})$/.exec(draft)?.[1]); return r?.status === 'draft' && !r.held && !r.posting_at ? r : null; };
const GONE = { error: 'This post is not a draft any more. Leave it out.' };

const POST = `One post for X, at most 280 characters, and what goes with it.
- "text" is the post. "first_reply" is shown under it and may stay empty. "picture_page" is the picture as JSON, or empty. Keep its form: { mood, layout, parts, description } or { photo, description }.
- Normal capitals. No link, long dash or hashtag in the post.
- Keep what makes it different from other posts. Don't turn it into a format that everybody knows.
- Every fact stays as it is. A new one can't be checked here, so don't add any, neither in the post nor in the picture.
- A picture never looks like a message, an app, a bank, the news or anything official. "Less text" means fewer parts and words. Other moods are: riso, signboard, ledger, night, matchbox, quiet. Other layouts are: stack, low, tilt, split.`;

// claude: what makePosterTools gave
export function posterAgent(b, claude) {
  const kind = (d) => ({ uses: {}, hours: EVERY_DAY, web: true, about: () => ({ customerId: null, leadKey: null, brandId: BRAND }), ...d }); // web: true, so it never gets ask_person
  const work = (find) => () => find().map(ref => ({ ref }));

  function fieldsOf(r) { const reply = r.first_reply ?? ''; return { text: r.text, ...(b.hidePeople(reply) === reply && { first_reply: reply }), picture_page: r.picture_json ?? '' }; } // a link with a long number in it stays as it is, and out of sight
  function read(draft) {
    const r = waitingRow(b, draft); if (!r) return null; const s = settings(b), founder = r.voice === 'founder', check = r.check_json && r.checked_version === version(r) ? JSON.parse(r.check_json) : null;
    const facts = { account: s.accounts[r.voice], kind: r.kind, source: r.source_name ?? undefined, facts_in_it: JSON.parse(r.confirm_json), a_check_said: check?.wrong ?? undefined, product_facts: s.facts, ...(founder ? { how_i_write: agentSettings(b).how || undefined } : { brand_rules: s.brandRules }), brand_account: s.accounts.brand };
    return { fields: fieldsOf(r), facts: JSON.parse(JSON.stringify(facts), (k, v) => (typeof v === 'string' ? hide(v) : v)), rules: POST, customerId: null, leadKey: null, brandId: BRAND, agent: r.agent, runId: r.agent_run };
  }

  // What stands in a post now, with who wrote it. This is what "Put it back" brings back
  const wordsOf = (r) => ({ text: r.text, first_reply: r.first_reply, picture_json: r.picture_json, original: r.original, edited: r.edited, agent: r.agent, agent_run: r.agent_run });
  const put = (r, now, before) => b.db.prepare(`UPDATE poster_posts SET text=?, first_reply=?, picture_json=?, picture_print=?, picture_ok=NULL, original=?, edited=?, agent=?, agent_run=?, before_json=?, community_error=NULL, x_error=NULL, owner_only=ifnull(owner_only,?) WHERE id=? AND status='draft'`)
    .run(now.text, now.first_reply, now.picture_json, now.picture_print, now.original, now.edited, now.agent, now.agent_run, JSON.stringify(before), agentSettings(b).passed ? 'A person asked for changes.' : TRIAL, r.id);
  // The other text of the two comes back, whole. A person's words come back as a person's, and the agent's as the agent's
  function earlier(r, fields) {
    const other = JSON.parse(r.before_json ?? 'null'), same = other && other.text === fields.text && (other.picture_json ?? '') === fields.picture_page; if (!same) return { error: "The earlier text isn't known any more." };
    const c = columnsFor(b, other.picture_json ? JSON.parse(other.picture_json) : null, r.voice); if (c.error) return c; put(r, { ...other, ...c }, wordsOf(r)); return { ok: true };
  }
  function save(draft, fields, task) {
    const r = waitingRow(b, draft); if (!r) return GONE; if (task.earlier) return earlier(r, fields);
    const clean = (v) => String(v ?? '').replace(/\r\n?/g, '\n').trim(), text = clean(fields.text), reply = fields.first_reply === undefined ? r.first_reply : clean(fields.first_reply) || null, s = settings(b), now = b.now(); if (!text) return { error: 'The text is empty.' };
    const wrong = problems({ text, kind: r.kind, sourceUrl: r.source_url, sourceDate: r.source_date }, now).filter(x => !['date', 'source'].includes(x.code)); if (wrong.length) return { error: wrong.map(x => x.message).join(' ') };
    const off = reply && problems({ text: reply, kind: 'tip' }, now)[0]; if (off) return { error: `In the first reply: ${off.message}` }; const small = smallLetter(text) ?? smallLetter(reply); if (small) return { error: `Use normal capitals. "${small}" needs a capital letter.` }; if (hasLink(text)) return { error: 'The post has a link, or words joined by a dot that X turns into one. Take it out.' };
    const page = clean(fields.picture_page), kept = page === (r.picture_json ?? ''), p = !page ? {} : kept ? { pic: picOf(r) } : readPicture(b, page, r.voice, now, picOf(r)?.photo); if (p.error) return p;
    const tag = r.voice === 'founder' && brandTag([text, ...wordsIn(p.pic)].join('\n'), s.accounts.brand, s.brand.name); if (tag) return { error: tag };
    const was = picOf(r), own = wrongWords(b, [text, fields.first_reply === undefined ? null : reply, ...wordsIn(p.pic), p.pic?.description], null, [r.text, r.first_reply, ...wordsIn(was), was?.description].join('\n')); if (own) return own;
    const mine = new Set([...sentences(r.text), ...sentences(r.original)]), said = new Set(b.db.prepare('SELECT text, original FROM poster_posts WHERE id<>?').all(r.id).flatMap(x => [...sentences(x.text), ...sentences(x.original)])), again = sentences(text).find(x => x.split(' ').length >= 4 && !mine.has(x) && said.has(x)); if (again) return { error: `Another post already says: "${again}". Say it differently.` };
    const c = columnsFor(b, p.pic ?? null, r.voice); if (c.error) return c; put(r, { text, first_reply: reply, ...c, original: text, edited: 0, agent: task.agent, agent_run: task.runId }, wordsOf(r)); b.log({ action: 'post written again by Claude', detail: { post: r.id } }); return { ok: true };
  }

  return {
    job: 'Writes and checks posts. You approve them',
    kinds: [
      kind({ id: 'round', says: ['round of posts', 'rounds of posts'], most: 1, gather: false, list: 'poster_round', uses: { save_agent_post: (a, run) => claude.roundRef(a.round, run) }, saves: { finish_round: (a, run) => claude.roundRef(a.round, run) }, work: work(claude.waits.rounds) }),
      kind({ id: 'check', says: ['post to check', 'posts to check'], most: 10, limit: 'check', list: 'posts_to_check', saves: { save_check: (a) => checkRef(a.id, a.seen) }, work: work(claude.waits.checks) }),
    ],
    rewrite: { read, save },
    earn: [],
  };
}

// ---------- a person's side ----------
// How the record of decisions calls a post. The agent that drafted it counts, also when it was written again since
function decisionOf(b, r) {
  const by = r.round_id ? b.db.prepare('SELECT agent, agent_run FROM poster_rounds WHERE id=?').get(r.round_id) : null; return { tool: TOOL, draft: draftOf(r.id), ref: draftOf(r.id), kind: 'round', brandId: BRAND, agent: by?.agent ?? null, runId: by?.agent_run ?? null, customerId: null, leadKey: null, before: r.original, after: r.text };
}
// A person has these in front of them
export function opened(b, ids, user) { for (const id of (Array.isArray(ids) ? ids : []).slice(0, 100)) { const r = rowOf(b, id); if (r?.status === 'draft') b.agents.opened(decisionOf(b, r), user); } return { ok: true }; }
// Does it, and keeps what was decided about a draft, inside the Undo of the route. Only the first decision about a post counts, and a second one is never held up by it
export function decide(b, id, d, user, act) {
  const r = rowOf(b, id), x = r && decisionOf(b, r), out = act(); if (out.error || !x) return out;
  const said = r.status === 'draft' && b.agents.decided({ ...x, ...d, ...(d.reason && { reason: d.reason === 'too late' ? 'customer' : 'draft' }) }, user); if (!said || said.error) b.agents.close({ tool: TOOL, ref: x.draft }); // "too late" says nothing about the words
  return out;
}
const commentsOf = (b, id) => b.agents.comments(TOOL, draftOf(id));
// A person can't type into a post while the agent writes it again
export const editing = (b, id) => (commentsOf(b, id)[0]?.state === 'working' ? { error: 'It is being written again now. Stop that first, or wait a moment.' } : null);
// What a person asked to be different, for the screen. The picture of the earlier text is told in its words
export function asked(b, p) {
  if (p.status !== 'draft' || p.held || p.postingAt) return p;
  const comments = commentsOf(b, p.id).slice(0, 1).map(c => { const { text, first_reply, picture_page } = c.before ?? {}, words = picture_page ? wordsIn(JSON.parse(picture_page)) : []; return { ...c, before: c.before && { text, first_reply, ...(picture_page && { picture: `Picture: ${words.length ? words.join(' / ') : JSON.parse(picture_page).description}` }) } }; });
  return { ...p, asked: { comments, why: comments[0]?.state === 'waits' ? b.agents.waits(TOOL, draftOf(p.id)) : null } };
}
