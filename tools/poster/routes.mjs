// routes.mjs — /api/poster/*. The base checks the login and who may use each address.
import { NAME } from '../../base/name.mjs';
import { costs, money, saveMoney } from '../../base/x.mjs';
import { asked, decide, editing, opened } from './agent.mjs';
import { allowExtra, closeLost, lastRound } from './claude.mjs';
import { community, switchCommunity } from './community.mjs';
import { agentSettings, auto, BRAND, saveAgentWords, setPassed, settings, switchAuto } from './db.mjs';
import { people } from './people.mjs';
import { addPhoto, photo, photos, removePhoto, showPicture } from './pictures.mjs';
import { approve, approveMany, backToDraft, calendar, dropPicture, editPost, hold, LANES, markPosted, plan, posted, saveResults, setTime, skip, undoable, VOICES, writeHistory, writePost } from './posts.mjs';
import { addNote, notes, removeNote, takeIdeas } from './sources.mjs';

// Ideas from other tools come into the box, posts that are out go into the history, and a round whose run is over is closed
export function keepUp(b) { closeLost(b, b.now()); takeIdeas(b); writeHistory(b, BRAND); }

function saveSettings(O, b, user) {
  const lines = (v) => String(v ?? '').replace(/\r\n?/g, '\n').trim(), both = (o, f) => o && typeof o === 'object' ? Object.fromEntries(VOICES.map(v => [v, f(o[v])])) : null;
  const accounts = both(b.accounts, a => String(a ?? '').trim()); if (!accounts || VOICES.some(v => !/^@\w{1,15}$/.test(accounts[v]))) return { error: 'An account name looks like @name.' };
  const minutes = (t) => { const [h, m] = t.time.split(':').map(Number); return h * 60 + m; };
  const times = both(b.times, list => (Array.isArray(list) ? list : []).map(t => ({ time: String(t?.time ?? '').trim().replace(/^0(?=\d:)/, ''), lane: t?.lane })).sort((x, y) => minutes(x) - minutes(y)));
  if (!times || VOICES.some(v => !times[v].length || times[v].length > 10 || times[v].some(t => !/^(1?\d|2[0-3]):[0-5]\d$/.test(t.time) || ![...LANES, 'any'].includes(t.lane)) || new Set(times[v].map(t => t.time)).size !== times[v].length)) return { error: 'Each line needs a time and what goes there, like "9:30 planned". Use each time once.' };
  const limits = both(b.limits, Number); if (!limits || VOICES.some(v => !Number.isInteger(limits[v]) || limits[v] < 1 || limits[v] > 20)) return { error: 'The daily limit is a number from 1 to 20.' };
  const searches = (Array.isArray(b.searches) ? b.searches : []).map(q => String(q ?? '').trim()); if (searches.length !== 21 || searches.some(q => !q || q.length > 200)) return { error: 'There must be 21 search questions, one on each line.' };
  const brandRules = lines(b.brandRules), facts = lines(b.facts), dates = lines(b.dates);
  if (!brandRules || !facts) return { error: 'Brand rules and product facts can\'t be empty.' }; if ([brandRules, facts, dates].some(t => t.length > 8000)) return { error: 'One of these is too long.' };
  return O.together(() => {
    const r = O.brands.setPosts(BRAND, { facts, rules: brandRules, posts: { accounts, searches } }, user); if (r.error) return r;
    O.setSetting('poster', { ...O.getSetting('poster', {}), times, limits, dates }); O.log({ userId: user.id, action: 'poster settings saved' });
    return { ok: true };
  });
}

// What each address does, and who may use it. change: with an Undo. said: the message after the button
export function posterRoutes(b, { sender, x }) {
  const now = b.now, { secrets } = b.outside, team = (method, path, run) => ({ method, path, who: 'team', run }), owner = (method, path, run) => ({ method, path, who: 'owner', run });
  // keepUp comes first as well: what is already out gets its line in the history outside this Undo
  const change = (user, said, act) => (keepUp(b), undoable(b, user, (note) => { const r = act(note); if (r.error) return r; plan(b, now()); keepUp(b); return { said: typeof said === 'function' ? said(r) : said, ...r }; }));
  const post = (who, what, said, act) => who('POST', `/posts/:id/${what}`, ({ user, params: { id }, body }) => change(user, () => (typeof said === 'function' ? said(body) : said), (note) => { note('poster_posts', id); return act(id, body, user); }));
  const status = (id) => b.db.prepare('SELECT status FROM poster_posts WHERE id=?').get(Number(id) || 0)?.status;
  return [
    team('GET', '/calendar', ({ user, query: q }) => { keepUp(b); const t = now(), c = calendar(b, t, { from: q.from || undefined, days: q.days || undefined }); if (c.error) return c; for (const list of ['posts', 'attention', 'unplaced']) c[list] = c[list].map(p => asked(b, p));
      return { ...c, ...notes(b, t, user), last: lastRound(b), community: community(b), x: x.view(), money: money(b) }; }),
    team('GET', '/posted', () => ({ ...posted(b, now()), money: money(b), costs: costs(b, now()) })),
    team('POST', '/ideas', ({ user, body }) => change(user, 'Added', () => addNote(b, body.text, user, now()))),
    team('POST', '/ideas/:id/remove', ({ user, params }) => change(user, 'Removed', (note) => { note('poster_ideas', params.id); return removeNote(b, params.id, user); })),
    post(team, 'save', 'Saved', (id, d, user) => editing(b, id) ?? editPost(b, id, { text: d.text, firstReply: d.firstReply, seen: d.seen }, user, now())),
    post(team, 'posted', 'Marked as posted', (id, d, user) => markPosted(b, id, { url: d.url }, user, now())),
    post(team, 'results', 'Saved', (id, d, user) => saveResults(b, id, d, user, now())),
    owner('POST', '/posts', ({ user, body }) => change(user, 'Draft saved', () => writePost(b, body, user, now()))),
    post(owner, 'approve', 'Approved', (id, d, user) => typeof d.seen !== 'string' ? { error: 'Load this page again, and read the post first.' } : decide(b, id, { result: 'approved' }, user, () => approve(b, id, { confirmed: d.confirmed, seen: d.seen, picture: d.picture }, user, now()))),
    owner('POST', '/posts/:id/skip', ({ user, params: { id }, body }) => { const said = status(id) === 'approved' ? 'Stopped' : 'Skipped'; return change(user, said, (note) => { note('poster_posts', id); return decide(b, id, { result: 'skipped', reason: body.reason }, user, () => skip(b, id, body.reason, user)); }); }),
    post(owner, 'back', 'Back in drafts', (id, d, user) => backToDraft(b, id, user, now())),
    post(owner, 'hold', (d) => `${NAME} will ${d.on ? 'leave' : 'post'} it`, (id, d, user) => hold(b, id, d.on, user)),
    post(owner, 'time', 'Time saved', (id, d, user) => setTime(b, id, d.at, user, now())),
    owner('POST', '/approve-many', ({ user, body }) => change(user, (r) => `${r.approved} approved${r.left ? `, ${r.left} left to look at again` : ''}`, () => approveMany(b, body.posts, user, now(), (id, work) => decide(b, id, { result: 'approved' }, user, work)))),
    post(team, 'no-picture', 'Picture taken out', (id, d, user) => editing(b, id) ?? dropPicture(b, id, { seen: d.seen }, user)),
    team('GET', '/posts/:id/picture', ({ params }) => showPicture(b, params.id)),
    team('POST', '/opened', ({ user, body }) => opened(b, body.ids, user)),
    owner('POST', '/extra', ({ body }) => allowExtra(b, body.kind)),
    owner('GET', '/settings', () => { const { brand, ...s } = settings(b); return { ...s, community: community(b), x: x.view(), people: people(b), agent: agentSettings(b), photos: photos(b), auto: { on: auto(b).on }, money: money(b) }; }),
    owner('POST', '/settings', ({ user, body }) => saveSettings(b, body, user)),
    owner('POST', '/agent', ({ user, body }) => saveAgentWords(b, body, user)),
    owner('POST', '/agent/trial', ({ user, body }) => { const r = setPassed(b, body.passed, user); if (r.ok) plan(b, now()); return r; }),
    owner('GET', '/photos/:id', ({ params }) => photo(b, params.id)),
    owner('POST', '/photos', ({ user, body }) => addPhoto(b, body, user)),
    owner('POST', '/photos/:id/remove', ({ user, params }) => removePhoto(b, params.id, user)),
    owner('POST', '/community', ({ user, body }) => { const r = switchCommunity(b, body.on, secrets().communityKey, user, now()); if (r.ok) sender.retry(); return r; }),
    owner('POST', '/auto', ({ user, body: d }) => { const r = [d.budget, d.until, d.rate].every(v => v === undefined) ? { ok: true } : saveMoney(b, d, user, now()); return r.error || d.on === undefined ? r : switchAuto(b, d.on, user, now()); }),
    owner('POST', '/x', ({ user, body }) => x.switchOn(body.on, user)),
    owner('POST', '/x/people', ({ user, body }) => x.find(body, user)),
    owner('POST', '/x/connect', ({ user, body }) => x.startConnect(body.voice, user)),
    owner('POST', '/x/disconnect', ({ user, body }) => x.disconnect(body.voice, user)),
  ];
}
