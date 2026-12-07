import express from 'express';
import compression from 'compression';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.js';
import * as I from './items.js';
import * as S from './scoring.js';
import * as PM from './psychometrics.js';
import { registerStudy, STUDY_SCHEMA } from './study.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(here, '..', 'public');
const GRADED_IDS = I.GRADED.map((g) => g.id);
const CTX_IDS = I.CONTEXT_ITEMS.map((c) => c.id);
const TRIAL_DAYS = 30;
const CAPS = { trial: 10, tribe: 25 }; // trial cap from the v3 spec, Tribe cap from the live pricing page
const DEPTHS = ['quick', 'standard', 'deep'];

const today = () => new Date().toISOString().slice(0, 10);
const addDays = (iso, d) => new Date(Date.parse(iso) + d * 86400000).toISOString().slice(0, 10);
const token = (n = 18) => crypto.randomBytes(n).toString('base64url');
const code = () => Array.from(crypto.randomBytes(6), (b) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('');
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const isScore = (v) => Number.isInteger(v) && v >= 0 && v <= 6;
const clean = (s, max) => (typeof s === 'string' ? s.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

class HttpError extends Error { constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; } }
const bad = (m) => new HttpError(400, m);

export function createApp({ dbPath = ':memory:', basePath = process.env.BASE_PATH ?? '/flow-circuit', adminKey = process.env.ADMIN_KEY } = {}) {
  const db = openDb(dbPath);
  db.exec(STUDY_SCHEMA);
  const app = express();
  app.disable('x-powered-by');
  app.use(compression());
  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "default-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    });
    next();
  });

  // Minimal in-memory rate limit for write calls.
  const hits = new Map();
  // Drop stale rate-limit entries so the map cannot grow without bound.
  setInterval(() => { const now = Date.now(); for (const [k, arr] of hits) if (!arr.some((t) => now - t < 60000)) hits.delete(k); }, 60000).unref();
  const limit = (max, windowMs) => (req, res, next) => {
    // Bucket by client and concrete path: one reviewer link being hammered never blocks another person's link.
    const k = `${req.ip}|${req.baseUrl}${req.path}`;
    const now = Date.now();
    const arr = (hits.get(k) ?? []).filter((t) => now - t < windowMs);
    if (arr.length >= max) return next(new HttpError(429, 'Too many requests. Please wait a minute and try again.'));
    arr.push(now); hits.set(k, arr); next();
  };

  const api = express.Router();
  api.use(express.json({ limit: '100kb' }));
  api.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); }); // personal data: never cached

  // ---------- helpers ----------
  const q = (sql, ...a) => db.prepare(sql).get(...a);
  const all = (sql, ...a) => db.prepare(sql).all(...a);
  const run = (sql, ...a) => db.prepare(sql).run(...a);

  function auth(req) {
    const t = req.get('x-owner-token');
    const p = t ? q('SELECT * FROM people WHERE owner_token=?', t) : null;
    if (!p) throw new HttpError(401, 'Please start from the home page so we know who you are.');
    return p;
  }
  function access(p) {
    if (p.plan === 'tribe') return { ok: true, plan: 'tribe', cap: CAPS.tribe };
    // Study participants keep full access for as long as they stay in a study (the study runs past the 30-day trial).
    if (q('SELECT 1 FROM study_participants WHERE person_id=? AND withdrawn IS NULL', p.id)) return { ok: true, plan: 'study', cap: CAPS.tribe };
    if (p.plan === 'trial' && p.trial_started) {
      const ends = addDays(p.trial_started, TRIAL_DAYS);
      const daysLeft = Math.ceil((Date.parse(ends) - Date.parse(today())) / 86400000);
      if (daysLeft >= 0) return { ok: true, plan: 'trial', ends, daysLeft, cap: CAPS.trial };
      return { ok: false, reason: 'trial_ended', ends };
    }
    return { ok: false, reason: 'no_trial' };
  }
  const requireAccess = (p) => {
    const a = access(p);
    if (!a.ok) throw new HttpError(402, a.reason === 'trial_ended' ? 'Your free 30 days have ended.' : 'Start your free 30 days to use this.', { reason: a.reason });
    return a;
  };

  function loadAssessment(a) {
    if (!a) return null;
    const resp = Object.fromEntries(all('SELECT item_id,value FROM responses WHERE assessment_id=?', a.id).map((r) => [r.item_id, r.value]));
    return { ...a, resp, instinct: a.instinct_json ? JSON.parse(a.instinct_json) : null };
  }
  const latest = (pid) => loadAssessment(q('SELECT * FROM assessments WHERE person_id=? ORDER BY id DESC LIMIT 1', pid));
  const hasGraded = (A) => A && GRADED_IDS.every((id) => id in A.resp);

  function reviewsFor(pid) {
    const link = q('SELECT * FROM review_links WHERE subject_id=?', pid);
    if (!link) return { link: null, reviews: [], notes: [] };
    const rows = all('SELECT id, relationship_tag FROM reviews WHERE link_id=?', link.id);
    const reviews = rows.map((r) => ({
      tag: r.relationship_tag,
      answers: Object.fromEntries(all('SELECT item_id,value FROM review_responses WHERE review_id=?', r.id).map((x) => [x.item_id, x.value])),
    }));
    const noteRows = all('SELECT n.note, n.signed_name FROM review_notes n JOIN reviews r ON r.id=n.review_id WHERE r.link_id=?', link.id);
    return { link, reviews, noteRows };
  }
  // A lone anonymous note is hidden: with one author it identifies the author.
  function visibleNotes(noteRows) {
    if (!noteRows?.length) return [];
    if (noteRows.length === 1 && !noteRows[0].signed_name) return [];
    return noteRows.map((n) => ({ note: n.note, signed: n.signed_name || null })).sort((a, b) => a.note.localeCompare(b.note));
  }

  // Live norms: recomputed at most every 10 minutes; percentiles appear only once 300 or more people have a graded result.
  let normsCache = { at: 0, norms: null };
  const norms = () => { if (Date.now() - normsCache.at > 600000) normsCache = { at: Date.now(), norms: PM.compute(db).norms }; return normsCache.norms; };

  function buildMe(p) {
    const A = latest(p.id);
    const acc = access(p);
    const me = { person: { name: p.name, plan: p.plan, access: acc, humor: !!p.humor, edition: p.edition || 'corporate' }, assessment: null };
    if (A) {
      me.assessment = { depth: A.depth, created: A.created, imported: !!A.imported, retake_due: addDays(A.created, 30) };
      me.instinct = A.instinct;
      if (hasGraded(A)) {
        me.practice = S.scorePractice(A.resp);
        const nm = norms();
        for (const r of I.ROLES) me.practice[r].percentile = PM.percentile(nm?.[r], me.practice[r].level);
        me.matched = S.practiceMatched(A.resp);
      }
      if (A.depth === 'deep' && CTX_IDS.every((id) => id in A.resp)) me.context = S.scoreContext(A.resp);
    }
    const rv = reviewsFor(p.id);
    me.link = rv.link ? { token: rv.link.token } : null;
    if (acc.ok) {
      me.counter = { answered: rv.reviews.length, needed: S.MIN_REVIEWERS };
      me.seen = S.scoreSeen(rv.reviews);
      me.notes = rv.reviews.length >= 3 ? visibleNotes(rv.noteRows) : [];
      me.gaps = S.gapReport({ instinct: me.instinct, practice: me.practice, matched: me.matched, seen: me.seen });
    } else {
      me.locked = acc.reason;
    }
    // Previous assessments, newest first, excluding the latest: lets the person compare with their previous self.
    me.history = all('SELECT * FROM assessments WHERE person_id=? ORDER BY id DESC LIMIT 6', p.id).slice(1).map((row) => {
      const H = loadAssessment(row);
      return {
        depth: H.depth, created: H.created,
        instinct: H.instinct ? Object.fromEntries(I.ROLES.map((r) => [r, H.instinct[r].share])) : null,
        practice: hasGraded(H) ? Object.fromEntries(I.ROLES.map((r) => [r, S.scorePractice(H.resp)[r].level])) : null,
      };
    });
    me.study = studyStatus(p);
    me.pulses = all('SELECT month, values_json FROM pulses WHERE person_id=? ORDER BY month', p.id).map((r) => ({ month: r.month, values: JSON.parse(r.values_json) }));
    me.circles = all(`SELECT c.id, c.name, c.slug, c.type, c.owner_id, m.visibility FROM circles c JOIN circle_members m ON m.circle_id=c.id WHERE m.person_id=? ORDER BY c.id`, p.id)
      .map((c) => {
        const members = all('SELECT COUNT(*) n FROM circle_members WHERE circle_id=?', c.id)[0].n;
        const ready = access(q('SELECT * FROM people WHERE id=?', c.owner_id)).ok && selectForMap(completedMembers(c)).mode !== 'locked';
        return { name: c.name, slug: c.slug, type: c.type, visibility: c.visibility, members, ready };
      });
    return me;
  }

  // ---------- public config ----------
  api.get('/config', (req, res) => {
    res.json({
      roles: I.ROLES, roleInfo: I.ROLE_INFO, scale: I.SCALE, bands: S.BANDS, quick: I.QUICK,
      graded: I.GRADED.map((g) => ({ id: g.id, role: g.role, text: g.self })),
      context: I.CONTEXT_ITEMS.map((c) => ({ id: c.id, role: c.role, context: c.context, text: c.self })),
      contexts: I.CONTEXTS, collective: I.COLLECTIVE_ITEMS, handoffs: I.HANDOFFS, handoffItems: I.HANDOFF_ITEMS,
      pulse: I.PULSE_ITEMS, relationships: I.RELATIONSHIPS, groupLabel: I.GROUP_LABEL, gapActions: I.GAP_ACTIONS,
      circleTypes: ['Work team', 'Founding pair', 'Family', 'Community', 'Creative partnership'],
      trialDays: TRIAL_DAYS, minReviewers: S.MIN_REVIEWERS, teamMinNamed: S.TEAM_MIN_NAMED, teamMinAggregate: S.TEAM_MIN_AGGREGATE,
      plans: [
        { id: 'explorer', name: 'Explorer', price: 'Free', note: 'Assessment, role profile, shareable card, printable report.' },
        { id: 'tribe', name: 'Tribe', price: '$29 per member per month', note: 'Up to 25 members. 360, team map, handoff health. 30 days free, no card.' },
        { id: 'enterprise', name: 'Enterprise', price: 'Custom', note: 'Multi team views and organization reporting.' },
      ],
    });
  });

  // ---------- people ----------
  api.post('/people', limit(60, 60000), (req, res) => {
    const name = clean(req.body.name, 80);
    if (!name) throw bad('Please tell us what to call you.');
    if (req.body.accept_terms !== true) throw bad('Please confirm the development use statement to continue.');
    const email = clean(req.body.email, 160);
    if (email && !EMAIL.test(email)) throw bad('That email does not look right.');
    const t = token(24);
    const r = run('INSERT INTO people(name,email,owner_token,terms_accepted,created) VALUES(?,?,?,?,?)', name, email || null, t, today(), today());
    res.status(201).json({ id: r.lastInsertRowid, owner_token: t });
  });

  // Carry over a result from the existing app: five shares, no answers.
  api.post('/import/quick-read', limit(20, 60000), (req, res) => {
    const name = clean(req.body.name, 80);
    if (!name || req.body.accept_terms !== true) throw bad('Name and the development use confirmation are required.');
    const sh = req.body.shares;
    if (!sh || !I.ROLES.every((r) => Number.isFinite(sh[r]) && sh[r] >= 0 && sh[r] <= 100)) throw bad('Send five shares, one per role, between 0 and 100.');
    const sum = I.ROLES.reduce((s, r) => s + sh[r], 0);
    if (sum < 95 || sum > 105) throw bad('The five shares should add to about 100.');
    const t = token(24);
    const pid = run('INSERT INTO people(name,owner_token,terms_accepted,created) VALUES(?,?,?,?)', name, t, today(), today()).lastInsertRowid;
    run('INSERT INTO assessments(person_id,depth,imported,instinct_json,created) VALUES(?,?,?,?,?)', pid, 'quick', 1, JSON.stringify(S.sharesFromImported(sh)), (/^\d{4}-\d{2}-\d{2}$/.test(clean(req.body.taken_on, 10)) && !Number.isNaN(Date.parse(req.body.taken_on)) ? req.body.taken_on : today()));
    res.status(201).json({ id: pid, owner_token: t });
  });

  api.post('/trial/start', (req, res) => {
    const p = auth(req);
    const a = access(p);
    if (a.ok) return res.json({ ok: true, access: a });
    if (a.reason === 'trial_ended') throw new HttpError(402, 'Your free 30 days have ended.', { reason: a.reason });
    run("UPDATE people SET plan='trial', trial_started=? WHERE id=?", today(), p.id);
    res.json({ ok: true, access: access(q('SELECT * FROM people WHERE id=?', p.id)) });
  });

  // Live psychometrics for the team running FlowCircuit. Off unless ADMIN_KEY is set.
  const requireAdmin = (req) => {
    if (!adminKey) throw new HttpError(404, 'Not found');
    if (req.get('x-admin-key') !== adminKey) throw new HttpError(403, 'No.');
  };
  const studyStatus = registerStudy({ api, db, auth, requireAdmin, HttpError, today, addDays, clean, code, token, limit, I, S, loadLatestGraded: loadAssessment, reviewsFor });

  api.get('/admin/psychometrics', (req, res) => {
    requireAdmin(req);
    const p = PM.compute(db);
    for (const r of I.ROLES) delete p.norms[r].sorted;
    res.json({ ...p, summary: PM.summarize({ ...p, norms: Object.fromEntries(I.ROLES.map((r) => [r, p.norms[r]])) }) });
  });

  // Billing is not connected in this build. This sets a plan by hand and is off unless ADMIN_KEY is set.
  api.post('/admin/plan', (req, res) => {
    if (!adminKey) throw new HttpError(404, 'Not found');
    if (req.get('x-admin-key') !== adminKey) throw new HttpError(403, 'No.');
    const plan = req.body.plan;
    if (!['explorer', 'trial', 'tribe'].includes(plan)) throw bad('Unknown plan');
    run('UPDATE people SET plan=?, trial_started=COALESCE(?,trial_started) WHERE id=?', plan, req.body.trial_started ?? null, Number(req.body.person_id));
    res.json({ ok: true });
  });

  // ---------- assessments ----------
  api.post('/assessments', limit(30, 60000), (req, res) => {
    const p = auth(req);
    const { depth, quick, graded, context } = req.body;
    if (!DEPTHS.includes(depth)) throw bad('Unknown depth.');
    if (!Array.isArray(quick) || quick.length !== I.QUICK.length) throw bad('Please answer all 12 scenarios.');
    for (const x of quick) if (!I.ROLES.includes(x?.first) || !I.ROLES.includes(x?.second) || x.first === x.second) throw bad('Each scenario needs two different choices.');
    if (depth !== 'quick') {
      if (!graded || !GRADED_IDS.every((id) => isScore(graded[id]))) throw bad('Please answer all 30 statements.');
    }
    if (depth === 'deep' && (!context || !CTX_IDS.every((id) => isScore(context[id])))) throw bad('Please answer all 20 context statements.');
    const instinct = S.scoreQuick(quick);
    db.transaction(() => {
      const id = run('INSERT INTO assessments(person_id,depth,instinct_json,created) VALUES(?,?,?,?)', p.id, depth, JSON.stringify(instinct), today()).lastInsertRowid;
      quick.forEach((x, i) => run('INSERT INTO quick_picks VALUES(?,?,?,?)', id, i, x.first, x.second));
      if (depth !== 'quick') for (const gid of GRADED_IDS) run('INSERT INTO responses VALUES(?,?,?)', id, gid, graded[gid]);
      if (depth === 'deep') for (const cid of CTX_IDS) run('INSERT INTO responses VALUES(?,?,?)', id, cid, context[cid]);
    })();
    res.status(201).json({ ok: true });
  });

  api.get('/me', (req, res) => res.json(buildMe(auth(req))));

  api.post('/me/link', (req, res) => {
    const p = auth(req);
    requireAccess(p);
    let l = q('SELECT * FROM review_links WHERE subject_id=?', p.id);
    if (!l) { run('INSERT INTO review_links(subject_id,token,created) VALUES(?,?,?)', p.id, token(16), today()); l = q('SELECT * FROM review_links WHERE subject_id=?', p.id); }
    res.json({ token: l.token });
  });

  // Humor in reports is off by default and only the account holder can switch it on (spec section 7).
  // Settings the account holder controls. Humor is off by default (spec section 7). Edition: 'corporate' (default) or 'spectrum'.
  api.put('/me/settings', (req, res) => {
    const p = auth(req);
    const { humor, edition } = req.body;
    if (humor === undefined && edition === undefined) throw bad('Nothing to change.');
    if (humor !== undefined && typeof humor !== 'boolean') throw bad('Send humor as true or false.');
    if (edition !== undefined && !['corporate', 'spectrum'].includes(edition)) throw bad('Edition is corporate or spectrum.');
    if (humor !== undefined) run('UPDATE people SET humor=? WHERE id=?', humor ? 1 : 0, p.id);
    if (edition !== undefined) run('UPDATE people SET edition=? WHERE id=?', edition, p.id);
    const q2 = q('SELECT humor, edition FROM people WHERE id=?', p.id);
    res.json({ ok: true, humor: !!q2.humor, edition: q2.edition });
  });

  api.get('/me/export', (req, res) => {
    const p = auth(req);
    const rv = reviewsFor(p.id);
    res.set('Content-Disposition', 'attachment; filename="flowcircuit-export.json"').json({
      person: { name: p.name, email: p.email, plan: p.plan, created: p.created },
      assessments: all('SELECT * FROM assessments WHERE person_id=?', p.id).map((a) => ({ ...loadAssessment(a), instinct_json: undefined })),
      reviews_received: rv.reviews.length >= S.MIN_REVIEWERS ? rv.reviews : { count: rv.reviews.length, note: 'Individual answers are exported only once three or more reviewers have answered.' },
      pulses: buildMe(p).pulses,
    });
  });

  api.delete('/me', (req, res) => {
    const p = auth(req);
    db.transaction(() => {
      for (const c of all('SELECT * FROM circles WHERE owner_id=?', p.id)) {
        const next = q('SELECT person_id FROM circle_members WHERE circle_id=? AND person_id<>? ORDER BY joined, person_id LIMIT 1', c.id, p.id);
        if (next) run('UPDATE circles SET owner_id=? WHERE id=?', next.person_id, c.id);
        else run('DELETE FROM circles WHERE id=?', c.id);
      }
      run('DELETE FROM collective_ratings WHERE rater_id=?', p.id);
      run('DELETE FROM handoff_ratings WHERE rater_id=?', p.id);
      // Deleting an account withdraws the person from every study and removes their study data.
      for (const sp of all('SELECT study_id, pid FROM study_participants WHERE person_id=?', p.id)) {
        run('DELETE FROM study_measures WHERE study_id=? AND pid=?', sp.study_id, sp.pid);
        run("UPDATE study_participants SET withdrawn=?, demographics_json='{}', team_circle_id=NULL, person_id=NULL WHERE study_id=? AND pid=?", today(), sp.study_id, sp.pid);
      }
      run('DELETE FROM people WHERE id=?', p.id);
    })();
    res.json({ ok: true });
  });

  api.post('/pulse', limit(20, 60000), (req, res) => {
    const p = auth(req);
    const v = req.body.values;
    if (!v || !I.PULSE_ITEMS.every((i) => isScore(v[i.id]))) throw bad('Please answer all 8 items.');
    const month = today().slice(0, 7);
    run('INSERT INTO pulses(person_id,month,values_json) VALUES(?,?,?) ON CONFLICT(person_id,month) DO UPDATE SET values_json=excluded.values_json', p.id, month, JSON.stringify(v));
    res.status(201).json({ ok: true, month });
  });

  // ---------- reviewer flow (no account) ----------
  api.get('/360/:token', (req, res) => {
    const l = q('SELECT * FROM review_links WHERE token=?', req.params.token);
    if (!l) throw new HttpError(404, 'This link does not look right. Ask the person who sent it to send it again.');
    const subject = q('SELECT name FROM people WHERE id=?', l.subject_id);
    res.json({
      name: subject.name,
      items: I.GRADED.filter((g) => g.other).map((g) => ({ id: g.id, role: g.role, text: g.other.replace('{n}', subject.name) })),
      relationships: I.RELATIONSHIPS, scale: I.SCALE,
    });
  });

  api.post('/360/:token', limit(30, 60000), (req, res) => {
    const l = q('SELECT * FROM review_links WHERE token=?', req.params.token);
    if (!l) throw new HttpError(404, 'This link does not look right.');
    const { tag, answers, note, signed_name, nonce, followup_email } = req.body;
    if (!I.RELATIONSHIPS.some((r) => r.v === tag)) throw bad('Please say how you know them.');
    if (typeof nonce !== 'string' || nonce.length < 16 || nonce.length > 80) throw bad('Something went wrong in your browser. Please reload and try again.');
    const ids = I.MATCHED_IDS;
    if (!answers || !ids.every((id) => id in answers && (answers[id] === null || isScore(answers[id])))) throw bad('Please answer every statement, or choose "I have not seen this".');
    const email = clean(followup_email, 160);
    if (email && !EMAIL.test(email)) throw bad('That email does not look right.');
    const noteText = clean(note, 500);
    const signed = noteText ? clean(signed_name, 60) : '';
    const nh = sha(nonce);
    if (q('SELECT 1 FROM submission_guard WHERE link_id=? AND nonce_hash=?', l.id, nh)) throw new HttpError(409, 'It looks like you already answered from this browser. Thank you.');
    db.transaction(() => {
      run('INSERT INTO submission_guard VALUES(?,?)', l.id, nh);
      const rid = run('INSERT INTO reviews(link_id,relationship_tag,day) VALUES(?,?,?)', l.id, tag, today()).lastInsertRowid;
      for (const id of ids) run('INSERT INTO review_responses VALUES(?,?,?)', rid, id, answers[id]);
      if (noteText) run('INSERT INTO review_notes VALUES(?,?,?)', rid, noteText, signed || null);
      if (email) run('INSERT INTO reviewer_followups VALUES(?,?)', email, today());
    })();
    res.status(201).json({ ok: true });
  });

  // ---------- circles ----------
  function circleBySlug(slug) {
    const c = q('SELECT * FROM circles WHERE slug=?', slug);
    if (!c) throw new HttpError(404, 'We could not find that circle.');
    return c;
  }
  function memberOf(c, p) {
    const m = q('SELECT * FROM circle_members WHERE circle_id=? AND person_id=?', c.id, p.id);
    if (!m) throw new HttpError(403, 'You are not in this circle.');
    return m;
  }
  function completedMembers(c) {
    return all(`SELECT m.person_id, m.visibility, p.name FROM circle_members m JOIN people p ON p.id=m.person_id WHERE m.circle_id=? ORDER BY m.joined, m.person_id`, c.id)
      .map((m) => ({ ...m, A: latest(m.person_id) })).filter((m) => hasGraded(m.A))
      .map((m) => ({ ...m, levels: Object.fromEntries(I.ROLES.map((r) => [r, S.scorePractice(m.A.resp)[r].level])) }));
  }
  function selectForMap(members) {
    const agg = members.filter((m) => m.visibility === 'named' || m.visibility === 'aggregate');
    const named = members.filter((m) => m.visibility === 'named');
    if (agg.length >= S.TEAM_MIN_AGGREGATE) return { mode: 'aggregate', used: agg };
    if (named.length >= S.TEAM_MIN_NAMED) return { mode: 'named', used: named };
    return { mode: 'locked', used: [], aggCount: agg.length, namedCount: named.length };
  }
  function performedFor(c) {
    const rows = all('SELECT rater_id,item_id,value FROM collective_ratings WHERE circle_id=?', c.id);
    const byRater = {};
    for (const r of rows) (byRater[r.rater_id] ||= {})[r.item_id] = r.value;
    const raters = Object.values(byRater);
    if (raters.length < S.MIN_REVIEWERS) return { raters: raters.length, hidden: true };
    const out = {};
    for (const role of I.ROLES) {
      const ids = I.COLLECTIVE_ITEMS.filter((i) => i.role === role).map((i) => i.id);
      const per = raters.map((r) => S.mean(ids.map((id) => r[id]).filter((x) => x != null))).filter((x) => x != null);
      out[role] = per.length >= S.MIN_REVIEWERS ? S.mean(per) : null;
    }
    return { raters: raters.length, byRole: out };
  }
  function circleView(c, viewer) {
    const mine = memberOf(c, viewer);
    const owner = q('SELECT * FROM people WHERE id=?', c.owner_id);
    const acc = access(owner);
    const all_members = all('SELECT person_id FROM circle_members WHERE circle_id=?', c.id).length;
    const base = { name: c.name, slug: c.slug, type: c.type, isOwner: c.owner_id === viewer.id, join_code: c.owner_id === viewer.id ? c.join_code : undefined, members: all_members, you: { visibility: mine.visibility } };
    if (!acc.ok) return { ...base, locked: acc.reason };
    const members = completedMembers(c);
    const sel = selectForMap(members);
    const view = { ...base, access: { plan: acc.plan, daysLeft: acc.daysLeft }, completed: members.length, mapMode: sel.mode };
    if (sel.mode === 'locked') {
      view.needs = { named: S.TEAM_MIN_NAMED, aggregate: S.TEAM_MIN_AGGREGATE, namedCount: sel.namedCount, aggCount: sel.aggCount };
    } else {
      const performed = performedFor(c);
      const levelsList = sel.used.map((m) => m.levels);
      view.map = S.teamMap(levelsList, performed.byRole ?? {}, S.normCuts(norms()));
      view.capacity = Object.fromEntries(I.ROLES.map((r) => [r, S.capacity(levelsList.map((l) => l[r]))]));
      view.performed = performed;
      view.capacityVsPerformed = performed.byRole ? Object.fromEntries(I.ROLES.map((r) => [r, S.capacityVsPerformed(view.capacity[r], performed.byRole[r])])) : null;
      view.counted = sel.used.length;
      // Instinct against Practice divergence: a count only, never names (spec 4.2).
      view.divergent = sel.used.filter((m) => {
        const g = S.gapReport({ instinct: m.A.instinct, practice: S.scorePractice(m.A.resp) });
        return g.instinctVsPractice.length > 0;
      }).length;
      // Team pressure shift from Deep members only: mean change from calm to pressure per function.
      const deep = sel.used.filter((m) => m.A.depth === 'deep' && I.CONTEXT_ITEMS.every((c) => c.id in m.A.resp));
      if (deep.length >= S.MIN_REVIEWERS) {
        view.pressure = { n: deep.length, shift: Object.fromEntries(I.ROLES.map((r) => [r, S.mean(deep.map((m) => m.A.resp[`ctx_pressure_${r}`] - m.A.resp[`ctx_calm_${r}`]))])) };
      } else view.pressure = { n: deep.length, hidden: true };
      // Flicker: how much members' monthly pulses swing (the panic and elation cycle). Only with 3 or more counted members who have 2 or more months.
      const swings = sel.used.map((m) => {
        const rows = all('SELECT values_json FROM pulses WHERE person_id=? ORDER BY month', m.person_id).map((r) => JSON.parse(r.values_json));
        if (rows.length < 2) return null;
        const per = rows.slice(1).map((v, i) => S.mean(I.PULSE_ITEMS.map((it) => Math.abs(v[it.id] - rows[i][it.id]))));
        return S.mean(per);
      }).filter((x) => x != null);
      view.flicker = swings.length >= S.MIN_REVIEWERS ? { n: swings.length, swing: S.mean(swings) } : { n: swings.length, hidden: true };
      if (sel.mode === 'named') view.people = sel.used.map((m) => ({ name: m.name, bands: Object.fromEntries(I.ROLES.map((r) => [r, S.band(m.levels[r])])) }));
    }
    view.handoffs = S.handoffHealth(all('SELECT rater_id AS rater, interface, item_no, value FROM handoff_ratings WHERE circle_id=?', c.id));
    return view;
  }

  api.post('/circles', limit(20, 60000), (req, res) => {
    const p = auth(req);
    const acc = requireAccess(p);
    const name = clean(req.body.name, 80);
    const type = req.body.type;
    if (!name) throw bad('Please name the circle.');
    if (!['Work team', 'Founding pair', 'Family', 'Community', 'Creative partnership'].includes(type)) throw bad('Pick a circle type.');
    let parent = null;
    if (req.body.parent_slug) { parent = circleBySlug(req.body.parent_slug); if (parent.owner_id !== p.id) throw new HttpError(403, 'Only the owner of the parent circle can add a sub circle.'); }
    const slug = token(6).toLowerCase();
    db.transaction(() => {
      const id = run('INSERT INTO circles(type,name,slug,join_code,parent_id,owner_id,created) VALUES(?,?,?,?,?,?,?)', type, name, slug, code(), parent?.id ?? null, p.id, today()).lastInsertRowid;
      run('INSERT INTO circle_members VALUES(?,?,?,?)', id, p.id, 'named', today());
    })();
    res.status(201).json({ slug, cap: acc.cap });
  });

  api.post('/circles/join', limit(30, 60000), (req, res) => {
    const p = auth(req);
    const c = q('SELECT * FROM circles WHERE join_code=?', clean(req.body.code, 12).toUpperCase());
    if (!c) throw new HttpError(404, 'That team code did not match. Check it with the person who gave it to you.');
    if (!['named', 'aggregate', 'hidden'].includes(req.body.visibility)) throw bad('Choose how you want to be shown.');
    const owner = q('SELECT * FROM people WHERE id=?', c.owner_id);
    const acc = access(owner);
    const count = q('SELECT COUNT(*) n FROM circle_members WHERE circle_id=?', c.id).n;
    const already = q('SELECT 1 FROM circle_members WHERE circle_id=? AND person_id=?', c.id, p.id);
    if (!already && acc.ok && count >= acc.cap) throw new HttpError(409, `This circle is full (${acc.cap} members on its current plan).`);
    run('INSERT INTO circle_members VALUES(?,?,?,?) ON CONFLICT(circle_id,person_id) DO UPDATE SET visibility=excluded.visibility', c.id, p.id, req.body.visibility, today());
    res.status(201).json({ slug: c.slug });
  });

  api.put('/circles/:slug/visibility', (req, res) => {
    const p = auth(req); const c = circleBySlug(req.params.slug); memberOf(c, p);
    if (!['named', 'aggregate', 'hidden'].includes(req.body.visibility)) throw bad('Choose how you want to be shown.');
    run('UPDATE circle_members SET visibility=? WHERE circle_id=? AND person_id=?', req.body.visibility, c.id, p.id);
    res.json({ ok: true });
  });

  api.delete('/circles/:slug/membership', (req, res) => {
    const p = auth(req); const c = circleBySlug(req.params.slug); memberOf(c, p);
    run('DELETE FROM circle_members WHERE circle_id=? AND person_id=?', c.id, p.id);
    run('DELETE FROM collective_ratings WHERE circle_id=? AND rater_id=?', c.id, p.id);
    run('DELETE FROM handoff_ratings WHERE circle_id=? AND rater_id=?', c.id, p.id);
    res.json({ ok: true });
  });

  api.get('/circles/:slug', (req, res) => {
    const p = auth(req); const c = circleBySlug(req.params.slug);
    res.json(circleView(c, p));
  });

  api.post('/circles/:slug/collective', limit(30, 60000), (req, res) => {
    const p = auth(req); const c = circleBySlug(req.params.slug); memberOf(c, p);
    const a = req.body.answers;
    if (!a || !I.COLLECTIVE_ITEMS.every((i) => i.id in a && (a[i.id] === null || isScore(a[i.id])))) throw bad('Please answer all 15 statements, or choose "I have not seen this".');
    db.transaction(() => { for (const i of I.COLLECTIVE_ITEMS) run('INSERT INTO collective_ratings VALUES(?,?,?,?) ON CONFLICT DO UPDATE SET value=excluded.value', c.id, p.id, i.id, a[i.id]); })();
    res.status(201).json({ ok: true });
  });

  api.post('/circles/:slug/handoff', limit(30, 60000), (req, res) => {
    const p = auth(req); const c = circleBySlug(req.params.slug); memberOf(c, p);
    const h = req.body.ratings;
    if (!h || typeof h !== 'object') throw bad('Please rate at least one handoff.');
    db.transaction(() => {
      for (const f of I.HANDOFFS) for (const it of I.HANDOFF_ITEMS) {
        const v = h[f.id]?.[it.no];
        if (v === undefined) continue;
        if (!(v === null || isScore(v))) throw bad('Ratings run from 0 to 6.');
        run('INSERT INTO handoff_ratings VALUES(?,?,?,?,?) ON CONFLICT DO UPDATE SET value=excluded.value', c.id, p.id, f.id, it.no, v);
      }
    })();
    res.status(201).json({ ok: true });
  });

  // Organization view: circles only, never people. A circle shows only with 5 or more consenting completed members.
  api.get('/circles/:slug/org', (req, res) => {
    const p = auth(req); const c = circleBySlug(req.params.slug);
    if (c.owner_id !== p.id) throw new HttpError(403, 'Only the circle owner can open the organization view.');
    const acc = access(p);
    if (!acc.ok) throw new HttpError(402, 'Start your free 30 days to use this.', { reason: acc.reason });
    const circles = [c, ...all('SELECT * FROM circles WHERE parent_id=?', c.id)];
    res.json({
      circles: circles.map((x) => {
        const agg = completedMembers(x).filter((m) => m.visibility === 'named' || m.visibility === 'aggregate');
        if (agg.length < S.TEAM_MIN_AGGREGATE) return { name: x.name, type: x.type, displayed: false, reason: `Needs ${S.TEAM_MIN_AGGREGATE} members who agreed to be counted. ${agg.length} so far.` };
        return { name: x.name, type: x.type, displayed: true, counted: agg.length, map: S.teamMap(agg.map((m) => m.levels), {}, S.normCuts(norms())) };
      }),
    });
  });

  // ---------- tools ----------
  api.get('/tools/friction', (req, res) => {
    const n = (k) => Number(req.query[k]);
    const v = { minutesPerPersonPerWeek: n('minutes'), people: n('people'), weeks: n('weeks'), hourlyRate: n('rate') };
    if (!Object.values(v).every((x) => Number.isFinite(x) && x >= 0 && x < 1e6)) throw bad('Enter four numbers.');
    res.json(S.frictionDividend(v));
  });

  api.use((req, res, next) => next(new HttpError(404, 'Not found')));

  // ---------- mount ----------
  const router = express.Router();
  router.use('/api', api);
  router.use(express.static(PUBLIC, { index: false, maxAge: '1h', etag: true }));
  const indexHtml = () => fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8').replaceAll('__BASE__', basePath);
  router.get(/.*/, (req, res, next) => {
    if (req.path.includes('.')) return next();
    res.type('html').send(indexHtml());
  });
  app.use(basePath || '/', router);

  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, ...err.extra });
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') return res.status(400).json({ error: 'That request could not be read.' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
  });

  app.locals.db = db;
  return app;
}
