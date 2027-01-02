// The list, one website with its proof, and the decision a person makes.
import { isDnc } from '../../base/dnc.mjs';
import { mayRecheck } from './check.mjs';
import { findingsOf, log, one, together } from '../../base/prospector-tables.mjs';
import { claudeOf, emailsOf, sequence } from './emails.mjs';
import { PITCHES, pitchOf } from './pitch.mjs';
import { agentPart, versionOf } from './written.mjs';
import { hideDetails } from '../../base/details.mjs';
import { KINDS, paysByHand, suggests } from './findings.mjs';
import { nameOf, whoDidWhat } from '../../base/people.mjs';
import { block, contactOf, settle, wipe } from '../../base/prospects.mjs';
export { forget } from '../../base/prospects.mjs';

const PAGE = 100, DECISIONS = ['new', 'fits', 'maybe', 'no', 'blocked'], GROUPS = ['A', 'B', 'C', 'D'];

export function list(O, q = {}) {
  const where = ['1=1'], args = [], add = (sql, v) => { where.push(sql); args.push(v); };
  if (DECISIONS.includes(q.decision)) add('p.decision=?', q.decision); if (GROUPS.includes(q.group)) add('p.grp=?', q.group);
  if (q.city) add('p.city=? COLLATE NOCASE', String(q.city)); if (Number(q.reviewer)) add('p.reviewer=?', Number(q.reviewer)); if (['waiting', 'done', 'by_hand'].includes(q.check)) add('p.check_status=?', q.check);
  if (q.q) add(`p.website LIKE ? ESCAPE '\\'`, '%' + String(q.q).slice(0, 100).replace(/[\\%_]/g, '\\$&') + '%');
  const w = where.join(' AND '), signs = `(SELECT COUNT(DISTINCT kind) FROM prospect_findings f WHERE f.prospect_id=p.id AND kind IN ('calendly','price','india'))`;
  return {
    total: O.db.prepare(`SELECT COUNT(*) n FROM prospects p WHERE ${w}`).get(...args).n,
    rows: O.db.prepare(`SELECT p.id, p.website, p.decision, p.grp "group", p.city, p.check_status, p.reviewer, ${signs} signs FROM prospects p WHERE ${w} ORDER BY signs DESC, p.id LIMIT ${PAGE} OFFSET ?`).all(...args, Math.max(0, Math.floor(Number(q.offset)) || 0)).map(p => ({ ...p, reviewer: nameOf(O, p.reviewer) })),
    counts: Object.fromEntries(DECISIONS.map(d => [d, O.db.prepare('SELECT COUNT(*) n FROM prospects WHERE decision=?').get(d).n])),
    cities: O.db.prepare(`SELECT DISTINCT city FROM prospects WHERE city<>'' ORDER BY city COLLATE NOCASE`).all().map(r => r.city),
    reviewers: O.db.prepare('SELECT DISTINCT reviewer id FROM prospects WHERE reviewer IS NOT NULL').all().map(r => ({ id: r.id, name: nameOf(O, r.id) })).filter(r => r.name).sort((x, y) => x.name.localeCompare(y.name)),
  };
}

// Opening someone's contact details is written in the log
export function detail(O, id, user, now = O.now()) {
  const p = one(O, id); if (!p) return null; const found = findingsOf(O, p.id), steps = sequence(O, p, now), never = steps.state === 'blocked', c = never ? null : contactOf(O, p.id), name = (u) => nameOf(O, u);
  if (c) log(O, user, 'details viewed', p.id);
  return { id: p.id, website: p.website, url: p.url, target_url: p.target_url, anchor: p.anchor, country: p.country, last_seen: p.last_seen, decision: never ? 'blocked' : p.decision, group: p.grp, city: p.city, note: p.note, reviewer: name(p.reviewer), decided_at: p.decided_at,
    check: { status: p.check_status, note: p.check_note, at: p.checked_at, again: mayRecheck(p, now) }, findings: Object.fromEntries(KINDS.map(k => [k, found.filter(f => f.kind === k).map(({ value, page_url, quote }) => ({ value, page_url, quote }))])),
    suggested: suggests(found), suggestedGroup: paysByHand(found) ? 'A' : null,
    contact: c ? { email: c.email, source_url: c.source_url, found_at: c.found_at, confirmed_by: name(c.confirmed_by), first_name: c.first_name, service: c.service, price: c.price, payment_step: c.payment_step } : null,
    sequence: steps, pitch: { ...pitchOf(p, found), options: Object.entries(PITCHES).map(([k, v]) => [k, v.label]) }, emails: emailsOf(O, p.id).map((m) => (({ id, number, subject, body, status, copied_at, sent_at }) => ({ id, number, subject, body, status, copied_at, sent_at, claude: claudeOf(O, m), ...(status !== 'sent' && { version: versionOf(m) }), ...(status === 'draft' && agentPart(O, m)), going: O.db.prepare('SELECT id, state, test, error, sent_at FROM prospect_outbox WHERE email_id=? ORDER BY id DESC').get(id) ?? null }))(m)),
    replies: O.db.prepare('SELECT id, from_email, subject, body, received_at, label, handled_at, test FROM prospect_replies WHERE prospect_id=? ORDER BY received_at, id').all(p.id),
    answers: O.db.prepare('SELECT id, reply_id, body, state, test, error, sent_at FROM prospect_outbox WHERE prospect_id=? AND reply_id IS NOT NULL ORDER BY id').all(p.id) };
}

export function decide(O, id, { decision, group, city, note, pitch, removeDetails } = {}, user, now = O.now()) {
  const p = one(O, id); if (!p) return { error: "Can't find that website." };
  if (!DECISIONS.includes(decision)) return { error: 'Choose Fits, Maybe, Not a fit or Do not contact.' }; if (group && !GROUPS.includes(group)) return { error: 'Choose a group from A to D.' }; if (pitch && !Object.hasOwn(PITCHES, pitch)) return { error: 'Choose one of the pitches.' };
  if (decision === 'blocked') return block(O, p.id, user, now);
  if (isDnc(O, { domain: p.website })) return { error: 'This website is on the do-not-contact list, and that stays so.' };
  const c = contactOf(O, p.id);
  if (c && decision !== 'fits' && !removeDetails) return { confirm: true, error: 'This deletes the saved contact details and drafts for this person.' };
  const line = (v, had, max) => (v === undefined ? had : hideDetails(String(v ?? '')).replace(/[ \t]+/g, ' ').trim().slice(0, max) || null);
  together(O, () => {
    if (c && decision !== 'fits') { wipe(O, p.id); log(O, user, 'details deleted', p.id); }
    O.db.prepare('UPDATE prospects SET decision=?, grp=?, pitch=?, city=?, note=?, reviewer=?, decided_at=? WHERE id=?').run(decision, group === undefined ? p.grp : group || null, pitch === undefined ? p.pitch : pitch || null, line(city, p.city, 60), line(note, p.note, 1000), user.id, now, p.id);
    if (decision !== p.decision) log(O, user, 'decided', p.id, { from: p.decision, to: decision });
  });
  if (c && decision !== 'fits') settle(O); return { ok: true };
}

// who did what, newest first
export const history = (O) => { const site = O.db.prepare('SELECT website FROM prospects WHERE id=?'); return whoDidWhat(O, 'prospect').map(({ ref, ...r }) => ({ ...r, website: /^prospect:\d+$/.test(ref ?? '') ? site.get(Number(ref.slice(9)))?.website ?? null : null })); };
