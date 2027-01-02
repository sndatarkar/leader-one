// Leader's words and small sums. Pure: no page, database or network, so node tests them.
export const STATUS = { new: 'Not contacted', contacted: 'Contacted', replied: 'Replied', interested: 'Interested', won: 'Won', lost: 'Lost' };
export const PRIO = { P1: 'Contact first', P2: 'Contact next', P3: 'Check by hand' };
export const GRADES = ['A', 'B', 'C', 'D'];
export const SORTS = { '': 'Best match', reviews: 'Most reviews', rating: 'Highest rated', name: 'Name' };
export const WEBKIND = { none: 'No website', free_site: 'Free or social page', own: 'Own website' };
export const WEBGROUP = { social: 'Social media only', free_builder: 'Free website builder', directory: 'Directory listing' };
// gap code -> the words on a chip, and in the filter
export const GAPS = { no_website: 'No website', dead_site: 'Website not working', no_ssl: 'Website not secure', not_mobile: 'Not mobile-friendly', weak_seo: 'Weak search basics', thin: 'Very little website text',
  no_schema: 'No details for search engines', ai_crawlers_blocked: 'AI search blocked', no_llms_txt: 'No guide file for AI', no_answer_content: 'No common questions answered', no_sitemap: 'No sitemap', no_social: 'No social media' };
export const BOOKING = { YES: 'Yes', NO: 'No' };
export const SOCIAL = { instagram: 'Instagram', facebook: 'Facebook', youtube: 'YouTube', linkedin: 'LinkedIn', twitter: 'X', telegram: 'Telegram' };

// Check website: why Leader couldn't read one, and what a person can answer
export const UNREAD = { silent: "Doesn't answer", gone: "Address doesn't exist", refused: "Doesn't let programs in", thin: 'Almost no text' };
export const CHOSE = { works: 'Website works', address: 'New address', none: 'No working website', nomail: 'No working website' };

// The parts of a score
export const PARTS = { need: 'Need', kind: 'Kind of business', demand: 'Demand', growth: 'New reviews', latest: 'Latest review', stars: 'Stars', bad: 'Bad reviews', social: 'Social media', reach: 'Reach' };
// Which brands a find is for, and its scores, better one first. scores: [{ brandId, name, score }]
export const labelWord = r => (r.label.length > 1 ? 'Both' : r.scores.find(s => s.brandId === r.label[0])?.name ?? 'No label');
export function scoreLine(r) {
  if (!r.label) return '';
  const of = r.scores.filter(s => s.score != null && (r.label.length < 2 ? s.brandId === r.label[0] : r.label.includes(s.brandId))).map(s => `${s.name} ${s.score}`).join(', ');
  return r.label.length === 1 && of ? of : [labelWord(r), of].filter(Boolean).join('. ');
}

const cap = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);
export const gapWord = g => (Object.hasOwn(GAPS, g) ? GAPS[g] : cap(String(g).replaceAll('_', ' ')));
export function gapLine(gaps = []) {
  const w = gaps.map(gapWord).map((x, i) => (i && !x.startsWith('AI') ? x.charAt(0).toLowerCase() + x.slice(1) : x));
  return w.slice(0, 2).join(', ') + (w.length > 2 ? ` and ${w.length - 2} more` : '');
}

export const num = n => Number(n || 0).toLocaleString('en-IN');
const many = (n, one, more = one + 's') => `${num(n)} ${n === 1 ? one : more}`;
export const lines = t => String(t ?? '').split('\n').map(x => x.trim()).filter(Boolean);

export function duration(ms) {
  const m = Math.round(ms / 60_000), h = Math.floor(m / 60);
  if (m < 1) return 'less than a minute';
  return h ? [many(h, 'hour'), m % 60 ? many(m % 60, 'minute') : ''].filter(Boolean).join(' ') : many(m, 'minute');
}
const about = ms => (ms < 30_000 ? duration(ms) : `about ${duration(ms)}`);

// seconds: how long one search took lately, or null when nobody knows
export function estimate(areas, kinds, seconds) {
  const a = areas.length, k = kinds.length, n = a * k;
  if (!n) return 'Write at least one area and one kind of business.';
  return `${many(n, 'search', 'searches')}: ${many(a, 'area')} × ${many(k, 'kind')} of business${seconds ? `, ${about(n * seconds * 1000)}` : ''}`;
}

// What is wrong with the search form, by box
export function searchProblems(v, repeat) {
  const out = {}, most = Number(v.most), hours = Number(v.hours);
  if (repeat && !String(v.name ?? '').trim()) out.name = 'Write a name for the repeat.';
  if (!String(v.city ?? '').trim()) out.city = 'Write the city.';
  if (!lines(v.areas).length) out.areas = 'Write at least one area.';
  if (!lines(v.kinds).length) out.kinds = 'Write at least one kind of business.';
  if (!Number.isInteger(most) || most < 1 || most > 500) out.most = 'Write a number from 1 to 500.';
  if ((repeat || String(v.hours ?? '').trim()) && (!Number.isInteger(hours) || hours < 1 || hours > 720)) out.hours = 'Write a number of hours from 1 to 720.';
  return out;
}
export const searchBody = v => ({ city: v.city.trim(), areas: lines(v.areas), kinds: lines(v.kinds), most: Number(v.most) });

const STATE = { waiting: 'Waiting to start', docker: 'Waiting for Docker', held: "Waits for the plan and Leader's agent", running: 'Running', stopping: 'Stopping after the current step', done: 'Done', stopped: 'Stopped', failed: 'Failed' };
export const stateWord = s => STATE[s] ?? cap(s);
export const busyState = s => ['waiting', 'docker', 'held', 'running', 'stopping'].includes(s);
export const searchLine = s => [`${num(s.done)} of ${num(s.total)} searches done`, s.left != null && s.state === 'running' ? cap(`${about(s.left)} left`) : '', s.now ? `Now: ${s.now}` : ''].filter(Boolean).join('. ');
export const foundLine = s => `${num(s.found)} found: ${num(s.fresh)} new, ${num(s.twice)} already known${s.errors ? `, ${many(s.errors, 'failed step')}` : ''}`;
export const coverLines = c => (c ? [['Areas', c.areas], ['Kinds of business', c.kinds], ['Businesses', c.businesses], ['With a phone number', c.phone], ['With a website', c.website], ['With an email', c.email], ['With online booking', c.booking], ['With WhatsApp', c.whatsapp], ['With social media', c.social]] : []);

// A website from a backlinks list. One that didn't answer is not checked: nobody knows what is on it
export const LINK_STATE = { waiting: 'Not looked yet', found: 'Found', none: 'No contact details', unread: "Didn't answer", profile: 'A social media page', platform: 'A big platform' };

// Long work that goes on in the app
const WORK = { contacts: ['Looking', 'Checked', 'website', 'found contact details for'], scoring: ['Scoring', 'Scored', 'find', ''], backlinks: ['Looking', 'Checked', 'website', 'found contact details for'] };
export function workLine(kind, w) {
  if (!w) return '';
  const [doing, did, what, found] = WORK[kind];
  return `${w.on ? `${doing}: ${num(w.done)} of ${many(w.total, what)} done` : `${did} ${many(w.done, what)}`}${found ? `, ${found} ${num(w.found)}` : ''}.`;
}

// A backlinks export as rows for the app. The columns are found by their words, as before
export function backlinkRows(grid) {
  if (!grid || grid.length < 2) return { error: 'That file has no rows.' };
  const head = grid[0].map(x => String(x ?? '').toLowerCase());
  const col = (...w) => head.findIndex(h => w.every(x => h.includes(x)));
  const src = [col('source', 'url'), col('source', 'page'), col('referring', 'page'), col('url')].find(i => i >= 0) ?? -1;
  if (src < 0) return { error: 'That file has no “Source url” column.' };
  const tgt = col('target', 'url'), anc = col('anchor'), asc = col('ascore') >= 0 ? col('ascore') : col('score'), text = (r, i) => (i >= 0 ? String(r[i] ?? '') : '');
  const rows = grid.slice(1).filter(r => r[src]).map(r => ({ source_url: String(r[src]), target_url: text(r, tgt), anchor: text(r, anc), ascore: asc >= 0 ? r[asc] : 0 }));
  return rows.length ? { rows } : { error: 'That file has no rows.' };
}

// The filters of All finds
export const FILTERS = ['q', 'brand', 'min', 'grade', 'priority', 'status', 'gap', 'webkind', 'webgroup', 'search', 'email', 'sort'];
export const QUICK = { all: ['All', {}], first: ['Contact first', { priority: 'P1' }], email: ['Has email', { email: '1' }], nosite: ['No website', { gap: 'no_website' }] };
// With the new scores: one for each brand
export const quickOfBrands = brands => ({ all: QUICK.all, ...Object.fromEntries(brands.map(b => ['brand' + b.id, [b.name, { brand: String(b.id) }]])), ...(brands.length > 1 && { both: ['Both', { brand: 'both' }] }), email: QUICK.email, noemail: ['No email', { email: '0' }] });
const QUICKS = ['priority', 'email', 'gap', 'brand'];
export const quickFilter = (f, name, quick = QUICK) => ({ ...f, ...Object.fromEntries(QUICKS.map(k => [k, ''])), ...quick[name][1] });
export const quickOf = (f, quick = QUICK) => Object.keys(quick).find(k => QUICKS.every(x => (f[x] || '') === (quick[k][1][x] || ''))) ?? '';

const params = (f, names, offset) => {
  const p = new URLSearchParams();
  for (const k of FILTERS) { const v = String(f[k] ?? '').trim(); if (v) p.set(names[k] ?? k, v); }
  if (offset) p.set('offset', offset);
  const s = p.toString();
  return s ? '?' + s : '';
};
export const findsQuery = (f, offset = 0) => params(f, {}, offset);
// The download addresses are today's, with today's names
const OLD = { grade: 'tw_grade', priority: 'tw_priority', status: 'outreach', webkind: 'web_kind', webgroup: 'web_group', search: 'job_id' };
export const downloadUrl = (f, ext) => { const p = params(f, OLD); return `/api/gmaps/tw-export.${ext}${p}${p ? '&' : '?'}shown=1`; }; // shown: without the ones that are not a fit

export const place = r => [r.kind, r.area].filter(Boolean).join(' in ');
export const rating = r => (r.rating ? `${r.rating} ★${r.reviews == null ? '' : ` from ${num(r.reviews)} reviews`}` : '');
export function rowLine(r) {
  const state = r.never ? 'Never contact' : r.notFit ? 'Not a fit' : r.customerId ? 'Customer' : r.status && r.status !== 'new' ? STATUS[r.status] ?? r.status : '';
  return [state, scoreLine(r), place(r), gapLine(r.gaps)].filter(Boolean).join('. ');
}
// A short code for a find's address. Its key can hold a Maps link, or a name and a street, and an address stays in the browser's history. This is cyrb53: the browser's own SHA can't answer at once
export function findCode(key) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (const c of String(key)) { const n = c.codePointAt(0); a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
// A row of /new as a job of the frame
export const findJob = r => ({ id: 'find-' + findCode(r.key), key: r.key, tool: 'leader', group: 'new', title: r.name, mark: r.score ?? '', line: rowLine(r), time: r.rating ? `${r.rating} ★` : '' });
