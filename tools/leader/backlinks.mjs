// Backlinks: a list of pages that link to other companies, and the contact details of the people behind them. Owner only.
import { setTimeout as sleep } from 'node:timers/promises';
import { extract } from '../../base/contacts.mjs';
import { ask } from '../../base/together.mjs';
import { isOff, tell, work, workOf } from './db.mjs';
import { webOf } from '../../base/look.mjs';

const AT_ONCE = 30, PAUSE = 150, PACK = 5000, SHOWN = 600; // pages read at the same time, the longest pause between them in ms, rows in one go, rows on the screen
const CONTACT_PATHS = ['/contact', '/contact-us', '/contactus', '/about', '/about-us', '/team', '/impressum'];

// competitor domain -> label (for the links_to column)
const COMPETITORS = {
  'topmate.io': 'Topmate', 'calendly.com': 'Calendly', 'cal.com': 'Cal.com',
  'savvycal.com': 'SavvyCal', 'tidycal.com': 'TidyCal', 'zcal.co': 'Zcal',
  'superpeer.com': 'Superpeer', 'stan.store': 'Stan',
};

// social hosts we do NOT scrape (login-walled / bot-blocked)
const SKIP_HOSTS = ['linkedin.com', 'instagram.com', 'facebook.com', 'twitter.com', 'x.com'];

// Aggregator/platform root domains — a backlink FROM here is not a prospect (it's a
// directory/profile host). Root pages get skipped_platform; user pages under a
// social type (github.com/<user>) are still real leads. ponytail: plain set, extend as needed.
const PLATFORM_ROOTS = new Set([
  'github.com','gitlab.com','medium.com','dev.to','producthunt.com','notion.so','notion.site',
  'substack.com','wordpress.com','wordpress.org','blogspot.com','reddit.com','quora.com',
  'youtube.com','vimeo.com','pinterest.com','tumblr.com','wix.com','wixsite.com','weebly.com',
  'squarespace.com','godaddy.com','canva.com','behance.net','dribbble.com','slideshare.net',
  'gitbook.io','readthedocs.io','sites.google.com','docs.google.com','crunchbase.com','g2.com',
  'capterra.com','trustpilot.com','yelp.com','glassdoor.com','stackoverflow.com','hashnode.com',
]);
// Link-in-bio hosts: many people share one domain, so key by full URL (per user), not domain,
// otherwise every creator collapses into a single useless row.
const MULTI_USER_HOSTS = new Set(['linktr.ee','bio.link','beacons.ai','carrd.co','about.me','linkin.bio','solo.to','komi.io','msha.ke']);

// email quality tiers (personal-on-domain converts best; role/free are weaker; drives primary pick + score)
const ROLE_LOCALS = new Set(['info','hello','contact','support','admin','sales','team','help','office','mail',
  'enquiry','enquiries','inquiry','inquiries','hi','hey','press','marketing','billing','accounts',
  'careers','jobs','noreply','no-reply','donotreply','webmaster','hr','general','service','feedback']);
const FREE_DOMAINS = new Set(['gmail.com','googlemail.com','yahoo.com','ymail.com','hotmail.com','outlook.com',
  'live.com','msn.com','icloud.com','me.com','aol.com','gmx.com','proton.me','protonmail.com','pm.me','mail.com','zoho.com']);

// scoring knobs — tune here. ponytail: heuristic weights, adjust after seeing real conversions.
const W = {
  personal:42, role:26, personal_offdomain:24, personal_free:22, role_free:12, phoneOnly:10,
  ascoreMax:25, intentReview:15, multiCompetitor:10, hasName:8, hasSocials:4, platformMult:0.15,
};

// ---------- what a page is ----------
function competitorOf(url) {
  const u = (url || '').toLowerCase();
  for (const [dom, label] of Object.entries(COMPETITORS)) if (u.includes(dom)) return label;
  return null;
}
function hostOf(url) { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } }
function normUrl(u) {
  u = (u || '').trim();
  if (!u) return null;
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  try { return new URL(u).href; } catch { return null; }
}
function sourceType(host) {
  if (host.includes('linkedin.com'))  return 'linkedin';
  if (host.includes('instagram.com')) return 'instagram';
  if (host.includes('twitter.com') || host === 'x.com' || host.endsWith('.x.com')) return 'twitter';
  if (host.includes('facebook.com'))  return 'facebook';
  if (host.includes('youtube.com'))   return 'youtube';
  if (host.includes('github.com'))    return 'github';
  if (host.includes('medium.com'))    return 'medium';
  return 'website';
}
const isSkipHost = (host) => SKIP_HOSTS.some(h => host === h || host.endsWith('.' + h));

// ---------- lead signals (derived from scraped data; no schema change, computed on read) ----------
function pathOf(url) { try { return new URL(url).pathname; } catch { return '/'; } }
export function isPlatform(domain, type, url) {
  if (type === 'website') return PLATFORM_ROOTS.has(domain);
  const p = pathOf(url);
  return PLATFORM_ROOTS.has(domain) && (p === '' || p === '/'); // root profile of a social host = the platform itself
}
// email tier: personal > role (on-domain) > personal_offdomain > personal_free > role_free
export function classifyEmail(email, domain) {
  const at = email.lastIndexOf('@');
  if (at < 0) return 'role_free';
  const local = email.slice(0, at), edom = email.slice(at + 1);
  const onDomain = !!domain && (edom === domain || edom.endsWith('.' + domain) || domain.endsWith('.' + edom));
  const role = ROLE_LOCALS.has(local.replace(/[0-9]+$/, ''));
  const free = FREE_DOMAINS.has(edom);
  if (role) return onDomain ? 'role' : 'role_free';
  if (free) return 'personal_free';
  return onDomain ? 'personal' : 'personal_offdomain';
}
const TIER_RANK = { personal:5, role:4, personal_offdomain:3.5, personal_free:3, role_free:2 };
// pick the single best contact email + its tier
export function pickPrimary(emailsCsv, domain) {
  const list = (emailsCsv || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!list.length) return { email: '', tier: 'none' };
  let best = null, bestTier = 'role_free';
  for (const e of list) {
    const t = classifyEmail(e, domain);
    if (!best || (TIER_RANK[t] || 0) > (TIER_RANK[bestTier] || 0)) { best = e; bestTier = t; }
  }
  return { email: best, tier: bestTier };
}
export function intentOf(row) {
  const a = (row.anchor || '').toLowerCase();
  const comps = (row.links_to || '').split(',').map(s => s.trim()).filter(c => c && c !== 'unknown');
  const review = /(alternativ|\bvs\b|versus|\bbest\b|top\s*\d|review|compar|round.?up|\btools?\b|competitor)/.test(a);
  if (review) return { tag: 'review / comparison', pts: W.intentReview + (comps.length > 1 ? W.multiCompetitor : 0) };
  if (comps.length > 1) return { tag: `compares ${comps.length} competitors`, pts: W.multiCompetitor };
  return { tag: comps.length ? `mentions ${comps[0]}` : 'backlink', pts: 0 };
}
// full signal bundle attached to every row on read / stream / export
export function deriveSignals(row) {
  const platform = isPlatform(row.domain, row.type, row.source_url);
  const { email: primary_email, tier } = pickPrimary(row.emails, row.domain);
  const hasPhone = !!(row.phones || '').trim();
  const intent = intentOf(row);
  let score = 0;
  if (tier !== 'none') score += W[tier] || 0;
  else if (hasPhone) score += W.phoneOnly;
  score += Math.min(W.ascoreMax, (Number(row.ascore) || 0) * 0.25);
  score += intent.pts;
  if ((row.name || '').trim()) score += W.hasName;
  { let hasSoc = false; try { hasSoc = Object.keys(JSON.parse(row.socials || '{}')).length > 0; } catch {} if (hasSoc) score += W.hasSocials; }
  if (platform) score *= W.platformMult;
  score = Math.max(0, Math.min(100, Math.round(score)));

  const why = [];
  if (tier === 'personal') why.push('personal email on own domain');
  else if (tier === 'personal_offdomain') why.push('personal email');
  else if (tier === 'role') why.push('role inbox on own domain');
  else if (tier === 'personal_free') why.push('personal (free) email');
  else if (tier === 'role_free') why.push('generic email');
  else if (hasPhone) why.push('phone only');
  else why.push('no direct contact');
  if (row.name) why.push(`contact: ${row.name}`);
  if ((Number(row.ascore) || 0) >= 40) why.push(`DA ${row.ascore}`);
  why.push(intent.tag);
  if (platform) why.push('⚠ platform/aggregator — likely not a prospect');

  return { score, email_tier: tier, primary_email, intent: intent.tag, is_platform: platform, why: why.join(' · ') };
}
const withSignals = (row) => ({ ...row, ...deriveSignals(row) });
// all rows, best first
export function scoredRows(b) {
  return ask(b, `SELECT * FROM sources ORDER BY (emails != '') DESC, (phones != '') DESC, ascore DESC`).all().map(withSignals).sort((a, b) => b.score - a.score || (b.ascore || 0) - (a.ascore || 0));
}

const saveResult = (b, r) => ask(b, `UPDATE sources SET name=@name, company=@company, title=@title, emails=@emails, phones=@phones, socials=@socials, status=@status, note=@note, ts=@ts WHERE key=@key`).run(r);

async function enrich(b, row) {
  const { fetchText } = webOf(b);
  const base = { key: row.key, name: '', company: '', title: '', emails: '', phones: '', socials: '{}', note: row.domain, ts: b.now() };
  // login-walled, but the address of the profile is a way to reach them
  if (isSkipHost(hostOf(row.source_url))) return saveResult(b, { ...base, socials: JSON.stringify({ [row.type]: [row.source_url] }), status: 'skipped_social', note: 'profile link — work manually' });
  // the home page of a platform gives the platform's own contacts
  if (isPlatform(row.domain, row.type, row.source_url)) return saveResult(b, { ...base, company: row.domain, status: 'skipped_platform', note: 'platform/aggregator — not a prospect' });
  const page = await fetchText(row.source_url); let r = extract(page, row.domain), read = page != null;
  if (row.type === 'website' && !r.emails.length && !r.phones.length) {
    let origin = ''; try { origin = new URL(row.source_url).origin; } catch { /* not an address */ }
    for (const p of CONTACT_PATHS) {
      await sleep(PAUSE * Math.random());
      const other = await fetchText(origin + p), r2 = extract(other, row.domain); read ||= other != null;
      if (r2.emails.length || r2.phones.length) { r = { ...r2, title: r.title || r2.title, name: r.name || r2.name, company: r.company || r2.company }; break; }
    }
  }
  const has = r.emails.length || r.phones.length;
  saveResult(b, { ...base, name: r.name, company: r.company || row.domain, title: r.title, emails: r.emails.join(', '), phones: r.phones.join(', '), socials: JSON.stringify(r.socials),
    status: has ? 'ok' : read ? 'no_contact' : 'error', ...(!read && { note: 'the website did not answer' }) }); // no answer is not the same as no contact details
}

// rows: [{ source_url, target_url, anchor, ascore }]
export function ingest(b, rows) {
  let added = 0; const text = (v) => (v == null ? '' : String(v));
  b.together(() => {
    for (const row of rows) {
      const url = normUrl(text(row?.source_url)), host = url && hostOf(url); if (!host) continue;
      const type = sourceType(host), multi = MULTI_USER_HOSTS.has(host); // link-in-bio: one line per person, not per website
      const key = (type === 'website' && !multi) ? host : url;
      const to = competitorOf(text(row.target_url)) || competitorOf(url) || 'unknown';
      const had = ask(b, 'SELECT links_to FROM sources WHERE key=?').get(key);
      if (had) ask(b, 'UPDATE sources SET links_to=? WHERE key=?').run([...new Set([...(had.links_to || '').split(',').map(s => s.trim()).filter(Boolean), to])].join(', '), key);
      else {
        ask(b, `INSERT INTO sources (key,source_url,domain,type,links_to,anchor,ascore,status,ts) VALUES (@key,@source_url,@domain,@type,@links_to,@anchor,@ascore,'pending',@ts)`)
          .run({ key, source_url: (type === 'website' && !multi) ? `https://${host}/` : url, domain: host, type, links_to: to, anchor: text(row.anchor).slice(0, 300), ascore: Number(row.ascore) || 0, ts: b.now() });
        added++;
      }
    }
  });
  return added;
}
export const counts = (b) => { const r = ask(b, `SELECT COUNT(*) total, SUM(status='pending') waiting FROM sources`).get(); return { total: r.total, waiting: r.waiting ?? 0 }; };

// Reads the pages of those nobody looked at yet
export function look(b) {
  return work(b, 'backlinks', async (step) => {
    const todo = ask(b, `SELECT key, source_url, type, domain FROM sources WHERE status='pending'`).all(), total = todo.length; let i = 0, done = 0, found = 0;
    step({ total }); tell(b, { type: 'start', total });
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      while (i < todo.length && !isOff(b)) {
        const row = todo[i++];
        try { await enrich(b, row); }
        catch (e) { saveResult(b, { key: row.key, name: '', company: '', title: '', emails: '', phones: '', socials: '{}', status: 'error', note: String(e).slice(0, 120), ts: b.now() }); }
        const saved = ask(b, 'SELECT * FROM sources WHERE key=?').get(row.key); done++; if (saved?.status === 'ok') found++; step({ done, found });
        if (saved) tell(b, { type: 'row', done, total, row: withSignals(saved) }); // gone: the list was cleared meanwhile
      }
    }));
    tell(b, { type: 'done', done, total });
  });
}
export const clear = (b) => ask(b, 'DELETE FROM sources').run();

// ---------- for the new screen ----------
const STATES = { pending: 'waiting', ok: 'found', no_contact: 'none', error: 'unread', skipped_social: 'profile', skipped_platform: 'platform' };
const SORTS = { score: (r) => r.score, authority: (r) => r.authority, domain: (r) => r.domain, type: (r) => r.type, phone: (r) => r.phone, name: (r) => r.name, email: (r) => r.email, state: (r) => r.state };
export function list(b, { sort, dir } = {}) {
  const rows = scoredRows(b).map(r => ({ key: r.key, url: r.source_url, domain: r.domain, score: r.score, state: STATES[r.status] ?? 'unread', type: r.type, name: r.name || r.company || '', email: r.primary_email, phone: (r.phones || '').split(',')[0].trim(), authority: r.ascore, why: r.why }));
  if (Object.hasOwn(SORTS, sort ?? '')) { const of = SORTS[sort], way = dir === 'asc' ? 1 : -1; rows.sort((x, y) => way * (typeof of(x) === 'number' ? of(x) - of(y) : String(of(x) ?? '').localeCompare(String(of(y) ?? '')))); }
  return { rows: rows.slice(0, SHOWN), ...counts(b), work: workOf(b, 'backlinks') };
}
export function add(b, { rows }, user) {
  if (!Array.isArray(rows) || !rows.length) return { error: 'There is nothing in this list.' }; if (rows.length > PACK) return { error: `Send at most ${PACK} rows at a time.` };
  const added = ingest(b, rows); b.log({ userId: user.id, action: 'backlinks added', detail: { added } }); return { ok: true, added, ...counts(b) };
}
export function lookNow(b) { const { waiting } = counts(b); if (!waiting) return { error: 'There is nobody left to look for.' }; look(b); return { ok: true, said: 'Looking for contact details' }; }
export function clearAll(b, user) {
  if (workOf(b, 'backlinks')?.on) return { error: 'Wait until the contact details are found.' };
  const { total } = counts(b); clear(b); b.log({ userId: user.id, action: 'backlinks cleared', detail: { total } }); return { ok: true, said: 'List cleared' };
}

// ---------- download ----------
const COLS = ['score','primary_email','email_tier','name','company','domain','intent','why','links_to',
  'anchor','ascore','emails','phones','socials','title','type','status','is_platform','source_url'];
export function toCSV(b) {
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = scoredRows(b);
  return COLS.join(',') + '\n' + rows.map(r => COLS.map(c => esc(r[c])).join(',')).join('\n');
}
