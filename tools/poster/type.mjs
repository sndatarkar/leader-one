// How wide words are, so the app knows what fits before a browser draws it. Measured once in Chrome, in hundredths of the size of the letters,
// for the fonts below. ponytail: Georgia, Courier New, Segoe Print and Bahnschrift come with Windows. On another system they need to be stored in the app and measured again
import fs from 'node:fs';

const LATIN = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + '₹–’‘“”…×°½', DEVA = 0x900;
const WIDTHS = {
  wide: '0r0w1g21222s2e0r16161c1v0u1a0v1s281a1u1x2321251u25250w0w1v1w1v1s2x2d29212b23202d2e0y1j271w2t2e2f252f2822242d2932292721131s131o1l171w231p231w1d1v200w0x1y0w31202023231f1q1h201v2q1x1v1r160w161x1y1r0s0s1h1h2h1t162n',
  tall: '0f0m0z1a101p1h0i0q0q0x110k0t0k0v1a0u10101713171016170l0l1111110u1w18180y1a110z181b0o0t190y1q1e1a181a1810131b181t1716120r0v0r0y0v0v14180x18150u15180n0n170n1s181718180u0y0u18151q15150z0t0n0t1810100l0l14141o100s1i',
  text: '0l0p131o1i261u0k0w0w141f0m130n191o101d1f1k1i1l1d1m1l0n0n1g1g1g1a2e1p1o1g1q1i1g1q1t0q161o1e261t1r1m1r1o1i1k1s1o2d1n1m1i0w190w19190x1g1k191k1g121h1k0p0q1h0p2c1k1i1k1k131a151k1g261g1g1b0z0q0z1j1g1f0m0m15151u1d0y22',
  serif: '0p0y161t1p2a200m12121c1t0r120r1b1q171k1k1l1h1l1f1o1l0w0w1t1t1t1c2l1w1u1t231u1o212a131g1y1p2l25231p231z1l1q241v2q201q1p121b121t1t1e1f1k1a1m1d0x1f1n0u0u1i0t2h1o1i1m1k15180z1m1e221f1e191812181t1q1t0n0n1616291t162x',
  serifb: '0q121f1z1t2g280r19191d1z0x120x1c1z1d1r1r1t1o1t1k1w1t11111z1z1z1j2p2424202c211w292k191o2a1x2v2c2a1z2a281t1x2c253529221x191c191z1z1e1o1t1i1v1m141m1w100z1s0z2u1x1s1u1t1g1g141w1l2f1n1l1h1e131e1z1s1z0r0r1g1g2n1z1630',
  type: '1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p1p',
  hand: '140x15281j212g0n14111g1l0y1s0p1m212121212121212121210u0x1i1r1m1g2b26221y281x1o26290w1o231r2n29291z29211s1v26202u221v27151j161m160w1n1m1f1u1g121m1r0t0x1n0t2s1v1l1t1m1f171b1p1j2g1i1n1f170x15261m290o0v1m1m291l1f2e',
  sign: '0o0o0x1j1f1s1m0g0t0t10170k160k0x1d0v1a1b1f1c19191d190k0k0z110z13281j1i1g1j1d1b1j1k0o171i1c1v1m1j1h1k1k1h161i1d1z1c171a0p0x0p18120p1c1c181c1b0t1c1d0n0o1b0r231d1b1c1c11170u1d191w1a17170v0o0v161h1d0g0g0v0v1g170w1r',
  grot: '0v0s0z281t2e1z0k13131b1n0n1d0n1b1t1t1t1t1t1t1t1t1t1t0n0n1n1n1n1e2i1w1o1z1x1i1h221w0o151r1h2e1y241n271s1p1n1s1z2u1s1t1j131b131n1w141k1p1j1p1k0y1q1l0m0l1h0m2i1l1m1p1p131e101i1k291l1n1b130o131n1m1y0r0r18181l1n1125',
  grotm: '0v0s0z281t2e1z0k13131b1n0n1d0n1b1t1t1t1t1t1t1t1t1t1t0n0n1n1n1n1e2i1w1o1z1x1i1h221w0o151r1h2e1y241n271s1p1n1s1z2u1s1t1j131b131n1w141k1p1j1p1k0y1q1l0m0l1h0m2i1l1m1p1p131e101i1k291l1n1b130o131n1l1y0r0r18181l1n1125',
};
const MARATHI = {
  wide: '0000000p2a2a321m1m1i2a2j251o1o1o1o323232322f2f1t1x251x26212e211j1s1m1r2e1r231n221r1r1r2h1v1t1u1v18182729291s291s221m000t001j0t0t0t00000000000000000t0t0t0t000t0t2m000000000000002f2f1t211m1r2h1v2j250000131u1o1m1g1i1q1n1j231g1k1g0y2a2a32322a2a1q211v1t211i1m1v',
  text: '0000000n26262y1k1k1g272f221m1m1m1m2y2y2y2y2c2c1q1u201v231z2b1z1i1q1k1p2a1p1z1l1y1o1o1p2e1s1r1r1t16162427271q261q1z1l000s001h0s0s0s00000000000000000s0s0s0s000s0s2j000000000000002c2c1q1z1k1p2e1t2f220000131t1m1j1e1g1n1l1i201e1i1e0v26262y2y26261n1z1t1q1z1g1k1s',
  serif: '0000000l25252v1e1e1j272e1y1k1k1k1k2v2v2v2v252a1l1o1s1s1z2324231f1n1i1l211l1s1i1q1k1k1l261m1z1o1m15151w24241k1w1m1w1i000q001b0q0q0q00000000000000000q0q0q0q000s0q2k00000000000000252a1l231i1l261m2e1y0000121o1g1g1g1g1g1g1g1g1g1g170w25252v2v25251k231n1l231b1j1m',
  serifb: '0000000m2e2e371h1h1n2b2l241p1p1p1p373737372b2g1q1t1x1y24272a2c1i1q1l1p291q201l1x1q1q1q2c1q271u1s19192229291p241r221l000u001h0u0u0u00000000000000000u0u0u0u000w0u2v000000000000002b2g1q271l1p2c1s2l240000151t1k1k1k1k1k1k1k1k1k1k190y2e2e37372e2e1p271s1q271f1m1q',
  grot: '0000000n2g2g3b1h1h1o2c2o261r1r1r1r3b3b3b3b2d2i1s1v1y1z26282b2f1j1q1m1q2b1s221m201s1s1r2d1s291v1u1a1a242b2b1q271t241m000v001j0v0v0v00000000000000000v0v0v0v000x0v2y000000000000002d2i1s281m1q2d1u2o260000161u1m1m1m1m1m1m1m1m1m1m1a0y2g2g3b3b2g2g1q281u1s281g1m1s',
  grotm: '0000000m2a2a321f1f1m2a2i221n1n1n1n32323232292e1o1r1v1w222528281h1o1k1n261p1x1j1v1o1o1o291p241s1q17172028281n211p201k000t001f0t0t0t00000000000000000t0t0t0t000u0t2r00000000000000292e1o251k1n291q2i220000141r1j1j1j1j1j1j1j1j1j1j180x2a2a32322a2a1n251q1o251d1k1p',
};
const NOTO = '"Noto Sans Devanagari"', ANEK = '"Anek Latin","Anek Latin Ext","Anek Devanagari"';
// css: how the browser is asked for it. d: whose Marathi and Hindi widths
export const FONTS = {
  wide: { css: `font-family:${ANEK};font-weight:800;font-stretch:125%`, d: 'wide' }, tall: { css: `font-family:${ANEK};font-weight:800;font-stretch:75%`, d: 'wide' }, text: { css: `font-family:${ANEK};font-weight:600`, d: 'text' },
  serif: { css: `font-family:Georgia,${NOTO}`, d: 'serif' }, serifb: { css: `font-family:Georgia,${NOTO};font-weight:700`, d: 'serifb' }, type: { css: `font-family:'Courier New',${NOTO};font-weight:700`, d: 'serifb' },
  hand: { css: `font-family:'Segoe Print',${NOTO};font-weight:700`, d: 'serifb' }, sign: { css: `font-family:Bahnschrift,${NOTO};font-weight:700;font-stretch:75%`, d: 'serifb' },
  grot: { css: `font-family:"Host Grotesk",${NOTO};font-weight:800`, d: 'grot' }, grotm: { css: `font-family:"Host Grotesk",${NOTO};font-weight:600`, d: 'grotm' },
};
const read = (s) => s.match(/../g).map(x => parseInt(x, 36)), tables = new Map();
const tableOf = (font) => tables.get(font) ?? tables.set(font, new Map([...[...LATIN].map((c, i) => [c, read(WIDTHS[font])[i]]), ...read(MARATHI[FONTS[font].d]).map((w, i) => [String.fromCharCode(DEVA + i), w]), ['\u200d', 0], ['\u200c', 0]])).get(font);

// What can be drawn: English, Marathi and Hindi. Emoji and other scripts have no measured width
export const cantDraw = (text) => [...String(text)].find(c => c !== '\n' && !tableOf('text').has(c)) ?? null;
export const isDeva = (text) => /[\u0900-\u097f]/.test(text);
// A little wider than it really is, because letters that join in Marathi only get narrower
export function wide(text, font, size) { const t = tableOf(font); let n = 0; for (const c of text) n += t.get(c) ?? 100; return n * size / 100; }
// The lines of a text in a width, or null when one word alone is wider
export function wrap(text, font, size, width) {
  const out = [];
  for (const line of String(text).split('\n')) {
    let now = '';
    for (const word of line.split(/\s+/).filter(Boolean)) {
      if (wide(word, font, size) > width) return null;
      const more = now ? `${now} ${word}` : word; if (wide(more, font, size) <= width) now = more; else { out.push(now); now = word; }
    }
    if (now) out.push(now);
  }
  return out;
}
// The fonts of the app, written into the page because it can load nothing. Only those that a page uses
const FILES = { 'Anek Latin': ['anek-latin', 'font-stretch:75% 125%;'], 'Anek Latin Ext': ['anek-latin-ext', 'font-stretch:75% 125%;'], 'Anek Devanagari': ['anek-devanagari', ''], 'Host Grotesk': ['host-grotesk-latin', ''], 'Noto Sans Devanagari': ['noto-sans-devanagari', ''] }, loaded = new Map();
const faceOf = (name) => loaded.get(name) ?? loaded.set(name, `@font-face{font-family:"${name}";font-weight:100 800;${FILES[name][1]}src:url(data:font/woff2;base64,${fs.readFileSync(new URL(`../../public/fonts/${FILES[name][0]}.woff2`, import.meta.url)).toString('base64')}) format("woff2")}`).get(name);
export const facesIn = (html) => Object.keys(FILES).filter(n => html.includes(n) && (!/Devanagari/.test(n) || isDeva(html))).map(faceOf).join('');
