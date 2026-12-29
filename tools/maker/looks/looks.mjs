// One whole page for each look. The shell is shared; each look brings its own layout and drawing. It loads nothing and runs nothing.
import { fontCss } from '../../../base/browser.mjs';
import clinic from './clinic.mjs';
import salon from './salon.mjs';
import gym from './gym.mjs';
import food from './food.mjs';
import pro from './pro.mjs';

const LOOKS = { clinic, salon, gym, food, pro };
export const LABELS = {
  en: { call: 'Call', hours: 'Opening hours', area: 'Where to find us', list: 'What we do' },
  hi: { call: 'कॉल करें', hours: 'खुलने का समय', area: 'हमें कहाँ पाएँ', list: 'हम क्या करते हैं' },
  mr: { call: 'कॉल करा', hours: 'उघडण्याची वेळ', area: 'आम्हाला कुठे भेटाल', list: 'आम्ही काय करतो' },
};
const AMP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => AMP[c]);
// The first letter as a person sees it, so a Devanagari letter keeps its vowel sign
const first = (s) => [...new Intl.Segmenter().segment(s.replace(/^[^\p{L}\p{N}]+/u, '') || s)][0]?.segment ?? '';
// Longer words get smaller type: [up to this many letters, laptop px, phone px]
const fit = (s, steps) => steps.find(([max]) => (s?.length ?? 0) <= max).slice(1);
const NAME = [[18, 30, 21], [32, 25, 19], [60, 21, 16], [120, 18, 14.5], [Infinity, 16, 13]];
const HEAD = [[16, 92, 46], [26, 78, 42], [40, 68, 36], [55, 56, 31], [Infinity, 48, 27]];

const BASE = `*{box-sizing:border-box;margin:0;padding:0}
html,body{height:100%}
body{font:400 18px/1.5 "Host Grotesk","Noto Sans Devanagari",sans-serif;-webkit-font-smoothing:antialiased}
.screen{width:100vw;height:100vh;overflow:hidden;display:flex;flex-direction:column;overflow-wrap:anywhere}
.page{flex:1;display:flex;flex-direction:column}
ul{list-style:none}a{color:inherit;text-decoration:none}
:lang(hi),:lang(mr){line-height:1.65;letter-spacing:0!important}
header{display:flex;align-items:center;justify-content:space-between;gap:40px;padding:26px 64px}
.wm{display:flex;align-items:center;gap:14px;min-width:0;max-width:900px}
.mono{flex:none;width:52px;height:52px;display:grid;place-items:center;font:800 26px/1 "Host Grotesk","Noto Sans Devanagari",sans-serif;font-style:normal}
.name{font-size:var(--n);font-weight:700;line-height:1.25;letter-spacing:-.01em;min-width:0}
nav{display:flex;flex:none;white-space:nowrap;gap:28px;font-size:15px;font-weight:500;text-align:right}
h1{font-size:var(--h);font-weight:700;line-height:1.04;letter-spacing:-.03em;text-wrap:balance}
h1:lang(hi),h1:lang(mr){line-height:1.4}
.line{font-size:21px;max-width:30em;text-wrap:pretty}
h2{font-size:15px;font-weight:700}
.call{display:inline-flex;flex-wrap:wrap;align-items:baseline;column-gap:14px;padding:16px 30px;font-size:17px;font-weight:600;max-width:100%}
.call b{font-size:23px;font-weight:800;font-variant-numeric:tabular-nums}
.sample{position:relative;z-index:2;flex:none;background:#fff;color:#1d1d1f;border-top:1px solid #c9c9cf;font:500 13px/18px "Host Grotesk","Noto Sans Devanagari",sans-serif;text-align:center;padding:7px 12px}
@media (max-width:600px){
body{font-size:14.5px}
header{padding:14px 20px;gap:10px}
nav{display:none}
.mono{width:38px;height:38px;font-size:19px}
.wm{gap:10px}
.name{font-size:var(--nm)}
h1{font-size:var(--hm)}
.line{font-size:15.5px}
h2{font-size:13px}
.call{padding:11px 20px;font-size:15px;justify-content:center}
.call b{font-size:19px}
.sample{padding:8px 8px}
}`;
// Everything is known: services, hours and the rest must still fit on one screen. After the look's own styles, so it wins
const TIGHT = `
.screen.spare .facts{font-size:19px}
.screen.spare h2{font-size:16px}
.screen.spare .rating{font-size:17px}
.screen.full header{padding-block:18px}
.screen.full .copy{gap:13px;padding-block:14px}
.screen.full h1{font-size:calc(var(--h) * .74)}
.screen.full .line{font-size:17px}
.screen.full .facts{gap:6px 32px;font-size:15px}
.screen.full .call{padding-block:11px}
.screen.full .rating{font-size:14px}
.screen.long ul{display:grid;grid-template-columns:1fr 1fr;gap:5px 14px}
.screen.long li{font-size:14px;line-height:1.35}
@media (max-width:600px){
.screen.spare .facts{font-size:14.5px}
.screen.spare h2{font-size:13px}
.screen.spare .rating{font-size:13.5px}
.screen.full header{padding-block:10px}
.screen.full .copy{gap:7px;padding-block:10px}
.screen.full h1{font-size:calc(var(--hm) * .8)}
.screen.full h1::after{display:none}
.screen.full .line{font-size:14px;line-height:1.45}
.screen.full .line:lang(hi),.screen.full .line:lang(mr){line-height:1.65}
.screen.full .facts{gap:4px 20px;font-size:13px;line-height:1.4}
.screen.full .call{padding-block:8px}
.screen.full .call b{font-size:17px}
.screen.full .art{min-height:140px}
.screen.full .rating{font-size:12.5px}
.screen.long li{font-size:12px}
}`;

export function page({ look, words = {}, brand, sample = true }) {
  const { css, body } = LOOKS[Object.hasOwn(LOOKS, look) ? look : 'pro'];
  const lang = Object.hasOwn(LABELS, words.lang) ? words.lang : 'en', L = LABELS[lang];
  const text = (w) => w?.text?.trim() || '';
  // A line in Devanagari inside an English page still needs the taller line height
  const at = (s) => (/[\u0900-\u097f]/.test(s) && lang === 'en' ? ' lang="mr"' : '');
  const tag = (el, cls, s) => (s ? `<${el}${cls ? ` class="${cls}"` : ''}${at(s)}>${esc(s)}</${el}>` : '');
  const name = text(words.name), heading = text(words.heading), line = text(words.line), hours = text(words.hours), area = text(words.area), phone = text(words.phone), rating = text(words.rating);
  const services = (words.services ?? []).map(text).filter(Boolean);
  const fact = (cls, label, s) => (s ? `<div class="${cls}"><h2>${label}</h2>${tag('p', '', s)}</div>` : '');
  const links = [services.length && L.list, hours && L.hours, area && L.area, phone && L.call].filter(Boolean);
  const p = {
    header: `<header>${name ? `<div class="wm"><i class="mono"${at(name)}>${esc(first(name).toUpperCase())}</i>${tag('p', 'name', name)}</div>` : ''}<nav>${links.map((x) => `<span>${x}</span>`).join('')}</nav></header>`,
    h1: tag('h1', '', heading), line: tag('p', 'line', line), rating: tag('p', 'rating', rating),
    list: services.length ? `<section class="do"><h2>${L.list}</h2><ul>${services.map((s) => tag('li', '', s)).join('')}</ul></section>` : '',
    facts: hours || area ? `<div class="facts">${fact('hours', L.hours, hours)}${fact('area', L.area, area)}</div>` : '',
    call: phone ? `<a class="call" href="tel:${esc(phone.replace(/[^\d+]/g, ''))}">${L.call} <b>${esc(phone)}</b></a>` : '',
  };
  const [n, nm] = fit(name, NAME), [h, hm] = fit(heading, HEAD);
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(name)}</title><style>${fontCss()}${BASE}${css}${TIGHT}</style></head><body><div class="screen ${services.length || hours ? 'full' : 'spare'}${services.some((x) => x.length > 24) ? ' long' : ''}" style="--n:${n}px;--nm:${nm}px;--h:${h}px;--hm:${hm}px"><div class="page">${body(p)}</div>${sample ? `<p class="sample" lang="en">Sample by ${esc(brand)}. Not the official website.</p>` : ''}</div></body></html>`;
}
