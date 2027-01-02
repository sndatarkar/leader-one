// What stands on a page, and what is wrong with the pages of one website. Plain functions: HTML in, facts out, findings out.
// Everything here came from a website, so it is only ever data, and every pass is linear: no page can make it slow.
import { htmlToText, smaller } from '../../base/text.mjs';
import { plainWords } from './rules.mjs';

const LINKS = 2000, IMAGES = 500, HEADS = 500, TEXT = 20_000, LONG = 2000, LITTLE = 80; // LITTLE: with less to read, a page with scripts is drawn by the browser
const SKIP = new Set(['script', 'style', 'template', 'noscript', 'svg', 'title', 'textarea', 'iframe']); // what is in them is not the page
const BLOCK = new Set(['br', 'p', 'div', 'li', 'ul', 'ol', 'tr', 'td', 'th', 'table', 'section', 'article', 'header', 'footer', 'nav', 'main', 'aside', 'blockquote', 'figure', 'option', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const KEPT = new Set(['href', 'src', 'data-src', 'alt', 'rel', 'name', 'property', 'content', 'type', 'role', 'aria-hidden', 'aria-label', 'width', 'height']);
const ATTR = /[\s/]*(?:(>)|([^\s/>][^\s/>=]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]*)))?)/y, NAME = /[a-z][^\s/>]*/y, TAG = /<(?=[a-z/!?])/gi;
// The named marks the base doesn't know: Latin-1 from its 161st letter on, in its own order, and a few more. "&amp;..." stays as it is, so nothing is read twice
const MARKS = new Map([...('iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml'.split(' ').map((n, i) => [n, String.fromCharCode(161 + i)])),
  ['ndash', '–'], ['mdash', '—'], ['hellip', '…'], ['ldquo', '“'], ['rdquo', '”'], ['trade', '™'], ['bull', '•'], ['euro', '€']]);
const decode = (s) => htmlToText(s.replace(/&([a-zA-Z]{2,6}[0-9]{0,2});/g, (all, n) => MARKS.get(n) ?? all));
// A picture that is only there to look at: it needs no text
const decoration = (a) => /^(presentation|none)$/i.test(a.role ?? '') || smaller(a['aria-hidden'] ?? '') === 'true' || (parseFloat(a.width) <= 1 && parseFloat(a.height) <= 1);
const OG = { 'og:image:url': 'og:image', 'og:image:secure_url': 'og:image', 'twitter:image:src': 'twitter:image' };
// Structured data is often still wrapped for very old browsers. The bounds keep this quick on any text
const unwrap = (s) => s.trim().replace(/^(?:\/\/\s{0,9}|\/\*\s{0,9})?(?:<!--|<!\[CDATA\[)(?:\s{0,9}\*\/)?/, '').replace(/(?:\/\/\s{0,9}|\/\*\s{0,9})?(?:-->|\]\]>)(?:\s{0,9}\*\/)?$/, '').trim();
const oneLine = (s) => s.replace(/\s+/g, ' ').trim();
// An attribute's words. A "<" in it is a letter, not a tag
const value = (v) => oneLine(v.includes('&') ? decode(v.slice(0, LONG * 2).replace(/</g, '&lt;')) : v.slice(0, LONG * 2));
const address = (v, base) => { if (!v || v.length > LONG) return null; try { const u = new URL(v, base); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; } };

export function readPage(html, url) {
  const src = String(html ?? ''), low = smaller(src), unclosed = new Set();
  const heads = [], images = [], links = [], meta = {}, data = { blocks: 0, broken: 0 };
  let text = [], size = 0, title, base, canonical, head = null, script = false, hidden = null, at = 0;
  const add = (s) => { if (size < TEXT * 5) { text.push(s); size += s.length; } if (head && head.size < 500) { const part = s.slice(0, 500); head.parts.push(part); head.size += part.length; } };
  const endHead = () => { if (head) heads.push([head.level, oneLine(decode(head.parts.join(''))) || value(head.label ?? '')]); head = null; }; // a label is the words when there are no others
  while (at < src.length) {
    TAG.lastIndex = at; const lt = TAG.exec(src)?.index ?? src.length;
    if (lt > at) add(src.slice(at, Math.min(lt, at + TEXT * 10)).replace(/\s+/g, ' ').replace(/</g, '&lt;')); // indenting takes none of the room
    if (lt >= src.length) break;
    if (low.startsWith('<!--', lt)) { const end = low.indexOf('-->', lt + 2); if (end < 0) break; at = end + 3; continue; }
    const close = low[lt + 1] === '/';
    NAME.lastIndex = lt + (close ? 2 : 1); const name = low[lt + 1] === '!' || low[lt + 1] === '?' ? null : NAME.exec(low)?.[0];
    if (close || !name) {
      const end = src.indexOf('>', lt); if (end < 0) break; at = end + 1;
      if (name && /^h[1-6]$/.test(name)) endHead(); if (name && BLOCK.has(name)) add('<br>');
      continue;
    }
    // The tag's attributes, one after the other, so a ">" inside quotes ends nothing
    const a = {}; let done = false; ATTR.lastIndex = NAME.lastIndex;
    for (let m; (m = ATTR.exec(src));) { if (m[1]) { done = true; break; } const key = smaller(m[2]); if (KEPT.has(key) && !Object.hasOwn(a, key)) a[key] = m[3] ?? m[4] ?? m[5] ?? ''; }
    if (!done) break; // the page ends inside a tag
    at = ATTR.lastIndex;
    if (name === 'script' && !/ld\+json/i.test(a.type ?? '')) script = true;
    if (head && !/^h[1-6]$/.test(name)) head.label ||= a['aria-label']; // before an svg in the heading is skipped
    if (name === 'svg' && src[at - 2] === '/') continue; // <svg/> is closed already, and takes nothing with it
    if (SKIP.has(name)) {
      const end = unclosed.has(name) ? -1 : low.indexOf(`</${name}`, at);
      if (end < 0) { if (['script', 'style', 'title', 'textarea'].includes(name)) break; unclosed.add(name); continue; }
      if (name === 'title') title ??= oneLine(decode(src.slice(at, Math.min(end, at + LONG))));
      if (name === 'script' && /ld\+json/i.test(a.type ?? '')) { const block = unwrap(src.slice(at, end)); if (block) { data.blocks++; try { JSON.parse(block); } catch { data.broken++; } } }
      const gt = src.indexOf('>', end); if (gt < 0) break; at = gt + 1; continue;
    }
    if (BLOCK.has(name)) add('<br>');
    if (/^h[1-6]$/.test(name)) { endHead(); if (heads.length < HEADS) head = { level: Number(name[1]), parts: [], size: 0, label: a['aria-label'] }; }
    else if (name === 'a') { if (a.href !== undefined && links.length < LINKS * 5) links.push(a.href); }
    else if (name === 'img') {
      const alt = a.alt ?? (decoration(a) ? '' : a['aria-label'] || null);
      if (head && head.size < 500 && alt) { const part = ` ${alt.slice(0, 500).replace(/</g, '&lt;')} `; head.parts.push(part); head.size += part.length; } // a logo's text is the heading
      if (images.length < IMAGES) images.push({ src: a.src, lazy: a['data-src'], alt: alt === null ? null : value(alt) });
    }
    else if (name === 'base') base ??= a.href;
    else if (name === 'link') { if (canonical === undefined && smaller(a.rel ?? '').split(/\s+/).includes('canonical')) canonical = a.href ?? ''; }
    else if (name === 'meta') {
      for (const given of [a.name, a.property]) {
        const low = smaller(given ?? ''), key = OG[low] ?? low, content = a.content ?? '';
        if (key === 'robots' || key === 'googlebot') { if (smaller(content).split(',').some(w => ['noindex', 'none'].includes(w.trim()))) hidden ??= { name: value(given), content: value(content) }; }
        else if (['description', 'og:title', 'og:image', 'twitter:title', 'twitter:image'].includes(key)) meta[key] ||= value(content);
      }
    }
  }
  endHead();
  const from = address(value(base ?? ''), url) ?? url, to = (v) => (v === undefined ? null : address(value(v), from));
  const seen = new Set(); for (const l of links) { const u = to(l); if (u) seen.add(u); if (seen.size === LINKS) break; }
  const words = decode(text.join('')).slice(0, TEXT);
  return {
    title: title || null, description: meta.description || null, heads,
    images: images.flatMap(i => { const s = to(i.src) ?? to(i.lazy); return s ? [{ src: s, alt: i.alt }] : []; }),
    links: [...seen], canonical: to(canonical), hidden,
    share: { title: meta['og:title'] || meta['twitter:title'] || null, image: to(meta['og:image'] || meta['twitter:image']) },
    data, text: words, words: words.split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length, bare: (script && words.length < LITTLE) || (src.includes('BAILOUT_TO_CLIENT_SIDE_RENDERING') && !heads.some(x => x[0] === 1 && x[1])), // the mark alone may stand for one part of a page
  };
}

// ---------- what is wrong ----------
// One page under its many writings: http or https, www or not, a "/" at the end or not, and whatever follows "#" or "?". A wrong alarm costs the owner time
// Addresses are already written the one way `new URL` writes them, so cutting text is enough, and fast for hundreds of thousands of links
function samePage(href) {
  const end = href.search(/[?#]/), start = href.indexOf('//') + 2;
  let s = href.slice(href.startsWith('www.', start) ? start + 4 : start, end < 0 ? href.length : end).replace(/(?<!\/)\/+$/, ''); // from the first slash of a run only, or a long row of them would be slow
  return s.includes('%') ? s.replace(/%[0-9a-f]{2}/gi, (x) => x.toUpperCase()) : s;
}
const written = (url) => { try { return samePage(new URL(url).href); } catch { return url; } };
const pathOf = (url) => new URL(url).pathname;
const clip = (s) => (s.length > 300 ? `${s.slice(0, 299)}…` : s);
const h = ([level, words]) => `<h${level}>${words}</h${level}>`;
const COUNTS = ['', 'One page', 'Two pages', 'Three pages', 'Four pages', 'Five pages'];
const count = (n) => COUNTS[n] ?? `${n} pages`;

const GIVE = { title: 'Write a title for each page: about 60 letters that say what that page is about.', description: 'Write a description for each page: one or two sentences, about 150 letters, that say what that page holds.', heading: 'Write one main heading (h1) for each page that says what the page is about.' };
// kind: [form, level, rank, what for one page, what for several (after their number), what to do]
const KINDS = {
  'title-missing': ['words', 'mistake', 2, 'A page has no title', 'have no title', GIVE.title],
  'title-same': ['words', 'mistake', 2, '', 'have the same title', GIVE.title],
  'description-missing': ['words', 'improvement', 2, 'A page has no description', 'have no description', GIVE.description],
  'description-same': ['words', 'improvement', 3, '', 'have the same description', GIVE.description],
  'heading-missing': ['words', 'mistake', 2, 'A page has no main heading', 'have no main heading', GIVE.heading],
  'heading-many': ['todo', 'improvement', 3, 'A page has more than one main heading', 'have more than one main heading', 'Keep one main heading (h1) on each page and make the others smaller headings (h2).'],
  'level-skipped': ['todo', 'improvement', 3, 'A page leaves out a heading level', 'leave out a heading level', 'Use the next heading level down, such as h3 after h2, so none is left out.'],
  'image-text': ['todo', 'improvement', 3, 'A page has pictures without a text', 'have pictures without a text', 'Give each picture a text that says what it shows (alt). For a picture that is only decoration, write alt="".'],
  'link-gone': ['todo', 'mistake', 2, '', '', 'Change or take out these links, or bring the page back.'],
  'page-gone': ['todo', 'mistake', 1, 'A page in your sitemap is gone', '', 'Bring the page back, or send its address to the page that replaced it and take it out of the sitemap.'],
  hidden: ['todo', 'mistake', 1, 'A page is hidden from search, but it is in your sitemap', '', 'If people should find this page, take out "noindex". If not, take the page out of the sitemap.'],
  'canonical-foreign': ['todo', 'mistake', 2, 'A page tells search engines that another page is the real one', '', 'If this page should be found, make its canonical address its own. If not, take it out of the sitemap.'],
  'canonical-missing': ['todo', 'improvement', 3, 'A page does not name its own address', 'do not name their own address', 'Add a canonical link with the page\'s own address.'],
  'share-missing': ['todo', 'improvement', 3, 'A shared link to a page has no title or picture', 'have no share title or picture', 'Add a share title (og:title) and a share picture (og:image).'],
  'data-broken': ['todo', 'mistake', 2, 'A page has structured data that can\'t be read', '', 'Fix the block of structured data (JSON-LD) so that it is valid JSON.'],
};
const TEMPLATE = 'Too many pages to do one by one: change the template they share, so that it is right on each of them.';

export function findings(pages) {
  const out = [], norms = new Map(), norm = (u) => { let n = norms.get(u); if (n === undefined) norms.set(u, n = written(u)); return n; };
  const ok = pages.filter(p => p.state === 'ok' && p.facts).sort((a, b) => (a.url < b.url ? -1 : a.url > b.url ? 1 : 0));
  const live = new Set(ok.map(p => norm(p.url))), gone = new Map();
  const put = (kind, key, list, more = {}) => {
    const [form, level, rank, one, several, todo] = KINDS[kind], n = list.length;
    out.push({ kind, key, form: n > 10 ? 'todo' : form, level, rank, what: more.what ?? (n > 1 ? `${count(n)} ${several}` : one), todo: n <= 10 ? more.todo ?? todo : kind === 'link-gone' ? `${todo} It stands on so many pages that it is probably in the menu, the footer or the template.` : `${TEMPLATE} ${more.todo ?? todo}`, pages: list });
  };

  for (const p of pages.filter(p => p.state === 'gone' && [404, 410].includes(p.code)).sort((a, b) => (a.url < b.url ? -1 : 1))) {
    if (p.inSitemap) put('page-gone', p.url, [{ url: p.url, proof: clip(`${p.url} answers ${p.code}, and is in the sitemap`), now: null }]);
    if (!p.url.includes('?') && !live.has(norm(p.url)) && !gone.has(norm(p.url))) gone.set(norm(p.url), { url: p.url, code: p.code, at: [] });
  }

  const grouped = new Map(), same = { 'title-same': new Map(), 'description-same': new Map() };
  const miss = (kind, p, proof, now = null, srcs) => { let list = grouped.get(kind); if (!list) grouped.set(kind, list = []); list.push({ url: p.url, proof: clip(proof), now, srcs }); };
  for (const p of ok) {
    const f = p.facts, foreign = Boolean(f.canonical) && norm(f.canonical) !== norm(p.url);
    // A page's address never has a query here, so a link with a "?" can't be matched to one, and is not judged
    if (gone.size) for (const link of f.links) { const q = link.indexOf('?'), hash = link.indexOf('#'); if (q >= 0 && (hash < 0 || q < hash)) continue; const g = gone.get(samePage(link)); if (g && g.at.at(-1)?.url !== p.url) g.at.push({ url: p.url, proof: clip(`<a href="${link}"> leads to a page that answers ${g.code}`), now: null }); }
    if (f.hidden && p.inSitemap) put('hidden', p.url, [{ url: p.url, proof: clip(`<meta name="${f.hidden.name}" content="${f.hidden.content}">`), now: null }]);
    const h1 = f.heads.filter(x => x[0] === 1 && x[1]), first = h1[0]?.[1] ?? null, drawn = f.bare; // drawn: by the browser, so what isn't here may still be there
    if (!drawn) {
      if (!h1.length) miss('heading-missing', p, f.heads.some(x => x[0] === 1) ? 'The <h1> has no words' : f.heads.length ? `No <h1>. The first heading is ${h(f.heads[0])}` : 'No <h1> on the page');
      if (h1.length > 1) miss('heading-many', p, h1.map(h).join(' '), first);
      const skip = f.heads.findIndex((x, i) => i && x[0] > f.heads[i - 1][0] + 1); if (skip > 0) miss('level-skipped', p, `${h(f.heads[skip - 1])} then ${h(f.heads[skip])}`, first);
    }
    if (f.data.broken) put('data-broken', p.url, [{ url: p.url, proof: `${f.data.broken} of ${f.data.blocks} blocks of structured data can't be read`, now: null }]);
    if (drawn) continue;
    if (foreign && p.inSitemap) put('canonical-foreign', p.url, [{ url: p.url, proof: clip(`<link rel="canonical" href="${f.canonical}">`), now: null }]);
    if (!f.canonical) miss('canonical-missing', p, 'No <link rel="canonical"> on the page');
    if (!f.title) miss('title-missing', p, 'No <title>, or an empty one');
    if (!f.description) miss('description-missing', p, 'No <meta name="description">, or an empty one');
    if (!f.share.title || !f.share.image) miss('share-missing', p, `No ${[!f.share.title && 'og:title', !f.share.image && 'og:image'].filter(Boolean).join(' and no ')}`);
    const bad = f.images.filter(i => i.alt === null).map(i => i.src); if (bad.length) miss('image-text', p, bad.map(s => `<img src="${s}">`).join(' '), null, bad);
    if (!foreign) for (const [kind, words, tag] of [['title-same', f.title, (t) => `<title>${t}</title>`], ['description-same', f.description, (t) => `<meta name="description" content="${t}">`]]) {
      if (!words) continue; const key = plainWords(words); let group = same[kind].get(key); if (!group) same[kind].set(key, group = new Map());
      if (!group.has(norm(p.url))) group.set(norm(p.url), { url: p.url, proof: clip(tag(words)), now: words }); // two writings of one address are one page
    }
  }

  for (const g of gone.values()) if (g.at.length) put('link-gone', g.url, g.at, { what: `A link leads to ${pathOf(g.url).slice(0, 60)}, which is gone` });
  for (const [kind, groups] of Object.entries(same)) for (const [key, group] of groups) if (group.size > 1) put(kind, key, [...group.values()]);
  for (const [kind, list] of grouped) {
    const folders = new Map();
    for (const x of list) { const path = pathOf(x.url).replace(/(?<!\/)\/+$/, ''), dir = path.slice(0, path.lastIndexOf('/') + 1) || '/'; let l = folders.get(dir); if (!l) folders.set(dir, l = []); l.push(x); }
    for (const [dir, l] of folders) for (const group of l.length > 5 ? [l] : l.map(x => [x])) {
      const srcs = kind === 'image-text' ? [...new Set(group.flatMap(x => x.srcs))] : null;
      const todo = srcs && `${KINDS[kind][5]} Pictures: ${srcs.slice(0, 10).map(s => clip(s)).join(', ')}${srcs.length > 10 ? ` and ${srcs.length - 10} more` : ''}`;
      const what = group.length > 1 ? `${group.length} pages in ${dir.length > 40 ? `${dir.slice(0, 39)}…` : dir} ${KINDS[kind][4]}` : undefined;
      put(kind, group.length > 1 ? `folder:${dir}` : group[0].url, group.map(({ url, proof, now }) => ({ url, proof, now })), { what, todo: todo ?? undefined });
    }
  }
  return out.sort((a, b) => a.rank - b.rank || b.pages.length - a.pages.length || (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}
