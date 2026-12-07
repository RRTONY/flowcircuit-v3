// Study mode: runs the FlowCircuit validation pilot inside the product.
// Participants join with a study code, give research consent, take Standard plus the Mini-IPIP, link their team circle,
// and retake at 30 days. Managers rate team outcomes through a private link. Coordinators see progress and export
// de-identified data. Withdrawal removes a person's study data and excludes them from every export.
import crypto from 'node:crypto';

export const CONSENT_VERSION = '2026-12-v1';
export const TARGETS = { people: 300, teams: 60, reviewersEach: 5, retests: 150 };
export const RETEST_DAYS = 30;
// In a small cohort (one company's team, say) age band plus role level can identify a person, so demographics stay
// out of every export until the study has this many active participants.
export const DEMOGRAPHICS_MIN_N = 30;

// Mini-IPIP (Donnellan, Oswald, Baird & Lucas, 2006). Public domain IPIP items (Goldberg, 1999). 1 to 5 accuracy scale.
export const MINI_IPIP = [
  ['e1', 'E', 1, 'Am the life of the party.'], ['a1', 'A', 1, "Sympathize with others' feelings."], ['c1', 'C', 1, 'Get chores done right away.'],
  ['n1', 'N', 1, 'Have frequent mood swings.'], ['o1', 'O', 1, 'Have a vivid imagination.'], ['e2', 'E', -1, "Don't talk a lot."],
  ['a2', 'A', -1, "Am not interested in other people's problems."], ['c2', 'C', -1, 'Often forget to put things back in their proper place.'],
  ['n2', 'N', -1, 'Am relaxed most of the time.'], ['o2', 'O', -1, 'Am not interested in abstract ideas.'],
  ['e3', 'E', 1, 'Talk to a lot of different people at parties.'], ['a3', 'A', 1, "Feel others' emotions."], ['c3', 'C', 1, 'Like order.'],
  ['n3', 'N', 1, 'Get upset easily.'], ['o3', 'O', -1, 'Have difficulty understanding abstract ideas.'], ['e4', 'E', -1, 'Keep in the background.'],
  ['a4', 'A', -1, 'Am not really interested in others.'], ['c4', 'C', -1, 'Make a mess of things.'], ['n4', 'N', -1, 'Seldom feel blue.'],
  ['o4', 'O', -1, 'Do not have a good imagination.'],
].map(([id, trait, key, text]) => ({ id, trait, key, text }));
export const IPIP_SCALE = ['Very inaccurate', 'Moderately inaccurate', 'Neither', 'Moderately accurate', 'Very accurate'];

// Manager outcome items, written for FlowCircuit (1 to 7 agreement). Objective fields are optional numbers.
export const OUTCOME_ITEMS = [
  ['o_deliver', 'This team delivers what it commits to, on time.'],
  ['o_quality', 'Work from this team rarely needs to be redone.'],
  ['o_adapt', 'This team adjusts quickly when plans change.'],
  ['o_ideas', 'This team brings forward ideas that improve how we work.'],
  ['o_people', 'People on this team want to keep working together.'],
  ['o_overall', 'Overall, this team is one of the more effective teams I know.'],
].map(([id, text]) => ({ id, text }));
export const OBJECTIVE_FIELDS = [
  { id: 'pct_on_plan', label: 'Share of planned work delivered on time last quarter, percent', min: 0, max: 100 },
  { id: 'rework_items', label: 'Items sent back for rework last quarter', min: 0, max: 10000 },
  { id: 'cycle_days', label: 'Typical days from start to done for a standard piece of work', min: 0, max: 1000 },
];
export const DEMOGRAPHICS = {
  age_band: ['Under 25', '25 to 34', '35 to 44', '45 to 54', '55 or older'],
  gender: ['Woman', 'Man', 'Non-binary', 'Self-described'],
  region: ['North America', 'Latin America', 'Europe', 'Africa', 'Middle East', 'Asia Pacific'],
  level: ['Individual contributor', 'Team lead', 'Manager', 'Senior leader'],
  tenure: ['Under 1 year', '1 to 3 years', '3 to 10 years', 'Over 10 years'],
};

export const STUDY_SCHEMA = `
CREATE TABLE IF NOT EXISTS studies(
  id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, org TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open', created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS study_participants(
  study_id INTEGER NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
  person_id INTEGER REFERENCES people(id) ON DELETE SET NULL,
  pid TEXT UNIQUE NOT NULL, consent_version TEXT NOT NULL, consented TEXT NOT NULL, withdrawn TEXT,
  demographics_json TEXT NOT NULL DEFAULT '{}', team_circle_id INTEGER REFERENCES circles(id) ON DELETE SET NULL,
  enrolled TEXT NOT NULL, PRIMARY KEY(study_id, pid));
CREATE INDEX IF NOT EXISTS sp_person ON study_participants(person_id);
CREATE TABLE IF NOT EXISTS study_measures(
  study_id INTEGER NOT NULL, pid TEXT NOT NULL, measure TEXT NOT NULL, item_id TEXT NOT NULL, value INTEGER NOT NULL,
  created TEXT NOT NULL, PRIMARY KEY(study_id, pid, measure, item_id));
CREATE TABLE IF NOT EXISTS study_outcome_links(
  token TEXT PRIMARY KEY, study_id INTEGER NOT NULL REFERENCES studies(id) ON DELETE CASCADE,
  circle_id INTEGER NOT NULL REFERENCES circles(id) ON DELETE CASCADE, wave TEXT NOT NULL, created TEXT NOT NULL, used TEXT);
CREATE TABLE IF NOT EXISTS study_outcomes(
  study_id INTEGER NOT NULL, circle_id INTEGER NOT NULL, wave TEXT NOT NULL, ratings_json TEXT NOT NULL,
  objective_json TEXT NOT NULL, created TEXT NOT NULL, PRIMARY KEY(study_id, circle_id, wave));
`;

const rid = (prefix) => prefix + crypto.randomBytes(5).toString('hex');

export function registerStudy({ api, db, auth, requireAdmin, HttpError, today, addDays, clean, code, token, limit, I, S, loadLatestGraded, reviewsFor }) {
  const q = (sql, ...a) => db.prepare(sql).get(...a);
  const all = (sql, ...a) => db.prepare(sql).all(...a);
  const run = (sql, ...a) => db.prepare(sql).run(...a);
  const bad = (m) => new HttpError(400, m);
  const studyBy = (c) => { const s = q('SELECT * FROM studies WHERE code=?', String(c || '').toUpperCase()); if (!s) throw new HttpError(404, 'That study code was not found.'); return s; };
  const partOf = (s, pid) => q('SELECT * FROM study_participants WHERE study_id=? AND person_id=? AND withdrawn IS NULL', s.id, pid);

  // ---- public ----
  api.get('/study/:code', (req, res) => {
    const s = studyBy(req.params.code);
    res.json({ code: s.code, name: s.name, org: s.org, status: s.status, consentVersion: CONSENT_VERSION, ipip: MINI_IPIP.map(({ id, text }) => ({ id, text })), ipipScale: IPIP_SCALE, demographics: DEMOGRAPHICS, retestDays: RETEST_DAYS });
  });

  api.post('/study/:code/enroll', limit(20, 60000), (req, res) => {
    const p = auth(req); const s = studyBy(req.params.code);
    if (s.status !== 'open') throw bad('This study is not enrolling right now.');
    if (req.body?.consent !== true || req.body?.consentVersion !== CONSENT_VERSION) throw bad('Please read and accept the research consent to join.');
    if (partOf(s, p.id)) return res.json({ ok: true, already: true });
    const demo = {};
    for (const [k, opts] of Object.entries(DEMOGRAPHICS)) { const v = req.body?.demographics?.[k]; if (v && opts.includes(v)) demo[k] = v; }
    run('INSERT INTO study_participants(study_id,person_id,pid,consent_version,consented,demographics_json,enrolled) VALUES(?,?,?,?,?,?,?)',
      s.id, p.id, rid('P'), CONSENT_VERSION, new Date().toISOString(), JSON.stringify(demo), today());
    res.status(201).json({ ok: true });
  });

  api.post('/study/:code/ipip', limit(20, 60000), (req, res) => {
    const p = auth(req); const s = studyBy(req.params.code); const sp = partOf(s, p.id);
    if (!sp) throw bad('Join the study first.');
    const a = req.body?.answers || {};
    if (!MINI_IPIP.every((it) => Number.isInteger(a[it.id]) && a[it.id] >= 1 && a[it.id] <= 5)) throw bad('Please answer all 20 statements.');
    const ins = db.prepare('INSERT OR REPLACE INTO study_measures VALUES(?,?,?,?,?,?)');
    db.transaction(() => { for (const it of MINI_IPIP) ins.run(s.id, sp.pid, 'mini_ipip', it.id, a[it.id], today()); })();
    res.json({ ok: true });
  });

  api.post('/study/:code/team', (req, res) => {
    const p = auth(req); const s = studyBy(req.params.code); const sp = partOf(s, p.id);
    if (!sp) throw bad('Join the study first.');
    const c = q('SELECT c.id FROM circles c JOIN circle_members m ON m.circle_id=c.id WHERE c.slug=? AND m.person_id=?', clean(req.body?.slug, 80), p.id);
    if (!c) throw bad('Choose a circle you belong to.');
    run('UPDATE study_participants SET team_circle_id=? WHERE study_id=? AND pid=?', c.id, s.id, sp.pid);
    res.json({ ok: true });
  });

  api.post('/study/:code/withdraw', (req, res) => {
    const p = auth(req); const s = studyBy(req.params.code); const sp = partOf(s, p.id);
    if (!sp) throw bad('You are not in this study.');
    db.transaction(() => {
      run('DELETE FROM study_measures WHERE study_id=? AND pid=?', s.id, sp.pid);
      run("UPDATE study_participants SET withdrawn=?, demographics_json='{}', team_circle_id=NULL, person_id=NULL WHERE study_id=? AND pid=?", today(), s.id, sp.pid);
    })();
    res.json({ ok: true });
  });

  // ---- manager outcome form ----
  api.get('/study/outcome/:token', (req, res) => {
    const l = q('SELECT l.*, c.name circle, s.name study FROM study_outcome_links l JOIN circles c ON c.id=l.circle_id JOIN studies s ON s.id=l.study_id WHERE l.token=?', req.params.token);
    if (!l) throw new HttpError(404, 'This link was not found.');
    res.json({ team: l.circle, study: l.study, wave: l.wave, used: !!l.used, items: OUTCOME_ITEMS, objective: OBJECTIVE_FIELDS });
  });
  api.post('/study/outcome/:token', limit(10, 60000), (req, res) => {
    const l = q('SELECT * FROM study_outcome_links WHERE token=?', req.params.token);
    if (!l) throw new HttpError(404, 'This link was not found.');
    if (l.used) throw bad('This team has already been rated for this wave. Thank you.');
    const r = req.body?.ratings || {};
    if (!OUTCOME_ITEMS.every((it) => Number.isInteger(r[it.id]) && r[it.id] >= 1 && r[it.id] <= 7)) throw bad('Please rate all six statements.');
    const obj = {};
    for (const f of OBJECTIVE_FIELDS) { const v = req.body?.objective?.[f.id]; if (v === '' || v == null) continue; const n = Number(v); if (!Number.isFinite(n) || n < f.min || n > f.max) throw bad(`Check: ${f.label}.`); obj[f.id] = n; }
    db.transaction(() => {
      run('INSERT OR REPLACE INTO study_outcomes VALUES(?,?,?,?,?,?)', l.study_id, l.circle_id, l.wave, JSON.stringify(Object.fromEntries(OUTCOME_ITEMS.map((it) => [it.id, r[it.id]]))), JSON.stringify(obj), today());
      run('UPDATE study_outcome_links SET used=? WHERE token=?', today(), l.token);
    })();
    res.json({ ok: true });
  });

  // ---- coordinator ----
  api.post('/admin/studies', (req, res) => {
    requireAdmin(req);
    const name = clean(req.body?.name, 120); if (!name) throw bad('Name the study.');
    const c = code();
    run('INSERT INTO studies(code,name,org,created) VALUES(?,?,?,?)', c, name, clean(req.body?.org, 120), today());
    res.status(201).json({ code: c });
  });
  api.put('/admin/studies/:code/status', (req, res) => {
    requireAdmin(req); const s = studyBy(req.params.code);
    if (!['open', 'closed'].includes(req.body?.status)) throw bad('Status is open or closed.');
    run('UPDATE studies SET status=? WHERE id=?', req.body.status, s.id); res.json({ ok: true });
  });
  api.post('/admin/studies/:code/outcome-link', (req, res) => {
    requireAdmin(req); const s = studyBy(req.params.code);
    const c = q('SELECT id FROM circles WHERE slug=?', clean(req.body?.slug, 80)); if (!c) throw bad('No circle with that link.');
    const wave = ['t0', 't90'].includes(req.body?.wave) ? req.body.wave : 't0';
    const t = token();
    run('INSERT INTO study_outcome_links VALUES(?,?,?,?,?,NULL)', t, s.id, c.id, wave, today());
    res.status(201).json({ token: t, path: `/study/outcome/${t}` });
  });

  function rowsFor(s) {
    const parts = all('SELECT * FROM study_participants WHERE study_id=? AND withdrawn IS NULL', s.id);
    const teamPid = new Map();
    const out = parts.map((sp) => {
      const graded = sp.person_id ? all("SELECT * FROM assessments WHERE person_id=? AND depth IN ('standard','deep') AND imported=0 ORDER BY id", sp.person_id) : [];
      const first = graded[0] ? loadLatestGraded(graded[0]) : null;
      const later = graded.slice(1).map(loadLatestGraded).find((a) => (Date.parse(a.created) - Date.parse(first.created)) / 86400000 >= 21);
      const rv = sp.person_id ? reviewsFor(sp.person_id) : { reviews: [] };
      const seen = S.scoreSeen(rv.reviews);
      const ipip = Object.fromEntries(all("SELECT item_id, value FROM study_measures WHERE study_id=? AND pid=? AND measure='mini_ipip'", s.id, sp.pid).map((m) => [m.item_id, m.value]));
      if (sp.team_circle_id && !teamPid.has(sp.team_circle_id)) teamPid.set(sp.team_circle_id, 'T' + crypto.createHash('sha256').update(`${s.code}:${sp.team_circle_id}`).digest('hex').slice(0, 10));
      const row = { pid: sp.pid, team: teamPid.get(sp.team_circle_id) ?? null, enrolled: sp.enrolled, ...JSON.parse(sp.demographics_json) };
      if (first) {
        for (const g of I.GRADED) row[`t1_${g.id}`] = first.resp[g.id] ?? null;
        if (first.instinct) for (const r of I.ROLES) row[`inst_${r}`] = first.instinct[r].share;
        row.t1_date = first.created;
      }
      if (later) { for (const g of I.GRADED) row[`t2_${g.id}`] = later.resp[g.id] ?? null; row.t2_date = later.created; }
      row.reviewers = rv.reviews.length;
      for (const r of I.ROLES) { const x = seen.overall?.[r]; row[`seen_${r}`] = x && !x.hidden ? x.level : null; row[`seen_${r}_k`] = x?.k ?? 0; }
      for (const it of MINI_IPIP) row[`ipip_${it.id}`] = ipip[it.id] ?? null;
      return row;
    });
    const teams = [...teamPid.entries()].map(([cid, tp]) => {
      const t = { team: tp, members_in_study: out.filter((r) => r.team === tp).length };
      const hr = all('SELECT rater_id rater, interface, item_no, value FROM handoff_ratings WHERE circle_id=?', cid);
      const hh = S.handoffHealth(hr);
      for (const [k, v] of Object.entries(hh)) { t[`handoff_${k}`] = v.hidden ? null : v.mean; t[`handoff_${k}_raters`] = v.raters; }
      for (const o of all('SELECT * FROM study_outcomes WHERE study_id=? AND circle_id=?', s.id, cid)) {
        for (const [k, v] of Object.entries(JSON.parse(o.ratings_json))) t[`${o.wave}_${k}`] = v;
        for (const [k, v] of Object.entries(JSON.parse(o.objective_json))) t[`${o.wave}_${k}`] = v;
      }
      return t;
    });
    const held = out.length < DEMOGRAPHICS_MIN_N;
    if (held) for (const row of out) for (const k of Object.keys(DEMOGRAPHICS)) delete row[k];
    return { people: out, teams, demographicsHeld: held };
  }

  api.get('/admin/studies/:code/progress', (req, res) => {
    requireAdmin(req); const s = studyBy(req.params.code);
    const { people, teams } = rowsFor(s);
    const withdrawn = q('SELECT COUNT(*) n FROM study_participants WHERE study_id=? AND withdrawn IS NOT NULL', s.id).n;
    const due = all('SELECT enrolled FROM study_participants WHERE study_id=? AND withdrawn IS NULL', s.id).filter((r) => addDays(r.enrolled, RETEST_DAYS) <= today()).length;
    const n = (f) => people.filter(f).length;
    res.json({
      study: { code: s.code, name: s.name, org: s.org, status: s.status }, targets: TARGETS,
      enrolled: people.length, withdrawn, standardDone: n((r) => r.t1_date), ipipDone: n((r) => r.ipip_e1 != null),
      fivePlusReviewers: n((r) => r.reviewers >= TARGETS.reviewersEach), teamLinked: n((r) => r.team),
      teams: teams.length, teamsWith3: teams.filter((t) => t.members_in_study >= 3).length,
      outcomesT0: teams.filter((t) => t.t0_o_overall != null).length, outcomesT90: teams.filter((t) => t.t90_o_overall != null).length,
      retestsDue: due, retestsDone: n((r) => r.t2_date),
    });
  });

  api.get('/admin/studies/:code/export', (req, res) => {
    requireAdmin(req); const s = studyBy(req.params.code);
    const data = rowsFor(s);
    const which = req.query.table === 'teams' ? data.teams : data.people;
    if (req.query.format === 'csv') {
      const cols = [...new Set(which.flatMap((r) => Object.keys(r)))];
      const esc = (v) => (v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
      res.type('text/csv').send([cols.join(','), ...which.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n'));
    } else res.json({ study: s.code, exported: new Date().toISOString(), consentVersion: CONSENT_VERSION, ...data });
  });

  // ---- for /api/me ----
  return function studyStatus(p) {
    const rows = all('SELECT sp.*, s.code, s.name FROM study_participants sp JOIN studies s ON s.id=sp.study_id WHERE sp.person_id=? AND sp.withdrawn IS NULL', p.id);
    return rows.map((sp) => {
      const ipip = q("SELECT COUNT(*) n FROM study_measures WHERE study_id=? AND pid=? AND measure='mini_ipip'", sp.study_id, sp.pid).n === MINI_IPIP.length;
      const graded = all("SELECT created FROM assessments WHERE person_id=? AND depth IN ('standard','deep') AND imported=0 ORDER BY id", p.id);
      const retestDue = addDays(sp.enrolled, RETEST_DAYS);
      const retestDone = graded.length >= 2 && (Date.parse(graded[graded.length - 1].created) - Date.parse(graded[0].created)) / 86400000 >= 21;
      const steps = [
        { id: 'standard', done: graded.length >= 1 }, { id: 'ipip', done: ipip }, { id: 'reviewers', done: reviewsFor(p.id).reviews.length >= TARGETS.reviewersEach },
        { id: 'team', done: !!sp.team_circle_id }, { id: 'retest', done: retestDone, due: retestDue },
      ];
      return { code: sp.code, name: sp.name, steps, next: steps.find((x) => !x.done)?.id ?? null };
    });
  };
}
