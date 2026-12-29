// Professional: a built thing. Solid blocks in true isometric climb step by step, on oxblood beside pale steel blue.
const C = 0.866, S = 46;
const at = (x, y, z) => `${(300 + (x - y) * C * S).toFixed(1)},${(470 + (x + y) * 0.5 * S - z * S).toFixed(1)}`;
const face = (pts, fill) => `<polygon points="${pts.map((p) => at(...p)).join(' ')}" fill="${fill}"/>`;
// A block at x, y, z, sized w by d by h: its top and the two sides we can see
const box = (x, y, z, w, d, h, [top, left, right]) =>
  face([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]], top)
  + face([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]], left)
  + face([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]], right);
const STONE = ['#f3efe6', '#cfd9e6', '#93a7c4'], GOLD = ['#ffd06a', '#e8a530', '#b8761a'], BLUE = ['#b9cdea', '#7894c4', '#4a649a'];
const column = (x, y, h) => box(x, y, 1, 0.5, 0.5, h, STONE) + box(x - 0.1, y - 0.1, 1 + h, 0.7, 0.7, 0.3, GOLD);
const ART = `<svg viewBox="50 -30 500 650" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
${box(-3, -3, 0, 6, 6, 1, BLUE)}
${column(-2.6, -2.6, 6)}${column(-0.4, -2.6, 6)}${column(1.8, -2.6, 6)}
${box(-2.8, -2.8, 7.3, 5.3, 0.9, 0.5, STONE)}
${[0, 1, 2, 3].map((i) => box(-3 + i * 0.9, -1, 1, 0.9, 1.9, 2.4 - i * 0.6, STONE)).join('')}
${box(-2.2, 1.6, 1, 1.2, 1.2, 1.2, GOLD)}
<circle cx="392" cy="418" r="52" fill="#ffd06a"/><path d="M392 366a52 52 0 0 1 0 104 74 74 0 0 0 0-104Z" fill="#e8a530"/>
</svg>`;

export default {
  css: `.screen{background:#dbe3ee;color:#3d0d1d}
.page{display:grid;grid-template-columns:560px 1fr;grid-template-rows:auto 1fr}
.art{grid-area:1/1/3/2;position:relative;background:#4a1022;min-height:200px}
.art svg{position:absolute;inset:24px;width:calc(100% - 48px);height:calc(100% - 48px)}
header{grid-column:2;padding:30px 64px;border-bottom:2px solid #3d0d1d}
.wm{max-width:520px}
.mono{background:#3d0d1d;color:#ffd06a;border-radius:0 18px 0 0}
nav{gap:24px;font-size:14px}
.copy{grid-column:2;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:26px;padding:32px 64px}
h1{font-weight:600}
h1::after{content:"";display:block;width:88px;height:12px;background:#c8861f;margin-top:22px}
.line{color:#4f2a3b}
.call{background:#3d0d1d;color:#fff}
.call b{color:#ffd06a}
.do{align-self:stretch}
.do ul{display:grid;grid-template-columns:1fr 1fr;column-gap:28px;margin-top:8px;font-size:16px;line-height:1.35;border-top:2px solid #3d0d1d}
.do li{padding:9px 0;border-bottom:1px solid #9fafc6}
.facts{display:flex;flex-wrap:wrap;gap:12px 44px;font-size:16px}
.rating{font-size:16px;font-weight:600;border:2px solid #3d0d1d;padding:6px 14px}
.spare .line{font-size:24px}
.spare h1{font-size:calc(var(--h) * 1.34);max-width:8em}
@media (max-width:600px){
.page{display:flex}
.art{order:1;flex:1;min-height:165px}
.art svg{inset:10px;width:calc(100% - 20px);height:calc(100% - 20px)}
header{padding:14px 20px}
.copy{justify-content:flex-start;gap:12px;padding:14px 20px 16px}
.spare h1{font-size:calc(var(--hm) * 1.08)}
h1::after{width:52px;height:7px;margin-top:10px}
.spare .line{font-size:17px}
.do ul{font-size:13px;column-gap:14px;margin-top:3px}.do li{padding:3px 0}
.facts{gap:6px 24px;font-size:13.5px}
.rating{font-size:13px;padding:2px 10px}
}`,
  body: (p) => `<div class="art">${ART}</div>${p.header}<div class="copy">${p.h1}${p.line}${p.list}${p.facts}${p.call}${p.rating}</div>`,
};
