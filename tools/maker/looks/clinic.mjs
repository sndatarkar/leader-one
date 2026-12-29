// Clinic: an open door with morning light falling across the floor. Calm, a lot of air, everything in order.
const leaf = (x, y, r, s, fill) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><path d="M0 0C-62-30-70-118 0-168C70-118 62-30 0 0Z" fill="${fill}"/><path d="M0 4V-132" stroke="#e3efec" stroke-width="3" opacity=".45" fill="none"/></g>`;
const ART = `<svg viewBox="0 0 640 700" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
<rect x="-24" y="610" width="3000" height="900" rx="40" fill="#c9ded7"/>
<path d="M188 610V250a170 170 0 0 1 340 0v360Z" fill="#fff"/>
<path d="M208 610V250a150 150 0 0 1 300 0v360Z" fill="#aedbe6"/>
<circle cx="412" cy="236" r="52" fill="#ffd66b"/>
<path d="M208 455c60-70 130-70 190-20 40-34 80-40 110-18v193H208Z" fill="#8cc3a4"/>
<path d="M208 525c80-48 190-20 300 4v81H208Z" fill="#5fa383"/>
<path d="M208 610c30-60 80-84 112-84s44 30 40 84Z" fill="#3d8468"/>
<path d="M208 610V252c4-60 30-100 66-122l24 18v490Z" fill="#14635d"/>
<circle cx="280" cy="405" r="8" fill="#ffd66b"/>
<path d="M298 610h210l180 130H250Z" fill="#fbe7ae"/>
<path d="M298 610h62l-30 130h-80Z" fill="#c9ded7" opacity=".55"/>
<g transform="translate(26 0)"><g stroke="#2f6d55" stroke-width="7" fill="none" stroke-linecap="round"><path d="M122 540C110 440 120 370 96 300M122 540C140 450 168 420 186 360M122 540C100 470 60 450 46 420"/></g>
${leaf(96, 310, -14, 1.05, '#2f7a5c')}${leaf(186, 372, 32, 0.9, '#4b9a74')}${leaf(52, 428, -52, 0.85, '#63ad85')}${leaf(118, 452, -30, 0.7, '#1f5d49')}${leaf(134, 478, 46, 0.78, '#2f7a5c')}
<path d="M66 532h112l-14 100c-2 14-10 22-24 22h-36c-14 0-22-8-24-22Z" fill="#fff"/><rect x="60" y="522" width="124" height="20" rx="10" fill="#e8a48d"/></g>
<g transform="translate(-24 0)"><g fill="#b9774f"><rect x="508" y="560" width="14" height="86" rx="7"/><rect x="616" y="560" width="14" height="86" rx="7"/></g>
<rect x="488" y="536" width="164" height="30" rx="15" fill="#d99a6c"/>
<rect x="500" y="506" width="92" height="32" rx="16" fill="#14635d"/></g>
<rect x="536" y="0" width="48" height="12" rx="6" fill="#14635d"/><path d="M560 8V108" stroke="#14635d" stroke-width="3"/><path d="M516 156a44 52 0 0 1 88 0Z" fill="#14635d"/><ellipse cx="560" cy="158" rx="30" ry="9" fill="#ffd66b"/>
</svg>`;

export default {
  css: `.screen{background:#e6f1ee;color:#10393a}
.mono{background:#14635d;color:#fff;border-radius:26px 26px 6px 6px}
nav{color:#3d5f5e}
.main{flex:1;display:flex}
.copy{width:640px;flex:none;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:26px;padding:8px 24px 48px 64px}
.line{color:#2c5453}
.art{flex:1;position:relative;min-height:200px}
.art svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.copy{position:relative;z-index:1}
.call{background:#10393a;color:#fff;border-radius:40px}
.call b{color:#ffdf8a}
.do ul{display:grid;grid-template-columns:1fr 1fr;column-gap:24px;margin-top:6px;font-size:16px;line-height:1.35}
.do li{padding:8px 0;border-top:1.5px solid #b4d0c9}
.facts{display:flex;flex-wrap:wrap;gap:12px 44px;font-size:16px}
.rating{font-size:16px;font-weight:600;display:flex;gap:10px;align-items:center}
.rating::before{content:"";flex:none;width:18px;height:18px;border-radius:50%;background:#f4b740}
.spare .line{font-size:24px}
@media (max-width:600px){
.main{flex-direction:column}
.copy{width:auto;justify-content:flex-start;gap:12px;padding:8px 20px 8px}
.spare h1{font-size:calc(var(--hm) * 1.08)}.spare .line{font-size:17px}.spare .copy{gap:16px}
.art{min-height:170px}
.do ul{font-size:13px;column-gap:14px;margin-top:2px}.do li{padding:3px 0}
.facts{gap:6px 24px;font-size:13.5px}
.rating{font-size:13.5px}
}`,
  body: (p) => `${p.header}<div class="main"><div class="copy">${p.h1}${p.line}${p.list}${p.facts}${p.call}${p.rating}</div><div class="art">${ART}</div></div>`,
};
