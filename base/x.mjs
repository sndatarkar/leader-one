// The connection to X, for every tool: signing in to each account, renewing that, asking X, and what it costs.
// Poster posts through it and Listener reads through it. What is posted, and when, is decided in Poster.
// The sign-ins, the budget and the costs stay under Poster's old names (poster_x, poster_money, poster_costs), so an older version still finds them.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { MEETICULOUS, own } from './brands.mjs';

const MIN = 60_000, DAY = 86_400_000, IST = 19_800_000, SIGN_IN = 10 * MIN;
const SCOPES = 'tweet.read tweet.write users.read offline.access';
export const VOICES = ['founder', 'brand'];
export const NO_KEYS = 'Add X_CLIENT_ID and X_CLIENT_SECRET to the .env file first.';
export const NO_CREDIT = 'X has no credit left for this app. Add some in the X Developer Console.', LIMIT = 'The spending limit set in the X Developer Console is used up.';
export const NOT_SENT = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'UND_ERR_CONNECT_TIMEOUT']); // the request never left this PC
const same = (a, b) => a?.toLowerCase() === b?.toLowerCase();

// ---------- the money ----------
// X's prices in dollars, from its price list in December 2026. Its console has the real balance
export const PRICE = { post: 0.015, read: 0.005, user: 0.01 };
const istDay = (ms) => new Date(ms + IST).toISOString().slice(0, 10), isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d ?? '') && !Number.isNaN(Date.parse(d)) && new Date(Date.parse(d)).toISOString().startsWith(d);
export const tidy = (n) => Math.round(n * 1000) / 1000;
// the saved "used" is what was spent before each cost was kept. rate: rupees for one dollar
const saved = (O) => ({ budget: 22, until: '2027-03-31', used: 0, rate: 93, ...O.getSetting('poster_money', {}) });
export const money = (O) => ({ ...saved(O), used: tidy(saved(O).used + O.db.prepare('SELECT ifnull(SUM(usd),0) n FROM poster_costs').get().n) });
export const broke = (O) => money(O).used >= money(O).budget;
export const spend = (O, usd, { voice = null, post = null, at }) => (usd ? Number(O.db.prepare('INSERT INTO poster_costs (at,voice,post_id,usd) VALUES (?,?,?,?)').run(at, voice, post, usd).lastInsertRowid) : null);
const correct = (O, id, usd) => (usd ? O.db.prepare('UPDATE poster_costs SET usd=? WHERE id=?').run(usd, id) : O.db.prepare('DELETE FROM poster_costs WHERE id=?').run(id));
export function costs(O, now) {
  const day = istDay(now), since = (d) => Date.parse(`${d}T00:00:00+05:30`), sum = O.db.prepare('SELECT ifnull(SUM(usd),0) n FROM poster_costs WHERE voice=? AND at>=?'), of = (v) => (from) => tidy(sum.get(v, from).n);
  return { ...Object.fromEntries(VOICES.map(v => [v, { today: of(v)(since(day)), month: of(v)(since(`${day.slice(0, 7)}-01`)), all: of(v)(0) }])), earlier: saved(O).used };
}
export function saveMoney(O, { budget, until, rate }, user, now) {
  const m = saved(O), b = Number(budget ?? m.budget), d = until ?? m.until, r = Number(rate ?? m.rate);
  if (!(b >= 1 && b <= 1000)) return { error: 'The budget is a number from 1 to 1000.' }; if (!isDay(d) || d < istDay(now)) return { error: 'Choose an end date that is still to come.' };
  if (!(r >= 10 && r <= 1000)) return { error: 'One dollar in rupees is a number from 10 to 1000.' };
  O.setSetting('poster_money', { ...m, budget: Math.round(b * 100) / 100, until: d, rate: Math.round(r * 100) / 100 }); O.log({ userId: user.id, action: 'poster budget saved' }); return { ok: true };
}
const over = (O, now) => istDay(now) > money(O).until;
export const daysLeft = (O, now) => Math.max(1, (Date.parse(money(O).until) - Date.parse(istDay(now))) / DAY + 1); // today is one of them

// ---------- the sign-ins ----------
// The tokens change every two hours, so they can't live in .env. They are locked with the Client Secret, so a copy of leads.db alone can't post.
const lockKey = (secret) => createHash('sha256').update(`poster-x:${secret}`).digest();
function seal(o, secret) { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', lockKey(secret), iv), data = Buffer.concat([c.update(JSON.stringify(o)), c.final()]); return Buffer.concat([iv, c.getAuthTag(), data]).toString('base64'); }
function unseal(s, secret) { try { const b = Buffer.from(s, 'base64'), d = createDecipheriv('aes-256-gcm', lockKey(secret), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()])); } catch { return null; } }

// One for the whole app, because a sign-in that has begun is remembered in here. base: where X is, another address in tests
export function makeLink({ O, secret, callback, send = fetch, now, base = 'https://api.x.com' }) {
  const pending = new Map(), renewing = new Map();
  const state = () => ({ on: false, since: 0, problem: null, resultsAt: 0, accounts: {}, ...O.getSetting('poster_x', {}) }); // all but the accounts is Poster's
  const set = (change) => O.setSetting('poster_x', { ...state(), ...change });
  // ours: the numbers of our own accounts by name. They stay after Disconnect, so a tool that reads never takes our own posts for somebody else's
  const setAccount = (voice, a) => { const had = state().accounts, accounts = { ...had, [voice]: a }, ours = { ...state().ours }; for (const x of [...Object.values(had), a]) if (x?.id) ours[x.name.toLowerCase()] = x.id; if (!a) delete accounts[voice]; set({ accounts, ours }); };
  const keys = () => { const { xId, xSecret } = secret(); return xId && xSecret ? { id: xId, secret: xSecret } : null; };
  const names = () => own(O, MEETICULOUS).posts.accounts;
  const account = (voice) => { const a = state().accounts[voice]; return a && !a.lost && same(`@${a.name}`, names()[voice]) ? a : null; };
  // the owner may disconnect or connect again while X is answering, so a late answer changes only the sign-in it was about
  const update = (voice, a, change) => { const current = state().accounts[voice]?.sealed === a.sealed; if (current) setAccount(voice, { ...a, ...change }); return current; };

  async function call(method, path, { token, form, json } = {}) {
    const k = keys(), res = await send(base + path, { method, redirect: 'error', signal: AbortSignal.timeout(60_000), body: form ? new URLSearchParams(form).toString() : json && JSON.stringify(json),
      headers: { Authorization: token ? `Bearer ${token}` : `Basic ${Buffer.from(`${k.id}:${k.secret}`).toString('base64')}`, ...(form && { 'Content-Type': 'application/x-www-form-urlencoded' }), ...(json && { 'Content-Type': 'application/json' }) } });
    return { ok: res.ok, status: res.status, after: Number(res.headers.get('retry-after')) || 0, body: (await res.json().catch(() => null)) ?? {} };
  }
  const forget = (token) => call('POST', '/2/oauth2/revoke', { form: { token } }).catch(() => {}); // best effort: the owner can also remove the app on X
  const lock = (t, old) => ({ sealed: seal({ access: t.access_token, refresh: t.refresh_token || old }, keys().secret), expires: now() + (Number(t.expires_in) || 7200) * 1000 });

  function startConnect(voice, user) {
    if (!VOICES.includes(voice)) return { error: 'Choose an account.' };
    const k = keys(); if (!k) return { error: NO_KEYS };
    const code = randomBytes(24).toString('base64url'), verifier = randomBytes(48).toString('base64url');
    for (const [c, p] of pending) if (p.voice === voice) pending.delete(c);
    pending.set(code, { voice, verifier, user, at: now() });
    return { url: `https://x.com/i/oauth2/authorize?${new URLSearchParams({ response_type: 'code', client_id: k.id, redirect_uri: callback, scope: SCOPES, state: code, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' })}` };
  }
  // X sends the browser here without a login, so only the one-time code from startConnect opens it. done(voice): once it is saved
  async function finishConnect({ state: code, code: grant, error }, done = () => {}) {
    const p = pending.get(code); pending.delete(code);
    if (!p || now() - p.at > SIGN_IN || !keys()) return { error: 'This sign-in is no longer open. Click Connect again.' };
    if (error || !grant) return { error: 'X was not given access. Click Connect again.' };
    try {
      const t = await call('POST', '/2/oauth2/token', { form: { grant_type: 'authorization_code', code: grant, redirect_uri: callback, code_verifier: p.verifier } });
      if (!t.ok || !t.body.access_token || !t.body.refresh_token) return { error: `X refused the sign-in (${t.status}). Check the Client ID and Secret in .env, then click Connect again.` };
      const me = await call('GET', '/2/users/me', { token: t.body.access_token }), { id, username } = me.body.data ?? {}; if (me.ok) spend(O, PRICE.user, { voice: p.voice, at: now() });
      if (!/^\d+$/.test(id ?? '')) return { error: me.status === 402 ? 'X has no credit left for this app. Add some in the X Developer Console, then click Connect again.' : `X didn't say which account this is (${me.status}). Click Connect again.` };
      const want = names()[p.voice];
      if (!same(`@${username}`, want)) { await forget(t.body.refresh_token); return { error: `You signed in as @${username}, but this is for ${want}. Switch account on X, then click Connect again.` }; }
      setAccount(p.voice, { name: username, id, ...lock(t.body) }); done(p.voice); O.log({ userId: p.user.id, action: 'X account connected', detail: { voice: p.voice } });
      return { ok: true, name: `@${username}` };
    } catch { return { error: "X can't be reached. Click Connect again." }; }
  }
  async function disconnect(voice, user) {
    const a = state().accounts[voice]; if (!a) return { error: 'This account is not connected.' };
    setAccount(voice, null); O.log({ userId: user.id, action: 'X account disconnected', detail: { voice } });
    const t = keys() && unseal(a.sealed, keys().secret); if (t) await forget(t.refresh);
    return { ok: true };
  }

  // { token } that works now, or { token: null }, with why when it may work later. A renewal gives a new refresh token and ends the old one, so it is
  // saved at once, and two that ask at the same time share one renewal
  async function tokenFor(voice) {
    const a = account(voice), t = a && unseal(a.sealed, keys().secret); if (!t) { if (a) update(voice, a, { lost: true }); return { token: null }; }
    if (a.expires - now() > 5 * MIN) return { token: t.access };
    const going = renewing.get(a.sealed); if (going) return going;
    const work = renew(voice, a, t.refresh); renewing.set(a.sealed, work); try { return await work; } finally { renewing.delete(a.sealed); }
  }
  async function renew(voice, a, refresh) {
    const r = await call('POST', '/2/oauth2/token', { form: { grant_type: 'refresh_token', refresh_token: refresh } });
    if (r.ok && r.body.access_token) return { token: update(voice, a, lock(r.body, refresh)) ? r.body.access_token : null };
    if (r.status === 400 || r.status === 401) { update(voice, a, { lost: true }); return { token: null }; }
    return { token: null, why: `X answered ${r.status} when renewing the sign-in.` };
  }
  return { state, set, keys, names, account, update, call, startConnect, finishConnect, disconnect, tokenFor, callback };
}

// ---------- what a tool gets as base.x ----------
// Only these two bring posts and nothing that costs more. ":me" becomes the number of the brand's own account
const READS = /^\/2\/(?:tweets\/search\/recent|users\/:me\/mentions)\?/;
// The address is looked at as it will be sent. It must say how many posts it wants, and never more than is paid for
function mayRead(path, atMost) {
  if (!READS.test(path)) return false; const q = new URL(path, 'http://x').searchParams, n = q.getAll('max_results');
  return !q.has('expansions') && n.length === 1 && /^\d+$/.test(n[0]) && Number(n[0]) <= atMost;
}
export function makeX(b) {
  const link = makeLink({ O: b, secret: () => b.outside.secrets(), callback: b.outside.callback, send: b.outside.xSend, now: b.now, base: b.outside.xApi }), needs = new Map();
  // Dollars the other tools need until the end date. A tool that is switched off needs nothing
  const kept = (tool) => { const off = b.getSetting('toolsOff', []); return [...needs].reduce((sum, [id, usd]) => (id === tool || off.includes(id) ? sum : sum + usd()), 0); };
  const signedIn = (brandId) => (brandId === MEETICULOUS ? link.account('brand') : null); // ponytail: one brand is on X today

  const ours = () => { const { accounts, ours: kept } = link.state(); return { ...kept, ...Object.fromEntries(Object.values(accounts).map(a => [String(a.name).toLowerCase(), a.id])) }; };
  const isOff = (tool) => b.getSetting('toolsOff', []).includes(tool), OFF = 'This tool is switched off.';
  // Why this tool can't read that many posts now, or null. Asked so that a number nobody can read means no
  function whyNot(brandId, { tool, atMost }) {
    if (isOff(tool)) return OFF;
    if (!link.keys()) return NO_KEYS;
    if (!signedIn(brandId)) return `${brandId === MEETICULOUS ? link.names().brand : 'This brand'} is not connected to X. Connect it in the settings of Poster.`;
    const m = money(b), left = m.budget - m.used, cost = atMost * PRICE.read; if (over(b, b.now())) return 'The end date of the budget for X has passed. Choose a new one in the settings of Poster.';
    if (!(left + 1e-9 >= cost)) return 'The budget for X is used up.';
    if (!isOff('poster') && !needs.has('poster')) return "Poster hasn't started, so nobody knows how much your posts need.";
    return left - kept(tool) + 1e-9 >= cost ? null : 'What is left of the budget for X is kept for your posts.';
  }
  // Posts of other people: { posts, usd }, or { error, usd }. usd: what it cost. The most it can cost is saved before X is asked, and put right when the answer
  // is there. So an answer that gets lost, or an app that is closed meanwhile, counts as paid
  async function read(brandId, path, { tool, atMost }) {
    if (!tool || !Number.isInteger(atMost) || atMost < 1 || !mayRead(path, atMost)) throw new Error('This is not something to read from X');
    const no = whyNot(brandId, { tool, atMost }); if (no) return { error: no, usd: 0 };
    const most = tidy(atMost * PRICE.read), id = spend(b, most, { voice: 'brand', at: b.now() }), end = (usd, r) => { if (usd !== most) correct(b, id, usd); return { ...r, usd }; };
    let token, why, r;
    try { ({ token, why } = await link.tokenFor('brand')); } catch { return end(0, { error: "X can't be reached." }); }
    const a = signedIn(brandId); if (!token || !a) return end(0, { error: why ?? 'X did not accept the sign-in. Connect the account again in the settings of Poster.' });
    if (isOff(tool)) return end(0, { error: OFF }); // switched off while the sign-in was renewed
    try { r = await link.call('GET', path.replace(':me', a.id), { token }); }
    catch (e) { return NOT_SENT.has(e.cause?.code) ? end(0, { error: "X can't be reached." }) : end(most, { error: "X didn't answer." }); }
    if (!r.ok) return end(r.status >= 500 || r.status === 408 ? most : 0, { error: r.status === 402 ? NO_CREDIT : r.status === 429 ? (/usage-capped/.test(r.body.type) ? LIMIT : 'X asked the app to wait.') : `X answered ${r.status}${r.body.detail || r.body.title ? `: ${String(r.body.detail || r.body.title).slice(0, 200)}` : ''}.` });
    const posts = Array.isArray(r.body.data) ? r.body.data : r.body.meta?.result_count === 0 ? [] : null; if (!posts) return end(most, { error: "X's answer can't be read." });
    return end(tidy(posts.length * PRICE.read), { posts });
  }
  return { link, read, whyNot, money: () => money(b), name: (brandId) => (brandId === MEETICULOUS ? link.names().brand : null), isOurs: (id) => Object.values(ours()).includes(id), unknownOurs: () => Object.values(link.names()).filter(n => !ours()[n.replace(/^@/, '').toLowerCase()]), connected: (brandId) => !!link.keys() && !!signedIn(brandId), keep: (tool, usd) => { needs.set(tool, usd); } };
}
