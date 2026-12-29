// Gym and classes: rhythm. Rings swinging, a ball mid-bounce and wide bands of movement, so it suits yoga, dance and music too.
const band = (r, color, w) => `<circle cx="600" cy="640" r="${r}" fill="none" stroke="${color}" stroke-width="${w}"/>`;
const ring = (x, y, r) => `<path d="M${x - r * 0.2} 20L${x} ${y - r}" stroke="#fff" stroke-width="12"/><circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#ffd23f" stroke-width="22"/><rect x="${x - 15}" y="${y - r - 30}" width="30" height="30" rx="5" fill="#141a52"/>`;
// Where the ball has just been: smaller and fainter the longer ago
const bounce = [[44, 560, 14, 0.25], [80, 470, 20, 0.4], [132, 410, 28, 0.6], [200, 396, 36, 0.8]].map(([x, y, r, o]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="${o}"/>`).join('');
const ART = `<svg viewBox="0 0 600 640" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
${band(520, '#ff8fc0', 70)}${band(420, '#ff6a1f', 90)}${band(306, '#ffd23f', 46)}${band(216, '#141a52', 100)}${band(110, '#ff8fc0', 70)}
<rect x="220" y="4" width="372" height="26" rx="13" fill="#141a52"/>
${ring(330, 232, 74)}${ring(492, 176, 74)}
${bounce}
<circle cx="294" cy="456" r="92" fill="#fff"/>
<g stroke="#ff6a1f" stroke-width="9" fill="none" stroke-linecap="round"><path d="M212 426q82 30 164 0M204 462q90 34 180 0M214 498q80 30 160 0"/></g>
<rect x="-3000" y="640" width="7000" height="900" fill="#141a52"/>
</svg>`;

export default {
  css: `.screen{background:#2b36d9;color:#fff}
.mono{background:#ffd23f;color:#141a52;border-radius:50% 50% 50% 6px}
.name{font-weight:800}
.head{padding:4px 64px 0}
.full .copy{justify-content:flex-start}
h1{font-weight:800;line-height:.98;max-width:13em}
h1:lang(hi),h1:lang(mr){line-height:1.4}
.spare h1{font-size:calc(var(--h) * 1.5);max-width:8.6em}
.spare .art{margin-top:-110px}
.spare .line{font-size:28px}
.main{flex:1;display:flex}
.copy{width:640px;flex:none;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:22px;padding:24px 24px 40px 64px}
.line{font-size:24px;font-weight:500}
.art{flex:1;position:relative;min-height:200px}
.art svg{position:absolute;inset:0;width:100%;height:100%}
.call{background:#ff6a1f;color:#141a52;border-radius:8px}
.do h2,.facts h2{color:#ffd23f}
.do ul{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;font-size:15px;line-height:1.35;font-weight:600}
.do li{padding:6px 12px;background:#141a52;border-radius:6px}
.facts{display:flex;flex-wrap:wrap;gap:12px 44px;font-size:16px}
.rating{font-size:16px;font-weight:700;padding:6px 0;border-block:2px solid #ff8fc0}
@media (max-width:600px){
.head{padding:4px 20px 0}
.spare h1{font-size:calc(var(--hm) * 1.12);max-width:none}.spare .art{margin-top:8px}.spare .line{font-size:16px}
.main{flex-direction:column}
.art{order:-1;min-height:160px;margin-top:8px}
.copy{width:auto;justify-content:flex-start;gap:12px;padding:14px 20px 16px;background:#141a52}
.line{font-size:15.5px}
.do li{background:#2b36d9;padding:2px 8px}.do ul{font-size:12.5px;gap:5px;margin-top:3px}
.facts{gap:6px 24px;font-size:13.5px}
.rating{font-size:13.5px;padding:3px 0}
}`,
  body: (p) => `${p.header}<div class="head">${p.h1}</div><div class="main"><div class="copy">${p.line}${p.list}${p.facts}${p.call}${p.rating}</div><div class="art">${ART}</div></div>`,
};
