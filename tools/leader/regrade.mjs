// Scores finds again. gradeAll: how well they fit, from what is known. regradeAll: looks at the website of those without a
// grade, a few at a time. tagAll: what kind of website they have.
import { auditSite } from '../../base/audit.mjs';
import { gradeTimewheel, loadTwConfig } from './grade-timewheel.mjs';
import { deepGeo } from './geo-deep.mjs';
import { gradeLead } from './grade.mjs';
import { composePitch } from '../../base/pitch.mjs';
import { classifyWeb } from '../../base/web-kind.mjs';

// Without a grade, or graded without its website because that didn't answer: tried again
export const isUngraded = (l) => l.tw_grade == null || l.audit_status === 'error';
export async function regradeAll(q, deps) {
  const cfg = deps.cfg || loadTwConfig();
  const deepGrades = deps.deepGrades || ['A', 'B'];
  const force = deps.force || false; // re-grade rows already done (default: resume/skip them)
  const concurrency = Math.max(1, deps.concurrency || 10);
  const rows = q.allLeads.all();
  // resume: rows already tw-graded are done — process only the rest so re-runs progress
  const pending = force ? rows : rows.filter(isUngraded);
  const { onEach = () => {}, shouldStop = () => false } = deps;
  let audited = 0, graded = 0, deep = 0, errored = 0;
  const skipped = rows.length - pending.length;

  // worker pool: audits are network-bound, so run `concurrency` leads at once.
  // DatabaseSync writes are synchronous (JS single-threaded) so counters/writes don't race.
  let idx = 0;
  async function worker() {
    while (idx < pending.length && !shouldStop()) {
      const row = pending[idx++];
      await processLead(row); onEach(graded + errored, pending.length);
    }
  }

  async function processLead(row) {
    try {
      const a = await auditSite(row, deps);
      q.updateAudit.run({ key: row.key, audit_json: a.audit_json, psi_json: row.psi_json || '{}',
        geo_json: a.geo_json, audit_status: a.audit_status });
      if (a.audit_status !== 'skipped') audited++;

      let audit = {}; try { audit = JSON.parse(a.audit_json); } catch {}
      const g = gradeTimewheel(row, audit, cfg);
      q.updateTwGrade.run({ key: row.key, ...g });
      graded++;

      // deep GEO for A/B leads with a live site (needs the HTML again)
      if (deepGrades.includes(g.tw_grade) && row.website && a.audit_status === 'ok') {
        const html = await deps.fetchText(row.website);
        if (html) {
          const dg = await deepGeo(row, html, deps);
          let geo = {}; try { geo = JSON.parse(a.geo_json); } catch {}
          geo.deep = dg;
          q.updateAudit.run({ key: row.key, audit_json: a.audit_json, psi_json: row.psi_json || '{}',
            geo_json: JSON.stringify(geo), audit_status: a.audit_status });
          deep++;
        }
      }
    } catch (e) {
      // one bad lead (transient lock, odd HTML) must not kill the whole backfill;
      // it stays tw_grade=null and a later run retries it.
      errored++;
    }
  }

  await Promise.all(Array.from({ length: concurrency }, worker));
  return { audited, graded, deep, skipped, errored };
}

export function gradeAll(q, rows = q.allLeads.all()) { for (const row of rows) q.updateGrade.run({ key: row.key, ...gradeLead(row) }); return rows.length; }

// Tag every lead's web segment AND refresh its tw_pitch so the pitch reflects the
// platform (free_site → "only on Instagram…"). Pitch is recomputed from the
// already-stored gaps (tw_gap_json) + website — no re-audit, no network.
export function tagAll(q) {
  const rows = q.allLeads.all();
  const counts = { none: 0, free_site: 0, own: 0 };
  const byPlatform = {};
  let pitched = 0;
  for (const row of rows) {
    const c = classifyWeb(row.website);
    q.updateWebKind.run({ key: row.key, web_kind: c.kind, web_platform: c.platform, web_group: c.group });
    counts[c.kind] = (counts[c.kind] || 0) + 1;
    if (c.kind === 'free_site') byPlatform[c.platform] = (byPlatform[c.platform] || 0) + 1;

    if (row.tw_grade != null) {
      let gaps = []; try { gaps = JSON.parse(row.tw_gap_json || '[]'); } catch {}
      const pitch = composePitch(row, gaps);
      if (pitch !== (row.tw_pitch || '')) { q.updateTwPitch.run({ key: row.key, tw_pitch: pitch }); pitched++; }
    }
  }
  return { total: rows.length, counts, byPlatform, pitches_refreshed: pitched };
}
