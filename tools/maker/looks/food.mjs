// Shop and food: the page is the shop front. The name is the signboard, under it a striped awning and a full window.
const AWNING = `<svg class="awning" viewBox="0 0 1440 74" preserveAspectRatio="xMidYMin slice" aria-hidden="true">${Array.from({ length: 24 }, (_, i) => `<path d="M${i * 60} 0h60v42a30 30 0 0 1-60 0Z" fill="${i % 2 ? '#fff6ea' : '#e8452c'}"/>`).join('')}<rect width="1440" height="9" fill="#0f4a3a" opacity=".25"/></svg>`;
const bloom = (x, y, r, c) => `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map((a) => `<circle r="${r * 0.62}" cy="${-r * 0.7}" transform="rotate(${a})" fill="${c}"/>`).join('')}<circle r="${r * 0.45}" fill="#ffc83d"/></g>`;
const jar = (x, fill) => `<rect x="${x}" y="150" width="74" height="92" rx="16" fill="#fff" opacity=".85"/><rect x="${x + 8}" y="180" width="58" height="54" rx="10" fill="${fill}"/><rect x="${x + 10}" y="134" width="54" height="20" rx="6" fill="#0f4a3a"/>`;
const loaf = (x, y) => `<path d="M${x} ${y}v-30c0-56 118-56 118 0v30Z" fill="#d98a3d"/><path d="M${x + 28} ${y - 56}l18 26M${x + 56} ${y - 60}l18 28M${x + 86} ${y - 56}l12 22" stroke="#f7cf8c" stroke-width="8" stroke-linecap="round"/>`;
const ART = `<svg viewBox="0 0 640 620" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
<rect x="-10" y="560" width="3000" height="900" rx="28" fill="#0f4a3a"/>
<path d="M40 560V150C40 80 90 40 160 40h320c70 0 120 40 120 110v410Z" fill="#0f4a3a"/>
<path d="M60 540V154c0-58 40-94 102-94h316c62 0 102 36 102 94v386Z" fill="#8fd0c4"/>
<path d="M90 420L250 70h70L110 530H90ZM150 540L370 62h22L172 540Z" fill="#fff" opacity=".22"/>
<rect x="60" y="242" width="520" height="14" fill="#b9652f"/><rect x="60" y="384" width="520" height="14" fill="#b9652f"/>
${jar(92, '#e8452c')}${jar(180, '#ffc83d')}${jar(268, '#d6568b')}
<path d="M392 242h150l-18-20h-114Z" fill="#fff"/><rect x="420" y="178" width="94" height="46" rx="8" fill="#f7a8c0"/><path d="M420 192c16 18 30-8 46 6s32 10 48-6v-6c0-12-8-14-16-14h-62c-10 0-16 6-16 14Z" fill="#fff"/><circle cx="467" cy="160" r="13" fill="#e8452c"/>
${loaf(90, 384)}${loaf(216, 384)}
<rect x="370" y="296" width="62" height="88" rx="6" fill="#e8452c"/><rect x="440" y="316" width="52" height="68" rx="6" fill="#ffc83d"/><rect x="500" y="280" width="54" height="104" rx="6" fill="#0f4a3a"/>
<rect x="60" y="440" width="520" height="100" fill="#ffc83d"/>${Array.from({ length: 13 }, (_, i) => `<rect x="${70 + i * 40}" y="452" width="20" height="76" rx="10" fill="#f0ac1f"/>`).join('')}<rect x="44" y="424" width="552" height="26" rx="8" fill="#b9652f"/>
<g stroke="#1f7a54" stroke-width="6" fill="none"><path d="M548 520C540 440 520 390 496 360M548 520V340M548 520c10-70 40-120 62-140"/></g>
${bloom(496, 352, 30, '#d6568b')}${bloom(548, 322, 34, '#e8452c')}${bloom(610, 372, 28, '#fff')}${bloom(520, 420, 22, '#f7a8c0')}${bloom(586, 430, 24, '#e8452c')}
<path d="M492 486h112l-18 104h-76Z" fill="#3d6fd1"/><rect x="486" y="478" width="124" height="18" rx="9" fill="#2a54a8"/>
<g transform="translate(70 586)"><path d="M0-70h116L104 8H12Z" fill="#e8b36b"/><path d="M14-56h88M17-34h82M20-12h76" stroke="#b9652f" stroke-width="5"/><circle cx="30" cy="-82" r="22" fill="#e8452c"/><circle cx="68" cy="-86" r="24" fill="#ffc83d"/><circle cx="96" cy="-76" r="18" fill="#7cb342"/></g>
</svg>`;

export default {
  css: `.screen{background:#ffe4dc;color:#0f4a3a}
header{background:#0f4a3a;color:#fff6ea;justify-content:center;padding:20px 64px;min-height:100px}
nav{display:none}
.wm{max-width:1200px;text-align:center}
.mono{background:#ffc83d;color:#0f4a3a;border-radius:50%}
.name{font-size:calc(var(--n) * 1.25);font-weight:800}
.awning{flex:none;display:block;width:100%;height:74px}
.main{flex:1;display:flex}
.copy{width:700px;flex:none;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:24px;padding:12px 24px 40px 80px}
h1{font-weight:800;color:#0f4a3a}
.line{color:#22503f;font-weight:500}
.art{flex:1;position:relative;min-height:200px}
.art svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.copy{position:relative;z-index:1}
.call{background:#e8452c;color:#fff;border-radius:40px;box-shadow:0 5px 0 #0f4a3a}
.do ul{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;font-size:15px;line-height:1.35;font-weight:600}
.do li{padding:5px 14px;background:#fff;border:2px solid #0f4a3a;border-radius:30px}
.facts{display:flex;flex-wrap:wrap;gap:12px 44px;font-size:16px}
.rating{font-size:16px;font-weight:700;background:#ffc83d;padding:6px 14px;border-radius:6px}
.spare .line{font-size:24px}
@media (max-width:600px){
header{padding:12px 16px;min-height:66px}
.name{font-size:calc(var(--nm) * 1.12)}
.awning{height:46px;object-fit:cover}
.main{flex-direction:column}
.copy{width:auto;justify-content:flex-start;align-items:center;text-align:center;gap:12px;padding:10px 20px 12px}
.spare h1{font-size:calc(var(--hm) * 1.12)}.spare .line{font-size:17px}.spare .copy{gap:16px;padding-top:18px}
.art{min-height:165px}
.do ul{font-size:12.5px;gap:5px;margin-top:3px;justify-content:center}.do li{padding:1px 9px}
.facts{gap:6px 24px;font-size:13.5px;justify-content:center}
.rating{font-size:13px;padding:3px 10px}
}`,
  body: (p) => `${p.header}${AWNING}<div class="main"><div class="copy">${p.h1}${p.line}${p.list}${p.facts}${p.call}${p.rating}</div><div class="art">${ART}</div></div>`,
};
