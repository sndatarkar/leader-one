// Salon and beauty: one long sweep of hair running round a tall mirror, on deep plum.
const TONES = ['#8f3f2c', '#b35b38', '#d27e4f', '#e9a06b', '#c76a45', '#a44c33', '#f2bd8a'];
// Each strand is the same curve, moved a little, so together they read as combed hair
const strands = Array.from({ length: 44 }, (_, i) => {
  // It comes in from the right edge and ends in tips of different lengths, so nothing is cut off
  const t = i / 43, a = t * 170, w = Math.sin(t * Math.PI * 3) * 24, tip = (i * 37) % 90;
  return `<path d="M1900 ${a - 10}H760C600 ${a - 10} ${430 + a * 0.6} ${40 + a * 0.6} ${430 + a * 0.75} ${200 + a * 0.4}S${590 + a * 0.3 + w} ${370 + a * 0.3} ${500 + a * 0.45} ${480 + a * 0.4}S${250 + a} ${560 + a * 0.7} ${230 + a * 1.1 + tip * 0.5} ${650 + tip}" stroke="${TONES[(i * 3) % TONES.length]}" stroke-width="${i % 5 === 0 ? 3 : 8}"/>`;
}).join('');
const ART = `<svg viewBox="0 0 640 760" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
<ellipse cx="290" cy="340" rx="222" ry="300" fill="#d98e5c"/>
<ellipse cx="290" cy="340" rx="206" ry="284" fill="#f4c9c6"/>
<path d="M112 286C130 170 196 92 270 74M108 340c0-12 1-22 2-28" stroke="#fde8e4" stroke-width="16" fill="none" stroke-linecap="round"/>
<g fill="none" stroke-linecap="round">${strands}</g>
<g transform="translate(96 560)"><rect x="24" y="16" width="30" height="26" rx="5" fill="#d98e5c"/><rect x="0" y="40" width="78" height="120" rx="30" fill="#e8929c"/><rect x="96" y="70" width="58" height="90" rx="10" fill="#f6d9c9"/><rect x="108" y="46" width="34" height="28" rx="4" fill="#d98e5c"/></g>
<rect x="60" y="718" width="240" height="14" rx="7" fill="#d98e5c"/>
<g transform="translate(470 620) rotate(-32)"><rect width="150" height="30" rx="8" fill="#f6d9c9"/>${Array.from({ length: 16 }, (_, i) => `<rect x="${8 + i * 8.8}" y="26" width="4" height="34" rx="2" fill="#f6d9c9"/>`).join('')}</g>
</svg>`;

export default {
  css: `.screen{background:#35112f;color:#fbe9e6}
.mono{border:2px solid #e9a06b;color:#f7c6a3;border-radius:50%;font-weight:400}
.name{font-weight:500;letter-spacing:.01em}
nav{color:#e6bfcb}
.main{display:flex;flex-direction:column}
.copy{flex:1;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:28px;padding:8px 24px 56px 64px}
h1{font-weight:300;color:#fff}
h1:lang(hi),h1:lang(mr){font-weight:400}
.line{color:#efcfd6}
.art{flex:1;position:relative;min-height:200px}
.art svg{position:absolute;inset:0;width:100%;height:100%}
.page{display:grid;grid-template-columns:660px 1fr;grid-template-rows:auto 1fr}
header,.main{grid-column:1}
nav{display:none}
.art{grid-area:1/2/3/3}
.call{background:#f4c9c6;color:#35112f;border-radius:4px 34px 34px 34px}
.do{align-self:stretch}.do h2,.facts h2{color:#f2b189}
.do ul{display:grid;grid-template-columns:1fr 1fr;column-gap:28px;margin-top:6px;font-size:16px;line-height:1.35}
.do li{padding:8px 0;border-bottom:1px solid #6d3a62}
.facts{display:flex;flex-wrap:wrap;gap:12px 44px;font-size:16px}
.rating{font-size:16px;color:#f7c6a3;padding-left:18px;border-left:3px solid #d98e5c}
.spare .line{font-size:24px}
.spare h1{font-size:calc(var(--h) * 1.22)}
@media (max-width:600px){
.page{display:flex}
.main{flex:1}
.art{flex:1;min-height:170px}
.copy{width:auto;justify-content:flex-start;gap:14px;padding:12px 20px 18px}
.spare .line{font-size:17px}.spare h1{font-size:calc(var(--hm) * 1.12)}
.do ul{font-size:13px;column-gap:14px;margin-top:2px}.do li{padding:3px 0}
.facts{gap:6px 24px;font-size:13.5px}
.rating{font-size:13.5px;padding-left:12px}
}`,
  body: (p) => `${p.header}<div class="art">${ART}</div><div class="main"><div class="copy">${p.h1}${p.line}${p.list}${p.facts}${p.call}${p.rating}</div></div>`,
};
