// poster/community.mjs — puts the founder's posts in the Meeticulous community, through a signed webhook to his account.
// A post with facts to check waits for approval. The rest go by themselves, one at each of the founder's times.
import { createHmac } from 'node:crypto';
import { settings } from './db.mjs';
import { expire, unattended } from './posts.mjs';
import { istDay } from './rules.mjs';

const WEBHOOK = 'https://meeticulous-api.onrender.com/api/webhooks/founder-post', MIN = 60_000, DAY = 1440 * MIN, PAUSE = 10 * MIN;
const NO_KEY = 'Add COMMUNITY_WEBHOOK_SECRET to the .env file first.';

export const community = (O) => ({ on: false, since: 0, problem: null, ...O.getSetting('poster_community', {}) });
const set = (O, change) => O.setSetting('poster_community', { ...community(O), ...change });

export function switchCommunity(O, on, secret, user, now) {
  if (typeof on !== 'boolean') return { error: 'Choose on or off.' };
  if (on && !secret) return { error: NO_KEY };
  if (on !== community(O).on) { set(O, { on, since: now, problem: null }); O.log({ userId: user.id, action: `community posting switched ${on ? 'on' : 'off'}` }); }
  return { ok: true };
}

// The next post to send, or nothing. Times that passed before the switch, or while the PC was off, are not made up for.
export function nextPost(O, now) {
  const { on, since } = community(O); if (!on) return null;
  expire(O, now);
  const rows = (where, ...a) => O.db.prepare(`SELECT * FROM poster_posts WHERE voice='founder' AND community_at IS NULL AND community_error IS NULL AND ${where}`).all(...a);
  const out = rows(`status='posted' AND posted_at>=? ORDER BY posted_at LIMIT 1`, Math.max(since, now - DAY))[0]; if (out) return out; // already on X: no need to wait
  const today = istDay(now), midnight = Date.parse(`${today}T00:00:00+05:30`);
  const time = Math.max(...settings(O).times.founder.map(t => { const [h, m] = t.time.split(':'); return midnight + (h * 60 + Number(m)) * MIN; }).filter(t => t <= now));
  if (!(time >= since) || O.db.prepare(`SELECT 1 FROM poster_posts WHERE voice='founder' AND community_at>=?`).get(time)) return null;
  const rank = (r) => (r.status === 'approved' ? 0 : 2) + (r.for_day === today ? 0 : 1);
  return rows(`status IN ('draft','approved') ORDER BY id`).filter(r => !(r.for_day > today) && (r.status === 'approved' || unattended(O, r, now))).sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

// X account names mean nothing in the community, and could name the wrong member there
export function wording(O, r) {
  const brand = settings(O).accounts.brand.toLowerCase(), plain = (s) => s.replace(/(?<![\w.@/-])@(\w+)/g, (tag, name) => tag.toLowerCase() === brand ? 'Meeticulous' : name);
  return [r.text, r.first_reply || r.source_url].filter(Boolean).map(plain).join('\n\n');
}

export function makeCommunity({ O, secret, send = fetch, now = Date.now }) {
  let busy = false, wait = 0;
  async function step() {
    const r = nextPost(O, now()); if (!r) return;
    const later = (problem) => { wait = now() + PAUSE; set(O, { problem }); };
    const key = secret(); if (!key) return later(NO_KEY);
    // the key never changes for a post, so sending it again after a lost answer can't make a second one
    const body = JSON.stringify({ key: `${r.created_at.toString(36)}-${r.id}`, text: wording(O, r) });
    let res, answer = {};
    try {
      res = await send(WEBHOOK, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(60_000), body, headers: { 'Content-Type': 'application/json', 'X-Poster-Signature': `sha256=${createHmac('sha256', key).update(body).digest('hex')}` } });
      answer = (await res.json().catch(() => null)) ?? {};
    } catch { return later("Meeticulous can't be reached."); }
    if (res.ok && /^https:\/\//.test(answer.url)) {
      O.db.prepare('UPDATE poster_posts SET community_at=?, community_url=? WHERE id=?').run(now(), answer.url, r.id);
      set(O, { problem: null }); O.log({ userId: null, action: 'post sent to the community', detail: { post: r.id } }); return;
    }
    if (res.status === 400) { O.db.prepare('UPDATE poster_posts SET community_error=? WHERE id=?').run(String(answer.message || 'It was refused.').slice(0, 300), r.id); return; } // these words will never be taken; an edit clears it
    later({ 401: 'The key in .env is not the one on Meeticulous.', 404: "Meeticulous doesn't have the webhook yet." }[res.status] ?? `Meeticulous answered ${res.status}${answer.message ? `: ${String(answer.message).slice(0, 200)}` : ''}.`);
  }
  return { async run() { if (busy || now() < wait) return; busy = true; try { await step(); } finally { busy = false; } }, retry() { wait = 0; } };
}
