// What stands under a draft that an agent may write again, and the labels of a draft. Plain HTML from data, and one handler
import { also, btn, chip, esc, field, fieldError, toast } from './parts.mjs';

// What a person typed and has not sent, by the thing it is for, so it is there again after Leave, Back, Undo and Esc. Only in this page's memory: it can hold a customer's words.
// sent: it went, and comes back into its box only when that was undone. shut: the person closed the box themselves
const words0 = new Map();
export const kept = { get: key => words0.get(key), put: (key, text) => { text.trim() ? words0.set(key, { text }) : words0.delete(key); }, mark: (key, how) => { const w = words0.get(key); if (w) Object.assign(w, how); }, drop: key => words0.delete(key) };
if (typeof window !== 'undefined') window.addEventListener('beforeunload', e => { if ([...words0.values()].some(w => !w.sent)) e.preventDefault(); });
// A box that somebody changed, also a day or a choice, whose value says nothing about that
const TEXT = ':is(textarea, input:not([type]), input[type="text"], input[type="email"], input[type="tel"], input[type="url"], input[type="number"])', CHOICE = 'form :is(select, input[type="date"], input[type="time"], input[type="datetime-local"], input[type="checkbox"], input[type="radio"])', touched = new WeakSet();
if (typeof window !== 'undefined') for (const type of ['input', 'change']) window.addEventListener(type, e => touched.add(e.target), true);
export const sayKept = (there) => (there ? also('What you typed is still there when you come back') : toast('This was dealt with meanwhile, so what you typed there was not used'));
// May the person leave these details? What nobody keeps would be lost, so the first time it stays and says so: null. Else { typed }: something is kept, which is said with sayKept() once it is known that it can be opened again
export function leave(pane) {
  const typed = [...pane.querySelectorAll(`.work ${TEXT}, .work ${CHOICE}`)].filter(b => b.checkVisibility() && !b.readOnly && (b.matches(CHOICE) ? touched.has(b) : b.value.trim() && b.value !== b.defaultValue)), stays = b => (b.closest('.askc') ?? b.closest('[data-kept]'))?.dataset.kept !== undefined;
  if (typed.some(b => !stays(b)) && !pane.warned) { pane.warned = true; toast('You typed something here that is not saved. Do it once more to leave it'); return null; }
  return { typed: typed.some(stays) };
}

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
  return `<div class="askc"${state ? ` data-state="${esc(state)}"` : ''}>${inside}</div>`;
}

const FORM = `<form novalidate>${field({ id: 'askc-t', label: 'What should be different?', type: 'textarea' })}<div class="fl">${btn('Send')}${key('Go back', 'close')}</div></form>`;

// el: holds what askHtml gave. send(comment), back(), stop() and earlier() may answer { error }, which is then said in the box.
// Each is called once, however often it is pressed. The page draws the new state itself
// key: what the comment is for, such as 'mailer m12'. Then typed words are kept until they are sent. Without it they go with the page
// ponytail: one draft on a page, so the box has one id
export function askOn(el, on) {
  const box = el.querySelector('.askc');
  if (!box) return;
  let busy = false;
  const { key: of } = on, had = of && kept.get(of), form = () => { const open = box.querySelector('[data-ask="open"]'); open.hidden = true; open.insertAdjacentHTML('afterend', FORM); const t = box.querySelector('textarea'); t.value = (of && kept.get(of)?.text) ?? ''; return t; };
  if (of) { box.dataset.kept = ''; box.oninput = e => kept.put(of, e.target.value); }
  if (had?.sent && box.dataset.state === 'again') kept.drop(of); // the agent did it
  else if (had && !had.shut && box.querySelector('[data-ask="open"]')) form();
  const run = async (what, ...args) => {
    if (busy) return;
    busy = true;
    try { return await on[what](...args); } finally { busy = false; }
  };
  box.onclick = e => {
    const what = e.target.closest('[data-ask]')?.dataset.ask, open = box.querySelector('[data-ask="open"]');
    if (what === 'open') { form().focus(); if (of) kept.mark(of, { shut: false }); }
    else if (what === 'close') { box.querySelector('form').remove(); open.hidden = false; open.focus(); if (of) kept.mark(of, { shut: true }); }
    else if (what) run(what);
  };
  box.onsubmit = async e => {
    e.preventDefault();
    e.stopPropagation(); // the tool around it has a submit of its own
    const text = box.querySelector('textarea').value.trim();
    fieldError(box, 'askc-t', text ? '' : 'Write what should be different.');
    if (!text) return;
    const said = await run('send', text);
    if (said?.error) fieldError(box, 'askc-t', said.error); else if (said && of) kept.mark(of, { sent: true });
  };
}

// check: nothing when nobody checked it, { holds: true }, or { holds: false, why }
export const checkedChip = (check) => (!check ? chip('Not checked yet') : check.holds ? chip('Checked', 'ok') : chip(`Wrong: ${check.why}`, 'late'));
export const writtenByChip = (name) => chip(`Written by ${name}`, '', 'Edit');
