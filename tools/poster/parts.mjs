// What a picture is made of. Claude names the parts, their order and one of six moods, and this draws them as one page of 1080 x 1350.
// Each line is broken and placed here, so what comes out always fits. What doesn't fit is said in words, and never cut or made tiny.
import { createHash } from 'node:crypto';
import { esc } from '../../base/ui/parts.mjs';
import { facesIn, FONTS, isDeva, wide, wrap } from './type.mjs';

export const W = 1080, H = 1350, MOODS = ['riso', 'signboard', 'ledger', 'night', 'matchbox', 'quiet'], LAYOUTS = ['stack', 'low', 'tilt', 'split'], KINDS = ['big', 'list', 'day', 'board', 'clock', 'table', 'stamp', 'note', 'number'];
const HEROES = ['number', 'clock', 'big', 'day', 'board', 'list', 'table'], BODY = 52, SMALL = 0.72; // SMALL: under this the words can't be read on a phone

const r1 = (n) => Math.round(n * 10) / 10, sum = (a) => a.reduce((x, y) => x + y, 0);
const tall = (text, font) => (isDeva(text) ? 1.34 : { wide: 0.96, tall: 0.96, grot: 1.02, sign: 1.04, serifb: 1.1, hand: 1.45 }[font] ?? 1.24), base = (text, font) => (isDeva(text) ? 0.98 : { wide: 0.79, tall: 0.79, grot: 0.83, sign: 0.86, serifb: 0.88, hand: 1.08 }[font] ?? 0.94);
const minutes = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
// Always the same numbers for the same words, so a picture that is drawn again is the same picture
function dice(seed) { let a = parseInt(createHash('sha256').update(seed).digest('hex').slice(0, 8), 16); return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- small shapes ----------
const text = (x, y, s, { f, size, fill, at = 'start', more = '' }) => `<text x="${r1(x)}" y="${r1(y)}" text-anchor="${at}" style="${FONTS[f].css.replaceAll('"', "'")};font-size:${r1(size)}px" fill="${fill}"${more}>${esc(s)}</text>`;
const box = (x, y, w, h, fill, more = '') => `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" fill="${fill}"${more}/>`, line = (x1, y1, x2, y2, c, w = 4, more = '') => `<path d="M${r1(x1)} ${r1(y1)}L${r1(x2)} ${r1(y2)}" stroke="${c}" stroke-width="${w}" fill="none"${more}/>`;
const turn = (inside, deg, x, y) => `<g transform="rotate(${r1(deg)} ${r1(x)} ${r1(y)})">${inside}</g>`, ring = (x, y, r, c, w, more = '') => `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" stroke="${c}" stroke-width="${w}" fill="none"${more}/>`;
const tick = (x, y, s, c) => `<path d="M${r1(x + s * .08)} ${r1(y + s * .55)}Q${r1(x + s * .26)} ${r1(y + s * .66)} ${r1(x + s * .38)} ${r1(y + s * .9)}Q${r1(x + s * .58)} ${r1(y + s * .36)} ${r1(x + s * 1.04)} ${r1(y + s * .02)}" stroke="${c}" stroke-width="${r1(s * .17)}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
const cross = (x, y, s, c) => `<path d="M${r1(x + s * .12)} ${r1(y + s * .14)}Q${r1(x + s * .5)} ${r1(y + s * .44)} ${r1(x + s * .9)} ${r1(y + s * .9)}M${r1(x + s * .88)} ${r1(y + s * .1)}Q${r1(x + s * .46)} ${r1(y + s * .5)} ${r1(x + s * .14)} ${r1(y + s * .92)}" stroke="${c}" stroke-width="${r1(s * .17)}" fill="none" stroke-linecap="round"/>`;

// A few lines of words. Gives { h, w, draw(x, y) }, or null when one word alone is too wide. align: 0 left, 1 middle
function words(s, { f, size, width, fill, align = 0, more }) {
  const lines = wrap(s, f, size, width); if (!lines) return null; const lh = size * tall(s, f);
  return { h: lines.length * lh, w: Math.max(...lines.map(l => wide(l, f, size))), lines, draw: (x, y) => lines.map((l, i) => text(align ? x + width / 2 : x, y + i * lh + size * base(s, f), l, { f, size, fill, at: align ? 'middle' : 'start', more })).join('') };
}

// ---------- the parts ----------
// Each gets the part p, the mood m, the colours c of the ground it stands on, its width w and the scale s. It gives { h, draw(x, y) }, or the words that are too long
const DRAW = {
  // Big words. In some moods each line is as wide as the page
  big(p, m, c, w, s) {
    const size = 128 * s * (isDeva(p.text) ? .84 : 1) * (m.bigger ?? 1), f = m.big, lines = wrap(m.caps && !isDeva(p.text) ? p.text.toUpperCase() : p.text, f, size, w); if (!lines) return { long: p.text };
    const set = lines.map(l => { const full = w / Math.max(1, wide(l, f, 1)), z = m.fill ? Math.min(full, size * 1.75) : size; return { l, z, h: z * tall(p.text, f), b: z * base(p.text, f) }; });
    return { h: sum(set.map(x => x.h)), draw(x, y) { let at = y; return set.map(({ l, z, h, b }) => { const out = m.letters(m.center ? x + w / 2 : x, at + b, l, { f, size: z, fill: c.ink, at: m.center ? 'middle' : 'start' }, c); at += h; return out; }).join(''); } };
  },
  // Lines with a mark at the end: a tick, a cross, or a short word such as A+
  list(p, m, c, w, s) {
    const size = BODY * s, gap = size * .42, head = p.title ? words(p.title, { f: m.big, size: size * 1.35, width: w, fill: c.ink }) : { h: 0, draw: () => '' }; if (!head) return { long: p.title };
    const markW = (r) => (['yes', 'no'].includes(r.mark) ? size * 1.05 : r.mark ? wide(r.mark, m.mark, size * 1.06) + (m.ringed ? size * .5 : 0) : 0), side = Math.max(...p.rows.map(markW));
    const long = p.rows.find(r => r.mark && markW(r) > w * .48) ; if (long) return { long: long.mark };
    const rows = p.rows.map(r => ({ r, t: words(r.text, { f: m.body, size, width: w - side - size * .6, fill: c.ink }) })), bad = rows.find(x => !x.t); if (bad) return { long: bad.r.text };
    const top = p.title ? gap * 1.6 : 0;
    return { h: head.h + top + sum(rows.map(x => x.t.h + gap * 2)), draw(x, y) {
      let at = y + head.h + top, out = head.draw(x, y);
      for (const [i, { r, t }] of rows.entries()) {
        const h = t.h + gap * 2, mid = at + h / 2, z = size * .92; out += m.row(x, at, w, h, i, c) + t.draw(x + m.inset * size, at + gap);
        if (r.mark === 'yes') out += tick(x + w - z * 1.12 - m.inset * size, mid - z / 2, z, c.ink); else if (r.mark === 'no') out += cross(x + w - z * 1.05 - m.inset * size, mid - z / 2, z, c.hot);
        else if (r.mark) { const mw = wide(r.mark, m.mark, size * 1.06), mx = x + w - m.inset * size - (m.ringed ? size * .28 : 0); out += text(mx, mid + size * (isDeva(r.mark) ? .3 : .37), r.mark, { f: m.mark, size: size * 1.06, fill: c.hot, at: 'end' }) + (m.ringed && i === (p.rows.length > 2 ? p.rows.length - 1 : 0) ? `<ellipse cx="${r1(mx - mw / 2)}" cy="${r1(mid)}" rx="${r1(mw / 2 + size * .42)}" ry="${r1(size * .78)}" stroke="${c.hot}" stroke-width="5" fill="none" transform="rotate(-6 ${r1(mx - mw / 2)} ${r1(mid)})"/>` : ''); }
        at += h;
      }
      return out;
    } };
  },
  // A day with its hours. How long a thing took is how tall it is
  day(p, m, c, w, s) {
    const size = BODY * .96 * s, left = Math.max(...p.rows.map(r => wide(r.at, m.mark, size))) + size * .7, all = p.rows.map((r, i) => Math.max(5, minutes(r.until ?? p.rows[i + 1]?.at ?? r.at) - minutes(r.at) || 30)), most = Math.max(...all);
    const rows = p.rows.map((r, i) => { const t = words(r.text, { f: m.body, size, width: w - left - size * 1.3, fill: i % 2 === (p.rows.length % 2 ? 0 : 1) ? c.on : c.ink }); return { r, t, h: t && Math.max(t.h + size * .7, 400 * s * all[i] / most) }; }), bad = rows.find(x => !x.t); if (bad) return { long: bad.r.text };
    return { h: sum(rows.map(x => x.h)) + 10 * (rows.length - 1), draw(x, y) {
      let at = y; return rows.map(({ r, t, h }, i) => { const dark = i % 2 === (rows.length % 2 ? 0 : 1), out = text(x, at + size * .86, r.at, { f: m.mark, size, fill: c.ink }) + box(x + left, at, w - left, h, dark ? c.hot : c.tint, ` rx="${m.round}"`) + t.draw(x + left + size * .6, at + size * .32); at += h + 10; return out; }).join('');
    } };
  },
  // A board of moving plates
  board(p, m, c, w, s) {
    const size = BODY * 1.04 * s, n = Math.max(...p.rows.map(r => r.length)), pad = size * .42, gap = 10, need = Array.from({ length: n }, (_, k) => Math.max(...p.rows.map(r => wide(r[k] ?? '', 'sign', size))) + pad * 2), free = w - gap * (n - 1) - sum(need);
    if (free < 0) return { long: p.rows.flat().sort((a, b) => b.length - a.length)[0] }; const cols = need.map(x => x + free * x / sum(need)), h = size * 1.75, head = p.title ? words(p.title, { f: m.big, size: size * 1.25, width: w, fill: c.ink }) : { h: 0, draw: () => '' }; if (!head) return { long: p.title };
    const top = p.title ? size * .6 : 0, plate = m.plate ?? ['#1c1c22', '#ffe9b8', '#ff6b4a'];
    return { h: head.h + top + p.rows.length * (h + gap) - gap, draw: (x, y) => head.draw(x, y) + p.rows.map((r, i) => { let at = x; const ty = y + head.h + top + i * (h + gap); return cols.map((cw, k) => { const t = r[k] ?? '', out = box(at, ty, cw, h, plate[0], ' rx="8"') + text(at + pad, ty + h * (isDeva(t) ? .66 : .68), t, { f: 'sign', size, fill: k === n - 1 && i === p.rows.length - 1 ? plate[2] : plate[1] }) + box(at, ty + h / 2 - 1, cw, 2, plate[0], ' opacity=".55"') + box(at - 3, ty + h / 2 - 9, 6, 18, plate[0]); at += cw + gap; return out; }).join(''); }).join('') };
  },
  clock(p, m, c, w, s) {
    const r = Math.min(250 * s, w / 2 - 8), t = p.text ? words(p.text, { f: m.body, size: BODY * Math.min(1.15, s), width: w, fill: c.ink, align: m.center ? 1 : 0 }) : { h: 0, draw: () => '' }; if (!t) return { long: p.text };
    const hand = (cx, cy, a, l, k) => line(cx - Math.sin(a) * l * .16, cy + Math.cos(a) * l * .16, cx + Math.sin(a) * l, cy - Math.cos(a) * l, c.ink, k, ' stroke-linecap="round"'), now = minutes(p.at);
    return { h: r * 2 + 16 + (p.text ? t.h + 44 : 0), draw(x, y) {
      const cx = m.center ? x + w / 2 : m.right ? x + w - r - 8 : x + r + 8, cy = y + r + 8; let out = `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}" fill="${c.face}"/>`;
      if (p.from) { const a = minutes(p.from) % 60 / 60 * 2 * Math.PI, long = Math.min(59.9, (now - minutes(p.from) + 1440) % 1440), z = a + long / 60 * 2 * Math.PI, R = r * .86; out += `<path d="M${r1(cx)} ${r1(cy)}L${r1(cx + Math.sin(a) * R)} ${r1(cy - Math.cos(a) * R)}A${r1(R)} ${r1(R)} 0 ${long > 30 ? 1 : 0} 1 ${r1(cx + Math.sin(z) * R)} ${r1(cy - Math.cos(z) * R)}Z" fill="${c.hot}"/>`; }
      out += ring(cx, cy, r, c.ink, r * .055); for (let i = 0; i < 60; i++) { const a = i * Math.PI / 30, big = i % 5 === 0; if (big || r > 200) out += line(cx + Math.sin(a) * r * .9, cy - Math.cos(a) * r * .9, cx + Math.sin(a) * r * (big ? .77 : .86), cy - Math.cos(a) * r * (big ? .77 : .86), c.ink, big ? r * .035 : 3); }
      out += hand(cx, cy, (now / 720) * 2 * Math.PI, r * .5, r * .075) + hand(cx, cy, (now % 60) / 30 * Math.PI, r * .74, r * .05) + `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r * .065)}" fill="${c.ink}"/>`;
      return out + t.draw(x, y + r * 2 + 60);
    } };
  },
  table(p, m, c, w, s) {
    const size = BODY * .94 * s, all = [...(p.head ? [p.head] : []), ...p.rows], n = Math.max(...all.map(r => r.length)), gap = size * .7, f = (i, k) => (p.head && i === 0 ? m.mark : k === 0 ? m.body : m.mark), one = (k) => Math.max(...all.map((r, i) => wide(r[k] ?? '', f(i, k), size))), rest = sum(Array.from({ length: n - 1 }, (_, k) => one(k + 1) + gap)), first = Math.min(one(0), w - rest);
    if (first < size * 3) return { long: all.flat().sort((a, b) => b.length - a.length)[0] }; const rows = all.map((r, i) => ({ r, t: words(r[0] || ' ', { f: f(i, 0), size, width: first + 1, fill: c.ink }) })), bad = rows.find(x => !x.t); if (bad) return { long: bad.r[0] };
    const spare = (w - rest - first) / n, pad = size * .46;
    return { h: sum(rows.map(x => x.t.h + pad * 2)), draw(x, y) { let at = y; return rows.map(({ r, t }, i) => { let out = t.draw(x, at + pad), right = x + first + spare; for (let k = 1; k < n; k++) { right += one(k) + gap + spare; out += text(k === n - 1 ? x + w : right - spare / 2, at + pad + size * base(r[k] ?? '', f(i, k)), r[k] ?? '', { f: f(i, k), size, fill: i === rows.length - 1 && k === n - 1 ? c.hot : c.ink, at: 'end' }); } at += t.h + pad * 2; return out + (i < rows.length - 1 ? line(x, at, x + w, at, c.ink, p.head && i === 0 ? 9 : 2.5) : ''); }).join(''); } };
  },
  // A rubber stamp, always a little crooked
  stamp(p, m, c, w, s, roll) {
    const size = 88 * s, f = m.stamp ?? 'tall', t = isDeva(p.text) ? p.text : p.text.toUpperCase(), a = wide(t, f, size), small = p.small ?? '', b = wide(small, m.body, size * .42), bw = Math.max(a, b) + size * .9, bh = size * (small ? 1.9 : 1.42); if (bw > w * .96) return { long: p.text };
    const deg = -5 - roll() * 6, lean = Math.sin(-deg * Math.PI / 180) * bw / 2; return { h: bh + lean * 1.1, draw(x, y) { const cx = m.center ? x + w / 2 : x + w - bw / 2 - 10, cy = y + bh / 2 + lean * .55; let bits = ''; for (let i = 0; i < 90; i++) bits += `<circle cx="${r1(cx - bw / 2 + roll() * bw)}" cy="${r1(cy - bh / 2 + roll() * bh)}" r="${r1(.8 + roll() * 2.6)}" fill="${c.ground}"/>`;
      return turn(`<g opacity=".93">${box(cx - bw / 2, cy - bh / 2, bw, bh, 'none', ` rx="14" stroke="${c.hot}" stroke-width="10"`)}${box(cx - bw / 2 + 15, cy - bh / 2 + 15, bw - 30, bh - 30, 'none', ` rx="6" stroke="${c.hot}" stroke-width="3"`)}${text(cx, cy + size * (small ? .18 : .32), t, { f, size, fill: c.hot, at: 'middle' })}${small ? text(cx, cy + size * .68, small, { f: m.body, size: size * .42, fill: c.hot, at: 'middle' }) : ''}${bits}</g>`, deg, cx, cy); } };
  },
  note(p, m, c, w, s, roll) {
    const size = BODY * 1.1 * s, width = w * .9, t = words(p.text, { f: 'hand', size, width, fill: c.hot, align: m.center ? 1 : 0 }); if (!t) return { long: p.text }; const deg = (roll() > .5 ? 1 : -1) * (1.2 + roll() * 1.4), lean = Math.sin(Math.abs(deg) * Math.PI / 180) * width / 2;
    return { h: t.h + lean * 2 + size * .3, draw(x, y) { const at = m.center ? x + w * .05 : x + w * .03, last = wide(t.lines.at(-1), 'hand', size), ux = m.center ? at + (width - last) / 2 : at, uy = y + lean + t.h + size * .04; return turn(t.draw(at, y + lean) + `<path d="M${r1(ux)} ${r1(uy)}q${r1(last * .25)} ${r1(-size * .16)} ${r1(last * .5)} 0t${r1(last * .46)} ${r1(-size * .06)}" stroke="${c.hot}" stroke-width="6" fill="none" stroke-linecap="round"/>`, deg, at + width / 2, y + t.h / 2); } };
  },
  number(p, m, c, w, s) {
    const size = Math.min(w / wide(p.value, m.big, 1), 420 * s), f = m.big, t = p.text ? words(p.text, { f: m.body, size: BODY * 1.1 * Math.min(1.1, s), width: w, fill: c.ink, align: m.center ? 1 : 0 }) : { h: 0, draw: () => '' }; if (!t) return { long: p.text }; if (size < 150) return { long: p.value };
    const h = size * (isDeva(p.value) ? 1.1 : .84); return { h: h + (p.text ? t.h + 30 : 0), draw: (x, y) => m.letters(m.center ? x + w / 2 : x, y + h * (isDeva(p.value) ? .86 : .93), p.value, { f, size, fill: c.hot, at: m.center ? 'middle' : 'start' }, { ...c, shade: c.ink }) + t.draw(x, y + h + 30) };
  },
};

// ---------- the moods ----------
// pal: [ground, ink, hot, tint, on hot]. back: what lies behind the words. sheet: the paper when it lies tilted on something
const plain = (x, y, l, o) => text(x, y, l, o), dots = (id, c, gap, r) => `<pattern id="${id}" width="${gap}" height="${gap}" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><circle cx="${gap / 2}" cy="${gap / 2}" r="${r}" fill="${c}"/></pattern>`;
const noRow = () => '', ruled = (x, y, w, h, i, c) => (i ? line(x, y, x + w, y, c.ink, 3) : '');
const MOOD = {
  // Two cheap inks that never quite meet
  riso: { big: 'wide', body: 'text', mark: 'wide', stamp: 'wide', fill: true, inset: 0, round: 0, pals: [['#dfe7f2', '#1d3bb8', '#ff3f6c', '#b9c8ee', '#fff'], ['#e3ecdc', '#0a5c48', '#ff6b1a', '#bcd8c4', '#fff'], ['#f3dfe9', '#43219c', '#e8352b', '#d9bfe8', '#fff'], ['#fff1a8', '#c2185b', '#0067b1', '#ffd66b', '#fff']],
    letters: (x, y, l, o, c) => text(x + o.size * .035, y + o.size * .028, l, { ...o, fill: c.second ?? c.hot, more: ' opacity=".9"' }) + `<g${c.back ? '' : ' style="mix-blend-mode:multiply"'}>${text(x, y, l, o)}</g>`, row: (x, y, w, h, i, c) => (i % 2 ? '' : box(x - 24, y, w + 48, h, c.tint, ' opacity=".75"')),
    back(c, roll) { const r = 300 + roll() * 220, x = roll() > .5 ? W - 120 : 140, y = 260 + roll() * 800; return `<defs>${dots('d1', c.tint, 19, 7.6)}</defs><g style="mix-blend-mode:multiply"><circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="url(#d1)"/>${box(0, H - 46, W, 46, c.hot)}${box(0, H - 32, W * (.3 + roll() * .4), 32, c.ink)}</g>`; }, pad: [84, 92, 84, 120] },
  // Painted on a shop or a truck, letter by letter
  signboard: { big: 'tall', body: 'text', mark: 'tall', caps: true, fill: true, center: true, inset: 0, round: 18, bigger: 1.18, pals: [['#0a58a8', '#ffdd2e', '#ff4b3e', '#0c4480', '#fff', '#7c0f16'], ['#0b7350', '#fff0b8', '#ff8f1f', '#095a3f', '#22150a', '#04291d'], ['#b3121d', '#ffd84d', '#ffffff', '#8c0c15', '#8c0c15', '#4a0409'], ['#e9a800', '#7a0f1c', '#0a4f8f', '#f7c636', '#fff', '#fff3c4']],
    letters(x, y, l, o, c) { const d = Math.round(o.size * .075), shade = c.deep; let out = ''; for (let i = d; i > 0; i -= 2) out += text(x + i, y + i, l, { ...o, fill: shade }); return out + text(x, y, l, o); }, row: (x, y, w, h, i, c) => (i ? line(x, y, x + w, y, c.ink, 4, ' stroke-dasharray="4 16" stroke-linecap="round"') : ''),
    back(c) { const fan = (x, y, a) => `<g transform="translate(${x} ${y}) rotate(${a})">${[0, 22.5, 45, 67.5, 90].map((d, i) => `<path transform="rotate(${d})" d="M0 0Q16 -52 0 -104Q-16 -52 0 0" fill="${i % 2 ? c.hot : c.ink}"/>`).join('')}</g>`; return box(26, 26, W - 52, H - 52, 'none', ` stroke="${c.ink}" stroke-width="14" rx="34"`) + box(52, 52, W - 104, H - 104, 'none', ` stroke="${c.hot}" stroke-width="6" rx="20"`) + fan(66, H - 66, 0) + fan(66, 66, 90) + fan(W - 66, 66, 180) + fan(W - 66, H - 66, 270); }, pad: [124, 168, 124, 168] },
  // A page of a school book or an account book
  ledger: { big: 'type', body: 'type', mark: 'hand', ringed: true, inset: 0, round: 0, bigger: .8, pals: [['#f4f8ff', '#1f2f7d', '#d81f2a', '#d5e2fb', '#fff', '#9db8ea'], ['#d9ecd9', '#173d2b', '#c2261d', '#b9dcbd', '#fff', '#8fc19a'], ['#fbe3e0', '#3a2140', '#1b57c4', '#f4c5c0', '#fff', '#e69a95']],
    letters: (x, y, l, o) => plain(x, y, l, o), row: (x, y, w, h, i, c) => (i ? line(x, y, x + w, y, c.ink, 3, ' stroke-dasharray="14 9"') : ''),
    back(c, roll) { let out = ''; const grid = roll() > .55; for (let y = 190; y < H; y += 58) out += line(0, y, W, y, c.deep, 2.5); if (grid) for (let x = 20; x < W; x += 58) out += line(x, 0, x, H, c.deep, 2.5); out += line(150, 0, 150, H, c.hot, 3) + line(160, 0, 160, H, c.hot, 3); for (const y of [210, 675, 1140]) out += `<circle cx="72" cy="${y}" r="25" fill="#5c6678"/><circle cx="75" cy="${y + 4}" r="22" fill="#8a94a6"/>`; return out; }, pad: [200, 110, 74, 90] },
  // Lit signs after dark
  night: { big: 'sign', body: 'sign', mark: 'sign', stamp: 'sign', inset: 0, round: 6, bigger: 1.22, pals: [['#14225c', '#ffb81f', '#ff5e5b', '#22347e', '#14225c', '#0c1642'], ['#3d1152', '#ffe3ef', '#ff7ab8', '#571c73', '#3d1152', '#290a38'], ['#0a4a52', '#f2ffcc', '#ffa62b', '#12636d', '#0a4a52', '#063238'], ['#6b1a1a', '#ffe7c2', '#ffc93c', '#8a2727', '#6b1a1a', '#480f0f']], plate: null,
    letters: (x, y, l, o, c) => (c.back || c.flat ? text(x, y, l, o) : `<g filter="url(#glow)">${text(x, y, l, o)}</g>`), row: (x, y, w, h, i, c) => box(x - 22, y + 5, w + 44, h - 10, c.tint, ' rx="8"'),
    back(c, roll) { let out = `<defs><filter id="glow" x="-20%" y="-30%" width="140%" height="160%"><feGaussianBlur stdDeviation="16" result="b"/><feComponentTransfer in="b" result="d"><feFuncA type="linear" slope=".55"/></feComponentTransfer><feMerge><feMergeNode in="d"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`; for (let i = 0; i < 9; i++) { const x = roll() * W, y = roll() * H, r = 40 + roll() * 110; out += `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${i % 3 ? c.ink : c.hot}" opacity=".07"/>`; } return out + box(0, 0, W, 34, c.deep) + box(0, H - 34, W, 34, c.deep); }, pad: [88, 120, 88, 120] },
  // The label of a matchbox
  matchbox: { big: 'serifb', body: 'serifb', mark: 'serifb', stamp: 'serifb', center: true, caps: true, inset: 0, round: 30, bigger: .86, pals: [['#ffdf9e', '#16305c', '#d8321f', '#ffc862', '#fff', '#e8531f'], ['#f9e6e0', '#8e1029', '#10706a', '#f3c3b8', '#fff', '#f0a81c'], ['#d6efe6', '#7c1230', '#d2420f', '#a6ddcb', '#fff', '#0b7d74']],
    letters: (x, y, l, o) => plain(x, y, l, o), row: (x, y, w, h, i, c) => (i ? `<path d="M${r1(x + w / 2 - 9)} ${r1(y)}l9 -9l9 9l-9 9z" fill="${c.hot}"/>` + line(x, y, x + w / 2 - 26, y, c.hot, 3) + line(x + w / 2 + 26, y, x + w, y, c.hot, 3) : ''),
    back(c) { let rays = ''; for (let i = 0; i < 28; i++) rays += `<path d="M540 640L${r1(540 + Math.cos(i * Math.PI / 14) * 1100)} ${r1(640 + Math.sin(i * Math.PI / 14) * 1100)}L${r1(540 + Math.cos((i + .5) * Math.PI / 14) * 1100)} ${r1(640 + Math.sin((i + .5) * Math.PI / 14) * 1100)}Z" fill="${c.tint}"/>`; return `<defs>${dots('d2', '#3b1a12', 11, 3.1)}<clipPath id="in"><rect x="62" y="62" width="${W - 124}" height="${H - 214}" rx="46"/></clipPath></defs>${box(0, 0, W, H, c.deep)}${box(0, H - 108, W, 108, '#6b3526')}${box(0, H - 108, W, 108, 'url(#d2)')}<g clip-path="url(#in)">${box(0, 0, W, H, c.ground)}${rays}</g>${box(62, 62, W - 124, H - 214, 'none', ` rx="46" stroke="${c.ink}" stroke-width="12"`)}${box(86, 86, W - 172, H - 262, 'none', ` rx="28" stroke="${c.hot}" stroke-width="4"`)}`; }, pad: [142, 148, 142, 246] },
  // Afternoon light on an empty wall. For what is said straight
  quiet: { big: 'serif', body: 'serif', mark: 'serifb', stamp: 'serifb', inset: 0, round: 0, bigger: .62, most: 1.35, pals: [['#cdd8e3', '#18242f', '#a33a2a', '#bccad8', '#fff', '#e2eaf1'], ['#dccfe0', '#35203b', '#a8334c', '#cfbdd5', '#fff', '#eee5f0'], ['#c5d9ca', '#15301f', '#9c3d14', '#b2cbb9', '#fff', '#deebe1'], ['#e7c9bd', '#3b1a14', '#8c2b3a', '#dbb5a6', '#fff', '#f6e2da']],
    letters: (x, y, l, o) => plain(x, y, l, o), row: ruled,
    back(c, roll) { const x = 120 + roll() * 420, k = roll() > .5 ? 1 : -1, pane = (a, b) => `<path d="M${r1(x + a * 205)} ${r1(90 + b * 262 + a * 40 * k)}l190 ${37 * k}l-64 240l-190 ${-37 * k}z" transform="translate(${-b * 70} 0)" fill="${c.deep}"/>`; return [0, 1, 2].flatMap(b => [0, 1].map(a => pane(a, b))).join(''); }, pad: [104, 120, 130, 130] },
};
// The brand has colours of its own, in every mood
const BRANDED = { riso: (k) => [k.paper, k.ink, k.main, k.strip[3] ?? k.line, '#fff', k.ink], signboard: (k) => [k.main, k.paper, k.strip[2] ?? k.line, k.ink, k.ink, k.ink], ledger: (k) => ['#ffffff', k.ink, k.main, k.strip[3] ?? k.line, '#fff', k.line], night: (k) => [k.ink, k.strip[3] ?? k.paper, k.strip[1] ?? k.main, k.main, '#fff', k.main], matchbox: (k) => [k.paper, k.ink, k.main, k.strip[3] ?? k.line, '#fff', k.main], quiet: (k) => [k.line, k.ink, k.main, k.paper, '#fff', k.paper] };

const coloursOf = ([ground, ink, hot, tint, on, deep = ink]) => ({ ground, ink, hot, tint, on, deep, face: ground });
// The same page on another ground: for a block at the top, and for a sheet that lies tilted
const swapped = (c) => ({ ...c, ground: c.ink, ink: c.ground, hot: c.tint, tint: c.hot, on: c.ink, deep: c.hot, face: c.ground, second: c.hot, back: true }); // back: on the other ground, where inks don't mix and nothing glows

// Puts the parts under each other in a width and a height, as large as they fit. Gives [{ part, x, y }] or { error }
function place(parts, m, c, x, y, w, h, { low, seed }) {
  const at = (s, hero, big) => parts.map((p, i) => DRAW[p.kind](p, m, c, w, i === hero ? big : s, dice(`${seed} ${i}`))), gap = 46, air = gap * (parts.length - 1), need = (all) => sum(all.map(d => d.h)) + air, hero = parts.findIndex(p => p.kind === HEROES.find(k => parts.some(q => q.kind === k)));
  const fits = (all) => all.every(d => !d.long) && need(all) <= h, most = m.most ?? 2.3; let s = 1; while (s > SMALL && !fits(at(s, hero, s))) s = Math.max(SMALL, s - .04);
  const small = at(s, hero, s), long = small.find(d => d.long); if (long) return { error: `"${long.long.slice(0, 60)}" has a word or a line that is too wide for the page. Use shorter words there.` };
  if (!fits(small)) return { error: `It is too full: these parts need ${Math.ceil((need(small) / h - 1) * 100)}% more room than the page has. Take out words, or a part.` };
  let big = s; while (big + .05 <= most && fits(at(s, hero, big + .05))) big += .05; const all = at(s, hero, big), free = h - need(all), between = parts.length > 1 ? gap + Math.min(low ? 20 : 150, free / parts.length) : 0, used = sum(all.map(d => d.h)) + between * (parts.length - 1);
  let to = y + (low ? h - used : m.center ? (h - used) / 2 : Math.min(free, (h - used)) * .38); return { at: all.map(d => { const r = { d, x, y: to }; to += d.h + between; return r; }), h: used };
}
const show = (placed) => placed.at.map(({ d, x, y }) => d.draw(x, y)).join('');

// pic: { mood, layout, parts, description }. brand: { name, colours } for the brand's account, or null for the founder's. { html } or { error }
export function drawPage(pic, brand = null) {
  const k = brand?.colours, seed = JSON.stringify(pic), roll = dice(seed), M = MOOD[pic.mood], pal = k ? BRANDED[pic.mood](k) : M.pals[Math.floor(roll() * M.pals.length)], c = { ...coloursOf(pal), flat: !!k };
  const m = { ...M, right: roll() > .5, ...(k && { big: 'grot', body: 'grotm', mark: 'grot', stamp: 'grot', bigger: (M.bigger ?? 1) * .86 }), plate: pic.mood === 'night' ? [c.deep, c.ink, c.hot] : undefined }, [l, t, r, b] = M.pad, name = k ? 50 : 0; let inside;
  if (pic.layout === 'tilt') {
    const sw = 900, sh = 1120, sx = (W - sw) / 2, sy = (H - sh) / 2 - 6, deg = (roll() > .5 ? 1 : -1) * (2.2 + roll() * 2), edge = pic.mood === 'ledger' ? 156 : 78, p = place(pic.parts, m, c, sx + edge, sy + 84, sw - 78 - edge, sh - 168 - name, { seed }); if (p.error) return p;
    const under = { riso: c.hot, signboard: c.deep, ledger: c.ink, night: c.hot, matchbox: c.deep, quiet: c.deep }[pic.mood]; inside = `${box(0, 0, W, H, under)}<defs>${dots('d3', '#000', 26, 5)}</defs>${box(0, 0, W, H, 'url(#d3)', ' opacity=".09"')}${turn(box(sx + 20, sy + 24, sw, sh, '#000', ' opacity=".22"') + box(sx, sy, sw, sh, c.ground) + `<svg x="${sx}" y="${sy}" width="${sw}" height="${sh}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" opacity="${['ledger', 'quiet'].includes(pic.mood) ? .55 : 0}">${M.back(c, roll)}</svg>` + (pic.mood === 'night' ? M.back(c, roll).match(/<defs>.*?<\/defs>/)[0] : '') + show(p), deg, W / 2, H / 2)}`;
  } else if (pic.layout === 'split' && pic.parts.length > 1) {
    const w = W - 176, s = swapped(c), rest = pic.parts.slice(1); let top = null, low = null, best = 0;
    for (const share of [.5, .42, .58, .34, .66, .26, .74]) { const ha = H * share - 150, hz = H * (1 - share) - 150 - name, a = place(pic.parts.slice(0, 1), { ...m, center: false }, s, 88, 84, w, ha, { seed }), z = place(rest, { ...m, center: false }, c, 88, H * share + 66, w, hz, { seed }); if (a.error || z.error) { if (!top) low = a.error ? a : z; continue; } const full = Math.min(a.h / ha, z.h / hz); if (full > best + .02) { best = full; top = [a, share]; low = z; } } // where both halves are filled best
    if (!top) return { error: low.error }; inside = (pic.mood === 'night' ? M.back(c, roll).match(/<defs>.*?<\/defs>/)[0] : '') + box(0, 0, W, H, c.ground) + box(0, 0, W, H * top[1], c.ink) + show(top[0]) + show(low);
  } else { const p = place(pic.parts, m, c, l, t, W - l - r, H - t - b - name, { low: pic.layout === 'low', seed }); if (p.error) return p; inside = box(0, 0, W, H, c.ground) + M.back(c, roll) + show(p); }
  const mine = k ? `${box(0, H - 74, W, 74, k.main)}${text(W / 2, H - 25, brand.name, { f: 'grot', size: 38, fill: '#fff', at: 'middle' })}` : '';
  return { html: wrapPage(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(pic.description)}">${inside}${mine}</svg>`) };
}
const wrapPage = (body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${facesIn(body)}body{margin:0}svg,img{display:block}</style></head><body>${body}</body></html>`;
// A photo goes out as it is. Drawn once more, so nothing that the camera wrote into the file leaves with it
export const photoPage = (src, { width, height }, description) => wrapPage(`<img src="${esc(src)}" alt="${esc(description)}" width="${width}" height="${height}">`);
