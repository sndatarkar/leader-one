// Creater's plain rules: what stands on a page, and what is wrong with the pages of one website. No database, no internet.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { findings, readPage } from '../tools/creater/checks.mjs';
import { LIMITS, RANKS, sameWords, STATES } from '../tools/creater/rules.mjs';
import { icon } from '../base/ui/parts.mjs';

const O = 'https://one.example';
// A page with everything right. Each test takes one thing away
const html = ({ title = 'Sample page', description = 'A sample description.', canonical = `${O}/a`, robots, og = true, body = '<h1>Sample heading</h1><h2>Part</h2><p>Sample words enough to be a real page, with more than eighty letters in the visible part of it.</p><img src="/p.png" alt="A sample picture">', head = '' } = {}) =>
  `<!doctype html><html><head>${title === null ? '' : `<title>${title}</title>`}${description === null ? '' : `<meta name="description" content="${description}">`}${canonical === null ? '' : `<link rel="canonical" href="${canonical}">`}${robots ? `<meta name="robots" content="${robots}">` : ''}${og ? '<meta property="og:title" content="Sample share"><meta property="og:image" content="/s.png">' : ''}${head}</head><body>${body}</body></html>`;
const words = 'Sample words enough to be a real page, with more than eighty letters in the visible part of it.';
// A page as findings() gets it. Every page has a title and description of its own unless the test gives one
const page = (path = '/a', over = {}, more = {}) => {
  const url = O + path;
  return { url, state: 'ok', code: 200, inSitemap: true, facts: readPage(html({ title: `Title of ${path}`, description: `Description of ${path}`, canonical: url, ...over }), url), ...more };
};
const gone = (path, more = {}) => ({ url: O + path, state: 'gone', code: 404, inSitemap: false, facts: null, ...more });
const one = (pages) => { const out = findings(pages); assert.equal(out.length, 1, JSON.stringify(out.map(f => f.kind))); return out[0]; };
const row = (f, kind, form, level, rank) => assert.deepEqual([f.kind, f.form, f.level, f.rank], [kind, form, level, rank]);
const kinds = (pages) => findings(pages).map(f => f.kind).sort();

test('what stands on a page', () => {
  const f = readPage(html({ body: '<h1>Main <em>head</em></h1><h3>Lower</h3><img src="p.png"><img src="/d.png" alt=""><a href="/x#y">x</a><a href="/x#y">again</a><a href="mailto:a@example.com">m</a><a href="tel:9000000000">t</a><p>One two</p>', head: '<script type="application/ld+json">{"@type":"Thing"}</script><script type="application/ld+json">{oops</script>' }), `${O}/dir/a`);
  assert.equal(f.title, 'Sample page'); assert.equal(f.description, 'A sample description.'); assert.deepEqual(f.heads, [[1, 'Main head'], [3, 'Lower']]);
  assert.deepEqual(f.images, [{ src: `${O}/dir/p.png`, alt: null }, { src: `${O}/d.png`, alt: '' }]); assert.deepEqual(f.links, [`${O}/x#y`]);
  assert.equal(f.canonical, `${O}/a`); assert.equal(f.hidden, null); assert.deepEqual(f.share, { title: 'Sample share', image: `${O}/s.png` }); assert.deepEqual(f.data, { blocks: 2, broken: 1 });
  assert.match(f.text, /Main head/); assert.match(f.text, /One two/); assert.equal(f.bare, false);
});
test('what is not there is null, and an empty page has nothing', () => {
  const f = readPage('', `${O}/`);
  assert.deepEqual(f, { title: null, description: null, heads: [], images: [], links: [], canonical: null, hidden: null, share: { title: null, image: null }, data: { blocks: 0, broken: 0 }, text: '', words: 0, bare: false });
  assert.equal(readPage('<title>  </title><meta name=description content="">', `${O}/`).title, null); assert.equal(readPage('<meta name=description content="">', `${O}/`).description, null);
});
test('addresses are absolute, with a base, and what is no address is left out', () => {
  const f = readPage('<base href="/sub/"><a href="p">p</a><a href="http://[bad">b</a><a href="javascript:void(0)">j</a><img src="i.png" alt="i"><link rel="canonical" href="http://[bad"><meta property="og:image" content="s.png">', `${O}/a`);
  assert.deepEqual(f.links, [`${O}/sub/p`]); assert.deepEqual(f.images, [{ src: `${O}/sub/i.png`, alt: 'i' }]); assert.equal(f.canonical, null); assert.equal(f.share.image, `${O}/sub/s.png`);
  assert.equal(readPage(Array.from({ length: 2100 }, (_, i) => `<a href="/${i}">x</a>`).join(''), O).links.length, 2000);
});
test('attributes in any order, quotes, capitals and lines, and a > inside quotes', () => {
  const f = readPage(`<META\nCONTENT='Say "a > b"'\nNAME=Description><A data-x="1>2" HREF=/q>q</A><IMG ALT='x > y' SRC = "/i.png"><LINK HREF="/a" REL="CANONICAL">`, `${O}/a`);
  assert.equal(f.description, 'Say "a > b"'); assert.deepEqual(f.links, [`${O}/q`]); assert.deepEqual(f.images, [{ src: `${O}/i.png`, alt: 'x > y' }]); assert.equal(f.canonical, `${O}/a`);
});
test('hidden from search, with the words that say so', () => {
  for (const [name, content, is] of [['robots', 'noindex', true], ['ROBOTS', 'NoIndex, nofollow', true], ['googlebot', 'follow , none', true], ['robots', 'max-image-preview:none', false], ['robots', 'max-image-preview: none', false], ['robots', 'index, follow', false]])
    assert.deepEqual(readPage(`<meta name="${name}" content="${content}">`, O).hidden, is ? { name, content } : null, content);
});
test('a meta is known by its name or by its property, and by its other writings', () => {
  assert.equal(readPage('<meta name="image" property="og:image" content="/s.png">', O).share.image, `${O}/s.png`);
  for (const key of ['og:image:url', 'og:image:secure_url', 'twitter:image:src']) assert.equal(readPage(`<meta property="${key}" content="/s.png">`, O).share.image, `${O}/s.png`, key);
});
test('decoration pictures have an empty text, and a label is a text', () => {
  const f = readPage('<img src=/a role=presentation><img src=/b role="none"><img src=/c aria-hidden="true"><img src=/d width=1 height="1"><img src=/e width=0 height=0><img src=/f aria-label="A sample"><img src=/g width=1 height=40><img src=/h aria-hidden="false">', O);
  assert.deepEqual(f.images.map(i => i.alt), ['', '', '', '', '', 'A sample', null, null]);
});
test('a closed svg swallows nothing', () => assert.deepEqual(readPage('<svg class="i" /><h1>Head</h1><svg></svg>', O).heads, [[1, 'Head']]));
test('a page that says it is drawn by the browser is bare', () => assert.equal(readPage(`<p>${words}</p><template data-dgst="BAILOUT_TO_CLIENT_SIDE_RENDERING"></template>`, O).bare, true));
test('structured data in its old wrappers is read', () => {
  for (const [a, b] of [['<!--', '-->'], ['//<![CDATA[', '//]]>'], ['/*<![CDATA[*/', '/*]]>*/'], ['<![CDATA[', ']]>'], ['<!--', '//-->']])
    assert.deepEqual(readPage(`<script type="application/ld+json">\n${a}\n{"a":[[1]]}\n${b}\n</script>`, O).data, { blocks: 1, broken: 0 }, a);
});
test('the named marks of Latin-1 are read, once', () => assert.equal(readPage('<title>Caf&eacute; &raquo; &laquo; 2&times;3 &Eacute; &frac12; &amp;eacute; &nosuch;</title>', O).title, 'Café » « 2×3 É ½ &eacute; &nosuch;'));
test('an empty main heading is none, and a picture\'s text is a heading', () => {
  const p = `<p>${words}</p>`, f = one([page('/a', { body: `<h1> </h1>${p}` })]); assert.equal(f.kind, 'heading-missing'); assert.match(f.pages[0].proof, /no words/);
  assert.deepEqual(readPage('<h1><img src=/l.png alt="Brand &amp;amp; Co"></h1>', O).heads, [[1, 'Brand &amp; Co']]);
  assert.deepEqual(findings([page('/a', { body: `<h1><img src=/l.png alt="Brand"></h1>${p}` })]), []);
  assert.deepEqual(findings([page('/a', { body: `<h1></h1><h1>Real</h1>${p}` })]), []);
});
test('text is decoded once, tags do not appear, and scripts and comments are not the page', () => {
  const f = readPage('<svg><title>Icon</title></svg><!-- <title>Old</title> --><title>A &amp;lt;b&gt; &ndash; &lt;script&gt;x&lt;/script&gt;</title><h1>Big <span>bold</span><br>news</h1>', O);
  assert.equal(f.title, 'A &lt;b> – <script>x</script>'); assert.deepEqual(f.heads, [[1, 'Big bold news']]);
  const g = readPage('<title>T</title><script>"<h1>no</h1><a href=/n>"</script><style>h1{}</style><template><h1>no</h1><a href=/n></a></template><noscript><img src=/n.png></noscript><!-- <h1>no</h1> --><p>yes</p>', O);
  assert.deepEqual([g.heads, g.images, g.links], [[], [], []]); assert.equal(g.text, 'yes'); assert.equal(g.words, 1);
});
test('Hindi and Marathi keep their letters and are counted', () => {
  const f = readPage('<title>नमुना पान</title><h1>मराठी शीर्षक</h1><p>हे एक उदाहरण आहे</p>', O);
  assert.equal(f.title, 'नमुना पान'); assert.deepEqual(f.heads, [[1, 'मराठी शीर्षक']]); assert.equal(f.words, 6); assert.equal(sameWords('नमुना  पान', 'नमुना पान '), true);
});
test('a page drawn by the browser says so', () => {
  assert.equal(readPage('<div id="root"></div><script src="/app.js"></script>', O).bare, true);
  assert.equal(readPage('<div id="root"></div>', O).bare, false); assert.equal(readPage(`<p>${words}</p><script src=a.js></script>`, O).bare, false);
  assert.equal(readPage('<p>Hi</p><script type="application/ld+json">{}</script>', O).bare, false);
});
test('the text is cut at 20,000 letters, and indenting takes none of that room', () => {
  assert.equal(readPage(`<p>${'word '.repeat(10_000)}</p>`, O).text.length, 20_000);
  assert.match(readPage(`${`<div>${' '.repeat(2000)}</div>\n`.repeat(200)}<p>last words</p>`, O).text, /last words/);
});

test('a page with everything right gives nothing', () => assert.deepEqual(findings([page()]), []));
test('title-missing', () => { for (const title of [null, '  ']) { const f = one([page('/a', { title })]); row(f, 'title-missing', 'words', 'mistake', 2); assert.equal(f.key, `${O}/a`); assert.deepEqual([f.pages[0].url, f.pages[0].now], [`${O}/a`, null]); } });
test('title-same', () => {
  const f = one([page('/a', { title: 'Same “Title”' }), page('/b', { title: 'same  "title"' })]); row(f, 'title-same', 'words', 'mistake', 2);
  assert.equal(f.key, 'same "title"'); assert.deepEqual(f.pages.map(p => p.now), ['Same “Title”', 'same "title"']); assert.match(f.pages[0].proof, /<title>/); assert.match(f.what, /Two pages/);
});
test('description-missing and description-same', () => {
  row(one([page('/a', { description: null })]), 'description-missing', 'words', 'improvement', 2);
  const f = one([page('/a', { description: 'One text' }), page('/b', { description: 'one text' })]); row(f, 'description-same', 'words', 'improvement', 3); assert.equal(f.key, 'one text');
});
test('heading-missing, heading-many and level-skipped', () => {
  const p = `<p>${words}</p>`;
  row(one([page('/a', { body: p })]), 'heading-missing', 'words', 'mistake', 2);
  const many = one([page('/a', { body: `<h1>First</h1><h1>Second</h1>${p}` })]); row(many, 'heading-many', 'todo', 'improvement', 3); assert.equal(many.pages[0].now, 'First');
  const skip = one([page('/a', { body: `<h1>Top</h1><h2>Two</h2><h4>Four</h4>${p}` })]); row(skip, 'level-skipped', 'todo', 'improvement', 3); assert.match(skip.pages[0].proof, /<h4>Four/);
});
test('image-text lists the pictures, at most ten', () => {
  const imgs = (n) => `<h1>H</h1><p>${words}</p>` + Array.from({ length: n }, (_, i) => `<img src="/${i}.png">`).join('');
  const f = one([page('/a', { body: imgs(1) })]); row(f, 'image-text', 'todo', 'improvement', 3); assert.match(f.todo, /\/0\.png/);
  const g = one([page('/a', { body: imgs(22) })]); assert.match(g.todo, /\/9\.png and 12 more/); assert.doesNotMatch(g.todo, /\/10\.png/);
  assert.deepEqual(findings([page('/a', { body: `<h1>H</h1><p>${words}</p><img src="/d.png" alt="">` })]), []);
});
test('link-gone: where a link to a gone page stands', () => {
  const body = `<h1>H</h1><p>${words}</p><a href="http://www.one.example/old/#y">old</a>`;
  const f = one([page('/a', { body }), page('/b', { body }), gone('/old')]); row(f, 'link-gone', 'todo', 'mistake', 2);
  assert.equal(f.key, `${O}/old`); assert.deepEqual(f.pages.map(p => p.url), [`${O}/a`, `${O}/b`]); assert.match(f.pages[0].proof, /www\.one\.example\/old/);
  assert.equal(one([page('/a', { body }), gone('/old', { code: 410 })]).kind, 'link-gone');
  assert.deepEqual(findings([page('/a', { body }), page('/old'), gone('/old/')]), [], 'the same page answers under another writing');
});
test('a link with a "?" is not judged', () => {
  const body = `<h1>H</h1><p>${words}</p><a href="/?p=5">a</a><a href="/item.php?id=2">b</a><a href="/old?x=1#y">c</a><a href="/">d</a>`;
  assert.deepEqual(findings([page('/a', { body }), gone('/?p=5'), gone('/item.php?id=1'), gone('/old')]), []);
  assert.equal(one([page('/a', { body: `<h1>H</h1><p>${words}</p><a href="/old#a?b">o</a>` }), gone('/old')]).kind, 'link-gone');
});
test('a dead link on more than ten pages is probably in the template', () => {
  const body = `<h1>H</h1><p>${words}</p><a href="/old">o</a>`, over = (n) => one([...many(n, { body }), gone('/old')]);
  assert.doesNotMatch(over(10).todo, /template/); assert.match(over(11).todo, /menu, the footer or the template/);
});
test('page-gone', () => { const f = one([gone('/x', { inSitemap: true })]); row(f, 'page-gone', 'todo', 'mistake', 1); assert.equal(f.key, `${O}/x`); assert.deepEqual(findings([gone('/x')]), []); });
test('hidden', () => {
  const f = one([page('/a', { robots: 'noindex' })]); row(f, 'hidden', 'todo', 'mistake', 1); assert.deepEqual(findings([page('/a', { robots: 'noindex' }, { inSitemap: false })]), []);
  // a page hidden from search is told everything else too, or its other problems would look fixed
  assert.deepEqual(kinds([page('/a', { robots: 'noindex', title: null, og: false, body: `<h1>H</h1><p>${words}</p><img src="/i.png">` })]), ['hidden', 'image-text', 'share-missing', 'title-missing']);
  assert.match(one([page('/a', { robots: 'NOINDEX, follow' })]).pages[0].proof, /<meta name="robots" content="NOINDEX, follow">/);
});
test('canonical-foreign and canonical-missing', () => {
  for (const canonical of [`${O}/other`, 'https://two.example/a']) row(one([page('/a', { canonical })]), 'canonical-foreign', 'todo', 'mistake', 2);
  for (const canonical of ['http://www.one.example/a/', `${O}/a?x=1#y`]) assert.deepEqual(findings([page('/a', { canonical })]), [], canonical);
  assert.deepEqual(findings([page('/a', { canonical: `${O}/other` }, { inSitemap: false })]), []);
  row(one([page('/a', { canonical: null })]), 'canonical-missing', 'todo', 'improvement', 3);
  // a page that names another one as the real one has no say about doubles
  assert.deepEqual(kinds([page('/a', { title: 'T', description: 'D' }), page('/b', { title: 'T', description: 'D', canonical: `${O}/a` })]), ['canonical-foreign']);
});
test('share-missing and data-broken', () => {
  row(one([page('/a', { og: false })]), 'share-missing', 'todo', 'improvement', 3);
  row(one([page('/a', { og: false, head: '<meta property="og:title" content="t">' })]), 'share-missing', 'todo', 'improvement', 3);
  row(one([page('/a', { head: '<script type="application/ld+json">{oops</script>' })]), 'data-broken', 'todo', 'mistake', 2);
});
test('a silent, new or unread page gives nothing', () => {
  for (const state of ['silent', 'new', 'refused', 'moved']) assert.deepEqual(findings([page('/a', { title: null }, { state }), { url: `${O}/b`, state, code: null, inSitemap: true, facts: null }]), [], state);
});
test('a page drawn by the browser is not told what it misses', () => {
  const app = (path, over = {}) => ({ url: O + path, state: 'ok', code: 200, inSitemap: true, facts: readPage(`<title>App</title>${over.head ?? ''}<div id=root></div><script src=a.js></script>`, O + path) });
  assert.deepEqual(findings([app('/a'), app('/b')]), []);
  assert.deepEqual(kinds([app('/a', { head: '<meta name=robots content=noindex><script type="application/ld+json">{x</script>' })]), ['data-broken', 'hidden']);
  assert.deepEqual(kinds([app('/a', { head: '<script type="application/ld+json">{x</script>' })]), ['data-broken']);
});

const many = (n, over = { description: null }, dir = '/blog/') => Array.from({ length: n }, (_, i) => page(`${dir}p${String(i).padStart(2, '0')}`, over));
test('five in a folder are five, six are one, eleven are a To do', () => {
  assert.equal(findings(many(5)).length, 5);
  const six = one(many(6)); assert.deepEqual([six.key, six.form, six.pages.length], ['folder:/blog/', 'words', 6]); assert.match(six.what, /6 pages in \/blog\//);
  assert.equal(one(many(10)).form, 'words');
  const eleven = one(many(11)); assert.deepEqual([eleven.form, eleven.pages.length], ['todo', 11]); assert.match(eleven.todo, /template/i);
  assert.equal(one(many(6, { description: null }, '/')).key, 'folder:/');
  assert.equal(findings([...many(3), ...many(3, { description: null }, '/docs/')]).length, 6);
});
test('the folder is taken without the "/" at the end', () => {
  const pages = Array.from({ length: 8 }, (_, i) => page(`/blog/p${i}/`, { description: null }));
  assert.equal(one(pages).key, 'folder:/blog/'); assert.equal(one(many(6, { description: null }, '/')).key, 'folder:/');
});
test('above ten pages the to do still says what to do', () => {
  assert.match(one(many(11)).todo, /template.*Write a description/); assert.match(one(many(11, { og: false })).todo, /template.*og:title/);
});
test('more than ten pages with the same title or description are a To do', () => {
  for (const over of [{ title: 'One title' }, { description: 'One text' }]) { const f = one(many(11, over)); assert.equal(f.form, 'todo'); assert.match(f.todo, /template/i); assert.equal(one(many(10, over)).form, 'words'); }
});
test('every finding says what and what to do, and its proof is short plain text', () => {
  const body = `<h1>${'long '.repeat(200)}</h1><h1>Two</h1><h4>x</h4><img src="/${'i'.repeat(500)}.png"><a href="/old">o</a>`;
  const out = findings([page('/a', { title: null, description: null, canonical: null, og: false, body }), page('/h', { robots: 'noindex' }), gone('/old', { inSitemap: true }), page('/c', { canonical: `${O}/a`, head: '<script type="application/ld+json">{x</script>' })]);
  assert.equal(out.length, 12);
  for (const f of out) { assert.ok(f.what.length > 10 && f.what.length < 120, f.kind); assert.ok(f.todo.length > 20, f.kind); for (const p of f.pages) assert.ok(p.proof.length > 0 && p.proof.length <= 300, f.kind); }
});
test('the order is always the same: rank, then pages, then kind and key', () => {
  const pages = [page('/a', { og: false }), page('/b', { title: null }), page('/c', { robots: 'noindex' }), page('/d', { title: 'T' }), page('/e', { title: 'T' })];
  const out = findings(pages); assert.deepEqual(out.map(f => f.kind), ['hidden', 'title-same', 'title-missing', 'share-missing']); assert.deepEqual(findings([...pages].reverse()), out);
});

test('the words of rules', () => {
  assert.deepEqual(LIMITS, { title: 300, text: 5000, pages: 200 }); assert.deepEqual(RANKS, { 1: 'Now', 2: 'Soon', 3: 'Some' });
  assert.equal(sameWords('Free to  start', '“free to start”'), false); assert.equal(sameWords("It's free", 'It’s Free '), true); assert.equal(sameWords(null, ''), true);
  assert.deepEqual(Object.values(STATES).map(s => s.word), ['Found', 'Waits for you', 'Approved', 'On its way', 'Being looked at', 'Fixed', "Didn't work", 'No', 'Later']);
  for (const s of Object.values(STATES)) assert.ok(icon(s.icon), s.icon);
  assert.doesNotMatch(fs.readFileSync(new URL('../tools/creater/rules.mjs', import.meta.url), 'utf8'), /\bimport\b/);
});

test('hostile pages end in well under a second', () => {
  const size = 1_500_000, fill = (s) => s.repeat(Math.ceil(size / s.length));
  for (const [name, h] of Object.entries({ lt: fill('<'), a: fill('<a href="'), meta: fill('<meta '), h1: fill('<h1>'), comment: fill('<!--'), quotes: `<a href="${fill('"')}`, single: `<a x='${fill(' y=')}`, divs: fill('<div>'), svg: fill('<svg>'), script: fill('<script>'), title: fill('<title>'), unclosed: `<div ${fill('a ')}`, spaces: `<a ${fill(' ')}`, close: fill('</'), bang: fill('<!'), closedSvg: fill('<svg/>'), headImg: `<h1>${fill('<img alt=x src=/i>')}`, wrap: `<script type="application/ld+json">${fill('//      ')}</script>`,  many: fill('<a href=/x>y</a><img src=/i>'), entities: fill('&amp;'), empty: '' })) {
    const t = performance.now(); readPage(h, O); const ms = performance.now() - t; assert.ok(ms < 1000, `${name}: ${ms.toFixed(0)} ms`);
    if (process.env.TIMINGS) console.error(name, ms.toFixed(0), 'ms');
  }
});
test('long addresses full of slashes do not slow findings down', () => {
  const links = Array.from({ length: 2000 }, (_, i) => `${O}${'/'.repeat(1900)}${i}`), facts = { ...readPage(html(), `${O}/a`), links };
  const t = performance.now(); findings([{ ...page('/a'), facts }, gone('/old'), ...[0, 1, 2, 3, 4, 5].map(i => page(`/${'s'.repeat(1900)}${i}`, { description: null }))]); assert.ok(performance.now() - t < 2000);
});
test('links that differ on every page do not slow findings down', () => {
  const facts = readPage(html(), `${O}/a`);
  const pages = Array.from({ length: 5000 }, (_, i) => ({ url: `${O}/p${i}`, state: 'ok', code: 200, inSitemap: true, facts: { ...facts, canonical: `${O}/p${i}`, links: Array.from({ length: 100 }, (_, j) => (j % 2 ? `https://two.example/${i}/${j}` : `${O}/x/${i}/${j}/`)) } }));
  pages.push(gone('/old'), gone('/x/7/8'));
  const t = performance.now(), out = findings(pages), ms = performance.now() - t; assert.ok(ms < 2000, `${ms.toFixed(0)} ms`); assert.ok(out.some(f => f.kind === 'link-gone'));
  if (process.env.TIMINGS) console.error('unique links', ms.toFixed(0), 'ms');
});
test('many pages go through findings quickly', () => {
  for (const [n, links] of [[200, 200], [5000, 200]]) {
    const facts = readPage(html(), `${O}/a`), all = Array.from({ length: links }, (_, i) => `${O}/p${i}`);
    const pages = Array.from({ length: n }, (_, i) => ({ url: `${O}/p${i}`, state: 'ok', code: 200, inSitemap: true, facts: { ...facts, links: all, canonical: `${O}/p${i}` } }));
    pages.push(gone('/p0x'), gone('/old'));
    const t = performance.now(); findings(pages); const ms = performance.now() - t; assert.ok(ms < 5000, `${n}: ${ms.toFixed(0)} ms`);
    if (process.env.TIMINGS) console.error(n, 'pages', ms.toFixed(0), 'ms');
  }
});
test('the mark of a page drawn by the browser counts only without a main heading', () => {
  const mark = '<template data-dgst="BAILOUT_TO_CLIENT_SIDE_RENDERING"></template>', url = `${O}/a`;
  const page1 = { url, state: 'ok', code: 200, inSitemap: true, facts: readPage(html({ title: null, canonical: url, body: `<h1>Sample heading</h1><p>${'word '.repeat(60)}</p>${mark}` }), url) };
  assert.equal(page1.facts.bare, false); assert.equal(one([page1]).kind, 'title-missing');
  assert.equal(readPage(`<ul>${'<li><a href="/x">Sample menu entry</a></li>'.repeat(30)}</ul>${mark}`, O).bare, true);
});
test('a real text of a logo wins over its being decoration', () => {
  assert.deepEqual(readPage('<h1><img src=/l.png alt="Brand" width="0" height="0"></h1>', O).heads, [[1, 'Brand']]);
  assert.deepEqual(findings([page('/a', { body: `<h1>H</h1><p>${words}</p><img src="/d.gif" width="1" height="1">` })]), []);
});
test('a label of the heading, or of something in it, is its words when it has no others', () => {
  for (const h of ['<h1 aria-label="Brand"><svg></svg></h1>', '<h1><a href="/" aria-label="Brand"><svg></svg></a></h1>']) assert.deepEqual(readPage(h, O).heads, [[1, 'Brand']], h);
  assert.deepEqual(readPage('<h1 aria-label="Label">Words</h1>', O).heads, [[1, 'Words']]);
  assert.equal(one([page('/a', { body: `<h1><svg></svg></h1><p>${words}</p>` })]).kind, 'heading-missing');
});
