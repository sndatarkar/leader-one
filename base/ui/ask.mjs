// What stands under a draft that an agent may write again, and the labels of a draft. Plain HTML from data, and one handler
import { btn, chip, esc, field, fieldError } from './parts.mjs';

// Marathi and Hindi text says so, for the screen reader and the line height
const words = (text, lang) => { const l = lang || (/[\u0900-\u097f]/.test(text) ? 'mr' : ''); return `<p${l ? ` lang="${esc(l)}"` : ''}>${esc(text)}</p>`; };
const key = (text, what) => btn(text, { more: `type="button" data-ask="${what}"` });
const LINK = '<button type="button" class="lnk" data-ask="open">Ask for changes</button>';

// state: none, 'waiting' (the comment waits), 'writing' (a run works on it) or 'again' (it was written again).
// comment: what was asked for. why: why it still waits. earlier: the text from before, or its fields by name. lang: of both texts
export function askHtml({ state, comment = '', why, earlier, lang } = {}) {
  const said = comment ? `<div class="say">${words(comment, lang)}</div>` : '';
  const inside = state === 'waiting' ? `${said}<p class="s">${esc(why || 'It waits for the agent.')}</p>${key('Take back', 'back')}`
    : state === 'writing' ? `<p role="status">${chip('Being written again', '', 'Time')}</p>${said}${key('Stop', 'stop')}`
      : state === 'again' ? `<p>${chip('Written again', '', 'Edit')}</p>${earlier ? `<details><summary class="lnk">Show the earlier text</summary><div class="say">${Object.values(typeof earlier === 'string' ? [earlier] : earlier).filter(Boolean).map(x => words(x, lang)).join('')}</div>${key('Put it back', 'earlier')}</details>` : ''}${LINK}`
        : LINK;
  return `<div class="askc">${inside}</div>`;
}

const FORM = `<form novalidate>${field({ id: 'askc-t', label: 'What should be different?', type: 'textarea' })}<div class="fl">${btn('Send')}${key('Go back', 'close')}</div></form>`;

// el: holds what askHtml gave. send(comment), back(), stop() and earlier() may answer { error }, which is then said in the box.
// Each is called once, however often it is pressed. The page draws the new state itself
// ponytail: one draft on a page, so the box has one id
export function askOn(el, on) {
  const box = el.querySelector('.askc');
  if (!box) return;
  let busy = false;
  const run = async (what, ...args) => {
    if (busy) return;
    busy = true;
    try { return await on[what](...args); } finally { busy = false; }
  };
  box.onclick = e => {
    const what = e.target.closest('[data-ask]')?.dataset.ask, open = box.querySelector('[data-ask="open"]');
    if (what === 'open') { open.hidden = true; open.insertAdjacentHTML('afterend', FORM); box.querySelector('textarea').focus(); }
    else if (what === 'close') { box.querySelector('form').remove(); open.hidden = false; open.focus(); }
    else if (what) run(what);
  };
  box.onsubmit = async e => {
    e.preventDefault();
    e.stopPropagation(); // the tool around it has a submit of its own
    const text = box.querySelector('textarea').value.trim();
    fieldError(box, 'askc-t', text ? '' : 'Write what should be different.');
    if (!text) return;
    const said = await run('send', text);
    if (said?.error) fieldError(box, 'askc-t', said.error);
  };
}

// check: nothing when nobody checked it, { holds: true }, or { holds: false, why }
export const checkedChip = (check) => (!check ? chip('Not checked yet') : check.holds ? chip('Checked', 'ok') : chip(`Wrong: ${check.why}`, 'late'));
export const writtenByChip = (name) => chip(`Written by ${name}`, '', 'Edit');
