// The brands. Some of it still lives in the settings of the older tools, and is read from there until those tools move.
// So nothing has to be changed in two places. What a tool that moved needs to know about a brand is kept here.
import crypto from 'node:crypto';
import fs from 'node:fs';
import { settings as prospector } from './prospector-tables.mjs';

export const RAJMUDRA = 1, MEETICULOUS = 2; // the brands of Mailer's and Prospector's old mailboxes

function live(b, id) {
  if (id === RAJMUDRA) { const { senderName = '', legalName = '', address = '', signature = '' } = b.getSetting('identity', {}); return { sender: { name: senderName, business: legalName, address, signature }, services: b.getSetting('services', ''), voice: b.getSetting('voice', ''), facts: b.getSetting('proof', ''), booking: b.getSetting('booking', ''), rules: '' }; }
  if (id === MEETICULOUS) { const p = prospector(b); return { sender: { name: p.senderName, business: p.business, address: p.address, signature: p.signature }, voice: '' }; }
  return {};
}
const read = (b, r) => ({ id: r.id, name: r.name, ...JSON.parse(r.profile_json), ...live(b, r.id) });
export function get(b, id) { const r = b.db.prepare('SELECT * FROM brands WHERE id=?').get(Number(id) || 0); return r ? read(b, r) : null; }
// Only what is kept here, for a tool that asks often
export function own(b, id) { const r = b.db.prepare('SELECT * FROM brands WHERE id=?').get(id); return r && { id: r.id, name: r.name, ...JSON.parse(r.profile_json) }; }
// The logo as a picture inside a page we print. Null for one on a website, because a page loads nothing from outside: write the name then
export function logo(b, id) { const at = own(b, id)?.logo; if (!at || /^https?:/i.test(at)) return null; try { return `data:image/png;base64,${fs.readFileSync(new URL(`../${at}`, import.meta.url)).toString('base64')}`; } catch { return null; } }
// The price list of a brand, before GST. An item is switched off, never deleted, and a quote keeps its own copy of the name and the price
export const TAXES = [0, 5, 18, 40]; // the rates of GST, in %
export const prices = (b, id) => { const r = own(b, Number(id) || 0); return r?.quotes ? { prices: r.prices ?? [], taxes: TAXES } : { error: "This brand doesn't use quotes." }; };
export function setPrice(b, id, { id: item, name, pricePaise, taxRate, sac, on } = {}, user) {
  if (user?.role !== 'owner') return { error: 'Only the owner can change this.' }; const now = prices(b, id); if (now.error) return now;
  const list = [...now.prices], at = item == null ? list.length : list.findIndex(p => p.id === item), words = String(name ?? '').replace(/\s+/g, ' ').trim(), code = String(sac ?? '').trim(); if (at < 0) return { error: "Can't find that item. Load this page again." };
  if (typeof on !== 'boolean') return { error: 'Say whether it is in use.' }; if (!words || words.length > 120) return { error: 'Say what it is, in at most 120 letters.', box: 'name' }; if (list.some((p, i) => i !== at && p.name.toLowerCase() === words.toLowerCase())) return { error: 'There is an item with this name already.', box: 'name' };
  if (!Number.isSafeInteger(pricePaise) || pricePaise < 1 || pricePaise > 1_000_000_000) return { error: 'Type the price before GST, such as 5,000.', box: 'price' }; if (!TAXES.includes(taxRate)) return { error: 'Choose the GST for this item.', box: 'tax' }; if (code && !/^\d{4,8}$/.test(code)) return { error: 'A SAC code has 4 to 8 digits.', box: 'sac' };
  if (list.length >= 100 && at === list.length) return { error: 'The list is full. Change an item you no longer use.' }; list[at] = { id: item ?? crypto.randomUUID(), name: words, pricePaise, taxRate, sac: code, on };
  const r = b.db.prepare('SELECT profile_json p FROM brands WHERE id=?').get(Number(id)); b.db.prepare('UPDATE brands SET profile_json=? WHERE id=?').run(JSON.stringify({ ...JSON.parse(r.p), prices: list }), Number(id));
  b.log({ userId: user.id, action: 'price changed', detail: { brand: Number(id), item: list[at].id } }); return { ok: true, said: 'Saved', prices: list };
}
// Poster's part: the facts, the rules, and what it needs for its posts
export function setPosts(b, id, { facts, rules, posts }, user) {
  if (user?.role !== 'owner') return { error: 'Only the owner can change this.' };
  const r = b.db.prepare('SELECT profile_json p FROM brands WHERE id=?').get(id), old = r && JSON.parse(r.p); if (!r) return { error: "Can't find that brand." };
  b.db.prepare('UPDATE brands SET profile_json=? WHERE id=?').run(JSON.stringify({ ...old, facts, rules, posts: { ...old.posts, ...posts } }), id);
  b.log({ userId: user.id, action: 'brand changed', detail: { brand: id } }); return { ok: true, said: 'Saved' };
}
const LANGUAGES = ['en', 'hi', 'mr'];
// The name, the city and the languages. The rest is changed in the older tools until they move
export function change(b, id, { name, city, languages } = {}, user) {
  if (user?.role !== 'owner') return { error: 'Only the owner can change this.' };
  const r = b.db.prepare('SELECT * FROM brands WHERE id=?').get(Number(id) || 0), line = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max); if (!r) return { error: "Can't find that brand." };
  if ([name, city].some(v => v != null && typeof v !== 'string')) return { error: 'Write the name and the city as words.' };
  if (!line(name, 80)) return { error: 'Write the name customers know.' };
  if (!Array.isArray(languages) || !languages.length || languages.some(l => !LANGUAGES.includes(l))) return { error: 'Choose at least one language.' };
  b.db.prepare('UPDATE brands SET name=?, profile_json=? WHERE id=?').run(line(name, 80), JSON.stringify({ ...JSON.parse(r.profile_json), city: line(city, 80), languages: LANGUAGES.filter(l => languages.includes(l)) }), r.id);
  b.log({ userId: user.id, action: 'brand changed', detail: { brand: r.id } }); return { ok: true, said: 'Saved' };
}
// The score from which a find gets this brand's label
export function setLabelFrom(b, id, from, user) {
  if (user?.role !== 'owner') return { error: 'Only the owner can change this.' }; const r = b.db.prepare('SELECT profile_json p FROM brands WHERE id=?').get(Number(id) || 0), old = r && JSON.parse(r.p); if (!old?.sells) return { error: "Can't find that brand." };
  if (!Number.isSafeInteger(from) || from < 1 || from > 100) return { error: 'Write a number from 1 to 100.' };
  b.db.prepare('UPDATE brands SET profile_json=? WHERE id=?').run(JSON.stringify({ ...old, labelFrom: from }), Number(id)); b.log({ userId: user.id, action: 'brand changed', detail: { brand: Number(id), labelFrom: from } }); return { ok: true, said: 'Saved' };
}
export const all = (b) => b.db.prepare('SELECT * FROM brands ORDER BY id').all().map(r => read(b, r));
