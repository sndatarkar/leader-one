// x.mjs — posts to X through its official API: signing in to each account, sending what was approved, and fetching results.
// A post is claimed before it is sent. If X's answer is lost, it is never sent again: the app looks for it on the profile, then a person does.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { broke, limitFor, money, PRICE, spend } from './budget.mjs';
import { settings } from './db.mjs';
import { findPeople, tooDear, wrongWord } from './people.mjs';
import { APART, due, finishPosting, found, refused, replan, saveResults, startPosting, VOICES } from './posts.mjs';
import { hasLink } from './rules.mjs';

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, PAUSE = 10 * MIN, LONG = 30 * MIN;
const LAST = '22:30', SIGN_IN = 10 * MIN, LOOK = { from: 2 * MIN, every: 30 * MIN, until: 3 * HOUR }, RESULTS = { from: 2 * DAY, until: 14 * DAY, every: 6 * HOUR }, HELD = { from: 10 * MIN, every: 3 * HOUR, until: DAY + 3 * HOUR };
const SCOPES = 'tweet.read tweet.write users.read offline.access', NO_KEYS = 'Add X_CLIENT_ID and X_CLIENT_SECRET to the .env file first.';
const NOT_SENT = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'UND_ERR_CONNECT_TIMEOUT']); // the request never left, so the post can't be on X
// X's words for trouble with the app or the account, not with the post
const NOT_THE_POST = /client-forbidden|missing-scopes|unsupported-authentication|\b(suspended|locked)\b/i;
const NO_CREDIT = 'X has no credit left for this app. Add some in the X Developer Console.', LIMIT = 'The spending limit set in the X Developer Console is used up.';
const plain = (s) => String(s ?? '').normalize('NFC').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const same = (a, b) => a?.toLowerCase() === b?.toLowerCase();

// The tokens change every two hours, so they can't live in .env. They are locked with the Client Secret, so a copy of leads.db alone can't post.
const lockKey = (secret) => createHash('sha256').update(`poster-x:${secret}`).digest();
function seal(o, secret) { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', lockKey(secret), iv), data = Buffer.concat([c.update(JSON.stringify(o)), c.final()]); return Buffer.concat([iv, c.getAuthTag(), data]).toString('base64'); }
function unseal(s, secret) { try { const b = Buffer.from(s, 'base64'), d = createDecipheriv('aes-256-gcm', lockKey(secret), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()])); } catch { return null; } }

export function makeX({ O, secret, callback, send = fetch, now, base = 'https://api.x.com' }) {
  let busy = false, wait = 0; const pending = new Map(), looked = new Map(), sought = new Map(), pause = new Map(), noes = new Map(); // pause: one account waits. noes: refusals in a row
  const state = () => ({ on: false, since: 0, problem: null, resultsAt: 0, accounts: {}, ...O.getSetting('poster_x', {}) });
  const set = (change) => O.setSetting('poster_x', { ...state(), ...change });
  const setAccount = (voice, a) => { const accounts = { ...state().accounts, [voice]: a }; if (!a) delete accounts[voice]; set({ accounts }); };
  const keys = () => { const { xId, xSecret } = secret(); return xId && xSecret ? { id: xId, secret: xSecret } : null; };
  const account = (voice) => { const a = state().accounts[voice]; return a && !a.lost && same(`@${a.name}`, settings(O).accounts[voice]) ? a : null; };
  // the owner may disconnect or connect again while X is answering, so a late answer changes only the sign-in it was about
  const update = (voice, a, change) => { const current = state().accounts[voice]?.sealed === a.sealed; if (current) setAccount(voice, { ...a, ...change }); return current; };
  const later = (problem, ms = PAUSE) => { wait = now() + ms; set({ problem }); };
  const well = () => { if (state().problem) set({ problem: null }); };
  // trouble with one account must not stop the other
  const rest = (voice, a, why) => { pause.set(voice, now() + LONG); update(voice, a, { problem: `X refused @${a.name}: ${why}` }); };

  async function call(method, path, { token, form, json } = {}) {
    const k = keys(), res = await send(base + path, { method, redirect: 'error', signal: AbortSignal.timeout(60_000), body: form ? new URLSearchParams(form).toString() : json && JSON.stringify(json),
      headers: { Authorization: token ? `Bearer ${token}` : `Basic ${Buffer.from(`${k.id}:${k.secret}`).toString('base64')}`, ...(form && { 'Content-Type': 'application/x-www-form-urlencoded' }), ...(json && { 'Content-Type': 'application/json' }) } });
    return { ok: res.ok, status: res.status, after: Number(res.headers.get('retry-after')) || 0, body: (await res.json().catch(() => null)) ?? {} };
  }
  const forget = (token) => call('POST', '/2/oauth2/revoke', { form: { token } }).catch(() => {}); // best effort: the owner can also remove the app on X
  const lock = (t, old) => ({ sealed: seal({ access: t.access_token, refresh: t.refresh_token || old }, keys().secret), expires: now() + (Number(t.expires_in) || 7200) * 1000 });

  // ---------- signing in ----------
  function startConnect(voice, user) {
    if (!VOICES.includes(voice)) return { error: 'Choose an account.' };
    const k = keys(); if (!k) return { error: NO_KEYS };
    const code = randomBytes(24).toString('base64url'), verifier = randomBytes(48).toString('base64url');
    for (const [c, p] of pending) if (p.voice === voice) pending.delete(c);
    pending.set(code, { voice, verifier, user, at: now() });
    return { url: `https://x.com/i/oauth2/authorize?${new URLSearchParams({ response_type: 'code', client_id: k.id, redirect_uri: callback, scope: SCOPES, state: code, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' })}` };
  }
  // X sends the browser here without a login, so only the one-time code from startConnect opens it
  async function finishConnect({ state: code, code: grant, error }) {
    const p = pending.get(code); pending.delete(code);
    if (!p || now() - p.at > SIGN_IN || !keys()) return { error: 'This sign-in is no longer open. Click Connect again.' };
    if (error || !grant) return { error: 'X was not given access. Click Connect again.' };
    try {
      const t = await call('POST', '/2/oauth2/token', { form: { grant_type: 'authorization_code', code: grant, redirect_uri: callback, code_verifier: p.verifier } });
      if (!t.ok || !t.body.access_token || !t.body.refresh_token) return { error: `X refused the sign-in (${t.status}). Check the Client ID and Secret in .env, then click Connect again.` };
      const me = await call('GET', '/2/users/me', { token: t.body.access_token }), { id, username } = me.body.data ?? {}; if (me.ok) spend(O, PRICE.user, { voice: p.voice, at: now() });
      if (!/^\d+$/.test(id ?? '')) return { error: me.status === 402 ? 'X has no credit left for this app. Add some in the X Developer Console, then click Connect again.' : `X didn't say which account this is (${me.status}). Click Connect again.` };
      const want = settings(O).accounts[p.voice];
      if (!same(`@${username}`, want)) { await forget(t.body.refresh_token); return { error: `You signed in as @${username}, but this is for ${want}. Switch account on X, then click Connect again.` }; }
      setAccount(p.voice, { name: username, id, ...lock(t.body) }); wait = 0; set({ problem: null }); pause.delete(p.voice); noes.delete(p.voice); O.log({ userId: p.user.id, action: 'X account connected', detail: { voice: p.voice } });
      return { ok: true, name: `@${username}` };
    } catch { return { error: "X can't be reached. Click Connect again." }; }
  }
  async function disconnect(voice, user) {
    const a = state().accounts[voice]; if (!a) return { error: 'This account is not connected.' };
    setAccount(voice, null); O.log({ userId: user.id, action: 'X account disconnected', detail: { voice } });
    const t = keys() && unseal(a.sealed, keys().secret); if (t) await forget(t.refresh);
    return { ok: true };
  }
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

  // A token that works now, or null. A renewal gives a new refresh token and ends the old one, so it is saved at once.
  async function tokenFor(voice) {
    const a = account(voice), t = a && unseal(a.sealed, keys().secret); if (!t) { if (a) update(voice, a, { lost: true }); return null; }
    if (a.expires - now() > 5 * MIN) return t.access;
    const r = await call('POST', '/2/oauth2/token', { form: { grant_type: 'refresh_token', refresh_token: t.refresh } });
    if (r.ok && r.body.access_token) return update(voice, a, lock(r.body, t.refresh)) ? r.body.access_token : null;
    if (r.status === 400 || r.status === 401) update(voice, a, { lost: true }); else later(`X answered ${r.status} when renewing the sign-in.`);
    return null;
  }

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
