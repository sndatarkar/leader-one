// Quoter's screens: one quote on the work side, asking about it, the invoice, all quotes, and its part of Settings.
// What a person typed, chose or opened lives in S, not in the page, so drawing again never loses it.
import { amounts, LIMITS, longDay, STATES, totalWrong } from './rules.mjs';

const IST = 19_800_000, DAY = 86_400_000, API = '/api/quoter/', MB10 = 10 * 1024 * 1024;
const SKIPS = [['not wanted', 'They don\'t want one'], ['someone else', 'Someone else does it'], ['other', 'Another reason']];
const WHERE = { draft: 'Being written', asking: 'Waits for the owner', approved: 'Approved', issued: 'Not sent yet', waiting: 'On its way', sending: 'On its way', unsure: 'Please check', sent: 'Waits for an answer', 'ran out': 'Ran out', accepted: 'They said yes', declined: 'They said no', replaced: 'Replaced', skipped: 'Skipped' };
const MARK = { draft: 'Draft', asking: 'Look', approved: 'Make', issued: 'Send', waiting: 'Going', sending: 'Going', unsure: 'Check', sent: 'Sent', 'ran out': 'Ended', accepted: 'Yes', declined: 'No', replaced: 'Old', skipped: 'Closed' };
const AGAIN = ['sent', 'ran out', 'declined', 'issued'];
const PLACES = [['', 'Choose'], ...Object.values(STATES).sort().map(s => [s, s])];
const WORDS = ['discount', 'state', 'gstin', 'address', 'subject', 'body'];
const UNSURE = 'Was this email sent? Please look in the Sent folder of the mailbox';

export const S = { jobs: {}, typed: null };
const busy = new Set(); // one change for one quote at a time, also through a redraw
export const files = {
  save(href, name) { const a = document.createElement('a'); a.href = href; a.download = name; a.click(); },
  read: file => new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = fail; r.readAsDataURL(file); }),
  copy: text => navigator.clipboard.writeText(text),
};

// ---------- what is typed, and what is sent (pure) ----------
const india = t => new Date(t + IST).toISOString().slice(0, 10);
const lang = t => (/[\u0900-\u097f]/.test(t ?? '') ? ' lang="mr"' : '');
const isDraft = j => j.state === 'draft' || j.state === 'asking';
const num = s => (/^\d+$/.test(String(s).trim()) ? Number(s) : null);
const oneLine = s => String(s).replace(/\s+/g, ' ').trim();
const text = s => String(s).replace(/\r\n?/g, '\n').trim();
const gst = s => String(s).replace(/\s/g, '').toUpperCase();
const contactOf = (j, st) => j.contacts.find(c => c.id === st.contactId) ?? j.contacts[0];
const priced = (P, paise) => P.money(paise).replace(/[₹,]/g, '');

const serverOwn = (P, j) => { const l = j.lines.find(x => x.own); return l ? { name: l.name, qty: String(l.qty), price: priced(P, l.pricePaise), tax: String(l.taxRate ?? ''), sac: l.sac ?? '' } : null; };
export const ownOf = (P, j, st) => (st.own === undefined ? serverOwn(P, j) : st.own);
const halfOwn = o => !!o && (!o.name.trim() || !o.price.trim());
const lineOf = (j, id) => j.lines.find(l => l.priceId === id && !l.gone);
const tickOf = (j, st, id) => st.typed?.['on-' + id] ?? !!lineOf(j, id);
const qtyOf = (j, st, id) => st.typed?.['qty-' + id] ?? String(lineOf(j, id)?.qty ?? 1);
const word = (j, st, k) => st.typed?.[k] ?? String((k === 'state' ? j.stateName : j[k]) ?? '');

// The boxes as the server takes them. all: false leaves a half-filled line of your own as the server has it
function form(P, j, st, all) {
  let own = ownOf(P, j, st);
  if (own && !own.name.trim() && !own.price.trim()) own = null; // added and left empty
  if (!all && halfOwn(own)) own = serverOwn(P, j);
  const items = j.prices.filter(p => tickOf(j, st, p.id)).map(p => ({ priceId: p.id, qty: num(qtyOf(j, st, p.id)) }));
  if (own) items.push({ own: true, name: oneLine(own.name), qty: num(own.qty), pricePaise: P.paiseOf(own.price), taxRate: own.tax === '' ? null : Number(own.tax), sac: own.sac.trim() });
  return { items, discount: word(j, st, 'discount').trim() ? num(word(j, st, 'discount')) : 0, state: word(j, st, 'state'), gstin: gst(word(j, st, 'gstin')), address: oneLine(word(j, st, 'address')) };
}
// What "save" sends: all of it, and the subject and text only when the person changed them
export function saveBody(P, j, st, all = true) {
  const out = form(P, j, st, all);
  for (const [k, clean] of [['subject', oneLine], ['body', text]]) if (st.typed?.[k] !== undefined && clean(st.typed[k]) !== clean(j[k])) out[k] = st.typed[k];
  return out;
}
// Null when nothing typed is unsaved
export function pending(P, j, st, all = true) {
  if (!isDraft(j)) return null;
  const body = saveBody(P, j, st, all);
  return 'subject' in body || 'body' in body || JSON.stringify(form(P, j, st, all)) !== JSON.stringify(form(P, j, {}, true)) ? body : null;
}
export function pendingMail(j, st) {
  if (j.mail?.state !== 'draft') return null;
  const subject = st.mail?.subject ?? j.mail.subject, body = st.mail?.body ?? j.mail.body;
  return oneLine(subject) !== oneLine(j.mail.subject) || text(body) !== text(j.mail.body) ? { subject, body, ...(j.mail.version !== undefined && { version: st.mailBase ?? j.mail.version }) } : null;
}
// Somebody typed into the email from before, and another one stands there now. Their words stay in the box until they choose
export const mustChoose = (j, st) => !!pendingMail(j, st) && st.mailBase !== undefined && st.mailBase !== j.mail.version;
// The sums of what is in the boxes. Null while they don't make sense
export function sumsOf(P, j, st) {
  const { items, discount } = form(P, j, st, true);
  if (discount === null || discount > 100) return null;
  const lines = items.map(x => (x.own ? x : { ...x, ...j.prices.find(p => p.id === x.priceId) }));
  return lines.every(l => l.qty >= 1 && l.qty <= LIMITS.qty && l.pricePaise > 0) ? { ...amounts(lines, discount), discount } : null;
}

// ---------- Ask for changes. The same lines stand in Maker, Quoter, Reporter and Caller, because a screen may load only its own files and gets the parts from the frame ----------
const COMMENTS = '/api/base/agents/comments';
// asked: { comments: newest first, why, no }. What askHtml draws
export function askOf({ comments = [], why } = {}) {
  const c = comments[0], comment = c?.text ?? '';
  if (c?.state === 'waits') return { state: 'waiting', comment, why };
  if (c?.state === 'working') return { state: 'writing', comment };
  if (c?.state === 'written' && !c.putBack) return { state: 'again', comment, earlier: c.before };
  return {};
}
export const writing = asked => askOf(asked).state === 'writing'; // nobody types in it or approves it meanwhile
const askPart = (P, asked) => (!asked ? '' : asked.no && !['waiting', 'writing'].includes(askOf(asked).state) ? `<p class="s">${P.esc(asked.no)}</p>` : P.askHtml(askOf(asked)));
const chipsOf = (P, name, x) => [x.agent && P.writtenByChip(name), writing(x.asked) ? P.chip('Being written again', '', 'Time') : x.check !== undefined && P.checkedChip(x.check)].filter(Boolean).join(' ');
// d(): { ref, asked } of what the agent can write again, or null. save(): what was typed goes first, so the agent starts from it. Resolves to the mistake, or ''.
// renew(said): other words may stand there now. redraw(): only the comment is different
function asking(el, ctx, tool, { d, save = async () => '', renew, redraw }) {
  const P = ctx.parts, mine = el.asking = {}, act = what => ctx.act(`${COMMENTS}/${d().asked.comments[0]?.id}/${what}`);
  const on = () => {
    if (!d()?.asked) return;
    P.askOn(el, { key: `${tool} ${d().ref}`,
      send: async text => { const error = await save(); return error ? { error } : ctx.act(COMMENTS, { tool, ref: d().ref, text }); },
      back: () => act('back'),
      stop: () => act('back'), // what the run saves after this is refused
      earlier: async () => { const error = await save(); return error ? P.toast(error) : act('earlier'); },
    });
    // the last buttons stay in view and would lie over the new box
    el.querySelector('.askc')?.addEventListener?.('click', e => { if (e.target.closest('[data-ask="open"]')) el.querySelector('.askc form')?.scrollIntoView({ block: 'center' }); });
  };
  // A drawing takes the box away, so what somebody is asking for goes into the new one
  const hold = () => {
    const text = el.querySelector('#askc-t')?.value;
    return () => {
      on();
      if (!text || writing(d()?.asked)) return;
      el.querySelector('[data-ask="open"]')?.click();
      const box = el.querySelector('#askc-t');
      if (box) box.value = text;
    };
  };
  // While a comment waits or is worked on, the page looks by itself what became of it. It asks for the comment and not for the whole job, because opening that is counted
  const watch = () => {
    if (!['waiting', 'writing'].includes(askOf(d()?.asked ?? undefined).state)) return;
    setTimeout(async () => {
      const here = () => el.isConnected && el.asking === mine && d()?.asked;
      if (!here()) return;
      const x = d(), r = await ctx.api(`${COMMENTS}?tool=${tool}&ref=${encodeURIComponent(x.ref)}`);
      if (!here()) return;
      const was = askOf(x.asked);
      if (!r.error) { r.no = x.asked.no; if (r.why !== null && r.no) r.why = r.no; }
      const now = r.error ? was : askOf(r);
      if (now.state === 'again' || (was.state === 'writing' && now.state !== 'writing' && now.state !== 'waiting')) await renew(now.state === 'again');
      else if (now.state !== was.state || now.comment !== was.comment || now.why !== was.why) { x.asked = r; redraw(); }
      watch();
    }, 3000);
  };
  return { hold, watch };
}

// ---------- pieces (pure) ----------
const fold = (st, id, title, inside) => `<details data-d="${id}"${st.open?.[id] ? ' open' : ''}><summary style="cursor:pointer;font-weight:600">${title}</summary><div class="po" style="margin-top:12px">${inside}</div></details>`;
const small = t => `<p class="s"><small>${t}</small></p>`;
const errorLine = (P, t) => (t ? `<p class="err" role="alert" tabindex="-1">${P.icon('Warning')}${P.esc(t)}</p>` : '');
const boxError = (id) => `<p class="err" id="qt-${id}-e" role="alert" hidden></p>`;
// The mistake stands beside its box
function mark(P, st, html) {
  if (!st.box || !st.error) return html;
  return html.replace(`id="qt-${st.box}-e" role="alert" hidden>`, `id="qt-${st.box}-e" role="alert">${P.icon('Warning')}${P.esc(st.error)}`).replace(` id="qt-${st.box}" name=`, ` aria-invalid="true" id="qt-${st.box}" name=`);
}
// A mistake without a box on this page stands above the buttons
const footError = (P, st, rest) => errorLine(P, st.box && rest.includes(`id="qt-${st.box}-e"`) ? '' : st.error);
const part = (key, inside) => `<div id="qt-p-${key}" style="display:contents">${inside}</div>`;

export function sumsHtml(P, a, validUntil, dim) {
  const { esc, money } = P, cell = (t, more = '') => `<td class="n r" style="min-width:0;padding:8px 4px"${more}>${t}</td>`, name = 'style="min-width:0;padding:8px 4px;overflow-wrap:anywhere;text-align:left"';
  const total = (label, sum, b = t => t) => `<tr><td colspan="3" ${name}>${b(label)}</td>${cell(b(sum))}</tr>`;
  return `<div${dim ? ' style="opacity:.5"' : ''}><table class="dt"><thead><tr>${['Item', 'How many', 'Price', 'Sum'].map((t, i) => `<th scope="col" ${i ? 'class="r" style="padding:8px 4px"' : name}>${t}</th>`).join('')}</tr></thead><tbody>${a.lines.map(l => `<tr><td ${name}${lang(l.name)}>${esc(l.name)}</td>${cell(Number(l.qty))}${cell(money(l.pricePaise))}${cell(money(l.fullPaise))}</tr>`).join('')}${a.discountPaise ? total(`Discount ${Number(a.discount)}%`, `-${money(a.discountPaise)}`) : ''}${total('Before GST', money(a.netPaise), t => `<b>${t}</b>`)}</tbody></table></div><p class="s">GST is added in Papertrail.</p><p class="s">Valid until ${esc(longDay(validUntil))}.</p>`;
}
const readSums = (P, j) => sumsHtml(P, j, j.validUntil);

// What the agent chose for this quote. The server forgets it at the next save of a person
const chosenOf = (j, id) => j.chosen?.items.find(x => x.id === id);
function chosenHtml(P, j) {
  const c = j.chosen, missing = c?.missing.join(', ');
  return (c?.items.length ? P.msg('info', j.chosenBy ? "Chosen by Quoter's agent" : 'Chosen by the agent', 'The reason stands under each item.') : '')
    // not P.msg: what is missing may be Marathi, and the title is not
    + (missing ? `<div class="msg warn">${P.icon('Warning')}<div class="g"><b>Missing from this quote</b><span${lang(missing)}>${P.esc(missing)}</span></div></div>` : '')
    + (j.gstProblem ? P.msg('warn', 'Check their GST number', j.gstProblem) : '') + (j.addressProblem ? P.msg('warn', 'Check their address', j.addressProblem) : '');
}
// Pulled up to its own item, over the empty line for a mistake in "How many"
const whyHtml = (P, x) => `<p class="s" style="overflow-wrap:anywhere;margin:-16px 0 ${x.check ? 0 : 8}px"${lang(x.because)}>Because: “${P.esc(x.because)}”</p>${x.check ? `<div class="fl" style="margin-bottom:8px">${P.chip('Check the number', 'warn', 'Warning')}</div>` : ''}`;

function rowHtml(P, j, st, p) {
  const on = tickOf(j, st, p.id), name = `${p.name}, ${P.money(p.pricePaise)}`, why = on ? chosenOf(j, p.id) : null;
  return `<div class="fl"><label class="ck" style="flex:1 1 200px;min-width:0"><input type="checkbox" id="qt-on-${P.esc(p.id)}"${on ? ' checked' : ''}><span${lang(p.name)}>${P.esc(name)}</span></label>${on ? P.field({ id: 'qt-qty-' + p.id, label: 'How many', value: qtyOf(j, st, p.id), more: `inputmode="numeric" maxlength="2" style="width:90px" aria-label="How many of ${P.esc(p.name)}${why?.check ? '. Check the number' : ''}"` }) : ''}</div>${why ? whyHtml(P, why) : ''}`;
}
function ownHtml(P, j, st) {
  const o = ownOf(P, j, st), { esc, field, btn } = P;
  const qty = () => field({ id: 'qt-own-qty', label: 'How many', value: o.qty, more: 'inputmode="numeric" maxlength="2"' });
  if (!j.may.ownLine) return o ? `<div data-g="own"><p${lang(o.name)}>${esc(`${o.name}, ${P.money(P.paiseOf(o.price) ?? 0)}`)}</p>${qty()}${boxError('own-name')}</div>` : '';
  if (!o) return `<div class="fl">${btn('Add your own line', { a: 'addown' })}</div>`;
  return `<div class="po" data-g="own">${field({ id: 'qt-own-name', label: 'What is it', value: o.name, more: `maxlength="${LIMITS.name}"${lang(o.name)}` })}<div class="fr">${qty()}${field({ id: 'qt-own-price', label: 'Price before GST', value: o.price, more: 'inputmode="decimal"' })}${field({ id: 'qt-own-tax', label: 'GST', value: o.tax, options: [['', 'Choose'], ...j.taxes.map(t => [t, `${t}%`])] })}${field({ id: 'qt-own-sac', label: 'SAC code', value: o.sac, more: 'inputmode="numeric" maxlength="8"' })}</div><div class="fl">${btn('Take it out', { a: 'takeown', more: 'aria-label="Take out your own line"' })}</div></div>`;
}
// The one main button: Save while something typed isn't saved. It is drawn by itself, so the others stay under the pointer
export function goHtml(P, j, st) {
  if (pending(P, j, st)) return P.btn('Save', { a: 'save', kind: 'go' });
  const off = j.problem ? 'disabled aria-describedby="qt-problem"' : '';
  if (j.may.approve) return P.btn('Approve', { a: 'approve', kind: 'go', more: off });
  return j.state === 'asking' ? '<p role="status">The owner sees it in Today.</p>' : P.btn('Ask for approval', { a: 'ask', kind: 'go', more: off });
}
function draftParts(P, j, st) {
  const { field } = P, a = sumsOf(P, j, st);
  if (a) st.sums = a;
  const last = st.sums ?? j; // the last sums that made sense
  const box = (k, label, o = {}) => field({ id: 'qt-' + k, label, value: word(j, st, k), ...o });
  return {
    chosen: chosenHtml(P, j),
    ...Object.fromEntries(j.prices.map(p => ['row-' + p.id, rowHtml(P, j, st, p)])),
    own: ownHtml(P, j, st),
    discount: box('discount', 'Discount, in %', { more: 'inputmode="numeric" maxlength="3"' }),
    state: box('state', 'Where is the customer?', { options: PLACES }),
    gstin: box('gstin', 'GST number, if they have one', { more: 'maxlength="20" autocomplete="off"' }),
    address: box('address', 'Billing address', { type: 'textarea', more: `rows="3" maxlength="${LIMITS.address}"${lang(word(j, st, 'address'))}` }),
    sums: sumsHtml(P, last, j.validUntil, !a),
    subject: box('subject', 'Subject', { more: `maxlength="${LIMITS.subject}"${lang(word(j, st, 'subject'))}` }),
    body: box('body', 'Email', { type: 'textarea', more: `rows="8" maxlength="${LIMITS.body}"${lang(word(j, st, 'body'))}` }),
    go: goHtml(P, j, st),
    problem: j.problem && !pending(P, j, st) && !(j.state === 'asking' && !j.may.approve) ? `<p class="s" id="qt-problem">${P.esc(j.problem.error)}</p>` : '',
  };
}

function headHtml(P, j, title) {
  const { esc } = P;
  return `<h2 tabindex="-1"${lang(j.customer.name)}>${esc(title)}</h2><p>${esc(j.brand.name)}. <a class="lnk" href="/customers/${encodeURIComponent(j.customer.id)}">Open customer</a></p>`
    + [j.step?.line, j.step?.note].filter(Boolean).map(x => `<p class="s">${esc(x)}</p>`).join('');
}
function laterForm(P, st, now) {
  const first = india(now + DAY);
  return `<h3>Move to when?</h3><form novalidate class="f" data-f="later"><div class="fr">${P.field({ id: 'wd', label: 'Day', type: 'date', value: st.date ?? first, more: `min="${first}"` })}${P.field({ id: 'wt', label: 'Time, if it matters', type: 'time', value: st.time })}</div><div class="fl">${P.btn('Move', {})}${P.btn('Do not move', { a: 'back' })}</div></form>`;
}
const later = P => P.btn('Move to later', { a: 'later' });
const acts = inside => `<div class="acts">${inside}</div>`;
const toHtml = (P, j, st) => (j.contacts.length > 1 ? P.field({ id: 'qt-to', label: 'To', value: contactOf(j, st).id, options: j.contacts.map(x => [x.id, [x.person, x.value].filter(Boolean).join(', ')]) })
  : j.contacts.length ? `<p>To ${P.esc(contactOf(j, st).value)}</p>` : '');

function draftHtml(P, j, st, env) {
  const { esc, btn } = P, all = draftParts(P, j, st), put = k => part(k, all[k]);
  let h = headHtml(P, j, `Quote for ${j.customer.name}`);
  if (j.replaces) h += `<p class="s">This replaces quote ${esc(j.replaces)}.</p>`;
  if (j.lookFirst) h += P.msg('warn', 'This came back with an old copy', 'It may have left already. Look in Papertrail and in the Sent folder of the mailbox before you approve it again.');
  if (j.error) h += P.msg('late', `It did not go: ${j.error}`, '');
  h += `<form novalidate class="po" data-f="words" style="margin-top:18px"><h3>Items</h3>${put('chosen')}`;
  h += j.lines.filter(l => l.gone).map(l => `<div class="msg warn">${P.icon('Warning')}<div class="g">${esc(`${l.name} isn't in the price list any more`)}</div>${btn('Take it out', { a: 'takegone', more: `aria-label="Take out ${esc(l.name)}"` })}</div>`).join('');
  if (j.noPrices) h += `<p>There is no price list yet.</p>${j.may.approve ? `<div class="fl">${btn('Add prices', { href: '/settings/brands' })}</div>` : '<p class="s">Ask the owner to add prices.</p>'}`;
  h += j.prices.map(p => put('row-' + p.id)).join('') + put('own') + boxError('items');
  h += put('discount') + put('state') + put('gstin') + put('address') + put('sums');
  if (j.terms) h += fold(st, 'terms', 'The terms', `<p style="white-space:pre-line"${lang(j.terms)}>${esc(j.terms)}</p>${j.may.approve ? '<p><a class="lnk" href="/settings/quoter">Change them in Settings</a></p>' : ''}`);
  h += j.byHand ? `<p>${esc(j.why)}</p>` : fold(st, 'email', 'The email', toHtml(P, j, st) + put('subject') + put('body'));
  if (j.test && !j.byHand) h += P.msg('info', 'Test mode: this comes to you, not to the customer.', '');
  h += '</form>';
  const note = st.panel === 'later' ? laterForm(P, st, env.now) : small(j.may.approve ? 'It gets its number after you approve it.' : 'The owner approves quotes.');
  return h + part('error', footError(P, st, h)) + part('problem', all.problem) + `<div class="acts stay"><span id="qt-p-go" style="display:contents">${all.go}</span>${btn('Skip', { a: 'skip' })}${later(P)}</div>${note}`;
}

function approvedHtml(P, j, st) {
  const { esc, btn, field } = P;
  const h = headHtml(P, j, `Quote for ${j.customer.name}`);
  if (!j.may.approve) return `${h}<p>The owner makes it in Papertrail.</p>${readSums(P, j)}`;
  const step = inside => `<li style="margin-bottom:16px">${inside}</li>`;
  const main = `<h3 style="margin-top:18px">Make it in Papertrail</h3><ol style="list-style:decimal;padding-left:20px">${step(`<label for="qt-text">Make a quote with this</label><textarea class="in" id="qt-text" rows="10" readonly${lang(j.text)}>\n${esc(j.text)}</textarea><div class="fl" style="margin-top:8px">${btn('Copy', { a: 'copy' })}<p class="s" id="qt-copied" role="status">${esc(st.copied ?? '')}</p></div>`)}`
    + step(field({ id: 'qt-number', label: 'The number', value: st.number, more: `maxlength="${LIMITS.number}" autocomplete="off"` }))
    + step(field({ id: 'qt-total', label: 'The total with GST', value: st.total, more: 'inputmode="decimal" autocomplete="off"' }))
    + step(`${field({ id: 'qt-pdf', label: 'The PDF', type: 'file', more: 'accept="application/pdf,.pdf"' })}<p class="s" id="qt-chosen">${st.pdf ? esc(`Chosen: ${st.pdf.name}`) : ''}</p>`)
    + `</ol>${j.byHand ? `<p>${esc(j.why)}</p>` : `<h3>Who gets it</h3>${toHtml(P, j, st)}${j.test ? P.msg('info', 'Test mode: this comes to you, not to the customer.', '') : ''}`}`;
  const go = j.byHand ? btn('I sent it myself', { a: 'numberhand', kind: 'go' }) : btn('Send the quote', { a: 'number', kind: 'go', more: 'aria-describedby="qt-will"' }) + btn('I sent it myself', { a: 'numberhand' });
  return `${h}<form novalidate class="po" data-f="number">${main}</form>${footError(P, st, main)}${j.byHand ? '' : '<p class="s" id="qt-will">It leaves by email a moment later.</p>'}${acts(go + btn('Change the quote', { a: 'takeback' }) + btn('Skip', { a: 'skip' }))}`;
}

function issuedHtml(P, j, st) {
  const { esc, btn } = P, owner = j.may.approve, can = j.file && !j.byHand && owner, pdf = j.file ? btn('Save the PDF', { a: 'pdf' }) : '';
  let h = headHtml(P, j, `Quote for ${j.customer.name}`) + `<p>Quote ${esc(j.number)} has not left yet.</p>`;
  if (j.error) h += P.msg('late', `It did not go: ${j.error}`, '');
  if (j.byHand && j.why) h += `<p>${esc(j.why)}</p>`;
  if (can) h += toHtml(P, j, st);
  h += errorLine(P, st.error);
  if (j.lookFirst && !owner) return h + acts(btn('I sent it', { a: 'sentbyhand', kind: 'go' }));
  const change = owner ? btn('Change the quote', { a: 'takeback' }) : '';
  if (j.lookFirst) return h + P.msg('warn', 'This came back with an old copy. Look in the Sent folder of the mailbox first.', '') + acts(btn('It was sent', { a: 'sentbyhand', kind: 'go' }) + (can ? btn('It was not sent, send it now', { a: 'sendlooked' }) : '') + pdf);
  return h + acts((can ? btn('Send the quote', { a: 'send', kind: 'go' }) : btn('I sent it', { a: 'sentbyhand', kind: 'go' })) + pdf + change);
}

const unsureHtml = (P) => `<p><b>${UNSURE}</b></p>${acts(P.btn('Yes', { a: 'settle', v: 'yes', kind: 'go' }) + P.btn('No', { a: 'settle', v: 'no' }))}`;
function onWayHtml(P, j, st) {
  const h = headHtml(P, j, `Quote for ${j.customer.name}`) + errorLine(P, st.error);
  if (j.state === 'unsure') return h + unsureHtml(P);
  const said = { waiting: 'Approved. It leaves within a minute or two.', sending: 'Sending now.' }[j.state] ?? WHERE[j.state] ?? '';
  return `${h}<p role="status">${P.esc(said)}</p>${j.state === 'waiting' && j.may.approve ? acts(P.btn('Stop it', { a: 'takeback' })) : ''}`;
}

function answerParts(P, j, st) {
  const m = j.mail, { field } = P;
  if (m?.state !== 'draft') return {};
  const value = k => st.mail?.[k] ?? m[k], lock = writing(m.asked), choose = !lock && mustChoose(j, st), shut = lock ? ' readonly' : '';
  return {
    claude: claudeNote(P, m),
    choose: choose ? chooser(P, m) : '',
    'mail-subject': field({ id: 'qt-mail-subject', label: 'Subject', value: value('subject'), more: `maxlength="${LIMITS.subject}"${lang(value('subject'))}${shut}` }),
    'mail-body': field({ id: 'qt-mail-body', label: 'Email', type: 'textarea', value: value('body'), more: `rows="8" maxlength="${LIMITS.body}"${lang(value('body'))}${shut}` }),
    mailgo: lock || choose ? P.btn('Approve and send', { a: 'approvemail', more: 'disabled' }) : pendingMail(j, st) ? P.btn('Save', { a: 'savemail' }) : P.btn('Approve and send', { a: 'approvemail' }),
    asked: choose ? '' : askPart(P, m.asked),
  };
}
const claudeNote = (P, m) => { const chips = chipsOf(P, 'Quoter', m); return (m.by === 'claude' && !m.agent ? '<p class="s">Claude wrote this</p>' : '') + (chips ? `<p class="fl" style="margin:0 0 12px">${chips}</p>` : ''); };
const chooser = (P, m) => `<div class="po" id="qt-choose" tabindex="-1">${P.msg('warn', 'There is a new version of this email', 'The box still has the words that you typed. Choose which text goes on.')}<div class="say"><p${lang(m.subject)}>${P.esc(m.subject)}</p><p style="white-space:pre-line"${lang(m.body)}>${P.esc(m.body)}</p></div><div class="fl">${P.btn('Use the new version', { a: 'newer' })}${P.btn('Keep my words', { a: 'mine' })}</div></div>`;
const itemsLine = j => j.lines.map(l => `${l.name} x ${l.qty}`).join(', ');
function answerHtml(P, j, st, env) {
  const { esc, btn } = P, m = j.mail, out = j.state === 'ran out';
  let h = headHtml(P, j, `Ask ${j.customer.name} about the quote`);
  h += `<p>Quote ${esc(j.number)}, ${P.money(j.totalPaise)} with GST, sent on ${esc(P.day(j.sentAt, env.now))}.</p><p${out ? ' class="lt"' : ''}>${out ? 'It ran out on' : 'Valid until'} ${esc(longDay(j.validUntil))}.</p>`;
  if (j.mailsSent.length) h += `<p class="s">Asked on ${esc(j.mailsSent.map(t => P.day(t, env.now)).join(', '))}</p>`;
  h += `<p class="s"${lang(itemsLine(j))}>${esc(itemsLine(j))}</p>${j.file ? `<div class="fl">${btn('Save the PDF', { a: 'pdf' })}</div>` : ''}`;
  h += `<h3 style="margin-top:22px">What did they say?</h3><div class="fl">${btn('They said yes', { a: 'yes', kind: 'go' })}${btn('They said no', { a: 'no' })}</div>`;
  if (m) {
    h += `<h3 style="margin-top:22px">Ask by email</h3>${part('claude', claudeNote(P, m))}${j.lookFirst ? P.msg('warn', 'This came back with an old copy', 'This email may have left already. Look in the Sent folder of the mailbox first.') : ''}${m.error ? P.msg('late', `It did not go: ${m.error}`, '') : ''}`;
    if (m.state === 'unsure') h += unsureHtml(P);
    else if (m.state !== 'draft') h += '<p role="status">On its way</p>';
    else {
      const all = answerParts(P, j, st);
      h += `<form novalidate class="po" data-f="mail">${part('choose', all.choose)}${toHtml(P, j, st)}${part('mail-subject', all['mail-subject'])}${part('mail-body', all['mail-body'])}<div class="fl">${part('mailgo', all.mailgo)}</div></form>${part('asked', all.asked)}`;
    }
  } else if (j.why) h += `<p class="s" style="margin-top:22px">${esc(j.why)}</p>`;
  return h + part('error', footError(P, st, h)) + acts(btn('Make a new version', { a: 'newversion' }) + later(P)) + (st.panel === 'later' ? laterForm(P, st, env.now) : '');
}

function invoiceHtml(P, j, st, env) {
  const { esc, btn, field } = P, i = j.invoice;
  const h = headHtml(P, j, i ? `Did ${j.customer.name} pay?` : `Make the invoice for ${j.customer.name}`) + `<p>They said yes to quote ${esc(j.number)}, ${P.money(j.totalPaise)} with GST.</p>`;
  const after = st.panel === 'later' ? laterForm(P, st, env.now) : '';
  if (i) return `${h}<p${india(env.now) > india(i.dueAt) ? ' class="lt"' : ''}>${esc(`Invoice ${i.number}, to be paid by ${P.day(i.dueAt, env.now)}`)}</p>${errorLine(P, st.error)}${acts(btn('It was paid', { a: 'paid', kind: 'go' }) + later(P))}${after}`;
  const boxes = `<form novalidate class="po" data-f="invoice">${field({ id: 'qt-number', label: 'Number of the invoice', value: st.number, more: `maxlength="${LIMITS.number}" autocomplete="off"` })}${field({ id: 'qt-due', label: 'To be paid by', type: 'date', value: st.due ?? india(env.now + 14 * DAY), more: `min="${india(env.now)}"` })}</form>`;
  return h + boxes + footError(P, st, boxes) + acts(btn('Save', { a: 'invoice', kind: 'go' }) + later(P)) + after;
}

// env: { parts, now }
export function workHtml(j, st, env) {
  const P = env.parts;
  const screen = j.kind === 'invoice' ? invoiceHtml : j.kind === 'quote_answer' ? answerHtml : isDraft(j) ? draftHtml : j.state === 'approved' ? approvedHtml : j.state === 'issued' ? issuedHtml : onWayHtml;
  return mark(P, st, screen(P, j, st, env));
}

// ---------- all quotes (pure) ----------
export function listHtml(P, rows, owner) {
  const mark = s => (!owner && ['asking', 'approved'].includes(s) ? 'Wait' : MARK[s]); // for the team these wait for the owner
  if (!rows.length) return P.empty('hello', 'No quotes yet', 'Write one from a customer\'s page.');
  return rows.map(r => `<a class="row" href="/quoter/quotes/${Number(r.id)}">${mark(r.state) ? `<span class="mk">${mark(r.state)}</span>` : ''}<span class="g"><b class="cut"${lang(r.name)}>${P.esc(r.name)}</b><span class="s">${P.esc(`${r.number ?? 'No number yet'}. ${r.totalPaise ? `${P.money(r.totalPaise)} with GST` : `${P.money(r.netPaise)} before GST`}. ${WHERE[r.state] ?? r.state}`)}</span></span><time class="n">${P.esc(P.day(r.at))}</time>${P.icon('Next')}</a>`).join('');
}
export function quoteHtml(P, j) {
  const { esc, btn, day } = P;
  const answer = j.answer ? `<p>${j.answer === 'yes' ? 'They said yes' : 'They said no'} on ${esc(day(j.answeredAt))}.</p>${j.whyNot ? `<p class="s"${lang(j.whyNot)}>${esc(j.whyNot)}</p>` : ''}` : '';
  return `<h2 tabindex="-1"${lang(j.customer.name)}>${esc(`${j.number ? `Quote ${j.number}` : 'Quote'} for ${j.customer.name}`)}</h2><p>${esc(j.brand.name)}. ${esc(WHERE[j.state] ?? j.state)}. <a class="lnk" href="/customers/${encodeURIComponent(j.customer.id)}">Open customer</a></p>`
    + `${j.totalPaise ? `<p><b>${P.money(j.totalPaise)} with GST</b></p>` : ''}${j.sentAt ? `<p class="s">Sent on ${esc(day(j.sentAt))}.</p>` : ''}${j.chosen?.items.length ? '<p class="s">Chosen by the agent</p>' : ''}${readSums(P, j)}${answer}`
    + acts((j.file ? btn('Save the PDF', { a: 'pdf' }) : '') + (AGAIN.includes(j.state) ? btn('Make a new version', { a: 'newversion' }) : ''));
}

// ---------- settings (pure) ----------
export function settingsValues(s, typed) {
  return { days: typed?.days ?? String(s.days), asks: typed?.asks ?? s.asks.join(', '), before: typed?.before ?? String(s.before), brands: s.brands.map(b => ({ ...b, terms: typed?.['terms-' + b.id] ?? b.terms })) };
}
const whole = t => (String(t).trim() ? Number(t) : null);
export const settingsBody = v => ({ days: whole(v.days), asks: v.asks.split(/[,\s]+/).filter(Boolean).map(Number), before: whole(v.before), brands: v.brands.map(b => ({ id: b.id, terms: b.terms })) });
export function settingsHtml(P, s, typed) {
  const v = settingsValues(s, typed), n = 'inputmode="numeric"';
  return `<form novalidate>${P.field({ id: 'qt-days', label: 'A quote is valid for, in days', value: v.days, more: n })}${P.field({ id: 'qt-asks', label: 'Ask on these days after it left', value: v.asks })}${P.field({ id: 'qt-before', label: 'And this many days before it runs out', value: v.before, more: n })}`
    + v.brands.map(b => P.field({ id: `qt-terms-${Number(b.id)}`, label: `Terms for ${b.name}`, type: 'textarea', value: b.terms, more: `rows="4" maxlength="${LIMITS.terms}"${lang(b.terms)}` })).join('')
    + `<p>Prices are in <a class="lnk" href="/settings/brands">Brands</a></p><p class="err" data-wrong role="alert" hidden></p>${P.btn('Save', { kind: 'go' })}</form>`;
}

// ---------- one job: drawing and doing ----------
async function savePdf(P, ctx, id) {
  const r = await ctx.api(`${API}quotes/${encodeURIComponent(id)}/pdf`);
  if (r.error) return P.toast(r.error);
  files.save(r.src, r.name);
}

export async function work(el, job, ctx) {
  el.dataset.kept = ''; // what was typed lives in S, so the list may be drawn again each minute
  const P = ctx.parts, n = String(job.id).replace(/^step-/, ''), jobUrl = `${API}jobs/${encodeURIComponent(n)}`;
  const stop = P.waiting(el);
  let j = await ctx.api(jobUrl);
  stop();
  if (!el.isConnected) return;
  if (j.error && !j.id) {
    el.innerHTML = P.wrong(j.error);
    el.onclick = e => { if (e.target.closest('[data-a="again"]')) work(el, job, ctx); };
    return;
  }
  const st = S.jobs[job.id] ??= {};
  st.open ??= {};
  const url = () => `${API}quotes/${encodeURIComponent(j.id)}`;
  const focus = sel => { const x = el.querySelector(sel); x?.focus(); return x; };
  const focusError = () => focus(st.box === 'items' ? '[id^="qt-on-"]' : `#qt-${st.box}`) ?? focus('.err[tabindex]');
  const active = () => (typeof document === 'undefined' ? null : document.activeElement);
  const keyOf = a => (!a ? '' : a.id ? '#' + a.id : a.dataset?.a ? `[data-a="${a.dataset.a}"]${a.dataset.v === undefined ? '' : `[data-v="${a.dataset.v}"]`}` : a.dataset?.ask ? `[data-ask="${a.dataset.ask}"]` : '');
  // the cursor goes back to where it was, in the same box
  const keep = (a, other) => {
    const key = keyOf(a), from = a.selectionStart, to = a.selectionEnd;
    return () => { const x = (key && focus(key)) || focus(other); if (x && typeof from === 'number' && x.value === a.value) x.setSelectionRange(from, to); };
  };
  // what each changing part shows now, so it is only touched when it differs
  let shown = {};
  const parts = () => {
    const all = j.kind === 'quote_answer' ? answerParts(P, j, st) : j.kind === 'quote' && isDraft(j) ? draftParts(P, j, st) : {};
    for (const k of Object.keys(all)) all[k] = mark(P, st, all[k]);
    if ('go' in all || 'mailgo' in all) all.error = footError(P, st, Object.values(all).join('') + boxError('items'));
    return all;
  };
  // the number, the total and the PDF belong to the quote as it was approved. After a change they are asked for again
  const fits = () => { if (j.kind !== 'quote' || st.madeFrom === j.seen) return; for (const k of ['number', 'total', 'pdf', 'copied']) delete st[k]; st.madeFrom = j.seen; };
  const draw = () => {
    fits();
    const a = active(), back = a && el.contains?.(a) ? keep(a, 'h2') : null, again = ask.hold();
    el.innerHTML = workHtml(j, st, { parts: P, now: Date.now() });
    shown = parts();
    again(); back?.();
  };
  // only what is different is drawn again, so typing goes on in the other boxes
  const paint = () => {
    const a = active();
    for (const [id, html] of Object.entries(parts())) {
      const box = shown[id] === html ? null : el.querySelector('#qt-p-' + id);
      if (!box) continue;
      const back = a && box.contains?.(a) ? keep(a, id === 'asked' ? '.askc button, .askc summary' : '.acts .btn') : null, again = id === 'asked' ? ask.hold() : null;
      box.innerHTML = shown[id] = html;
      again?.(); back?.();
    }
  };
  // what a person typed is in its box already
  const inBoxes = () => { for (const [id, html] of Object.entries(parts())) if (!['go', 'problem', 'sums', 'mailgo', 'claude', 'choose', 'asked'].includes(id)) shown[id] = html; };
  const shape = () => JSON.stringify([j.kind, j.state, j.byHand, j.terms, j.test, j.prices?.map(p => p.id), j.lines.filter(l => l.gone).map(l => l.priceId), j.mail?.state]);

  const refused = r => {
    st.error = r.error; st.box = r.box;
    if (r.box === 'subject' || r.box === 'body') st.open.email = true;
    if (el.isConnected) draw();
    return r.error;
  };
  // the answer to a save: what was typed and is saved now is forgotten
  const took = (r, was) => {
    j = { ...j, ...r, step: j.step, kind: j.kind };
    st.error = st.box = '';
    if (el.isConnected) (shape() === was ? paint : draw)();
  };
  // saves what is typed, one after the other. Resolves to the mistake, or ''
  function save(all = true, force = false) {
    st.chain = (st.chain ?? Promise.resolve()).then(async () => {
      const body = pending(P, j, st, all) ?? (force ? saveBody(P, j, st, all) : null);
      if (!body) return '';
      const typed = { ...st.typed }, own = JSON.stringify(st.own), whole = all || !halfOwn(st.own);
      const r = await ctx.api(url(), body);
      if (!r.ok) {
        st.error = r.error; st.box = r.box;
        if (r.box === 'subject' || r.box === 'body') st.open.email = true;
        if (el.isConnected) paint();
        return r.error;
      }
      const was = shape();
      for (const k of Object.keys(typed)) if (st.typed?.[k] === typed[k]) delete st.typed[k];
      if (whole && JSON.stringify(st.own) === own) delete st.own;
      took(r, was);
      return '';
    });
    return st.chain;
  }
  function saveMail() {
    st.chain = (st.chain ?? Promise.resolve()).then(async () => {
      const body = pendingMail(j, st);
      if (!body || writing(j.mail.asked) || mustChoose(j, st)) return ''; // saved when the agent is done, or when they have chosen
      const typed = JSON.stringify(st.mail);
      const r = await ctx.api(`${url()}/mail`, body);
      if (r.newer) { await renew(); return r.error; }
      if (!r.ok) { st.error = r.error; st.box = r.box && 'mail-' + r.box; if (el.isConnected) paint(); return r.error; }
      const was = shape();
      if (JSON.stringify(st.mail) === typed) { delete st.mail; delete st.mailBase; } else st.mailBase = r.mail?.version; // what they typed since goes on from their own save
      took(r, was);
      return '';
    });
    return st.chain;
  }
  // Another email stands there now. What somebody typed stays in the box, and they choose
  async function renew(again) {
    const now = await ctx.api(jobUrl);
    if (!el.isConnected) return;
    if (now.error && !now.id) return pendingMail(j, st) ? refused(now) : ctx.refresh();
    j = now; st.error = st.box = '';
    const choose = mustChoose(j, st);
    if (choose || again) P.toast(choose ? 'There is a new version. Your words are still in the box' : 'The email was written again');
    draw();
    if (choose) focus('#qt-choose'); else if (pendingMail(j, st) && !writing(j.mail?.asked)) saveMail(); // the run left the text as it was
  }
  const ask = asking(el, ctx, 'quoter', { d: () => (j.mail?.asked ? Object.assign(j.mail, { ref: `m${j.mail.id}` }) : null), save: () => saveMail(), renew, redraw: paint });
  // an action that moves the quote on. What it used is forgotten before the call, because the page is drawn again before the answer
  async function send(path, body, used = []) {
    if (busy.has(job.id)) return {};
    busy.add(job.id);
    const before = Object.fromEntries(['panel', ...used].map(k => [k, st[k]]));
    for (const k of Object.keys(before)) delete st[k];
    st.error = st.box = '';
    let r;
    try { r = await ctx.act(path, body); } finally { busy.delete(job.id); }
    if (!r.error) return r;
    Object.assign(st, before);
    if (!el.isConnected) return r;
    const now = await ctx.api(jobUrl); // it may have changed since it was drawn
    if (!el.isConnected) return r;
    if (!now.error || now.id) j = now;
    refused(r); focusError();
    return r;
  }
  const wrong = (box, error) => { refused({ box, error }); focusError(); };
  async function number(byHand) {
    await st.reading;
    const given = (st.number ?? '').trim(), totalPaise = P.paiseOf(st.total), bad = totalWrong(totalPaise, j.netPaise);
    if (!given) return wrong('number', 'Type the number that Papertrail gave.');
    if (bad) return wrong('total', bad);
    if (!byHand && !st.pdf) return wrong('pdf', 'Choose the PDF from Papertrail.');
    return send(`${url()}/number`, { seen: j.seen, number: given, totalPaise, ...(st.pdf && { pdf: st.pdf.data }), ...(byHand ? { byHand: true } : { contactId: contactOf(j, st)?.id }) }, ['number', 'total', 'pdf', 'copied']);
  }
  async function copy() {
    try { await files.copy(j.text); st.copied = 'Copied'; } catch { st.copied = 'Press Ctrl + C to copy'; el.querySelector('#qt-text')?.select(); }
    const line = el.querySelector('#qt-copied');
    if (line) line.textContent = st.copied;
  }
  const panel = (name, sel) => { st.panel = name; st.error = st.box = ''; draw(); focus(sel); };
  const newVersion = async () => { const r = await send(`${url()}/new-version`, {}); if (r.job) ctx.go('quoter/' + r.job); };

  el.onclick = async e => {
    const t = e.target.closest('[data-a]');
    if (!t || t.disabled) return;
    const { a, v } = t.dataset;
    if (e.detail > 1 && ['approve', 'ask', 'approvemail'].includes(a)) return; // the second click of a double click on Save
    if (a === 'save') {
      const error = await save();
      if (!el.isConnected) return;
      return error ? focusError() : focus('[data-a="approve"]') ?? focus('[data-a="ask"]') ?? focus('h2');
    }
    if (a === 'approve' || a === 'ask') {
      await st.chain;
      if (pending(P, j, st)) return save(); // never a yes to words that are not saved
      return send(`${url()}/${a}`, { seen: j.seen });
    }
    if (a === 'addown') { st.own = { name: '', qty: '1', price: '', tax: '', sac: '' }; paint(); return focus('#qt-own-name'); }
    if (a === 'takeown') { st.own = null; paint(); focus('[data-a="addown"]'); return save(false); }
    if (a === 'takegone') return save(false, true);
    if (a === 'skip') return P.ask({
      title: 'Why skip this one?', yes: 'Skip',
      body: SKIPS.map(([val, words], i) => `<label class="ck"><input type="radio" name="why" value="${val}"${i ? '' : ' checked'}><span>${P.esc(words)}</span></label>`).join(''),
      onYes: async f => (await send(`${url()}/skip`, { reason: f.querySelector('[name="why"]:checked').value })).error,
    });
    if (a === 'later') return panel('later', '#wd');
    if (a === 'back') return panel('', '[data-a="later"]');
    if (a === 'copy') return copy();
    if (a === 'number' || a === 'numberhand') return number(a === 'numberhand');
    if (a === 'takeback') return send(`${url()}/take-back`, {});
    if (a === 'pdf') return savePdf(P, ctx, j.id);
    if (a === 'send' || a === 'sendlooked') return send(`${url()}/send`, { contactId: contactOf(j, st)?.id, ...(a === 'sendlooked' && { looked: true }) });
    if (a === 'sentbyhand') return send(`${url()}/sent-by-hand`, {});
    if (a === 'settle') return send(`${url()}/settle`, { sent: v === 'yes' });
    if (a === 'yes') return send(`${url()}/answer`, { answer: 'yes' });
    if (a === 'no') return P.ask({
      title: 'They said no', yes: 'Save',
      body: P.field({ id: 'qt-why', label: 'Why? You can leave this empty', more: `maxlength="${LIMITS.reason}"` }),
      onYes: async f => (await send(`${url()}/answer`, { answer: 'no', why: f.querySelector('#qt-why').value })).error,
    });
    if (a === 'savemail') { const error = await saveMail(); return error ? focusError() : focus('[data-a="approvemail"]'); }
    if (a === 'newer') { delete st.mail; delete st.mailBase; draw(); return focus('#qt-mail-body'); }
    if (a === 'mine') { st.mailBase = j.mail.version; draw(); focus('#qt-mail-body'); return saveMail(); }
    if (a === 'approvemail') {
      await st.chain;
      if (pendingMail(j, st)) return saveMail();
      return send(`${url()}/mail/approve`, { subject: j.mail.subject, body: j.mail.body, contactId: contactOf(j, st)?.id }, ['mail', 'mailBase']);
    }
    if (a === 'newversion') return newVersion();
    if (a === 'invoice') return send(`${url()}/invoice`, { number: (st.number ?? '').trim(), dueAt: P.toTime(st.due ?? india(Date.now() + 14 * DAY), '00:00') }, ['number', 'due']);
    if (a === 'paid') return send(`${url()}/paid`, {});
  };
  function choosePdf(file) {
    if (!file) return;
    st.pdf = null;
    if (file.size > MB10) return wrong('pdf', 'This PDF is larger than 10 MB.');
    if (st.box === 'pdf') { st.error = st.box = ''; P.fieldError(el, 'qt-pdf', ''); }
    return (st.reading = files.read(file).then(data => {
      st.pdf = { name: file.name, data };
      const line = el.querySelector('#qt-chosen');
      if (line) line.textContent = `Chosen: ${file.name}`;
    }, () => wrong('pdf', 'This PDF could not be read. Choose it again.')));
  }
  el.oninput = el.onchange = e => {
    const { id = '', value, checked } = e.target, k = id.slice(3);
    if (id === 'wd') return void (st.date = value);
    if (id === 'wt') return void (st.time = value);
    if (id === 'qt-to') return void (st.contactId = Number(value));
    if (id === 'qt-pdf') return choosePdf(e.target.files?.[0]);
    if (id === 'qt-number') return void (st.number = value);
    if (id === 'qt-total') return void (st.total = value);
    if (id === 'qt-due') return void (st.due = value);
    const own = k.match(/^own-(name|qty|price|tax|sac)$/);
    if (k.startsWith('on-')) {
      if (tickOf(j, st, k.slice(3)) === checked) return;
      (st.typed ??= {})[k] = checked;
      return paint();
    }
    if (own) st.own = { ...ownOf(P, j, st), [own[1]]: value };
    else if (k.startsWith('qty-') || WORDS.includes(k)) (st.typed ??= {})[k] = value;
    else if (k === 'mail-subject' || k === 'mail-body') { if (!st.mail) st.mailBase = j.mail?.version; (st.mail ??= {})[k.slice(5)] = value; }
    else return;
    inBoxes(); paint();
  };
  // a box saves when it is left. The line of your own saves when all of it is left
  P.onLeave(el, e => {
    const id = e.target.id ?? '', group = x => x?.closest?.('[data-g]')?.dataset.g;
    if (!id.startsWith('qt-') || (group(e.target) && group(e.target) === group(e.relatedTarget))) return;
    if (id.startsWith('qt-mail-')) return saveMail();
    if (j.kind === 'quote' && isDraft(j)) return save(false);
  });
  el.onsubmit = e => {
    e.preventDefault();
    if (st.panel !== 'later') return;
    const date = el.querySelector('#wd').value, time = el.querySelector('#wt').value;
    const ok = date > india(Date.now());
    P.fieldError(el, 'wd', ok ? '' : 'Choose a day after today.');
    if (ok) return send(`steps/${encodeURIComponent(n)}/move`, { dueAt: P.toTime(date, time || '00:00'), when: time ? 'at' : 'day' });
  };
  // Enter in a one line box saves, as in any form
  el.onkeydown = e => {
    const { tagName, type, id = '' } = e.target;
    if (e.key !== 'Enter' || tagName !== 'INPUT' || !id.startsWith('qt-') || type === 'checkbox' || type === 'file') return;
    e.preventDefault();
    if (id.startsWith('qt-mail-')) return saveMail();
    if (j.kind === 'quote' && isDraft(j)) return save().then(error => error && focusError());
  };
  el.addEventListener?.('toggle', e => { const d = e.target.dataset?.d; if (d) st.open[d] = e.target.open; }, true);
  draw(); ask.watch();
}

// ---------- all quotes ----------
async function quotes(el, ctx, id) {
  el.dataset.kept = '';
  const P = ctx.parts, stop = P.waiting(el), r = await ctx.api(id ? `${API}quotes/${encodeURIComponent(id)}` : API + 'quotes');
  stop();
  if (!el.isConnected) return;
  const failed = r.error && !(id ? r.id : r.rows); // a quote's own "error" says its email did not go
  el.innerHTML = failed ? P.wrong(r.error) : id ? quoteHtml(P, r) : listHtml(P, r.rows, ctx.owner);
  el.onclick = async e => {
    const t = e.target.closest('[data-a]');
    if (!t || t.disabled) return;
    const { a } = t.dataset;
    if (a === 'again') return quotes(el, ctx, id);
    if (a === 'pdf') return savePdf(P, ctx, id);
    if (a === 'newversion') {
      if (busy.has('view')) return;
      busy.add('view');
      let out;
      try { out = await ctx.act(`${API}quotes/${encodeURIComponent(id)}/new-version`, {}); } finally { busy.delete('view'); }
      if (out.job) ctx.go('quoter/' + out.job);
    }
  };
}

// ---------- settings ----------
async function settings(el, ctx) {
  const P = ctx.parts, stop = P.waiting(el), s = await ctx.api(API + 'settings');
  stop();
  if (!el.isConnected) return;
  el.onclick = e => { if (e.target.closest('[data-a="again"]')) settings(el, ctx); };
  if (s.error) { el.innerHTML = P.wrong(s.error); return; }
  el.innerHTML = settingsHtml(P, s, S.typed);
  el.oninput = e => { const { id = '', value } = e.target; if (id.startsWith('qt-')) (S.typed ??= {})[id.slice(3)] = value; };
  let saving = false;
  el.onsubmit = async e => {
    e.preventDefault();
    if (saving) return;
    saving = true;
    const r = await ctx.api(API + 'settings', settingsBody(settingsValues(s, S.typed)));
    saving = false;
    const wrong = el.querySelector('[data-wrong]');
    if (wrong) wrong.hidden = true;
    for (const k of ['days', 'asks', 'before', ...s.brands.map(b => 'terms-' + b.id)]) P.fieldError(el, 'qt-' + k, '');
    if (!r.error) { S.typed = null; return P.toast(r.said ?? 'Saved'); }
    if (r.box) return P.fieldError(el, 'qt-' + r.box, r.error);
    if (wrong) { wrong.textContent = r.error; wrong.hidden = false; }
  };
}

export default {
  band: ['quote to look at', 'quotes to look at'],
  start: { name: 'Write a quote', choose: 'customer', step: 'quote' },
  views: [{ id: 'quotes', name: 'All quotes', line: 'Every quote, and what came of it', opens: true, show: quotes }],
  work,
  settings: { line: 'How long a quote is valid, and when to ask', show: settings },
};
