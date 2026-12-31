// The businesses Leader found: the list with its filters, one of them, and what a person decides about it.
import { RAJMUDRA } from '../../base/brands.mjs';
import { bySource, isOf, matches, readContacts, visible } from '../../base/customers.mjs';
import { chatOf, findCheck } from '../../base/dnc.mjs';
import { socialsOf } from '../../base/contacts.mjs';
import { labelsOf, scoresOn, scoring } from '../../base/lead-scores.mjs';
import { firstLeft } from '../../base/email/out.mjs';
import { followLead, haltedLeads, isOldWord, isUntouched, isWritten, linkFind, noFirst, skipDrafts, untouched } from '../../base/old-work.mjs';
import { webOf } from '../../base/look.mjs';
import { isMobile, isUsableEmail } from '../../base/policy.mjs';
import { sameEmail } from '../../base/text.mjs';
import { stands } from '../../base/undo.mjs';
import { classifyWeb } from '../../base/web-kind.mjs';
import { websiteOf } from '../../base/website.mjs';
import { isOff, stateOf, work } from './db.mjs';
import { readWebsite } from './read-contacts.mjs';
import { findCode } from './rules.mjs';
import { labelCounts, labelled, orderBy, scoreAll, scoreSome } from './scores.mjs';
import { gradeAll, isUngraded, regradeAll } from './regrade.mjs';

const PAGE = 50, GONE = { error: "Can't find that business." };
const json = (text, other) => { try { return JSON.parse(text) ?? other; } catch { return other; } };
const oneOf = (b, key) => stateOf(b).q.getLead.get(String(key)) ?? null;

// ---------- the list ----------
// Each filter by its name in the address: the words in SQL, and the value they compare with. The old page uses the same ones
const like = (v) => '%' + String(v).trim().replace(/[\\%_]/g, '\\$&') + '%';
const FILTERS = {
  search: ['job_id=@search', Number], status: [`(outreach_status=@status OR (@status='new' AND COALESCE(outreach_status,'new') IN ('new','drafted')))`], grade: ['tw_grade=@grade'], priority: ['tw_priority=@priority'], fit: ['grade=@fit'], fitpriority: ['priority=@fitpriority'],
  gap: [`tw_gap_json LIKE @gap ESCAPE '\\'`, (v) => like(`"${v}"`)], webkind: ['web_kind=@webkind'], webgroup: ['web_group=@webgroup'], platform: ['web_platform=@platform'],
  q: [`(name LIKE @q ESCAPE '\\' OR category LIKE @q ESCAPE '\\' OR locality LIKE @q ESCAPE '\\' OR phone LIKE @q ESCAPE '\\' OR email LIKE @q ESCAPE '\\')`, like],
};
const SORTS = { reviews: 'review_count DESC', rating: 'rating DESC, review_count DESC', name: 'name COLLATE NOCASE', fit: 'fit_score DESC, score DESC' };
const FINDS = `key NOT LIKE 'customer:%'`; // those are people somebody added by hand
// old: the page from before, which keeps its grades and its order
export function select(b, f, { limit = -1, offset = 0, only = '1=1', old = false } = {}) {
  const where = [only], args = {};
  for (const [k, [sql, of = String]] of Object.entries(FILTERS)) if (String(f[k] ?? '').trim()) { where.push(sql); args[k] = of(f[k]); }
  if (['0', '1'].includes(String(f.email ?? ''))) where.push(`COALESCE(email,'')${String(f.email) === '1' ? '<>' : '='}''`);
  const on = !old && scoresOn(b), brand = on ? String(f.brand ?? '').trim() : '', best = on && orderBy(b, brand); // a brand, 'both' or 'none'
  if (brand) where.push(labelled(b, brand)); if (on && /^\d{1,3}$/.test(f.min ?? '')) where.push(`${best.replace(/ DESC$/, '')}>=${Number(f.min)}`);
  const from = `FROM gmaps_leads l WHERE ${where.join(' AND ')}`, sort = Object.hasOwn(SORTS, f.sort ?? '') ? SORTS[f.sort] : best || 'tw_score DESC';
  return { rows: b.db.prepare(`SELECT * ${from} ORDER BY ${sort}, key LIMIT @limit OFFSET @offset`).all({ ...args, limit, offset }), total: b.db.prepare(`SELECT COUNT(*) n ${from}`).get(args).n };
}
// For a download: the label, the score of each brand and the social accounts, once the owner uses the new scores
export function withScores(b, rows) {
  if (!scoresOn(b)) return rows; const brands = scoring(b), labels = labelsOf(b, rows.map(l => l.key));
  return rows.map(l => { const x = labels.get(l.key), of = (id) => x.scores.find(s => s.brandId === id)?.score ?? ''; return { ...l, more: { label: x.label.map(id => brands.find(s => s.id === id).name).join(' + '), ...Object.fromEntries(brands.map(s => [`score_${s.name}`, of(s.id)])), social_accounts: socialsOf(l).socials.map(s => s.url).join(' ') } }; });
}
export const VISIBLE = `${FINDS} AND not_fit_at IS NULL`;

const customerOf = (b, key, user) => { const id = bySource(b, 'leader', key); return id ? visible(b, id, user)[0]?.id ?? null : null; };
// keys: the finds it will be asked about. With the new scores each one also has its label and the score of each brand
function shaper(b, user, keys) {
  const halted = haltedLeads(b), isBlocked = findCheck(b), labels = scoresOn(b) && labelsOf(b, keys), names = new Map(labels ? scoring(b).map(x => [x.id, x.name]) : []);
  const scored = (key) => { const x = labels.get(key), best = Math.max(-1, ...x.scores.filter(s => s.may).map(s => s.score ?? -1)); return { score: best < 0 ? null : best, label: x.label, scores: x.scores.map(({ brandId, score }) => ({ brandId, name: names.get(brandId), score })) }; };
  return (l) => ({ key: l.key, name: l.name || 'No name', kind: l.category, area: l.locality, rating: l.rating || null, reviews: l.review_count ?? null, grade: l.tw_grade ?? null, priority: l.tw_priority ?? null, score: l.tw_score ?? null, gaps: json(l.tw_gap_json || '[]', []), email: !!l.email,
    status: l.outreach_status === 'drafted' ? 'new' : l.outreach_status || 'new', never: halted.get(l.key) === 'never' || isBlocked(l), notFit: !!l.not_fit_at, customerId: customerOf(b, l.key, user), ...(labels && scored(l.key)) });
}
export function finds(b, query, user) {
  const { status, ...rest } = query, hidden = status === 'notfit', offset = Math.min(1e9, Math.max(0, Math.trunc(Number(query.offset)) || 0));
  const { rows, total } = select(b, hidden ? rest : query, { limit: PAGE, offset, only: hidden ? `${FINDS} AND not_fit_at IS NOT NULL` : VISIBLE });
  return { rows: rows.map(shaper(b, user, rows.map(l => l.key))), total, ...(scoresOn(b) && { scores: true }) };
}

// New to check: nobody kept, hidden or worked on them, and they may be contacted
function* fresh(b) { const isBlocked = findCheck(b); for (const l of untouched(b)) if (!isBlocked(l)) yield l; }
export const toCheck = (b) => { let n = 0; for (const _ of fresh(b)) n++; return n; };
export function newOnes(b, user) { const rows = []; let total = 0; for (const l of fresh(b)) { total++; if (rows.length < PAGE) rows.push(oneOf(b, l.key)); } return { rows: rows.map(shaper(b, user, rows.map(l => l.key))), total }; }

export function counts(b) {
  const by = (col, more = '') => b.db.prepare(`SELECT ${col} name, COUNT(*) n FROM gmaps_leads WHERE ${VISIBLE} AND COALESCE(${col},'')<>'' GROUP BY 1 ORDER BY n DESC, 1 ${more}`).all().map(r => ({ ...r })), n = (cond, seen = VISIBLE) => b.db.prepare(`SELECT COUNT(*) n FROM gmaps_leads WHERE ${seen} AND ${cond}`).get().n;
  const table = (rows, keys) => Object.fromEntries(keys.map(k => [k, rows.find(r => r.name === k)?.n ?? 0])), priorities = table(by('tw_priority'), ['P1', 'P2', 'P3']);
  return { total: n('1=1'), toCheck: toCheck(b), first: priorities.P1, withEmail: n(`COALESCE(email,'')<>''`), noWebsite: n(`COALESCE(website,'')=''`), notFit: n('not_fit_at IS NOT NULL', FINDS), grades: table(by('tw_grade'), ['A', 'B', 'C', 'D']), priorities, kinds: by('category', 'LIMIT 12'), ...(scoresOn(b) && { scores: true, labels: labelCounts(b) }) };
}

// ---------- one of them ----------
const web = (v) => { try { const u = new URL(v); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; } }; // a listing may hold anything: only a real address becomes a link
function whatsappOf(l) {
  const found = web(l.whatsapp); if (found && /^(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)$/.test(new URL(found).hostname)) return found;
  const n = [l.whatsapp, l.phone].find(isMobile); return n ? `https://wa.me/91${n.replace(/\D/g, '').slice(-10)}` : null;
}
// Each score with its parts, the better brand first, and who gave the label
function partsOf(b, key) {
  const x = labelsOf(b, [key]).get(key), names = new Map(scoring(b).map(s => [s.id, s.name])), parts = new Map(b.db.prepare('SELECT brand_id, parts_json p FROM lead_scores WHERE key=?').all(key).map(r => [r.brand_id, JSON.parse(r.p)]));
  return { labelBy: x.by, scores: x.scores.map(({ brandId, score, checked }) => ({ brandId, name: names.get(brandId), score, checked, parts: parts.get(brandId) })) };
}
export function read(b, key, user) {
  const l = oneOf(b, key); if (!l || l.key.startsWith('customer:')) return GONE;
  const row = shaper(b, user, [l.key])(l), kind = classifyWeb(l.website), job = l.job_id && stateOf(b).q.getJob.get(l.job_id), why = json(l.grade_json || '{}', {}).reasons ?? json(l.score_reasons_json || '[]', []);
  return { ...row, email: l.email || '', address: l.address || '', phone: l.phone || '', whatsapp: row.never ? null : whatsappOf(l), website: web(l.website), webKind: kind.kind, webName: kind.platform || '', mapsUrl: web(l.maps_url), booking: web(l.booking_link), hasBooking: l.has_booking || 'UNKNOWN', ...socialsOf(l), ...(row.scores && partsOf(b, l.key)),
    why: Array.isArray(why) ? why.map(String) : [], say: row.never ? '' : l.tw_pitch || '', notes: l.notes || '', statusAtCustomer: atCustomer(b, l.key), foundAt: l.first_seen, seenAt: l.last_seen, search: job ? { id: job.id, name: json(job.params_json || '{}', {}).queries?.[0] ?? 'Search' } : null };
}

// The one with this short code in its address. ponytail: works out the code of every find, about 0.1 seconds for ten thousand. A column when that gets slow
export function byCode(b, code, user) {
  for (const { key } of b.db.prepare(`SELECT key FROM gmaps_leads WHERE ${FINDS}`).iterate()) if (findCode(key) === code) return read(b, key, user);
  return GONE;
}

// ---------- what a person decides ----------
const MINE = 'outreach_status, notes, contacted_at, not_fit_at', mine = (b, key) => b.db.prepare(`SELECT ${MINE} FROM gmaps_leads WHERE key=?`).get(key);
// One change to a find with Undo. The base puts the customer back, and this the find
function change(b, key, user, fn) {
  const was = mine(b, key); let is;
  return b.undo.around(user, () => { const r = fn(); is = mine(b, key); return r; }, () => {
    const now = mine(b, key); if (!now || now.notes !== is.notes || now.not_fit_at !== is.not_fit_at || ![is.outreach_status, was.outreach_status].includes(now.outreach_status)) return { error: "This can't be undone, because it was changed again since." };
    b.db.prepare('UPDATE gmaps_leads SET outreach_status=?, notes=?, contacted_at=?, not_fit_at=? WHERE key=?').run(was.outreach_status, was.notes, was.contacted_at, was.not_fit_at, key);
  });
}

export function keep(b, key, { customerId = null, asNew = false } = {}, user) {
  const l = oneOf(b, key); if (!l || l.key.startsWith('customer:')) return GONE;
  const had = customerOf(b, l.key, user);
  if (had) { stands(b, visible(b, had, user).map(c => c.id), user); return b.customers.get(had, user).never ? { error: 'This customer is on the Never contact list.' } : { ok: true, said: 'They are a customer already', customerId: had }; }
  if (findCheck(b)(l)) return { error: 'They are on the Never contact list.', never: true };
  // What Google or a website gives can be odd. An odd phone number or website is left out, and never stops Keep
  const label = scoresOn(b) ? labelsOf(b, [l.key]).get(l.key).label : [], first = scoring(b).filter(x => x.firstEmails).map(x => x.id), brandId = label.find(x => first.includes(x)) ?? label[0] ?? RAJMUDRA; // for "Both", the brand that has a list of first emails
  const good = (d) => !readContacts(d).error, email = isUsableEmail(l.email) ? l.email : null, chat = chatOf(l);
  return change(b, l.key, user, () => {
    const r = b.customers.add({ tool: 'leader', user, brandId, placeKey: l.key, customerId, asNew: !!asNew, name: l.name || 'No name', kind: l.category, area: l.locality, address: l.address, city: l.job_id ? stateOf(b).q.getJob.get(l.job_id)?.city : null,
      website: websiteOf(l.website).skip === 'invalid' ? null : l.website, email, phone: good({ phone: l.phone }) ? l.phone : null, whatsapp: good({ whatsapp: chat }) ? chat : null });
    if (r.error) return r; linkFind(b, r.id, l.key); b.db.prepare('UPDATE gmaps_leads SET not_fit_at=NULL WHERE key=?').run(l.key);
    // a first email, unless we wrote or spoke before
    const c = b.customers.get(r.id, user), at = c.brands[brandId], write = first.includes(brandId) && email && at.status === 'new' && !at.wrote && !at.talked && !at.emailsStopped && !noFirst(b, email, l.key) && !firstLeft(b, email);
    if (write) { const step = b.next.add({ type: 'email', customerId: c.id, brandId, line: 'Write the first email', user }); if (step.error) return step; }
    b.log({ userId: user.id, action: 'find kept', leadKey: l.key });
    return { ok: true, said: write ? 'Kept. Mailer has the first email' : r.existed ? 'Kept, with the customer you have' : 'Kept as a customer', customerId: c.id };
  });
}
// An address a person found for a business without one. From then on it can get a first email
export function addEmail(b, key, { email } = {}, user) {
  const l = oneOf(b, key), to = typeof email === 'string' ? sameEmail(email) : '', put = (v, has) => { b.db.prepare('UPDATE gmaps_leads SET email=?, has_email=? WHERE key=?').run(v, has, l.key); scoreSome(b, [l.key]); };
  if (!l || l.key.startsWith('customer:')) return GONE; if (l.email) return { error: 'This business has an email address already.' }; if (bySource(b, 'leader', l.key)) return { error: 'They are a customer. Add the address there.' }; if (l.not_fit_at) return { error: 'Put this business back first.' };
  if (!isUsableEmail(to)) return { error: "This email address can't be used." }; if (findCheck(b)({ ...l, email: to })) return { error: 'They are on the Never contact list.' };
  const theirs = matches(b, { site: null, contacts: [{ kind: 'email', same: to }] }).flatMap(c => visible(b, c.id, user))[0]; if (theirs) return { error: `This address belongs to ${theirs.name}, who is a customer already.` };
  return b.undo.around(user, () => { put(to, 'YES'); b.log({ userId: user.id, action: 'find email added', leadKey: l.key }); return { ok: true, said: 'Email address added' }; },
    () => { if (oneOf(b, l.key)?.email !== to || bySource(b, 'leader', l.key) || isWritten(b, l.key)) return { error: "This can't be undone, because it was changed again since." }; put(l.email, l.has_email); });
}
export function hide(b, key, user) {
  const l = oneOf(b, key); if (!l || l.key.startsWith('customer:')) return GONE; if (l.not_fit_at) return { ok: true, said: 'Not a fit' };
  if (!isUntouched(b, l.key)) return { error: 'Someone has worked on this one already. Set its state to Lost instead.' };
  return change(b, l.key, user, () => { b.db.prepare('UPDATE gmaps_leads SET not_fit_at=? WHERE key=?').run(b.now(), l.key); skipDrafts(b, l.key, 'hidden in Leader'); b.log({ userId: user.id, action: 'find not a fit', leadKey: l.key }); return { ok: true, said: 'Not a fit' }; });
}
export function show(b, key, user) {
  const l = oneOf(b, key); if (!l) return GONE; if (!l.not_fit_at) return { ok: true, said: 'Back in the list' };
  return change(b, l.key, user, () => { b.db.prepare('UPDATE gmaps_leads SET not_fit_at=NULL WHERE key=?').run(l.key); return { ok: true, said: 'Back in the list' }; });
}
// Kept for another brand than Rajmudra: the status in Leader's table is Rajmudra's, so theirs is changed at the customer. Only with the new scores, which give the labels
const atCustomer = (b, key) => { if (!scoresOn(b)) return false; const id = bySource(b, 'leader', key), { label } = labelsOf(b, [key]).get(key); return !!id && label.length > 0 && !label.includes(RAJMUDRA) && !isOf(b, id, RAJMUDRA); };
// The status and the note. The shared list of customers follows
export function save(b, key, { status, notes } = {}, user) {
  const l = oneOf(b, key); if (!l) return GONE; const was = l.outreach_status || 'new', to = String(status || was);
  if (status && !isOldWord(to)) return { error: 'No such status.' }; if (status && atCustomer(b, l.key)) return { error: 'They belong to another brand. Open the customer to change the status.' }; const text = notes == null ? l.notes || '' : String(notes).slice(0, 10_000);
  return change(b, l.key, user, () => {
    const now = b.now(), next = to === 'new' && was === 'drafted' ? was : to; // the new screen shows "drafted" as not contacted
    stateOf(b).q.updateOutreach.run({ key: l.key, outreach_status: next, notes: text, contacted_at: next !== 'new' && !l.contacted_at ? now : l.contacted_at || null }); // the day of the first contact
    if (atCustomer(b, l.key)) return { ok: true, said: 'Saved' }; // the status of the find says nothing about the other brand
    b.log({ userId: user.id, action: 'status', leadKey: l.key, detail: { from: was, to: next } }); followLead(b, l.key, user);
    return { ok: true, said: 'Saved' };
  });
}

// ---------- long work ----------
const AT_ONCE = 5;
// Reads the websites of finds without an email. At most 500 at a time, best first
export function lookForContacts(b, { grade, priority, limit } = {}) {
  const max = Math.min(500, Math.max(1, Math.trunc(Number(limit)) || 100)), args = { limit: max }, where = [`enrich_status IN ('pending','no_contact','error')`, VISIBLE, `COALESCE(website,'')<>''`];
  const on = scoresOn(b);
  if (grade) { where.push('tw_grade=@grade'); args.grade = String(grade); } if (priority) { where.push('tw_priority=@priority'); args.priority = String(priority); }
  const rows = b.db.prepare(`SELECT * FROM gmaps_leads l WHERE ${where.join(' AND ')} ORDER BY ${on ? orderBy(b) : 'tw_score DESC'}, key LIMIT @limit`).all(args);
  const end = work(b, 'contacts', async (step) => {
    let i = 0, done = 0, found = 0; step({ total: rows.length }); const { q } = stateOf(b), deps = webOf(b);
    await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (i < rows.length && !isOff(b)) { 
      const l = rows[i++];
      try { if ((await readWebsite(q, l, deps)).found) found++; }
      catch (e) { console.error('Leader could not read a website:', e?.message ?? e); } // the others go on
      step({ done: ++done, found });
    } })); scoreSome(b, rows.map(l => l.key));
  });
  return { rows: rows.length, end };
}
export function contacts(b, body) { if (stateOf(b).contacts?.on) return { error: 'Leader is looking already.' }; const { rows } = lookForContacts(b, body); return rows ? { ok: true, said: 'Looking for contact details' } : { error: 'There is nobody left to look for.' }; }
// How well all of them fit, and the website grade of those that have none
export function score(b) {
  if (stateOf(b).scoring?.on) return { error: 'Leader is scoring already.' };
  work(b, 'scoring', async (step) => {
    const { q } = stateOf(b), total = gradeAll(q), left = q.allLeads.all().filter(isUngraded).length; step({ total, done: total - left });
    await regradeAll(q, { ...webOf(b), onEach: (n) => step({ done: total - left + n }), shouldStop: () => isOff(b) }); await scoreAll(b);
  });
  return { ok: true, said: 'Scoring all finds' };
}
