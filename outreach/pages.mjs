// outreach/pages.mjs — the pages shown without a login: signing in, setting up, and coming back from X.
import { NAME } from '../base/name.mjs';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const page = (title, form) => `<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>${title} | ${NAME}</title><style>
@font-face{font-family:'Host Grotesk';src:url(/fonts/host-grotesk-latin.woff2) format('woff2');font-weight:300 800}
@font-face{font-family:'Noto Sans Devanagari';src:url(/fonts/noto-sans-devanagari.woff2) format('woff2');font-weight:100 900;unicode-range:U+0900-097F,U+200C-200D}
:root{--board:#0c2b22;--sheet:#fff;--ink:#10201a;--soft:#5a6a63;--edge:#74857c;--act:#0c4a38;--act-ink:#fff;--late:#b4261c}
@media(prefers-color-scheme:dark){:root{color-scheme:dark;--board:#081c16;--sheet:#152b23;--ink:#eef6f1;--soft:#a3b8ae;--edge:#7f978c;--act:#8becb4;--act-ink:#0c241c;--late:#ff9d92}}
*{box-sizing:border-box}body{font:16px/1.45 'Host Grotesk','Noto Sans Devanagari','Segoe UI',system-ui,sans-serif;background:var(--board);color:var(--ink);display:grid;place-items:center;min-height:100vh;margin:0;padding:20px}
form{background:var(--sheet);border-radius:16px;padding:32px;width:min(400px,100%);display:flex;flex-direction:column;gap:16px}
h1{margin:0;font-size:28px;line-height:1.15;letter-spacing:-.03em;font-weight:600}p{margin:0;color:var(--soft)}label{font-weight:600}
input{display:block;width:100%;height:44px;margin-top:6px;background:var(--sheet);border:1.5px solid var(--edge);border-radius:10px;padding:0 12px;color:var(--ink);font:inherit}
button{background:var(--act);border:0;border-radius:10px;height:44px;color:var(--act-ink);font:inherit;font-weight:600;cursor:pointer}
:focus-visible{outline:2px solid var(--act);outline-offset:2px}.err{color:var(--late);font-weight:600}</style>${form}</html>`;
const FACE = '<svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true"><path fill="#7fe5a8" d="M24 0c18.5 0 24 5.5 24 24s-5.5 24-24 24S0 42.5 0 24 5.5 0 24 0z"/><g fill="#0c2b22"><rect x="14" y="12" width="5" height="12" rx="2.5"/><rect x="29" y="12" width="5" height="12" rx="2.5"/><path d="M14.8 29h18.400c1 0 1.700.8 1.500 1.800C33.500 36.500 29.800 39.500 24 39.500s-9.500-3-10.700-8.700c-.2-1 .5-1.800 1.500-1.800z"/></g></svg>';
const alert = (e) => e ? `<p class=err role=alert>${esc(e)}</p>` : '';

// to: the page they wanted, for after the sign-in
export const loginPage = (error, to = '/') => page('Sign in', `<form method=POST action=/api/login><input type=hidden name=to value="${esc(to)}">${FACE}<h1>${NAME}</h1>${alert(error)}
<label>Username<input name=username autocomplete=username autocapitalize=none required autofocus></label>
<label>Password<input type=password name=password autocomplete=current-password required></label>
<button>Sign in</button><p>Forgot your password? Ask the owner to set a new one.</p></form>`);

export const setupPage = (error, v = {}) => page('Set up', `<form method=POST action=/api/setup>${FACE}<h1>Set up ${NAME}</h1>
<p>Create the owner's login. The set-up code is in the black window that started the app.</p>${alert(error)}
<label>Set-up code<input name=code value="${esc(v.code)}" autocomplete=off required autofocus></label>
<label>Your name<input name=name value="${esc(v.name)}" autocomplete=name required></label>
<label>Username<input name=username value="${esc(v.username)}" autocomplete=username autocapitalize=none required></label>
<label>Password, at least 10 characters<input type=password name=password autocomplete=new-password minlength=10 required></label>
<button>Create login</button></form>`);

export const xPage = (r) => page('X', `<form><h1>${r.error ? 'Not connected' : 'Connected'}</h1>${r.error ? alert(r.error) : `<p>${esc(r.name)} is connected.</p>`}<p>You can close this tab and go back to ${NAME}.</p></form>`);
