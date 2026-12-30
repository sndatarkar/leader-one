// Prospector's words and small sums. Pure: no page, database or network, so node tests them.
export const DECISIONS = { new: 'To review', fits: 'Fits', maybe: 'Maybe', no: 'Not a fit', blocked: 'Do not contact' };
export const GROUPS = { A: 'Takes payment by hand', B: 'Established expert', C: 'Happy with Calendly', D: 'Sells more than sessions' };
export const CHECKS = { waiting: 'Waiting to be checked', done: 'Checked', by_hand: 'Check by hand' };
export const SIGNS = { calendly: 'Uses Calendly', price: 'Prices in rupees', india: 'In India', payment: 'How clients pay', people: 'One person or a team' };
export const LABELS = { interested: 'Interested', later: 'Not now', no: 'Not interested', stop: 'Asked to stop', auto: 'Automatic reply' };
export const DETAILS = [['first_name', 'First name', 'Asha', 60], ['service', 'What they sell', 'career coaching', 120], ['price', 'Price', '₹1,500', 40], ['payment_step', 'What clients do to pay', 'they pay by UPI and send you a screenshot', 200]];
const STEPS = { write: 'Write it', draft: 'Finish the draft', approved: 'Copy and send it', replied: 'They replied', done: 'All emails sent', expired: 'Details deleted after six months', answer: 'Answer their reply', queued: 'Waiting to be sent', unsure: 'Check whether it was sent', bounced: 'The address does not work' };

export const num = n => Number(n || 0).toLocaleString('en-IN');
export const many = (n, one, more = one + 's') => `${num(n)} ${n === 1 ? one : more}`;

export const signsLine = r => (r.check_status === 'done' ? (r.signs === 3 ? 'Looks like a fit' : `${Number(r.signs)} of 3 signs found`)
  : r.check_status === 'waiting' && ['no', 'blocked'].includes(r.decision) ? 'Not checked' : CHECKS[r.check_status] ?? 'Not checked');
export const rowLine = r => [DECISIONS[r.decision], r.group && `Group ${r.group}`, r.city, signsLine(r)].filter(Boolean).join(', ');
export const siteJob = r => ({ id: 'site-' + r.id, tool: 'prospector', group: 'new', title: r.website, mark: r.check_status === 'done' ? `${Number(r.signs)}/3` : '', line: signsLine(r) });
export const stepWords = (r, day) => (r.state === 'wait' ? `Due ${day(r.due_at)}` : r.state === 'halted' ? r.why || 'No more emails go out' : STEPS[r.state] ?? r.state);

// the one line about sending. m: the answer of /mail
export function mailLine(m) {
  if (!m.ready) return 'No mailbox yet. Copy each email and send it yourself.';
  if (m.paused) return `Sending is paused. ${m.pausedReason || ''}`.trim();
  return m.live ? `Real sending is on, from ${m.address}` : `Test mode: emails from ${m.address} go only to ${m.testAddress || 'you, once you add a test address in Settings'}`;
}

// The one green button of a person's page
export function greenOne(d) {
  if (d.decision !== 'fits') return d.decision === 'blocked' ? '' : 'fits';
  const state = d.sequence.state, open = d.emails.find(e => e.id === d.sequence.open_id);
  if (state === 'halted') return '';
  if (d.mail.ready && d.replies.some(r => !r.handled_at && !['auto', 'stop'].includes(r.label) && !!r.test !== d.mail.live)) return 'answer';
  if (!d.contact) return 'find';
  if (state === 'bounced') return 'find';
  if (['replied', 'expired', 'done'].includes(state)) return '';
  if (!open) return 'draft';
  if (open.status === 'draft') return 'approve';
  if (open.going?.state === 'unsure') return 'settle';
  if (['queued', 'sending'].includes(open.going?.state)) return '';
  if (open.copied_at) return 'sent';
  return d.mail.ready ? 'send' : 'copy';
}

// ---------- bringing a list ----------
export const COLS = [['site', 'Website address', 'Source url, or Domain'], ['target', 'Page they link to', 'Target url'], ['anchor', 'Link text', 'Anchor'], ['country', 'Country', ''], ['seen', 'Last seen', ''], ['status', 'Decision', 'Status'], ['note', 'Reason', 'What we found, or Why not'], ['group', 'Group', 'Likely group']];
const NAMES = { site: /^(source|referring page) ?(url|page)?$|^((referring|root) )?domain$|^website( address| url)?$/, target: /^target (url|page)$/, anchor: /^anchor( text)?$/, country: /^country$/, seen: /\blast seen\b/, status: /^(status|decision)$/, note: /^(what we found|why not|notes?|reason)$/, group: /^(likely )?group$/ };
export const WHY = { notBooking: "The link doesn't go to someone's own Calendly page", already: 'Already imported', dnc: 'On the do-not-contact list', platform: 'Social network or shared platform', repeated: 'Same website again in this file', invalid: 'No usable website address' };

export const visibleSheets = wb => wb.SheetNames.filter((_, i) => !wb.Workbook?.Sheets?.[i]?.Hidden);
// one sheet: its header, its rows, and which column is which
export function readGrid(all, sheet) {
  const grid = all.filter(r => r.some(c => c !== '')), head = (grid[0] || []).map(h => String(h ?? '').trim());
  const col = Object.fromEntries(Object.entries(NAMES).map(([k, re]) => [k, head.findIndex(h => re.test(h.toLowerCase()))]));
  if (col.status < 0 && /not a fit/i.test(sheet)) col.status = 'Not a fit'; // a number is a column, words are for the whole sheet
  return { head, grid: grid.slice(1), col };
}
// only the matched cells leave the page
export function importBody(grid, col) {
  return grid.map(r => {
    const o = {}, put = (k, i) => { if (i >= 0 && r[i] !== '' && r[i] !== undefined) o[k] = r[i]; }, site = col.site >= 0 ? String(r[col.site] ?? '') : '';
    if (site) o[site.includes('/') ? 'source_url' : 'domain'] = site;
    put('target_url', col.target); put('anchor', col.anchor); put('country', col.country); put('last_seen', col.seen); put('note', col.note); put('group', col.group);
    if (typeof col.status === 'string') o.status = col.status; else put('status', col.status);
    return o;
  });
}
export function example(grid, i, key) {
  const v = i >= 0 ? grid.find(r => String(r[i] ?? '') !== '')?.[i] : '';
  if (v === '' || v == null) return '';
  return 'For example: ' + (key === 'seen' && typeof v === 'number' ? new Date((v - 25569) * 864e5).toISOString().slice(0, 10) : String(v).slice(0, 90));
}
export const importLabel = r => (r.added ? `Import ${many(r.added, 'website')}` : r.blocking ? `Block ${many(r.blocking, 'website')}` : 'Nothing new to import');
