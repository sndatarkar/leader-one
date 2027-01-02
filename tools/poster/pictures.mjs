// The picture of a post: what Claude may ask for, its fingerprint, the file on this PC, and the owner's own photos. How a page is drawn is in parts.mjs.
// The words are kept in the database and the file is only a copy, so a picture can always be drawn again, also after a backup was put back.
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { dataDir, readFiles } from '../../base/email/files.mjs';
import { BRAND, settings } from './db.mjs';
import { own } from '../../base/brands.mjs';
import { drawPage, H, KINDS, LAYOUTS, MOODS, photoPage, W } from './parts.mjs';
import { hasLink, problems, smallLetter } from './rules.mjs';
import { cantDraw } from './type.mjs';

const MOST = 4, FIRST = 20, MAX_FILE = 5_000_000, PHOTO = { file: 4_000_000, sides: [300, 6000] }, CLOCK = /^([01]?\d|2[0-3]):[0-5]\d$/, sha = (s) => createHash('sha256').update(s).digest('hex');
// A page may never pass for a message, a bank, a payment, the news or the government. These are the names that come up most, and no list has them all:
// the rules for Claude, its check and the owner's look are what counts
const LOOKALIKE = /whats\s?app|telegram|instagram|facebook|messenger|gmail|google|youtube|linkedin|twitter|phone\s?pe|paytm|\bg\s?pay\b|\bbhim\b|\bupi\b|razorpay|amazon|flipkart|zomato|swiggy|\buber\b|irctc|indian railways|\b(?:sbi|hdfc|icici|kotak|rbi|npci|ndtv|aaj tak|cbi)\b|\bbank\b|aadhaar|pan card|income tax|\bgst(?:in)?\b|government of|\bgovt\b|\bpolice\b|high court|supreme court|breaking news|व्हॉट्सअ|व्हाट्सए|वॉट्सअ|यूपीआय|यूपीआई|वॉट्स[ऍअए]|भारत सरकार|zee news|\bministry of\b|election commission|\bpib\b|account (?:is|was|has been) (?:debited|credited)|payment (?:received|successful|failed)|बँक|बैंक|पोलीस|पुलिस|आधार कार्ड/i;
const SPACED = /whatsapp|phonepe|paytm|googlepay|instagram|facebook|telegram|truecaller|razorpay|breakingnews/, squeezed = (t) => t.toLowerCase().replace(/[^a-z]/g, ''); // the same names with spaces or dots between the letters
const tidy = (v) => String(v ?? '').replace(/[ \t\r]+/g, ' ').replace(/ ?\n ?/g, '\n').trim(), no = (error) => ({ error: `The picture: ${error}` });

// What each part takes: [name, most letters, needed]
const TAKES = { big: [['text', 90, true]], clock: [['at', 5, true], ['from', 5], ['text', 90]], stamp: [['text', 18, true], ['small', 26]], note: [['text', 90, true]], number: [['value', 8, true], ['text', 70]] };
function partOf(p, i) {
  const at = `part ${i + 1}`, kind = p?.kind; if (!KINDS.includes(kind)) return { error: `${at} needs a kind: ${KINDS.join(', ')}.` }; const out = { kind }, given = (v, most, name) => { const t = tidy(v); if (t.length > most) return { error: `${at} (${kind}): "${t.slice(0, 40)}" has ${t.length} letters, and ${name} takes ${most}.` }; return { t }; };
  for (const [k, most, needed] of TAKES[kind] ?? []) { const r = given(p[k], most, k); if (r.error) return r; if (needed && !r.t) return { error: `${at} (${kind}) needs "${k}".` }; if (r.t) out[k] = r.t; }
  if (kind === 'clock') return [out.at, ...(out.from ? [out.from] : [])].every(t => CLOCK.test(t)) ? { part: out } : { error: `${at} (clock): write the time like 16:45.` };
  if (TAKES[kind]) return { part: out };
  const rows = Array.isArray(p.rows) ? p.rows : [], [few, many] = { list: [2, 7], day: [2, 6], board: [2, 6], table: [2, 6] }[kind]; if (rows.length < few || rows.length > many) return { error: `${at} (${kind}) takes ${few} to ${many} rows.` };
  if (['list', 'board'].includes(kind)) { const r = given(p.title, 40, 'title'); if (r.error) return r; if (r.t) out.title = r.t; }
  if (['board', 'table'].includes(kind)) {
    const cells = [...(kind === 'table' && Array.isArray(p.head) && p.head.length ? [p.head] : []), ...rows].map(r => (Array.isArray(r) ? r : r?.cells)), n = cells[0]?.length; if (cells.some(r => !Array.isArray(r) || r.length !== n) || n < 2 || n > 3) return { error: `${at} (${kind}): each row is a list of 2 or 3 short texts, the same number in every row.` };
    const all = []; for (const r of cells) { const line = []; for (const v of r) { const x = given(v, kind === 'board' ? 16 : 34, 'a place'); if (x.error) return x; line.push(x.t); } if (!line[0]) return { error: `${at} (${kind}): a row begins with an empty text.` }; all.push(line); }
    if (all.length > rows.length) out.head = all.shift(); return { part: { ...out, rows: all } };
  }
  out.rows = []; let before = -1;
  for (const r of rows) {
    const t = given(r?.text, kind === 'day' ? 40 : 60, 'a row'); if (t.error) return t; if (!t.t) return { error: `${at} (${kind}): each row needs a text.` };
    if (kind === 'list') { const mark = given(r.mark, 10, 'a mark'); if (mark.error) return mark; out.rows.push({ text: t.t, ...(mark.t && { mark: mark.t }) }); continue; }
    const from = tidy(r.at), until = tidy(r.until), min = (x) => { const [h, m] = x.split(':').map(Number); return h * 60 + m; }; if (!CLOCK.test(from) || (until && !CLOCK.test(until))) return { error: `${at} (day): write the times like 9:30.` };
    if (min(from) < before || (until && min(until) <= min(from))) return { error: `${at} (day): the hours must go on, one after the other.` }; before = min(until || from); out.rows.push({ at: from, ...(until && { until }), text: t.t });
  }
  return { part: out };
}

// Every word that stands on the page
export const wordsIn = (pic) => (pic?.parts ?? []).flatMap(p => [p.title, p.value, p.text, p.small, p.from && `From ${p.from}`, p.kind === 'clock' && p.at, ...(p.head ?? []), ...(p.rows ?? []).flatMap(r => (Array.isArray(r) ? r : [r.at, r.until, r.text, ['yes', 'no'].includes(r.mark) ? null : r.mark]))]).filter(Boolean);
export const picOf = (r) => (r?.picture_json ? JSON.parse(r.picture_json) : null);
// The words of a post with those of its picture, for everything that is checked
export const allWords = (r) => [r.text, ...wordsIn(picOf(r))].join('\n');
export const shapeOfPicture = (pic) => (pic.photo ? 'photo' : `${pic.layout} ${pic.parts.map(p => p.kind).join(' ')}`);

// What Claude sent, as it is kept: { pic }, or { error } that says what to change. Also says so when it doesn't fit, which nobody can see from the words
// its: the photo that this post has already
export function readPicture(b, given, voice, now, its = null) {
  let v = given; if (typeof v === 'string') { try { v = JSON.parse(v); } catch { return no('this is not proper JSON.'); } } if (!v || typeof v !== 'object' || Array.isArray(v)) return no('give it as an object.');
  const description = tidy(v.description).replace(/\n/g, ' '); if (description.length < 20 || description.length > 400) return no('describe it in 20 to 400 letters, for people who can\'t see it.');
  if (v.photo != null) { const id = Number(v.photo), p = photoOf(b, id); return !p || (usedPhotos(b).has(id) && id !== its) ? no('choose a photo from the list.') : { pic: { photo: id, description } }; }
  if (!MOODS.includes(v.mood)) return no(`mood must be one of: ${MOODS.join(', ')}.`); if (!LAYOUTS.includes(v.layout)) return no(`layout must be one of: ${LAYOUTS.join(', ')}.`); const list = Array.isArray(v.parts) ? v.parts : [];
  if (!list.length || list.length > MOST) return no(`use 1 to ${MOST} parts.`); if (v.layout === 'split' && list.length < 2) return no('"split" needs two parts or more.'); if (['stamp', 'note'].some(k => list.filter(p => p?.kind === k).length > 1)) return no('use one stamp and one note at most.');
  const parts = []; for (const [i, p] of list.entries()) { const r = partOf(p, i); if (r.error) return no(r.error); parts.push(r.part); }
  const pic = { mood: v.mood, layout: v.layout, parts, description }, words = wordsIn(pic);
  for (const t of [...words, description]) { const sign = t !== description && cantDraw(t); if (sign) return no(`"${sign}" can't be drawn. Use plain letters, without emoji.`); if (hasLink(t)) return no('leave out links, and words joined by a dot.'); }
  const all = [...words, description], like = all.join('\n').match(LOOKALIKE) ?? all.map(t => squeezed(t).match(SPACED)).find(Boolean); if (like) return no(`take out "${like[0]}". A page may never look as if it came from an app, a bank, the news or the government.`);
  const wrong = problems({ text: [...words, description].join('\n'), kind: 'tip' }, now).find(x => x.code !== 'long'); if (wrong) return no(wrong.message);
  const small = [...words.filter(t => t.split(' ').length > 3), description].map(smallLetter).find(Boolean); if (small) return no(`"${small}" needs a capital letter.`);
  const drawn = htmlOf(b, pic, voice); return drawn.error ? no(drawn.error) : { pic };
}

// ---------- drawing ----------
// { html, width, height } or { error }
export function htmlOf(b, pic, voice) {
  if (pic.photo) { const p = photoOf(b, pic.photo), file = p && readPhoto(b, p); if (!file) return { error: 'This photo is no longer on this PC.' }; const k = Math.min(W / p.width, H / p.height), width = Math.round(p.width * k), height = Math.round(p.height * k); return { html: photoPage(file, { width, height }, pic.description), width, height }; }
  const r = drawPage(pic, voice === 'brand' ? { name: settings(b).brand.name, colours: own(b, BRAND).colours } : null); return r.error ? r : { ...r, width: W, height: H };
}
// The columns of a post for a picture, or for none. The fingerprint is of the whole page: one letter, or another way of drawing it, makes it another picture
export function columnsFor(b, pic, voice) { if (!pic) return { picture_json: null, picture_print: null }; const d = htmlOf(b, pic, voice); return d.error ? d : { picture_json: JSON.stringify(pic), picture_print: sha(d.html) }; }

const rowOf = (b, id) => b.db.prepare('SELECT * FROM poster_posts WHERE id=?').get(Number(id) || 0), making = new Map();
const readFile = (b, json) => { try { const f = JSON.parse(json); return f && readFiles(dataDir(b), [f])[0].content; } catch { return null; } }; // missing or changed: drawn again
export const fileOf = (b, r) => { const f = JSON.parse(r.picture_file ?? 'null'); return f?.print === r.picture_print ? readFile(b, r.picture_file) : null; };
// The picture as it will be on X: { src, made, name }, { waits } while a search runs, or { error }. It is drawn when it is first looked at, or when its file is gone
export async function picture(b, id, again = true) {
  const r = rowOf(b, id), pic = picOf(r); if (!pic) return { error: "Can't find that picture." }; const give = (png, print) => ({ src: `data:image/png;base64,${png.toString('base64')}`, made: print, name: `post-${r.id}.png` }), had = fileOf(b, r);
  if (had) return give(had, r.picture_print); const d = htmlOf(b, pic, r.voice); if (d.error) return d; const print = sha(d.html), open = r.status === 'draft';
  if (print !== r.picture_print && !open) return { error: 'The app draws this picture differently since it was approved. Move the post back to draft, and look at it again.' };
  if (Object.values(b.busy.running()).flat().includes('search')) return { waits: 'Waits for the search' };
  const key = `${b.db.location()} ${print}`; if (!making.has(key)) making.set(key, b.browser.pictures(d.html, [{ width: d.width, height: d.height }]).finally(() => making.delete(key)));
  let png; try { [png] = await making.get(key); } catch (e) { console.error('Poster, picture:', e.message); return { error: e.message }; }
  if (png.length > MAX_FILE) return { error: 'This picture is larger than X takes. Choose another one.' };
  const now = rowOf(b, id); if (!now || now.picture_json !== r.picture_json || now.voice !== r.voice) return again && now ? picture(b, id, false) : { error: 'The picture was changed meanwhile. Load this page again.' };
  const ready = now.picture_print === print && fileOf(b, now); if (ready) return give(ready, print); // asked for twice at once
  const dir = dataDir(b), name = `poster/${randomUUID()}.png`; try { fs.mkdirSync(path.join(dir, 'poster'), { recursive: true }); fs.writeFileSync(path.join(dir, name), png); } catch (e) { console.error('Poster, picture:', e.message); return { error: 'The picture could not be saved on this PC. Try again.' }; }
  b.db.prepare('UPDATE poster_posts SET picture_file=?, picture_print=? WHERE id=? AND picture_json=?').run(JSON.stringify({ name, sha: sha(png), print }), print, r.id, r.picture_json); const old = JSON.parse(now.picture_file ?? 'null'); if (old) fs.rmSync(path.join(dir, old.name), { force: true });
  return give(png, print);
}
// For a person: what their browser gets counts as shown. A check alone never lets a picture out that nobody has seen
export async function showPicture(b, id) { const r = await picture(b, id); if (r.made) b.db.prepare('UPDATE poster_posts SET picture_seen=picture_print WHERE id=? AND picture_print=? AND picture_seen IS NOT picture_print').run(Number(id), r.made); return r; }
// How many pictures the owner has said yes to. Until there are 20, each one waits for the owner, also in hands-off mode
export const stillFirst = (b) => b.db.prepare(`SELECT COUNT(*) n FROM poster_posts WHERE picture_json IS NOT NULL AND approved_by IS NOT NULL AND status IN ('approved','posted')`).get().n < FIRST;
// Once a day: files that no post and no photo needs any more
export function tidyPictures(b) {
  const dir = path.join(dataDir(b), 'poster'); if (!fs.existsSync(dir)) return; const used = new Set([...b.db.prepare(`SELECT picture_file f FROM poster_posts WHERE picture_file IS NOT NULL AND status NOT IN ('skipped','expired')`).all().map(r => JSON.parse(r.f).name), ...b.db.prepare('SELECT file f FROM poster_photos WHERE removed_at IS NULL').all().map(r => r.f)].map(f => path.basename(f)));
  for (const f of fs.readdirSync(dir)) if (/^[0-9a-f-]{36}\.(png|jpg)$/.test(f) && !used.has(f) && b.now() - fs.statSync(path.join(dir, f)).mtimeMs > 86_400_000) fs.rmSync(path.join(dir, f), { force: true });
}

// ---------- the owner's photos ----------
const photoOf = (b, id) => b.db.prepare('SELECT * FROM poster_photos WHERE id=? AND removed_at IS NULL').get(Number(id) || 0);
const readPhoto = (b, p) => { try { const file = fs.readFileSync(path.join(dataDir(b), 'poster', path.basename(p.file))); return sha(file) === p.sha ? `data:image/jpeg;base64,${file.toString('base64')}` : null; } catch { return null; } };
const usedPhotos = (b) => new Map(b.db.prepare(`SELECT json_extract(picture_json,'$.photo') id, MAX(created_at) at FROM poster_posts WHERE json_extract(picture_json,'$.photo') IS NOT NULL AND status NOT IN ('skipped','expired') GROUP BY 1`).all().map(r => [r.id, r.at]));
// used: when a post took it. One photo goes into one post
export function photos(b) { const used = usedPhotos(b); return b.db.prepare('SELECT id, line, created_at FROM poster_photos WHERE removed_at IS NULL ORDER BY id DESC').all().map(p => ({ id: p.id, line: p.line, addedAt: p.created_at, usedAt: used.get(p.id) ?? null })); }
export function photo(b, id) { const p = photoOf(b, id), src = p && readPhoto(b, p); return src ? { src } : { error: 'This photo is no longer on this PC.' }; }
// The width and height that stand in a JPEG
function sidesOf(f) { for (let i = 2; i + 9 < f.length && f[i] === 0xff;) { const k = f[i + 1]; if (k >= 0xc0 && k <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(k)) return { height: f.readUInt16BE(i + 5), width: f.readUInt16BE(i + 7) }; i += 2 + f.readUInt16BE(i + 2); } return null; }
// A file can say that it is a photo and hold nothing. So it is drawn once, beside one that is surely broken: the same picture means that there is nothing to see
async function isBroken(b, src, s) { const k = Math.min(1, 400 / Math.max(s.width, s.height)), size = { width: Math.round(s.width * k), height: Math.round(s.height * k) }, draw = async (x) => (await b.browser.pictures(photoPage(x, size, 'Photo'), [size]))[0]; return (await draw(src)).equals(await draw('data:image/jpeg;base64,AAAA')); }
export async function addPhoto(b, { src, line }, user) {
  const words = tidy(line).replace(/\n/g, ' '), m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(typeof src === 'string' ? src : ''), file = m && Buffer.from(m[1], 'base64'), s = file?.[0] === 0xff && file[1] === 0xd8 ? sidesOf(file) : null;
  if (!s || file.length > PHOTO.file || [s.width, s.height].some(n => n < PHOTO.sides[0] || n > PHOTO.sides[1])) return { error: 'This photo can\'t be used. Choose a JPG or PNG that is at least 300 wide and high.' };
  if (words.length < 5 || words.length > 200) return { error: 'Say in one line what the photo shows, in 5 to 200 letters.', box: 'line' };
  if (Object.values(b.busy.running()).flat().includes('search')) return { error: 'A search is running, and a photo has to be looked at first. Try again when it is done.' };
  try { if (await isBroken(b, src, s)) return { error: "There is nothing to see in this file. Choose another photo." }; } catch (e) { return { error: e.message }; }
  const name = `${randomUUID()}.jpg`, dir = path.join(dataDir(b), 'poster'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, name), file);
  const id = Number(b.db.prepare('INSERT INTO poster_photos (line,file,sha,width,height,added_by,created_at) VALUES (?,?,?,?,?,?,?)').run(words, name, sha(file), s.width, s.height, user.id, b.now()).lastInsertRowid); b.log({ userId: user.id, action: 'photo added for posts' }); return { ok: true, id, said: 'Photo added' };
}
export function removePhoto(b, id, user) {
  const p = photoOf(b, id); if (!p) return { error: "Can't find that photo." }; if (b.db.prepare(`SELECT 1 FROM poster_posts WHERE status IN ('draft','approved') AND json_extract(picture_json,'$.photo')=?`).get(p.id)) return { error: 'A post that waits uses this photo. Skip that post first.' };
  b.db.prepare('UPDATE poster_photos SET removed_at=? WHERE id=?').run(b.now(), p.id); b.log({ userId: user.id, action: 'photo removed for posts' }); return { ok: true, said: 'Photo removed' };
}
