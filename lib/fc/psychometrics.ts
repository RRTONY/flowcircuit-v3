// @ts-nocheck -- carried over unchanged from build 8 JavaScript; behaviour is pinned by the tests and robots.
// Live psychometrics: computes FlowCircuit's own evidence from its own data, and refuses to report below minimum samples.
// Used by `npm run psychometrics`, GET /api/admin/psychometrics, and the norms that turn provisional bands into percentiles.
import * as I from './items';
import { mean, sd, scorePractice, reviewerRoleMeans } from './scoring';

export const MIN = { alpha: 100, selfOther: 30, icc: 30, retest: 50, norms: 300 };
const RETEST_MIN_DAYS = 21;

export function cronbachAlpha(rows) {
  const k = rows[0]?.length ?? 0;
  if (rows.length < 2 || k < 2) return null;
  const itemVar = Array.from({ length: k }, (_, j) => sd(rows.map((r) => r[j])) ** 2).reduce((a, b) => a + b, 0);
  const totVar = sd(rows.map((r) => r.reduce((a, b) => a + b, 0))) ** 2;
  return totVar > 0 ? (k / (k - 1)) * (1 - itemVar / totVar) : null;
}
export function pearson(x, y) {
  const n = x.length; if (n < 3) return null;
  const mx = mean(x), my = mean(y);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}
// ICC(1) for one rater, one-way random effects with unequal group sizes (k0 correction).
export function icc1(groups) {
  const g = groups.filter((x) => x.length >= 2);
  const N = g.reduce((a, x) => a + x.length, 0), G = g.length;
  if (G < 2) return null;
  const grand = mean(g.flat());
  const ssb = g.reduce((a, x) => a + x.length * (mean(x) - grand) ** 2, 0);
  const ssw = g.reduce((a, x) => a + x.reduce((b, v) => b + (v - mean(x)) ** 2, 0), 0);
  const msb = ssb / (G - 1), msw = ssw / (N - G);
  const k0 = (N - g.reduce((a, x) => a + x.length ** 2, 0) / N) / (G - 1);
  const v = (msb - msw) / (msb + (k0 - 1) * msw);
  return Number.isFinite(v) ? v : null;
}
const guard = (n, need, fn) => (n >= need ? { n, value: round(fn()) } : { n, needed: need, insufficient: true });
const round = (v) => (v == null ? null : Math.round(v * 1000) / 1000);

export async function compute(db: { all(sql: string, ...a: unknown[]): Promise<any[]> }): Promise<any> {
  const q = (sql: string, ...a: unknown[]) => db.all(sql, ...a);
  const out: any = { generated: new Date().toISOString(), minimums: MIN };
  // Latest graded assessment per person
  const graded = await q(`SELECT a.id, a.person_id, a.created FROM assessments a
    WHERE a.depth IN ('standard','deep') AND a.imported=0 ORDER BY a.person_id, a.id`);
  // All graded answers in one query (build 8 read them one assessment at a time from SQLite).
  const respBy = new Map<number, Record<string, any>>();
  for (const r of await q(`SELECT r.assessment_id, r.item_id, r.value FROM responses r JOIN assessments a ON a.id=r.assessment_id
    WHERE a.depth IN ('standard','deep') AND a.imported=0`)) (respBy.get(r.assessment_id) || respBy.set(r.assessment_id, {}).get(r.assessment_id)!)[r.item_id] = r.value;
  const respOf = (aid: number) => respBy.get(aid) ?? {};
  const latestBy = new Map(); const allBy = new Map();
  for (const a of graded) { latestBy.set(a.person_id, a); (allBy.get(a.person_id) || allBy.set(a.person_id, []).get(a.person_id)).push(a); }
  const latest = [...latestBy.values()].map((a) => ({ ...a, resp: respOf(a.id) }));
  out.n_people_graded = latest.length;

  // Internal consistency per function (6 items)
  out.alpha = {};
  for (const r of I.ROLES) {
    const ids = I.GRADED.filter((g) => g.role === r).map((g) => g.id);
    const rows = latest.map((a) => ids.map((id) => a.resp[id])).filter((row) => row.every((v) => Number.isInteger(v)));
    out.alpha[r] = guard(rows.length, MIN.alpha, () => cronbachAlpha(rows));
  }

  // Self-other agreement and reviewer agreement
  const links = await q('SELECT id, subject_id FROM review_links ORDER BY id');
  const revRows = await q('SELECT r.link_id, r.id, x.item_id, x.value FROM reviews r JOIN review_responses x ON x.review_id=r.id ORDER BY r.link_id, r.id');
  const byLink = new Map<number, Map<number, Record<string, any>>>();
  for (const x of revRows) { const m = byLink.get(x.link_id) || byLink.set(x.link_id, new Map()).get(x.link_id)!; (m.get(x.id) || m.set(x.id, {}).get(x.id)!)[x.item_id] = x.value; }
  const subj = [];
  for (const l of links) {
    const reviews = [...(byLink.get(l.id)?.values() ?? [])].map((ans) => reviewerRoleMeans(ans));
    const self = latest.find((a) => a.person_id === l.subject_id);
    if (reviews.length >= 3 && self) subj.push({ self, reviews });
  }
  out.selfOther = {}; out.raterICC1 = {};
  for (const r of I.ROLES) {
    const ids = I.MATCHED_IDS.filter((id) => id.startsWith(r));
    const pairs = subj.map((s) => [mean(ids.map((id) => s.self.resp[id]).filter((v) => v != null)), mean(s.reviews.map((m) => m[r]).filter((v) => v != null))]).filter(([a, b]) => a != null && b != null);
    out.selfOther[r] = guard(pairs.length, MIN.selfOther, () => pearson(pairs.map((p) => p[0]), pairs.map((p) => p[1])));
    const groups = subj.map((s) => s.reviews.map((m) => m[r]).filter((v) => v != null)).filter((g) => g.length >= 2);
    out.raterICC1[r] = guard(groups.length, MIN.icc, () => icc1(groups));
  }

  // Retest: first and latest graded assessments at least 21 days apart
  out.retest = {};
  const retestPairs = [...allBy.values()].filter((as) => as.length >= 2).map((as) => [as[0], as[as.length - 1]])
    .filter(([a, b]) => (Date.parse(b.created) - Date.parse(a.created)) / 86400000 >= RETEST_MIN_DAYS)
    .map(([a, b]) => [scorePractice(respOf(a.id)), scorePractice(respOf(b.id))]);
  for (const r of I.ROLES) out.retest[r] = guard(retestPairs.length, MIN.retest, () => pearson(retestPairs.map((p) => p[0][r].level), retestPairs.map((p) => p[1][r].level)));

  // Norms: sorted Practice levels per function, used for percentiles once there are enough people
  out.norms = {};
  for (const r of I.ROLES) {
    const lv = latest.map((a) => scorePractice(a.resp)[r].level).filter((v) => v != null).sort((a, b) => a - b);
    out.norms[r] = lv.length >= MIN.norms ? { n: lv.length, sorted: lv } : { n: lv.length, needed: MIN.norms, insufficient: true };
  }
  return out;
}

// Percentile of a level against live norms, or null if norms are not ready.
export function percentile(norm, level) {
  if (!norm || norm.insufficient || level == null) return null;
  const a = norm.sorted; let lo = 0, hi = a.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < level) lo = m + 1; else hi = m; }
  return Math.round((lo / a.length) * 100);
}

// A short human summary for the admin and the dossier appendix.
export function summarize(p) {
  const fmt = (x) => (x.insufficient ? `needs ${x.needed} (have ${x.n})` : `${x.value} (n=${x.n})`);
  const lines = [`FlowCircuit psychometrics, ${p.generated}`, `People with a Standard or Deep result: ${p.n_people_graded}`, ''];
  for (const [title, key] of [['Internal consistency (alpha)', 'alpha'], ['Self-other agreement (r)', 'selfOther'], ['Reviewer agreement, ICC(1)', 'raterICC1'], ['Retest stability, 21+ days (r)', 'retest']]) {
    lines.push(title);
    for (const r of I.ROLES) lines.push(`  ${r.padEnd(10)} ${fmt(p[key][r])}`);
    lines.push('');
  }
  lines.push(`Norms: ${I.ROLES.map((r) => `${r} ${p.norms[r].insufficient ? `needs ${MIN.norms} (have ${p.norms[r].n})` : `ready (n=${p.norms[r].n})`}`).join(', ')}`);
  return lines.join('\n');
}
