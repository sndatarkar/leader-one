// poster/posts.mjs — a post's life: drafted by Claude, given a time, checked, approved by a person or (in hands-off mode) by its check, posted, then its results.
import { createHash } from 'node:crypto';
import { costOf, limitFor } from './budget.mjs';
import { auto, settings } from './db.mjs';
import { BLOCKING, isDay, isLink, istDay, problems, sentences, xLength } from './rules.mjs';

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, NEWS_LIFE = 3 * DAY, RESULTS_AFTER = 2 * DAY, ENOUGH = 5;
export const APART = 30 * MIN; // between two posts of one account
const LEAD = 2 * HOUR, AHEAD = 30; // a draft needs time to be checked; days to look ahead for a free time
export const VOICES = ['founder', 'brand'], LANES = ['planned', 'search', 'pr'], KINDS = ['story', 'joke', 'question', 'tip', 'numbers', 'product', 'news', 'research'];
export const REASONS = ['not true', 'not funny', 'not us', 'too late'];
// a change about these always needs a person to check the facts, and so does a mistake that affected users
const CAREFUL = /\b(pay\w*|paid|money|refund\w*|fees?|charg\w*|invoic\w*|pric\w*|gst|tax\w*|commission|privacy|personal)\b/i, MISTAKE = /^fix\b|^Fixed in /;
const careful = (i) => CAREFUL.test(`${i.title}\n${i.body}`) || MISTAKE.test(i.title) || MISTAKE.test(i.body || '');

const REGULAR = new Set(['india asks google', 'what we broke this week', 'what we broke at meeticulous this week', 'the monthly receipt']); // these names may come back every week

const line = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const lines = (v) => String(v ?? '').replace(/\r\n?/g, '\n').trim();
const find = (O, id) => O.db.prepare('SELECT * FROM poster_posts WHERE id=?').get(Number(id) || 0);
const GONE = { error: "Can't find that post." };
// what a person saw: the words and the first reply. It changes when either does
const version = (r) => createHash('sha256').update(JSON.stringify([r.text, r.first_reply])).digest('hex').slice(0, 12);
const source = (r) => ({ text: r.text, kind: r.kind, sourceUrl: r.source_url, sourceDate: r.source_date });
// may go to the community with nobody approving it: the founder's, no facts to check, not sensitive, nothing wrong with it, and not old. In hands-off mode the check approves instead
export const unattended = (O, r, now) => !auto(O).on && r.voice === 'founder' && r.status === 'draft' && r.confirm_json === '[]' && !flagged(O, r) && !problems(source(r), now).length && (r.for_day ? r.for_day >= istDay(now) : now - r.created_at < 2 * DAY);
// what a second look found, as long as the words are still the ones it read
const checkOf = (r) => r.check_json && r.checked_version === version(r) ? JSON.parse(r.check_json) : null;
const flagged = (O, r) => !!(sensitive(O, r) || checkOf(r)?.sensitive || checkOf(r)?.wrong);
const sendingNow = (r, now) => now - (r.posting_at ?? -Infinity) < 2 * MIN;
const stateOf = (O, r, now) => r.status === 'posted' ? 'posted' : r.status === 'skipped' || r.status === 'expired' ? 'dropped' : r.posting_at ? (sendingNow(r, now) ? 'going' : 'sent') : r.held ? (r.at && r.at < now - DAY ? 'missing' : 'onx')
  : r.x_error ? 'problem' : r.status === 'approved' ? 'going' : auto(O).on && !checkOf(r) && !r.owner_only ? 'checking' : 'needs';
const show = (O, r, now) => r && { id: r.id, voice: r.voice, lane: r.lane, kind: r.kind, text: r.text, length: xLength(r.text), version: version(r), status: r.status, edited: !!r.edited, day: r.for_day,
  at: r.at, when: r.posted_at ?? r.at ?? (r.status === 'skipped' || r.status === 'expired' ? r.created_at : null), state: stateOf(O, r, now), dropped: r.status === 'skipped' ? r.skip_reason : r.status === 'expired' ? 'too late' : null, check: checkOf(r),
  source: r.source_url && { name: r.source_name, url: r.source_url, date: r.source_date }, confirm: JSON.parse(r.confirm_json), picture: r.picture, firstReply: r.first_reply, expiresAt: r.expires_at,
  warnings: r.status === 'draft' ? problems(source(r), now) : [], postedAt: r.posted_at, postingAt: r.posting_at, held: !!r.held, xError: r.x_error, url: r.post_url, views: r.views, likes: r.likes, replies: r.replies, saves: r.saves,
  community: { at: r.community_at, url: r.community_url, error: r.community_error, byItself: !r.community_at && unattended(O, r, now) },
  cost: costOf(O, r.id) ?? (r.status === 'posted' && (r.posted_by || r.held) ? 0 : null), // in dollars
  due: r.status === 'posted' && !r.results_at && now - r.posted_at >= RESULTS_AFTER };
const log = (O, user, action, id) => O.log({ userId: user?.id ?? null, action, detail: { post: Number(id) } });

// For Today: how many wait for a person, and how many didn't go out as planned
export function waiting(O, now) {
  const states = O.db.prepare(`SELECT * FROM poster_posts WHERE status='approved' OR (status='draft' AND (expires_at IS NULL OR expires_at>=?))`).all(now).map(r => stateOf(O, r, now)), n = (s) => states.filter(x => x === s).length;
  return { check: n('needs'), wrong: n('problem') + n('missing') };
}
export function expire(O, now) { O.db.prepare(`UPDATE poster_posts SET status='expired' WHERE status IN ('draft','approved') AND posting_at IS NULL AND held=0 AND expires_at<?`).run(now); }

// ---------- times ----------
const timeOn = (day, time) => Date.parse(`${day}T${time.padStart(5, '0')}:00+05:30`);
const subjects = (r) => [...JSON.parse(r.ideas_json), ...(r.source_url ? [r.source_url] : [])];
// everything that has a time or went out since midnight. A post that was refused no longer needs its time
const taken = (O, now) => O.db.prepare(`SELECT id, voice, ideas_json, source_url, ifnull(posted_at, at) t FROM poster_posts WHERE (status IN ('draft','approved') AND at IS NOT NULL AND x_error IS NULL) OR (status='posted' AND posted_at>=?)`)
  .all(timeOn(istDay(now), '0:00')).map(r => ({ id: r.id, voice: r.voice, t: r.t, day: istDay(r.t), subjects: subjects(r) }));
const room = (O, list, voice, day, now) => limitFor(O, voice, now) - list.filter(x => x.voice === voice && x.day === day).length;
const clash = (list, voice, t) => list.some(x => x.voice === voice && Math.abs(x.t - t) < APART);
const freeTimes = (O, list, voice, day, now, from = now) => room(O, list, voice, day, now) <= 0 ? [] : settings(O).times[voice].map(x => ({ ...x, t: timeOn(day, x.time) })).filter(x => x.t >= from && !clash(list, voice, x.t));
export function openTimes(O, now, days = 3) { // for Claude: what the next days still need
  plan(O, now); const list = taken(O, now), all = Array.from({ length: days }, (_, i) => istDay(now + i * DAY));
  return Object.fromEntries(VOICES.map(v => [v, all.flatMap(day => freeTimes(O, list, v, day, now, now + LEAD).slice(0, Math.max(0, room(O, list, v, day, now))).map(x => `${day} ${x.time} ${x.lane}`))]));
}

// Gives every post that can go out a time. In hands-off mode a draft that waits for the owner holds none, so ignoring it leaves no gap
export function plan(O, now) {
  expire(O, now);
  const today = istDay(now), own = !O.db.isTransaction;
  const missed = `at IS NOT NULL AND held=0 AND posting_at IS NULL AND ((status='draft' AND at<=${Number(now)}) OR (status='approved' AND x_error IS NULL AND at<${timeOn(today, '0:00')}))`;
  const waiting = () => O.db.prepare(`SELECT * FROM poster_posts WHERE status IN ('draft','approved') AND at IS NULL AND held=0 AND posting_at IS NULL AND x_error IS NULL ORDER BY status='draft', id`).all().filter(r => r.status === 'approved' || !(auto(O).on && (checkOf(r) || r.owner_only)));
  if (!waiting().length && !O.db.prepare(`SELECT 1 FROM poster_posts WHERE ${missed}`).get()) return;
  if (own) O.db.exec('BEGIN IMMEDIATE'); // the app and Claude's connector may both be giving out times
  try {
    O.db.exec(`UPDATE poster_posts SET at=NULL, moved=0 WHERE ${missed}`);
    const list = taken(O, now), rank = (r, x) => x.lane === r.lane ? 0 : x.lane === 'any' ? 1 : 2;
    for (const r of waiting()) {
      const first = r.for_day > today ? Date.parse(r.for_day) : Date.parse(today), about = subjects(r);
      for (let i = 0; i < AHEAD; i++) {
        const day = new Date(first + i * DAY).toISOString().slice(0, 10); if (r.expires_at && timeOn(day, '0:00') >= r.expires_at) break;
        if (list.some(x => x.day === day && x.subjects.some(s => about.includes(s)))) continue;
        const [x] = freeTimes(O, list, r.voice, day, now, now + (r.status === 'draft' ? LEAD : 0)).filter(x => !(r.expires_at <= x.t && r.expires_at)).sort((a, b) => rank(r, a) - rank(r, b) || a.t - b.t); if (!x) continue;
        O.db.prepare('UPDATE poster_posts SET at=? WHERE id=?').run(x.t, r.id); list.push({ id: r.id, voice: r.voice, t: x.t, day, subjects: about }); break;
      }
    }
    if (own) O.db.exec('COMMIT');
  } catch (e) { if (own && O.db.isTransaction) O.db.exec('ROLLBACK'); throw e; }
}
// times that passed while posting was off are not made up for
export function replan(O, now) { O.db.prepare(`UPDATE poster_posts SET at=NULL WHERE status='approved' AND held=0 AND posting_at IS NULL AND at<=?`).run(now); plan(O, now); }

export function setTime(O, id, at, user, now) {
  const p = find(O, id), t = Number(at); if (!p) return GONE;
  if (!['draft', 'approved'].includes(p.status) || p.posting_at) return { error: 'This post can no longer move.' };
  if (at === null || !Number.isInteger(t) || Math.abs(t - now) > 60 * DAY) return { error: 'Choose a day and a time.' };
  if (!p.held) { // a post scheduled on X by hand: X keeps its time, this only writes it down
    if (t <= now) return { error: 'Choose a time that is still to come.' };
    if (p.expires_at && t >= p.expires_at) return { error: 'This news is too old by then.' };
    const list = taken(O, now).filter(x => x.id !== p.id);
    if (clash(list, p.voice, t)) return { error: 'Another post of this account is less than 30 minutes away.' };
    if (room(O, list, p.voice, istDay(t), now) <= 0) return { error: 'That day is full for this account.' };
  }
  O.db.prepare('UPDATE poster_posts SET at=?, for_day=?, moved=1 WHERE id=?').run(t, istDay(t), p.id);
  if (p.held) { // the app's own posts make way: the ones too close to it, then the last ones of a day that is too full
    const own = O.db.prepare(`SELECT id, at FROM poster_posts WHERE voice=? AND held=0 AND status IN ('draft','approved') AND posting_at IS NULL AND at IS NOT NULL ORDER BY at DESC`).all(p.voice).filter(x => istDay(x.at) === istDay(t)), away = (x) => O.db.prepare('UPDATE poster_posts SET at=NULL, moved=0 WHERE id=?').run(x.id);
    const near = own.filter(x => Math.abs(x.at - t) < APART), over = -room(O, taken(O, now), p.voice, istDay(t), now) - near.length; near.forEach(away); if (over > 0) own.filter(x => !near.includes(x)).slice(0, over).forEach(away); plan(O, now);
  }
  log(O, user, 'post moved', id); return { ok: true };
}

// ---------- the second check ----------
const OURS = /@?meeticulous|\b(?:we|us|ours?|ourselves)\b/i, MINE = /\b(?:I|my)\b/, MONEY = /₹|\bRs\.?(?=\W|\d)|\b(?:rupees?|free|cost\w*|cheap\w*|discount\w*|earn\w*)\b|\b(?:pro|starter) plan\b/i;
const FAULT = /\b(?:broke\w*|bugs?|mistakes?|outage|down for|went down|sorry|apolog\w*|fixed|crash\w*|errors?|wrong|lost|leak\w*|hack\w*|fail\w*)\b/i, NUMBER = /\d|\b(?:hundreds?|thousands?|lakhs?|crores?)\b/i;
// why the owner must read this one himself, whatever Claude thinks of it
export function sensitive(O, r) {
  const ideas = JSON.parse(r.ideas_json).map(i => O.db.prepare('SELECT * FROM poster_ideas WHERE id=?').get(i)).filter(i => i?.source === 'changelog' || i?.source === 'pr');
  if (r.owner_only) return r.owner_only; // a GTM Engineer may edit, but only the owner approves
  if (r.kind === 'numbers') return 'It gives our own numbers.';
  if (ideas.some(careful)) return 'The change is about money, privacy or a mistake.';
  const ours = OURS.test(r.text.replace(/\bUS\b/g, '')), news = r.kind === 'product' || r.lane === 'pr';
  if ((ours || news) && (CAREFUL.test(r.text) || MONEY.test(r.text))) return 'It speaks of Meeticulous together with money or privacy.';
  if ((ours || news || (r.voice === 'founder' && MINE.test(r.text))) && FAULT.test(r.text)) return 'It speaks of a mistake or a fault of ours.';
  return ours && NUMBER.test(r.text) ? 'It may give our own numbers.' : null;
}
export const toCheck = (O, now) => { plan(O, now); return O.db.prepare(`SELECT * FROM poster_posts WHERE status='draft' AND held=0 AND posting_at IS NULL ORDER BY at IS NULL, at, id`).all().filter(r => !checkOf(r)).map(r => ({ ...show(O, r, now), roundId: r.round_id })); };

export function saveCheck(O, id, d, now) {
  expire(O, now); const p = find(O, id); if (!p) return GONE;
  if (p.status !== 'draft' || p.held) return { error: 'This post is not waiting for a check.' };
  if (d.seen !== version(p)) return { error: 'Someone changed this post. Get it again with posts_to_check.' };
  if (checkOf(p)) return { error: 'This post was already checked.' };
  const confirm = JSON.parse(p.confirm_json), given = Array.isArray(d.facts) ? d.facts : [];
  const facts = confirm.map((_, i) => { const f = given.find(x => x?.number === i + 1); return f && typeof f.holds === 'boolean' ? { holds: f.holds, proof: isLink(line(f.proof, 500)) ? line(f.proof, 500) : null, note: line(f.note, 300) || null } : null; });
  if (facts.includes(null) || given.length !== confirm.length) return { error: `Answer each fact once, by its number. There are ${confirm.length}.` };
  if (facts.some(f => f.holds && !f.proof)) return { error: 'A fact that holds needs the link of the page that proves it.' };
  if (facts.some(f => !f.holds && !f.note)) return { error: 'Say in a note why a fact does not hold.' };
  if (typeof d.sensitive !== 'string' || typeof d.wrong !== 'string') return { error: 'Fill in sensitive and wrong. Leave them empty when there is nothing.' };
  const on = auto(O).on, bare = on && ['news', 'research'].includes(p.kind) && !confirm.length && 'It has no fact to check.';
  const wrong = line(d.wrong, 300) || problems(source(p), now)[0]?.message || null, check = { at: now, facts, sensitive: sensitive(O, p) || line(d.sensitive, 300) || (!wrong && bare) || null, wrong };
  const failed = check.wrong || facts.find(f => !f.holds)?.note, to = !on || check.sensitive ? 'draft' : failed ? 'skipped' : 'approved';
  if (!O.db.prepare(`UPDATE poster_posts SET checked_version=?, check_json=?, status=?, skip_reason=?, at=CASE WHEN ? THEN NULL ELSE at END WHERE id=? AND status='draft' AND held=0 AND text=? AND first_reply IS ? AND confirm_json=? AND owner_only IS ?`)
    .run(d.seen, JSON.stringify(check), to, to === 'skipped' ? `The check: ${failed}` : null, Number(on && to === 'draft' && !p.moved || (to === 'approved' && p.at <= now)), p.id, p.text, p.first_reply, p.confirm_json, p.owner_only).changes) return CHANGED;
  log(O, null, { draft: 'post checked by Claude', skipped: 'post dropped after its check', approved: 'post approved by its check' }[to], id); plan(O, now);
  return { ok: true, result: { draft: check.sensitive ? 'It waits for the owner.' : 'The owner sees what you found.', skipped: 'Dropped.', approved: 'It goes out at its time.' }[to] };
}

// ---------- Claude's side ----------
export function addDraft(O, d, { roundId = null, now }) {
  const text = lines(d.text), reply = lines(d.first_reply), sourceUrl = line(d.source_url, 500), sourceDate = line(d.source_date, 20), day = line(d.day, 10);
  if (!VOICES.includes(d.voice)) return { error: `voice must be one of: ${VOICES.join(', ')}.` };
  if (!LANES.includes(d.lane)) return { error: `lane must be one of: ${LANES.join(', ')}.` };
  if (!KINDS.includes(d.kind)) return { error: `kind must be one of: ${KINDS.join(', ')}.` };
  if (!text) return { error: 'The text is empty.' };
  if (day && !isDay(day)) return { error: 'day must look like 2026-12-31.' };
  const wrong = problems({ text, kind: d.kind, sourceUrl, sourceDate }, now); if (wrong.length) return { error: wrong.map(p => p.message).join(' ') };
  const wrongReply = reply && problems({ text: reply, kind: 'tip' }, now); if (wrongReply?.length) return { error: `In the first reply: ${wrongReply.map(p => p.message).join(' ')}` };

  const ids = [...new Set((Array.isArray(d.idea_ids) ? d.idea_ids : []).map(Number))], ideas = ids.map(i => O.db.prepare('SELECT * FROM poster_ideas WHERE id=?').get(i || 0));
  const uses = O.db.prepare(`SELECT COUNT(*) n FROM poster_posts p, json_each(p.ideas_json) j WHERE j.value=? AND p.voice=? AND p.status NOT IN ('skipped','expired')`);
  for (const [k, i] of ideas.entries()) {
    if (!i || i.state === 'passed') return { error: `Idea ${ids[k]} was not offered.` };
    if (i.state === 'waiting') return { error: `Idea ${i.id} is merged but not released yet.` };
    if (uses.get(i.id, d.voice).n >= (i.source === 'box' ? 2 : 1)) return { error: `The ${d.voice} already has a post about idea ${i.id}.` };
  }
  const changes = ideas.filter(i => i.source === 'changelog' || i.source === 'pr');
  if ((d.kind === 'product' || d.lane === 'pr') && !changes.length) return { error: 'A product post needs the id of an idea from the changelog or a released PR.' };
  const confirm = (Array.isArray(d.confirm) ? d.confirm : []).map(c => line(c, 300)).filter(Boolean).slice(0, 6);
  const touchy = changes.some(careful), old = d.kind === 'research' && (sourceDate === 'undated' || sourceDate < istDay(now - 365 * DAY));
  if (!confirm.length && touchy) return { error: 'This is about money, privacy or a mistake. Add a Confirm line with the fact a person must check.' };
  if (!confirm.length && old) return { error: 'The source is undated or over a year old. Add a Confirm line with the fact a person must check.' };
  const said = new Set(O.db.prepare('SELECT text, original FROM poster_posts').all().flatMap(p => [...sentences(p.text), ...sentences(p.original)])); // ponytail: reads every post, fine for years at ten a day
  const again = sentences(text).find(s => s.split(' ').length >= 4 && !REGULAR.has(s) && said.has(s)); if (again) return { error: `Another post already says: "${again}". Say it differently.` };

  O.db.exec('BEGIN IMMEDIATE');
  try {
    const id = Number(O.db.prepare(`INSERT INTO poster_posts (voice,lane,kind,text,original,source_name,source_url,source_date,confirm_json,picture,first_reply,ideas_json,status,for_day,round_id,created_at,expires_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'draft',?,?,?,?)`)
      .run(d.voice, d.lane, d.kind, text, text, line(d.source_name, 120) || null, isLink(sourceUrl) ? sourceUrl : null, sourceDate || null, JSON.stringify(confirm), line(d.picture, 500) || null, reply || null, JSON.stringify(ids), day || null, roundId, now, d.kind === 'news' ? now + NEWS_LIFE : null).lastInsertRowid);
    for (const i of ids) O.db.prepare(`UPDATE poster_ideas SET state='used' WHERE id=?`).run(i);
    O.db.exec('COMMIT'); log(O, null, 'post drafted by Claude', id);
    return { id };
  } catch (e) { O.db.exec('ROLLBACK'); throw e; }
}

// what worked, what a person changed and what they threw away
export function lessons(O) {
  const all = (sql) => O.db.prepare(`SELECT * FROM poster_posts WHERE ${sql}`).all();
  return {
    results: all('results_at IS NOT NULL ORDER BY posted_at DESC LIMIT 20').map(r => ({ voice: r.voice, kind: r.kind, text: r.text, posted: istDay(r.posted_at), views: r.views, likes: r.likes, replies: r.replies, saves: r.saves })),
    person_changed: all(`edited=1 AND status<>'skipped' ORDER BY id DESC LIMIT 5`).map(r => ({ voice: r.voice, you_wrote: r.original, person_changed_it_to: r.text })),
    skipped: all(`status='skipped' ORDER BY id DESC LIMIT 10`).map(r => ({ voice: r.voice, kind: r.kind, text: r.text, reason: r.skip_reason })),
  };
}

// ---------- a person's side ----------
const CHANGED = { error: 'Someone changed this post. Look at it again.' };

export function editPost(O, id, { text, firstReply, seen }, user, now) {
  const p = find(O, id), t = lines(text), reply = firstReply === undefined ? p?.first_reply : lines(firstReply) || null;
  if (!p) return GONE; if (!t) return { error: 'Write something first.' }; if (t.length > 4000 || (reply || '').length > 1000) return { error: 'This is too long to save.' };
  if (p.status !== 'draft') return { error: p.status === 'approved' ? 'Move it back to draft first.' : 'This post is no longer a draft.' };
  if (seen !== undefined && seen !== version(p)) return CHANGED;
  if (!O.db.prepare(`UPDATE poster_posts SET text=?, first_reply=?, edited=?, owner_only=ifnull(?, owner_only), community_error=NULL, x_error=NULL WHERE id=? AND status='draft' AND text=? AND first_reply IS ?`).run(t, reply, Number(t !== p.original), t !== p.text || reply !== p.first_reply ? 'A person changed the words.' : null, p.id, p.text, p.first_reply).changes) return CHANGED;
  log(O, user, 'post edited', id); return { ok: true, warnings: problems(source(find(O, id)), now) };
}

export function approve(O, id, { confirmed, seen } = {}, user, now) {
  expire(O, now); const p = find(O, id); if (!p) return GONE;
  if (seen !== undefined && seen !== version(p)) return CHANGED;
  if (p.status === 'approved') return { ok: true };
  if (p.status === 'expired') return { error: 'This news has expired. News must be posted within three days.' };
  if (p.status !== 'draft') return { error: 'Only a draft can be approved.' };
  const stop = problems(source(p), now).find(x => BLOCKING.has(x.code)); if (stop) return { error: stop.message };
  const ticks = new Set(Array.isArray(confirmed) ? confirmed : []), proven = checkOf(p)?.facts ?? []; if (!JSON.parse(p.confirm_json).every((_, i) => ticks.has(i) || proven[i]?.holds)) return { error: 'Tick each fact once you have checked it.' };
  if (!O.db.prepare(`UPDATE poster_posts SET status='approved', approved_by=?, at=CASE WHEN held=0 AND at<=? THEN NULL ELSE at END WHERE id=? AND status='draft' AND text=? AND first_reply IS ?`).run(user.id, now, p.id, p.text, p.first_reply).changes) return CHANGED;
  log(O, user, 'post approved', id); plan(O, now); return { ok: true };
}
export function approveMany(O, posts, user, now) { // [{ id, seen }]. A post with a warning is read on its own
  const list = (Array.isArray(posts) ? posts : []).slice(0, 100), approved = list.filter(p => p?.seen && !flagged(O, find(O, p.id) ?? { ideas_json: '[]', text: '' }) && approve(O, p.id, { seen: p.seen }, user, now).ok).length;
  return { approved, left: list.length - approved };
}

// X may take a minute to answer. Until then nobody may move the post, or its link would be lost and it could go out twice
const SENDING = { error: 'This was just sent to X. Wait two minutes, then look again.' }, sending = (O, id, now) => sendingNow(find(O, id) ?? {}, now);
const move = (O, id, from, set, args, user, action, error) => {
  if (!O.db.prepare(`UPDATE poster_posts SET ${set} WHERE id=? AND status=?`).run(...args, Number(id) || 0, from).changes) return find(O, id) ? { error } : GONE;
  log(O, user, action, id); return { ok: true };
};
export function skip(O, id, reason, user) { // also stops a post that was already approved
  if (!REASONS.includes(reason)) return { error: 'Choose why.' };
  if (!O.db.prepare(`UPDATE poster_posts SET status='skipped', skip_reason=? WHERE id=? AND status IN ('draft','approved') AND posting_at IS NULL`).run(reason, Number(id) || 0).changes) return find(O, id) ? { error: 'Only a post that is still to go out can be stopped.' } : GONE;
  log(O, user, 'post skipped', id); return { ok: true };
}
export const backToDraft = (O, id, user, now) => sending(O, id, now) ? SENDING : move(O, id, 'approved', `status='draft', approved_by=NULL, posting_at=NULL, x_error=NULL, owner_only='It was moved back to draft.'`, [], user, 'post back to draft', 'Only an approved post can go back.');

const postedOn = (O, voice, now) => O.db.prepare(`SELECT * FROM poster_posts WHERE voice=? AND status='posted' AND posted_at>? ORDER BY posted_at`).all(voice, now - 2 * DAY).filter(p => istDay(p.posted_at) === istDay(now));

export function markPosted(O, id, { url }, user, now) {
  const link = line(url, 300), p = find(O, id); if (!p) return GONE; if (p.status === 'approved' && sending(O, id, now)) return SENDING;
  if (link && !/^https:\/\/(x|twitter)\.com\/\w+\/status\/\d+/.test(link)) return { error: 'Paste the link of the post on X, or leave it empty.' };
  if (p.status === 'posted') { if (link) O.db.prepare('UPDATE poster_posts SET post_url=? WHERE id=?').run(link, p.id); return { ok: true }; }
  const r = move(O, id, 'approved', `status='posted', posted_by=?, posted_at=?, post_url=?`, [user.id, now, link || null], user, 'post marked as posted', 'Only an approved post can be marked as posted.');
  const limit = settings(O).limits[p.voice];
  return r.ok && postedOn(O, p.voice, now).length > limit ? { ok: true, warning: `That is more than ${limit} today.` } : r;
}

// someone scheduled it on X by hand, so the app must not post it too
export function hold(O, id, on, user) {
  if (typeof on !== 'boolean') return { error: 'Choose yes or no.' };
  if (!O.db.prepare(`UPDATE poster_posts SET held=?, at=NULL, moved=0 WHERE id=? AND held<>? AND status IN ('draft','approved') AND posting_at IS NULL`).run(Number(on), Number(id) || 0, Number(on)).changes) { const p = find(O, id); return !p ? GONE : ['draft', 'approved'].includes(p.status) && !p.posting_at ? { ok: true } : { error: 'This post was already sent to X.' }; }
  log(O, user, on ? 'post scheduled on X by hand' : 'post given back to the app', id); return { ok: true };
}
// the app saw it on the profile
export const found = (O, id, url, at) => { if (O.db.prepare(`UPDATE poster_posts SET status='posted', posted_at=?, post_url=? WHERE id=? AND held=1 AND status IN ('draft','approved')`).run(at, url, id).changes) log(O, null, 'post found on X', id); };

// ---------- posting by the app: only what a person approved, once its time has come ----------
export function due(O, now) {
  plan(O, now); const { accounts } = settings(O);
  return VOICES.flatMap(v => postedOn(O, v, now).length >= limitFor(O, v, now) ? [] : O.db.prepare(`SELECT * FROM poster_posts WHERE voice=? AND status='approved' AND held=0 AND posting_at IS NULL AND x_error IS NULL AND at<=? ORDER BY at, id`).all(v, now)
    .map(p => ({ id: p.id, account: accounts[v], at: p.at, text: p.text, seen: version(p) })));
}

// claimed before it is sent, so a run that dies halfway can never post it twice
export function startPosting(O, id, seen, now) {
  const d = due(O, now).find(x => x.id === Number(id)); if (!d) return { error: 'This post is not due. Do not post it.' };
  if (seen !== d.seen) return { error: 'Someone changed this post. Do not post it now.' };
  const p = find(O, id);
  if (!O.db.prepare(`UPDATE poster_posts SET posting_at=? WHERE id=? AND status='approved' AND posting_at IS NULL AND text=? AND first_reply IS ?`).run(now, p.id, p.text, p.first_reply).changes) return { error: 'Another run has this post. Do not post it.' };
  log(O, null, 'post started by the app', id); return { ok: true };
}

export function finishPosting(O, id, { url, not_posted }, now) {
  const p = find(O, id); if (!p) return GONE; if (p.status !== 'approved' || !p.posting_at) return { error: 'This post was not being sent.' };
  if (not_posted === true) { O.db.prepare(`UPDATE poster_posts SET posting_at=NULL WHERE id=? AND status='approved'`).run(p.id); log(O, null, 'post not taken by X', id); return { ok: true }; }
  const link = line(url, 300), name = settings(O).accounts[p.voice].slice(1), m = link.match(/^https:\/\/(?:x|twitter)\.com\/(\w+)\/status\/\d+/);
  if (m?.[1].toLowerCase() !== name.toLowerCase()) return { error: `Give the link of the post on @${name}.` };
  return move(O, id, 'approved', `status='posted', posted_at=?, post_url=?`, [now, link], null, 'post sent to X', 'This post is no longer approved.');
}

// X, or a rule of ours, said no to this post. Editing it or moving it back to draft clears this
export function refused(O, id, why) { O.db.prepare(`UPDATE poster_posts SET x_error=? WHERE id=? AND status='approved'`).run(why, id); log(O, null, 'post refused for X', id); }

export function saveResults(O, id, body, user, now) {
  const p = find(O, id); if (!p) return GONE; if (p.status !== 'posted') return { error: 'Results are for posts that are out.' };
  const got = ['views', 'likes', 'replies', 'saves'].map(k => { const v = String(body[k] ?? '').replace(/[,\s]/g, ''); return v === '' ? null : /^\d{1,10}$/.test(v) ? Number(v) : NaN; });
  if (got.some(Number.isNaN) || got.every(v => v === null)) return { error: 'Type whole numbers, such as 1200.' };
  O.db.prepare('UPDATE poster_posts SET views=?, likes=?, replies=?, saves=?, results_at=? WHERE id=?').run(...got, now, p.id);
  log(O, user, 'post results saved', id); return { ok: true };
}

// ---------- the screens ----------
export function calendar(O, now, { from, days } = {}) {
  plan(O, now);
  const today = istDay(now), n = Number(days ?? 7); if ((from && !isDay(from)) || !Number.isInteger(n) || n < 1 || n > 42) return { error: 'Choose a day.' };
  const start = from || new Date(Date.parse(today) - ((new Date(today).getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10), all = Array.from({ length: n }, (_, i) => new Date(Date.parse(start) + i * DAY).toISOString().slice(0, 10)), a = timeOn(all[0], '0:00');
  const get = (where, ...args) => O.db.prepare(`SELECT * FROM poster_posts WHERE ${where}`).all(...args).map(r => show(O, r, now)), soonest = (x, y) => (x.when ?? Infinity) - (y.when ?? Infinity) || x.id - y.id;
  const live = get(`status IN ('draft','approved')`).sort(soonest), needsHim = (p) => ['needs', 'problem', 'sent', 'missing'].includes(p.state) || (p.held && !p.at), list = taken(O, now);
  // one that never got a time sits on the day it was written
  const posts = get(`ifnull(posted_at, ifnull(at, CASE WHEN status IN ('skipped','expired') THEN created_at END)) BETWEEN ? AND ?`, a, a + n * DAY - 1).sort(soonest);
  const { on, since } = auto(O), noon = timeOn(today, '12:00');
  return { today, from: start, days: n, accounts: settings(O).accounts, limits: Object.fromEntries(VOICES.map(v => [v, limitFor(O, v, now)])),
    free: Object.fromEntries(all.filter(d => d >= today).map(d => [d, Object.fromEntries(VOICES.map(v => [v, Math.min(Math.max(0, room(O, list, v, d, now)), freeTimes(O, list, v, d, now).length)]))])),
    posts, attention: live.filter(needsHim), unplaced: live.filter(p => !p.at && !needsHim(p)),
    // Claude checks in the daytime, so nobody is told off in the morning for a quiet night
    auto: { on, late: on && now > noon && since < now - 6 * HOUR && O.db.prepare(`SELECT * FROM poster_posts WHERE status='draft' AND held=0 AND created_at<?`).all(now - 6 * HOUR).some(r => !checkOf(r)) } };
}

export function posted(O, now) {
  const posts = O.db.prepare(`SELECT * FROM poster_posts WHERE status='posted' ORDER BY posted_at DESC, id DESC LIMIT 200`).all().map(r => show(O, r, now)), groups = new Map();
  for (const p of posts) if (p.views !== null) { const k = `${p.voice} ${p.kind}`; groups.set(k, [...(groups.get(k) || []), p.views]); }
  const middle = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
  return { posts, summary: [...groups].filter(([, v]) => v.length >= ENOUGH).map(([k, v]) => { const [voice, kind] = k.split(' '); return { voice, kind, count: v.length, views: middle(v) }; }).sort((a, b) => b.views - a.views) };
}
