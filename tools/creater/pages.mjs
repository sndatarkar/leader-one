// Reads the website of the brand whose shift it is: its sitemap, then its pages, one address a second. What is asked and what is written always belongs to the same brand.
import { printOf } from '../../base/agents/checks.mjs';
import { asksHuman, openPage } from '../../base/site.mjs';
import { htmlToText } from '../../base/text.mjs';
import { ask } from '../../base/together.mjs';
import { about, mask, pageOf } from './brands.mjs';
import { readPage } from './checks.mjs';
import { LIMITS } from './rules.mjs';
import { openShift } from './shifts.mjs';

const PAGE = { most: 1_500_000, type: /^\s*text\/html/i }, MAP = { most: 5_000_000, type: /(?:)/ }, TIMEOUT = 12_000, PARTS = 20, NAMED = 100_000, DOWN = 10; // PARTS of a sitemap, addresses it may NAME, and answers missing in a row until the website counts as down
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; LeadBot/1.0)', Accept: 'text/html,application/xml' };

// ---------- asking ----------
// { url, code, text, cut }, or null without an answer. text: null when it is of another type or an error. cut: there was more than we take. However a page behaves, it ends within 12 seconds
async function get(b, address, { most, type }) {
  const signal = AbortSignal.timeout(TIMEOUT), late = new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason), { once: true })); let r;
  const read = async () => {
    const page = await (b.outside.web?.openPage ?? openPage)(address, { signal, headers: HEADERS }); if (!page) return null; r = page.r;
    const parts = [], fits = r.ok && type.test(r.headers.get('content-type') ?? ''); let size = 0;
    if (fits) for await (const c of r.body ?? []) { signal.throwIfAborted(); parts.push(c); size += c.length; if (size > most) break; }
    return { url: page.url.href, code: r.status, text: fits ? Buffer.concat(parts).toString('utf8', 0, most) : null, cut: size > most };
  };
  try { return await Promise.race([read(), late]); } catch { return null; } finally { r?.body?.cancel().catch(() => {}); } // what we don't read would hold the connection
}

// ---------- whose address it is ----------
const onSite = (me, href) => pageOf({ ...me, only: [], leave: [] }, new URL('/', href)) !== null;
// A part of a sitemap ends in .xml, so its folder is what may be ours, and may be left alone
const ownMap = (me, href) => { try { return pageOf({ ...me, only: [] }, new URL('.', href)) !== null; } catch { return false; } };
// An address with a "?" makes no page: without what follows, it would be another one
const linkTo = (me, href) => (/^[^#]*\?[^#]/.test(href) ? null : pageOf(me, href));
const plain = (url) => url.replace(/\/+$/, ''); // "/a" and "/a/" are one page

// ---------- a page ----------
// Words only. An address has to stay as it is, or it leads nowhere
function masked(f, own) {
  const m = (s) => s && mask(s, own);
  return { ...f, title: m(f.title), description: m(f.description), heads: f.heads.map(([level, words]) => [level, m(words)]), images: f.images.map(i => ({ ...i, alt: m(i.alt) })), hidden: f.hidden && { name: m(f.hidden.name), content: m(f.hidden.content) }, share: { ...f.share, title: m(f.share.title) }, text: m(f.text) };
}
// What an answer means: { state, code, facts, links, down }. facts only for a page that could be read. down: the website gave no proper answer
function judge(me, url, a) {
  if (!a) return { state: 'silent', down: true }; if (!onSite(me, a.url)) return { state: 'refused' }; // it led to another website, and nothing of that one is kept
  const { code } = a; if ([404, 410].includes(code)) return { state: 'gone', code }; if ([401, 403, 429].includes(code) || asksHuman(a.text ?? '')) return { state: 'refused', code }; if (code !== 200) return { state: 'silent', code, down: true };
  const end = pageOf({ ...me, only: [], leave: [] }, a.url); if (end === null || plain(end) !== plain(url)) return { state: 'moved', code, links: [linkTo(me, a.url)].filter(Boolean) };
  if (a.text === null) return { state: 'silent', code };
  const f = masked(readPage(a.text, a.url), me.about), links = [...new Set(f.links.map(l => linkTo(me, l)).filter(Boolean))];
  return { state: 'ok', code, links, facts: { ...f, links, bare: f.bare || a.cut } }; // bare: what isn't here may still be there. So it is with a page that was cut
}
// Asks one page of a brand and writes down what came. still(): may it still be written? Gives back what judge() says, or null when the answer came too late
export async function lookAt(b, brandId, url, still = () => true) {
  const at = b.now(), { website } = about(b, brandId), a = await get(b, url, PAGE), me = about(b, brandId); if (!still() || me.website !== website || pageOf(me, url) !== url) return null;
  let is; try { is = judge(me, url, a); } catch (e) { console.error('Creater, reading a page:', e.message); is = { state: 'silent' }; }
  const { state, code = null, facts, links = [] } = is, print = facts ? printOf({ title: facts.title, description: facts.description, text: facts.text }) : null;
  b.together(() => {
    ask(b, 'UPDATE creater_pages SET state=?, code=?, read_at=?, facts_json=COALESCE(?,facts_json), print=COALESCE(?,print) WHERE brand_id=? AND url=?').run(state, code, at, facts ? JSON.stringify(facts) : null, print, brandId, url);
    const seen = new Set(); add(b, brandId, links.filter(l => !seen.has(plain(l)) && seen.add(plain(l))));
  });
  return is;
}
// Pages nobody knew yet. One that is known with or without "/" at its end is the same, unless that one is gone
const add = (b, brandId, urls) => void ask(b, `INSERT INTO creater_pages (brand_id,url,found_in,state,first_at) SELECT ?1, j.value, 'link', 'new', ?2 FROM json_each(?3) j
  WHERE NOT EXISTS (SELECT 1 FROM creater_pages WHERE brand_id=?1 AND (url=j.value OR (state<>'gone' AND url=CASE WHEN j.value LIKE '%/' THEN rtrim(j.value,'/') ELSE j.value||'/' END))) ON CONFLICT (brand_id,url) DO NOTHING`).run(brandId, b.now(), JSON.stringify(urls));

// ---------- the sitemap ----------
// Each sitemap is one tick. round: what was found so far, see below. Gives back { down }, or null when the answer came too late
async function readMap(b, brandId, round, still) {
  const { website } = about(b, brandId), a = await get(b, round.maps[0], MAP), me = about(b, brandId); if (!still() || me.website !== website) return null;
  round.maps.shift(); const text = a?.text && ownMap(me, a.url) ? (a.cut ? a.text.slice(0, a.text.lastIndexOf('<')) : a.text) : '', kind = text.match(/<(urlset|sitemapindex)[\s>/]/)?.[1]; if (!kind || a.cut) round.whole = false; // a website may answer every address with a page
  const fresh = [];
  for (const [, x] of text.matchAll(/<loc>\s*(?:<!\[CDATA\[)?([^<\]]*)/g)) {
    const href = (x.includes('&') ? htmlToText(x) : x).trim();
    if (kind === 'sitemapindex') { if (!ownMap(me, href) || round.asked.has(href)) continue; if (round.asked.size > PARTS) { round.whole = false; break; } round.asked.add(href); round.maps.push(href); }
    else if (kind) { const url = linkTo(me, href); if (!url || round.named.has(url)) continue; if (round.named.size >= NAMED) { round.whole = false; break; } round.named.add(url); fresh.push(url); }
  }
  b.together(() => {
    ask(b, `INSERT INTO creater_pages (brand_id,url,found_in,state,first_at) SELECT ?1, value, 'sitemap', 'new', ?2 FROM json_each(?3) WHERE true ON CONFLICT (brand_id,url) DO UPDATE SET found_in='sitemap' WHERE found_in<>'sitemap'`).run(brandId, b.now(), JSON.stringify(fresh));
    if (round.maps.length) return;
    if (round.whole) { // only then is it sure which pages it doesn't name
      ask(b, `UPDATE creater_pages SET found_in='link' WHERE brand_id=? AND found_in='sitemap' AND url NOT IN (SELECT value FROM json_each(?))`).run(brandId, JSON.stringify([...round.named])); ask(b, 'UPDATE creater_brands SET sitemap_at=? WHERE brand_id=?').run(b.now(), brandId);
    }
    if (!round.whole || !round.named.size) add(b, brandId, (me.only.length ? me.only : ['/']).map(p => pageOf(me, website + p)).filter(Boolean)); // then links lead on from here
  });
  if (!round.maps.length) round.named.clear(); return { down: !a || a.code >= 500 };
}

// ---------- each second ----------
let told = null;
// fn(b, brandId) hears once a shift that its round of reading is over: nothing is left, or 200 pages were read. Not when the website was down, or the shift ended first
export const onRead = (fn) => { told = fn; };
// The next page that was not asked in this shift yet: never, or longest ago. Later than its end: the clock was wrong then. The "+" makes SQLite walk the index in order. It would sort all pages of a large website each second
function nextPage(b, { brand_id: id, start_at: start, end_at: end }) {
  if (ask(b, 'SELECT COUNT(*) n FROM creater_pages WHERE brand_id=? AND read_at>=? AND read_at<?').get(id, start, end).n >= LIMITS.pages) return null; const me = about(b, id);
  for (const { url } of ask(b, 'SELECT url FROM creater_pages WHERE brand_id=? AND (+read_at IS NULL OR +read_at<? OR +read_at>=?) ORDER BY read_at, id').iterate(id, start, end)) if (pageOf(me, url) === url) return url;
  return null;
}
// By base: { key, busy, maps, asked, named, whole, down, over }. Lost when the app stops, and then only the sitemap is read again. What was read stands in the tables
const rounds = new WeakMap();
export async function readNext(b) {
  let round = rounds.get(b); if (round?.busy || b.outside.checksOff) return; const s = openShift(b); if (!s) return; // also when the last answer was asked for the other brand
  const id = s.brand_id, { website } = about(b, id), key = `${id} ${s.start_at} ${website}`, map = `${website}/sitemap.xml`;
  if (round?.key !== key) rounds.set(b, round = { key, busy: false, maps: [map], asked: new Set([map]), named: new Set(), whole: true, down: 0, over: false }); if (round.over) return;
  const still = () => openShift(b)?.id === s.id; round.busy = true;
  try {
    const url = round.maps.length ? null : nextPage(b, s);
    if (!round.maps.length && !url) { round.over = true; new Promise(done => done(told?.(b, id))).catch(e => console.error('Creater, after reading:', e.message)); return; } // not waited for, so it can't stop the reading
    const is = url ? await lookAt(b, id, url, still) : await readMap(b, id, round, still); if (!is) return;
    round.down = is.down ? round.down + 1 : 0; if (round.down === DOWN) round.over = true;
  } finally { round.busy = false; }
}
