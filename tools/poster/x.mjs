// x.mjs — posts to X through its official API: sending what was approved, and fetching results. Signing in and the budget are in base/x.mjs.
// A post is claimed before it is sent. If X's answer is lost, it is never sent again: the app looks for it on the profile, then a person does.
import { broke, LIMIT, makeLink, money, NO_CREDIT, NO_KEYS, NOT_SENT, PRICE, spend } from '../../base/x.mjs';
import { limitFor } from './budget.mjs';
import { settings } from './db.mjs';
import { findPeople, tooDear, wrongWord } from './people.mjs';
import { APART, due, finishPosting, found, refused, replan, saveResults, startPosting, VOICES } from './posts.mjs';
import { hasLink } from './rules.mjs';

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, PAUSE = 10 * MIN, LONG = 30 * MIN;
const LAST = '22:30', LOOK = { from: 2 * MIN, every: 30 * MIN, until: 3 * HOUR }, RESULTS = { from: 2 * DAY, until: 14 * DAY, every: 6 * HOUR }, HELD = { from: 10 * MIN, every: 3 * HOUR, until: DAY + 3 * HOUR };
// X's words for trouble with the app or the account, not with the post
const NOT_THE_POST = /client-forbidden|missing-scopes|unsupported-authentication|\b(suspended|locked)\b/i;
const plain = (s) => String(s ?? '').normalize('NFC').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

// link: the connection of the base. A test without one gets its own
export function makeX({ O, now, link, ...own }) {
  const { state, set, keys, account, update, call, startConnect, disconnect, callback } = link ??= makeLink({ O, now, ...own });
  let busy = false, wait = 0; const looked = new Map(), sought = new Map(), pause = new Map(), noes = new Map(); // pause: one account waits. noes: refusals in a row
  const later = (problem, ms = PAUSE) => { wait = now() + ms; set({ problem }); };
  const well = () => { if (state().problem) set({ problem: null }); };
  // trouble with one account must not stop the other
  const rest = (voice, a, why) => { pause.set(voice, now() + LONG); update(voice, a, { problem: `X refused @${a.name}: ${why}` }); };

  const finishConnect = (answer) => link.finishConnect(answer, (voice) => { wait = 0; set({ problem: null }); pause.delete(voice); noes.delete(voice); });
  function switchOn(on, user) {
    if (typeof on !== 'boolean') return { error: 'Choose on or off.' };
    if (on && !keys()) return { error: NO_KEYS };
    if (on && !VOICES.some(account)) return { error: 'Connect an account first.' };
    if (on !== state().on) { set({ on, since: now(), problem: null }); if (on) replan(O, now()); O.log({ userId: user.id, action: `posting to X switched ${on ? 'on' : 'off'}` }); }
    wait = 0; pause.clear(); return { ok: true };
  }
  function problemNow() { // the one a person can do something about comes first
    const { problem, accounts } = state(), names = settings(O).accounts, lost = VOICES.find(v => accounts[v] && !account(v)); if (lost) return `X needs ${names[lost]} to be connected again in Settings.`;
    const waiting = O.db.prepare(`SELECT 1 FROM poster_posts WHERE voice=? AND status='approved' AND posting_at IS NULL AND held=0 AND x_error IS NULL`), missing = VOICES.find(v => !accounts[v] && waiting.get(v));
    const spent = VOICES.every(v => !limitFor(O, v, now())) && (money(O).used >= money(O).budget - PRICE.post ? 'The budget in Settings is used up.' : 'The budget in Settings leaves no post for today.');
    return problem || spent || VOICES.map(v => accounts[v]?.problem).find(Boolean) || (missing ? `${names[missing]} is not connected. Connect it in Settings.` : null);
  }
  const view = () => { const { on, accounts } = state(), names = settings(O).accounts; return { on, problem: on ? problemNow() : null, keys: !!keys(), callback, accounts: Object.fromEntries(VOICES.map(v => [v, { name: names[v], connected: !!account(v), lost: !!accounts[v] && !account(v) }])) }; };

  const tokenFor = async (voice) => { const { token, why } = await link.tokenFor(voice); if (why) later(why); return token; };

  // ---------- posting ----------
  const clock = (t) => new Date(t + 330 * MIN).toISOString().slice(11, 16);
  function nextFor(voice) {
    const t = now(), name = settings(O).accounts[voice];
    const last = O.db.prepare(`SELECT MAX(MAX(ifnull(posting_at,0), ifnull(posted_at,0))) t FROM poster_posts WHERE voice=?`).get(voice).t ?? 0; if (t - last < APART) return null;
    return due(O, t).find(p => p.account === name && (clock(t) <= LAST || t - p.at < APART));
  }
  async function post(voice) {
    if (!account(voice) || now() < (pause.get(voice) ?? 0)) return;
    const p = nextFor(voice); if (!p) return;
    if (hasLink(p.text)) return refused(O, p.id, "It has a link, or words joined by a dot that X would turn into one, and X charges about 13 times more for that. Take the link out, or post it by hand.");
    const token = await tokenFor(voice), a = account(voice); if (!token || !a || !state().on) return; // it may have been switched off meanwhile
    if (startPosting(O, p.id, p.seen, now()).error) return;
    const release = () => finishPosting(O, p.id, { not_posted: true }, now()), paid = () => spend(O, PRICE.post, { voice, post: p.id, at: now() });
    let r;
    try { r = await call('POST', '/2/tweets', { token, json: { text: p.text } }); }
    catch (e) { if (NOT_SENT.has(e.cause?.code)) { release(); later("X can't be reached."); } else paid(); return; } // any other failure: it may be on X
    const type = String(r.body.type ?? ''), why = String(r.body.detail || r.body.title || '').slice(0, 300);
    if (r.ok) { paid(); if (/^\d+$/.test(r.body.data?.id ?? '')) { finishPosting(O, p.id, { url: `https://x.com/${a.name}/status/${r.body.data.id}` }, now()); noes.delete(voice); update(voice, a, { problem: null }); well(); } return; }
    if (r.status >= 500 || r.status === 408) return void paid(); // it may be on X
    release();
    if (r.status === 401) return void update(voice, a, { lost: true });
    if (r.status === 402) return later(NO_CREDIT, LONG);
    if (r.status === 429) return /usage-capped/.test(type) ? later(LIMIT, LONG) : later('X asked the app to wait.', r.after ? r.after * 1000 : 15 * MIN);
    const times = /duplicate/i.test(why) ? 0 : (noes.get(voice) ?? 0) + 1; noes.set(voice, times); // the same answer to two different posts is not about their words
    if (NOT_THE_POST.test(`${type} ${why}`) || times > 1) return rest(voice, a, why || r.status);
    refused(O, p.id, why || `X answered ${r.status}.`);
  }
  // posts sent without a clear answer: is it on the profile?
  async function look(voice) {
    const t = now(), a = account(voice), rows = a ? O.db.prepare(`SELECT id, text, posting_at FROM poster_posts WHERE voice=? AND status='approved' AND posting_at BETWEEN ? AND ?`).all(voice, t - LOOK.until, t - LOOK.from).filter(p => t - (looked.get(p.id) ?? 0) >= LOOK.every) : [];
    if (!rows.length) return;
    const token = await tokenFor(voice); if (!token) return;
    for (const p of rows) looked.set(p.id, t);
    const r = await call('GET', `/2/users/${a.id}/tweets?max_results=10&exclude=replies,retweets&tweet.fields=created_at`, { token }); if (!r.ok) return; spend(O, PRICE.read * (r.body.data ?? []).length, { voice, at: t });
    for (const p of rows) { const hit = (r.body.data ?? []).find(x => plain(x.text) === plain(p.text) && Date.parse(x.created_at) >= p.posting_at - MIN); if (hit) finishPosting(O, p.id, { url: `https://x.com/${a.name}/status/${hit.id}` }, Date.parse(hit.created_at)); }
  }
  // posts a person scheduled on X itself: once their time has passed, are they on the profile?
  async function seek(voice) {
    const t = now(), a = account(voice); if (!a || broke(O) || t - (sought.get(voice) ?? 0) < HELD.every) return;
    const rows = O.db.prepare(`SELECT id, text, created_at, at FROM poster_posts WHERE voice=? AND held=1 AND status IN ('draft','approved')`).all(voice); if (!rows.some(p => p.at && t - p.at >= HELD.from && t - p.at < HELD.until)) return;
    const token = await tokenFor(voice); if (!token) return; sought.set(voice, t);
    const r = await call('GET', `/2/users/${a.id}/tweets?max_results=10&exclude=replies,retweets&tweet.fields=created_at`, { token }); if (!r.ok) return; spend(O, PRICE.read * (r.body.data ?? []).length, { voice, at: t });
    for (const p of rows) { const hit = (r.body.data ?? []).find(x => plain(x.text) === plain(p.text) && Date.parse(x.created_at) >= p.created_at); if (hit) found(O, p.id, `https://x.com/${a.name}/status/${hit.id}`, Date.parse(hit.created_at)); }
  }
  // each post's numbers, once, two days after it went out. A post deleted from X is asked for until it is two weeks old, which costs nothing
  async function results() {
    const t = now(); if (broke(O) || t - state().resultsAt < RESULTS.every) return;
    const rows = O.db.prepare(`SELECT id, voice, post_url FROM poster_posts WHERE status='posted' AND results_at IS NULL AND post_url LIKE '%/status/%' AND posted_at BETWEEN ? AND ? ORDER BY posted_at LIMIT 100`).all(t - RESULTS.until, t - RESULTS.from); if (!rows.length) return;
    const token = await tokenFor(VOICES.find(account)); if (!token) return;
    set({ resultsAt: t });
    const byX = new Map(rows.map(p => [p.post_url.match(/\/status\/(\d+)/)?.[1], p])), r = await call('GET', `/2/tweets?ids=${[...byX.keys()].join(',')}&tweet.fields=public_metrics`, { token }); if (!r.ok) return;
    for (const { id, public_metrics: m } of r.body.data ?? []) {
      const p = byX.get(id), mine = p?.id; spend(O, PRICE.read, { voice: p?.voice, post: mine, at: t }); if (!m || !O.db.prepare('SELECT 1 FROM poster_posts WHERE id=? AND results_at IS NULL').get(mine ?? 0)) continue;
      saveResults(O, mine, { views: m.impression_count, likes: m.like_count, replies: m.reply_count, saves: m.bookmark_count }, null, t);
    }
  }

  async function run() {
    if (busy || now() < wait || !state().on) return;
    if (!keys()) return later(NO_KEYS);
    busy = true;
    try { for (const v of VOICES) { await look(v); await seek(v); if (now() >= wait) await post(v); } if (now() >= wait) await results(); if (now() >= wait && ![NO_CREDIT, LIMIT].includes(state().problem)) well(); }
    catch (e) { if (e.name === 'TypeError' || e.name === 'TimeoutError') later("X can't be reached."); else throw e; } // reading or renewing failed, nothing was being posted
    finally { busy = false; }
  }
  // The owner looks for people. It waits its turn with posting, so the sign-in is never renewed twice at the same time
  async function find({ word, more }, user) {
    const said = typeof word === 'string' ? word.trim() : word, no = (!more && wrongWord(said)) || tooDear(O) || (!keys() && NO_KEYS) || (!VOICES.some(account) && 'Connect an account first.') || (busy && 'The app is talking to X just now. Try again in a minute.');
    if (no) return { error: no };
    busy = true;
    try {
      const token = await tokenFor(VOICES.find(account)); if (!token) return { error: 'X did not accept the sign-in. Try again, or connect the account again.' };
      return await findPeople(O, { word: said, more: !!more }, { get: (path) => call('GET', path, { token }), user, now: now() });
    } catch (e) { if (e.name === 'TypeError' || e.name === 'TimeoutError') return { error: "X can't be reached. Try again." }; throw e; }
    finally { busy = false; }
  }
  return { startConnect, finishConnect, disconnect, switchOn, view, run, find };
}
