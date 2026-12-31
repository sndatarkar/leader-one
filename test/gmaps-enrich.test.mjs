import { test } from 'node:test';
import assert from 'node:assert';
import { cleanSocials, detectBooking, detectWhatsapp, deriveFlags, enrichWebsite, extract, socialOf } from '../gmaps/enrich.mjs';

test('detectors find booking + whatsapp links', () => {
  const html = `<a href="https://calendly.com/sharma/consult">Book</a>
    <a href="https://wa.me/919876543210">Chat</a>`;
  assert.equal(detectBooking(html), 'https://calendly.com/sharma/consult');
  assert.equal(detectWhatsapp(html), 'https://wa.me/919876543210');
  assert.equal(detectBooking('<p>no booking here</p>'), '');
});

test('deriveFlags: phone/website definite; contact flags UNKNOWN when unobserved', () => {
  const noSite = deriveFlags({ phone: '911', website: '', email: '', socials_json: '{}', booking_link: '', whatsapp: '' }, false);
  assert.equal(noSite.has_phone, 'YES');
  assert.equal(noSite.has_website, 'NO');
  assert.equal(noSite.has_email, 'UNKNOWN'); // no evidence -> not NO
  assert.equal(noSite.has_booking, 'UNKNOWN');
});

test('enrichWebsite: no website => skipped, flags UNKNOWN', async () => {
  const r = await enrichWebsite({ website: '', phone: '911', socials_json: '{}' }, { fetchText: async () => null, extract: () => ({}) });
  assert.equal(r.enrich_status, 'skipped');
  assert.equal(r.has_email, 'UNKNOWN');
});

test('enrichWebsite: fetch fail => error, flags UNKNOWN', async () => {
  const r = await enrichWebsite({ website: 'https://x.in', socials_json: '{}' },
    { fetchText: async () => null, extract: () => ({ emails: [], phones: [], socials: {} }) });
  assert.equal(r.enrich_status, 'error');
  assert.equal(r.has_email, 'UNKNOWN');
});

test('enrichWebsite: scrapes email/social/booking/whatsapp => YES/NO from evidence', async () => {
  const html = `<a href="mailto:dr@sharmadental.in">mail</a>
    <a href="https://calendly.com/sharma">book</a>
    <a href="https://wa.me/919876543210">wa</a>`;
  const deps = {
    fetchText: async () => html,
    extract: () => ({ emails: ['dr@sharmadental.in'], phones: [], socials: { instagram: ['https://instagram.com/x'] } }),
  };
  const r = await enrichWebsite({ website: 'https://sharmadental.in', socials_json: '{}', email: '', booking_link: '', whatsapp: '' }, deps);
  assert.equal(r.enrich_status, 'ok');
  assert.equal(r.email, 'dr@sharmadental.in');
  assert.equal(r.has_email, 'YES');
  assert.equal(r.has_social, 'YES');
  assert.equal(r.has_booking, 'YES');
  assert.equal(r.has_whatsapp, 'YES');
});

test('enrichWebsite: site with no contacts => no_contact, flags NO (observed)', async () => {
  const deps = { fetchText: async () => '<html>nothing</html>', extract: () => ({ emails: [], phones: [], socials: {} }) };
  const r = await enrichWebsite({ website: 'https://x.in', socials_json: '{}' }, deps);
  assert.equal(r.enrich_status, 'no_contact');
  assert.equal(r.has_email, 'NO');
  assert.equal(r.has_booking, 'NO');
});

test('structured data in an odd shape never stops the reading', async () => {
  const { extract } = await import('../base/contacts.mjs'), { auditHtml } = await import('../base/audit.mjs'), odd = '{"toString":null,"valueOf":null}';
  const page = `<script type="application/ld+json">[null,1,{"@type":${odd},"name":"x"},{"@type":["Organization",${odd}],"name":${odd}},{"@type":["Thing","LocalBusiness"],"name":"Demo Dental"}]</script><a href="mailto:hi@demo.example">Write</a>`;
  const r = extract(page, 'demo.example'); assert.equal(r.company, 'Demo Dental'); assert.deepEqual(r.emails, ['hi@demo.example']); assert.equal(auditHtml(page, 'https://demo.example').geo.no_schema, false);
});
test('a crafted page never makes reading it slow', async () => {
  const { extract } = await import('../base/contacts.mjs'), { auditHtml } = await import('../base/audit.mjs'), { citabilityScore } = await import('../tools/leader/geo-deep.mjs');
  for (const part of ['a', 'a@', 'a.', '<', '<a', '<meta ', '<meta name="description" ', '<title', '<title>', '<script type="application/ld+json">', '<script', 'tel:1', 'tel:1 1 ', 'mailto:', 'https://', 'what ', '<h2 ', '<h2>  ']) {
    const page = part.repeat(Math.ceil(2_000_000 / part.length));
    for (const [name, read] of Object.entries({ extract: (h) => extract(h, 'demo.example'), auditHtml: (h) => auditHtml(h, 'https://demo.example'), citabilityScore })) { const at = performance.now(); read(page); const ms = performance.now() - at; assert.ok(ms < 3000, `${name}, ${part}: ${Math.round(ms)} ms`); }
  }
});
test('only real accounts count as social media', () => {
  const no = ['https://www.facebook.com/tr?id=1&ev=PageView', 'https://www.facebook.com/sharer/sharer.php?u=x', 'https://facebook.com/profile.php', 'https://facebook.com/plugins/page.php', 'https://facebook.com/share/abc', 'https://facebook.com/people', 'https://facebook.com/groups/123',
    'https://twitter.com/intent/tweet?text=x', 'https://x.com/share', 'https://www.instagram.com/p/Abc123/', 'https://instagram.com/reel/Abc', 'https://instagram.com/explore', 'https://t.me/share/url?url=x', 'https://www.youtube.com/watch?v=x', 'https://www.linkedin.com/shareArticle?url=x',
    'https://www.facebook.com/wix', 'https://twitter.com/wordpress', 'https://instagram.com/', 'https://notfacebook.com/demo', 'https://facebook.com.demo.example/x', 'javascript:alert(1)', '', null];
  for (const u of no) assert.equal(socialOf(u), null, String(u));
  const yes = { 'http://www.facebook.com/DemoDental/?ref=x': ['facebook', 'https://facebook.com/DemoDental'], 'https://m.facebook.com/profile.php?id=1000123&sk=about': ['facebook', 'https://facebook.com/profile.php?id=1000123'],
    'https://facebook.com/people/Demo-Dental/1000123/': ['facebook', 'https://facebook.com/people/Demo-Dental/1000123'], 'https://www.facebook.com/pages/category/Dentist/Demo-Dental-1000123/': ['facebook', 'https://facebook.com/pages/category/Dentist/Demo-Dental-1000123'], 'https://instagram.com/demo.dental?igsh=x': ['instagram', 'https://instagram.com/demo.dental'],
    'https://x.com/demodental': ['twitter', 'https://x.com/demodental'], 'https://www.youtube.com/@demodental': ['youtube', 'https://youtube.com/@demodental'], 'https://in.linkedin.com/company/demo-dental': ['linkedin', 'https://linkedin.com/company/demo-dental'], 'https://t.me/demodental': ['telegram', 'https://t.me/demodental'] };
  for (const [u, [name, url]] of Object.entries(yes)) assert.deepEqual(socialOf(u), { name, url }, u);
});
test('a page with only share buttons has no social accounts', () => {
  assert.deepEqual(extract('<a href="https://www.facebook.com/sharer/sharer.php?u=x">Share</a><script>src="https://www.facebook.com/tr?id=1"</script>', 'demo.example').socials, {});
  assert.deepEqual(extract('<a href="https://www.facebook.com/profile.php?id=1000123&amp;ref=x">Us</a><a href="//instagram.com/demo/">I</a><a href="https://www.instagram.com/demo">I</a><a href="https://wa.me/919000012345">W</a>', 'demo.example').socials,
    { instagram: ['https://instagram.com/demo'], facebook: ['https://facebook.com/profile.php?id=1000123'], whatsapp: ['https://wa.me/919000012345'] });
});
test('accounts that were saved before are cleaned too, whatever stands there', () => {
  assert.deepEqual(cleanSocials({ facebook: ['https://www.facebook.com/tr', 'https://www.facebook.com/DemoDental'], twitter: ['https://twitter.com/intent'], whatsapp: ['https://wa.me/919000012345'] }), { facebook: ['https://facebook.com/DemoDental'], whatsapp: ['https://wa.me/919000012345'] });
  for (const odd of [null, 5, 'x', [], { facebook: null }, { facebook: [5, {}] }]) assert.deepEqual(cleanSocials(odd), {});
});
