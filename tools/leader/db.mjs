// What Leader asks its tables. They are made by numbered changes, which only the app runs. now: the clock.
import { changes as first } from '../../base/leader-tables.mjs';

// Which search was for which line of a plan. grp: the group of business
export const changes = [...first, { n: 7, name: 'searches of a plan', up: (db) => db.exec(`CREATE TABLE IF NOT EXISTS leader_plan_searches (job_id INTEGER PRIMARY KEY, plan_id INTEGER NOT NULL, line INTEGER NOT NULL, grp TEXT NOT NULL, city TEXT NOT NULL, area TEXT NOT NULL, at INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS idx_leader_plan_searches ON leader_plan_searches(plan_id, line);`) }];

const states = new WeakMap(); // for each open database: what runs now, and who wants to hear about it
export function stateOf(b) {
  let s = states.get(b.db); if (!s) states.set(b.db, s = { q: initGmaps(b.db, b.now), running: new Map(), stop: new Set(), aside: new Set(), byHand: new Set(), plan: null, docker: null, listeners: new Set(), contacts: null, scoring: null, backlinks: null });
  return s;
}
export const tell = (b, what) => { for (const fn of stateOf(b).listeners) fn(what); };
export const isOff = (b) => b.getSetting('toolsOff', []).includes('leader');

// One piece of long work of a kind at a time, which goes on when the page is closed. run(step) calls step({ done, total, found })
export function work(b, kind, run) {
  const s = stateOf(b); if (s[kind]?.on) return s[kind].end;
  const w = s[kind] = { on: true, done: 0, total: 0, found: 0, error: null, at: b.now() };
  w.end = Promise.resolve().then(() => run((x) => Object.assign(w, x))).catch((e) => { w.error = String(e?.message ?? e).slice(0, 200); console.error('Leader:', e); }).finally(() => { w.on = false; w.at = b.now(); });
  return w.end;
}
export const workOf = (b, kind) => { const w = stateOf(b)[kind]; return w && { on: w.on, done: w.done, total: w.total, found: w.found, error: w.error, at: w.at }; };

export function initGmaps(db, now) {
  // schema-driven sync upsert: columns come from the live table, so adding a
  // gmaps_leads column never breaks home→cloud sync again. Online owns CRM fields.
  const LEAD_COLS = db.prepare(`PRAGMA table_info(gmaps_leads)`).all().map(r => r.name);
  const CRM_OWNED = new Set(['outreach_status', 'notes', 'contacted_at', 'not_fit_at']);
  const _upsertCache = new Map();
  function syncUpsertLeadRun(lead) {
    const cols = LEAD_COLS.filter(c => Object.prototype.hasOwnProperty.call(lead, c));
    const sig = cols.join(',');
    let stmt = _upsertCache.get(sig);
    if (!stmt) {
      const setCols = cols.filter(c => c !== 'key' && !CRM_OWNED.has(c)).map(c => `${c}=@${c}`).join(',');
      stmt = db.prepare(`INSERT INTO gmaps_leads (${cols.join(',')}) VALUES (${cols.map(c => '@' + c).join(',')})
        ON CONFLICT(key) DO UPDATE SET ${setCols}`);
      _upsertCache.set(sig, stmt);
    }
    const bind = {}; for (const c of cols) bind[c] = lead[c]; // trim extras node:sqlite would reject
    stmt.run(bind);
  }

  return {
    now,
    // jobs
    createJob: db.prepare(`INSERT INTO jobs (source,city,params_json,status,total_cells,started_at)
      VALUES ('google_maps',@city,@params_json,'queued',@total_cells,@started_at)`),
    getJob: db.prepare(`SELECT * FROM jobs WHERE id=?`),
    listJobs: db.prepare(`SELECT * FROM jobs ORDER BY id DESC`),
    setJobStatus: db.prepare(`UPDATE jobs SET status=@status, completed_at=@completed_at WHERE id=@id`),
    bumpJob: db.prepare(`UPDATE jobs SET done_cells=@done_cells, raw_results=@raw_results,
      unique_leads=@unique_leads, duplicates=@duplicates, errors=@errors WHERE id=@id`),

    // searches (cells)
    addSearch: db.prepare(`INSERT INTO searches (job_id,area,query,status,ts)
      VALUES (@job_id,@area,@query,'pending',@ts)`),
    pendingSearches: db.prepare(`SELECT * FROM searches WHERE job_id=? AND status='pending' ORDER BY id`),
    allSearches: db.prepare(`SELECT * FROM searches WHERE job_id=? ORDER BY id`),
    setSearch: db.prepare(`UPDATE searches SET status=@status, result_count=@result_count,
      error=@error, ts=@ts WHERE id=@id`),

    // leads
    getLead: db.prepare(`SELECT * FROM gmaps_leads WHERE key=?`),
    getLeadBy: db.prepare(`SELECT * FROM gmaps_leads WHERE place_id=@v OR cid=@v OR maps_url=@v
      OR (phone!='' AND phone=@phone) OR (website!='' AND website=@website) LIMIT 1`),
    insertLead: db.prepare(`INSERT INTO gmaps_leads
      (key,job_id,name,maps_url,place_id,cid,address,locality,lat,lng,phone,website,category,
       rating,review_count,hours_json,description,services_json,doctor_name,socials_json,email,
       booking_link,whatsapp,branch_count,areas_json,queries_json,found_count,first_seen,last_seen,ts)
      VALUES (@key,@job_id,@name,@maps_url,@place_id,@cid,@address,@locality,@lat,@lng,@phone,@website,
       @category,@rating,@review_count,@hours_json,@description,@services_json,@doctor_name,@socials_json,
       @email,@booking_link,@whatsapp,@branch_count,@areas_json,@queries_json,@found_count,
       @first_seen,@last_seen,@ts)`),
    updateLeadMerge: db.prepare(`UPDATE gmaps_leads SET
      areas_json=@areas_json, queries_json=@queries_json, found_count=@found_count,
      name=@name, phone=@phone, website=@website, category=@category, rating=@rating,
      review_count=@review_count, address=@address, locality=@locality, last_seen=@last_seen WHERE key=@key`),
    // the last answer of a day wins, but what it doesn't know erases nothing
    saveReviews: db.prepare(`INSERT INTO review_counts (key,day,count,stars,by_star,newest) VALUES (@key,@day,@count,@stars,@by_star,@newest)
      ON CONFLICT(key,day) DO UPDATE SET count=excluded.count, stars=COALESCE(excluded.stars,stars), by_star=COALESCE(excluded.by_star,by_star), newest=COALESCE(excluded.newest,newest)`),
    updateEnrich: db.prepare(`UPDATE gmaps_leads SET
      email=@email, socials_json=@socials_json, booking_link=@booking_link, whatsapp=@whatsapp,
      has_website=@has_website, has_phone=@has_phone, has_email=@has_email, has_social=@has_social,
      has_booking=@has_booking, has_whatsapp=@has_whatsapp, enrich_status=@enrich_status WHERE key=@key`),
    contactsRead: db.prepare(`UPDATE gmaps_leads SET contacts_at=@at WHERE key=@key`),
    updateScore: db.prepare(`UPDATE gmaps_leads SET score=@score, score_reasons_json=@score_reasons_json WHERE key=@key`),
    updateGrade: db.prepare(`UPDATE gmaps_leads SET grade=@grade, fit_score=@fit_score, priority=@priority,
      marketing_eligible=@marketing_eligible, opportunity=@opportunity, grade_confidence=@grade_confidence,
      grade_json=@grade_json WHERE key=@key`),
    updateOutreach: db.prepare(`UPDATE gmaps_leads SET outreach_status=@outreach_status, notes=@notes,
      contacted_at=@contacted_at WHERE key=@key`),
    updateAudit: db.prepare(`UPDATE gmaps_leads SET
      audit_json=@audit_json, psi_json=@psi_json, geo_json=@geo_json, audit_status=@audit_status WHERE key=@key`),
    updateWebKind: db.prepare(`UPDATE gmaps_leads SET
      web_kind=@web_kind, web_platform=@web_platform, web_group=@web_group WHERE key=@key`),
    updateTwPitch: db.prepare(`UPDATE gmaps_leads SET tw_pitch=@tw_pitch WHERE key=@key`),

    // outreach: emailable, not-yet-contacted leads (has-website SEO/GEO pitch), best first
    outreachCandidates: db.prepare(`SELECT * FROM gmaps_leads
      WHERE email!='' AND web_kind='own' AND (outreach_status IS NULL OR outreach_status='new')
      ORDER BY tw_score DESC LIMIT @limit`),
    logSend: db.prepare(`INSERT INTO outreach_sends (key,email,subject,status,error,ts)
      VALUES (@key,@email,@subject,@status,@error,@ts)`),
    sentSince: db.prepare(`SELECT COUNT(*) n FROM outreach_sends WHERE status='sent' AND ts>=@since`),
    firstSendTs: db.prepare(`SELECT MIN(ts) t FROM outreach_sends WHERE status='sent'`),
    updateTwGrade: db.prepare(`UPDATE gmaps_leads SET
      tw_score=@tw_score, tw_grade=@tw_grade, tw_priority=@tw_priority,
      tw_gap_json=@tw_gap_json, tw_pitch=@tw_pitch WHERE key=@key`),
    leadsByLocality: db.prepare(`SELECT key,name,address FROM gmaps_leads WHERE locality=?`),
    leadsByJob: db.prepare(`SELECT * FROM gmaps_leads WHERE job_id=? ORDER BY score DESC`),
    allLeads: db.prepare(`SELECT * FROM gmaps_leads ORDER BY score DESC`),

    // ---- home → cloud sync (upserts; online owns CRM fields, so those are preserved) ----
    syncUpsertJob: db.prepare(`INSERT OR REPLACE INTO jobs
      (id,source,city,params_json,status,total_cells,done_cells,raw_results,unique_leads,duplicates,errors,started_at,completed_at)
      VALUES (@id,@source,@city,@params_json,@status,@total_cells,@done_cells,@raw_results,@unique_leads,@duplicates,@errors,@started_at,@completed_at)`),
    syncUpsertLead: { run: syncUpsertLeadRun },

    // schedules
    createSchedule: db.prepare(`INSERT INTO schedules (name,city,params_json,interval_h,enabled,next_run_at,created_at)
      VALUES (@name,@city,@params_json,@interval_h,1,@next_run_at,@created_at)`),
    listSchedules: db.prepare(`SELECT * FROM schedules ORDER BY id DESC`),
    getSchedule: db.prepare(`SELECT * FROM schedules WHERE id=?`),
    updateScheduleRun: db.prepare(`UPDATE schedules SET last_run_at=@now, next_run_at=@next WHERE id=@id`),
    toggleSchedule: db.prepare(`UPDATE schedules SET enabled=@enabled WHERE id=@id`),
    deleteSchedule: db.prepare(`DELETE FROM schedules WHERE id=?`),
    dueSchedules: db.prepare(`SELECT * FROM schedules WHERE enabled=1 AND (next_run_at<=@now OR next_run_at>@now+interval_h*3600000)`),
  };
}
