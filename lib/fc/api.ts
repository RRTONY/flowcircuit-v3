// FlowCircuit v3 API. Ported from build 8's server/app.js (Express + SQLite) to TypeScript + Postgres.
// Every rule, message and threshold is unchanged; database calls are now awaited.
import crypto from 'node:crypto';
import type { Db, Row } from './db';
import { HttpError, Router, SECURITY_HEADERS, type Handler, type Req } from './http';
import * as I from './items';
import * as Scoring from './scoring';
import * as PM from './psychometrics';

// scoring.ts is carried over untyped from build 8; use it as an untyped module here.
const S: any = Scoring;
import { registerStudy } from './study';

const GRADED_IDS: string[] = I.GRADED.map((g: any) => g.id);
const CTX_IDS: string[] = I.CONTEXT_ITEMS.map((c: any) => c.id);
const TRIAL_DAYS = 30;
const CAPS = { trial: 10, tribe: 25 }; // trial cap from the v3 spec, Tribe cap from the live pricing page
const DEPTHS = ['quick', 'standard', 'deep'];

export const today = () => new Date().toISOString().slice(0, 10);
export const addDays = (iso: string, d: number) => new Date(Date.parse(iso) + d * 86400000).toISOString().slice(0, 10);
const token = (n = 18) => crypto.randomBytes(n).toString('base64url');
const code = () => Array.from(crypto.randomBytes(6), (b) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('');
const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const isScore = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 6;
export const clean = (s: unknown, max: number) => (typeof s === 'string' ? s.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const bad = (m: string) => new HttpError(400, m);

export type Access = { ok: true; plan: string; cap: number; ends?: string; daysLeft?: number } | { ok: false; reason: string; ends?: string };

export function createApi({ db, adminKey = process.env.ADMIN_KEY }: { db: Db; adminKey?: string }) {
  const api = new Router();
  api.use((req, res) => { res.set(SECURITY_HEADERS); res.set('Cache-Control', 'no-store'); }); // personal data: never cached

  // Minimal in-memory rate limit for write calls (per server instance).
  const hits = new Map<string, number[]>();
  const sweep = setInterval(() => { const now = Date.now(); for (const [k, arr] of hits) if (!arr.some((t) => now - t < 60000)) hits.delete(k); }, 60000);
  sweep.unref?.();
  const limit = (max: number, windowMs: number): Handler => (req) => {
    // Bucket by client and concrete path: one reviewer link being hammered never blocks another person's link.
    const k = `${req.ip}|${req.baseUrl}${req.path}`;
    const now = Date.now();
    const arr = (hits.get(k) ?? []).filter((t) => now - t < windowMs);
    if (arr.length >= max) throw new HttpError(429, 'Too many requests. Please wait a minute and try again.');
    arr.push(now); hits.set(k, arr);
  };

  // ---------- helpers ----------
  const q = (sql: string, ...a: unknown[]) => db.q(sql, ...a);
  const all = (sql: string, ...a: unknown[]) => db.all(sql, ...a);
  const run = (sql: string, ...a: unknown[]) => db.run(sql, ...a);

  async function auth(req: Req): Promise<Row> {
    const t = req.get('x-owner-token');
    const p = t ? await q('SELECT * FROM people WHERE owner_token=?', t) : null;
    if (!p) throw new HttpError(401, 'Please start from the home page so we know who you are.');
    return p;
  }
  async function access(p: Row): Promise<Access> {
    if (p.plan === 'tribe') return { ok: true, plan: 'tribe', cap: CAPS.tribe };
    // Study participants keep full access for as long as they stay in a study (the study runs past the 30-day trial).
    if (await q('SELECT 1 FROM study_participants WHERE person_id=? AND withdrawn IS NULL', p.id)) return { ok: true, plan: 'study', cap: CAPS.tribe };
    if (p.plan === 'trial' && p.trial_started) {
      const ends = addDays(p.trial_started, TRIAL_DAYS);
      const daysLeft = Math.ceil((Date.parse(ends) - Date.parse(today())) / 86400000);
      if (daysLeft >= 0) return { ok: true, plan: 'trial', ends, daysLeft, cap: CAPS.trial };
      return { ok: false, reason: 'trial_ended', ends };
    }
    return { ok: false, reason: 'no_trial' };
  }
  const requireAccess = async (p: Row) => {
    const a = await access(p);
    if (!a.ok) throw new HttpError(402, a.reason === 'trial_ended' ? 'Your free 30 days have ended.' : 'Start your free 30 days to use this.', { reason: a.reason });
    return a;
  };

  async function loadAssessment(a: Row | undefined | null): Promise<any> {
    if (!a) return null;
    const resp = Object.fromEntries((await all('SELECT item_id,value FROM responses WHERE assessment_id=?', a.id)).map((r) => [r.item_id, r.value]));
    return { ...a, resp, instinct: a.instinct_json ? JSON.parse(a.instinct_json) : null };
  }
  const latest = async (pid: number) => loadAssessment(await q('SELECT * FROM assessments WHERE person_id=? ORDER BY id DESC LIMIT 1', pid));
  const hasGraded = (A: any) => A && GRADED_IDS.every((id) => id in A.resp);

  async function reviewsFor(pid: number): Promise<{ link: Row | null; reviews: any[]; noteRows?: Row[]; notes?: never[] }> {
    const link = await q('SELECT * FROM review_links WHERE subject_id=?', pid);
    if (!link) return { link: null, reviews: [], notes: [] };
    const rows = await all('SELECT id, relationship_tag FROM reviews WHERE link_id=? ORDER BY id', link.id);
    const reviews = await Promise.all(rows.map(async (r) => ({
      tag: r.relationship_tag,
      answers: Object.fromEntries((await all('SELECT item_id,value FROM review_responses WHERE review_id=?', r.id)).map((x) => [x.item_id, x.value])),
    })));
    const noteRows = await all('SELECT n.note, n.signed_name FROM review_notes n JOIN reviews r ON r.id=n.review_id WHERE r.link_id=?', link.id);
    return { link, reviews, noteRows };
  }
  // A lone anonymous note is hidden: with one author it identifies the author.
  function visibleNotes(noteRows: Row[] | undefined) {
    if (!noteRows?.length) return [];
    if (noteRows.length === 1 && !noteRows[0].signed_name) return [];
    return noteRows.map((n) => ({ note: n.note, signed: n.signed_name || null })).sort((a, b) => a.note.localeCompare(b.note));
  }

  // Live norms: recomputed at most every 10 minutes; percentiles appear only once 300 or more people have a graded result.
  let normsCache: { at: number; norms: any } = { at: 0, norms: null };
  const norms = async () => { if (Date.now() - normsCache.at > 600000) normsCache = { at: Date.now(), norms: (await PM.compute(db)).norms }; return normsCache.norms; };

  async function buildMe(p: Row) {
    const A = await latest(p.id);
    const acc = await access(p);
    const me: any = { person: { name: p.name, plan: p.plan, access: acc, humor: !!p.humor, edition: p.edition || 'corporate' }, assessment: null };
    if (A) {
      me.assessment = { depth: A.depth, created: A.created, imported: !!A.imported, retake_due: addDays(A.created, 30) };
      me.instinct = A.instinct;
      if (hasGraded(A)) {
        me.practice = S.scorePractice(A.resp);
        const nm = await norms();
        for (const r of I.ROLES) me.practice[r].percentile = PM.percentile(nm?.[r], me.practice[r].level);
        me.matched = S.practiceMatched(A.resp);
      }
      if (A.depth === 'deep' && CTX_IDS.every((id) => id in A.resp)) me.context = S.scoreContext(A.resp);
    }
    const rv = await reviewsFor(p.id);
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
    const hist = (await all('SELECT * FROM assessments WHERE person_id=? ORDER BY id DESC LIMIT 6', p.id)).slice(1);
    me.history = await Promise.all(hist.map(async (row) => {
      const H = await loadAssessment(row);
      return {
        depth: H.depth, created: H.created,
        instinct: H.instinct ? Object.fromEntries(I.ROLES.map((r: string) => [r, H.instinct[r].share])) : null,
        practice: hasGraded(H) ? Object.fromEntries(I.ROLES.map((r: string) => [r, S.scorePractice(H.resp)[r].level])) : null,
      };
    }));
    me.study = await studyStatus(p);
    me.pulses = (await all('SELECT month, values_json FROM pulses WHERE person_id=? ORDER BY month', p.id)).map((r) => ({ month: r.month, values: JSON.parse(r.values_json) }));
    const circles = await all(`SELECT c.id, c.name, c.slug, c.type, c.owner_id, m.visibility FROM circles c JOIN circle_members m ON m.circle_id=c.id WHERE m.person_id=? ORDER BY c.id`, p.id);
    me.circles = await Promise.all(circles.map(async (c) => {
      const members = (await all('SELECT COUNT(*) n FROM circle_members WHERE circle_id=?', c.id))[0].n;
      const ready = (await access((await q('SELECT * FROM people WHERE id=?', c.owner_id))!)).ok && selectForMap(await completedMembers(c)).mode !== 'locked';
      return { name: c.name, slug: c.slug, type: c.type, visibility: c.visibility, members, ready };
    }));
    return me;
  }

  // ---------- public config ----------
  api.get('/config', (req, res) => {
    res.json({
      roles: I.ROLES, roleInfo: I.ROLE_INFO, scale: I.SCALE, bands: S.BANDS, quick: I.QUICK,
      graded: I.GRADED.map((g: any) => ({ id: g.id, role: g.role, text: g.self })),
      context: I.CONTEXT_ITEMS.map((c: any) => ({ id: c.id, role: c.role, context: c.context, text: c.self })),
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
  api.post('/people', limit(60, 60000), async (req, res) => {
    const name = clean(req.body.name, 80);
    if (!name) throw bad('Please tell us what to call you.');
    if (req.body.accept_terms !== true) throw bad('Please confirm the development use statement to continue.');
    const email = clean(req.body.email, 160);
    if (email && !EMAIL.test(email)) throw bad('That email does not look right.');
    const t = token(24);
    const r = await run('INSERT INTO people(name,email,owner_token,terms_accepted,created) VALUES(?,?,?,?,?) RETURNING id', name, email || null, t, today(), today());
    res.status(201).json({ id: r.lastInsertRowid, owner_token: t });
  });

  // Carry over a result from the existing app: five shares, no answers.
  api.post('/import/quick-read', limit(20, 60000), async (req, res) => {
    const name = clean(req.body.name, 80);
    if (!name || req.body.accept_terms !== true) throw bad('Name and the development use confirmation are required.');
    const sh = req.body.shares;
    if (!sh || !I.ROLES.every((r: string) => Number.isFinite(sh[r]) && sh[r] >= 0 && sh[r] <= 100)) throw bad('Send five shares, one per role, between 0 and 100.');
    const sum = I.ROLES.reduce((s: number, r: string) => s + sh[r], 0);
    if (sum < 95 || sum > 105) throw bad('The five shares should add to about 100.');
    const t = token(24);
    const takenOn = /^\d{4}-\d{2}-\d{2}$/.test(clean(req.body.taken_on, 10)) && !Number.isNaN(Date.parse(req.body.taken_on)) ? req.body.taken_on : today();
    const pid = await db.tx(async () => {
      const id = (await run('INSERT INTO people(name,owner_token,terms_accepted,created) VALUES(?,?,?,?) RETURNING id', name, t, today(), today())).lastInsertRowid;
      await run('INSERT INTO assessments(person_id,depth,imported,instinct_json,created) VALUES(?,?,?,?,?)', id, 'quick', 1, JSON.stringify(S.sharesFromImported(sh)), takenOn);
      return id;
    });
    res.status(201).json({ id: pid, owner_token: t });
  });

  api.post('/trial/start', async (req, res) => {
    const p = await auth(req);
    const a = await access(p);
    if (a.ok) return res.json({ ok: true, access: a });
    if (a.reason === 'trial_ended') throw new HttpError(402, 'Your free 30 days have ended.', { reason: a.reason });
    await run("UPDATE people SET plan='trial', trial_started=? WHERE id=?", today(), p.id);
    res.json({ ok: true, access: await access((await q('SELECT * FROM people WHERE id=?', p.id))!) });
  });

  // Live psychometrics for the team running FlowCircuit. Off unless ADMIN_KEY is set.
  const requireAdmin = (req: Req) => {
    if (!adminKey) throw new HttpError(404, 'Not found');
    if (req.get('x-admin-key') !== adminKey) throw new HttpError(403, 'No.');
  };
  const studyStatus = registerStudy({ api, db, auth, requireAdmin, today, addDays, clean, code, token, limit, I, S, loadLatestGraded: loadAssessment, reviewsFor });

  api.get('/admin/psychometrics', async (req, res) => {
    requireAdmin(req);
    const p = await PM.compute(db);
    for (const r of I.ROLES) delete p.norms[r].sorted;
    res.json({ ...p, summary: PM.summarize({ ...p, norms: Object.fromEntries(I.ROLES.map((r: string) => [r, p.norms[r]])) }) });
  });

  // Billing is not connected in this build. This sets a plan by hand and is off unless ADMIN_KEY is set.
  api.post('/admin/plan', async (req, res) => {
    if (!adminKey) throw new HttpError(404, 'Not found');
    if (req.get('x-admin-key') !== adminKey) throw new HttpError(403, 'No.');
    const plan = req.body.plan;
    if (!['explorer', 'trial', 'tribe'].includes(plan)) throw bad('Unknown plan');
    await run('UPDATE people SET plan=?, trial_started=COALESCE(?,trial_started) WHERE id=?', plan, req.body.trial_started ?? null, Number(req.body.person_id));
    res.json({ ok: true });
  });

  // ---------- assessments ----------
  api.post('/assessments', limit(30, 60000), async (req, res) => {
    const p = await auth(req);
    const { depth, quick, graded, context } = req.body;
    if (!DEPTHS.includes(depth)) throw bad('Unknown depth.');
    if (!Array.isArray(quick) || quick.length !== I.QUICK.length) throw bad('Please answer all 12 scenarios.');
    for (const x of quick) if (!I.ROLES.includes(x?.first) || !I.ROLES.includes(x?.second) || x.first === x.second) throw bad('Each scenario needs two different choices.');
    if (depth !== 'quick') {
      if (!graded || !GRADED_IDS.every((id) => isScore(graded[id]))) throw bad('Please answer all 30 statements.');
    }
    if (depth === 'deep' && (!context || !CTX_IDS.every((id) => isScore(context[id])))) throw bad('Please answer all 20 context statements.');
    const instinct = S.scoreQuick(quick);
    await db.tx(async () => {
      const id = (await run('INSERT INTO assessments(person_id,depth,instinct_json,created) VALUES(?,?,?,?) RETURNING id', p.id, depth, JSON.stringify(instinct), today())).lastInsertRowid;
      for (const [i, x] of quick.entries()) await run('INSERT INTO quick_picks VALUES(?,?,?,?)', id, i, x.first, x.second);
      if (depth !== 'quick') for (const gid of GRADED_IDS) await run('INSERT INTO responses VALUES(?,?,?)', id, gid, graded[gid]);
      if (depth === 'deep') for (const cid of CTX_IDS) await run('INSERT INTO responses VALUES(?,?,?)', id, cid, context[cid]);
    });
    res.status(201).json({ ok: true });
  });

  api.get('/me', async (req, res) => res.json(await buildMe(await auth(req))));

  api.post('/me/link', async (req, res) => {
    const p = await auth(req);
    await requireAccess(p);
    let l = await q('SELECT * FROM review_links WHERE subject_id=?', p.id);
    if (!l) {
      await run('INSERT INTO review_links(subject_id,token,created) VALUES(?,?,?) ON CONFLICT(subject_id) DO NOTHING', p.id, token(16), today());
      l = await q('SELECT * FROM review_links WHERE subject_id=?', p.id);
    }
    res.json({ token: l!.token });
  });

  // Settings the account holder controls. Humor is off by default (spec section 7). Edition: 'corporate' (default) or 'spectrum'.
  api.put('/me/settings', async (req, res) => {
    const p = await auth(req);
    const { humor, edition } = req.body;
    if (humor === undefined && edition === undefined) throw bad('Nothing to change.');
    if (humor !== undefined && typeof humor !== 'boolean') throw bad('Send humor as true or false.');
    if (edition !== undefined && !['corporate', 'spectrum'].includes(edition)) throw bad('Edition is corporate or spectrum.');
    if (humor !== undefined) await run('UPDATE people SET humor=? WHERE id=?', humor ? 1 : 0, p.id);
    if (edition !== undefined) await run('UPDATE people SET edition=? WHERE id=?', edition, p.id);
    const q2 = (await q('SELECT humor, edition FROM people WHERE id=?', p.id))!;
    res.json({ ok: true, humor: !!q2.humor, edition: q2.edition });
  });

  api.get('/me/export', async (req, res) => {
    const p = await auth(req);
    const rv = await reviewsFor(p.id);
    const assessments = await Promise.all((await all('SELECT * FROM assessments WHERE person_id=? ORDER BY id', p.id)).map(async (a) => ({ ...(await loadAssessment(a)), instinct_json: undefined })));
    res.set('Content-Disposition', 'attachment; filename="flowcircuit-export.json"').json({
      person: { name: p.name, email: p.email, plan: p.plan, created: p.created },
      assessments,
      reviews_received: rv.reviews.length >= S.MIN_REVIEWERS ? rv.reviews : { count: rv.reviews.length, note: 'Individual answers are exported only once three or more reviewers have answered.' },
      pulses: (await buildMe(p)).pulses,
    });
  });

  api.delete('/me', async (req, res) => {
    const p = await auth(req);
    await db.tx(async () => {
      for (const c of await all('SELECT * FROM circles WHERE owner_id=?', p.id)) {
        const next = await q('SELECT person_id FROM circle_members WHERE circle_id=? AND person_id<>? ORDER BY joined, person_id LIMIT 1', c.id, p.id);
        if (next) await run('UPDATE circles SET owner_id=? WHERE id=?', next.person_id, c.id);
        else await run('DELETE FROM circles WHERE id=?', c.id);
      }
      await run('DELETE FROM collective_ratings WHERE rater_id=?', p.id);
      await run('DELETE FROM handoff_ratings WHERE rater_id=?', p.id);
      // Deleting an account withdraws the person from every study and removes their study data.
      for (const sp of await all('SELECT study_id, pid FROM study_participants WHERE person_id=?', p.id)) {
        await run('DELETE FROM study_measures WHERE study_id=? AND pid=?', sp.study_id, sp.pid);
        await run("UPDATE study_participants SET withdrawn=?, demographics_json='{}', team_circle_id=NULL, person_id=NULL WHERE study_id=? AND pid=?", today(), sp.study_id, sp.pid);
      }
      await run('DELETE FROM people WHERE id=?', p.id);
    });
    res.json({ ok: true });
  });

  api.post('/pulse', limit(20, 60000), async (req, res) => {
    const p = await auth(req);
    const v = req.body.values;
    if (!v || !I.PULSE_ITEMS.every((i: any) => isScore(v[i.id]))) throw bad('Please answer all 8 items.');
    const month = today().slice(0, 7);
    await run('INSERT INTO pulses(person_id,month,values_json) VALUES(?,?,?) ON CONFLICT(person_id,month) DO UPDATE SET values_json=excluded.values_json', p.id, month, JSON.stringify(v));
    res.status(201).json({ ok: true, month });
  });

  // ---------- reviewer flow (no account) ----------
  api.get('/360/:token', async (req, res) => {
    const l = await q('SELECT * FROM review_links WHERE token=?', req.params.token);
    if (!l) throw new HttpError(404, 'This link does not look right. Ask the person who sent it to send it again.');
    const subject = (await q('SELECT name FROM people WHERE id=?', l.subject_id))!;
    res.json({
      name: subject.name,
      items: I.GRADED.filter((g: any) => g.other).map((g: any) => ({ id: g.id, role: g.role, text: g.other.replace('{n}', subject.name) })),
      relationships: I.RELATIONSHIPS, scale: I.SCALE,
    });
  });

  api.post('/360/:token', limit(30, 60000), async (req, res) => {
    const l = await q('SELECT * FROM review_links WHERE token=?', req.params.token);
    if (!l) throw new HttpError(404, 'This link does not look right.');
    const { tag, answers, note, signed_name, nonce, followup_email } = req.body;
    if (!I.RELATIONSHIPS.some((r: any) => r.v === tag)) throw bad('Please say how you know them.');
    if (typeof nonce !== 'string' || nonce.length < 16 || nonce.length > 80) throw bad('Something went wrong in your browser. Please reload and try again.');
    const ids: string[] = I.MATCHED_IDS;
    if (!answers || !ids.every((id) => id in answers && (answers[id] === null || isScore(answers[id])))) throw bad('Please answer every statement, or choose "I have not seen this".');
    const email = clean(followup_email, 160);
    if (email && !EMAIL.test(email)) throw bad('That email does not look right.');
    const noteText = clean(note, 500);
    const signed = noteText ? clean(signed_name, 60) : '';
    const nh = sha(nonce);
    const dup = () => new HttpError(409, 'It looks like you already answered from this browser. Thank you.');
    if (await q('SELECT 1 FROM submission_guard WHERE link_id=? AND nonce_hash=?', l.id, nh)) throw dup();
    try {
      await db.tx(async () => {
        await run('INSERT INTO submission_guard VALUES(?,?)', l.id, nh);
        const rid = (await run('INSERT INTO reviews(link_id,relationship_tag,day) VALUES(?,?,?) RETURNING id', l.id, tag, today())).lastInsertRowid;
        for (const id of ids) await run('INSERT INTO review_responses VALUES(?,?,?)', rid, id, answers[id]);
        if (noteText) await run('INSERT INTO review_notes VALUES(?,?,?)', rid, noteText, signed || null);
        if (email) await run('INSERT INTO reviewer_followups VALUES(?,?)', email, today());
      });
    } catch (e: any) {
      if (e?.code === '23505') throw dup(); // same browser submitted twice at once
      throw e;
    }
    res.status(201).json({ ok: true });
  });

  // ---------- circles ----------
  async function circleBySlug(slug: string) {
    const c = await q('SELECT * FROM circles WHERE slug=?', slug);
    if (!c) throw new HttpError(404, 'We could not find that circle.');
    return c;
  }
  async function memberOf(c: Row, p: Row) {
    const m = await q('SELECT * FROM circle_members WHERE circle_id=? AND person_id=?', c.id, p.id);
    if (!m) throw new HttpError(403, 'You are not in this circle.');
    return m;
  }
  async function completedMembers(c: Row): Promise<any[]> {
    const rows = await all(`SELECT m.person_id, m.visibility, p.name FROM circle_members m JOIN people p ON p.id=m.person_id WHERE m.circle_id=? ORDER BY m.joined, m.person_id`, c.id);
    const withA = await Promise.all(rows.map(async (m) => ({ ...m, A: await latest(m.person_id) })));
    return withA.filter((m) => hasGraded(m.A))
      .map((m) => ({ ...m, levels: Object.fromEntries(I.ROLES.map((r: string) => [r, S.scorePractice(m.A.resp)[r].level])) }));
  }
  function selectForMap(members: any[]) {
    const agg = members.filter((m) => m.visibility === 'named' || m.visibility === 'aggregate');
    const named = members.filter((m) => m.visibility === 'named');
    if (agg.length >= S.TEAM_MIN_AGGREGATE) return { mode: 'aggregate', used: agg };
    if (named.length >= S.TEAM_MIN_NAMED) return { mode: 'named', used: named };
    return { mode: 'locked', used: [] as any[], aggCount: agg.length, namedCount: named.length };
  }
  async function performedFor(c: Row) {
    const rows = await all('SELECT rater_id,item_id,value FROM collective_ratings WHERE circle_id=?', c.id);
    const byRater: Record<string, Record<string, any>> = {};
    for (const r of rows) (byRater[r.rater_id] ||= {})[r.item_id] = r.value;
    const raters = Object.values(byRater);
    if (raters.length < S.MIN_REVIEWERS) return { raters: raters.length, hidden: true };
    const out: Record<string, any> = {};
    for (const role of I.ROLES) {
      const ids = I.COLLECTIVE_ITEMS.filter((i: any) => i.role === role).map((i: any) => i.id);
      const per = raters.map((r) => S.mean(ids.map((id: string) => r[id]).filter((x: any) => x != null))).filter((x: any) => x != null);
      out[role] = per.length >= S.MIN_REVIEWERS ? S.mean(per) : null;
    }
    return { raters: raters.length, byRole: out };
  }
  async function circleView(c: Row, viewer: Row) {
    const mine = await memberOf(c, viewer);
    const owner = (await q('SELECT * FROM people WHERE id=?', c.owner_id))!;
    const acc = await access(owner);
    const all_members = (await all('SELECT person_id FROM circle_members WHERE circle_id=?', c.id)).length;
    const base = { name: c.name, slug: c.slug, type: c.type, isOwner: c.owner_id === viewer.id, join_code: c.owner_id === viewer.id ? c.join_code : undefined, members: all_members, you: { visibility: mine.visibility } };
    if (!acc.ok) return { ...base, locked: acc.reason };
    const members = await completedMembers(c);
    const sel = selectForMap(members);
    const view: any = { ...base, access: { plan: acc.plan, daysLeft: acc.daysLeft }, completed: members.length, mapMode: sel.mode };
    if (sel.mode === 'locked') {
      view.needs = { named: S.TEAM_MIN_NAMED, aggregate: S.TEAM_MIN_AGGREGATE, namedCount: sel.namedCount, aggCount: sel.aggCount };
    } else {
      const performed: any = await performedFor(c);
      const levelsList = sel.used.map((m) => m.levels);
      view.map = S.teamMap(levelsList, performed.byRole ?? {}, S.normCuts(await norms()));
      view.capacity = Object.fromEntries(I.ROLES.map((r: string) => [r, S.capacity(levelsList.map((l: any) => l[r]))]));
      view.performed = performed;
      view.capacityVsPerformed = performed.byRole ? Object.fromEntries(I.ROLES.map((r: string) => [r, S.capacityVsPerformed(view.capacity[r], performed.byRole[r])])) : null;
      view.counted = sel.used.length;
      // Instinct against Practice divergence: a count only, never names (spec 4.2).
      view.divergent = sel.used.filter((m) => {
        const g = S.gapReport({ instinct: m.A.instinct, practice: S.scorePractice(m.A.resp) });
        return g.instinctVsPractice.length > 0;
      }).length;
      // Team pressure shift from Deep members only: mean change from calm to pressure per function.
      const deep = sel.used.filter((m) => m.A.depth === 'deep' && I.CONTEXT_ITEMS.every((cc: any) => cc.id in m.A.resp));
      if (deep.length >= S.MIN_REVIEWERS) {
        view.pressure = { n: deep.length, shift: Object.fromEntries(I.ROLES.map((r: string) => [r, S.mean(deep.map((m) => m.A.resp[`ctx_pressure_${r}`] - m.A.resp[`ctx_calm_${r}`]))])) };
      } else view.pressure = { n: deep.length, hidden: true };
      // Flicker: how much members' monthly pulses swing (the panic and elation cycle). Only with 3 or more counted members who have 2 or more months.
      const swings = (await Promise.all(sel.used.map(async (m) => {
        const rows = (await all('SELECT values_json FROM pulses WHERE person_id=? ORDER BY month', m.person_id)).map((r) => JSON.parse(r.values_json));
        if (rows.length < 2) return null;
        const per = rows.slice(1).map((v, i) => S.mean(I.PULSE_ITEMS.map((it: any) => Math.abs(v[it.id] - rows[i][it.id]))));
        return S.mean(per);
      }))).filter((x) => x != null);
      view.flicker = swings.length >= S.MIN_REVIEWERS ? { n: swings.length, swing: S.mean(swings) } : { n: swings.length, hidden: true };
      if (sel.mode === 'named') view.people = sel.used.map((m) => ({ name: m.name, bands: Object.fromEntries(I.ROLES.map((r: string) => [r, S.band(m.levels[r])])) }));
    }
    view.handoffs = S.handoffHealth(await all('SELECT rater_id AS rater, interface, item_no, value FROM handoff_ratings WHERE circle_id=?', c.id));
    return view;
  }

  api.post('/circles', limit(20, 60000), async (req, res) => {
    const p = await auth(req);
    const acc = await requireAccess(p);
    const name = clean(req.body.name, 80);
    const type = req.body.type;
    if (!name) throw bad('Please name the circle.');
    if (!['Work team', 'Founding pair', 'Family', 'Community', 'Creative partnership'].includes(type)) throw bad('Pick a circle type.');
    let parent: Row | null = null;
    if (req.body.parent_slug) { parent = await circleBySlug(req.body.parent_slug); if (parent.owner_id !== p.id) throw new HttpError(403, 'Only the owner of the parent circle can add a sub circle.'); }
    const slug = token(6).toLowerCase();
    await db.tx(async () => {
      const id = (await run('INSERT INTO circles(type,name,slug,join_code,parent_id,owner_id,created) VALUES(?,?,?,?,?,?,?) RETURNING id', type, name, slug, code(), parent?.id ?? null, p.id, today())).lastInsertRowid;
      await run('INSERT INTO circle_members VALUES(?,?,?,?)', id, p.id, 'named', today());
    });
    res.status(201).json({ slug, cap: acc.cap });
  });

  api.post('/circles/join', limit(30, 60000), async (req, res) => {
    const p = await auth(req);
    const c = await q('SELECT * FROM circles WHERE join_code=?', clean(req.body.code, 12).toUpperCase());
    if (!c) throw new HttpError(404, 'That team code did not match. Check it with the person who gave it to you.');
    if (!['named', 'aggregate', 'hidden'].includes(req.body.visibility)) throw bad('Choose how you want to be shown.');
    const owner = (await q('SELECT * FROM people WHERE id=?', c.owner_id))!;
    const acc = await access(owner);
    const count = (await q('SELECT COUNT(*) n FROM circle_members WHERE circle_id=?', c.id))!.n;
    const already = await q('SELECT 1 FROM circle_members WHERE circle_id=? AND person_id=?', c.id, p.id);
    if (!already && acc.ok && count >= acc.cap) throw new HttpError(409, `This circle is full (${acc.cap} members on its current plan).`);
    await run('INSERT INTO circle_members VALUES(?,?,?,?) ON CONFLICT(circle_id,person_id) DO UPDATE SET visibility=excluded.visibility', c.id, p.id, req.body.visibility, today());
    res.status(201).json({ slug: c.slug });
  });

  api.put('/circles/:slug/visibility', async (req, res) => {
    const p = await auth(req); const c = await circleBySlug(req.params.slug); await memberOf(c, p);
    if (!['named', 'aggregate', 'hidden'].includes(req.body.visibility)) throw bad('Choose how you want to be shown.');
    await run('UPDATE circle_members SET visibility=? WHERE circle_id=? AND person_id=?', req.body.visibility, c.id, p.id);
    res.json({ ok: true });
  });

  api.delete('/circles/:slug/membership', async (req, res) => {
    const p = await auth(req); const c = await circleBySlug(req.params.slug); await memberOf(c, p);
    await db.tx(async () => {
      await run('DELETE FROM circle_members WHERE circle_id=? AND person_id=?', c.id, p.id);
      await run('DELETE FROM collective_ratings WHERE circle_id=? AND rater_id=?', c.id, p.id);
      await run('DELETE FROM handoff_ratings WHERE circle_id=? AND rater_id=?', c.id, p.id);
    });
    res.json({ ok: true });
  });

  api.get('/circles/:slug', async (req, res) => {
    const p = await auth(req); const c = await circleBySlug(req.params.slug);
    res.json(await circleView(c, p));
  });

  api.post('/circles/:slug/collective', limit(30, 60000), async (req, res) => {
    const p = await auth(req); const c = await circleBySlug(req.params.slug); await memberOf(c, p);
    const a = req.body.answers;
    if (!a || !I.COLLECTIVE_ITEMS.every((i: any) => i.id in a && (a[i.id] === null || isScore(a[i.id])))) throw bad('Please answer all 15 statements, or choose "I have not seen this".');
    await db.tx(async () => {
      for (const i of I.COLLECTIVE_ITEMS) await run('INSERT INTO collective_ratings VALUES(?,?,?,?) ON CONFLICT(circle_id,rater_id,item_id) DO UPDATE SET value=excluded.value', c.id, p.id, i.id, a[i.id]);
    });
    res.status(201).json({ ok: true });
  });

  api.post('/circles/:slug/handoff', limit(30, 60000), async (req, res) => {
    const p = await auth(req); const c = await circleBySlug(req.params.slug); await memberOf(c, p);
    const h = req.body.ratings;
    if (!h || typeof h !== 'object') throw bad('Please rate at least one handoff.');
    await db.tx(async () => {
      for (const f of I.HANDOFFS) for (const it of I.HANDOFF_ITEMS) {
        const v = h[f.id]?.[it.no];
        if (v === undefined) continue;
        if (!(v === null || isScore(v))) throw bad('Ratings run from 0 to 6.');
        await run('INSERT INTO handoff_ratings VALUES(?,?,?,?,?) ON CONFLICT(circle_id,rater_id,interface,item_no) DO UPDATE SET value=excluded.value', c.id, p.id, f.id, it.no, v);
      }
    });
    res.status(201).json({ ok: true });
  });

  // Organization view: circles only, never people. A circle shows only with 5 or more consenting completed members.
  api.get('/circles/:slug/org', async (req, res) => {
    const p = await auth(req); const c = await circleBySlug(req.params.slug);
    if (c.owner_id !== p.id) throw new HttpError(403, 'Only the circle owner can open the organization view.');
    const acc = await access(p);
    if (!acc.ok) throw new HttpError(402, 'Start your free 30 days to use this.', { reason: acc.reason });
    const circles = [c, ...(await all('SELECT * FROM circles WHERE parent_id=? ORDER BY id', c.id))];
    const nm = await norms();
    res.json({
      circles: await Promise.all(circles.map(async (x) => {
        const agg = (await completedMembers(x)).filter((m) => m.visibility === 'named' || m.visibility === 'aggregate');
        if (agg.length < S.TEAM_MIN_AGGREGATE) return { name: x.name, type: x.type, displayed: false, reason: `Needs ${S.TEAM_MIN_AGGREGATE} members who agreed to be counted. ${agg.length} so far.` };
        return { name: x.name, type: x.type, displayed: true, counted: agg.length, map: S.teamMap(agg.map((m) => m.levels), {}, S.normCuts(nm)) };
      })),
    });
  });

  // ---------- tools ----------
  api.get('/tools/friction', (req, res) => {
    const n = (k: string) => Number(req.query[k]);
    const v = { minutesPerPersonPerWeek: n('minutes'), people: n('people'), weeks: n('weeks'), hourlyRate: n('rate') };
    if (!Object.values(v).every((x) => Number.isFinite(x) && x >= 0 && x < 1e6)) throw bad('Enter four numbers.');
    res.json(S.frictionDividend(v));
  });

  return { api, db };
}
