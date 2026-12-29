// poster/routes.mjs — /api/poster/*. The caller has already checked the login and role.
import { allowExtra, lastRound } from './claude.mjs';
import { community, switchCommunity } from './community.mjs';
import { costs, money, saveMoney } from './budget.mjs';
import { auto, settings, switchAuto } from './db.mjs';
import { approve, approveMany, backToDraft, calendar, editPost, hold, LANES, markPosted, posted, saveResults, setTime, skip, VOICES } from './posts.mjs';
import { addNote, notes, removeNote } from './sources.mjs';

const json = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); return true; };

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
  O.setSetting('poster', { accounts, times, limits, searches, brandRules, facts, dates }); O.log({ userId: user.id, action: 'poster settings saved' });
  return { ok: true };
}

export function makePosterRoutes({ O, readBody, secrets = () => ({}), sender, x, now = Date.now }) {
  return async (req, res, url, user) => {
    const p = url.pathname.slice('/api/poster'.length), at = `${req.method} ${p}`, t = now();
    const answer = (r) => json(res, r.error ? 400 : 200, r);
    const body = async () => { try { return JSON.parse((await readBody(req)) || '{}') || {}; } catch { return {}; } };
    if (at === 'GET /calendar') { const q = url.searchParams, c = calendar(O, t, { from: q.get('from') || undefined, days: q.get('days') || undefined }); return answer(c.error ? c : { ...c, ...notes(O, t, user), last: lastRound(O), community: community(O), x: x.view(), money: money(O) }); }
    if (at === 'GET /posted') return json(res, 200, { ...posted(O, t), money: money(O), costs: costs(O, t) });
    if (at === 'GET /settings') return json(res, 200, { ...settings(O), community: community(O), x: x.view(), auto: { on: auto(O).on }, money: money(O) });
    if (at === 'POST /settings') return answer(saveSettings(O, await body(), user));
    if (at === 'POST /community') { const r = switchCommunity(O, (await body()).on, secrets().communityKey, user, t); if (r.ok) sender?.retry(); return answer(r); }
    if (at === 'POST /auto') { const b = await body(), r = [b.budget, b.until, b.rate].every(v => v === undefined) ? { ok: true } : saveMoney(O, b, user, t); return answer(r.error || b.on === undefined ? r : switchAuto(O, b.on, user, t)); }
    if (at === 'POST /x') return answer(x.switchOn((await body()).on, user));
    if (at === 'POST /x/connect') return answer(x.startConnect((await body()).voice, user));
    if (at === 'POST /x/disconnect') return answer(await x.disconnect((await body()).voice, user));
    if (at === 'POST /ideas') return answer(addNote(O, (await body()).text, user, t));
    if (at === 'POST /approve-many') return answer(approveMany(O, (await body()).posts, user, t));
    if (at === 'POST /extra') return answer(allowExtra(O, (await body()).kind));
    const note = req.method === 'POST' && p.match(/^\/ideas\/(\d+)\/remove$/); if (note) return answer(removeNote(O, note[1], user));
    const [, id, what] = (req.method === 'POST' && p.match(/^\/posts\/(\d+)\/(save|approve|skip|back|hold|time|posted|results)$/)) || [];
    if (!id) return false;
    const b = await body();
    return answer({
      save: () => editPost(O, id, { text: b.text, firstReply: b.firstReply, seen: b.seen }, user, t), approve: () => approve(O, id, { confirmed: b.confirmed, seen: b.seen }, user, t),
      skip: () => skip(O, id, b.reason, user), back: () => backToDraft(O, id, user, t), hold: () => hold(O, id, b.on, user), time: () => setTime(O, id, b.at, user, t),
      posted: () => markPosted(O, id, { url: b.url }, user, t), results: () => saveResults(O, id, b, user, t),
    }[what]());
  };
}
