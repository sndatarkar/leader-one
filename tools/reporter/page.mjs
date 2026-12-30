// The one page a client gets, on A4, in their language and with the brand's name, logo and colours. It loads nothing and runs nothing.
import { fontCss } from '../../base/browser.mjs';
import { cell, longDay, NUMBERS, WORDS } from './rules.mjs';

const AMP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => AMP[c]);
const words = (s) => esc(s).replace(/\n/g, '<br>');
// On the screen the page takes the app's own fonts. In the PDF they are inside it
const ON_SCREEN = [['Host Grotesk', 'host-grotesk-latin-ext', 'U+0100-024F,U+20A0-20CF'], ['Host Grotesk', 'host-grotesk-latin', 'U+0000-00FF,U+2000-206F,U+2122,U+2212'], ['Noto Sans Devanagari', 'noto-sans-devanagari', 'U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20B9,U+25CC']]
  .map(([family, file, range]) => `@font-face{font-family:"${family}";font-weight:300 800;src:url(/fonts/${file}.woff2) format("woff2");unicode-range:${range}}`).join('');
export const withFonts = (html, print) => html.replace('/*fonts*/', () => (print ? fontCss() : ON_SCREEN));

const css = (c) => `@page{size:A4;margin:0}*{box-sizing:border-box;margin:0;padding:0}
body{font:400 11pt/1.5 "Host Grotesk","Noto Sans Devanagari",sans-serif;color:${c.ink};background:#fff;overflow-wrap:anywhere;-webkit-print-color-adjust:exact;print-color-adjust:exact}
:lang(hi),:lang(mr){line-height:1.7}.strip{display:flex;height:7pt}.strip i{flex:1}.page{padding:30pt 44pt 36pt}
header{display:flex;align-items:center;gap:10pt;font-size:12pt;font-weight:650}header img{height:34pt;display:block}
h1{font-size:25pt;line-height:1.2;font-weight:700;letter-spacing:-.02em;margin-top:26pt}:lang(hi) h1,:lang(mr) h1{letter-spacing:0;line-height:1.4}.when{color:${c.soft};margin-top:4pt}
h2{font-size:12pt;font-weight:700;margin:22pt 0 6pt}table{width:100%;border-collapse:collapse;table-layout:fixed}
th,td{text-align:left;vertical-align:top;padding:8pt 8pt 8pt 0;border-bottom:1px solid ${c.line};font-weight:400}thead th{color:${c.soft};font-size:9.5pt}
tbody th{font-weight:600}td b{font-weight:650;display:block}td.big b{font-size:15pt;line-height:1.3}small{display:block;font-size:8.5pt;color:${c.soft}}td.no b{font-weight:400;font-size:11pt}`;

export function page({ lang, brand, logo, name, did, next, extras, numbers }) {
  const w = WORDS[lang], c = brand.colours, three = NUMBERS.some(k => numbers[k].last), columns = ['first', ...(three ? ['last'] : []), 'now'];
  const place = (what, x) => { const y = cell(lang, what, x), big = what !== 'website' && !y.missing && y.day; return `<td class="${big ? 'big' : y.missing || !y.day ? 'no' : ''}"><b>${esc(y.text)}</b>${[y.day, y.known].filter(Boolean).map(t => `<small>${esc(t)}</small>`).join('')}</td>`; };
  const part = (title, text) => (text ? `<h2>${esc(title)}</h2><p>${words(text)}</p>` : '');
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${esc(`${w.report}: ${name}`)}</title><style>/*fonts*/${css(c)}</style></head><body><div class="strip">${c.strip.map(x => `<i style="background:${x}"></i>`).join('')}</div><div class="page">
<header>${logo ? `<img src="${logo}" alt="">` : ''}<span>${esc(brand.name)}</span></header>
<h1>${esc(name)}</h1><p class="when">${esc(w.report)}: ${esc(numbers.from ? w.to(longDay(numbers.from, lang), longDay(numbers.to, lang)) : longDay(numbers.to, lang))}</p>
${part(w.did, did)}<h2>${esc(w.numbers)}</h2><table><thead><tr><td></td>${columns.map(k => `<th scope="col">${esc(w[k])}</th>`).join('')}</tr></thead><tbody>${NUMBERS.map(k => `<tr><th scope="row">${esc(w[k])}</th>${columns.map(x => place(k, numbers[k][x])).join('')}</tr>`).join('')}</tbody></table>
${extras.length ? `<h2>${esc(w.other)}</h2><table><thead><tr><td></td><th scope="col">${esc(w.last)}</th><th scope="col">${esc(w.now)}</th><th scope="col">${esc(w.from)}</th></tr></thead><tbody>${extras.map(x => `<tr><th scope="row">${esc(x.name)}</th><td>${esc(x.last || w.none)}</td><td><b>${esc(x.now || w.none)}</b></td><td>${esc(x.from)}</td></tr>`).join('')}</tbody></table>` : ''}
${part(w.next, next)}</div></body></html>`;
}
