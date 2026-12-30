// What moves when something changes: only place and see-through, and only after a click. For the keyboard, and with "reduce motion", everything stays still
import { esc, icon } from './parts.mjs';

const OUT = 'cubic-bezier(.23,1,.32,1)', DRAWER = 'cubic-bezier(.32,.72,0,1)', NOW = { transform: 'none', opacity: 1 };
let last = '', button = null;

export function listen() {
  addEventListener('pointerdown', e => { last = 'pointer'; button = e.target.closest?.('button'); }, true);
  addEventListener('keydown', e => { if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) { last = 'key'; button = null; } }, true);
}
export const quiet = () => last !== 'pointer' || matchMedia('(prefers-reduced-motion: reduce)').matches;
export const pressed = () => button;
const come = (el, transform, duration, easing = OUT) => el?.animate([{ transform, opacity: 0 }, NOW], { duration, easing });
const slide = (el, y, how) => el.animate([{ transform: `translateY(${y}px)` }, { transform: 'none' }], { duration: 200, easing: OUT, ...how });

// ---------- the page and the details ----------
// Where each row stands in its list, whatever is scrolled
function places(main) {
  const page = main.querySelector('.page'), top = page && page.getBoundingClientRect().top - page.scrollTop - (page.querySelector('.list')?.scrollTop ?? 0);
  return new Map([...page?.querySelectorAll('a.row[href]') ?? []].map(r => [r.getAttribute('href'), r.getBoundingClientRect().top - top]));
}
const faceOf = main => main.querySelector('.band .face')?.innerHTML;

// What stands there before a new drawing. done: it is drawn after an action, so its rows may move
export function before(main, done) {
  const pane = main?.querySelector('.pane');
  return main && { pane, box: pane?.getBoundingClientRect(), job: pane?.dataset.job, rows: done && !quiet() ? places(main) : null, face: faceOf(main) };
}

// Moves the new drawing into its place, each part once, at the moment it stands there. other: it is another page. stand: puts the scrolling back.
// Gives back what ends it
export function follow(main, was, { other, stand }) {
  const page = main.querySelector('.page'), pane = main.querySelector('.pane'), still = !was || quiet();
  let paged, paned, rowed = !was?.rows?.size, gone = false;
  const leave = () => { if (!still && !gone && !other && was.pane && !main.querySelector('.pane')) { gone = true; out(was.pane, was.box); } };
  const look = () => {
    const p = main.querySelector('.page'), d = main.querySelector('.pane');
    if (p && p !== page && !paged) {
      paged = true;
      stand();
      if (!still && other) come(p, 'translateY(6px)', 140);
      if (!still && !other && was.face !== undefined && was.face !== faceOf(main)) come(p.querySelector('.band .face'), 'translateY(14px)', 200);
      leave();
    }
    if (d && d !== pane && !paned) {
      paned = true;
      if (!still && (other || !was.pane)) d.animate([{ transform: 'translateX(100%)' }, { transform: 'none' }], { duration: 260, easing: DRAWER });
      else if (!still && was.job !== d.dataset.job) for (const x of d.querySelectorAll('.hd .g, .work')) come(x, 'translateX(10px)', 200);
    }
    if (paged && !rowed && p.querySelector('a.row')) {
      rowed = true;
      for (const [href, y] of places(main)) {
        const from = was.rows.get(href), row = from !== undefined && Math.abs(from - y) > 1 && p.querySelector(`a.row[href="${CSS.escape(href)}"]`), at = row && row.getBoundingClientRect().top;
        if (row && at > -100 && at < innerHeight) slide(row, from - y);
      }
    }
  };
  leave();
  const eye = new MutationObserver(look);
  eye.observe(main, { childList: true, subtree: true });
  return () => { look(); eye.disconnect(); };
}

// The details that closed are gone at once, so no key and no button of theirs works any more. What slides out is a still copy
export function out(pane, box = pane.getBoundingClientRect()) {
  if (quiet() || !box.width) return;
  const copy = pane.cloneNode(true), boxes = 'input, textarea, select', typed = pane.querySelectorAll(boxes);
  copy.querySelectorAll(boxes).forEach((x, i) => { if (x.type !== 'file') x.value = typed[i].value; });
  for (const x of [copy, ...copy.querySelectorAll('*')]) for (const a of ['id', 'name', 'for', 'src', 'srcdoc']) x.removeAttribute(a);
  copy.inert = true;
  copy.setAttribute('aria-hidden', 'true');
  copy.style.cssText += `;position:fixed;inset:auto;left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;z-index:8`;
  document.body.append(copy);
  copy.querySelector('.work').scrollTop = pane.querySelector('.work').scrollTop;
  copy.animate([{ transform: 'none' }, { transform: 'translateX(100%)' }], { duration: 260, easing: DRAWER, fill: 'forwards' }).finished.finally(() => copy.remove());
}

// ---------- the menu ----------
let sliding; // the pill on its way. The menu is drawn again when the counts are there, and then it goes on from where it was
const lines = nav => [...nav.querySelectorAll('.it, .su, h3')].map(el => [`${el.classList[0]} ${(el.querySelector('a') ?? el).getAttribute('href') ?? el.textContent}`, el, el.getBoundingClientRect()]); // a tool and its first page have the same address
// The lines slide to their new places, and the white pill slides from the tool that was open to the one that is
export function flip(nav, draw) {
  if (quiet()) return draw();
  const old = lines(nav), was = new Map(old.map(([key, , r]) => [key, r.top])), wide = nav.offsetWidth, on = nav.querySelector('.it.on'), at = on?.getBoundingClientRect().top, part = on?.parentElement.className;
  draw();
  if (nav.offsetWidth !== wide || !old.some(x => x[2].height)) return;
  const now = nav.querySelector('.it.on'), first = was.get(lines(nav).find(x => x[1] === now)?.[0]), go = (y, time = 0) => { sliding = { y, move: slide(now, y, { pseudoElement: '::before' }) }; sliding.move.currentTime = time; };
  for (const [key, el, r] of lines(nav)) {
    if (!was.has(key)) come(el, 'translateY(-6px)', 200);
    else if (Math.abs(was.get(key) - r.top) > 1) slide(el, was.get(key) - r.top);
  }
  if (!on || first === undefined || now.parentElement.className !== part) return;
  if (Math.abs(at - first) > 1) go(at - first);
  else if (sliding?.move.currentTime < 200) go(sliding.y, sliding.move.currentTime);
}

// ---------- yes ----------
// The tick and the app's own words on the green button that was pressed. Nothing else of the job works until they are drawn
export async function tick(b, words) {
  const work = b?.isConnected && b.matches('.btn.go') && b.closest('.pane .work');
  if (!work || !words || quiet()) return;
  const { offsetWidth, offsetHeight, textContent } = b, no = e => { e.preventDefault(); e.stopImmediatePropagation(); }, say = w => { b.innerHTML = `${icon('Done').replace('class="ui"', 'class="ui tick"')}<span>${esc(w)}</span>`; };
  b.style.minWidth = `${offsetWidth}px`;
  say(words.split('. ')[0]);
  if (b.offsetHeight > offsetHeight || b.offsetWidth > 260) say(textContent.trim()); // too long for a button
  work.inert = true;
  addEventListener('keydown', no, true);
  await new Promise(ok => setTimeout(ok, 240));
  removeEventListener('keydown', no, true);
  work.inert = false;
  b.focus({ preventScroll: true });
}
