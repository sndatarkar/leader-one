// Site + GEO/AEO quality probe. Pure HTML detectors (auditHtml)
// + orchestration (auditSite) that also checks robots.txt/llms.txt/sitemap.xml.
// Every signal is boolean when observed, null when not. Never assert a gap without
// evidence: a page that couldn't be read => null, status 'error'. dead only after a clear 404 or 410.

import { dropHidden, jsonLd } from './site.mjs';
import { htmlToText } from './text.mjs';

const AI_BOTS = ['GPTBot', 'ClaudeBot', 'Claude-Web', 'PerplexityBot', 'Google-Extended', 'CCBot', 'anthropic-ai'];
const THIN_CHARS = 600;

export const stripText = (html) => htmlToText(dropHidden(String(html || ''), ['<script', '<style'])).replace(/\s+/g, ' ').trim();

function sniffPlatform(html) {
  const h = String(html || '').toLowerCase();
  if (h.includes('wix.com') || h.includes('_wix')) return 'wix';
  if (h.includes('wp-content') || h.includes('wp-includes')) return 'wordpress';
  if (h.includes('squarespace')) return 'squarespace';
  if (h.includes('cdn.shopify')) return 'shopify';
  return 'unknown';
}

function ldTypes(html) {
  const types = [];
  for (const data of jsonLd(html)) {
    const arr = Array.isArray(data) ? data : [data?.['@graph'] || data].flat();
    for (const n of arr) if (n && n['@type']) types.push(String(n['@type']).toLowerCase());
  }
  return types;
}

// Pure: signals derivable from the HTML + its URL alone.
export function auditHtml(html, siteUrl) {
  const h = String(html || '');
  const text = stripText(h);
  const hasViewport = /<meta[^<>]{1,500}name=["']viewport["']/i.test(h);
  const hasTitle = /<title[^<>]{0,300}>[^<]+<\/title>/i.test(h);
  const hasDesc = /<meta[^<>]{1,500}name=["']description["'][^<>]{1,500}content=["'][^"']/i.test(h);
  const hasH1 = /<h1[\s>]/i.test(h);
  const hasAnalytics = /gtag\(|googletagmanager|google-analytics|gtm\.js|fbq\(|clarity\.ms/i.test(h);
  const types = ldTypes(h);
  const hasBizSchema = types.some(t => /localbusiness|organization|product|faqpage/.test(t));
  const hasFaq = types.includes('faqpage') || /frequently asked questions|<h[23][^<>]{0,300}>\s{0,50}faq/i.test(h);
  const headings = (h.match(/<h[1-3][\s>]/gi) || []).length;
  return {
    web: {
      dead: false,
      no_ssl: !/^https:/i.test(siteUrl || ''),
      not_mobile: !hasViewport,
      no_seo: !(hasTitle && hasDesc && hasH1),
      thin: text.length < THIN_CHARS,
      no_analytics: !hasAnalytics,
      platform: sniffPlatform(h),
    },
    geo: {
      no_schema: !hasBizSchema,
      no_answer_content: !(hasFaq || headings >= 3),
      ai_crawlers_blocked: null, // set by auditSite from robots.txt
      no_llms_txt: null,         // set by auditSite
      no_sitemap: null,          // set by auditSite
    },
  };
}

const NULL_WEB = { dead: null, no_ssl: null, not_mobile: null, no_seo: null, thin: null, no_analytics: null, platform: null };
const NULL_GEO = { no_schema: null, no_answer_content: null, ai_crawlers_blocked: null, no_llms_txt: null, no_sitemap: null };

function robotsBlocksAI(robotsTxt) {
  if (!robotsTxt) return false; // absent robots => not blocked
  const lines = String(robotsTxt).split(/\r?\n/).map(l => l.trim());
  let uaMatch = false, blocked = false;
  for (const line of lines) {
    const ua = line.match(/^user-agent:\s*(.+)$/i);
    if (ua) { const v = ua[1].trim(); uaMatch = v === '*' || AI_BOTS.some(b => v.toLowerCase() === b.toLowerCase()); continue; }
    if (uaMatch && /^disallow:\s*\/\s*$/i.test(line)) blocked = true;
  }
  return blocked;
}

// Orchestrate all fetches. deps = { fetchText, fetchStatus }.
export async function auditSite(lead, deps) {
  const site = lead.website || '';
  if (!site) {
    return { audit_json: JSON.stringify({ web: NULL_WEB, geo: NULL_GEO }),
      geo_json: JSON.stringify(NULL_GEO), audit_status: 'skipped' };
  }
  let origin = ''; try { origin = new URL(site).origin; } catch {}
  const html = await deps.fetchText(site);
  if (!html) {
    const web = { ...NULL_WEB, dead: [404, 410].includes(await deps.fetchStatus(site)) || null };
    return { audit_json: JSON.stringify({ web, geo: NULL_GEO }),
      geo_json: JSON.stringify(NULL_GEO), audit_status: 'error' };
  }
  const a = auditHtml(html, site);
  if (origin) {
    const robots = await deps.fetchText(origin + '/robots.txt', { anyType: true });
    a.geo.ai_crawlers_blocked = robots == null ? null : robotsBlocksAI(robots);
    const lacks = async (path) => { const status = await deps.fetchStatus(origin + path); return status ? status !== 200 : null; }; // 0: it didn't answer
    a.geo.no_llms_txt = await lacks('/llms.txt');
    a.geo.no_sitemap = await lacks('/sitemap.xml');
  }
  return { audit_json: JSON.stringify(a), geo_json: JSON.stringify(a.geo), audit_status: 'ok' };
}
